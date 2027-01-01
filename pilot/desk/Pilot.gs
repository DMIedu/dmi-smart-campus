// Isolated training project only. Never attach to the live Fees or Campus workbooks.
// Keep the deployment editor-only. Each Google user gets their own synthetic records.
function deskTransaction_(q,employee,store,lock,stamp,makeId,trigger) {
  const E=deskEngine();
  if(!employee||employee.active!==true||!employee.id||!['admin','reception'].includes(employee.role))throw Error('Sign in again');
  if(!lock.tryLock(8000))throw Error('Busy. Refresh the ledger before retrying.');
  let record=null, result;
  try {
    let setup=store.getProperty('training.v14');
    if(!setup){
      setup=JSON.stringify({revision:makeId(),day:stamp.slice(0,10)});
      store.setProperty('training.v14',setup);
    }
    const meta=JSON.parse(setup),keyPrefix='v14.'+meta.revision+'.';
    const all=store.getProperties();
    const ledger=Object.keys(all).filter(k=>k.startsWith(keyPrefix)).map(k=>JSON.parse(all[k])).sort((a,b)=>a.stamp.localeCompare(b.stamp)||a.seq-b.seq);
    if(q){
      if(q.revision!==meta.revision)throw Error('Practice ledger was reset. Refresh before continuing.');
      const next=E.prepare(employee,E.sample(meta.day),ledger,q,stamp);
      if(!next.replay){
        if(ledger.length>=150)throw Error('Training limit reached. Use a fresh sandbox.');
        record=next.receipt;
        deskPdf(record);
        const key=keyPrefix+record.request;
        store.setProperty(key,JSON.stringify(record));
        ledger.push(record);
      }
    }
    result={revision:meta.revision,day:meta.day,receipts:ledger.filter(r=>employee.role==='admin'||employee.branch===r.branch)};
  } finally {lock.releaseLock()}
  // Run only after durable commit. No message is sent by the default training adapter.
  if(record && trigger){
    try{result.delivery=trigger(record)}catch(e){result.delivery='CHECK_DELIVERY'}
  }
  return result;
}
function deskPilot(q){
  const account={active:true,role:'admin',id:'Practice desk'};
  return deskTransaction_(q,account,PropertiesService.getUserProperties(),LockService.getUserLock(),
    deskEngine().clock(),()=>Utilities.getUuid(),null);
}
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Desk').setTitle('DMI | Billing practice').addMetaTag('viewport','width=device-width, initial-scale=1');
}
