import {isHomeTab} from './app-home-session.js';

const origin='https://coretax.intranet.pajak.go.id';

export function directError(code,message){
  return Object.assign(Error(message),{code});
}

// The browser runs this in its isolated world inside the already signed-in tab.
// Only the validated read response is returned to the extension.
async function readInHome({path,body},allowedPath){
  const home='https://coretax.intranet.pajak.go.id';
  if(location.origin!==home||!/^\/home\/id-ID\/?$/.test(location.pathname))return {status:'scope'};
  if(path!==allowedPath||!/^\/[a-z][a-z0-9]*\/api\/[a-z0-9/-]+$/i.test(path))return {status:'scope'};
  const segments=path.slice(1).split('/');
  if(segments.includes(''))return {status:'scope'};
  if(segments.some(segment=>/^(?:save|submit|delete|update|create|insert|approve|reject|upload|sign|pay|edit|revoke)$/i.test(segment)))
    return {status:'scope'};

  const sessionKey='cats-angular-clientuser:'+home+'/identityprovider:cats-angular-client';
  let auth;
  try{
    auth=JSON.parse(sessionStorage.getItem(sessionKey)??localStorage.getItem(sessionKey)??'null');
  }catch{
    return {status:'auth'};
  }
  if(typeof auth?.access_token!=='string'||!auth.access_token||
      Number.isFinite(auth.expires_at)&&auth.expires_at<=Date.now()/1000)return {status:'auth'};

  try{
    const response=await fetch(path,{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',
      signal:AbortSignal.timeout(45000),headers:{Accept:'application/json','Content-Type':'application/json',
        Authorization:'Bearer '+auth.access_token},body});
    if(response.status===401||response.status===403)return {status:'auth'};
    if(!response.ok)return {status:'http',http:response.status};
    const json=await response.text(),data=JSON.parse(json);
    if(data?.IsSuccessful!==true||data.IsDownloadFile===true||data.Content!=null&&data.Content!=='')return {status:'invalid'};
    return {status:'ok',json};
  }catch(error){
    return {status:error.name==='TimeoutError'||error.name==='AbortError'?'timeout':'invalid'};
  }
}

export function directReader(ext,home,checkpoint,allowedPaths){
  return async function read(request,offset){
    if(!allowedPaths.has(request.path))throw directError('DIRECT_SCOPE','Alamat sumber belum termasuk jalur baca.');
    await checkpoint(true);
    const current=await ext.tabs.get(home.id).catch(()=>null);
    if(!isHomeTab(current)||current.pendingUrl&&!isHomeTab({url:current.pendingUrl}))
      throw directError('DIRECT_SCOPE','Beranda Coretax tertutup atau berpindah. Buka kembali beranda untuk melanjutkan.');
    // Chrome's script argument conversion drops null object properties.
    const body=JSON.stringify(offset===undefined?request.body:{...request.body,First:offset});
    const [frame]=await ext.scripting.executeScript({target:{tabId:home.id},func:readInHome,
      args:[{path:request.path,body},request.path],injectImmediately:true});
    await checkpoint(true);
    const result=frame?.result;
    if(result?.status==='ok')return JSON.parse(result.json);
    if(result?.status==='auth')throw directError('DIRECT_AUTH','Sesi Coretax berakhir atau akses baca ditolak. Periksa sesi dan penugasan.');
    if(result?.status==='scope')throw directError('DIRECT_SCOPE','Alamat baca atau tab Coretax tidak cocok dengan penugasan.');
    if(result?.status==='timeout')throw directError('DIRECT_TIMEOUT','Coretax belum merespons dalam batas tunggu.');
    const message=Number.isInteger(result?.http)?'Coretax menjawab HTTP '+result.http+'.':'Coretax belum memberikan respons data yang dapat dibaca.';
    throw directError('DIRECT_SOURCE',message);
  };
}
