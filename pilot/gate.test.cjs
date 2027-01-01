const assert=require('node:assert/strict');
const fs=require('node:fs');
const gate=new Function(fs.readFileSync(__dirname+'/CampusGate.gs','utf8')+'\nreturn campusGateV14_;')();
for(const branch of ['BR-NLI','BR-C005']){
 let today='2027-02-05',rows=[{id:'a',remaining:500,due:'2027-01-01'}],grants=new Map(),writes=new Set(),available=true,valid=true;
 const users={r:{role:'reception',active:true,id:'r',branch},m:{role:'manager',active:true,id:'m',branch},x:{role:'manager',active:true,id:'x',branch:'BR-JFN'}};
 const service=gate({lock:()=>({tryLock:()=>available,releaseLock(){}}),authenticate:t=>users[t],
 resolveForBranch:(b,q,c)=>({branch,studentId:q,classId:c,enrollmentId:'e'}),
 colomboDay:()=>today,readFees:c=>({...c,verified:true,installments:rows}),
 grantOnce:g=>{if(!grants.has(g.key))grants.set(g.key,g);return true},
 findGrant:k=>grants.has(k)?{...grants.get(k),revoked:false}:null,
 activeManager:()=>valid,writeAttendanceOnce:k=>{if(writes.has(k))return {alreadyMarked:true,success:false};writes.add(k);return {success:true}}});
 const q={qrCode:'test',groupClassId:'class',reason:'verified by manager',managerApproved:true,daysLate:0};
 const scan=(x=q)=>service.scan('r',x), approve=t=>service.approveToday(t,q);
 assert.equal(scan().code,'MANAGER_REQUIRED');assert.equal(writes.size,0);
 assert.equal(approve('r').code,'DENIED');assert.equal(approve('x').code,'DENIED');
 assert.equal(service.approveToday('m',{...q,reason:' '}).code,'INVALID');
 assert.equal(approve('m').success,true);assert.equal(writes.size,0);
 assert.equal(scan({...q,groupClassId:'other'}).code,'MANAGER_REQUIRED');
 assert.equal(scan({...q,qrCode:'other'}).code,'MANAGER_REQUIRED');
 valid=false;assert.equal(scan().code,'MANAGER_REQUIRED');valid=true;
 assert.equal(scan().feeStatus.managerApproved,true);assert.equal(scan().alreadyMarked,true);
 today='2027-02-06';assert.equal(scan().code,'MANAGER_REQUIRED');
 today='2027-02-04';assert.equal(scan().feeStatus.daysLate,34);assert.equal(writes.size,2);
 today='2027-01-02';assert.equal(scan().feeStatus.daysLate,1);
 today='2027-01-01';assert.equal(scan().feeStatus.status,'Pending');
 today='2027-02-06';rows.push({id:'b',remaining:20,due:'2027-02-02'});
 assert.equal(scan().code,'MANAGER_REQUIRED');rows[0].remaining=0;assert.equal(scan().feeStatus.daysLate,4);
 rows[1].remaining=0;assert.equal(scan().feeStatus.status,'Paid');
 rows=[];assert.equal(scan().code,'REVIEW');rows=[{id:'c',remaining:1,due:'2027-02-30'}];
 assert.equal(scan().code,'CHECK');available=false;assert.equal(scan().code,'BUSY');
 console.log(branch,'passed');
}