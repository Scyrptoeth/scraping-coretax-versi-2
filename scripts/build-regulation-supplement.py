"""Build the offline supplemental catalogue from verified public document pages.

Run with Beautiful Soup and curl. Use --refresh to recheck successful cached
pages. Seeds are bibliographic identifiers and public source locators.
"""

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import urljoin, urlsplit

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
DJP = "https://www.pajak.go.id"
BPK = "https://peraturan.bpk.go.id"
JDIH = "https://jdih.kemenkeu.go.id"
TYPE = {
    "UU": "Undang-Undang", "PP": "Peraturan Pemerintah",
    "PMK": "Peraturan Menteri Keuangan", "KMK": "Keputusan Menteri Keuangan",
    "PER": "Peraturan Dirjen Pajak", "KEP": "Keputusan Dirjen Pajak",
    "SE": "Surat Edaran Dirjen Pajak", "ND": "Nota Dinas Direktur Jenderal Pajak",
    "SDSN": "SDSN",
}
DJP_DOCUMENTS = {
    "PER-12/PJ/2026": "/id/peraturan/perubahan-atas-peraturan-direktur-jenderal-pajak-nomor-11pj2025-tentang-ketentuan",
    "KEP-71/PJ/2026": "/id/node/119771",
    "PER-3/PJ/2026": "/id/peraturan/tata-cara-penyampaian-penerimaan-dan-pengolahan-surat-pemberitahuan-0",
    "PER-01/PJ/2025": "/id/peraturan/petunjuk-teknis-pembuatan-faktur-pajak-dalam-rangka-pelaksanaan-peraturan-menteri",
    "PER-2/PJ/2024": "/id/peraturan/bentuk-dan-tata-cara-pembuatan-bukti-pemotongan-pajak-penghasilan-pasal-21-danatau-pajak",
    "PER-3/PJ/2022": "/en/node/80396",
    "PER-24/PJ/2021": "/en/node/76021",
    "PER-25/PJ/2018": "/id/peraturan/tata-cara-penerapan-persetujuan-penghindaran-pajak-berganda-0",
    "PER-25/PJ/2017": "/id/node/62579",
    "PER-16/PJ/2016": "/en/node/34454",
    "PER-17/PJ/2015": "/index.php/id/peraturan-direktur-jenderal-pajak-nomor-17pj2015",
    "PER-17/PJ/2014": "/id/peraturan/perubahan-kedua-atas-peraturan-direktur-jenderal-pajak-nomor-24pj2012-tentang-bentuk",
    "PER-22/PJ/2013": "/id/node/62800",
    "PER-24/PJ/2012": "/id/peraturan/bentuk-ukuran-tata-cara-pengisian-keterangan-prosedur-pemberitahuan-dalam-rangka",
}
BPK_DOCUMENTS = {
    "UU 1/2026": "337869/uu-no-1-tahun-2026",
    "PMK 11/2025": "313574/pmk-no-11-tahun-2025",
    "UU 6/2023": "246523/uu-no-6-tahun-2023",
    "PP 44/2022": "232656/pp-no-44-tahun-2022",
    "PP 9/2021": "161839/pp-no-9-tahun-2021",
    "UU 11/2020": "149750/uu-no-11-tahun-2020",
    "PMK 153/2020": "148409/pmk-no-153pmk0102020",
    "UU 42/2009": "38787/uu-no-42-tahun-2009",
    "PP 40/2009": "4961/pp-no-40-tahun-2009",
    "PP 15/2009": "4929/pp-no-15-tahun-2009",
    "PP 51/2008": "4865/pp-no-51-tahun-2008",
}
# An annex is a separate catalogue entry even when it was signed with its parent.
# Its download URL is located on that parent's primary publication.
ANNEXES = {
    "PER-3/PJ/2026/LAMP": ("PER-3/PJ/2026", r"lampiran\s+per", "Lampiran PER-3/PJ/2026"),
    "PER-3/PJ/2022/LAMP": ("PER-3/PJ/2022", r"lampiran\s+per", "Lampiran PER-03/PJ/2022"),
    "PER-24/PJ/2021/LAMP": ("PER-24/PJ/2021", r"lampiran|per-?24", "Lampiran PER-24/PJ/2021"),
    "PER-2/PJ/2024/LAMP": ("PER-2/PJ/2024", r"lampiran", "Lampiran PER-2/PJ/2024"),
    **{
        f"PER-17/PJ/2015/LAMP{num}": ("PER-17/PJ/2015", fr"lampiran\s+{num}(?:[\s_-]|$)", f"Lampiran {roman} PER-17/PJ/2015")
        for num, roman in enumerate(("I", "II", "III"), start=1)
    },
}
ANNEX_DOWNLOADS = {
    "PER-2/PJ/2024/LAMP": DJP + "/sites/default/files/Lampiran_PER02PJ2024.pdf",
}
PUBLICATIONS = {
    "KMK TARIF/BUNGA": (
        "Tarif bunga sanksi administratif dan imbalan bunga menurut periode", "",
        "https://fiskal.kemenkeu.go.id/informasi-publik/tarif-bunga",
        "Daftar tarif per periode beserta nomor keputusan dan tautan unduh."
    ),
    "SDSN DJP 2023": (
        "Susunan Dalam Satu Naskah Undang-Undang Perpajakan, edisi 2023 versi 7.1", "",
        DJP + "/sites/default/files/2023-05/SDSN%202023%207.1_0.pdf",
        "Kompilasi undang-undang perpajakan yang diterbitkan DJP."
    ),
    "SDSN DJP HPP4": (
        "Susunan Dalam Satu Naskah Undang-Undang Perpajakan, versi HPP 4.0", "",
        DJP + "/sites/default/files/2021-12/SDSN%20UU%20HPP%204.0.pdf",
        "Kompilasi DJP setelah terbitnya UU Harmonisasi Peraturan Perpajakan."
    ),
    "SDSN DJP 2021": (
        "Susunan Dalam Satu Naskah Undang-Undang Perpajakan, edisi 2021 versi 2.0", "",
        DJP + "/en/node/64872", "Kompilasi DJP sebelum perubahan melalui UU HPP."
    ),
    "SDSN DJP PPH2008": (
        "Susunan Dalam Satu Naskah Undang-Undang Pajak Penghasilan", "",
        DJP + "/sites/default/files/2021-02/SDSN%20UU%20Pajak%20Penghasilan.pdf",
        "Kompilasi historis UU PPh yang diterbitkan DJP."
    ),
}
# The Kemenkeu repository's public document metadata and attachment links were
# independently checked. These two additions were listed by way of DJP articles.
VERIFIED_JDIH = {
    "PMK 50/2025": (
        "Pajak Pertambahan Nilai dan Pajak Penghasilan atas Transaksi Perdagangan Aset Kripto", "2025-07-25", "",
        JDIH + "/dok/pmk-50-tahun-2025"
    ),
    "PMK 10/2025": (
        "Pajak Penghasilan Pasal 21 atas Penghasilan Tertentu yang Ditanggung Pemerintah dalam Rangka Stimulus Ekonomi Tahun Anggaran 2025",
        "2025-02-04", "Diubah sebagian", JDIH + "/dok/pmk-10-tahun-2025"
    ),
}
# Bibliographic references can be found offline with the same identifiers. They
# carry no claim about legal status or access to a non-public document.
REFERENCES = {
    "SE-9/PJ/2026": ("Tata cara permintaan informasi dan/atau bukti atau keterangan dalam rangka akses informasi keuangan", "internal", ""),
    "SE-8/PJ/2026": ("Pedoman pengawasan kepatuhan Wajib Pajak", "internal", ""),
    "ND-1/PJ/PJ.02/2026": ("Nota dinas mengenai perlakuan dividen", "internal", ""),
    "KEP-67/PJ/2025": (
        "Kebijakan Penghapusan Sanksi Administratif atas Keterlambatan Pembayaran dan/atau Penyetoran Pajak yang Terutang dan Penyampaian Surat Pemberitahuan Sehubungan dengan Implementasi Coretax DJP", "unverified",
        DJP + "/id/pengumuman/kebijakan-penghapusan-sanksi-administratif-atas-keterlambatan-pembayaran-danatau"
    ),
    "SE-39/PJ/2021": ("Implementasi Compliance Risk Management dan Business Intelligence", "unverified", DJP + "/en/node/102041"),
    "SE-24/PJ/2019": ("Implementasi Compliance Risk Management dalam kegiatan ekstensifikasi, pengawasan, pemeriksaan dan penagihan", "unverified",
                      DJP + "/en/node/102041"),
    "PER-11/PJ/2022": ("Perubahan atas PER-03/PJ/2022 tentang Faktur Pajak", "unverified",
                       DJP + "/id/berita/ada-peraturan-faktur-pajak-terbaru-madya-jakbar-gelar-sosialisasi"),
    "SE-02/PJ/2016": ("Pembuatan Benchmark Behavioral Model dan tindak lanjutnya", "unverified", ""),
    "SE-65/PJ/2013": ("Pedoman penggunaan metode dan teknik pemeriksaan", "unverified", ""),
    "SE-40/PJ/2012": ("Pembuatan Benchmark Behavioral Model dan tindak lanjutnya", "unverified",
                      DJP + "/sites/default/files/2022-07/Unduh%20Buku%20CRM%20dan%20BI.pdf"),
    "SE-8/PJ/2012": ("Pedoman penyusunan kertas kerja pemeriksaan", "internal", ""),
    "SE-105/PJ/2010": ("Penetapan rasio total benchmarking tahap IV", "unverified", ""),
    "SE-96/PJ/2009": ("Rasio total benchmarking dan petunjuk pemanfaatannya", "unverified",
                      DJP + "/sites/default/files/2022-07/Unduh%20Buku%20CRM%20dan%20BI.pdf"),
}
MONTHS = "januari februari maret april mei juni juli agustus september oktober november desember".split()
TOPIC_TERMS = {
    "Faktur pajak": r"faktur pajak",
    "Pelaporan SPT": r"surat pemberitahuan|\bSPT\b",
    "PPh": r"pajak penghasilan|\bPPh\b",
    "PPN dan PPnBM": r"pajak pertambahan nilai|pajak penjualan atas barang mewah|\bPPN\b",
    "Pemotongan pajak": r"pemotongan|pemungutan|bukti potong",
    "Pemeriksaan": r"pemeriksaan|kertas kerja",
    "Sanksi administratif": r"sanksi|tarif bunga",
    "Pelaporan Coretax": r"sistem inti administrasi|coretax",
    "Penghasilan neto": r"norma penghitungan|penghasilan neto",
}
HOSTS = {"pajak.go.id", "www.pajak.go.id", "peraturan.bpk.go.id", "jdih.kemenkeu.go.id", "fiskal.kemenkeu.go.id"}


