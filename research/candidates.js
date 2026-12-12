// Measures four candidate rule sets. Run: node research/candidates.js
// A: Beacons      - one beacon per row and column; a number is the distance to the nearest beacon.
// B: Rook sums    - one mark per row and column; a number is (distance to the mark in its row) + (distance to the mark in its column).
// C: Run lengths  - shade cells; each row and column shows (shaded count, longest shaded run).
// D: Cross counts - shade cells; a number is the count of shaded cells in its row and column together.
const { performance } = require('perf_hooks');
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function shuffle(a,R){for(let i=a.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const dist=(a,b,c,d)=>Math.abs(a-c)+Math.abs(b-d);

// ---------- permutation family (A, B) ----------
function permCount(N,forb,leafOK,limit){
  const p=new Array(N).fill(-1),used=new Array(N).fill(false);let cnt=0;
  (function go(r){ if(cnt>=limit)return; if(r===N){if(leafOK(p))cnt++;return;}
    for(let c=0;c<N;c++){if(used[c]||forb[r*N+c])continue;used[c]=true;p[r]=c;go(r+1);used[c]=false;if(cnt>=limit)return;}})(0);
  return cnt;
}
function permHuman(N,clues,init,clueRules){
  const cand=new Uint8Array(N*N).fill(1), row=new Array(N).fill(-1), cleared=new Array(N).fill(false);
  const S={N,cand,row,clues,isPlaced:(r,c)=>row[r]===c,place(r,c){row[r]=c;}};
  init(S);
  const basics=[
   ['Line clear',1,()=>{let ch=false;for(let r=0;r<N;r++){if(row[r]<0||cleared[r])continue;cleared[r]=true;const c=row[r];
      for(let i=0;i<N;i++){if(i!==c&&cand[r*N+i]){cand[r*N+i]=0;ch=true;} if(i!==r&&cand[i*N+c]){cand[i*N+c]=0;ch=true;}} if(ch)return true;}return ch;}],
   ['Last cell',1,()=>{for(let r=0;r<N;r++){if(row[r]>=0)continue;let k=0,cc=-1;for(let c=0;c<N;c++)if(cand[r*N+c]){k++;cc=c;}if(k===1){row[r]=cc;return true;}}
      for(let c=0;c<N;c++){let k=0,rr=-1;for(let r=0;r<N;r++)if(cand[r*N+c]){k++;rr=r;}if(k===1&&row[rr]<0){row[rr]=c;return true;}}return false;}],
  ];
  const locked=['Locked pair',3,()=>{
    for(const T of [0,1]){const at=(i,j)=>T?cand[j*N+i]:cand[i*N+j];const off=(i,j)=>{if(T)cand[j*N+i]=0;else cand[i*N+j]=0;};
      const sets=[];for(let i=0;i<N;i++){const s=[];for(let j=0;j<N;j++)if(at(i,j))s.push(j);sets.push(s);}
      for(let i=0;i<N;i++)for(let k=i+1;k<N;k++){if(sets[i].length===2&&sets[k].length===2&&sets[i][0]===sets[k][0]&&sets[i][1]===sets[k][1]){
        let ch=false;for(let m=0;m<N;m++){if(m===i||m===k)continue;for(const j of sets[i])if(at(m,j)){off(m,j);ch=true;}}if(ch)return true;}}}
    return false;}];
  const rules=[...basics,...clueRules(S),locked].sort((a,b)=>a[1]-b[1]);
  const used={};let steps=0;
  for(;;){ if(row.every(x=>x>=0))return{solved:true,used,steps,row};
    let fired=false; for(const [name,tier,fn] of rules){if(fn()){used[name]=(used[name]||0)+1;steps++;fired=true;break;}}
    if(!fired)return{solved:false,used,steps,row}; }
}
const A={name:'A Beacons (nearest distance)',
  clueOf(p,N,r,c){let m=99;for(let i=0;i<N;i++)m=Math.min(m,dist(r,c,i,p[i]));return m;},
  count(N,clues,limit){const forb=new Uint8Array(N*N);
    for(const k of clues)for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(dist(r,c,k.r,k.c)<k.n)forb[r*N+c]=1;
    return permCount(N,forb,p=>clues.every(k=>{for(let i=0;i<N;i++)if(dist(k.r,k.c,i,p[i])===k.n)return true;return false;}),limit);},
  human(N,clues){return permHuman(N,clues,()=>{},S=>{const{cand,row}=S;const done=clues.map(()=>false);
    const ring=k=>{const L=[];let sat=false;for(let r=0;r<N;r++){const w=k.n-Math.abs(r-k.r);if(w<0)continue;for(const c of w?[k.c-w,k.c+w]:[k.c]){if(c<0||c>=N||!cand[r*N+c])continue;L.push([r,c]);if(row[r]===c)sat=true;}}return{L,sat};};
    return [
     ['Diamond',1,()=>{for(let i=0;i<clues.length;i++){if(done[i])continue;done[i]=true;const k=clues[i];let ch=false;
        for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(cand[r*N+c]&&dist(r,c,k.r,k.c)<k.n){cand[r*N+c]=0;ch=true;}if(ch)return true;}return false;}],
     ['Ring last',2,()=>{for(const k of clues){const{L,sat}=ring(k);if(!sat&&L.length===1){row[L[0][0]]=L[0][1];return true;}}return false;}],
     ['Ring guard',3,()=>{for(const k of clues){const{L,sat}=ring(k);if(sat||L.length<2)continue;let ch=false;
        for(let r=0;r<N;r++)for(let c=0;c<N;c++){if(!cand[r*N+c])continue;if(L.some(l=>l[0]===r&&l[1]===c))continue;
          if(L.every(l=>l[0]===r||l[1]===c)){cand[r*N+c]=0;ch=true;}}if(ch)return true;}return false;}],
    ];});}
};
const B={name:'B Rook sums (row dist + column dist)',
  clueOf(p,N,r,c){let q=-1;for(let i=0;i<N;i++)if(p[i]===c)q=i;return Math.abs(c-p[r])+Math.abs(r-q);},
  count(N,clues,limit){const forb=new Uint8Array(N*N);for(const k of clues)forb[k.r*N+k.c]=1;
    return permCount(N,forb,p=>clues.every(k=>B.clueOf(p,N,k.r,k.c)===k.n),limit);},
  human(N,clues){return permHuman(N,clues,S=>{for(const k of clues)S.cand[k.r*N+k.c]=0;},S=>{const{cand}=S;return [
     ['Sum prune',2,()=>{for(const k of clues){const as=[],bs=[];for(let i=0;i<N;i++){if(cand[k.r*N+i])as.push(i);if(cand[i*N+k.c])bs.push(i);}
        let ch=false;for(const a of as)if(!bs.some(b=>Math.abs(k.c-a)+Math.abs(k.r-b)===k.n)){cand[k.r*N+a]=0;ch=true;}
        for(const b of bs)if(!as.some(a=>Math.abs(k.c-a)+Math.abs(k.r-b)===k.n)){cand[b*N+k.c]=0;ch=true;}if(ch)return true;}return false;}]];});}
};
function measurePerm(P,N,samples,R){
  const out={minU:[],humanOnMinU:0,minH:[],rules:{},steps:[],tUnique:0,tHuman:0,distinct:[]};
  for(let s=0;s<samples;s++){
    const p=shuffle([...Array(N).keys()],R);let all=[];
    for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(p[r]!==c)all.push({r,c,n:P.clueOf(p,N,r,c)});
    shuffle(all,R);
    let t=performance.now();let cl=all.slice();
    for(const k of all){const t2=cl.filter(x=>x!==k);if(P.count(N,t2,2)===1)cl=t2;}
    out.tUnique+=performance.now()-t;out.minU.push(cl.length);if(P.human(N,cl).solved)out.humanOnMinU++;
    t=performance.now();cl=all.slice();
    if(!P.human(N,cl).solved){out.minH.push(NaN);continue;}
    for(const k of all){const t2=cl.filter(x=>x!==k);if(P.human(N,t2).solved)cl=t2;}
    out.tHuman+=performance.now()-t;const h=P.human(N,cl);out.minH.push(cl.length);out.steps.push(h.steps);out.distinct.push(Object.keys(h.used).length);
    for(const k in h.used)out.rules[k]=(out.rules[k]||0)+1;
  }
  return out;
}
// ---------- C: run-length summaries ----------
function lineStat(m,N){let cnt=0,best=0,run=0;for(let i=0;i<N;i++){if(m>>i&1){cnt++;run++;if(run>best)best=run;}else run=0;}return cnt*16+best;}
function Ccount(N,rc,cc,giv,limit){ // giv: Int8Array -1/0/1
  const pats=rc.map((cl,r)=>{const L=[];for(let m=0;m<1<<N;m++){if(lineStat(m,N)!==cl)continue;let ok=true;for(let c=0;c<N;c++){const g=giv[r*N+c];if(g>=0&&g!==(m>>c&1))ok=false;}if(ok)L.push(m);}return L;});
  const rows=new Array(N).fill(0);let cnt=0;
  (function go(r){if(cnt>=limit)return;if(r===N){for(let c=0;c<N;c++){let m=0;for(let i=0;i<N;i++)m|=(rows[i]>>c&1)<<i;if(lineStat(m,N)!==cc[c])return;}cnt++;return;}
    for(const m of pats[r]){rows[r]=m;let ok=true;for(let c=0;c<N&&ok;c++){let k=0;for(let i=0;i<=r;i++)k+=rows[i]>>c&1;const need=cc[c]>>4;if(k>need||k+(N-1-r)<need)ok=false;}if(ok)go(r+1);if(cnt>=limit)return;}})(0);
  return cnt;
}
function Chuman(N,rc,cc,giv){const v=Int8Array.from(giv);let steps=0;
  for(;;){let ch=false;for(const T of [0,1])for(let i=0;i<N;i++){const cl=T?cc[i]:rc[i];let and=(1<<N)-1,or=0;
      for(let m=0;m<1<<N;m++){if(lineStat(m,N)!==cl)continue;let ok=true;for(let j=0;j<N;j++){const g=T?v[j*N+i]:v[i*N+j];if(g>=0&&g!==(m>>j&1))ok=false;}if(ok){and&=m;or|=m;}}
      let any=false;for(let j=0;j<N;j++){const idx=T?j*N+i:i*N+j;if(v[idx]>=0)continue;if(and>>j&1){v[idx]=1;any=true;}else if(!(or>>j&1)){v[idx]=0;any=true;}}
      if(any){steps++;ch=true;}}
    if(!ch)break;}
  return{solved:v.every(x=>x>=0),steps};
}
function measureC(N,samples,R){const o={uniqueNoGivens:0,lineSolvableNoGivens:0,givU:[],givH:[],steps:[],t:0};
  for(let s=0;s<samples;s++){const g=new Uint8Array(N*N).map(()=>R()<0.5?1:0);
    const rc=[],cc=[];for(let i=0;i<N;i++){let a=0,b=0;for(let j=0;j<N;j++){a|=g[i*N+j]<<j;b|=g[j*N+i]<<j;}rc.push(lineStat(a,N));cc.push(lineStat(b,N));}
    const t=performance.now();const order=shuffle([...Array(N*N).keys()],R);
    let giv=new Int8Array(N*N).fill(-1),k=0;if(Ccount(N,rc,cc,giv,2)===1)o.uniqueNoGivens++;
    while(Ccount(N,rc,cc,giv,2)!==1){giv[order[k]]=g[order[k]];k++;}o.givU.push(k);
    giv=new Int8Array(N*N).fill(-1);k=0;let h=Chuman(N,rc,cc,giv);if(h.solved)o.lineSolvableNoGivens++;
    while(!h.solved){giv[order[k]]=g[order[k]];k++;h=Chuman(N,rc,cc,giv);}o.givH.push(k);o.steps.push(h.steps);o.t+=performance.now()-t;}
  return o;
}
// ---------- D: cross counts (sum constraints) ----------
function Dsolve(N,clues,limit,humanOnly){
  const cons=clues.map(k=>{const cells=[];for(let i=0;i<N;i++){if(i!==k.c)cells.push(k.r*N+i);if(i!==k.r)cells.push(i*N+k.c);}return{cells,n:k.n};});
  const v0=new Int8Array(N*N).fill(-1);for(const k of clues)v0[k.r*N+k.c]=0;
  const used={};let steps=0;
  function prop(v){for(;;){let ch=false;for(const q of cons){let ones=0,unk=0;for(const i of q.cells){if(v[i]===1)ones++;else if(v[i]<0)unk++;}
      if(ones>q.n||ones+unk<q.n)return false;if(!unk)continue;
      if(ones===q.n){for(const i of q.cells)if(v[i]<0)v[i]=0;ch=true;used['Count met']=1;steps++;}
      else if(ones+unk===q.n){for(const i of q.cells)if(v[i]<0)v[i]=1;ch=true;used['All needed']=1;steps++;}}
    if(!ch)return true;}}
  if(humanOnly){const ok=prop(v0);return{solved:ok&&v0.every(x=>x>=0),used,steps};}
  let cnt=0;(function go(v){if(cnt>=limit)return;if(!prop(v))return;const i=v.indexOf(-1);if(i<0){cnt++;return;}
    for(const x of [0,1]){const w=Int8Array.from(v);w[i]=x;go(w);}})(v0);
  return cnt;
}
function measureD(N,samples,R){const o={minU:[],humanOnMinU:0,minH:[],steps:[],fullHuman:0,tU:0,tH:0};
  for(let s=0;s<samples;s++){const g=new Uint8Array(N*N).map(()=>R()<0.35?1:0);const all=[];
    for(let r=0;r<N;r++)for(let c=0;c<N;c++){if(g[r*N+c])continue;let n=0;for(let i=0;i<N;i++){if(i!==c)n+=g[r*N+i];if(i!==r)n+=g[i*N+c];}all.push({r,c,n});}
    shuffle(all,R);let t=performance.now();let cl=all.slice();
    for(const k of all){const t2=cl.filter(x=>x!==k);if(Dsolve(N,t2,2)===1)cl=t2;}
    o.tU+=performance.now()-t;o.minU.push(cl.length);if(Dsolve(N,cl,0,true).solved)o.humanOnMinU++;
    t=performance.now();cl=all.slice();if(Dsolve(N,cl,0,true).solved)o.fullHuman++;
    for(const k of all){const t2=cl.filter(x=>x!==k);if(Dsolve(N,t2,0,true).solved)cl=t2;}
    o.tH+=performance.now()-t;o.minH.push(cl.length);o.steps.push(Dsolve(N,cl,0,true).steps);}
  return o;
}
const avg=a=>{const b=a.filter(x=>!isNaN(x));return b.length?(b.reduce((x,y)=>x+y,0)/b.length).toFixed(1):'-';};
const R=rng(12345),SAMPLES=+process.argv[2]||40;
for(const N of [6,7]){
  for(const P of [A,B]){const m=measurePerm(P,N,SAMPLES,R);
    console.log(`${P.name} N=${N}: unique with all clues 100% (by construction for A; B measured below) | fewest clues keeping one solution avg ${avg(m.minU)} | of those, solvable by rules with no guess ${(100*m.humanOnMinU/SAMPLES).toFixed(0)}% | fewest clues keeping rule-solvable avg ${avg(m.minH)} | steps avg ${avg(m.steps)} | distinct rules avg ${avg(m.distinct)} | rule usage ${JSON.stringify(m.rules)} | ms/puzzle unique-min ${(m.tUnique/SAMPLES).toFixed(0)}, rule-min ${(m.tHuman/SAMPLES).toFixed(0)}`);}
  {let u=0;for(let s=0;s<SAMPLES;s++){const p=shuffle([...Array(N).keys()],R);const all=[];for(let r=0;r<N;r++)for(let c=0;c<N;c++)if(p[r]!==c)all.push({r,c,n:B.clueOf(p,N,r,c)});if(B.count(N,all,2)===1)u++;}
   console.log(`B N=${N}: unique with all clues ${(100*u/SAMPLES).toFixed(0)}%`);}
  if(N<=6){const m=measureC(N,SAMPLES,R);
  console.log(`C Run lengths N=${N}: unique with no givens ${(100*m.uniqueNoGivens/SAMPLES).toFixed(0)}% | line-solvable with no givens ${(100*m.lineSolvableNoGivens/SAMPLES).toFixed(0)}% | given cells needed for one solution avg ${avg(m.givU)} of ${N*N} | given cells needed for line-solvable avg ${avg(m.givH)} | line passes avg ${avg(m.steps)} | distinct rules 1 | ms/puzzle ${(m.t/SAMPLES).toFixed(0)}`);}
  {const m=measureD(N,SAMPLES,R);
  console.log(`D Cross counts N=${N}: rule-solvable with all clues ${(100*m.fullHuman/SAMPLES).toFixed(0)}% | fewest clues keeping one solution avg ${avg(m.minU)} | of those, rule-solvable ${(100*m.humanOnMinU/SAMPLES).toFixed(0)}% | fewest clues keeping rule-solvable avg ${avg(m.minH)} | steps avg ${avg(m.steps)} | distinct rules 2 | ms/puzzle unique-min ${(m.tU/SAMPLES).toFixed(0)}, rule-min ${(m.tH/SAMPLES).toFixed(0)}`);}
}
