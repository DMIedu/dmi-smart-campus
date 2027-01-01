// Private adapter for approved delivery only. Do not install in the practice project.
// Each invocation takes a saved receipt and a fresh verified server-side contact.
// Do not expose this function via doGet, doPost or client-side RPC.
function dispatchV14_(receipt,student,env){
  if(!receipt||receipt.training!==false||!student||student.id!==receipt.id||
     student.branch!==receipt.branch||!student.emailVerified||student.receiptConsent!==true||
     !env.enabled||!env.senderVerified()||!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(student.email)||
     /(\.invalid|\.test|\.example)$/i.test(student.email))return 'HELD';
  if(!/^(NLI|KIL)-[0-9]{4,}$/.test(receipt.serial)||
     deskEngine().branches[receipt.branch]?.prefix!==receipt.serial.split('-')[0])return 'HELD';
  const pdf=deskPdf(receipt);
  if(!env.quota())return 'QUOTA';
  if(!env.claim(receipt.serial))return 'CHECK_EXISTING';
  try{
    env.send(student.email,'DMI payment receipt '+receipt.serial,deskEngine().message(receipt),pdf,receipt.serial+'.pdf');
    env.finish(receipt.serial,'SUBMITTED');
    return 'SUBMITTED';
  }catch(e){
    // Ambiguous outcome. Hold for operator review; never retry automatically.
    env.finish(receipt.serial,'REVIEW');
    return 'REVIEW';
  }
}
function mailForCommittedV14_(record,verifiedContact) {
  const props=PropertiesService.getScriptProperties();
  const key=n=>'delivery.v14.'+n;
  const write=(n,s)=>props.setProperty(key(n),JSON.stringify({status:s,at:new Date().toISOString()}));
  return dispatchV14_(record,verifiedContact,{
    enabled:props.getProperty('V14_EMAIL_ENABLED')==='YES',
    senderVerified:()=>!!props.getProperty('V14_AUTHORIZED_SENDER')&&Session.getEffectiveUser().getEmail()===props.getProperty('V14_AUTHORIZED_SENDER'),
    quota:()=>MailApp.getRemainingDailyQuota()>0,
    claim:n=>{
      const lock=LockService.getScriptLock();
      if(!lock.tryLock(5000))return false;
      try{if(props.getProperty(key(n)))return false;write(n,'SUBMITTING');return true}finally{lock.releaseLock()}
    },
    send:(to,subject,body,bytes,name)=>MailApp.sendEmail({to,subject,body,name:'DMI Computer Education',
      attachments:[Utilities.newBlob(bytes,'application/pdf',name)]}),
    finish:write
  });
}
function whatsappForCommittedV14_(r,student,operator){
  if(!operator || !operator.active || !['reception','admin'].includes(operator.role) ||
    (operator.role!=='admin'&&operator.branch!==r.branch) || r.training!==false ||
    !student || student.branch!==r.branch || student.id!==r.id ||
    student.mobileVerified!==true || student.whatsappConsent!==true) return null;
  return deskEngine().whatsapp(r,student.mobile);
}