def text(node):
    return " ".join(node.get_text(" ", strip=True).split()) if node else ""


def identity(value):
    value = re.sub(r"^\s*(UU|PP|PMK|KMK)\s+", "", value, flags=re.I)
    value = re.sub(r"\s+TAHUN\s+", "/", value, flags=re.I)
    return re.sub(r"(?<!\d)0+(?=\d)", "", value).upper().replace(" ", "")


def official_url(url):
    p = urlsplit(url)
    return p.scheme == "https" and p.hostname in HOSTS and p.username is None and p.password is None


def day(value):
    match = re.search(r"\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})", value.lower())
    try:
        if match:
            d, month, year = match.groups()
            number = next(i for i, m in enumerate(MONTHS, 1) if m == month or m[:3] == month)
            return date(int(year), number, int(d)).isoformat()
        if re.match(r"^\d{4}-\d{2}-\d{2}", value):
            return date.fromisoformat(value[:10]).isoformat()
        return datetime.strptime(value, "%d-%m-%Y").date().isoformat()
    except (ValueError, StopIteration):
        return ""


def load_page(url, cache, refresh):
    if not official_url(url):
        raise ValueError(f"Rejected source: {url}")
    path = cache / sha256(url.encode()).hexdigest()
    if not refresh and path.is_file():
        return BeautifulSoup(path.read_bytes(), "html.parser")
    response = subprocess.run([
        "curl", "-fsSL", "--connect-timeout", "8", "--max-time", "20", "--proto", "=https",
        "--proto-redir", "=https", "--write-out", "\n%{url_effective}", url
    ], capture_output=True, check=True)
    html, _, effective_url = response.stdout.rpartition(b"\n")
    if not official_url(effective_url.decode()) or not html:
        raise ValueError(f"Rejected response: {url}")
    path.write_bytes(html)
    return BeautifulSoup(html, "html.parser")


