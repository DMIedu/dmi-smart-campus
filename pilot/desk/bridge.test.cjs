const assert=require('node:assert/strict'),fs=require('node:fs');
const bridge=new Function(['engine.js','receipt.js','FeesBridge.gs'].map(f=>fs.readFileSync(__dirname+'/'+f,'utf8')).join('\n')+';return feesDeskV14_')();
const headers={
  "StudentFees": [
    "EnrollmentID",
    "StudentID",
    "RegistrationNumber",
    "StudentName",
    "CourseID",
    "CourseName",
    "BranchID",
    "TotalFee",
    "Discount",
    "FinalFee",
    "AmountPaid",
    "Balance",
    "Status",
    "EnrolledAt",
    "EnrolledBy",
    "StartDate",
    "ClassesAttended",
    "FeesActive"
  ],
  "Installments": [
    "InstallmentID",
    "EnrollmentID",
    "StudentID",
    "RegistrationNumber",
    "StudentName",
    "InstallmentNumber",
    "DueDate",
    "BaseAmount",
    "PenaltyApplied",
    "AmountDue",
    "AmountPaid",
    "Balance",
    "Status",
    "PaidOn"
  ],
  "Payments": [
    "PaymentID",
    "StudentID",
    "RegistrationNumber",
    "StudentName",
    "EnrollmentID",
    "InstallmentID",
    "Amount",
    "Method",
    "ReferenceNo",
    "ReceiptURL",
    "PaymentDate",
    "RecordedBy",
    "RecordedAt",
    "BranchID",
    "Notes"
  ],
  "Students": [
    "StudentID",
    "RegistrationNumber",
    "StudentName",
    "PhoneNumber",
    "Email",
    "BranchID",
    "Address",
    "Status",
    "CreatedAt"
  ],
  "FeeStructure": [
    "CourseID",
    "CourseName",
    "TotalFee",
    "InstallmentCount",
    "DaysBetween",
    "Penalty",
    "PenaltyAfterDays",
    "Active",
    "Notes",
    "RegistrationFee"
  ],
  "V14Receipts": [
    "Request",
    "Receipt",
    "EnrollmentID",
    "Snapshot"
  ]
};
const data=Object.fromEntries(Object.entries(headers).map(([k,v])=>[k,[v]]));
function add(t,r){data[t].push(headers[t].map(k=>r[k]??''))}
const names=Object.keys(data);
const book={getName:()=> 'DMI V14 TEST - Memory',getId:()=> 'memory',getSheetByName:t=>({
 getSheetId:()=>names.indexOf(t),getDataRange:()=>({getValues:()=>data[t]})})};
let busy=false,fault=false,commits=0,mailCalls=0;
const apply=(id,reqs)=>{
 assert.equal(id,'memory');assert.ok(busy);
 if(fault)throw Error('Write failed');
 const next=structuredClone(data);
 for(const req of reqs){
 const p=req.updateCells||req.appendCells;
 const bytes=p.rows[0].values.map(c=>c.userEnteredValue.numberValue??c.userEnteredValue.stringValue);
 if(p.start)next[names[p.start.sheetId]][p.start.rowIndex][p.start.columnIndex]=bytes[0];
 else next[names[p.sheetId]].push(bytes);
 }
 Object.assign(data,next);commits++;
};
const svc=bridge({
 lock:()=>({tryLock:()=>busy?false:(busy=true),releaseLock:()=>busy=false}),
 validateSession:token=>token?{id:'Desk',role:'reception',active:true,branch:token}:null,
 expectedId:'memory',openPrivateBook:()=>book,now:()=> '2027-01-02 09:30:00',
 atomicWrite:apply,verifyContact:c=>c,email:(r,c)=>{assert.ok(!busy);assert.ok(r.training);mailCalls++;return 'HELD'},whatsapp:()=>null
});
add('FeeStructure',{CourseID:'IT',RegistrationFee:1000});
for(const [i,b] of ['BR-NLI','BR-C005'].entries()){
 const e='TEST-'+i,s='S'+i;
 add('StudentFees',{EnrollmentID:e,StudentID:s,RegistrationNumber:e,StudentName:'Test',CourseID:'IT',CourseName:'Information Technology',BranchID:b,FinalFee:35000,AmountPaid:6000,Balance:29000,FeesActive:'Yes',Status:'Active'});
 add('Students',{StudentID:s,BranchID:b,RegistrationNumber:e});
 [10000,8500,8500,8000].forEach((amount,j)=>add('Installments',{EnrollmentID:e,InstallmentID:e+'-'+j,StudentID:s,InstallmentNumber:j,DueDate:['2027-01-01','2027-01-26','2027-02-20','2027-03-17'][j],AmountDue:amount,AmountPaid:j===0?6000:0,Balance:amount-(j===0?6000:0),Status:'Pending'}));
 const q={branch:b,enrollment:e,expected:29000,amount:5000,request:'testing-00000'+i,method:'Cash'};
 const before=commits;
 assert.throws(()=>svc.run(null,q));assert.throws(()=>svc.run('BR-JFN',q));assert.throws(()=>svc.run(b,{...q,amount:29001}));
 fault=true;assert.throws(()=>svc.run(b,q));fault=false;assert.equal(before,commits);
 const r=svc.run(b,q);assert.equal(r.receipt.after,24000);assert.equal(r.delivery,'HELD');
 assert.deepEqual(r.receipt.allocations.map(a=>a.amount),[4000,1000]);
 assert.equal(r.receipt.serial,i?'KIL-0001':'NLI-0001');
 assert.equal(svc.run(b,q).replay,true);
 assert.equal(commits,before+1);assert.equal(mailCalls,commits);
 assert.throws(()=>svc.run(b,{...q,request:q.request+'extra'}));
 const fin=svc.run(b,{...q,expected:24000,amount:24000,request:q.request+'end'});
 assert.equal(fin.receipt.after,0);assert.equal(svc.run(b,q).receipt.after,24000);
 assert.equal(mailCalls,commits);
}
assert.equal(data.Payments.length,5);assert.equal(data.V14Receipts.length,5);
console.log('Isolated workbook mock passed, 4 atomic writes, 2 branches. No external services called.');