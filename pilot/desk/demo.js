function simulation(){
  const db=new Map();
  const st={getProperty:k=>db.get(k),getKeys:()=>[...db.keys()],setProperty:(k,v)=>db.set(k,v)};
  return {demo:true,call(q){
    const b=q.branch;
    const u={userId:'sim-'+b,role:'reception',username:'demo-'+b,branchId:b};
    const env={store:()=>st,staff:()=>({UserID:u.userId,Role:u.role,Username:u.username,BranchID:b,Status:'Active'}),
      clock:()=>deskEngine().clock(),uuid:()=>crypto.randomUUID(),
      lock:()=>({tryLock:()=>true,releaseLock:()=>{}})};
    return receptionTrainingV14_(env,'POST',q,u);
  }};
}
receptionUI(simulation());
