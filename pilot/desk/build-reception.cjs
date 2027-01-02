'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8').replace(/\r\n/g,'\n').trimEnd();
const scripts=read('ReceptionTest.gs');
const engine=read('engine.js').split('  function phone(')[0]+'  return {branches,money,clock,sample,status,account,prepare,message};\n}';
const pdf=read('receipt.js').split('function deskEmail(')[0];
const ui=read('reception.js');
const style=read('reception.css');
const dummy=scripts.slice(scripts.indexOf('function receptionTrainingV14_'),scripts.indexOf('/* DMI Fees V14.')).replaceAll('trainingEngineV14_','deskEngine');
const demo=read('demo.js');
function build(offline){
  const policy=offline?'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">':'';
  const head=offline?'':'<script src="js/reception-test-stage.js"></script>';
  const start=offline?dummy+'\n'+demo:'receptionUI(typeof receptionStage==="function"?receptionStage():{});';
  return read('reception.html').replace('/*style*/',()=>style).replace('<!--security-->',policy).replace('<!--choose-->',offline?read('choose.html'):'')
    .replace('<!--boot-->',()=>head+'<script>\n'+[engine,pdf,ui,start].join('\n')+'\n</script>')+'\n';
}
module.exports=build;
if(require.main===module){
  const folder=process.argv[2]||process.cwd();
  fs.writeFileSync(path.join(folder,'DMI_Billing_Quick_Actions.html'),build(true));
  fs.writeFileSync(path.join(folder,'billing-reception-test.html'),build(false));
}
