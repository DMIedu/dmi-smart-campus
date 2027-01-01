const assert=require('node:assert/strict');
const html=require('node:fs').readFileSync(__dirname+'/../manager-practice.html','utf8');
const source=html.split('<script>')[1].split('</script>')[0];new Function(source);
const office=new Function(source.split('const el=id=>')[0]+';return practiceOffice')();
for(const branch of ['BR-NLI','BR-C005']){
const o=office(branch,'2027-01-02'),[a,b,c]=o.records;
assert.equal(o.run(a,'scan').code,'MANAGER_REQUIRED');
assert.equal(o.run(a,'approve',' ').success,false);
assert.equal(o.run(a,'approve','verified').success,true);
assert.equal(o.attendance.size,0);
assert.equal(o.run(a,'scan').success,true);
assert.equal(o.run(a,'scan').alreadyMarked,true);
assert.equal(o.run(b,'reject','review').success,true);
assert.equal(o.run(b,'scan').success,false);
assert.equal(o.run(b,'approve','retry').success,false);
assert.equal(o.run(c,'scan').success,true);
assert.equal(o.log.length,2);
assert.equal(o.attendance.size,2);
console.log(branch,'OK');
}