def record(number, title, date_str="", status="", url="", availability="official", summary="", topics=()):
    kind = number.split("-", 1)[0].split()[0]
    extras = [label for label, search in TOPIC_TERMS.items() if re.search(search, title, re.I)]
    return {"cells": [number, title, TYPE[kind], date_str, status, url],
            "availability": availability, "summary": summary,
            "topics": list(dict.fromkeys([*topics, *extras])), "related": []}


def djp_record(number, url, soup):
    def field(name):
        node = soup.select_one(".field--name-field-" + name)
        return text(node and (node.select_one(".field__item") or node))

    found = field("nomor-dokumen")
    title = text(soup.find("h1")).strip()
    if found:
        if identity(found) != identity(number):
            raise ValueError(f"Number mismatch on {url}: {found}")
    else:
        if identity(number) not in identity(title):
            raise ValueError(f"Document number unavailable on {url}")
        # Legacy DJP landing pages put the actual subject in the content body.
        node = soup.select_one(".block-system-main-block .field--name-body.field__item")
        if not node or not text(node):
            raise ValueError(f"Title unavailable on {url}")
        title = text(node)
    when = soup.select_one(".field--name-field-tanggal-peraturan time, .field--name-field-tanggal-rilis time")
    terms = soup.select(".field--name-field-kategori-peraturan .field__item")
    return record(number, title, day(when.get("datetime", "") or text(when)) if when else "",
                  field("status-peraturan"), url, topics=(text(tag) for tag in terms if text(tag)))


