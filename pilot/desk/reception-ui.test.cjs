'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),build=require('./build-reception.cjs');
const vm=require('node:vm');
const stage=fs.readFileSync(require('node:path').resolve(__dirname,fs.existsSync(__dirname+'/../js/reception-test-stage.js')?'../js/reception-test-stage.js':'../../js/reception-test-stage.js'),'utf8');
const offline=build(true),page=build(false);
assert(!offline.includes('https://')&&!offline.includes('localStorage')&&!offline.includes('fetch('));
assert(offline.includes("connect-src 'none'"));
assert(!page.includes('simulation()')&&!page.includes('id="chooser"'));
function mount(html,extra={},stageSource=stage){
 const nodes={},blobs=[];
 class N{
   constructor(){this.value='';this.children=[];this.textContent=''}
   setAttribute(k,v){this[k]=v}
   after(node){nodes[node.id]=node}
   replaceChildren(){this.children=[];this.value=''}
   add(option){this.children.push(option)}
   append(...list){this.children.push(...list)}
   scrollIntoView(){}
   click(){if(!this.disabled)return this.onclick?.()}
 }
 for(const m of html.matchAll(/<[^<>]*\bid="([^"]+)"[^<>]*>/g)){const n=nodes[m[1]]=new N();n.hidden=m[0].includes('hidden')}
 const doc={getElementById:id=>nodes[id],createElement:()=>new N()};
 const win={document:doc,crypto:require('node:crypto').webcrypto,Option:class{constructor(text,value){this.value=value;this.text=text}},Blob,URL:{createObjectURL:b=>blobs.push(b)},setTimeout(){},...extra};
 const runner=vm.createContext(win);
 if(html===page)vm.runInContext(stageSource,runner);
 const run=vm.runInContext(html.match(/<script>([\s\S]+)<\/script>/)[1],runner);
 return {n:nodes,blobs,run};
}
(async()=>{
 const {n,blobs}=mount(offline);
 for(const [btn,prefix,amt,total,initial,after] of [['nli','NLI','5000','35,000','29,000','24,000'],['kil','KIL','3000','25,000','20,000','17,000']]){
   await n[btn].click();
   assert.equal(n.msg.textContent,'');assert.equal(n.desk.hidden,false);
   assert.equal(n.student.children.length,3);assert(n.student.children.every(s=>s.value.startsWith(prefix+'-TEST')));
   assert.equal(n.total.textContent,'Rs. '+total);assert.equal(n.balance.textContent,'Rs. '+initial);
   assert.equal(n.amount.value,amt);
   n['go-status'].click();
   assert(!n.book.hidden&&n.bill.hidden);assert.equal(n.rows.children.length,3);
   assert.equal(n.rows.children[0].children[6].textContent,'Manager review');
   assert.equal(n.rows.children[1].children[6].textContent,'Warning');
   assert.equal(n.rows.children[2].children[6].textContent,'Due today');
   assert.equal(n.holds.textContent,'1');
   n.find.value=(btn==='nli'?'KIL':'NLI')+'-TEST-01';n.find.oninput();assert(!n.rows.children.length);
   n.find.value=prefix.toLowerCase()+'-test-01';n.find.oninput();
   n.find.onkeydown({key:'Enter'});assert(!n.bill.hidden);assert(n.schedule.open);
   n['go-outstanding'].click();assert.equal(n.rows.children.length,3);
   n.filter.value='overdue';n.filter.onchange();assert.equal(n.rows.children.length,2);
   n.filter.value='manager';n.filter.onchange();assert.equal(n.rows.children.length,1);
   n['go-reprint'].click();assert(!n.firstbill.hidden);assert(n.success.hidden);
   n['go-messages'].click();assert(!n.firstbill.hidden);n.firstbill.click();assert(!n.bill.hidden);
   n.amount.value='999999';n.amount.oninput();assert(n.pay.disabled);
   n.amount.value=amt;n.amount.oninput();n.pay.click();assert(!n.review.hidden);
   n.change.click();assert(n.review.hidden);
   n.pay.click();await Promise.all([n.confirm.click(),n.confirm.click()]);
   assert.equal(n.msg.textContent,'');assert.equal(n.balance.textContent,'Rs. '+after);
   assert(n.serial.textContent.startsWith(prefix+'-0001'));assert.equal(n.history.children.length,1);
   assert(n.text.textContent.includes('TRAINING ONLY'));assert(n.text.textContent.includes(after));
   assert.equal(n.holds.textContent,'0');
   n['go-messages'].click();assert(n.draft.open);assert(n.subject.textContent.includes(prefix+'-0001'));
   assert(n.emailtext.textContent.includes(after)&&n.text.textContent.includes(after));
   n['go-reprint'].click();n.receiptfind.value='NO-MATCH';n.receiptfind.oninput();assert.equal(n.history.children.length,0);
   n.receiptfind.value=prefix+'-0001';n.receiptfind.oninput();
   n.history.children[0].children[1].click();assert(n.paperBody.textContent.includes(after));
   n.save.click();const pdf=await blobs.at(-1).text();
   assert(pdf.startsWith('%PDF-'));assert(pdf.includes(prefix+'-0001'));assert(pdf.includes('PRACTICE ONLY'));assert(pdf.includes(after));
   await n.refresh.click();assert.equal(n.history.children.length,1);
   n.history.children[0].children[1].click();assert(!n.success.hidden);
   n.back.click();assert(n.desk.hidden);assert(n.paper.hidden&&n.paperBody.textContent==='');assert.equal(n.history.children.length,0);assert.equal(n.text.textContent,'');
 }
 await n.nli.click();assert.equal(n.history.children.length,1);assert(n.history.children[0].children[0].textContent.startsWith('NLI-'));
 n['go-bill'].click();n.amount.value='24000';n.amount.oninput();n.pay.click();await n.confirm.click();
 assert.equal(n.balance.textContent,'Rs. 0');assert(n.pay.disabled);
 n['go-outstanding'].click();assert.equal(n.rows.children.length,2);
 n['go-status'].click();n.filter.value='paid';n.filter.onchange();assert.equal(n.rows.children.length,1);
 n['go-reprint'].click();assert.equal(n.history.children.length,2);
 n.history.children[1].children[1].click();assert(n.summary.textContent.includes('24,000'));
 n.history.children[0].children[1].click();assert(n.summary.textContent.includes('Balance Rs. 0'));
 const deny=mount(page,{fetch:()=>assert.fail('disabled stage tried to fetch')});
 assert(deny.n.desk.hidden);assert(deny.n.msg.textContent.includes('disabled'));
 const origin='https://training.invalid',endpoint='https://script.google.com/macros/s/DMI_TEST_ONLY/exec';
 const configured=stage.replace("const origin='',endpoint='';","const origin='"+origin+"',endpoint='"+endpoint+"';");
 const staff={role:'reception',userId:'sim',branchId:'BR-NLI'};
 let token='mock',calls=0;
 const ctx={location:new URL(origin),localStorage:{getItem:k=>k==='dmi_user'?JSON.stringify(staff):token},
 fetch:async(url,{body})=>{calls++;assert.equal(url,endpoint);const q=JSON.parse(body);assert.equal(q.action,'receptionTestV14');assert.equal(q.token,'mock');assert.equal(q.branch,'BR-NLI');return {ok:true,json:()=>({success:true})}}};
 const stageFactory=()=>vm.runInNewContext(configured+'\nreceptionStage()',ctx);
 const gate=stageFactory();
 await gate.call({branch:'BR-NLI',operation:'load'});
 await assert.rejects(gate.call({branch:'BR-C005',operation:'load'}));
 token='changed';await assert.rejects(gate.call({branch:'BR-NLI',operation:'load'}));
 staff.role='admin';assert(!stageFactory().branch);staff.role='reception';
 ctx.API_URL='other';assert(!stageFactory().branch);ctx.API_URL=endpoint;
 ctx.location=new URL('https://dmiedu.github.io');assert(!stageFactory().branch);
 assert.equal(calls,1);
 // Exercise the five dashboard links using an in-memory staging origin and test transport.
 const root=require('node:path').resolve(__dirname,'../..');
 const dashboard=fs.readFileSync(root+'/reception-dashboard.html','utf8');
 const links=[...dashboard.matchAll(/href="billing-reception-test\.html\?view=(\w+)" class="action-tile" data-reception-stage style="display:none"/g)].map(x=>x[1]);
 assert.deepEqual(links,['bill','status','outstanding','reprint','messages']);
 assert(dashboard.includes("document.querySelectorAll('[data-reception-stage]')"));
 for(const b of ['BR-NLI','BR-C005']){
   const caller={role:'reception',userId:'fixture',branchId:b};
   for(const key of links){
    const loc=new URL(origin+'/billing-reception-test.html?view='+key);
    const local={location:loc,URLSearchParams,localStorage:{getItem:k=>k==='dmi_user'?JSON.stringify(caller):'fixture'},
      fetch:async(url,{body})=>{const req=JSON.parse(body);assert.equal(req.branch,b);assert.equal(req.operation,'load');
      assert.equal(req.token,'fixture');assert.equal(url,endpoint);
      return {ok:true,json:()=>({success:true,practice:true,branch:b,revision:'sandbox',day:new Date().toISOString().slice(0,10),receipts:[]})}}};
    const {n:ui,run}=mount(page,local,configured);
    await run;
    assert.equal(ui.msg.textContent,'');assert(!ui.desk.hidden);
    assert.equal(ui['go-'+key]['aria-pressed'],'true');
    assert.equal(ui.book.hidden,!['status','outstanding'].includes(key));
    assert.equal(ui.bill.hidden,key!=='bill');
    assert.equal(ui.back.hidden,true);
    assert.equal(ui.student.children.length,3);
    assert(ui.student.children.every(x=>x.value.startsWith(b==='BR-NLI'?'NLI-':'KIL-')));
   }
 }
 assert(offline.includes('#paper{display:none}')&&offline.includes('#paper:not([hidden]){display:block}'));
 console.log('Five actions, both reception flows and paid-in-full transitions passed with a simulated DOM, PDF checks, duplicate controls and stage session guards. No network.');
})().catch(e=>{console.error(e);process.exitCode=1});
