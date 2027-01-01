// A5 receipt using the PDF standard fonts. All stream offsets count ASCII bytes.
function deskPdf(r) {
  const {money}=deskEngine();
  const c=[],navy='0.06 0.16 0.26',teal='0.01 0.39 0.36',gray='0.28 0.36 0.43',white='1 1 1',pale='0.91 0.96 0.95';
  const rect=(x,y,w,h,col)=>c.push(col+' rg '+[x,y,w,h].join(' ')+' re f');
  function label(x,y,value,size=10,bold=false,color=navy,width=362){
    let s=String(value);
    if(/[^\x20-\x7E]/.test(s))throw Error('Check PDF text before sending');
    const charWidths=" !'.,:;ijlI|".split('');
    const sum=Array.from(s).reduce((n,ch)=>n+(charWidths.includes(ch)?.29:/[WM@%]/.test(ch)?.94:/[A-Z]/.test(ch)?.72:.58),0);
    size=Math.min(size,width/Math.max(sum,1));
    if(size<6)throw Error('Receipt text too long');
    c.push('BT /'+(bold?'B':'R')+' '+size.toFixed(2)+' Tf '+color+' rg '+x+' '+y+' Td ('+s.replace(/([\\()])/g,'\\$1')+') Tj ET');
  }
  rect(0,510,420,85,navy);rect(0,505,420,5,teal);
  label(27,558,'DMI',23,true,white);label(84,559,'COMPUTER EDUCATION',11,true,white);
  label(28,532,r.label+'  /  '+r.stamp+'  SLST',10,false,white);
  label(27,472,'Payment receipt',19,true);label(291,473,r.serial,14,true,teal,107);
  if(r.training){rect(27,431,366,24,'1 0.94 0.82');label(39,439,'PRACTICE ONLY   /   NOT A VALID PAYMENT RECEIPT',10,true,'0.53 0.23 0.02')}
  label(28,409,'STUDENT',8,true,gray);label(28,392,r.name+'   /   '+r.id,12,true);
  label(28,368,'COURSE',8,true,gray);label(28,352,r.course,11,true);
  rect(28,338,364,1,'0.83 0.87 0.9');
  const row=(y,a,b)=>{label(28,y,a,10,false,gray,217);label(263,y,b,11,true,navy,126)};
  row(317,'Course fee',money(r.fee));row(296,'Registration fee',money(r.registration));row(275,'Total payable',money(r.total));
  row(254,'Previous balance',money(r.before));
  rect(27,206,366,36,teal);label(38,220,'Payment received',12,true,white);label(263,220,money(r.amount),13,true,white,124);
  row(186,'Total paid to date',money(r.paid));row(165,'Remaining balance',money(r.after));
  rect(27,100,366,48,pale);label(39,129,r.next?'OLDEST UNPAID INSTALMENT':'PAYMENT STATUS',8,true,teal);
  label(39,111,r.next?money(r.next.amount)+'   /   Due '+r.next.due:'Paid in full',11,true,teal);
  label(28,79,'Method: '+r.method+'    /    Recorded by: '+r.cashier,9,false,gray);
  label(28,53,'Thank you for learning with DMI.',11,true);
  label(28,33,r.training?'Synthetic record. No funds collected.':'Please keep this receipt for your records.',9,false,gray);
  const stream=c.join('\n')+'\n';
  const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /R 4 0 R /B 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
  let pdf='%PDF-1.4\n',xref='xref\n0 7\n0000000000 65535 f \n';
  objs.forEach((o,i)=>{xref+=String(pdf.length).padStart(10,'0')+' 00000 n \n';pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n'});
  return pdf+xref+'trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n'+pdf.length+'\n%%EOF\n';
}
function deskEmail(r,to,encode) {
  if(!/^[A-Za-z0-9._+-]+@example\.invalid$/.test(to))throw Error('Practice address required');
  const attachment=encode(deskPdf(r)).match(/.{1,76}/g).join('\r\n');
  const divider='dmi-boundary-'+r.serial;
  return ['X-Unsent: 1','To: '+to,'Subject: DMI practice receipt '+r.serial,'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="'+divider+'"','','--'+divider,
    'Content-Type: text/plain; charset=utf-8','',deskEngine().message(r).replace(/\n/g,'\r\n'),'','--'+divider,
    'Content-Type: application/pdf; name="'+r.serial+'.pdf"','Content-Disposition: attachment; filename="'+r.serial+'.pdf"',
    'Content-Transfer-Encoding: base64','',attachment,'--'+divider+'--',''].join('\r\n');
}