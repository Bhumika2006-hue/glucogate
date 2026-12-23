/* Pure rules. No page access, so they can be tested on their own. */
const HERBS=[["Aegle marmelos (bael)","−1.6 (−3.0 to −0.3)"],["Urtica dioica (nettle)","−1.3 (−2.4 to −0.2)"],["Gynostemma pentaphyllum","−1.0 (−1.5 to −0.6)"],["Plantago ovata (isabgol)","−0.9 (−1.4 to −0.3)"],["Trigonella foenum-graecum (methi)","−0.6 (−0.9 to −0.4)"],["Boswellia serrata","−0.5 (−0.7 to −0.4)"],["Tinospora cordifolia (giloy)","−0.5 (−0.6 to −0.5)"],["Nigella sativa (kalonji)","−0.4 (−0.6 to −0.1)"],["Momordica charantia (karela)","−0.3 (−0.4 to −0.1)"]];

function idrs(d){
  const parts=[
    ["Age", d.age<35?0:d.age<50?20:30],
    ["Waist", d.sex==="female"?(d.waist<80?0:d.waist<90?10:20):(d.waist<90?0:d.waist<100?10:20)],
    ["Activity", {vigorous:0,moderate:10,mild:20,none:30}[d.activity]],
    ["Parents with diabetes", [0,10,20][+d.parents]]
  ];
  return {total:parts.reduce((s,p)=>s+p[1],0), parts};
}
function findrisc(d){
  const bmi=d.weight/Math.pow(d.height/100,2);
  const family=(+d.parents>0||d.relative==="near")?5:(d.relative==="far"?3:0);
  const parts=[
    ["Age", d.age<45?0:d.age<55?2:d.age<65?3:4],
    ["Body mass index", bmi<25?0:bmi<30?1:3],
    ["Waist", d.sex==="female"?(d.waist<80?0:d.waist<=88?3:4):(d.waist<94?0:d.waist<=102?3:4)],
    ["Daily activity", d.daily30==="yes"?0:2],
    ["Vegetables and fruit", d.fruitveg==="yes"?0:1],
    ["Blood pressure medicine", d.bpmed==="yes"?2:0],
    ["High sugar before", d.highsugar==="yes"?5:0],
    ["Family", family]
  ];
  const total=parts.reduce((s,p)=>s+p[1],0);
  const chance=total<7?"about 1 in 100":total<12?"about 1 in 25":total<15?"about 1 in 6":total<=20?"about 1 in 3":"about 1 in 2";
  return {total, parts, chance, bmi};
}
/* Lab values arrive as HbA1c % and glucose in mg/dL. */
function readLabs(d){
  const has=v=>v!=null&&!Number.isNaN(v);
  const any=has(d.a1c)||has(d.fpg)||has(d.ogtt);
  let level=null;
  if(any){
    if(d.a1c>=6.5||d.fpg>=126||d.ogtt>=200) level="diabetes";
    else if(d.a1c>=5.7||d.fpg>=100||d.ogtt>=140) level="prediabetes";
    else level="normal";
  }
  return {any, level, veryHigh:d.fpg>=300||d.ogtt>=300, low:has(d.fpg)&&d.fpg<70};
}
function assess(d){
  const labs=readLabs(d);
  const symptoms=!!(d.thirst||d.urine||d.loss);
  const urgent=!!(d.vomit||d.drowsy||d.breath)||labs.veryHigh;
  const flags=[];
  if(d.age<18) flags.push("age under 18");
  if(d.pregnant==="yes") flags.push("pregnancy");
  if(d.insulin) flags.push("insulin");
  if(d.sulfo) flags.push("glimepiride-type tablets");
  if(d.kidney) flags.push("kidney disease");
  if(d.liver) flags.push("liver disease");
  const base={labs,symptoms,urgent,flags,missing:[]};

  let pathway="screening";
  if(d.age<18) pathway="child";
  else if(d.diagnosed==="yes"||d.insulin||d.sulfo) pathway="diabetes";
  else if(d.pregnant==="yes") pathway="pregnancy";
  base.pathway=pathway;

  if(!(d.age>0)) return {...base, outcome:"incomplete", missing:["your age"]};
  if(pathway==="child") return {...base, outcome:"child"};
  if(pathway==="diabetes") return {...base, outcome:"diabetes"};
  if(pathway==="pregnancy") return {...base, outcome:"pregnancy"};

  const need={sex:"sex",height:"height",weight:"weight",waist:"waist",activity:"how active you are",daily30:"30 minutes a day",fruitveg:"vegetables and fruit",parents:"parents with diabetes",relative:"other relatives",bpmed:"blood pressure medicine",highsugar:"high sugar before",diagnosed:"whether you have diabetes"};
  if(d.sex==="female") need.pregnant="whether you are pregnant";
  const missing=Object.keys(need).filter(k=>d[k]==null||d[k]===""||Number.isNaN(d[k])).map(k=>need[k]);
  const scored=missing.length===0;
  const scores=scored?{idrs:idrs(d),findrisc:findrisc(d)}:{};

  let outcome;
  if(labs.level==="diabetes") outcome="lab-diabetes";
  else if(symptoms) outcome="test-now";
  else if(labs.level==="prediabetes") outcome="lab-prediabetes";
  else if(labs.level==="normal") outcome="lab-normal";
  else if(!scored) outcome="incomplete";
  else if(scores.idrs.total>=60) outcome="high";
  else if(scores.idrs.total>=30||scores.findrisc.total>=12||d.highsugar==="yes") outcome="unsure";
  else outcome="low";
  return {...base, ...scores, outcome, missing};
}
function glucoseStats(rows){
  if(!rows.length) return null;
  const n=rows.length, pct=f=>Math.round(rows.filter(f).length/n*1000)/10;
  const mean=rows.reduce((s,r)=>s+r.v,0)/n;
  const times=rows.map(r=>r.t), days=(Math.max(...times)-Math.min(...times))/864e5;
  return {n, mean:Math.round(mean), days, inRange:pct(r=>r.v>=70&&r.v<=180), below:pct(r=>r.v<70), above:pct(r=>r.v>180),
    veryLow:rows.filter(r=>r.v<54).length, gmi:(days>=13.9&&n>=900)?(3.31+0.02392*mean).toFixed(1):null};
}
function parseCSV(text){
  const rows=[]; let skipped=0;
  for(const line of text.split(/\r?\n/)){
    if(!line.trim()) continue;
    const c=line.split(/[,;\t]/).map(s=>s.trim().replace(/^"|"$/g,""));
    const t=Date.parse(c[0].replace(" ","T")), v=Number(c[1]);
    if(Number.isFinite(t)&&v>=20&&v<=600) rows.push({t,v,type:"Sensor"}); else skipped++;
  }
  return {rows,skipped};
}
