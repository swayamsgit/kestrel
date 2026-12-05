import { buildData, questionsFor, taskFor, verifyUser, FORMS, encodeState, decodeState } from '/downloads/kestrel/web/src/builder';
import { rng } from '/downloads/kestrel/web/src/gen';
const r = rng(99); let tot=0, ver=0, noq=0, rej=0, rt=0;
for (const form of FORMS) for (let n=0;n<300;n++) {
  const rows=r.int(3,10), cols=r.int(1,3);
  let csv='';
  if (form==='scatter') { csv='x,y\n'+Array.from({length:r.int(8,20)},()=>`${(r.uni(0,50)).toFixed(1)},${(r.uni(0,200)).toFixed(1)}`).join('\n'); }
  else { csv='Name,'+Array.from({length:cols},(_x,j)=>'S'+(j+1)).join(',')+'\n'+Array.from({length:rows},(_x,i)=>`N${i+1},`+Array.from({length:cols},()=>r.int(1,200)).join(',')).join('\n'); }
  const s:any={form,title:'T',unit:'u',csv,labels:true,palette:0,qid:''};
  tot++;
  const b=buildData(s); if(!b.data){noq++;continue;}
  const qs=questionsFor(s,b.data); if(!qs.length){noq++;continue;}
  for (const q of qs) { const t=taskFor(s,b.data,q); const v=verifyUser(s,t); if(v.ok) ver++; else {rej++; if(rej<6) console.log('REJECT',form,q.id,v.err,csv.slice(0,60));} }
  const st=decodeState(encodeState(s)); if(st && st.csv===csv) rt++;
}
console.log({tot,verifiedQuestions:ver,noData:noq,rejected:rej,roundTrips:rt});
