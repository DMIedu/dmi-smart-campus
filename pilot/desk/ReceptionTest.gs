// Private handler for the Smart Campus POST router. No doGet or doPost override.
// Only fictional accounts from deskEngine. No Fees, email or attendance APIs.
function receptionTestV14_(method,params,user) {
  return receptionTrainingV14_({
    staff:id=>requestExactRow_(CONFIG.SHEETS.RECEPTION_USERS,'UserID',id),
    lock:()=>LockService.getScriptLock(),
    store:()=>PropertiesService.getScriptProperties(),
    uuid:()=>Utilities.getUuid(),
    clock:()=>trainingEngineV14_().clock()
  },method,params,user);
}

function receptionTrainingV14_(svc,method,params,user) {
  const denied={success:false,error:'Test billing requires an active pilot reception login.'};
  const unavailable={success:false,error:'Test ledger unavailable. Refresh before trying again.'};
  const branches=['BR-NLI','BR-C005'];
  if(method!=='POST'||!params||!user||user.role!=='reception'||!user.userId||
     !branches.includes(user.branchId))return denied;
  const b=user.branchId;
  const input=params.bill;
  if(!['load','record'].includes(params.operation)||params.branch!==b||
     (params.operation==='load'&&input!==undefined)||
     (params.operation==='record'&&(!input||input.branch!==b)))return denied;
  if(input && (typeof input.request!=='string'||!(/^[a-f0-9-]{36}$/i.test(input.request))||
     Object.keys(input).some(k=>!['amount','branch','method','request','id','expected','revision'].includes(k))))return denied;
  let lock;
  try{
    lock=svc.lock();
    if(!lock.tryLock(5000))return unavailable;
  }catch(_){return unavailable}
  try{
    const u=svc.staff(user.userId);
    if(!u || u.Status!=='Active'||u.Role!=='reception'||u.BranchID!==b||
       String(u.UserID)!==String(user.userId)||!u.Username||u.Username!==user.username)return denied;
    const db=svc.store(),stamp=svc.clock(),prefix='DMI_RECEIPT_PRACTICE_V14.'+b+'.';
    const engine=trainingEngineV14_();
    let setup=db.getProperty(prefix+'setup');
    if(!setup){
      if(input||db.getKeys().some(k=>k.startsWith(prefix)))return unavailable;
      setup=JSON.stringify({day:stamp.slice(0,10),revision:svc.uuid()});
      db.setProperty(prefix+'setup',setup);
    }
    const meta=JSON.parse(setup), students=engine.sample(meta.day).filter(s=>s.branch===b);
    const ledger=db.getKeys().filter(k=>k.startsWith(prefix+'receipt.')).map(key=>{
      const r=JSON.parse(db.getProperty(key));
      if(r.branch!==b||r.training!==true||key!==prefix+'receipt.'+r.request||
         !students.some(s=>s.id===r.id))throw Error('Invalid ledger');
      return r;
    }).sort((a,b)=>a.seq-b.seq);
    if(ledger.some((r,i)=>r.seq!==i+1))return unavailable;
    if(input){
      if(input.revision!==meta.revision)return unavailable;
      const cashier={role:'reception',id:'Test reception '+engine.branches[b].prefix,active:true,branch:b};
      let prepared;
      try {prepared=engine.prepare(cashier,students,ledger,input,stamp)}
      catch(_){return {success:false,error:'Check the student, amount and current balance. Refresh before retrying.'}}
      if(!prepared.replay){
        if(ledger.length>=60)return {success:false,error:'Training limit reached. Ask the administrator to review the test ledger.'};
        const r=prepared.receipt;
        db.setProperty(prefix+'receipt.'+r.request,JSON.stringify(r));
        ledger.push(r);
      }
    }
    return {success:true,practice:true,branch:b,day:meta.day,revision:meta.revision,receipts:ledger};
  }catch(_){return unavailable}
  finally{lock.releaseLock()}
}

