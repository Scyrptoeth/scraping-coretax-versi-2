"""Build the offline JDIH catalogue from public document metadata."""

import argparse
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


HOST = "jdih.kemenkeu.go.id"
ORIGIN = f"https://{HOST}"
ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "extension" / "regulation-jdih.js"
LABELS = {
    "UU": "Undang-Undang",
    "PP": "Peraturan Pemerintah",
    "PMK": "Peraturan Menteri Keuangan",
    "KMK": "Keputusan Menteri Keuangan",
    "PER": "Peraturan Dirjen Pajak",
    "SE": "Surat Edaran Dirjen Pajak",
    "KEP": "Keputusan Dirjen Pajak",
    "ND": "Nota Dinas Direktur Jenderal Pajak",
}
MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "mei": 5, "jun": 6,
    "jul": 7, "agu": 8, "agt": 8, "ags": 8, "sep": 9, "okt": 10,
    "nov": 11, "nop": 11, "des": 12,
}
FIELDS = {
    "Kode": "code",
    "Judul": "title",
    "Nomor": "number",
    "Tahun": "year",
    "Tanggal Penetapan": "established",
    "Tanggal Berlaku": "effective",
    "Status": "status",
    "Subyek": "subject",
}
HISTORY = {
    "dokumen ini mengubah": "Mengubah",
    "dokumen ini diubah oleh": "Diubah oleh",
    "dokumen ini mencabut": "Mencabut",
    "dokumen ini dicabut oleh": "Dicabut oleh",
    "dokumen ini mencabut sebagian": "Mencabut sebagian",
    "dokumen ini dicabut sebagian oleh": "Dicabut sebagian oleh",
}
INVERSE = {
    "Mengubah": "Diubah oleh",
    "Mencabut": "Dicabut oleh",
    "Mencabut sebagian": "Dicabut sebagian oleh",
}
INVERSE.update({after: before for before, after in list(INVERSE.items())})


def identity(value):
    number = re.search(r"\d+", value)
    year = re.search(r"\d{4}$", value.strip())
    if not number or not year or number.start() == year.start():
        raise ValueError(f"Document number and year unavailable: {value!r}")
    return int(number[0]), int(year[0])


def history_identity(value):
    prefix = re.match(r"^(UU|PP|PMK|KMK|PER|KEP|SE|ND)[ -]+", value, re.I)
    if prefix:
        kind = prefix[1].upper()
    elif re.match(r"^\d+\s*/\s*(?:P?MK)\.", value, re.I):
        kind = "PMK"
    else:
        return None
    try:
        return kind, identity(value)
    except ValueError:
        return None


def document_url(kind, number, url):
    parsed = urlsplit(url)
    if parsed.scheme != "https" or parsed.netloc != HOST:
        raise ValueError(f"Expected an official JDIH URL: {url}")
    path = re.match(r"^/dok/([a-z0-9-]+)(?:/|$)", parsed.path, re.I)
    if path:
        return f"{ORIGIN}/dok/{path[1]}"
    if not parsed.path.startswith("/api/download/"):
        raise ValueError(f"Expected a JDIH document URL: {url}")
    sequence, year = identity(number)
    if kind == "PMK":
        slug = f"pmk-{sequence}-tahun-{year}" if year >= 2023 else f"{sequence}-pmk-03-{year}"
    else:
        slug = f"{kind.lower()}-{sequence}pj{year}"
    return f"{ORIGIN}/dok/{slug}"


def date_value(text):
    match = re.search(r"(?<!\d)(\d{1,2})\s+([A-Za-z]{3,})\.?\s+(\d{4})\b", text)
    if not match or match[2][:3].lower() not in MONTHS:
        return ""
    return date(int(match[3]), MONTHS[match[2][:3].lower()], int(match[1])).isoformat()


def fetch_metadata(url, cache):
    from bs4 import BeautifulSoup

    slug = urlsplit(url).path.rsplit("/", 1)[-1]
    cache_file = cache / (slug + ".html")
    if cache_file.is_file():
        html = cache_file.read_bytes()
    else:
        request = Request(url, headers={"User-Agent": "Scraping Coretax Versi 2 metadata builder"})
        with urlopen(request, timeout=15) as reply:
            if urlsplit(reply.geturl()).netloc != HOST:
                raise ValueError("JDIH redirected to a different host")
            html = reply.read()
    soup = BeautifulSoup(html, "html.parser")
    values = list(soup.stripped_strings)
    fields = {}
    for index, token in enumerate(values[:-1]):
        if token in FIELDS and FIELDS[token] not in fields:
            fields[FIELDS[token]] = values[index + 1]
        relation = HISTORY.get(token.lower())
        if relation and history_identity(values[index + 1]):
            fields.setdefault("history", []).append([relation, values[index + 1]])
    if not fields.get("code") or not fields.get("title"):
        raise ValueError("Document identifier or title missing on JDIH")
    if not cache_file.exists():
        cache_file.write_bytes(html)
    return fields


