import {bt01Title,reconcileIssuedReturns} from './bt01.js';
import {renderIssuedCheck} from './issued-check-ui.js';
import {el} from './ui.js';

export function renderBt01(target,state,work){
  renderIssuedCheck(target,state,work,{
    code:'BT-01',
    title:bt01Title,
    description:'Cocokkan nomor bukti yang berlaku dengan lampiran SPT Masa versi terakhir. Hasil pengujian menjadi bahan telaah.',
    groups:reconcileIssuedReturns(state.pkg,state.year),
    origins:['Bukti terbitan','Lampiran SPT','Daftar SPT'],
    coverage:[['Cakupan bukti terbitan','Bukti terbitan'],['Cakupan SPT','SPT']],
    dimension:{column:'Jenis bukti',label:'Jenis bukti potong',all:'Semua jenis bukti',groupLabel:'jenis bukti'},
    context(row){
      const version=row['Pembetulan SPT'];
      if(version!==null)return el('p',version===0?'Versi SPT normal':'Pembetulan SPT '+version,'hint');
    }
  });
}
