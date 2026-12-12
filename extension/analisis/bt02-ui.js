import {bt02Title,reconcileIssuedPayments} from './bt02.js';
import {renderIssuedCheck} from './issued-check-ui.js';
import {el} from './ui.js';

export function renderBt02(target,state,work){
  renderIssuedCheck(target,state,work,{
    code:'BT-02',
    title:bt02Title,
    description:'Bandingkan PPh pada bukti yang berlaku dan setoran buku besar menurut masa pajak dan KAP. Selisih menjadi bahan telaah.',
    groups:reconcileIssuedPayments(state.pkg,state.year),
    origins:['Bukti terbitan','Buku besar','SPT PPh 21/26'],
    coverage:[['Cakupan bukti terbitan','Bukti terbitan'],['Cakupan buku besar','Buku besar']],
    dimension:{column:'KAP',label:'Kode akun pajak (KAP)',all:'Semua KAP',groupLabel:'KAP',missing:'Tanpa KAP'},
    context(row){if(row.Catatan)return el('p',row.Catatan,'hint');}
  });
}
