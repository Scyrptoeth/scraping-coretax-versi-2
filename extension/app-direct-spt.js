const returnSheetApi = '/returnsheet/api/';

const depreciationGroups = ['Group 1', 'Group 2', 'Group 3', 'Group 4', 'Other Group'];

// The parts use the same names as the ZIP viewer. Options here are the
// request fields for each read, including filters that distinguish sub-tables.
const returns = {
  VAT_VATR: {
    prefill: 'nvat',
    mainOptions: {OnManualClick: false},
    attachments: 'loadndvat',
    grids: [
      ['a1', 'la1-grid', {IsNormalVAT: true}],
      ['a2', 'la2-grid', {IsNormalVAT: true}],
      ['b1', 'lb1-grid'],
      ['b2', 'lb2-grid'],
      ['b3', 'lb3-grid', {IsNormalVAT: true}],
      ['c', 'lc-grid', {IsNormalVAT: true}]
    ],
    totals: [['c-total', 'lc-grid/footer', {IsNormalVAT: true}]]
  },
  VAT_VATTRNTEVATC: {
    prefill: 'nonvat',
    attachments: 'loadnontevat',
    grids: [['l1', 'l1-grid'], ['l2', 'l2-grid']],
    totals: [['l2-total', 'l2-grid/footer']]
  },
  ICT_WITR: {
    prefill: 'article-2126',
    mainOptions: {onManualClick: false},
    attachments: 'loadarticle2126',
    grids: [
      ['l1a', 'l1a-grid'],
      ['l1b-a1', 'l1b-bpa1-grid'],
      ['l1b-a2', 'l1b-bpa2-grid'],
      ['l2-a1', 'l2-bpa1-grid'],
      ['l2-a2', 'l2-bpa2-grid'],
      ['l3-bp21', 'l3-bp21-grid'],
      ['l3-bp26', 'l3-bp26-grid']
    ]
  },
  ICT_WTR: {
    prefill: 'withholding-tax',
    attachments: 'loadwtr',
    grids: [
      ['d1-bpu', 'list-i-bpu-grid'],
      ['d1-bpnr', 'list-i-bpnr-grid'],
      ['d2-sp', 'list-ii-sp-grid'],
      ['d2-cy', 'list-ii-cy-grid'],
      ['lamp1', 'attachment-i-grid']
    ]
  },
  ICT_RCITR: {
    prefill: 'corporate-income',
    mainOptions: {OnManualClick: false},
    attachments: 'loadcit',
    annual: true,
    grids: [
      ['l3', 'l3-table-b-grid', {Language: 'id-ID', SortField: 'WithholdingSlipsDate'}],
      ['l4', 'l4-table-a-grid', ({year}) => ({PeriodYear: year})],
      ...[1, 3].flatMap(table => depreciationGroups.map((group, index) =>
        [`l9-${table}-${index + 1}`, `l9-table-${table}-grid`, {GroupType: group}])),
      ['l9-2-1', 'l9-table-2-grid', {GroupType: 'Permanent'}],
      ['l9-2-2', 'l9-table-2-grid', {GroupType: 'Non-permanent'}],
      ['l10a', 'l10a-grid'],
      ...[1, 2, 3, 5].map(table => [`l11a-${table}`, `l11a-table-${table}-grid`]),
      ['l13a', 'l13a-grid', ({wp, year}) => ({
        LanguageId: 'id-ID', Tin: wp, TaxYear: Number(year), SubServiceTypeCodes: ['AS.30-05', 'AS.30-08']
      })]
    ],
    totals: [['l3-total', 'l3-table-b-grid/footer'], ['l4-total', 'l4-table-a-grid/footer']]
  },
  ICT_PITR: {
    prefill: 'pitr',
    mainOptions: {OnManualClick: false},
    attachments: 'loadpit',
    annual: true,
    grids: [
      ...[1, 2, 3, 4, 5, 6].map(table => [`l1-a${table}`, `l1-table-a${table}-grid`, ({year}) => ({PeriodYear: year})]),
      ['l1-d', 'l1-table-d-grid'],
      ['l1-e', 'l1-table-e-grid'],
      ['l2-a', 'l2-table-a-grid']
    ],
    totals: [['l1-e-total', 'l1-table-e-grid/footer'], ['l2-a-total', 'l2-table-a-grid/footer']],
    family: true
  }
};

export function directSptParts(type, recordId, wp, year) {
  if (!Object.hasOwn(returns, type)) return [];
  if (typeof recordId !== 'string' || !/^[a-z0-9_-]{1,80}$/i.test(recordId)) throw Error('Identitas rekaman SPT tidak valid.');
  const spec = returns[type];
  const scope = {wp, year: String(year)};
  if (spec.annual && (typeof wp !== 'string' || !/^\d{16}$/.test(wp) || !/^(?:19|20)\d{2}$/.test(scope.year))) {
    throw Error('NPWP atau tahun pajak SPT Tahunan tidak valid.');
  }

  const attachments = returnSheetApi + spec.attachments + '/';
  const requests = [{
    part: 'induk', path: returnSheetApi + 'prefillreturnsheet/' + spec.prefill,
    body: {RecordId: recordId, ...spec.mainOptions}, paged: false
  }];
  for (const [part, route, options] of spec.grids) {
    requests.push({
      part, path: attachments + route, paged: true,
      body: {
        ReturnSheetRecordId: recordId, First: 0, Rows: 100, LanguageId: 'en-US',
        Filters: [], SortField: '', SortOrder: 1,
        ...(typeof options === 'function' ? options(scope) : options)
      }
    });
  }
  for (const [part, route, options] of spec.totals ?? []) {
    requests.push({part, path: attachments + route, body: {ReturnSheetRecordId: recordId, ...options}, paged: false});
  }
  if (spec.family) {
    requests.push({
      part: 'keluarga', path: returnSheetApi + 'prefillreturnsheet/getinfotin',
      body: {Tin: wp, IncludeFamilyMember: true}, paged: false
    });
  }
  return requests;
}