/* DMI Fees V14. Pure ledger and receipt logic, shared with the test server. */
function trainingEngineV14_() {
  'use strict';
  const branches = {'BR-NLI':{name:'Nelliady',prefix:'NLI'},'BR-C005':{name:'Kilinochchi',prefix:'KIL'}};
  const money=n=>'Rs. '+String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',');
  const requireValue=(v,msg)=>{if(!v)throw Error(msg)};
  const safe=n=>Number.isSafeInteger(n)&&n>=0&&n<=99999999;
  function dateOK(s) {
    return typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
      Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
  }
  function clock(now=new Date()){
    const local=new Date(now.getTime()+19800000).toISOString();
    return local.slice(0,10)+' '+local.slice(11,19);
  }
  function sample(day) {
    requireValue(dateOK(day),'Invalid training date');
    const offset=d=>new Date(Date.parse(day)+d*86400000).toISOString().slice(0,10);
    return Object.keys(branches).flatMap((branch,i)=>{
      const p=branches[branch].prefix;
      return [0,1,2].map((j)=>{
        const it=i===0?j!==1:j===1;
        const opening=j===2?0:it?6000:5000;
        const amounts=it?[10000,8500,8500,8000]:[8000,8500,8500];
        const id=p+'-TEST-0'+(j+1);
        const start=[-35,-34,0][j];
        return {branch,id,name:'Practice student '+(i*3+j+1),course:it?'Information Technology':'Diploma in English',
          fee:it?34000:24000,registration:1000,opening,
          schedule:amounts.map((amount,k)=>({due:offset(start+k*25),amount})),email:id.toLowerCase()+'@example.invalid'};
      });
    });
  }
  function status(s,paid,day){
    requireValue(s && dateOK(day) && safe(s.fee) && safe(s.registration) && safe(s.opening) && safe(paid) && paid>=s.opening,'Check fee record');
    const total=s.fee+s.registration;
    requireValue(safe(total)&&total>0&&paid<=total&&Array.isArray(s.schedule)&&s.schedule.length,'Verify enrolment');
    let left=paid,sum=0,overdue=0,days=0,first=null,prev='';
    const rows=s.schedule.map((x,i)=>{
      requireValue(dateOK(x.due)&&x.due>=prev&&safe(x.amount)&&x.amount,'Verify instalments');
      prev=x.due; sum+=x.amount;
      const used=Math.min(left,x.amount),remaining=x.amount-used;
      left-=used;
      const age=(Date.parse(day)-Date.parse(x.due))/86400000;
      if(remaining&&age>0){overdue+=remaining;days=Math.max(days,age)}
      if(remaining&&!first)first={due:x.due,amount:remaining};
      return {id:s.id+'-'+i,due:x.due,amount:x.amount,remaining};
    });
    requireValue(sum===total,'The schedule does not match the fee total');
    return {total,paid,balance:total-paid,overdue,days,first,rows};
  }
  function account(s,ledger,day){
    const paid=ledger.filter(r=>r.branch===s.branch&&r.id===s.id).reduce((a,r)=>a+r.amount,s.opening);
    return status(s,paid,day);
  }
  function prepare(user,students,ledger,q,stamp) {
    requireValue(user&&user.active===true&&['admin','reception'].includes(user.role)&&user.id,'Sign in again');
    requireValue(q&&typeof q.branch==='string'&&Object.prototype.hasOwnProperty.call(branches,q.branch)&&
      (user.role==='admin'||user.branch===q.branch),'Branch access denied');
    requireValue(typeof q.request==='string'&&/^[a-zA-Z0-9_-]{12,80}$/.test(q.request),'Missing payment reference');
    const old=ledger.find(r=>r.request===q.request);
    if(old){
      requireValue(old.branch===q.branch&&old.id===q.id&&old.amount===q.amount&&old.method===q.method&&old.cashier===user.id,'Reference already used');
      return {receipt:old,replay:true};
    }
    const matches=students.filter(x=>x.branch===q.branch&&x.id===q.id);
    requireValue(matches.length===1,'Check student and branch');
    const s=matches[0],day=stamp.slice(0,10);
    const before=account(s,ledger,day);
    requireValue(q.expected===before.balance,'Balance changed. Refresh before paying.');
    requireValue(safe(q.amount)&&q.amount>0&&q.amount<=before.balance,'Use whole rupees within the current balance.');
    requireValue(['Cash','Card','Bank transfer'].includes(q.method),'Choose a payment method.');
    const state=status(s,before.paid+q.amount,day);
    const branch=branches[s.branch];
    const seq=ledger.filter(r=>r.branch===s.branch).reduce((m,r)=>Math.max(m,r.seq),0)+1;
    requireValue(Number.isSafeInteger(seq)&&seq>0,'Check receipt sequence');
    const serial=branch.prefix+'-'+String(seq).padStart(4,'0');
    requireValue(!ledger.some(r=>r.serial===serial),'Receipt conflict');
    return {replay:false,receipt:Object.freeze({serial,seq,branch:s.branch,label:branch.name,id:s.id,name:s.name,
      course:s.course,stamp,total:state.total,registration:s.registration,fee:s.fee,opening:s.opening,
      before:before.balance,amount:q.amount,paid:state.paid,after:state.balance,next:state.first,
      method:q.method,request:q.request,cashier:user.id,training:true})};
  }
  function message(r){
    return ['DMI Computer Education | '+r.label,(r.training?'TRAINING ONLY | ':'')+'Receipt '+r.serial,
      r.stamp+' (Sri Lanka)',r.course,'Received '+money(r.amount)+' by '+r.method,
      'Balance '+money(r.after),r.next?'Next unpaid instalment: '+money(r.next.amount)+' due '+r.next.due:'Paid in full',
      'Thank you.'].join('\n');
  }
  function phone(raw){
    let n=String(raw||'').replace(/[ ()-]/g,'');
    if(/^07\d{8}$/.test(n))n='94'+n.slice(1);
    n=n.replace(/^\+/,'');
    requireValue(/^947\d{8}$/.test(n),'Verify the Sri Lankan mobile number');
    return n;
  }
  function whatsapp(r,verifiedMobile){
    return 'https://wa.me/'+phone(verifiedMobile)+'?text='+encodeURIComponent(message(r));
  }
  return {branches,money,clock,sample,status,account,prepare,message,whatsapp};
}
