// Smart Campus pilot. Private Apps Script helpers only. Do not expose as RPC functions.
// deps must be constructed server-side. No client-supplied roles, dates or fee flags.
function campusGateV14_(deps) {
  const branches = ['BR-NLI','BR-C005'];
  const stop = (code,error) => ({success:false,code,error});
  const review = () => stop('REVIEW','Manual verification required. No attendance saved by this check.');
  function day(s) {
    if(typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) throw Error('Bad date');
    const t = Date.parse(s+'T00:00:00Z');
    if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s) throw Error('Invalid date');
    return t/86400000;
  }
  function decide(rows,today) {
    if(!Array.isArray(rows)||!rows.length) return null;
    let daysLate = 0, balance = 0, overdueAmount = 0;
    const ids = new Set();
    for(const row of rows) {
      if(!row || !row.id || ids.has(row.id) || !Number.isSafeInteger(row.remaining) || row.remaining<0) return null;
      ids.add(row.id);
      const age = day(today)-day(row.due);
      balance += row.remaining;
      if(!Number.isSafeInteger(balance)) return null;
      if(row.remaining && age>0) {
        daysLate = Math.max(daysLate,age);
        overdueAmount += row.remaining;
      }
    }
    return {daysLate,overdueAmount,totalBalance:balance,status:daysLate?'Overdue':balance?'Pending':'Paid'};
  }
  function process(token,request,approve) {
    const lock = deps.lock();
    if(!lock.tryLock(5000)) return stop('BUSY','Busy. Check attendance before retrying.');
    try {
      const user = deps.authenticate(token);
      if(!user || !user.id || user.active!==true || !branches.includes(user.branch) ||
          (approve ? user.role!=='manager' : user.role!=='reception')) return stop('DENIED','Access denied');
      const ctx = deps.resolveForBranch(user.branch,request.qrCode,request.groupClassId);
      if(!ctx || ctx.branch!==user.branch || !ctx.studentId || !ctx.classId || !ctx.enrollmentId) return review();
      const today = deps.colomboDay();
      day(today);
      const key = JSON.stringify([ctx.branch,ctx.studentId,ctx.classId,ctx.enrollmentId,today]);
      const data = deps.readFees(ctx);
      if(!data || data.verified!==true || data.enrollmentId!==ctx.enrollmentId ||
          data.branch!==ctx.branch || data.studentId!==ctx.studentId) return review();
      const feeStatus = decide(data.installments,today);
      if(!feeStatus) return review();
      if(approve) {
        const reason = typeof request.reason==='string'?request.reason.trim():'';
        if(feeStatus.daysLate<=34 || !reason || reason.length>250) return stop('INVALID','Check approval reason and overdue status');
        if (approve === 'reject') {
          if (!deps.rejectOnce({key,manager:user.id,branch:user.branch,reason,day:today})) return review();
          return {success:true,rejectedFor:today};
        }
        if(!deps.grantOnce({key,manager:user.id,branch:user.branch,reason,day:today})) return review();
        return {success:true,approvedFor:today};
      }
      if(feeStatus.daysLate>34) {
        const grant = deps.findGrant(key);
        if(!grant || grant.key!==key || !grant.manager || grant.branch!==ctx.branch || grant.day!==today ||
           grant.revoked!==false || !deps.activeManager(grant.manager,ctx.branch))
          return Object.assign(stop('MANAGER_REQUIRED','Manager approval required before attendance. Ask the manager and rescan.'),{feeStatus});
        feeStatus.managerApproved=true;
      }
      const result = deps.writeAttendanceOnce(key,ctx,user);
      return Object.assign({},result,{feeStatus});
    } catch(e) {
      return stop('CHECK','Check the attendance register manually before retrying.');
    } finally { lock.releaseLock(); }
  }
  return {rejectToday:(token,request)=>process(token,request,'reject'),scan:(token,request)=>process(token,request,false),approveToday:(token,request)=>process(token,request,true)};
}
