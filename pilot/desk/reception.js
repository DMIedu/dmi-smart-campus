function receptionUI(bridge) {
  'use strict';
  const E=deskEngine(), $=id=>document.getElementById(id);
  const text=(id,s)=>$(id).textContent=s, money=E.money, day=()=>E.clock().slice(0,10);
  let branch, students, ledger, revision, student, state, pending, busy=false;
  function lock(value){
    busy=value;
    for(const id of ['student','amount','method','nli','kil','back','confirm','change','refresh','pay'])
      if($(id))$(id).disabled=value;
  }
  function clear() {
    $('desk').hidden=true;
    $('success').hidden=true;
    $('review').hidden=true;
    $('history').replaceChildren();
    $('student').replaceChildren();
    $('save').onclick=null;
    for(const id of ['serial','summary','text','course','total','balance','fee','reg','paid','warning','count','check','preview'])text(id,'');
    pending=student=state=revision=null;
    students=[];ledger=[];
    $('amount').value='';
    $('method').value='Cash';
  }
  function amount() {
    const s=$('amount').value.trim();
    return /^[1-9][0-9]{0,7}$/.test(s)&&Number(s)<=state.balance ? Number(s) : 0;
  }
  function preview(){
    const n=amount();
    $('pay').disabled=!n||busy;
    text('preview',n?'Balance after payment '+money(state.balance-n):state.balance?'Enter whole rupees up to '+money(state.balance)+'.':'Paid in full.');
  }
  function edit(){
    pending=null;
    $('review').hidden=true;
    $('pay').hidden=false;
    for(const id of ['amount','method','student'])$(id).disabled=false;
    preview();
  }
  function choose(){
    student=students.find(s=>s.id===$('student').value);
    state=E.account(student,ledger,day());
    text('course',student.course);
    for(const [id,v] of Object.entries({fee:student.fee,reg:student.registration,total:state.total,paid:state.paid,balance:state.balance}))text(id,money(v));
    text('warning',state.overdue?money(state.overdue)+' overdue. Oldest unpaid instalment due '+state.first.due+' ('+state.days+' days ago).':state.first?'Next payment due '+state.first.due+'.':'Paid in full.');
    $('amount').value=state.paid===student.opening?String(branch==='BR-NLI'?5000:3000):'';
    $('success').hidden=true;
    edit();
  }
  function receipt(r){
    $('success').hidden=false;
    $('draft').open=false;
    text('serial',r.serial+'  ·  Practice receipt');
    text('summary',r.id+'  ·  Paid '+money(r.amount)+'  ·  Balance '+money(r.after));
    text('text',E.message(r));
    $('save').onclick=()=>{
      const url=URL.createObjectURL(new Blob([deskPdf(r)],{type:'application/pdf'}));
      const a=document.createElement('a');
      a.href=url;a.download='DMI_'+r.serial+'_Sample.pdf';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
    };
  }
  function review(){
    if(busy||!amount()||pending)return;
    pending={id:student.id,method:$('method').value,branch,revision,expected:state.balance,amount:amount(),request:crypto.randomUUID()};
    text('check',student.id+' · '+money(pending.amount)+' by '+pending.method+' · '+E.branches[branch].name);
    $('review').hidden=false;
    $('pay').hidden=true;
    $('success').hidden=true;
    for(const id of ['student','amount','method'])$(id).disabled=true;
  }
  function history(){
    const h=$('history');h.replaceChildren();
    text('count',ledger.length?ledger.length+' practice '+(ledger.length===1?'receipt':'receipts')+' · '+money(ledger.reduce((sum,r)=>sum+r.amount,0))+' in sample payments':'No test bills yet for this branch.');
    for(const r of ledger.slice().reverse()){
      const row=document.createElement('div'),desc=document.createElement('span'),button=document.createElement('button');
      row.className='ledger';
      desc.textContent=r.serial+'  ·  '+r.id+'  ·  '+money(r.amount)+'  ·  '+r.method;
      button.className='alt';button.textContent='View receipt';button.onclick=()=>{receipt(r);$('success').scrollIntoView({block:'nearest'})};
      row.append(desc,button);h.append(row);
    }
  }
  async function sync(b,bill=null){
    if(busy||!Object.hasOwn(E.branches,b))return;
    const focus=bill?.id||((branch===b)&&student?.id);
    branch=b;
    lock(true);
    clear();
    text('title',E.branches[b].name+' reception');
    if(bridge.demo){$('chooser').hidden=true;$('back').hidden=false}
    text('msg','Checking the practice ledger…');
    try{
      const q={operation:bill?'record':'load',branch:b};
      if(bill)q.bill=bill;
      const d=await bridge.call(q);
      if(d?.success!==true||d.practice!==true||d.branch!==b||!d.revision||!Array.isArray(d.receipts))throw Error();
      students=E.sample(d.day).filter(s=>s.branch===b);
      if(d.receipts.some(r=>!r||r.branch!==b||r.training!==true||!students.some(s=>s.id===r.id)))throw Error();
      ledger=d.receipts;revision=d.revision;
      const match=bill&&ledger.find(r=>r.request===bill.request&&r.id===bill.id&&r.amount===bill.amount);
      if(bill&&!match)throw Error();
      for(const s of students)$('student').add(new Option(s.id+' · '+s.name,s.id));
      $('student').value=focus||students[0].id;
      lock(false);choose();history();
      if(match)receipt(match);
      text('msg','');$('desk').hidden=false;
      if(match)$('success').scrollIntoView({block:'nearest'});
    }catch(e){
      clear();lock(false);
      text('msg',bill?'Payment status uncertain. Check the receipt list before trying again.':'Cannot open the practice ledger. Check your test session.');
      $('retry').hidden=false;
    }
  }
  const retry=document.createElement('button');
  retry.id='retry';retry.hidden=true;retry.textContent='Reload test ledger';
  retry.onclick=()=>{retry.hidden=true;sync(branch)};
  $('msg').after(retry);
  $('student').onchange=choose;
  $('amount').oninput=preview;
  $('pay').onclick=review;
  $('change').onclick=edit;
  $('confirm').onclick=()=>pending&&sync(branch,pending);
  $('refresh').onclick=()=>sync(branch);
  if(bridge.demo){
    text('mode','OFFLINE PRACTICE');
    text('foot','Simulated sessions only. Reloading the file clears both test ledgers. No messages are sent.');
    $('nli').onclick=()=>sync('BR-NLI');
    $('kil').onclick=()=>sync('BR-C005');
    $('back').onclick=()=>{
      if(busy)return;
      clear();branch=null;
      text('title','Test billing');text('msg','');
      $('chooser').hidden=false;$('back').hidden=true;retry.hidden=true;
    };
  }else if(bridge.branch) return sync(bridge.branch);
  else text('msg','Reception testing is disabled here. Open the isolated test site with a pilot reception session.');
}