def bpk_record(number, url, soup):
    def field(label):
        node = soup.find("div", string=lambda v: v and v.strip() == label)
        return text(node.find_next_sibling("div")) if node else ""

    code, year = field("Nomor"), field("Tahun")
    fiscal_code = re.fullmatch(r"(\d+)/PMK\.\d+/(\d{4})", code, re.I)
    if number.startswith("PMK ") and fiscal_code and fiscal_code[2] == year:
        code = fiscal_code[1]
    actual = code + "/" + year
    title_node = soup.find("h1")
    if not title_node or identity(number) != identity(actual):
        raise ValueError(f"Number mismatch on {url}: {actual}")
    # The heading is presented on two lines: identity, followed by subject.
    title = text(title_node.find("span", class_="fs-5"))
    if not title:
        full = title_node.get_text("|", strip=True)
        title = " ".join(full.split("|")[-1].split())
    if not title:
        raise ValueError(f"Title unavailable on {url}")
    result = record(number, title, day(field("Tanggal Penetapan")), field("Status"), url)
    heading = next((h for h in soup.find_all("h4") if text(h).upper() == "STATUS PERATURAN"), None)
    history = heading.find_parent("div", class_="card-body") if heading else None
    if history:
        for tag in history.select(".bg-light-primary"):
            relation = text(tag).rstrip(": ").strip()
            group = tag.parent.find_next_sibling("div")
            if not relation or not group:
                continue
            for anchor in group.select('a[href^="/Details/"]'):
                result["related"].append({"label": relation + " " + text(anchor), "url": urljoin(url, anchor["href"])})
    return result


