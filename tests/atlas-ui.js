const puppeteer=require('puppeteer-core');const fs=require('fs');
(async()=>{const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p=await b.newPage();await p.setViewport({width:1280,height:1000});
const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const W=ms=>new Promise(r=>setTimeout(r,ms));
await p.goto('file:///downloads/kestrel/web/dist-telemetry/index.html');await p.evaluate(()=>{localStorage.clear();localStorage.setItem('kestrel-toured','1')});await p.reload();await W(600);
await p.keyboard.press('g');await p.keyboard.press('m');await W(900);console.log('title',await p.title());
console.log('cells',await p.evaluate(()=>document.querySelectorAll('.at-cell').length));
await p.click('.at-cell');await W(200);console.log(await p.evaluate(()=>document.querySelector('#at-detail').textContent));
await p.select('#at-src','sim-weak');await W(300);await p.screenshot({path:'/tmp/at1.png'});
console.log('weak list',await p.evaluate(()=>[...document.querySelectorAll('.at-weak')].length));
// import: build a results.json from a fake 'model'
const rows=[];const ch=['bar','line','pie'],sk=['reading','trend'];for(let i=0;i<60;i++)rows.push({id:'x'+i,ok:i%3!==0,chart:ch[i%3],difficulty:1+(i%3),skill:sk[i%2],model_answer:'a',expected:'a'});
fs.writeFileSync('/tmp/imp.json',JSON.stringify({summary:{model:'demo-model'},results:rows}));fs.writeFileSync('/tmp/badimp.json','{"x":1}');
const inp=await p.$('#at-file');await inp.uploadFile('/tmp/badimp.json');await W(300);console.log('bad import error shown',!!(await p.$('#at-err')));
await inp.uploadFile('/tmp/imp.json');await W(400);console.log('imported option',await p.evaluate(()=>document.querySelector('#at-src').selectedOptions[0].textContent),'err gone',!(await p.$('#at-err')),'cells',await p.evaluate(()=>document.querySelectorAll('.at-cell').length));
await p.reload();await W(700);await p.keyboard.press('g');await p.keyboard.press('m');await W(500);console.log('import persisted',await p.evaluate(()=>[...document.querySelectorAll('#at-src option')].map(o=>o.textContent).join(',')));
console.log('ERRORS:',errs.length?errs:'none');await b.close()})();
