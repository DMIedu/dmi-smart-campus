function receptionUI(bridge) {
  'use strict';
  const E=deskEngine(), $=id=>document.getElementById(id);
  const text=(id,s)=>$(id).textContent=s, money=E.money, day=()=>E.clock().slice(0,10);
  let branch, students, ledger, revision, student, state, pending, busy=false;
  const views=['bill','status','outstanding','reprint','messages'];
  const firstView=typeof location==='undefined'?'bill':new URLSearchParams(location.search).get('view');
  let view=views.includes(firstView)?firstView:'bill';
  const node=(tag,content)=>{const x=document.createElement(tag);x.textContent=content;return x};
  const totalOf=(rows,key)=>rows.reduce((n,row)=>n+row[key],0);
  function status(a){
    if(!a.balance)return 'Paid in full';
    if(a.days>34)return 'Manager review';
    if(a.days>0)return 'Warning';
    return a.first.due===day()?'Due today':'On schedule';
  }
  function cardRows(){
    const today=day();
    return students.map(s=>({s,...E.account(s,ledger,today)}));
  }
  function metrics(){
    const all=cardRows();
    text('payments',money(totalOf(ledger,'amount')));
    text('due',money(totalOf(all,'balance')));
    text('late',money(totalOf(all,'overdue')));
    text('holds',String(all.filter(a=>a.days>34).length));
  }
  function showParts(){
    $('parts').replaceChildren();$('schedule').open=false;
    for(const p of state.rows){
      const row=document.createElement('tr');
      row.append(node('td',p.due),node('td',money(p.amount)),node('td',money(p.remaining)));
      $('parts').append(row);
    }
    const tip=state.days>34?'Manager approval needed for attendance. ':state.days?'Attendance warning. ':'';
    $('warning').className=state.days>34?'hold':state.days?'alert':'';
    text('warning',tip+(state.days?money(state.overdue)+' overdue. Oldest unpaid instalment due '+state.first.due+' ('+state.days+' days ago).':state.first?'Next instalment '+money(state.first.amount)+' due '+state.first.due+'.':'Paid in full.'));
  }
  function openStudent(s){
    if(busy)return;
    $('student').value=s.id;choose();display('bill');
    $('schedule').open=true;
    $('bill').scrollIntoView({block:'nearest'});
  }
  function list(){
    const q=$('find').value.trim().toLowerCase(),f=$('filter').value;
    const rows=cardRows().filter(a=>{
      if(view==='outstanding'&&!a.balance)return false;
      if(f==='open'&&!a.balance||f==='paid'&&a.balance||f==='manager'&&a.days<=34||f==='overdue'&&!a.days)return false;
      return [a.s.id,a.s.name,a.s.course].some(v=>v.toLowerCase().includes(q));
    }).sort((a,b)=>b.days-a.days||a.s.id.localeCompare(b.s.id));
    $('rows').replaceChildren();$('emptylist').hidden=!!rows.length;
    text('found',rows.length+' of '+students.length+' students');
    for(const a of rows){
      const r=document.createElement('tr'),heading=document.createElement('td');
      heading.append(node('b',a.s.id),node('small',a.s.name),node('small',a.s.course));
      r.append(heading);
      const cell=(name,v)=>{const td=node('td',v);td.setAttribute('data-label',name);r.append(td);return td};
      cell('Total fees',money(a.total));cell('Paid',money(a.paid));cell('Balance',money(a.balance));
      cell('Overdue',money(a.overdue));const date=cell('Oldest unpaid',a.first?.due||'—');
      if(a.days)date.append(node('small',a.days+' days late'));
      const flag=cell('Fee status',status(a));flag.className=a.days>34?'manager':a.days?'overdue':'';
      const button=node('button',a.balance?'Open bill':'Details');button.className='light';button.onclick=()=>openStudent(a.s);
      cell('','').append(button);$('rows').append(r);
    }
    text('booknote','Shown balances '+money(totalOf(rows,'balance'))+'  ·  Overdue portion '+money(totalOf(rows,'overdue')));
  }
  function hideReceipt(){
    $('success').hidden=true;$('paper').hidden=true;$('draft').open=false;
    $('save').onclick=$('print').onclick=null;
    for(const id of ['paperTitle','paperBody','serial','summary','subject','emailtext','text','attached','actionlabel'])text(id,'');
  }
  function display(key){
    if(busy||!views.includes(key))return;
    if(pending)edit();
    hideReceipt();
    view=key;
    for(const k of views)$('go-'+k).setAttribute('aria-pressed',String(k===view));
    const book=view==='status'||view==='outstanding';
    $('book').hidden=!book;$('bill').hidden=view!=='bill';$('records').hidden=book;
    $('stats').hidden=view==='messages'||view==='reprint';
    $('booktitle').textContent=view==='status'?'Student Fee Status':'Outstanding List';
    $('historytitle').textContent=view==='messages'?'Email & WhatsApp preview':view==='reprint'?'Receipt Reprint':'Branch receipts';
    $('filter').value=view==='outstanding'?'open':'all';
    for(const option of $('filter').children) option.disabled=view==='outstanding'&&['paid','all'].includes(option.value);
    $('find').value='';$('receiptfind').value='';
    metrics();list();history();
    if(view==='messages'&&ledger.length)receipt(ledger.at(-1));
  }
  for(const k of views)$('go-'+k).onclick=()=>display(k);
  $('firstbill').onclick=()=>display('bill');
  $('find').oninput=list;
  $('find').onkeydown=e=>{
    if(e.key!=='Enter'||busy)return;
    const q=$('find').value.trim().toUpperCase();
    const s=students.find(x=>x.id===q);
    if(s&&$('rows').children.length===1)openStudent(s);
  };
  $('filter').onchange=list;
  $('receiptfind').oninput=()=>{hideReceipt();history()};
  function lock(value){
    busy=value;
    for(const id of ['student','amount','method','nli','kil','back','confirm','change','refresh','pay',...views.map(k=>'go-'+k)])
      if($(id))$(id).disabled=value;
  }
  function clear() {
    $('desk').hidden=true;
    hideReceipt();
    $('rows').replaceChildren();$('parts').replaceChildren();
    $('find').value=$('receiptfind').value='';
    for(const id of ['found','booknote','payments','due','late','holds'])text(id,'');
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
    showParts();
    $('amount').value=state.paid===student.opening?String(branch==='BR-NLI'?5000:3000):'';
    hideReceipt();
    edit();
  }
  function receipt(r){
    $('success').hidden=false;
    $('draft').open=view==='messages';
    text('actionlabel',view==='reprint'?'REPRINT · ORIGINAL NUMBER':view==='messages'?'MESSAGE PREVIEW':'SAMPLE PAYMENT');
    text('subject','Subject — DMI practice receipt '+r.serial+' · '+r.label);
    text('emailtext','Dear '+r.name+',\n\n'+E.message(r));
    text('attached','Sample attachment · DMI_'+r.serial+'_Sample.pdf');
    text('paperTitle',r.label+' · '+r.serial);
    text('paperBody',[r.stamp+' (Sri Lanka)',r.id+' · '+r.name,r.course,'',
      'Course fee   '+money(r.fee),'Registration   '+money(r.registration),'Total   '+money(r.total),'Prior balance   '+money(r.before),
      'Payment   '+money(r.amount)+' · '+r.method,'Total paid   '+money(r.paid),'Balance   '+money(r.after),'',
      r.next?'Oldest unpaid instalment   '+money(r.next.amount)+' due '+r.next.due:'Paid in full','Recorded by '+r.cashier].join('\n'));
    $('paper').hidden=false;
    $('print').onclick=()=>window.print();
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
    hideReceipt();
    for(const id of ['student','amount','method'])$(id).disabled=true;
  }
  function history(){
    const h=$('history');h.replaceChildren();
    text('count',ledger.length?ledger.length+' practice '+(ledger.length===1?'receipt':'receipts')+' · '+money(ledger.reduce((sum,r)=>sum+r.amount,0))+' in sample payments':'No test bills yet for this branch.');
    const q=$('receiptfind').value.trim().toLowerCase();
    const items=ledger.filter(r=>[r.serial,r.id,r.name].some(x=>x.toLowerCase().includes(q)));
    $('searchbox').hidden=!ledger.length;
    $('firstbill').hidden=ledger.length>0||view==='bill';
    if(!ledger.length&&view!=='bill')text('count','Make a test bill to preview or reprint its receipt.');
    if(ledger.length&&!items.length)text('count','No matching receipts in this branch.');
    for(const r of items.reverse()){
      const row=document.createElement('div'),desc=document.createElement('span'),button=document.createElement('button');
      row.className='ledger';
      desc.textContent=r.serial+'  ·  '+r.id+'  ·  '+money(r.amount)+'  ·  '+r.method;
      button.className='alt';button.textContent=view==='messages'?'Preview':view==='reprint'?'Open for reprint':'View receipt';button.onclick=()=>{receipt(r);$('success').scrollIntoView({block:'nearest'})};
      row.append(desc,button);h.append(row);
    }
  }
  async function sync(b,bill=null){
    if(busy||!Object.hasOwn(E.branches,b))return;
    const focus=bill?.id||((branch===b)&&student?.id);
    branch=b;
    lock(true);$('retry').hidden=true;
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
      lock(false);choose();display(bill?'bill':view);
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
    text('mode','RECEPTION · OFFLINE PRACTICE');
    text('foot','Sample data only. Reloading clears both branches. No messages are sent.');
    $('nli').onclick=()=>sync('BR-NLI');
    $('kil').onclick=()=>sync('BR-C005');
    $('back').onclick=()=>{
      if(busy)return;
      clear();branch=null;view='bill';
      text('title','Billing practice');text('msg','');
      $('chooser').hidden=false;$('back').hidden=true;retry.hidden=true;
    };
  }else if(bridge.branch) return sync(bridge.branch);
  else text('msg','Reception testing is disabled here. Open the isolated test site with a pilot reception session.');
}