def records_from_reference(path):
    rows = json.loads(path.read_text(encoding="utf-8"))["rows"]
    for row in rows:
        kind, number = row["cells"][:2]
        url = next(iter(row.get("links", [])), None)
        if url and urlsplit(url).netloc == HOST and kind in LABELS:
            yield kind, number, document_url(kind, number, url)


def records_from_catalogue(path):
    data = json.loads(path.read_text(encoding="utf-8").split("export const regulationJdih = ", 1)[1].rstrip().removesuffix(";"))
    kinds = {label: kind for kind, label in LABELS.items()}
    for entry in data:
        number, _, label, _, _, url = entry["cells"]
        yield kinds[label], number, document_url(kinds[label], number, url)


def make_record(kind, expected, url, metadata):
    official = metadata.get("code", "")
    title = metadata.get("title", "")
    if identity(expected) != identity(official) or not title:
        raise ValueError(f"JDIH identifies {official!r}, expected {expected!r}")
    allowed_prefix = {"PER": r"^PER\s*-", "KEP": r"^KEP\s*-", "SE": r"^SE\s*-"}
    if kind in allowed_prefix and not re.match(allowed_prefix[kind], official, re.I):
        raise ValueError(f"Unexpected JDIH document type for {official!r}")
    url = document_url(kind, official, metadata.get("documentUrl", url))
    established = date_value(metadata.get("established", ""))
    status = metadata.get("status", "").strip()
    if not re.fullmatch(r"berlaku|tidak berlaku|dicabut(?: sebagian)?|diubah", status, re.I):
        status = ""
    # Use the published spelling apart from the common PMK/PP/UU type prefix.
    number = re.sub(rf"^{kind}\s+(?=\d)", "", official) if kind in {"PMK", "PP", "UU"} else official
    record = {"cells": [number, title, LABELS[kind], established, status, url]}
    subject = metadata.get("subject", "").strip()
    effective = metadata.get("effective", "").strip()
    if subject and subject not in FIELDS and len(subject) < 180:
        record["topics"] = [subject]
    if date_value(effective):
        record["effective"] = effective
        record["summary"] = "Tanggal berlaku menurut JDIH: " + effective + "."
    elif subject and record.get("topics"):
        record["summary"] = "Subjek menurut JDIH: " + subject + "."
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, help="Optional factual reference browser inventory (JSON).")
    parser.add_argument("--snapshot", type=Path, help="JDIH page field snapshots keyed by document URL (JSON).")
    parser.add_argument("--cache", type=Path, default=ROOT / ".local" / "regulation-jdih")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--allow-partial", action="store_true", help="Export verified records if some sources cannot be read.")
    args = parser.parse_args()
    seeds = list(records_from_reference(args.reference) if args.reference else records_from_catalogue(args.output))
    if not seeds:
        raise SystemExit("No JDIH documents selected")
    snapshot = json.loads(args.snapshot.read_text(encoding="utf-8")) if args.snapshot else None
    if snapshot is None:
        args.cache.mkdir(parents=True, exist_ok=True)

    def process(seed):
        kind, expected, url = seed
        try:
            fields = snapshot[url] if snapshot is not None else fetch_metadata(url, args.cache)
            return (kind, make_record(kind, expected, url, fields), fields.get("history", [])), None
        except (OSError, ValueError, KeyError) as error:
            return None, f"{expected}: {error}"

    with ThreadPoolExecutor(max_workers=3) as executor:
        results = list(executor.map(process, seeds))
    entries = [record for record, _ in results if record]
    errors = [error for _, error in results if error]
    for error in errors:
        print(error)
    if not entries or errors and not args.allow_partial:
        raise SystemExit(f"Verified {len(entries)} of {len(seeds)} JDIH documents, output unchanged")
    by_identity = {(kind, identity(record["cells"][0])): (kind, record) for kind, record, _ in entries}

    def link(record, kind, target, relation):
        number, _, _, _, _, url = target["cells"]
        label = number if number.startswith(f"{kind}-") else f"{kind} {number}"
        item = {"label": f"{relation} {label}", "url": url}
        relationships = record.setdefault("related", [])
        if item not in relationships:
            relationships.append(item)

    for kind, record, history in entries:
        for relation, code in history:
            other = by_identity.get(history_identity(code))
            if relation in INVERSE and other and other[1] is not record:
                other_kind, other_record = other
                link(record, other_kind, other_record, relation)
                link(other_record, kind, record, INVERSE[relation])
    records = [record for _, record, _ in entries]
    records.sort(key=lambda record: (record["cells"][3], record["cells"][0]), reverse=True)
    source = "// Official JDIH metadata. Generated by scripts/build-regulation-jdih.py.\n"
    source += "export const regulationJdih = " + json.dumps(records, ensure_ascii=False, indent=2) + ";\n"
    args.output.write_text(source, encoding="utf-8")
    print(f"Verified {len(records)} of {len(seeds)} JDIH documents")


if __name__ == "__main__":
    main()
