'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),build=require('./build-reception.cjs');
const vm=require('node:vm');
const stage=fs.readFileSync(require('node:path').resolve(__dirname,fs.existsSync(__dirname+'/../js/reception-test-stage.js')?'../js/reception-test-stage.js':'../../js/reception-test-stage.js'),'utf8');
const offline=build(true),page=build(false);
assert(!offline.includes('https://')&&!offline.includes('localStorage')&&!offline.includes('fetch('));
assert(offline.includes("connect-src 'none'"));
assert(!page.includes('simulation()')&&!page.includes('id="chooser"'));
function mount(html,extra={}){
 const nodes={},blobs=[];
 class N{
   constructor(){this.value='';this.children=[];this.textContent=''}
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
 if(html===page)vm.runInContext(stage,runner);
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
   n.amount.value='999999';n.amount.oninput();assert(n.pay.disabled);
   n.amount.value=amt;n.amount.oninput();n.pay.click();assert(!n.review.hidden);
   n.change.click();assert(n.review.hidden);
   n.pay.click();await Promise.all([n.confirm.click(),n.confirm.click()]);
   assert.equal(n.msg.textContent,'');assert.equal(n.balance.textContent,'Rs. '+after);
   assert(n.serial.textContent.startsWith(prefix+'-0001'));assert.equal(n.history.children.length,1);
   assert(n.text.textContent.includes('TRAINING ONLY'));assert(n.text.textContent.includes(after));
   n.save.click();const pdf=await blobs.at(-1).text();
   assert(pdf.startsWith('%PDF-'));assert(pdf.includes(prefix+'-0001'));assert(pdf.includes('PRACTICE ONLY'));assert(pdf.includes(after));
   await n.refresh.click();assert.equal(n.history.children.length,1);
   n.history.children[0].children[1].click();assert(!n.success.hidden);
   n.back.click();assert(n.desk.hidden);assert.equal(n.history.children.length,0);assert.equal(n.text.textContent,'');
 }
 await n.nli.click();assert.equal(n.history.children.length,1);assert(n.history.children[0].children[0].textContent.startsWith('NLI-'));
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
 console.log('Both offline reception flows passed with a simulated DOM, PDF checks, duplicate controls and stage session guards. No network.');
})().catch(e=>{console.error(e);process.exitCode=1});
