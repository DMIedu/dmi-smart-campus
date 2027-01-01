const fs=require('node:fs'),path=require('node:path');
const get=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const script=['engine','receipt','app'].map(x=>get(x+'.js')).join('\n');
const page=get('layout.html').replace('<!-- scripts -->',()=>'<script>\n'+script+'\n</script>');
fs.writeFileSync(path.join(__dirname,'../../billing-pilot.html'),page);
