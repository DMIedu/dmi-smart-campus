'use strict';
const E=deskEngine(), $=id=>document.getElementById(id), value=id=>$(id).value, set=(id,t)=>$(id).textContent=t;
const cash=E.money, day=()=>E.clock().slice(0,10), sum=list=>list.reduce((n,r)=>n+r.amount,0);
const button=(title,fn,cls='')=>{const x=document.createElement('button');x.type='button';x.textContent=title;x.onclick=fn;x.className=cls;return x};
function item(tag,text,cls=''){const e=document.createElement(tag);e.textContent=text;e.className=cls;return e}
function download(name,data,type){
  const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function modal(title,help,body,buttons){
  set('mt',title);set('mh',help);set('mb',body);$('actions').replaceChildren(...buttons);
  if(!$('modal').open)$('modal').showModal();
}
$('cancel').onclick=()=>$('modal').close();
let database,mem,students=[],receipts=[],state,chosen,view='new',busy=false,exportData=[],selectedReceipt=null;
const branch=()=>value('branch');
const branchRows=()=>receipts.filter(r=>r.branch===branch());
const selectStudent=()=>students.find(s=>s.branch===branch()&&s.id===value('student'));
const dbKey='dmi-desk-sandbox-v14-1';
function openDB(){
 return new Promise((resolve,reject)=>{
  const q=indexedDB.open(dbKey,1);
  q.onupgradeneeded=()=>q.result.createObjectStore('data');
  q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
  q.onblocked=()=>reject(Error('Practice storage unavailable'));
 });
}
function initial(){return {day:day(),revision:crypto.randomUUID(),receipts:[]}}
function transact(change){
 if(!database){mem=change(mem);return Promise.resolve(mem)}
 return new Promise((resolve,reject)=>{
  const tx=database.transaction('data','readwrite'),store=tx.objectStore('data'),q=store.get('desk');
  let result,error;
  q.onsuccess=()=>{try{result=change(q.result);if(result!==q.result)store.put(result,'desk')}catch(e){error=e;tx.abort()}};
  tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(error||Error('Storage unavailable. Check receipts before trying again.'));
 });
}
let revision,seedDay;
const online=typeof google!=='undefined' && google.script && google.script.run;
function hosted(q=null){
 return new Promise((resolve,reject)=>google.script.run.withSuccessHandler(data=>{
  try{
   for(const r of data.receipts)r.eml=deskEmail(r,r.id.toLowerCase()+'@example.invalid',btoa);
   resolve(data);
  }catch(e){reject(e)}
 }).withFailureHandler(()=>reject(Error('Refresh and check receipt history before retrying.'))).deskPilot(q));
}
function adopt(data){
 seedDay=data.day;revision=data.revision;students=E.sample(data.day);receipts=data.receipts;
 const id=value('student');
 $('student').replaceChildren(...students.filter(s=>s.branch===branch()).map(s=>new Option(s.id+'  ·  '+s.course,s.id)));
 if(students.some(s=>s.branch===branch()&&s.id===id))$('student').value=id;
 render();
}
async function refresh(){
 try{adopt(online?await hosted():await transact(d=>d||initial()));set('msg','')}catch(e){set('msg',e.message)}
}
function preview(){
 const amt=$('amount').valueAsNumber,ok=state&&Number.isSafeInteger(amt)&&amt>0&&amt<=state.balance;
 set('after',ok?cash(state.balance-amt):'—');$('review').disabled=!ok||busy;
}
function receiptPanel(){
 const r=branchRows().find(x=>x.id===value('student')&&x.serial===value('history'));
 chosen=r;
 for(const id of ['paper','files','sendbox','history'])$(id).hidden=!r;
 $('empty').hidden=!!r;
 const p=$('paper');p.replaceChildren();
 if(!r)return;
 const head=item('div','','head');head.append(item('h3','DMI Computer Education'),item('small',r.label+'   /   '+r.stamp+' SLST'));
 const body=item('div','','body');
 function line(a,b,cls=''){const l=item('div','','line '+cls);l.append(item('span',a),item('strong',b));body.append(l)}
 body.append(item('span','Practice only · Not valid for payment','tag warn'));
 line('Receipt',r.serial);line(r.name,r.id);body.append(item('p',r.course,'muted'));
 line('Total incl. registration',cash(r.total));line('Previous balance',cash(r.before));
 line('Received · '+r.method,cash(r.amount),'paid');line('Total paid',cash(r.paid));line('New balance',cash(r.after));
 body.append(item('div',r.next?'Next unpaid: '+cash(r.next.amount)+' due '+r.next.due:'Paid in full','note'));
 p.append(head,body);
 set('draft','PDF attached to unsent draft · '+selectStudent().email);
}
function render(){
 if(!students.length)return;
 const s=selectStudent();state=E.account(s,receipts,day());
 set('date',day()+' · Sri Lanka');set('studentName',s.name);set('reg',s.id);set('course',s.course+' · '+cash(s.fee)+' + '+cash(s.registration)+' registration');
 set('total',cash(state.total));set('paid',cash(state.paid));set('balance',cash(state.balance));
 set('badge',state.days>34?'Manager approval':state.days?'Warning':state.balance?'Current':'Paid');
 $('badge').className='tag '+(state.days>34?'over':state.days?'warn':'');
 set('feeNote',!state.balance?'Paid in full.':state.days?cash(state.overdue)+' overdue · '+state.days+' days since '+state.first.due+'. '+(state.days>34?'Approval needed for attendance. Payment is still allowed.':'Attendance allowed with a reminder.'):'Next unpaid instalment · '+cash(state.first.amount)+' due '+state.first.due);
 $('amount').value='';$('amount').max=state.balance;$('amount').disabled=state.balance===0;preview();
 $('schedule').replaceChildren(...state.rows.map(row=>tableRow([row.due,cash(row.amount),cash(row.remaining)])));
 const rows=branchRows(),mine=rows.filter(x=>x.id===s.id).reverse(),today=rows.filter(r=>r.stamp.slice(0,10)===day());
 $('history').replaceChildren(...mine.map(r=>new Option(r.serial,r.serial)));
 if(selectedReceipt&&mine.some(x=>x.serial===selectedReceipt))$('history').value=selectedReceipt;
 selectedReceipt=null;receiptPanel();set('todayTotal',cash(sum(today)));set('branchCount',today.length+' practice receipt(s) today. Earlier payments excluded.');
 if(view!=='new')report();
}
function tableRow(values,tag='td'){
 const row=document.createElement('tr');for(const v of values){const c=document.createElement(tag);if(typeof v==='object')c.append(v);else c.textContent=v;row.append(c)}return row;
}
function switchView(name){
 view=name;for(const z of ['new','ledger','students'])$(z+'Tab').setAttribute('aria-pressed',String(name===z));
 $('desk').hidden=name!=='new';$('report').hidden=name==='new';$('search').value='';set('msg','');render();
}
function report(){
 const ledger=view==='ledger', f=value('search').toLowerCase().trim();
 $('dateLabel').hidden=!ledger;
 set('reportTitle',E.branches[branch()].name+' · '+(ledger?'Daily collection':'Student balances'));
 const cols=ledger?['Receipt','Student ID','Time','Method','Amount','Balance']:['Registration','Course','Paid','Balance','Overdue','Days late'];
 const data=ledger?branchRows().filter(r=>r.stamp.slice(0,10)===value('filterDate')).reverse():students.filter(s=>s.branch===branch());
 const rows=data.filter(r=>[r.name,r.id,r.serial,r.course].join(' ').toLowerCase().includes(f));
 const values=rows.map(r=>{if(ledger)return [r.serial,r.id,r.stamp.slice(11),r.method,r.amount,r.after];
 const a=E.account(r,receipts,day());return [r.id,r.course,a.paid,a.balance,a.overdue,a.days]});
 exportData=[cols,...values];$('cols').replaceChildren(tableRow(cols,'th'));
 $('rows').replaceChildren(...values.map((a,i)=>tableRow(a.map((v,k)=>k===0?button(v,()=>{
 $('student').value=rows[i].id;selectedReceipt=rows[i].serial;switchView('new')}):typeof v==='number'&&(ledger||k!==5)?cash(v):v))));
 set('reportSummary',ledger?rows.length+' receipt(s) · '+cash(sum(rows))+' collected · Cash '+cash(sum(rows.filter(x=>x.method==='Cash')))+' · Card '+cash(sum(rows.filter(x=>x.method==='Card')))+' · Transfers '+cash(sum(rows.filter(x=>x.method==='Bank transfer'))):rows.length+' students · '+cash(values.reduce((n,r)=>n+r[3],0))+' outstanding');
}
$('payForm').onsubmit=e=>{
 e.preventDefault();if(busy||$('review').disabled)return;
 const s=selectStudent(),q={branch:branch(),id:s.id,request:crypto.randomUUID(),amount:$('amount').valueAsNumber,expected:state.balance,method:value('method')},rev=revision;
 const save=button('Confirm practice payment',async()=>{
 if(busy)return;busy=true;save.disabled=true;$('cancel').disabled=true;$('modal').oncancel=e=>e.preventDefault();
 try{
  const data=online?await hosted({...q,revision:rev}):await transact(d=>{
    if(!d||d.revision!==rev)throw Error('Ledger changed. Refresh and check the latest balance.');
    const {receipt,replay}=E.prepare({role:'reception',active:true,id:'Practice desk',branch:q.branch},E.sample(d.day),d.receipts,q,E.clock());
    if(replay)return d;
    const eml=deskEmail(receipt,s.email,btoa);
    return {...d,receipts:[...d.receipts,{...receipt,eml}]};
  });
  selectedReceipt=data.receipts.find(r=>r.request===q.request).serial;adopt(data);
  set('msg','Saved '+chosen.serial+' · PDF and email draft ready. No message sent.');
 }catch(err){set('msg',err.message)}
 finally{busy=false;$('cancel').disabled=false;$('modal').oncancel=null;$('modal').close();preview()}
 },'primary');
 modal('Review payment','Practice only. No money will be collected.',[E.branches[q.branch].name+' · '+q.id,s.course,q.method+' · '+cash(q.amount),'Balance after payment '+cash(q.expected-q.amount)].join('\n'),[save]);
};
$('amount').oninput=preview;$('history').onchange=receiptPanel;
$('student').onchange=()=>{set('msg','');render()};$('branch').onchange=()=>{set('msg','');$('search').value='';adopt({day:seedDay,revision,receipts})};
$('pdf').onclick=()=>download(chosen.serial+'.pdf',deskPdf(chosen),'application/pdf');
$('print').onclick=()=>window.print();
$('mail').onclick=()=>{const r=chosen;modal('Email receipt','Unsent practice email. The file contains the PDF attachment.','To: '+selectStudent().email+'\n\n'+E.message(r),[button('Download .eml',()=>download(r.serial+'.eml',r.eml,'message/rfc822'),'primary')])};
$('wa').onclick=()=>{
 const r=chosen,body=E.message(r),copy=button('Copy message',async()=>{
   try{await navigator.clipboard.writeText(body);copy.textContent='Copied'}catch{set('mh','Select the message below and copy it manually.')}
 });
 const controls=[button('Open WhatsApp draft',()=>window.open('https://wa.me/?text='+encodeURIComponent(body),'_blank','noopener,noreferrer'),'primary'),copy,button('Download PDF',()=>download(r.serial+'.pdf',deskPdf(r),'application/pdf'))];
 if(typeof File==='function'&&navigator.canShare){
 const files=[new File([deskPdf(r)],r.serial+'.pdf',{type:'application/pdf'})];
 if(navigator.canShare({files}))controls.push(button('Share PDF…',async()=>{try{await navigator.share({files})}catch(e){if(e.name!=='AbortError')set('mh','Download the PDF and attach it manually.')}}));
 }
 modal('WhatsApp · '+r.label,'Sample only. Use your own test chat. Check the connected branch account before sharing. Attach the PDF separately if needed.',body,controls);
};
for(const n of ['new','ledger','students'])$(n+'Tab').onclick=()=>switchView(n);
$('filterDate').value=day();$('filterDate').onchange=report;$('search').oninput=report;
$('export').onclick=()=>download(E.branches[branch()].prefix+'-'+view+'-'+(view==='ledger'?value('filterDate'):day())+'.csv',exportData.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv');
$('refresh').onclick=refresh;
$('reset').onclick=()=>modal('Reset practice?','Both branches will be reset in this browser.','This removes sample receipts and restores opening payments.',[button('Reset both branches',async()=>{adopt(await transact(()=>initial()));$('modal').close();set('msg','Practice reset.')})]);
(async()=>{
 if(online){$('reset').hidden=true;set('storage','Private training ledger · Google Apps Script');await refresh();return}
 try{database=await openDB();set('storage','Practice data saved in this browser')}catch{set('storage','Temporary practice · Data clears on refresh')}
 await refresh();
})();
