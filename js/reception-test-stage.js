// Isolated training origin and Apps Script web app only. Both empty values keep the pilot off.
function receptionStage(){
  'use strict';
  const origin='',endpoint='';
  if(!origin||!endpoint||!origin.startsWith('https://')||location.origin!==origin||
      location.hostname==='dmiedu.github.io'||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint)||
      endpoint.includes('/AKfycbxqd')||(typeof API_URL!=='undefined'&&API_URL!==endpoint))return {};
  try{
    const session=()=>JSON.parse(localStorage.getItem('dmi_user')||'null');
    const staff=session(),token=localStorage.getItem('dmi_token');
    if(!staff?.userId||staff.role!=='reception'||!['BR-NLI','BR-C005'].includes(staff.branchId)||!token)return {};
    return {branch:staff.branchId,async call(q){
      const current=session();
      if(!current||current.role!==staff.role||current.userId!==staff.userId||current.branchId!==staff.branchId||
          q.branch!==staff.branchId||token!==localStorage.getItem('dmi_token'))throw Error('Sign in again');
      const resp=await fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',
        headers:{'Content-Type':'text/plain;charset=utf-8'},
        body:JSON.stringify({action:'receptionTestV14',token,operation:q.operation,branch:staff.branchId,bill:q.bill})});
      if(!resp.ok||token!==localStorage.getItem('dmi_token'))throw Error('Session or network changed');
      return resp.json();
    }};
  }catch(_){return {}}
}
