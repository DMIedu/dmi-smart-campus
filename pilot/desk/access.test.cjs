'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/ReceptionTest.gs','utf8');
const {route,ctx}=(()=>{
 const ctx={staff:[],db:new Map(),busy:false,valid:true};
 const props={getProperty:k=>ctx.db.get(k),getKeys:()=>[...ctx.db.keys()],setProperty(k,v){ctx.db.set(k,v)}};
 const lock={tryLock:()=>{if(ctx.busy)return false;ctx.busy=true;return true},releaseLock:()=>{ctx.busy=false}};
 const route=new Function('requestExactRow_','CONFIG','LockService','PropertiesService','Utilities',source+'\nreturn receptionTestV14_;')(
   (sheet,field,id)=>{assert.equal(sheet,'ReceptionUsers');assert.equal(field,'UserID');return ctx.staff.find(x=>x.UserID===id)},
   {SHEETS:{RECEPTION_USERS:'ReceptionUsers'}},{getScriptLock:()=>lock},{getScriptProperties:()=>props},{getUuid:()=>require('node:crypto').randomUUID()});
 return {route,ctx};
})();
const desks=['BR-NLI','BR-C005'].map((branchId,i)=>{
 const u={userId:'staff-'+i,role:'reception',branchId,username:'test-reception-'+i};
 ctx.staff.push({UserID:u.userId,Role:u.role,BranchID:branchId,Username:u.username,Status:'Active'});
 return u;
});
let count=0;
function equal(a,b){assert.deepEqual(a,b);count++}
function invoke(u,p,method='POST'){return route(method,p,u)}
for(const [i,u] of desks.entries()){
 const branch=u.branchId,other=desks[1-i],p={operation:'load',branch};
 const username=u.username;
 const fail=(identity,param=p,method)=>{const n=ctx.db.size;equal(invoke(identity,param,method).success,false);equal(ctx.db.size,n)};
 fail(null);fail(undefined);fail({...u,role:'admin'});fail({...u,role:'teacher'});fail({...u,role:'student'});
 fail({...u,branchId:'BR-JFN'},{...p,branch:'BR-JFN'});fail({...u,username:'other'});fail({...u,userId:other.userId});
 fail(u,p,'GET');fail(other,p);fail(u,{...p,operation:'send'});fail(u,{...p,bill:{}});
 ctx.staff[i].Status='Inactive';fail(u);ctx.staff[i].Status='Active';
 ctx.staff[i].Role='other';fail(u);ctx.staff[i].Role='reception';
 ctx.staff[i].BranchID=other.branchId;fail(u);ctx.staff[i].BranchID=branch;
 ctx.busy=true;fail(u);ctx.busy=false;
 const init=invoke(u,p);equal(init.success,true);equal(init.receipts,[]);equal(init.branch,branch);
 const prefix=i?'KIL':'NLI',id=prefix+'-TEST-01',amount=i?3000:5000;
 const bill={branch,id,amount,revision:init.revision,request:require('node:crypto').randomUUID(),expected:i?20000:29000,method:'Cash'};
 const request={operation:'record',bill,branch};
 const invalid=change=>fail(u,{...request,bill:{...bill,...change}});
 invalid({branch:other.branchId});invalid({id:'REAL-001'});invalid({id:(i?'NLI':'KIL')+'-TEST-01'});
 invalid({amount:0});invalid({amount:-5});invalid({amount:1.5});invalid({amount:50000});invalid({revision:'old'});
 invalid({role:'admin'});invalid({email:'student@example.invalid'});invalid({method:'bad'});
 const first=invoke(u,request);equal(first.receipts.length,1);equal(first.receipts[0].after,i?17000:24000);
 equal(first.receipts[0].serial,prefix+'-0001');equal(first.receipts[0].training,true);
 equal(invoke(u,request).receipts,first.receipts);invalid({amount:1});
 invalid({request:require('node:crypto').randomUUID()});
 fail(other,request);
 equal(invoke(u,p).receipts.every(r=>r.branch===branch),true);
 equal(JSON.stringify(first).includes(username),false);
 equal(ctx.busy,false);
}
equal(ctx.db.size,4);equal([...ctx.db.keys()].every(k=>k.startsWith('DMI_RECEIPT_PRACTICE_V14.')),true);
console.log(count,'assertions passed for two simulated sessions. No remote requests.');
