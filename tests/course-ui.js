const puppeteer=require('puppeteer-core');const fs=require('fs');
(async()=>{const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const p=await b.newPage();await p.setViewport({width:1280,height:1100});
const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const W=ms=>new Promise(r=>setTimeout(r,ms));
const url='file:///downloads/kestrel/web/dist-telemetry/index.html';
await p.goto(url);await p.evaluate(()=>{localStorage.clear();localStorage.setItem('kestrel-toured','1')});await p.reload();await W(600);
await p.keyboard.press('g');await p.keyboard.press('k');await W(800);console.log('title',await p.title());
console.log('lessons',await p.evaluate(()=>document.querySelectorAll('.cr-lesson').length),'locked',await p.evaluate(()=>document.querySelectorAll('.cr-lesson.locked').length),'progress',await p.evaluate(()=>document.querySelector('#cr-progress').textContent));
// play a lesson: pick first option / type 0 for each of 6 tasks
await p.click('.cr-lesson[data-skill="extreme"]');await W(500);
for(let i=0;i<6;i++){
  const opt=await p.$('.gt-opt');
  if(opt){await opt.click();}else{const inp=await p.$('.gt-numform input');await inp.type('0');await p.click('.gt-numform button');}
  await W(1700);
}
await W(500);console.log('summary',await p.evaluate(()=>document.querySelector('#cr-summary')?.textContent.slice(0,80)));
await p.click('#cr-retry');await W(400);console.log('retry started',!!(await p.$('.cr-run')));
await p.evaluate(()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='Leave lesson').click());await W(300);
// partial state: level 2 unlocked, level 3 not
const part=fs.readFileSync('cr_part.json','utf8');
await p.evaluate(s=>localStorage.setItem('kestrel-course',s),part);await p.reload();await W(600);await p.keyboard.press('g');await p.keyboard.press('k');await W(600);
console.log('partial locked',await p.evaluate(()=>document.querySelectorAll('.cr-lesson.locked').length),'passed',await p.evaluate(()=>document.querySelectorAll('.cr-lesson.passed').length));
await p.screenshot({path:'/tmp/cr0.png'});
// full state: issue + check
const full=fs.readFileSync('cr_full.json','utf8');
await p.evaluate(s=>localStorage.setItem('kestrel-course',s),full);await p.reload();await W(600);await p.keyboard.press('g');await p.keyboard.press('k');await W(600);
await p.click('#cr-issue');await W(400);console.log('cert shown',!!(await p.$('#cr-cert')));
await p.click('#cr-copy');await W(200);await p.click('#cr-check');await W(800);
console.log('check:',await p.evaluate(()=>document.querySelector('#cr-res').textContent));
const cert=await p.evaluate(()=>document.querySelector('#cr-cert').textContent);const o=JSON.parse(cert);o.ok+=1;
await p.evaluate(()=>{});await p.click('#cr-paste',{clickCount:3});await p.keyboard.press('Backspace');
await p.evaluate(v=>{const t=document.querySelector('#cr-paste');const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;set.call(t,v);t.dispatchEvent(new Event('input',{bubbles:true}))},JSON.stringify(o));
await p.click('#cr-check');await W(800);console.log('tampered:',await p.evaluate(()=>document.querySelector('#cr-res').textContent.slice(0,60)));
await p.screenshot({path:'/tmp/cr1.png'});
console.log('ERRORS:',errs.filter(e=>!/manifest|ERR_FAILED/.test(e)).length?errs:'none');await b.close()})();
