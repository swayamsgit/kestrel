import { makeTask3, draw3, verify3, KINDS3 } from '/downloads/kestrel/web/src/gen3d';
let tot=0, bad=0, maxerr=0; const byk:Record<string,number>={};
for (const kind of KINDS3) for (let seed=1; seed<=800; seed++) {
  const diff=((seed%3)+1) as 1|2|3; let t; try { t=makeTask3(seed,kind,diff);} catch(e){ bad++; console.log('gen fail',kind,seed); continue; }
  for (const [yaw,pitch] of [[0,30],[35,28],[90,45],[137,60],[222,22],[310,50],[359,35]]) {
    const dr=draw3(t,{yaw,pitch}); const v=verify3(t,dr); tot++; maxerr=Math.max(maxerr,v.err);
    if(!v.ok||v.err>1e-6){bad++; if(bad<8)console.log('FAIL',kind,seed,yaw,pitch,v.err,v.recovered,t.task.answer);} 
    byk[kind]=(byk[kind]||0)+1;
  }
}
console.log('checked',tot,'bad',bad,'maxerr',maxerr,byk);
