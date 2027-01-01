/**
 * Private integration for an isolated V14 Fees workbook. No public Apps Script entry points.
 * The authenticated host supplies every dependency. Do not accept a user object from the page.
 * All writes to this workbook must use a single Apps Script project and its script lock.
 */
function feesDeskV14_(services) {
  const engine=deskEngine();
  const check=(x,m)=>{if(!x) throw Error(m)};
  const single=(arr)=>{check(arr.length===1,'Check enrolment before recording a payment');return arr[0]};
  const money=n=>Number.isSafeInteger(n)&&n>=0;
  function run(token,q){
    const lock=services.lock();
    check(lock.tryLock(6000),'Busy. Refresh and check the receipt history.');
    let snapshot,contact,user,replay=false;
    try{
      user=services.validateSession(token);
      check(user&&user.active===true&&user.id&&['admin','reception'].includes(user.role),'Session required');
      check(['BR-NLI','BR-C005'].includes(q.branch)&&(user.role==='admin'||user.branch===q.branch),'Wrong branch');
      check(typeof q.enrollment==='string'&&q.enrollment.length>0,'Select an enrolment');
      const book=services.openPrivateBook();
      check(book.getId()===services.expectedId && book.getId() && book.getName().startsWith('DMI V14 TEST - '),'Isolated test database required');
      const read=(name,fields)=>{
        const sheet=book.getSheetByName(name);
        check(sheet,'Missing table '+name);
        const [header,...values]=sheet.getDataRange().getValues();
        check(header&&new Set(header).size===header.length&&fields.every(k=>header.includes(k)),'Verify headers in '+name);
        const rows=values.map((cells,i)=>({index:i+1,v:Object.fromEntries(header.map((h,j)=>[h,cells[j]]))}));
        return {sheetId:sheet.getSheetId(),header,rows};
      };
      const enroll=read('StudentFees',['EnrollmentID','StudentID','BranchID','RegistrationNumber','StudentName','CourseName','CourseID','FinalFee','Balance','AmountPaid','FeesActive','Status']);
      const er=single(enroll.rows.filter(x=>x.v.EnrollmentID===q.enrollment)), e=er.v;
      check(e.BranchID===q.branch&&e.StudentID&&e.RegistrationNumber&&/^TEST-/.test(e.EnrollmentID),'Wrong training enrolment');
      const st=single(read('Students',['StudentID','RegistrationNumber','BranchID','Email','PhoneNumber']).rows.filter(x=>x.v.StudentID===e.StudentID)).v;
      check(st.BranchID===q.branch&&st.RegistrationNumber===e.RegistrationNumber,'Check student details');
      const books=read('V14Receipts',['Request','Receipt','EnrollmentID','Snapshot']);
      const history=books.rows.filter(x=>x.v.Request).map(x=>{
        const r=JSON.parse(x.v.Snapshot);
        check(r.request===x.v.Request&&r.serial===x.v.Receipt&&r.enrollment===x.v.EnrollmentID&&
          r.training===true&&Number.isSafeInteger(r.seq)&&r.seq>0&&money(r.amount),'Invalid receipt journal');
        return r;
      });
      check(new Set(history.map(r=>r.serial)).size===history.length&&new Set(history.map(r=>r.request)).size===history.length,'Duplicate receipt journal entry');
      const old=history.find(x=>x.request===q.request);
      if(old){
        check(old.enrollment===q.enrollment&&old.branch===q.branch&&old.cashier===user.id&&old.amount===q.amount&&old.method===q.method,'Conflicting payment reference');
        return {receipt:old,replay:true,delivery:'CHECK_EXISTING'};
      }
      check(e.FeesActive==='Yes'&&!['cancelled','inactive','withdrawn','paid'].includes(String(e.Status).toLowerCase()),'Enrolment on hold');
      const inst=read('Installments',['EnrollmentID','InstallmentID','StudentID','InstallmentNumber','AmountDue','AmountPaid','Balance','Status','DueDate','PaidOn']);
      const stamp=services.now(),day=stamp.slice(0,10);
      const rows=inst.rows.filter(x=>x.v.EnrollmentID===e.EnrollmentID&&x.v.Status!=='Cancelled');
      const asDay=d=>d instanceof Date?services.date(d):String(d);
      rows.sort((a,b)=>asDay(a.v.DueDate).localeCompare(asDay(b.v.DueDate))||a.v.InstallmentNumber-b.v.InstallmentNumber);
      check(new Set(rows.map(x=>x.v.InstallmentID)).size===rows.length,'Duplicate instalment');
      for(const {v} of rows)check(v.InstallmentID&&v.StudentID===e.StudentID&&money(v.AmountDue)&&money(v.AmountPaid)&&money(v.Balance)&&v.AmountPaid+v.Balance===v.AmountDue,'Check instalment balance');
      const reg=single(read('FeeStructure',['CourseID','RegistrationFee']).rows.filter(x=>x.v.CourseID===e.CourseID)).v.RegistrationFee;
      check(money(reg)&&money(e.FinalFee)&&money(e.AmountPaid)&&money(e.Balance)&&e.FinalFee===e.Balance+e.AmountPaid,'Verify total and payments');
      const prior=history.filter(r=>r.enrollment===e.EnrollmentID).reduce((n,r)=>n+r.amount,0);
      const account={id:e.EnrollmentID,branch:q.branch,name:e.StudentName,course:e.CourseName,
        opening:e.AmountPaid-prior,registration:reg,fee:e.FinalFee-reg,
        schedule:rows.map(({v})=>({due:asDay(v.DueDate),amount:v.AmountDue}))};
      const pre=engine.status(account,e.AmountPaid,day);
      check(pre.rows.every((row,i)=>row.remaining===rows[i].v.Balance),'Reconcile payment allocation');
      const normalized=history.map(r=>({...r,id:r.enrollment}));
      const prepared=engine.prepare(user,[account],normalized,{...q,id:e.EnrollmentID},stamp);
      const r=prepared.receipt;
      snapshot={...r,id:e.RegistrationNumber,enrollment:e.EnrollmentID,paymentId:'V14-'+r.serial};
      deskPdf(snapshot);
      const after=engine.status(account,r.paid,day);
      const payments=read('Payments',['PaymentID','StudentID','RegistrationNumber','StudentName','EnrollmentID','InstallmentID','Amount','Method','ReferenceNo','PaymentDate','RecordedBy','RecordedAt','BranchID','Notes']);
      check(!payments.rows.some(x=>x.v.PaymentID===snapshot.paymentId||x.v.ReferenceNo===q.request),'Check payment history');
      const requests=[];
      const cell=v=>({userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v??'')}});
      const update=(t,x,obj)=>Object.keys(obj).forEach(field=>{
        const col=t.header.indexOf(field);check(col>=0,'Missing '+field);
        requests.push({updateCells:{start:{sheetId:t.sheetId,rowIndex:x.index,columnIndex:col},rows:[{values:[cell(obj[field])]}],fields:'userEnteredValue'}});
      });
      const append=(t,obj)=>requests.push({appendCells:{sheetId:t.sheetId,rows:[{values:t.header.map(k=>cell(obj[k]))}],fields:'userEnteredValue'}});
      const allocations=[];
      rows.forEach((row,i)=>{
        const balance=after.rows[i].remaining,applied=row.v.Balance-balance;
        if(applied<=0)return;
        allocations.push({id:row.v.InstallmentID,amount:applied});
        update(inst,row,{Balance:balance,AmountPaid:row.v.AmountPaid+applied,Status:balance?(after.rows[i].due<day?'Overdue':'Partial'):'Paid',PaidOn:balance?'':day});
      });
      check(allocations.reduce((n,a)=>n+a.amount,0)===r.amount,'Allocation mismatch');
      snapshot.allocations=allocations;
      update(enroll,er,{AmountPaid:r.paid,Balance:r.after,Status:r.after?e.Status:'Paid'});
      append(payments,{PaymentID:snapshot.paymentId,StudentID:e.StudentID,RegistrationNumber:e.RegistrationNumber,
        StudentName:e.StudentName,EnrollmentID:e.EnrollmentID,InstallmentID:allocations.length===1?allocations[0].id:'',
        Amount:r.amount,Method:r.method,ReferenceNo:r.request,PaymentDate:day,RecordedBy:user.id,RecordedAt:stamp,
        BranchID:q.branch,Notes:JSON.stringify(allocations)});
      append(books,{Request:r.request,Receipt:r.serial,EnrollmentID:e.EnrollmentID,Snapshot:JSON.stringify(snapshot)});
      services.atomicWrite(book.getId(),requests);
      contact={id:e.RegistrationNumber,branch:e.BranchID,email:st.Email,mobile:st.PhoneNumber};
    }finally{lock.releaseLock()}
    // A delivery error never rolls back a payment or creates another receipt.
    let delivery='HELD',whatsapp=null;
    try{
      const verified=services.verifyContact(contact);
      delivery=services.email(snapshot,verified);
      whatsapp=services.whatsapp(snapshot,verified,user);
    }catch(err){delivery='CHECK_DELIVERY'}
    return {receipt:snapshot,replay,delivery,whatsapp};
  }
  return {run};
}
function isolatedFeesV14_(validateSession){
  const id=PropertiesService.getScriptProperties().getProperty('V14_ISOLATED_BOOK_ID');
  if(!id||typeof validateSession!=='function')throw Error('Configure the private test host first');
  return feesDeskV14_({
    expectedId:id,validateSession,openPrivateBook:()=>SpreadsheetApp.openById(id),
    lock:()=>LockService.getScriptLock(),now:()=>deskEngine().clock(),
    date:d=>Utilities.formatDate(d,'Asia/Colombo','yyyy-MM-dd'),
    atomicWrite:(bookId,requests)=>Sheets.Spreadsheets.batchUpdate({requests},bookId),
    verifyContact:c=>({...c,emailVerified:false,mobileVerified:false,receiptConsent:false,whatsappConsent:false}),
    email:mailForCommittedV14_,whatsapp:whatsappForCommittedV14_
  });
}