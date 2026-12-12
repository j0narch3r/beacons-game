// How often does a minimal puzzle land in each grade? Run: node research/gradedist.js
const C=require('../core.js');
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const R=rng(7);const sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
for(const n of [5,6,7,8]){const t0=Date.now();const hist={},steps={},ncl={};let M=200;
  for(let s=0;s<M;s++){const p=sh([...Array(n).keys()]);let all=[];
    for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(p[r]!==c){let m=99;for(let i=0;i<n;i++)m=Math.min(m,Math.abs(r-i)+Math.abs(c-p[i]));all.push({r,c,d:m});}
    sh(all);let cl=all.slice();
    for(const k of all){const t2=cl.filter(x=>x!==k);if(C.logicSolve(n,t2,3).solved)cl=t2;}
    const g=C.grade(n,cl);const u=C.solveAll(n,cl,2).length;if(u!==1)throw new Error('logic solver unsound');
    hist[g.grade]=(hist[g.grade]||0)+1;steps[g.grade]=(steps[g.grade]||0)+g.steps;ncl[g.grade]=(ncl[g.grade]||0)+cl.length;}
  console.log('n='+n,Object.keys(hist).map(g=>`${C.GRADES[g]}: ${hist[g]} (avg steps ${(steps[g]/hist[g]).toFixed(1)}, avg clues ${(ncl[g]/hist[g]).toFixed(1)})`).join(' | '),((Date.now()-t0)/M).toFixed(1)+' ms each');}