def add_relation(item, other, label):
    number, _, _, _, _, url = other["cells"]
    if url and not any(link["url"] == url for link in item["related"]):
        item["related"].append({"label": f"{label} {number}", "url": url})


def annex_records(inventory, soups):
    for number, (parent_key, file_label, title) in ANNEXES.items():
        parent = inventory[parent_key]
        _, _, _, date_str, _, source = parent["cells"]
        links = soups[parent_key].select(".field--name-field-lampiran-peraturan a, .field--name-field-regulasi-file a")
        a = next((link for link in links if re.search(file_label, text(link), re.I)), None)
        url = urljoin(source, a["href"]) if a and a.get("href") else ANNEX_DOWNLOADS.get(number, "")
        if not official_url(url):
            raise ValueError(f"Official annex unavailable: {number}")
        item = record(number, title, date_str, url=url, summary="Lampiran yang diterbitkan bersama peraturan induk.", topics=parent["topics"])
        add_relation(item, parent, "Peraturan induk")
        add_relation(parent, item, "Lampiran")
        inventory[number] = item


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true", help="Refresh successfully cached official pages")
    parser.add_argument("--output", type=Path, default=ROOT / "extension/regulation-supplement.js")
    args = parser.parse_args()
    cache = ROOT / ".local/regulation-supplement-cache"
    cache.mkdir(parents=True, exist_ok=True)
    sources = [(n, DJP + path, djp_record) for n, path in DJP_DOCUMENTS.items()]
    sources += [(n, BPK + "/Details/" + path, bpk_record) for n, path in BPK_DOCUMENTS.items()]

    def read(spec):
        number, url, extractor = spec
        soup = load_page(url, cache, args.refresh)
        return number, soup, extractor(number, url, soup)

    inventory, soups = {}, {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for number, soup, item in pool.map(read, sources):
            inventory[number], soups[number] = item, soup

    annex_records(inventory, soups)
    for number, (title, date_str, status, url) in VERIFIED_JDIH.items():
        inventory[number] = record(number, title, date_str, status, url)
    inventory["PMK 10/2025"]["related"].append({"label": "Diubah oleh PMK 72/2025", "url": JDIH + "/dok/pmk-72-tahun-2025"})
    for number, (title, date_str, url, summary) in PUBLICATIONS.items():
        inventory[number] = record(number, title, date_str, url=url, availability="publication", summary=summary)
    for number, (title, availability, info) in REFERENCES.items():
        item = record(number, title, availability=availability)
        if info:
            item["related"].append({"label": "Keterangan DJP", "url": info})
        inventory[number] = item
    for before, after in (("PER-24/PJ/2012", "PER-17/PJ/2014"), ("PER-3/PJ/2022", "PER-11/PJ/2022"),
                          ("PP 51/2008", "PP 40/2009")):
        add_relation(inventory[before], inventory[after], "Diubah oleh")
        add_relation(inventory[after], inventory[before], "Mengubah")
    rows = sorted(inventory.values(), key=lambda entry: (entry["cells"][3], entry["cells"][0]), reverse=True)
    args.output.write_text("// Generated by scripts/build-regulation-supplement.py. See docs/KATALOG.md.\n"
                           + "export const regulationSupplement = " + json.dumps(rows, ensure_ascii=False, indent=1) + ";\n",
                           encoding="utf-8")
    print(f"{len(rows)} supplemental records: {dict(Counter(r['availability'] for r in rows))}")


if __name__ == "__main__":
    main()
