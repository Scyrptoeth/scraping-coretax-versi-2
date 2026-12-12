import {withholdingKinds} from './app-package-entries.js';
import {ledgerCode} from './app-home-ledger.js';
import {withholdingPageSize} from './withholding-coverage.js';
import {businessAddressPanel,mainAddressPanel,taxStatusPanels} from './registration-panels.js';
import {issuedWithholdingKinds,issuedWithholdingPageSize,issuedWithholdingPath} from './issued-withholding.js';

const registration = '/registration/api/';
const accounting = '/accounting/api/taxpayeraccounting/';
const submittedReturns = '/returnsheet/api/returnsheetssubmitted';

function grid({language = 'id-ID', sort = '', order = 1, filters = []} = {}) {
  return {First:0, Rows:100, Filters:filters, LanguageId:language, SortField:sort, SortOrder:order};
}

function request(source, path, body, paged = false, scope = {}) {
  return {key:source, source, path, body, paged, ...scope};
}

export function directLookup(wp) {
  return {path:registration+'search/list2', body:{NikTin:wp}, paged:false};
}

function taxpayerRequests(taxpayerId) {
  const owner = {AggregateIdentifier:taxpayerId};
  const taxOwner = {TaxpayerAggregateIdentifier:taxpayerId};
  const active = {...grid({language:'en-US'}), ...owner, IncludeExpiredData:false};
  const history = {...grid(), ...owner, IncludeExpiredData:true};
  const returns = {...grid({language:'en-US'}), ...taxOwner};
  const registryGrid={...grid(), ...owner, Rows:10};
  return [
    request('info',registration+'generalinformation/data',{
      ...owner, PageSource:'RegistrationCoreGeneralInformationView'
    }),
    request('pihak',registration+'relatedperson/list',active,true),
    request('bank',registration+'bankdetails/list',active,true),
    request('flag',registration+'taxpayerflags/flagbyreturntypeandperiod',{...grid(),...owner},true),
    ...taxStatusPanels.map(([status,section])=>request('jenispajak',registration+'taxtype/list',{
      ...registryGrid, TaxStatusCode:status
    },true,{key:status==='Registered'?'jenispajak':'jenispajak/'+status,section})),
    request('alamat',registration+'address/list',{
      ...history, IsForAddressPage:true, ShowMainAddress:true
    },true,{section:mainAddressPanel}),
    request('alamat',registration+'address/list',{
      ...registryGrid, IncludeExpiredData:false, TypeOfAddress:'BUSINESS'
    },true,{key:'alamat/TKU',section:businessAddressPanel}),
    request('klu',registration+'economiccode/list',history,true),
    request('nomorlain',registration+'externalidentificationnumber/list',history,true),
    request('sertel',registration+'digitalCertificate/list',{
      ...history, SortField:'ValidFrom', SortOrder:-1
    },true),
    request('pbb',registration+'landandbuilding/list',{...grid(),...owner},true),
    request('login',registration+'generalinformation/lastLogin',owner),
    request('dokumen','/documentmanagement/api/list/listTaxpayerDocuments',{
      ...grid({sort:'IsDownloaded'}), ...taxOwner, IsCaseCompleted:true, IsSkipInvoiceDocument:true
    },true),
    request('sptdaftar',submittedReturns,{...returns,isArchieved:false},true),
    request('sptarsip',submittedReturns,{...returns,isArchieved:true},true),
    request('sptbelum','/returnsheet/api/returnsheetsnotsubmitted/data',{
      ...grid(), ...taxOwner, PageSource:'ReturnsheetCoreNotSubmitted'
    },true),
    request('bbsaldo',accounting+'totaldata',{
      ...taxOwner, Filters:[{PropertyName:'Amount',Value:0,MatchMode:'notEquals'}],
      Log:true, PageSource:'AccountingCoreTotal'
    })
  ];
}

function ledgerRequests(plan, taxpayerId, includeCancelled) {
  const months = plan.months.map(ledgerCode);
  const years = plan.years.map(year=>ledgerCode(year+'-01-12'));
  const owner = {TaxpayerAggregateIdentifier:taxpayerId};
  return [...months,...years].flatMap(periodCode=>{
    const year = Number(periodCode.slice(-4));
    const filters = [
      {PropertyName:'PeriodCode',Value:periodCode,MatchMode:'equals',CaseSensitive:true,AsString:false},
      {PropertyName:'Amount',Value:0,MatchMode:'notEquals',CaseSensitive:true,AsString:false}
    ];
    if(!includeCancelled)filters.push({PropertyName:'IsCancelled',Value:'0',MatchMode:'equals'});
    return [
      request('bb',accounting+'list',{...grid({sort:'PostingDate',order:-1,filters}),...owner},true,{
        key:'bb/'+periodCode, periodCode, year
      }),
      request('bbtotal',accounting+'total',{...owner,Filters:filters,PageSource:'AccountingCoreTotal'},false,{
        key:'bbtotal/'+periodCode, periodCode, year
      })
    ];
  });
}

function withholdingRequests(plan) {
  return plan.years.flatMap(year=>withholdingKinds.map(kind=>request(
    'bplawan','/report/api/returnsheet/tinwithholdingslipsreport-list',{
      ...grid({language:'en-US'}), Rows:withholdingPageSize, IncomeRecipientTin:plan.wp,
      TaxYear:year+'-01-01T00:00:00+07:00', TaxPeriod:null,
      WithholdingSlipsType:kind, WithholderTin:null, WithholdingSlipsNumber:null, WithholdingSlipsStatus:null
    },true,{key:'bplawan/'+year+'/'+kind,year,kind}
  )));
}

function issuedWithholdingRequests(plan) {
  return plan.months.flatMap(month=>issuedWithholdingKinds.map(kind=>{
    const periodCode=ledgerCode(month);
    return request('bpterbit',issuedWithholdingPath,{
      ...grid(),Rows:issuedWithholdingPageSize,WithholderTin:plan.wp,TaxPeriod:periodCode,WithholdingSlipsType:kind
    },true,{
      key:'bpterbit/'+month+'/'+kind,packagePath:'bukti-potong-terbit/'+month+'/'+kind+'.json',
      periodCode,year:Number(month.slice(0,4)),kind
    });
  }));
}

export function directSourceRequests(plan,taxpayerId,includeCancelled=false) {
  const selected = new Set(plan.sources);
  if(selected.has('sptisi'))selected.add('sptdaftar');
  const requests = taxpayerRequests(taxpayerId);
  if(selected.has('bb')||selected.has('bbtotal'))requests.push(...ledgerRequests(plan,taxpayerId,includeCancelled));
  if(selected.has('bplawan'))requests.push(...withholdingRequests(plan));
  if(selected.has('bpterbit'))requests.push(...issuedWithholdingRequests(plan));
  return requests.filter(item=>selected.has(item.source));
}
