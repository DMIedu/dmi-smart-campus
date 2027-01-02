'use strict';
// Local test only. Input is a pair of de-identified audit fixtures from the same read.
// Never accepts Campus tokens or passwords. No remote clients, persistent users or outbound requests.
const fs=require('node:fs'), http=require('node:http'), assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const build=require('./build-reception.cjs');
const source=fs.readFileSync(__dirname+'/ReceptionTest.gs','utf8');
const render=fs.readFileSync(__dirname+'/receipt.js','utf8');
const engine=fs.readFileSync(__dirname+'/engine.js','utf8');
const {deskEngine,deskPdf}=new Function(engine+'\n'+render+'\nreturn {deskEngine,deskPdf}')();
const E=deskEngine();
const branches={'BR-NLI':'NLI','BR-C005':'KIL'};
const at=Date.now();
const fixtures=JSON.parse(fs.readFileSync(0,'utf8').trim().replace(/^\uFEFF/,''));
assert.equal(fixtures.length,2);
const sameKeys=(obj,keys)=>assert.deepEqual(Object.keys(obj).sort(),keys.sort());
const pair=new Map();
for(const entry of fixtures){
  sameKeys(entry,['session','staff']);
  let {staff:s,session:l}=entry;
  sameKeys(s,['UserID','Username','BranchID','Role','Status']);
  sameKeys(l,['UserID','Username','BranchID','Role','CreatedAt','ExpiresAt']);
  assert.match(s.UserID,/^test-staff-[01]$/);assert.match(s.Username,/^desk-[01]$/);
  for(const key of ['UserID','Username','BranchID','Role'])assert.equal(s[key],l[key]);
  assert.equal(s.Status,'Active');assert.equal(s.Role,'reception');
  assert(Object.hasOwn(branches,s.BranchID));assert(Date.parse(l.CreatedAt)<=at&&at<Date.parse(l.ExpiresAt));
  pair.set(s.BranchID,entry);
}
assert.equal(pair.size,2);assert.notEqual(fixtures[0].staff.UserID,fixtures[1].staff.UserID);
function newDesk(){
 const db=new Map();
 const props={getKeys:()=>[...db.keys()],getProperty:k=>db.get(k),setProperty:(k,v)=>db.set(k,v)};
 let busy=false;
 const lock={tryLock:()=>busy?false:(busy=true),releaseLock:()=>{busy=false}};
 const route=new Function('requestExactRow_','CONFIG','LockService','PropertiesService','Utilities',source+'\nreturn receptionTestV14_;')(
 (tab,key,id)=>{assert.equal(tab,'ReceptionUsers');assert.equal(key,'UserID');return fixtures.find(e=>e.staff.UserID===id)?.staff},
 {SHEETS:{RECEPTION_USERS:'ReceptionUsers'}},{getScriptLock:()=>lock},{getScriptProperties:()=>props},{getUuid:randomUUID});
 function run(l,q,now=Date.now()){
   if(!l||!(Date.parse(l.CreatedAt)<=now&&now<Date.parse(l.ExpiresAt)))return {success:false};
   return route('POST',q,{userId:l.UserID,username:l.Username,role:l.Role,branchId:l.BranchID});
 }
 return {db,run};
}
const scenarios=[];
function check(){
 const {db,run}=newDesk();
 for(const [b,p] of Object.entries(branches)){
  const l=pair.get(b).session,other=fixtures.find(e=>e.session.BranchID!==b).session;
  const info={branch:b,operation:'load'},nli=p==='NLI';
  const no=(u,q,t)=>{const before=[...db];assert.equal(run(u,q,t).success,false);assert.deepEqual([...db],before)};
  no(null,info);no(l,info,Date.parse(l.ExpiresAt));no(l,info,Date.parse(l.CreatedAt)-1);
  no(other,info);no({...l,Role:'admin'},info);no({...l,BranchID:other.BranchID},{...info,branch:other.BranchID});
  const initial=run(l,info);assert(initial.success);assert.equal(initial.receipts.length,0);
  const bill={branch:b,id:p+'-TEST-01',expected:nli?29000:20000,amount:nli?5000:3000,request:randomUUID(),method:'Cash',revision:initial.revision};
  const q={operation:'record',branch:b,bill};
  no(other,q);no(l,{...q,bill:{...bill,branch:other.BranchID}});no(l,{...q,bill:{...bill,id:'UNKNOWN'}});
  const res=run(l,q);assert(res.success&&res.practice);assert.equal(res.receipts.length,1);
  const [r]=res.receipts;
  assert.equal(r.serial,p+'-0001');assert.equal(r.after,nli?24000:17000);
  assert.equal(r.total,r.fee+r.registration);assert.equal(r.paid,r.opening+r.amount);
  assert.equal(r.total-r.paid,r.after);
  assert.deepEqual(run(l,q).receipts,[r]);no(l,{...q,bill:{...bill,request:randomUUID()}});
  no(l,{operation:'send',branch:b});no(other,info);
  const pdf=deskPdf(r),msg=E.message(r);
  for(const s of [r.serial,E.money(r.after),E.money(r.amount)])assert(pdf.includes(s)&&msg.includes(s));
  assert(pdf.includes('PRACTICE ONLY')&&msg.includes('TRAINING ONLY'));
  assert.equal(pdf.slice(+pdf.match(/startxref\n(\d+)/)[1],+pdf.match(/startxref\n(\d+)/)[1]+4),'xref');
  assert.deepEqual(run(l,info).receipts,[r]);
  scenarios.push({branch:b,serial:r.serial,after:r.after,amount:r.amount,created:l.CreatedAt});
 }
 assert.equal(db.size,4);console.log('Isolated audit replay passed. No live sign-in or external requests.',JSON.stringify(scenarios));
}
check();
if(process.argv.includes('--serve')){
 const {run}=newDesk(),sessions=new Map();
 const page=build(false).replace('<script src="js/reception-test-stage.js"></script>','')
 .replace('receptionUI(typeof receptionStage==="function"?receptionStage():{});',`
 document.getElementById('mode').textContent='ISOLATED TEST  /  SIGN-IN RECORD REPLAY';
 const branch="BRANCH_KEY";
 receptionUI({branch,call:async q=>{
  const r=await fetch('./practice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(q)});
  if(!r.ok)throw Error();return r.json();
 }});
 `);
 let host;
 const server=http.createServer(async(req,res)=>{
   const end=(status,body='',mime='text/plain')=>{res.writeHead(status,{'content-type':mime+'; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',
     'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"});res.end(body)};
   try{
    if(req.headers.host!==host||req.socket.remoteAddress!=='127.0.0.1')return end(403);
    const match=/^\/(NLI|KIL)\/(practice)?$/.exec(req.url);
    if(!match)return end(404);
    const p=match[1],b=Object.keys(branches).find(k=>branches[k]===p),l=pair.get(b).session;
    if(req.method==='GET'&&!match[2]){
     const sid=randomUUID();
     sessions.set(sid,{login:l,until:Date.now()+900000});
     res.setHeader('Set-Cookie','dmi_replay='+sid+'; Path=/'+p+'/; HttpOnly; SameSite=Strict; Max-Age=900');
     return end(200,page.replace('BRANCH_KEY',b),'text/html');
    }
    if(req.method!=='POST'||!match[2]||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return end(403);
    const sid=(req.headers.cookie||'').match(/(?:^|; )dmi_replay=([a-f0-9-]+)/)?.[1];
    const login=sessions.get(sid);
    if(!login||login.login!==l||login.until<=Date.now())return end(403);
    let body='';for await(const chunk of req){body+=chunk;if(body.length>2048)return end(413)}
    const q=JSON.parse(body),result=run(login.login,q);
    if(result.success&&q.operation==='record')console.log('Browser practice receipt',result.receipts.at(-1).serial,result.receipts.at(-1).after,'branch count',result.receipts.length);
    return end(result.success?200:403,JSON.stringify(result),'application/json');
   }catch(_){return end(400)}
 });
 server.listen(0,'127.0.0.1',()=>{host='127.0.0.1:'+server.address().port;console.log('Local rehearsal only: http://'+host+'/NLI/  http://'+host+'/KIL/')});
 setTimeout(()=>server.close(),15*60000).unref();
}
