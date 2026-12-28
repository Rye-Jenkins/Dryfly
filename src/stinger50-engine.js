// Stinger50's stinger engine (looks, variations, palettes, cut window, renderer), copied unchanged from Stinger50/index.html.
// To update: copy Stinger50's script from its first line through renderStinger (stopping before "preview backgrounds"),
// leaving out the three lines that load and save its own settings (let S=…, try{…localStorage…}, function persist).
(() => {
'use strict';
const W=1920,H=1080,TAU=Math.PI*2;
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x;
const seg=(t,a,b)=>b<=a?(t>=b?1:0):clamp((t-a)/(b-a));
const lerp=(a,b,t)=>a+(b-a)*t;
const ease={
  io:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,
  out:t=>1-Math.pow(1-t,3),
  in:t=>t*t*t,
  back:t=>{if(t<=0)return 0;if(t>=1)return 1;const c1=1.9,c3=c1+1;return 1+c3*Math.pow(t-1,3)+c1*Math.pow(t-1,2);}
};
function stag(p,i,n,spread){if(n<=1)return p;const s=spread*i/(n-1);return seg(p,s,s+1-spread);}
function rnd(i,seed){const x=Math.sin(i*12.9898+seed*78.233+.5)*43758.5453;return x-Math.floor(x);}
const rankCache=new Map();
function ranks(n,salt,st){const key=n+'|'+salt+'|'+st.seed;let r=rankCache.get(key);if(r)return r;
  const idx=[...Array(n).keys()].sort((a,b)=>st.rnd(salt*1000+a)-st.rnd(salt*1000+b));r=new Array(n);idx.forEach((v,k)=>r[v]=k);
  if(rankCache.size>400)rankCache.clear();rankCache.set(key,r);return r;}
function lp(st,L,n,lag){const len=1-(n-1)*lag;return [seg(st.a,L*lag,L*lag+len),seg(st.b,(n-1-L)*lag,(n-1-L)*lag+len)];}
function rect(ctx,x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
function fillPoly(ctx,pts,c){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fillStyle=c;ctx.fill();}
const mixCache=new Map();
function hex2rgb(h){h=(h||'#000').replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16)||0;return [n>>16&255,n>>8&255,n&255];}
function mix(a,b,t){const k=a+b+t;let v=mixCache.get(k);if(v)return v;const A=hex2rgb(a),B=hex2rgb(b);
  v='rgb('+A.map((x,i)=>Math.round(x+(B[i]-x)*t)).join(',')+')';if(mixCache.size>2000)mixCache.clear();mixCache.set(k,v);return v;}
function rrPath(ctx,x,y,w,h,r){r=Math.min(r,w/2,h/2);ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}

/* ---------- text helpers ---------- */
const hasLS=(()=>{try{return 'letterSpacing' in document.createElement('canvas').getContext('2d');}catch(e){return false;}})();
function font(ctx,w,px,fam,it){ctx.font=(it?'italic ':'')+w+' '+px.toFixed(2)+'px "'+fam+'", "Arial", sans-serif';}
function track(ctx,em,px){if(hasLS)ctx.letterSpacing=(em*px).toFixed(2)+'px';}
function untrack(ctx){if(hasLS)ctx.letterSpacing='0px';}
function measure(ctx,s,px,w,fam,em=0,it=false){font(ctx,w,px,fam,it);track(ctx,em,px);const m=ctx.measureText(s).width-(hasLS?em*px:0);untrack(ctx);return m;}
function fit(ctx,s,maxW,px,w,fam,em=0,it=false){const m=measure(ctx,s,px,w,fam,em,it);return m>maxW?px*maxW/m:px;}
function txt(ctx,s,x,y,o){font(ctx,o.w,o.px,o.fam,o.it);track(ctx,o.em||0,o.px);const al=o.align||'center';ctx.textAlign=al;ctx.fillStyle=o.color;
  const adj=hasLS?(al==='center'?(o.em||0)*o.px/2:al==='right'?(o.em||0)*o.px:0):0;ctx.fillText(s,x+adj,y);untrack(ctx);}

/* ---------- shape helpers ---------- */
function circlePath(ctx,cx,cy,r){ctx.moveTo(cx+r,cy);ctx.arc(cx,cy,r,0,TAU);}
function blobPath(seed,t){return (ctx,cx,cy,r)=>{const N=110;for(let k=0;k<=N;k++){const th=k/N*TAU;
  const rr=r*(1+.07*Math.sin(3*th+seed+t*5)+.05*Math.sin(5*th+seed*2-t*4)+.03*Math.sin(8*th+seed*3+t*7));
  const x=cx+Math.cos(th)*rr,y=cy+Math.sin(th)*rr;k?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();};}
function splatPath(seed,t){return (ctx,cx,cy,r)=>{const N=180;for(let k=0;k<=N;k++){const th=k/N*TAU;
  const rr=r*(1+.09*Math.sin(13*th+seed)+.05*Math.sin(5*th+seed*2+t*3)+.03*Math.sin(21*th+seed*3));
  const x=cx+Math.cos(th)*rr,y=cy+Math.sin(th)*rr;k?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();};}
function starPath(np,inner,rot){return (ctx,cx,cy,r)=>{for(let k=0;k<np*2;k++){const rr=k%2?r*inner:r,th=rot+k*Math.PI/np;
  const x=cx+Math.cos(th)*rr,y=cy+Math.sin(th)*rr;k?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();};}
function rosePath(rot){return (ctx,cx,cy,r)=>{const N=200;for(let k=0;k<=N;k++){const th=k/N*TAU;const rr=r*(.62+.38*Math.abs(Math.cos(2.5*th)));
  const x=cx+Math.cos(th+rot)*rr,y=cy+Math.sin(th+rot)*rr;k?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();};}
function iris(ctx,st,cols,path,ci,co,rmax,lag=.14,pathOut=path){const n=cols.length;let info=null;
  cols.forEach((col,L)=>{const [pi,po]=lp(st,L,n,lag);ctx.beginPath();ctx.fillStyle=col;
    if(st.b>0){const r=ease.io(po)*rmax;if(r>=rmax){if(L===n-1)info=null;return;}ctx.rect(0,0,W,H);if(r>0)pathOut(ctx,co[0],co[1],r);ctx.fill('evenodd');if(L===n-1)info={out:true,r};}
    else{const r=ease.io(pi)*rmax;if(r<=0)return;path(ctx,ci[0],ci[1],r);ctx.fill();if(L===n-1)info={out:false,r};}});
  return info;}
function clipIris(ctx,info,path,ci,co,pathOut=path){ctx.beginPath();if(info.out){ctx.rect(0,0,W,H);if(info.r>0)pathOut(ctx,co[0],co[1],info.r);ctx.clip('evenodd');}else{path(ctx,ci[0],ci[1],info.r);ctx.clip();}}
function block(ctx,x,y,B,col){ctx.fillStyle=col;ctx.fillRect(x,y,B,B);ctx.fillStyle=mix(col,'#ffffff',.22);ctx.fillRect(x,y,B,6);ctx.fillRect(x,y,6,B);
  ctx.fillStyle=mix(col,'#000000',.35);ctx.fillRect(x,y+B-6,B,6);ctx.fillRect(x+B-6,y,6,B);}

/* =========================================================
   VARIATIONS — every one draws in a 1920×1080 logical space,
   fully covers the frame while st.a===1 && st.b===0,
   and is empty at the first and last frame.
   ========================================================= */

/* 1 · Broadcast newsroom */
function barSweep(ctx,st){const C=st.c,rows=6,rh=H/rows;
  [C.c1,C.c3,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,3,.12);
    for(let i=0;i<rows;i++){const x1=W*ease.io(stag(pi,i,rows,.35)),x0=W*ease.io(stag(po,i,rows,.35));if(x1>x0)rect(ctx,x0-1,i*rh-1,x1-x0+2,rh+2,col);}});
  if(st.a>.5){const [pi,po]=lp(st,2,3,.12);const w=W*ease.io(seg(pi,.5,1))*(1-ease.io(seg(po,0,.6)));
    if(w>0){rect(ctx,0,H*.5+255,w,4,C.c1);rect(ctx,W-w,H*.5-262,w,4,C.c1);}}}
function globe(ctx,st){const C=st.c,ctr=[W/2,H/2];const info=iris(ctx,st,[C.c1,C.c3,C.bg],circlePath,ctr,ctr,1126,.12);
  if(!info)return;ctx.save();clipIris(ctx,info,circlePath,ctr,ctr);ctx.translate(W/2,H/2);
  const R=440,rot=st.t*Math.PI*1.2;ctx.strokeStyle=C.c2;ctx.globalAlpha=.3;ctx.lineWidth=2.5;
  ctx.beginPath();ctx.arc(0,0,R,0,TAU);ctx.stroke();
  for(let k=0;k<12;k++){const rx=Math.abs(Math.cos(k*Math.PI/12+rot))*R;ctx.beginPath();ctx.ellipse(0,0,rx,R,0,0,TAU);ctx.stroke();}
  for(let k=-3;k<=3;k++){const y=Math.sin(k*Math.PI/8)*R,hw=Math.cos(k*Math.PI/8)*R;ctx.beginPath();ctx.moveTo(-hw,y);ctx.lineTo(hw,y);ctx.stroke();}
  ctx.globalAlpha=.5;ctx.lineWidth=6;ctx.strokeStyle=C.c1;ctx.beginPath();ctx.arc(0,0,R+60,-Math.PI/2+rot,-Math.PI/2+rot+1.2);ctx.stroke();
  ctx.restore();}
function slash(ctx,st){const C=st.c,sk=H*.38;let top=null;
  [C.c3,C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,3,.1);if(pi<=0)return;
    const xL=lerp(W+10,-sk-10,ease.io(pi)),xR=lerp(W+10,-sk-10,ease.io(po));if(xR<=xL)return;
    const poly=[[xL+sk,0],[xR+sk,0],[xR,H],[xL,H]];fillPoly(ctx,poly,col);if(L===2)top=poly;});
  if(top){ctx.save();ctx.beginPath();top.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.clip();
    ctx.fillStyle=C.text;ctx.globalAlpha=.05;const off=(st.t*600)%120;
    for(let x=-H;x<W+H*1.2;x+=120){ctx.beginPath();ctx.moveTo(x-off,0);ctx.lineTo(x-off+28,0);ctx.lineTo(x-off+28-sk,H);ctx.lineTo(x-off-sk,H);ctx.closePath();ctx.fill();}
    ctx.restore();}}
function slats(ctx,st){const C=st.c,n=12,sw=W/n;
  [C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.2);
    for(let i=0;i<n;i++){const s=st.b>0?1-ease.io(stag(po,i,n,.5)):ease.io(stag(pi,i,n,.5));if(s<=0)continue;
      const cx=i*sw+sw/2,w=sw*s+1.5;rect(ctx,cx-w/2,0,w,H,col);
      if(s<1){ctx.fillStyle='rgba(0,0,0,'+((1-s)*.45).toFixed(3)+')';ctx.fillRect(cx-w/2,0,w,H);}}});}

/* 2 · Abstract */
function blob(ctx,st){const C=st.c;iris(ctx,st,[C.c1,C.c2,C.bg],blobPath(st.seed%97,st.t),[W*.18,H*.82],[W*.82,H*.18],2160,.13);}
function shards(ctx,st){const C=st.c,n=10,R=1320,cx=W/2+(st.rnd(1)-.5)*300,cy=H/2,rot=st.rnd(2)*TAU,da=TAU/n;
  [[C.c1,C.c2],[C.bg,C.bg]].forEach((pair,L)=>{const [pi,po]=lp(st,L,2,.22),paths=new Map();
    for(let i=0;i<n;i++){const s0=rot+i*da;let a0,a1;
      if(st.b>0){const p=ease.io(stag(po,i,n,.45));a0=s0+da*p;a1=s0+da;}else{const p=ease.io(stag(pi,i,n,.45));a0=s0;a1=s0+da*p;}
      if(a1-a0<=1e-4)continue;const pth=paths.get(pair[i%2])||new Path2D();pth.moveTo(cx,cy);pth.arc(cx,cy,R,a0,a1+.006);pth.closePath();paths.set(pair[i%2],pth);}
    paths.forEach((pth,col)=>{ctx.fillStyle=col;ctx.fill(pth);});});}
function ribbons(ctx,st){const C=st.c,D=2400,n=8,th=D/n,A=55,k=TAU/900,ph=st.t*3+st.rnd(3)*6,wv=x=>A*Math.sin(k*x+ph);
  ctx.save();ctx.translate(W/2,H/2);ctx.rotate(-.35);
  [[C.c1,C.c2,C.c3],[C.bg]].forEach((cols,L)=>{const [pi,po]=lp(st,L,2,.2),paths=new Map();
    for(let i=0;i<n;i++){const p1=ease.io(stag(pi,i,n,.4)),p0=ease.io(stag(po,i,n,.4));if(p1<=p0)continue;
      const x0=-D/2+D*p0,x1=-D/2+D*p1,y0=-D/2+i*th,col=cols[i%cols.length],pth=paths.get(col)||new Path2D();paths.set(col,pth);
      for(let x=x0;;x+=40){const xx=Math.min(x,x1);const y=y0+wv(xx)-1;xx===x0?pth.moveTo(xx,y):pth.lineTo(xx,y);if(xx>=x1)break;}
      for(let x=x1;;x-=40){const xx=Math.max(x,x0);pth.lineTo(xx,y0+th+wv(xx)+1);if(xx<=x0)break;}
      pth.closePath();}
    paths.forEach((pth,col)=>{ctx.fillStyle=col;ctx.fill(pth);});});
  ctx.restore();}
function dotField(ctx,st){const C=st.c,cell=120,cols=16,rows=9,r=cell*.75,sp=.55;
  [C.c2,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.2);ctx.beginPath();
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const dIn=(i/(cols-1)+(rows-1-j)/(rows-1))/2,dOut=1-dIn;
      const s=st.b>0?1-ease.io(seg(po,dOut*sp,dOut*sp+1-sp)):ease.io(seg(pi,dIn*sp,dIn*sp+1-sp));if(s<=0)continue;
      const cx=i*cell+cell/2,cy=j*cell+cell/2;ctx.moveTo(cx+r*s,cy);ctx.arc(cx,cy,r*s,0,TAU);}
    ctx.fillStyle=col;ctx.fill();});}

/* 3 · Playful */
function bubbles(ctx,st){const C=st.c,pal=[C.c1,C.c2,C.c3],pts=[];
  for(let j=0;j<3;j++)for(let i=0;i<5;i++){const k=j*5+i;pts.push([i*384+192+(st.rnd(300+k)-.5)*60,j*360+180+(st.rnd(400+k)-.5)*60]);}
  const n=15,r=345,rk=ranks(n,31,st),rk2=ranks(n,32,st);
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.22);
    for(let k=0;k<n;k++){let s,dy=0;
      if(st.b>0)s=1-ease.in(stag(po,rk2[k],n,.6));else{const p=stag(pi,rk[k],n,.6);s=ease.back(p);if(L===0)dy=-(1-ease.out(p))*520;}
      if(s<=0)continue;const x=pts[k][0],y=pts[k][1]+dy,rr=r*s;
      ctx.beginPath();ctx.arc(x,y,rr,0,TAU);ctx.fillStyle=L?C.bg:pal[k%3];ctx.fill();
      if(L===0){ctx.beginPath();ctx.ellipse(x-rr*.38,y-rr*.42,rr*.17,rr*.09,-.6,0,TAU);ctx.fillStyle='rgba(255,255,255,.35)';ctx.fill();}}});}
function splat(ctx,st){const C=st.c,ctr=[W/2,H/2];iris(ctx,st,[C.c2,C.c1,C.bg],splatPath(st.seed%89,st.t),ctr,ctr,1390,.13);
  const burst=(p,salt)=>{if(p<=0||p>=1)return;const cols=[C.c1,C.c2,C.c3,C.text];
    for(let k=0;k<70;k++){const ang=st.rnd(salt+k)*TAU,sp=500+st.rnd(salt+k+99)*1100,d=sp*ease.out(p);
      ctx.save();ctx.translate(W/2+Math.cos(ang)*d,H/2+Math.sin(ang)*d+300*p*p);ctx.rotate(p*8+k);ctx.globalAlpha=1-p*p;ctx.fillStyle=cols[k%4];ctx.fillRect(-15,-8,30,16);ctx.restore();}};
  burst(seg(st.a,0,.9),500);burst(seg(st.b,0,.9),700);}
function zigzag(ctx,st){const C=st.c,tw=160,amp=60,xs=[];for(let x=0;x<=W+tw;x+=tw/2)xs.push(x);const lo=-amp*2-10,hi=H+amp*2+10;
  [C.c1,C.c3,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,3,.12);if(pi<=0)return;const yb=lerp(lo,hi,ease.io(pi)),yt=lerp(lo,hi,ease.io(po));if(yb<=yt)return;
    ctx.beginPath();xs.forEach((x,k)=>{const y=yt+(k%2?amp:-amp);k?ctx.lineTo(x,y):ctx.moveTo(x,y);});
    for(let k=xs.length-1;k>=0;k--)ctx.lineTo(xs[k],yb+(k%2?amp:-amp));ctx.closePath();ctx.fillStyle=col;ctx.fill();});}
function starSpin(ctx,st){const C=st.c,ctr=[W/2,H/2];const P=starPath(12,.8,st.t*Math.PI*.8);const info=iris(ctx,st,[C.c3,C.c1,C.bg],P,ctr,ctr,1480,.13);
  if(!info)return;ctx.save();clipIris(ctx,info,P,ctr,ctr);ctx.globalAlpha=.12;ctx.fillStyle=C.text;
  for(let k=0;k<12;k++){const a=st.t*1.5+k*TAU/12;ctx.beginPath();ctx.moveTo(W/2,H/2);ctx.arc(W/2,H/2,1500,a,a+TAU/24);ctx.closePath();ctx.fill();}ctx.restore();}

/* 4 · 8-bit nostalgia */
function dissolve(ctx,st){const C=st.c,B=60,cols=32,rows=18,pal=[C.c1,C.c2,C.c3];const [p0i,p0o]=lp(st,0,2,.25),[p1i,p1o]=lp(st,1,2,.25);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const id=j*cols+i,r1=st.rnd(id*3+1),r2=st.rnd(id*3+2);let col=null;
    if(p1i>r2&&!(p1o>r2))col=C.bg;else if(p0i>r1&&!(p0o>r1))col=pal[Math.floor(r1*997)%3];if(col)rect(ctx,i*B,j*B,B,B,col);}}
function blockStack(ctx,st){const C=st.c,B=60,cols=32,rows=18,rk=ranks(cols,41,st);
  const colOf=(i,r)=>{const v=st.rnd(900+i*31+r*7);return v<.1?C.c1:v<.17?C.c2:v<.22?C.c3:C.bg;};
  if(st.b<=0){for(let i=0;i<cols;i++){const f=stag(st.a,rk[i],cols,.6)*rows,full=Math.floor(f),fr=f-full;
      for(let r=0;r<full&&r<rows;r++)block(ctx,i*B,(rows-1-r)*B,B,colOf(i,r));
      if(fr>0&&full<rows){const ty=(rows-1-full)*B;block(ctx,i*B,-B+(ty+B)*ease.in(fr),B,colOf(i,full));}}}
  else{const cl=st.b*(rows+1),cleared=Math.floor(cl),fl=cl-cleared;
    for(let r=cleared;r<rows;r++){const flash=r===cleared&&fl>.5;for(let i=0;i<cols;i++)block(ctx,i*B,(rows-1-r)*B,B,flash?C.text:colOf(i,r));}}}
function stairs(ctx,st){const C=st.c,B=60,cols=32,rows=18,span=cols+rows-1;
  [C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.14);if(pi<=0)return;const fIn=pi*(span+1),fOut=po*(span+1);
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const d=i+(rows-1-j);if(d>=fIn||d<fOut)continue;
      const edge=L===1&&((st.b<=0&&d>=fIn-1&&pi<1)||(st.b>0&&d<fOut+1));rect(ctx,i*B,j*B,B,B,edge?C.c3:col);}});}
function pixelIris(ctx,st){const C=st.c,B=60,cols=32,rows=18,R=1130;
  [C.c2,C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,3,.15);if(pi<=0)return;const rin=ease.io(pi)*R,rout=ease.io(po)*R;ctx.fillStyle=col;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const d=Math.hypot(i*B+B/2-W/2,j*B+B/2-H/2);if(st.b>0){if(d<rout)continue;}else if(d>=rin)continue;ctx.fillRect(i*B,j*B,B,B);}});}
function scanlines(ctx){ctx.globalCompositeOperation='source-atop';ctx.fillStyle='rgba(0,0,0,.2)';for(let y=0;y<H;y+=6)ctx.fillRect(0,y+3,W,3);ctx.globalCompositeOperation='source-over';}

/* 5 · Computer science */
const GLY='01ABCDEF0123456789{}<>/=;:*#';
function codeRain(ctx,st){const C=st.c,cw=40,n=48,rows=27,ext=H+260,rkIn=ranks(n,21,st),rkOut=ranks(n,22,st),dim=mix(C.bg,C.c1,.2);
  ctx.font='700 30px "JetBrains Mono", monospace';ctx.textAlign='center';
  for(let i=0;i<n;i++){const yh=ease.io(stag(st.a,rkIn[i],n,.55))*ext,yt=st.b>0?ease.io(stag(st.b,rkOut[i],n,.55))*ext:0;if(yh<=yt)continue;const x=i*cw;
    rect(ctx,x-.5,yt,cw+1,Math.min(yh,H+2)-yt,C.bg);
    for(let r=0;r<rows;r++){const y=r*40+34;if(y<yt||y>yh)continue;const d=(yh-y)/40;
      const ch=GLY[Math.floor(st.rnd(i*131+r*17+Math.floor(st.frame/3)*7)*GLY.length)];
      if(d<1){ctx.fillStyle=C.text;ctx.globalAlpha=1;}else if(d<10){ctx.fillStyle=C.c1;ctx.globalAlpha=1-d/10*.75;}else{ctx.fillStyle=dim;ctx.globalAlpha=1;}
      st.ftext(ctx,ch,x+cw/2,y);}
    ctx.globalAlpha=1;}}
function treeSearch(ctx,st){const C=st.c;let bx0=0,bx1=0;
  [C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.16);const x1=W*ease.io(pi),x0=W*ease.io(po);if(x1>x0){rect(ctx,x0-1,0,x1-x0+2,H,col);if(L===1){bx0=x0;bx1=x1;}}});
  if(bx1<=bx0)return;ctx.save();ctx.beginPath();ctx.rect(bx0,0,bx1-bx0,H);ctx.clip();
  const levels=5,g=seg(st.a,.2,1)*levels,pos=(l,k)=>[(k+.5)/(1<<l)*W,130+l*200];
  ctx.globalAlpha=.45;ctx.strokeStyle=C.c1;ctx.lineWidth=3;
  for(let l=1;l<levels;l++)for(let k=0;k<(1<<l);k++){const v=clamp(g-l);if(v<=0)continue;const [x,y]=pos(l,k),[px,py]=pos(l-1,k>>1);
    ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(lerp(px,x,v),lerp(py,y,v));ctx.stroke();}
  ctx.font='500 22px "JetBrains Mono", monospace';ctx.textAlign='center';
  for(let l=0;l<levels;l++)for(let k=0;k<(1<<l);k++){if(g-l<1&&l>0)continue;if(g<=0)continue;const [x,y]=pos(l,k);
    ctx.beginPath();ctx.arc(x,y,16,0,TAU);ctx.fillStyle=C.bg;ctx.fill();ctx.stroke();
    ctx.fillStyle=C.c1;st.ftext(ctx,'0x'+((l*16+k)*37%256).toString(16).toUpperCase().padStart(2,'0'),x,y-28);}
  ctx.restore();}
function terminalBoot(ctx,st){const C=st.c;let w,h;
  if(st.b>0){h=lerp(H,6,ease.io(seg(st.b,0,.55)));w=lerp(W,0,ease.io(seg(st.b,.55,1)));}
  else{w=lerp(0,W,ease.io(seg(st.a,0,.42)));h=lerp(6,H,ease.io(seg(st.a,.42,1)));}
  if(w<=0||st.a<=0)return;const x=(W-w)/2,y=(H-h)/2;
  if(h<60){ctx.globalAlpha=.35;rect(ctx,x-20,y-14,w+40,h+28,C.c1);ctx.globalAlpha=1;rect(ctx,x,y,w,h,C.c3);return;}
  rect(ctx,x,y,w,h,C.bg);
  ctx.globalAlpha=.06;ctx.fillStyle=C.c1;for(let yy=y;yy<y+h;yy+=8)ctx.fillRect(x,yy,w,3);ctx.globalAlpha=1;
  const bar=Math.min(48,h);rect(ctx,x,y,w,bar,C.c2);
  ctx.fillStyle=C.bg;for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(x+34+i*30,y+bar/2,9,0,TAU);ctx.fill();}
  ctx.font='500 22px "JetBrains Mono", monospace';ctx.textAlign='center';ctx.fillStyle=C.bg;if(w>500)st.ftext(ctx,'stinger — bash — 80×24',W/2,y+bar/2+8);
  ctx.strokeStyle=C.c1;ctx.lineWidth=4;ctx.strokeRect(x+2,y+2,w-4,h-4);}
function sortColumns(ctx,st){const C=st.c,n=24,bw=W/n,hs=[];for(let i=0;i<n;i++)hs.push(.22+st.rnd(200+i)*.7);
  const order=[...hs.keys()].sort((a,b)=>hs[a]-hs[b]),rk=new Array(n);order.forEach((v,k)=>rk[v]=k);const sep=mix(C.bg,C.c1,.35);
  ctx.font='500 22px "JetBrains Mono", monospace';ctx.textAlign='center';
  for(let i=0;i<n;i++){let h,y;
    if(st.b>0){h=H;y=ease.in(stag(st.b,rk[i],n,.6))*(H+12);}
    else{const e1=ease.out(stag(seg(st.a,0,.62),i,n,.5)),e2=ease.io(seg(st.a,.55,1));h=lerp(hs[i]*H*e1,H,e2);y=H-h;}
    if(h<=0||y>=H)continue;const x=i*bw;rect(ctx,x-.5,y,bw+1,H-y,C.bg);rect(ctx,x,y,2,H-y,sep);rect(ctx,x,y,bw,8,C.c1);
    ctx.fillStyle=C.c1;st.ftext(ctx,Math.round(hs[i]*255).toString(16).toUpperCase().padStart(2,'0'),x+bw/2,y+40);}}

/* 6 · Math */
const GOLD=(()=>{const phi=(1+Math.sqrt(5))/2,gw=1960,gh=gw/phi;let r={x:(W-gw)/2,y:(H-gh)/2,w:gw,h:gh};const tiles=[];
  for(let k=0;k<12;k++){const d=k%4;let s,sq;
    if(d===0){s=r.h;sq={x:r.x,y:r.y,w:s,h:s};r={x:r.x+s,y:r.y,w:r.w-s,h:r.h};}
    else if(d===1){s=r.w;sq={x:r.x,y:r.y,w:s,h:s};r={x:r.x,y:r.y+s,w:r.w,h:r.h-s};}
    else if(d===2){s=r.h;sq={x:r.x+r.w-s,y:r.y,w:s,h:s};r={x:r.x,y:r.y,w:r.w-s,h:r.h};}
    else{s=r.w;sq={x:r.x,y:r.y+r.h-s,w:s,h:s};r={x:r.x,y:r.y,w:r.w,h:r.h-s};}
    sq.d=d;tiles.push(sq);}
  tiles.push({x:r.x,y:r.y,w:r.w,h:r.h,d:-1});return tiles;})();
function goldenSpiral(ctx,st){const C=st.c,n=GOLD.length,pal=[C.c1,C.c2,C.c3];
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const paths=new Map();
    GOLD.forEach((t,k)=>{const s=st.b>0?1-ease.io(stag(po,n-1-k,n,.6)):ease.out(stag(pi,k,n,.6));if(s<=0)return;
      const w=t.w*s+1,h=t.h*s+1,col=L?C.bg:pal[k%3],pth=paths.get(col)||new Path2D();paths.set(col,pth);pth.rect(t.x+t.w/2-w/2,t.y+t.h/2-h/2,w,h);});
    paths.forEach((pth,col)=>{ctx.fillStyle=col;ctx.fill(pth);});});
  const vis=seg(st.a,.3,1)*n,fade=1-ease.in(seg(st.b,0,.5));if(vis<=0||fade<=0)return;
  ctx.save();ctx.globalAlpha=.5*fade;ctx.strokeStyle=C.c1;ctx.lineWidth=2;
  GOLD.forEach((t,k)=>{if(k<vis)ctx.strokeRect(t.x,t.y,t.w,t.h);});
  ctx.globalAlpha=.75*fade;ctx.strokeStyle=C.text;ctx.lineWidth=5;ctx.beginPath();
  GOLD.forEach((t,k)=>{if(t.d<0)return;const v=clamp(vis-k);if(v<=0)return;const d=t.d,s=t.w;
    const cx=d===0||d===3?t.x+s:t.x,cy=d===0||d===1?t.y+s:t.y,a0=Math.PI+d*Math.PI/2;ctx.moveTo(cx+Math.cos(a0)*s,cy+Math.sin(a0)*s);ctx.arc(cx,cy,s,a0,a0+Math.PI/2*v);});
  ctx.stroke();ctx.restore();}
function sineFill(ctx,st){const C=st.c,A=70,k=TAU/760,ph=st.t*6+st.rnd(5)*6,wave=(x,E)=>E+A*Math.sin(k*x+ph)+A*.35*Math.sin(k*2.3*x-ph*1.3);
  const lo=-A*1.4-20,hi=H+A*1.4+20;let bgPath=null,edges=[];
  [C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.18);if(pi<=0)return;const Eb=lerp(lo,hi,ease.io(pi)),Et=lerp(lo,hi,ease.io(po));if(po>=1)return;
    const p=new Path2D();for(let x=0;x<=W;x+=24){const y=wave(x,Et);x?p.lineTo(x,y):p.moveTo(x,y);}for(let x=W;x>=0;x-=24)p.lineTo(x,wave(x,Eb));p.closePath();
    ctx.fillStyle=col;ctx.fill(p);if(L===1){bgPath=p;if(pi<1)edges.push(Eb);if(po>0)edges.push(Et);}});
  if(!bgPath)return;ctx.save();ctx.clip(bgPath);ctx.strokeStyle=C.text;
  for(let x=0;x<=W;x+=60){ctx.globalAlpha=x%300===0?.16:.07;ctx.lineWidth=x%300===0?2:1.5;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
  for(let y=0;y<=H;y+=60){ctx.globalAlpha=y%300===0?.16:.07;ctx.lineWidth=y%300===0?2:1.5;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  ctx.globalAlpha=.35;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,H-180);ctx.lineTo(W,H-180);ctx.moveTo(240,0);ctx.lineTo(240,H);ctx.stroke();
  ctx.restore();
  ctx.save();ctx.strokeStyle=C.c3;ctx.lineWidth=7;edges.forEach(E=>{ctx.beginPath();for(let x=0;x<=W;x+=24){const y=wave(x,E);x?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();});ctx.restore();}
const SYM=['+','−','×','÷','=','π','Σ','∫','√','∞','Δ','θ','≈','φ','λ','∂'];
function symbolTiles(ctx,st){const C=st.c,cs=160,cols=12,rows=7;
  [C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const d=(i+j)/(cols+rows-2)*.5;const s=st.b>0?1-ease.io(seg(po,d,d+.5)):ease.io(seg(pi,d,d+.5));if(s<=0)continue;
      const cx=i*cs+cs/2,cy=j*cs+cs/2,h=cs*s;rect(ctx,i*cs-.5,cy-h/2-.5,cs+1,h+1,col);
      if(L===1){ctx.save();ctx.translate(cx,cy);ctx.scale(st.mirror?-1:1,s);ctx.fillStyle=(i+j)%2?C.c2:C.c3;ctx.globalAlpha=.3;
        ctx.font='400 84px "STIX Two Text", serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(SYM[Math.floor(st.rnd(600+j*cols+i)*SYM.length)],0,4);ctx.restore();}}});}
function polarRose(ctx,st){const C=st.c,ctr=[W/2,H/2],P=rosePath(st.t*1.2);const info=iris(ctx,st,[C.c3,C.c1,C.bg],P,ctr,ctr,1880,.13);
  if(!info)return;ctx.save();clipIris(ctx,info,P,ctr,ctr);ctx.translate(W/2,H/2);ctx.strokeStyle=C.text;ctx.globalAlpha=.22;ctx.lineWidth=3;
  const R=430,rot=st.t*.6;ctx.beginPath();for(let k=0;k<=720;k++){const th=k/720*TAU,r=R*Math.cos(4*th);const x=r*Math.cos(th+rot),y=r*Math.sin(th+rot);k?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();
  ctx.beginPath();ctx.arc(0,0,R+40,0,TAU);ctx.stroke();
  for(let k=0;k<24;k++){const a=k*TAU/24+rot,l=k%6?16:34;ctx.beginPath();ctx.moveTo(Math.cos(a)*(R+40),Math.sin(a)*(R+40));ctx.lineTo(Math.cos(a)*(R+40+l),Math.sin(a)*(R+40+l));ctx.stroke();}
  ctx.restore();}

/* =========================================================
   ADDED VARIATIONS (existing looks)
   ========================================================= */
function splitDoors(ctx,st){const C=st.c;[C.c1,C.c3,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,3,.1);if(pi<=0)return;const e=st.b>0?1-ease.io(po):ease.io(pi);if(e<=0)return;const h=H/2*e+1;rect(ctx,0,0,W,h,col);rect(ctx,0,H-h,W,h,col);});}
function chevronPush(ctx,st){const C=st.c,D=H*.42;
  [C.c1,C.c3,C.c2,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,4,.08);if(pi<=0||po>=1)return;const xl=lerp(-10,W+D+10,ease.io(pi)),tr=lerp(-10,W+D+10,ease.io(po));
    ctx.beginPath();ctx.moveTo(tr-D,0);ctx.lineTo(xl-D,0);ctx.lineTo(xl,H/2);ctx.lineTo(xl-D,H);ctx.lineTo(tr-D,H);ctx.lineTo(tr,H/2);ctx.closePath();ctx.fillStyle=col;ctx.fill();});}

const TRI=(()=>{const w=160,h=w*Math.sqrt(3)/2,out=[];for(let r=0;r*h<H;r++){const y0=r*h,sh=(r%2)*w/2;for(let j=0;j<W/(w/2)+5;j++){const x=j*w/2-w-w/2+sh;
  if(j%2===0)out.push([[x,y0+h],[x+w,y0+h],[x+w/2,y0]]);else out.push([[x,y0],[x+w/2,y0+h],[x+w,y0]]);}}return out;})();
function triMosaic(ctx,st){const C=st.c,pal=[C.c1,C.c2,C.c3];
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const paths=new Map();
    TRI.forEach((t,k)=>{const cx=(t[0][0]+t[1][0]+t[2][0])/3,cy=(t[0][1]+t[1][1]+t[2][1])/3,d=Math.min(.5,(clamp(cx/W)*.7+st.rnd(1500+k)*.3)*.5);
      const s=st.b>0?1-ease.io(seg(po,d,d+.5)):ease.io(seg(pi,d,d+.5));if(s<=0)return;const sc=s*1.03,col=L?C.bg:pal[Math.floor(st.rnd(1700+k)*3)];
      const p=paths.get(col)||new Path2D();paths.set(col,p);t.forEach((v,i)=>{const x=cx+(v[0]-cx)*sc,y=cy+(v[1]-cy)*sc;i?p.lineTo(x,y):p.moveTo(x,y);});p.closePath();});
    paths.forEach((p,col)=>{ctx.fillStyle=col;ctx.fill(p);});});}
function ringRipple(ctx,st){const C=st.c,pal=[C.c1,C.c2,C.c3],rw=110,R=1130,ctr=[W/2,H/2],ph=(st.t*260)%(rw*3);
  const drawRings=rlim=>{const n=Math.ceil((rlim+rw*3)/rw);for(let k=n;k>=0;k--){const r=Math.min(rlim,k*rw+ph);if(r<=0)continue;ctx.beginPath();ctx.arc(W/2,H/2,r,0,TAU);ctx.fillStyle=pal[k%3];ctx.fill();}};
  const [pi,po]=lp(st,0,2,.2);
  if(st.b>0){const rh=ease.io(po)*R;if(rh<R){ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);if(rh>0)circlePath(ctx,W/2,H/2,rh);ctx.clip('evenodd');drawRings(R+20);ctx.restore();}}
  else if(pi>0)drawRings(ease.io(pi)*R);
  iris(ctx,st,['rgba(0,0,0,0)',C.bg],circlePath,ctr,ctr,R,.2);}

function candyStripes(ctx,st){const C=st.c,D=2400,n=12,th=D/n;ctx.save();ctx.translate(W/2,H/2);ctx.rotate(-Math.PI/4);
  [[C.c1,C.c3],[C.bg]].forEach((cols,L)=>{const [pi,po]=lp(st,L,2,.2),paths=new Map();
    for(let i=0;i<n;i++){const p1=ease.io(stag(pi,i,n,.45)),p0=ease.io(stag(po,i,n,.45));if(p1<=p0)continue;const span=D+2*th,x0=-D/2-th+span*p0,x1=-D/2-th+span*p1,y0=-D/2+i*th;
      const col=cols[i%cols.length],p=paths.get(col)||new Path2D();paths.set(col,p);rrPath(p,x0,y0-.5,Math.max(1,x1-x0),th+1,th/2);}
    paths.forEach((p,col)=>{ctx.fillStyle=col;ctx.fill(p);});});
  ctx.restore();}
function paintDrip(ctx,st){const C=st.c,nd=16;
  [C.c1,C.c2,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,3,.12);if(pi<=0)return;const Eb=lerp(-380,H+10,ease.io(pi)),Et=st.b>0?lerp(-10,H+420,ease.in(po)):-10;if(Et>=H)return;
    const p=new Path2D();if(Eb>Et)p.rect(0,Et,W,Eb-Et);
    if(Eb<H+5){for(let k=0;k<nd;k++){const s=2000+k+L*50,x=(k+.5)/nd*W+(st.rnd(s)-.5)*60,w=46+st.rnd(s+100)*70,len=(90+st.rnd(s+200)*260)*Math.min(1,pi*1.6);
      if(len<=0)continue;const top=Math.max(Et,Eb-4);p.rect(x-w/2,top,w,Eb+len-top);p.moveTo(x+w/2,Eb+len);p.arc(x,Eb+len,w/2,0,TAU);}}
    ctx.fillStyle=col;ctx.fill(p);});}

function snakeFill(ctx,st){const C=st.c,B=60,cols=32,bands=6,rpb=3,per=cols*rpb;
  [C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.18);if(pi<=0)return;
    for(let b=0;b<bands;b++){const nIn=Math.floor(stag(pi,b,bands,.3)*(per+.999)),nOut=Math.floor(stag(po,b,bands,.3)*(per+.999));
      for(let k=nOut;k<nIn&&k<per;k++){const rr=Math.floor(k/cols),ii=(rr+b)%2?cols-1-k%cols:k%cols,j=b*rpb+rr;rect(ctx,ii*B,j*B,B,B,(L===1&&k===nIn-1&&nIn<per)?C.c3:col);}}});}
function checkerFlip(ctx,st){const C=st.c,B=120,cols=16,rows=9;
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const par=(i+j)%2,id=j*cols+i;let raw;
      if(st.b>0){const d=(1-par)*.45+st.rnd(2500+id)*.15;raw=1-seg(po,d,d+.4);}else{const d=par*.45+st.rnd(2400+id)*.15;raw=seg(pi,d,d+.4);}
      const s=Math.ceil(raw*4)/4;if(s<=0)continue;const sz=B*s+1;rect(ctx,i*B+B/2-sz/2,j*B+B/2-sz/2,sz,sz,L?C.bg:(par?C.c1:C.c2));}});}

function hexDump(ctx,st){const C=st.c,rh=36,rows=30,addr=mix(C.bg,C.c2,.7),dat=mix(C.bg,C.c1,.45),ext=[],bgp=new Path2D();
  for(let r=0;r<rows;r++){const pin=ease.out(stag(st.a,r,rows,.6)),pout=ease.in(stag(st.b,rows-1-r,rows,.6));ext.push([W*pout,W*pin,pin]);if(W*pin>W*pout)bgp.rect(W*pout-1,r*rh-.5,W*(pin-pout)+2,rh+1);}
  ctx.fillStyle=C.bg;ctx.fill(bgp);
  for(let r=0;r<rows;r++){const [x0,x1,pin]=ext[r];if(x1<=x0)continue;const y=r*rh;if(pin<1)rect(ctx,x1-10,y,10,rh,C.c1);
    ctx.save();ctx.beginPath();ctx.rect(x0,y,x1-x0,rh);ctx.clip();if(st.mirror){ctx.translate(W,0);ctx.scale(-1,1);}
    ctx.font='500 24px "JetBrains Mono", monospace';ctx.textAlign='left';let s='';for(let k=0;k<24;k++)s+=Math.floor(st.rnd(3000+r*40+k)*256).toString(16).toUpperCase().padStart(2,'0')+' ';
    ctx.fillStyle=addr;ctx.fillText((r*16+(st.seed%64)*256).toString(16).toUpperCase().padStart(8,'0'),40,y+26);ctx.fillStyle=dat;ctx.fillText(s,240,y+26);ctx.restore();}}
function circuit(ctx,st){const C=st.c,n=12,bh=H/n,rk=ranks(n,51,st);
  for(let i=0;i<n;i++){const pin=ease.io(stag(st.a,rk[i],n,.5)),pout=ease.io(stag(st.b,rk[i],n,.5)),ext=W+60,x1=-30+ext*pin,x0=-30+ext*pout;if(x1<=x0)continue;const y=i*bh,cy=y+bh/2,xs=Math.max(0,x0);
    rect(ctx,xs-1,y-.5,x1-xs+2,bh+1,C.bg);ctx.save();ctx.beginPath();ctx.rect(x0,y,x1-x0,bh);ctx.clip();
    ctx.strokeStyle=mix(C.bg,C.c1,.5);ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(0,cy);ctx.lineTo(W,cy);ctx.stroke();
    for(let k=0;k<6;k++){const s=3500+i*9+k,px=(k+.5+(st.rnd(s)-.5)*.6)/6*W;ctx.strokeStyle=mix(C.bg,C.c1,.4);ctx.lineWidth=4;
      if(st.rnd(s+100)>.5){ctx.beginPath();ctx.moveTo(px,cy);ctx.lineTo(px,cy+(st.rnd(s+200)>.5?bh/2:-bh/2));ctx.stroke();}
      ctx.fillStyle=mix(C.bg,C.c3,.5);ctx.fillRect(px-14,cy-14,28,28);}
    ctx.restore();if(pin<1){rect(ctx,xs,cy-3,x1-xs,6,C.c1);ctx.fillStyle=C.c1;ctx.beginPath();ctx.arc(x1,cy,14,0,TAU);ctx.fill();}}}

function vennPath(ctx,cx,cy,r){const d=200;for(let k=0;k<3;k++){const a=-Math.PI/2+k*TAU/3,x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d;ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,TAU);}}
const vennHole=(ctx,cx,cy,r)=>circlePath(ctx,cx,cy,r*.84);
function venn(ctx,st){const C=st.c,ctr=[W/2,H/2];const info=iris(ctx,st,[C.c1,C.c2,C.bg],vennPath,ctr,ctr,1340,.13,vennHole);if(!info)return;
  ctx.save();clipIris(ctx,info,vennPath,ctr,ctr,vennHole);ctx.globalAlpha=.28;ctx.strokeStyle=C.text;ctx.lineWidth=4;
  for(let k=0;k<3;k++){const a=-Math.PI/2+k*TAU/3+st.t*.5;ctx.beginPath();ctx.arc(W/2+Math.cos(a)*150,H/2+Math.sin(a)*150,330,0,TAU);ctx.stroke();}ctx.restore();}
const hexCacheMap={};
function hexCells(R){if(hexCacheMap[R])return hexCacheMap[R];const out=[],dx=1.5*R,dy=Math.sqrt(3)*R;for(let c=-1;c*dx<W+R*2;c++)for(let r=-1;r*dy<H+dy;r++)out.push([c*dx,r*dy+(c&1?dy/2:0),c,r]);return hexCacheMap[R]=out;}
function hexAt(p,x,y,R,s){for(let k=0;k<6;k++){const a=k*Math.PI/3,px=x+Math.cos(a)*R*s,py=y+Math.sin(a)*R*s;k?p.lineTo(px,py):p.moveTo(px,py);}p.closePath();}
function hexTiling(ctx,st){const C=st.c,R=80,cells=hexCells(R),pal=[C.c1,C.c2,C.c3],ox=W*(.2+st.rnd(7)*.6),oy=H/2;
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const paths=new Map();
    cells.forEach(([x,y,c,r])=>{const d=Math.min(.6,Math.hypot(x-ox,y-oy)/2100*.6),s=st.b>0?1-ease.io(seg(po,d,d+.4)):ease.io(seg(pi,d,d+.4));if(s<=0)return;
      const q=c,rr=r-(c-(c&1))/2,col=L?C.bg:pal[(((q-rr)%3)+3)%3],p=paths.get(col)||new Path2D();paths.set(col,p);hexAt(p,x,y,R,s*1.03);});
    paths.forEach((p,col)=>{ctx.fillStyle=col;ctx.fill(p);});});}

/* =========================================================
   7 · VIDEO GAME
   ========================================================= */
function loadingBar(ctx,st){const C=st.c;
  if(st.b>0){const off=ease.io(st.b)*(H/2+10);rect(ctx,0,-off,W,H/2+1,C.bg);rect(ctx,0,H/2+off-1,W,H/2+1,C.bg);rect(ctx,0,H/2-off-6,W,6,C.c1);rect(ctx,0,H/2+off,W,6,C.c1);return;}
  if(st.a<=0)return;const e=ease.io(seg(st.a,.55,1)),ap=ease.out(seg(st.a,0,.12)),bw=lerp(1400,W+40,e)*ap,bh=lerp(110,H+40,e),x=W/2-bw/2,y=H/2-bh/2;
  rect(ctx,x,y,bw,bh,C.bg);ctx.strokeStyle=C.c1;ctx.lineWidth=6;ctx.strokeRect(x+3,y+3,bw-6,bh-6);
  if(e<.15&&ap>=1){const n=20,fill=Math.floor(seg(st.a,.1,.55)*n+1e-4),sw=1340/n;ctx.globalAlpha=1-e/.15;for(let k=0;k<fill;k++)rect(ctx,W/2-670+k*sw+4,H/2-30,sw-8,60,k%5===4?C.c3:C.c2);ctx.globalAlpha=1;}}
function versus(ctx,st){const C=st.c,sk=240,gap=W/2+sk+40;
  const side=(L,dir,col)=>{const [pi,po]=lp(st,L,2,.12);if(pi<=0)return 0;const e=st.b>0?1-ease.in(po):ease.back(pi);if(e<=0)return 0;const sx=W/2+(1-e)*gap*dir;
    fillPoly(ctx,dir<0?[[-20,0],[sx+sk/2+10,0],[sx-sk/2+10,H],[-20,H]]:[[W+20,0],[sx+sk/2-10,0],[sx-sk/2-10,H],[W+20,H]],col);return e;};
  const e1=side(0,-1,C.c1),e2=side(1,1,C.c2);
  if(e1>.97&&e2>.97){const pts=[];for(let k=0;k<=12;k++){const t=k/12;pts.push([W/2+sk/2-sk*t+(k>0&&k<12?(k%2?24:-24):0),H*t]);}
    ['lw14','lw4'].forEach((_,i)=>{ctx.strokeStyle=i?C.text:C.c3;ctx.lineWidth=i?4:16;ctx.lineJoin='miter';ctx.beginPath();pts.forEach((p,k)=>k?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.stroke();});}}
function hexShield(ctx,st){const C=st.c,R=72,cells=hexCells(R);
  [[C.c1,.9],[C.bg,1.04]].forEach(([col,sc],L)=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const p=new Path2D();
    cells.forEach(([x,y])=>{const d=Math.min(.55,Math.hypot(x-W/2,y-H/2)/1150*.55),s=st.b>0?1-ease.in(seg(po,d,d+.45)):ease.back(seg(pi,d,d+.45));if(s<=0)return;hexAt(p,x,y,R,s*sc);});
    ctx.fillStyle=col;ctx.fill(p);});
  const al=.25*seg(st.a,.7,1)*(1-seg(st.b,0,.2));if(al>0){ctx.save();ctx.globalAlpha=al;ctx.strokeStyle=C.c2;ctx.lineWidth=3;const p=new Path2D();cells.forEach(([x,y])=>hexAt(p,x,y,R,.86));ctx.stroke(p);ctx.restore();}}
function speedLines(ctx,st){const C=st.c,n=40,rh=H/n,pal=[C.c1,C.c2,C.c3];
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const paths=new Map();
    for(let i=0;i<n;i++){const d=st.rnd(4000+i+L*77)*.5,ext=W+400,xh=W+200-ext*ease.in(seg(pi,d,d+.5)),xt=W+200-ext*ease.in(seg(po,d,d+.5));if(xt<=xh)continue;
      const col=L?C.bg:pal[i%3],p=paths.get(col)||new Path2D();paths.set(col,p);p.rect(xh,i*rh-.5,xt-xh,rh+1);}
    paths.forEach((p,col)=>{ctx.fillStyle=col;ctx.fill(p);});});}
function powerBurst(ctx,st){const C=st.c,ctr=[W/2,H/2],P=starPath(24,.82,st.t*.8);const info=iris(ctx,st,[C.c3,C.c1,C.bg],P,ctr,ctr,1400,.12);
  if(info){ctx.save();clipIris(ctx,info,P,ctr,ctr);ctx.strokeStyle=C.c2;ctx.lineWidth=5;ctx.globalAlpha=.25;for(let k=0;k<6;k++){const r=(st.t*900+k*200)%1200;if(r<=0)continue;ctx.beginPath();ctx.arc(W/2,H/2,r,0,TAU);ctx.stroke();}ctx.restore();}
  const fl=st.b>0?0:Math.sin(Math.PI*seg(st.a,0,.25))*.55;if(fl>0){ctx.globalAlpha=fl;rect(ctx,0,0,W,H,C.text);ctx.globalAlpha=1;}}
function diamondWipe(ctx,st){const C=st.c,B=120,cols=17,rows=10;
  [C.c2,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.18);if(pi<=0)return;const p=new Path2D();
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const d=(i/(cols-1)*.8+j/(rows-1)*.2)*.55,s=st.b>0?1-ease.io(seg(po,d,d+.45)):ease.io(seg(pi,d,d+.45));if(s<=0)continue;
      const cx=i*B,cy=j*B,r=B*s*1.01;p.moveTo(cx,cy-r);p.lineTo(cx+r,cy);p.lineTo(cx,cy+r);p.lineTo(cx-r,cy);p.closePath();}
    ctx.fillStyle=col;ctx.fill(p);});}

/* =========================================================
   8 · CODE
   ========================================================= */
function codeRow(st,r){if(st.rnd(5003+r*7)<.12)return [];const ind=st.rnd(5001+r*3)>.15?Math.floor(st.rnd(5000+r*3)*4)*70:0,toks=[];let x=150+ind;const nt=1+Math.floor(st.rnd(5002+r*3)*5);
  for(let k=0;k<nt;k++){const w=40+st.rnd(5100+r*13+k)*180;toks.push([x,w,Math.floor(st.rnd(5200+r*13+k)*4)]);x+=w+22;if(x>W-220)break;}return toks;}
function drawCodeRow(ctx,st,r,y,rh,a){const C=st.c,cols=[C.c1,C.c2,C.c3,mix(C.bg,C.text,.45)];ctx.globalAlpha=a;
  codeRow(st,r).forEach(([x,w,c])=>{ctx.fillStyle=cols[c];ctx.beginPath();rrPath(ctx,x,y+rh/2-9,w,18,9);ctx.fill();});ctx.globalAlpha=1;}
function angleBrackets(ctx,st){const C=st.c,D=420,mid=W/2+D/2;
  [[C.c1,C.c2],[C.bg,C.bg]].forEach((pair,L)=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const e=st.b>0?1-ease.io(po):ease.io(pi);if(e<=0)return;
    const xl=lerp(-10,mid+2,e),xr=lerp(W+D+10,mid-2,e);
    fillPoly(ctx,[[-10,0],[xl-D,0],[xl,H/2],[xl-D,H],[-10,H]],pair[0]);fillPoly(ctx,[[W+10,0],[xr-D,0],[xr,H/2],[xr-D,H],[W+10,H]],pair[1]);});}
function syntaxLines(ctx,st){const C=st.c,rows=20,rh=H/rows,gut=mix(C.bg,C.text,.07),num=mix(C.bg,C.text,.35),xs=[],bp=new Path2D(),gp=new Path2D();
  for(let r=0;r<rows;r++){const pin=ease.out(stag(st.a,r,rows,.65)),pout=ease.in(stag(st.b,rows-1-r,rows,.65)),xe=st.b>0?(W+20)*(1-pout):(W+20)*pin;xs.push([xe,pin]);if(xe>0){bp.rect(-1,r*rh-.5,xe+1,rh+1);gp.rect(0,r*rh-.5,Math.min(xe,110),rh+1);}}
  ctx.fillStyle=C.bg;ctx.fill(bp);ctx.fillStyle=gut;ctx.fill(gp);
  for(let r=0;r<rows;r++){const [xe,pin]=xs[r];if(xe<=0)continue;const y=r*rh;
    ctx.save();ctx.beginPath();ctx.rect(0,y,xe,rh);ctx.clip();drawCodeRow(ctx,st,r,y,rh,.6);ctx.fillStyle=num;ctx.font='500 22px "JetBrains Mono", monospace';ctx.textAlign='center';st.ftext(ctx,String(r+1),55,y+rh/2+8);ctx.restore();
    if(st.b<=0&&pin<1)rect(ctx,xe-8,y+6,8,rh-12,C.c1);}}
function diffWipe(ctx,st){const C=st.c,rows=24,rh=H/rows,add=mix(C.bg,'#2ea043',.5),del=mix(C.bg,'#da3633',.5);
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const rk=ranks(rows,61+L,st);
    const ex=[],paths=new Map();for(let r=0;r<rows;r++){const x1=(W+20)*ease.io(stag(pi,rk[r],rows,.5)),x0=(W+20)*ease.io(stag(po,rk[r],rows,.5)),col=L?C.bg:(st.rnd(6000+r)>.45?add:del);ex.push([x0,x1]);
      if(x1>x0){const p=paths.get(col)||new Path2D();paths.set(col,p);p.rect(x0-1,r*rh-.5,x1-x0+2,rh+1);}}
    paths.forEach((p,col)=>{ctx.fillStyle=col;ctx.fill(p);});
    for(let r=0;r<rows;r++){const [x0,x1]=ex[r];if(x1<=x0)continue;const y=r*rh,isAdd=st.rnd(6000+r)>.45;ctx.save();ctx.beginPath();ctx.rect(x0,y,x1-x0,rh);ctx.clip();
      if(L===0){ctx.fillStyle=isAdd?'#7ee787':'#ffa198';ctx.font='700 30px "JetBrains Mono", monospace';ctx.textAlign='center';st.ftext(ctx,isAdd?'+':'−',50,y+rh/2+10);}
      drawCodeRow(ctx,st,r+40,y,rh,L?.3:.55);ctx.restore();}});}
function selectAll(ctx,st){const C=st.c,rows=18,rh=H/rows,sel=mix(C.bg,C.c3,.45);
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.22);if(pi<=0)return;
    const bp=new Path2D();for(let r=0;r<rows;r++){const x1=(W+10)*stag(pi,r,rows,.8),x0=(W+10)*stag(po,r,rows,.8);if(x1>x0)bp.rect(x0-1,r*rh-.5,x1-x0+2,rh+1);}ctx.fillStyle=L?C.bg:sel;ctx.fill(bp);
    for(let r=0;r<rows;r++){const fi=stag(pi,r,rows,.8),fo=stag(po,r,rows,.8),x1=(W+10)*fi,x0=(W+10)*fo;if(x1<=x0)continue;const y=r*rh;ctx.save();ctx.beginPath();ctx.rect(x0,y,x1-x0,rh);ctx.clip();drawCodeRow(ctx,st,r+90,y,rh,L?.35:.8);ctx.restore();
      if(L===0&&fi>0&&fi<1)rect(ctx,x1-3,y+6,5,rh-12,C.c1);}});}
function scrollDoc(ctx,st){const C=st.c;
  [C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.15);if(pi<=0||po>=1)return;const y=st.b>0?-ease.in(po)*(H+20):(1-ease.out(pi))*(H+20);rect(ctx,0,y-1,W,H+2,col);
    if(L===1){ctx.save();ctx.beginPath();ctx.rect(0,y,W,H);ctx.clip();const rh=54,scroll=st.t*900,start=Math.floor(scroll/rh);
      for(let r=start;r<start+22;r++)drawCodeRow(ctx,st,r,y+r*rh-scroll,rh,.45);
      rect(ctx,W-160,y,160,H,mix(C.bg,C.text,.05));const cols=[C.c1,C.c2,C.c3,C.text];ctx.globalAlpha=.35;
      for(let r=0;r<90;r++)codeRow(st,r).forEach(([x,w,c])=>{ctx.fillStyle=cols[c];ctx.fillRect(W-150+x*.06,y+20+r*11,w*.06,5);});ctx.globalAlpha=1;
      rect(ctx,W-160,y+20+scroll/rh*11,160,20*11,mix(C.bg,C.text,.1));ctx.restore();}});}
function editorTabs(ctx,st){const C=st.c,tabH=70,names=['show.js','stinger.css','main.py','README.md'];if(st.a<=0)return;let ty,panel;
  if(st.b>0){panel=lerp(H,tabH,ease.in(seg(st.b,0,.7)));ty=-ease.in(seg(st.b,.6,1))*(tabH+20);}
  else{ty=-(1-ease.out(seg(st.a,0,.35)))*(tabH+20);panel=lerp(tabH,H,ease.io(seg(st.a,.3,1)));}
  rect(ctx,0,ty-1,W,tabH+2,mix(C.bg,'#000000',.35));
  if(panel>tabH){rect(ctx,0,ty+tabH,W,panel-tabH+1,C.bg);ctx.save();ctx.beginPath();ctx.rect(0,ty+tabH,W,panel-tabH);ctx.clip();for(let r=0;r<18;r++)drawCodeRow(ctx,st,r+200,ty+tabH+12+r*56,56,.4);ctx.restore();}
  ctx.save();ctx.beginPath();ctx.rect(0,ty-1,W,tabH+1);ctx.clip();
  names.forEach((n,k)=>{const x=20+k*300;ctx.beginPath();rrPath(ctx,x,ty+12,280,tabH,12);ctx.fillStyle=k===0?C.bg:mix(C.bg,'#000000',.15);ctx.fill();if(k===0)rect(ctx,x,ty+12,280,4,C.c1);
    ctx.fillStyle=k===0?C.text:mix(C.bg,C.text,.5);ctx.font='500 26px "JetBrains Mono", monospace';ctx.textAlign='center';st.ftext(ctx,n,x+140,ty+12+38);});ctx.restore();}

/* =========================================================
   9 · PRODUCTION
   ========================================================= */
function stripeBar(ctx,x,y,w,h,a,b,off){ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();rect(ctx,x,y,w,h,a);ctx.fillStyle=b;
  for(let k=-2;k*160<w+h+320;k++){const sx=x+k*160+off;ctx.beginPath();ctx.moveTo(sx,y);ctx.lineTo(sx+80,y);ctx.lineTo(sx+80-h,y+h);ctx.lineTo(sx-h,y+h);ctx.closePath();ctx.fill();}ctx.restore();}
function clapPos(st){const SH=100;if(st.b>0)return {top:lerp(SH,H+SH*2+20,ease.in(st.b)),ang:0};return {top:lerp(H+SH*2+20,SH,ease.out(seg(st.a,0,.65))),ang:-.42*(1-ease.in(seg(st.a,.7,.92)))};}
function clapper(ctx,st){const C=st.c,SH=100;if(st.a<=0)return;const {top,ang}=clapPos(st),dark=mix(C.bg,'#000000',.25),chalk=mix(C.bg,C.text,.4);
  rect(ctx,-10,top,W+20,H+20,C.bg);stripeBar(ctx,-10,top,W+20,SH,C.text,dark,0);
  ctx.strokeStyle=chalk;ctx.lineWidth=4;const y1=top+650,y2=top+800;ctx.beginPath();ctx.moveTo(60,y1);ctx.lineTo(W-60,y1);ctx.moveTo(60,y2);ctx.lineTo(W-60,y2);
  ctx.moveTo(W/3,y1);ctx.lineTo(W/3,top+H);ctx.moveTo(W*2/3,y1);ctx.lineTo(W*2/3,top+H);ctx.stroke();
  ctx.save();ctx.translate(-10,top);ctx.rotate(ang);stripeBar(ctx,0,-SH,W+60,SH,C.text,dark,80);ctx.restore();
  const fl=st.b>0?0:Math.sin(Math.PI*seg(st.a,.9,.98))*.35;if(fl>0){ctx.globalAlpha=fl;rect(ctx,0,0,W,H,'#ffffff');ctx.globalAlpha=1;}}
clapper.hud=(ctx,st)=>{if(st.a<=0)return;const {top}=clapPos(st),C=st.c;if(top>=H)return;ctx.fillStyle=mix(C.bg,C.text,.55);ctx.textAlign='left';ctx.font='700 30px "Courier Prime", "Courier New", monospace';
  const y1=top+650,y2=top+800;[['ROLL','A001'],['SCENE','12'],['TAKE','3']].forEach(([l,v],k)=>{ctx.fillText(l,90+k*W/3,y1+44);ctx.font='700 64px "Courier Prime", "Courier New", monospace';ctx.fillText(v,90+k*W/3,y1+120);ctx.font='700 30px "Courier Prime", "Courier New", monospace';});
  ctx.fillText('PROD.',90,top+130+0);ctx.fillText('DIRECTOR',90,y2+44);ctx.fillText('CAMERA',90+W/3,y2+44);ctx.fillText('DATE',90+W*2/3,y2+44);};
function leaderSweep(ctx,st){const C=st.c,R=1140,s0=-Math.PI/2;let bgA=null;
  [C.c2,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0||po>=1)return;const a1=s0+TAU*ease.io(pi),a0=s0+TAU*ease.io(po),full=pi>=1&&po<=0;
    ctx.beginPath();if(full)ctx.rect(0,0,W,H);else{ctx.moveTo(W/2,H/2);ctx.arc(W/2,H/2,R,a0,a1);ctx.closePath();}ctx.fillStyle=col;ctx.fill();if(L===1)bgA=[a0,a1,full];});
  if(!bgA)return;ctx.save();ctx.beginPath();if(bgA[2])ctx.rect(0,0,W,H);else{ctx.moveTo(W/2,H/2);ctx.arc(W/2,H/2,R,bgA[0],bgA[1]);ctx.closePath();}ctx.clip();
  ctx.strokeStyle=C.text;ctx.globalAlpha=.2;ctx.lineWidth=5;[360,430].forEach(r=>{ctx.beginPath();ctx.arc(W/2,H/2,r,0,TAU);ctx.stroke();});
  ctx.beginPath();ctx.moveTo(0,H/2);ctx.lineTo(W,H/2);ctx.moveTo(W/2,0);ctx.lineTo(W/2,H);ctx.stroke();ctx.restore();
  if(!bgA[2]){const a=st.b>0?bgA[0]:bgA[1];ctx.strokeStyle=C.c1;ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(W/2,H/2);ctx.lineTo(W/2+Math.cos(a)*R,H/2+Math.sin(a)*R);ctx.stroke();}}
function filmStrip(ctx,st){const C=st.c,n=3,sh=H/n,frame=mix(C.bg,C.text,.22);if(st.a<=0)return;
  for(let i=0;i<n;i++){const dir=i%2?1:-1,pin=ease.io(stag(st.a,i,n,.35)),pout=ease.io(stag(st.b,i,n,.35)),off=st.b>0?-dir*(W+40)*pout:dir*(W+40)*(1-pin);if(Math.abs(off)>=W+40)continue;
    const y=i*sh,x=off;rect(ctx,x-1,y-.5,W+2,sh+1,C.bg);ctx.save();ctx.beginPath();ctx.rect(x,y,W,sh);ctx.clip();const drift=((st.t*-dir*300)%70+70)%70;ctx.fillStyle=C.c3;
    for(let k=-1;k<W/70+2;k++){const hx=x+k*70+drift;ctx.beginPath();rrPath(ctx,hx,y+16,38,26,6);rrPath(ctx,hx,y+sh-42,38,26,6);ctx.fill();}
    const fd=((st.t*-dir*300)%420+420)%420;ctx.strokeStyle=frame;ctx.lineWidth=5;for(let k=-1;k<W/420+2;k++){const fx=x+k*420+fd;ctx.beginPath();rrPath(ctx,fx+14,y+60,392,sh-120,10);ctx.stroke();}
    ctx.restore();}}
function vfPath(ctx,cx,cy,r){const k=r/1000,hw=W/2*1.06*k,hh=H/2*1.08*k;if(hw<1)return;rrPath(ctx,cx-hw,cy-hh,hw*2,hh*2,Math.max(1,60*k));}
function viewfinder(ctx,st){const C=st.c,ctr=[W/2,H/2];iris(ctx,st,[C.c2,C.bg],vfPath,ctr,ctr,1000,.18);}
viewfinder.hud=(ctx,st)=>{const C=st.c,a=st.tv;if(a<=0)return;ctx.globalAlpha=a;ctx.strokeStyle=C.text;ctx.lineWidth=6;const ix=110,iy=90,l=90;
  [[ix,iy,1,1],[W-ix,iy,-1,1],[ix,H-iy,1,-1],[W-ix,H-iy,-1,-1]].forEach(([x,y,sx,sy])=>{ctx.beginPath();ctx.moveTo(x,y+sy*l);ctx.lineTo(x,y);ctx.lineTo(x+sx*l,y);ctx.stroke();});
  if(Math.floor(st.frame/15)%2===0){ctx.fillStyle=C.c1;ctx.beginPath();ctx.arc(ix+50,iy+60,16,0,TAU);ctx.fill();}
  ctx.font='600 36px "IBM Plex Mono", monospace';ctx.textAlign='left';ctx.fillStyle=C.text;ctx.fillText('REC',ix+80,iy+73);
  const fn=Math.round(st.fps),ss=Math.floor(st.frame/fn);ctx.fillText('TC 01:00:'+String(10+ss).padStart(2,'0')+':'+String(st.frame%fn).padStart(2,'0'),ix+30,H-iy-30);
  ctx.textAlign='right';ctx.fillText('ISO 800   F2.8   1/50',W-ix-30,H-iy-30);ctx.strokeRect(W-ix-150,iy+40,100,44);ctx.fillRect(W-ix-50,iy+52,10,20);ctx.fillRect(W-ix-142,iy+48,60,28);};
function aperture(ctx,st){const C=st.c,R=1320,n=8;if(st.a<=0)return;const r=st.b>0?ease.io(st.b)*R:(1-ease.io(st.a))*R;if(r>=R)return;const rot=(1-r/R)*.9;
  const pts=[];for(let k=0;k<n;k++){const a=rot+k*TAU/n;pts.push([W/2+Math.cos(a)*r,H/2+Math.sin(a)*r]);}
  const hole=()=>{ctx.beginPath();ctx.rect(0,0,W,H);if(r>.5){pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();}};
  hole();ctx.fillStyle=C.bg;ctx.fill('evenodd');ctx.save();hole();ctx.clip('evenodd');
  for(let k=0;k<n;k++){const p=pts[k],q=pts[(k+1)%n],ua=rot+(k+.5)*TAU/n+Math.PI/2,ub=rot+(k+1.5)*TAU/n+Math.PI/2;
    ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(p[0]+Math.cos(ua)*3000,p[1]+Math.sin(ua)*3000);ctx.lineTo(q[0]+Math.cos(ub)*3000,q[1]+Math.sin(ub)*3000);ctx.lineTo(q[0],q[1]);ctx.closePath();
    ctx.fillStyle=mix(C.bg,C.text,k%2?.07:.02);ctx.fill();}
  ctx.strokeStyle=mix(C.bg,C.text,.3);ctx.lineWidth=4;for(let k=0;k<n;k++){const p=pts[k],ua=rot+(k+.5)*TAU/n+Math.PI/2;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(p[0]+Math.cos(ua)*3000,p[1]+Math.sin(ua)*3000);ctx.stroke();}
  ctx.restore();}
const BARS=['#c0c0c0','#c0c000','#00c0c0','#00c000','#c000c0','#c00000','#0000c0'],BARS2=['#0000c0','#131313','#c000c0','#131313','#00c0c0','#131313','#c0c0c0'],BARS3=['#08214c','#f0f0f0','#2c0a5c','#131313','#131313','#0a0a0a','#131313'];
function colorBars(ctx,st){const C=st.c,n=7,bw=W/n;
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.22);if(pi<=0)return;
    const paths=new Map(),add=(col,x,y,w,h)=>{const p=paths.get(col)||new Path2D();paths.set(col,p);p.rect(x,y,w,h);};
    for(let i=0;i<n;i++){const ein=ease.out(stag(pi,i,n,.5)),eo=ease.in(stag(po,n-1-i,n,.5)),y=st.b>0?-eo*(H+10):-(1-ein)*(H+10);if(y<=-H-10)continue;const x=i*bw-.5;
      if(L){add(C.bg,x,y,bw+1,H+1);continue;}add(BARS[i],x,y,bw+1,H*.67+.5);add(BARS2[i],x,y+H*.67-.5,bw+1,H*.08+1);add(BARS3[i],x,y+H*.75-.5,bw+1,H*.25+1);}
    paths.forEach((p,col)=>{ctx.fillStyle=col;ctx.fill(p);});});}

/* =========================================================
   10 · THEATRE
   ========================================================= */
function velvet(ctx,C,x0,x1,y0,y1,fw=110){if(x1-x0<1)return;const g=ctx.createLinearGradient(x0,0,x1,0),n=Math.max(1,Math.round((x1-x0)/fw)),hi=mix(C.c1,'#ffffff',.14);
  for(let k=0;k<n;k++){const a=k/n,d=1/n;g.addColorStop(a,C.c2);g.addColorStop(a+d*.35,C.c1);g.addColorStop(a+d*.55,hi);g.addColorStop(a+d*.8,C.c1);}g.addColorStop(1,C.c2);
  ctx.fillStyle=g;ctx.fillRect(x0,y0,x1-x0,y1-y0);}
function curtain(ctx,C,x0,x1,y0,y1,edge){velvet(ctx,C,x0,x1,y0,y1);rect(ctx,x0,y1-40,x1-x0,14,C.c3);ctx.fillStyle=mix(C.c3,'#000000',.2);for(let x=x0+3;x<x1;x+=12)ctx.fillRect(x,y1-26,6,22);
  if(edge){const ex=edge==='right'?x1:x0,g=ctx.createLinearGradient(ex,0,ex+(edge==='right'?-70:70),0);g.addColorStop(0,'rgba(0,0,0,.4)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(Math.min(ex,ex+(edge==='right'?-70:70)),y0,70,y1-y0);}}
function valance(ctx,C,y){if(y<=-80)return;const sw=320,n=Math.ceil(W/sw)+1,yp=y-24,dep=104,dark=mix(C.c2,'#000000',.3),lite=mix(C.c1,'#ffffff',.16);
  /* swags: crescents hanging from gather points on the pelmet edge; every pleat shares those two points */
  for(let k=-1;k<n;k++){const x=k*sw,x0=x-8,x1=x+sw+8;
    const sp=new Path2D();sp.moveTo(x0,yp-4);sp.quadraticCurveTo(x+sw/2,yp+2*dep,x1,yp-4);sp.closePath();
    const g=ctx.createLinearGradient(0,yp,0,yp+dep);g.addColorStop(0,dark);g.addColorStop(.35,C.c1);g.addColorStop(.7,lite);g.addColorStop(1,C.c2);ctx.fillStyle=g;ctx.fill(sp);
    ctx.save();ctx.clip(sp);ctx.lineCap='round';
    [.3,.52,.74].forEach(f=>{const cy=yp+2*dep*f;ctx.lineWidth=7;ctx.strokeStyle=dark;ctx.globalAlpha=.42;ctx.beginPath();ctx.moveTo(x0,yp-4);ctx.quadraticCurveTo(x+sw/2,cy,x1,yp-4);ctx.stroke();
      ctx.lineWidth=4;ctx.strokeStyle=lite;ctx.globalAlpha=.3;ctx.beginPath();ctx.moveTo(x0,yp-4);ctx.quadraticCurveTo(x+sw/2,cy+14,x1,yp-4);ctx.stroke();});
    ctx.restore();ctx.globalAlpha=1;
    ctx.strokeStyle=C.c3;ctx.lineWidth=10;ctx.beginPath();ctx.moveTo(x0,yp-4);ctx.quadraticCurveTo(x+sw/2,yp+2*dep,x1,yp-4);ctx.stroke();
    ctx.strokeStyle=mix(C.c3,'#000000',.25);ctx.lineWidth=3;for(let t=.08;t<.93;t+=.035){const u=1-t,px=u*u*x0+2*u*t*(x+sw/2)+t*t*x1,py=u*u*(yp-4)+2*u*t*(yp+2*dep)+t*t*(yp-4);ctx.beginPath();ctx.moveTo(px,py+4);ctx.lineTo(px,py+16);ctx.stroke();}}
  /* pelmet board over the swag tops */
  const pg=ctx.createLinearGradient(0,-10,0,yp);pg.addColorStop(0,C.c2);pg.addColorStop(.6,C.c1);pg.addColorStop(1,mix(C.c1,C.c2,.5));ctx.fillStyle=pg;ctx.fillRect(-10,-10,W+20,yp+10);
  rect(ctx,-10,yp-30,W+20,4,mix(C.c3,'#000000',.2));rect(ctx,-10,yp-14,W+20,14,C.c3);rect(ctx,-10,yp-14,W+20,3,mix(C.c3,'#ffffff',.35));
  /* jabot cords and tassels at each gather point */
  for(let k=0;k<n;k++){const x=k*sw;rect(ctx,x-3,yp-2,6,46,C.c3);ctx.fillStyle=mix(C.c3,'#ffffff',.35);ctx.beginPath();ctx.arc(x,yp+46,11,0,TAU);ctx.fill();
    ctx.fillStyle=C.c3;ctx.beginPath();ctx.moveTo(x-9,yp+54);ctx.quadraticCurveTo(x-20,yp+92,x-14,yp+104);ctx.lineTo(x+14,yp+104);ctx.quadraticCurveTo(x+20,yp+92,x+9,yp+54);ctx.closePath();ctx.fill();
    ctx.strokeStyle=mix(C.c3,'#000000',.3);ctx.lineWidth=2;for(let d=-10;d<=10;d+=5){ctx.beginPath();ctx.moveTo(x+d*.7,yp+70);ctx.lineTo(x+d,yp+104);ctx.stroke();}}}
function valY(st,down=170){return st.b>0?lerp(down,-90,ease.in(seg(st.b,.6,1))):lerp(-90,down,ease.out(seg(st.a,0,.35)));}
function centerClose(ctx,st){const C=st.c,cw=W/2+40;if(st.a<=0)return;const e=st.b>0?1-ease.io(seg(st.b,0,.8)):ease.io(seg(st.a,.18,1));
  if(e>0){const xl=lerp(0,W/2+40,e),xr=lerp(W,W/2-40,e);curtain(ctx,C,xl-cw,xl,-10,H,'right');curtain(ctx,C,xr,xr+cw,-10,H,'left');}valance(ctx,C,valY(st));}
function flyDrop(ctx,st){const C=st.c;if(st.a<=0)return;const yb=st.b>0?lerp(H+40,-80,ease.in(seg(st.b,0,.85))):lerp(-80,H+40,ease.out(seg(st.a,.15,1)));
  if(yb>-60)curtain(ctx,C,-10,W+10,yb-H-80,yb,null);valance(ctx,C,valY(st));}
function austrian(ctx,st){const C=st.c,sw=320;if(st.a<=0)return;let yb,depth;
  if(st.b>0){yb=lerp(H+20,-300,ease.in(seg(st.b,0,.9)));depth=lerp(40,190,ease.out(seg(st.b,0,.6)));}else{yb=lerp(-140,H+20,ease.out(seg(st.a,.1,1)));depth=40;}
  const n=Math.ceil(W/sw)+1,p=new Path2D();p.moveTo(-10,-20);p.lineTo(n*sw,-20);p.lineTo(n*sw,yb);for(let k=n-1;k>=0;k--)p.quadraticCurveTo(k*sw+sw/2,yb+2*depth,k*sw,yb);p.lineTo(-10,yb);p.closePath();
  const g=ctx.createLinearGradient(0,0,n*sw,0);for(let k=0;k<n;k++){const a=k/n,d=1/n;g.addColorStop(a,C.c2);g.addColorStop(a+d*.5,mix(C.c1,'#ffffff',.1));}g.addColorStop(1,C.c2);ctx.fillStyle=g;ctx.fill(p);
  ctx.save();ctx.clip(p);ctx.strokeStyle=mix(C.c2,'#000000',.2);ctx.globalAlpha=.4;ctx.lineWidth=5;for(let f=1;f<=4;f++)for(let k=0;k<n;k++){const yy=yb-f*70;ctx.beginPath();ctx.moveTo(k*sw,yy);ctx.quadraticCurveTo(k*sw+sw/2,yy+depth*1.4,k*sw+sw,yy);ctx.stroke();}ctx.restore();
  ctx.strokeStyle=C.c3;ctx.lineWidth=14;ctx.beginPath();ctx.moveTo(n*sw,yb);for(let k=n-1;k>=0;k--)ctx.quadraticCurveTo(k*sw+sw/2,yb+2*depth,k*sw,yb);ctx.stroke();
  valance(ctx,C,valY(st));}
function spotlight(ctx,st){const C=st.c,SR=400,cx=W/2,cy=H/2+20;if(st.a<=0)return;ctx.save();
  if(st.b>0){const rh=ease.io(st.b)*1160;if(rh>=1160){ctx.restore();return;}ctx.beginPath();ctx.rect(0,0,W,H);if(rh>0)circlePath(ctx,cx,cy,rh);ctx.clip('evenodd');}
  const rd=st.b>0?SR:lerp(1200,SR,ease.io(seg(st.a,0,.75))),dim={c1:mix(C.c1,C.bg,.55),c2:mix(C.c2,C.bg,.6),c3:mix(C.c3,C.bg,.4)};
  ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);circlePath(ctx,cx,cy,rd);ctx.clip('evenodd');rect(ctx,0,0,W,H,C.bg);
  velvet(ctx,dim,0,W,-10,H*.8,140);rect(ctx,0,H*.8,W,H*.2,mix(C.bg,'#3a2412',.5));for(let k=0;k<12;k++){ctx.fillStyle=dim.c3;ctx.beginPath();ctx.ellipse((k+.5)/12*W,H-28,26,10,0,0,TAU);ctx.fill();}
  valance(ctx,dim,150);ctx.restore();
  const al=st.b>0?1:seg(st.a,.45,1);if(al>0){ctx.save();ctx.globalAlpha=al;ctx.beginPath();circlePath(ctx,cx,cy,SR+14);ctx.clip();const lit={c1:mix(C.c1,'#ffffff',.18),c2:C.c1};velvet(ctx,lit,cx-SR-16,cx+SR+16,cy-SR-16,cy+SR+16,120);
    const g=ctx.createRadialGradient(cx,cy-80,0,cx,cy,SR+3);g.addColorStop(0,'rgba(255,240,200,.35)');g.addColorStop(.75,'rgba(255,240,200,0)');g.addColorStop(1,'rgba(0,0,0,.45)');ctx.fillStyle=g;ctx.fillRect(cx-SR-16,cy-SR-16,SR*2+32,SR*2+32);ctx.restore();}
  ctx.restore();}
function travelerTabs(ctx,st){const C=st.c,dark={c1:mix(C.c1,'#000000',.35),c2:mix(C.c2,'#000000',.35),c3:C.c3},cw=W/2+60;
  [dark,C].forEach((cc,L)=>{const [pi,po]=lp(st,L,2,.25);if(pi<=0)return;const e=st.b>0?1-ease.io(po):ease.io(pi);if(e<=0)return;
    const xl=lerp(0,W/2+60,e),xr=lerp(W,W/2-60,e);curtain(ctx,cc,xl-cw,xl,-10,H,'right');curtain(ctx,cc,xr,xr+cw,-10,H,'left');});}
function proscenium(ctx,st){const C=st.c;if(st.a<=0)return;let sc,e;
  if(st.b>0){e=1-ease.io(seg(st.b,0,.6));sc=lerp(1,2.5,ease.in(seg(st.b,.45,1)));}else{sc=lerp(2.5,1,ease.out(seg(st.a,0,.5)));e=ease.io(seg(st.a,.3,1));}
  if(e>0){const cw=W/2+40,xl=lerp(0,W/2+40,e),xr=lerp(W,W/2-40,e);curtain(ctx,C,xl-cw,xl,-10,H,'right');curtain(ctx,C,xr,xr+cw,-10,H,'left');}
  ctx.save();ctx.translate(W/2,H/2);ctx.scale(sc,sc);ctx.translate(-W/2,-H/2);const ox=230,oy=150,ob=H-90,ah=180;
  const open=(p,g)=>{p.moveTo(ox-g,ob+g);p.lineTo(ox-g,oy+ah);p.ellipse(W/2,oy+ah,W/2-ox+g,ah+g,0,Math.PI,TAU);p.lineTo(W-ox+g,ob+g);p.closePath();};
  const P=new Path2D();P.rect(-W,-H,W*3,H*3);open(P,0);const fg=ctx.createLinearGradient(0,0,0,H);fg.addColorStop(0,mix(C.bg,'#000000',.15));fg.addColorStop(1,C.bg);ctx.fillStyle=fg;ctx.fill(P,'evenodd');
  const t1=new Path2D();open(t1,0);ctx.strokeStyle=C.c3;ctx.lineWidth=16;ctx.stroke(t1);const t2=new Path2D();open(t2,44);ctx.lineWidth=5;ctx.globalAlpha=.6;ctx.stroke(t2);ctx.globalAlpha=1;
  rect(ctx,ox-80,ob,W-2*ox+160,26,C.c3);ctx.fillStyle=C.c3;ctx.beginPath();ctx.moveTo(W/2,oy-74);ctx.lineTo(W/2+34,oy-36);ctx.lineTo(W/2,oy+2);ctx.lineTo(W/2-34,oy-36);ctx.closePath();ctx.fill();
  ctx.restore();}

/* =========================================================
   11 · VARIETY SHOW (vintage, original design)
   ========================================================= */
function bulb(ctx,x,y,r,on,C,al=1){if(on){ctx.globalAlpha=al*.3;ctx.fillStyle=C.c3;ctx.beginPath();ctx.arc(x,y,r*1.9,0,TAU);ctx.fill();ctx.globalAlpha=al;ctx.fillStyle=mix(C.c3,'#ffffff',.55);}
  else{ctx.globalAlpha=al;ctx.fillStyle=mix(C.c3,C.bg,.6);}ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.globalAlpha=1;}
function bulbRect(ctx,x,y,w,h,step,r,st,C,al=1){const per=2*(w+h),n=Math.max(4,Math.round(per/step)),ph=Math.floor(st.frame/2);
  for(let k=0;k<n;k++){let d=k/n*per,px,py;if(d<w){px=x+d;py=y;}else if((d-=w)<h){px=x+w;py=y+d;}else if((d-=h)<w){px=x+w-d;py=y+h;}else{d-=w;px=x;py=y+h-d;}bulb(ctx,px,py,r,(k+ph)%3!==0,C,al);}}
function bulbRing(ctx,cx,cy,rr,st,C){const n=Math.max(8,Math.floor(TAU*rr/70)),ph=Math.floor(st.frame/2);for(let k=0;k<n;k++){const a=k/n*TAU;bulb(ctx,cx+Math.cos(a)*rr,cy+Math.sin(a)*rr,13,(k+ph)%3!==0,C);}}
function marqueeBox(ctx,st){const C=st.c,M=W/2+30,N=H/2+30;let top=null;
  [C.c1,C.c2,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,3,.12);if(pi<=0)return;let e;if(st.b>0){e=ease.io(po);if(e>=1)return;}else e=1-ease.io(pi);const hw=M*e,hh=N*e;
    ctx.beginPath();ctx.rect(0,0,W,H);if(hw>0)ctx.rect(W/2-hw,H/2-hh,hw*2,hh*2);ctx.fillStyle=col;ctx.fill('evenodd');if(L===2)top=[hw,hh];});
  if(!top)return;if(top[0]<M-60)bulbRect(ctx,44,44,W-88,H-88,72,14,st,C);if(top[0]>40&&top[0]<M-40)bulbRect(ctx,W/2-top[0]-30,H/2-top[1]-30,top[0]*2+60,top[1]*2+60,72,13,st,C);}
function starburst(ctx,st){const C=st.c,n=28,R=1200,rot=st.t*.9;if(st.a<=0)return;let ring;ctx.save();
  if(st.b>0){const rh=ease.io(st.b)*1150;if(rh>=1150){ctx.restore();return;}ctx.beginPath();ctx.rect(0,0,W,H);if(rh>0)circlePath(ctx,W/2,H/2,rh);ctx.clip('evenodd');ring=rh+36;}
  else{const rr=ease.io(st.a)*R;ctx.beginPath();circlePath(ctx,W/2,H/2,rr);ctx.clip();ring=rr-36;}
  rect(ctx,0,0,W,H,C.c1);ctx.fillStyle=C.c2;for(let k=0;k<n;k+=2){const a=rot+k*TAU/n;ctx.beginPath();ctx.moveTo(W/2,H/2);ctx.arc(W/2,H/2,R+400,a,a+TAU/n);ctx.closePath();ctx.fill();}
  const g=ctx.createRadialGradient(W/2,H/2,0,W/2,H/2,700);g.addColorStop(0,'rgba(255,255,255,.18)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.restore();
  if(ring>30&&ring<1060)bulbRing(ctx,W/2,H/2,ring,st,C);}
function signDrop(ctx,st){const C=st.c,n=3,bw=W/n,cols=[C.c1,C.c2,C.c1],rope=mix(C.c3,'#000000',.45);if(st.a<=0)return;
  for(let i=0;i<n;i++){const y=st.b>0?-ease.in(stag(st.b,n-1-i,n,.35))*(H+80):-(1-ease.back(stag(st.a,i,n,.35)))*(H+80);if(y<=-H-80)continue;const x=i*bw;
    rect(ctx,x+bw*.25-3,y-2000,6,2000,rope);rect(ctx,x+bw*.75-3,y-2000,6,2000,rope);rect(ctx,x-1,y,bw+2,H+80,cols[i]);ctx.strokeStyle=C.c3;ctx.lineWidth=10;ctx.strokeRect(x+42,y+42,bw-84,H-84);
    bulbRect(ctx,x+70,y+70,bw-140,H-140,74,12,st,C);}}
function stripeCurtain(ctx,C,x0,x1){ctx.save();ctx.beginPath();ctx.rect(x0,-10,x1-x0,H+20);ctx.clip();rect(ctx,x0,-10,x1-x0,H+20,C.c1);ctx.fillStyle=C.c3;for(let x=x0;x<x1;x+=220)ctx.fillRect(x,-10,110,H+20);
  const g=ctx.createLinearGradient(x0,0,x1,0),n=Math.max(1,Math.round((x1-x0)/110));for(let k=0;k<n;k++){g.addColorStop(k/n,'rgba(0,0,0,.22)');g.addColorStop((k+.5)/n,'rgba(0,0,0,0)');}g.addColorStop(1,'rgba(0,0,0,.22)');ctx.fillStyle=g;ctx.fillRect(x0,-10,x1-x0,H+20);ctx.restore();}
function candyCurtain(ctx,st){const C=st.c,cw=W/2+40;if(st.a<=0)return;const e=st.b>0?1-ease.io(seg(st.b,0,.8)):ease.io(seg(st.a,.1,1));
  if(e>0){const xl=lerp(0,W/2+40,e),xr=lerp(W,W/2-40,e);stripeCurtain(ctx,C,xl-cw,xl);stripeCurtain(ctx,C,xr,xr+cw);}
  const vy=valY(st,130);if(vy>-70){const p=new Path2D();p.rect(-10,-10,W+20,vy+10);for(let x=0;x<=W+100;x+=100){p.moveTo(x+50,vy-1);p.arc(x,vy-1,50,0,Math.PI);}ctx.fillStyle=C.c2;ctx.fill(p);
    for(let x=40;x<W;x+=80)bulb(ctx,x,vy-40,12,(Math.round(x/80)+Math.floor(st.frame/2))%3!==0,C);}}
function footFan(ctx,st){const C=st.c,n=14,R=2300,cx=W/2,cy=H+60;
  [[C.c1,C.c3],[C.bg,C.bg]].forEach((pair,L)=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const paths=new Map();
    for(let i=0;i<n;i++){const d=Math.abs(i-(n-1)/2)/((n-1)/2)*.45,rin=st.b>0?ease.io(seg(po,d,d+.55))*R:0,rout=st.b>0?R:ease.io(seg(pi,d,d+.55))*R;if(rout<=rin)continue;
      const s=Math.PI+i*Math.PI/n,e=s+Math.PI/n+.004,col=pair[i%2],p=paths.get(col)||new Path2D();paths.set(col,p);
      p.moveTo(cx+Math.cos(s)*rin,cy+Math.sin(s)*rin);p.arc(cx,cy,rout,s,e);p.arc(cx,cy,rin,e,s,true);p.closePath();}
    paths.forEach((p,col)=>{ctx.fillStyle=col;ctx.fill(p);});});}
function stageIris(ctx,st){const C=st.c,ctr=[W/2,H/2];const info=iris(ctx,st,[C.c2,C.c1,C.bg],circlePath,ctr,ctr,1130,.13);if(!info)return;
  const rr=info.out?info.r+40:info.r-40;if(rr>30&&rr<1060)bulbRing(ctx,W/2,H/2,rr,st,C);}

/* =========================================================
   TEXT LAYERS for the new looks
   ========================================================= */
function plate(ctx,w,top,bot,col,al,r=24){if(al<=0)return;const ga=ctx.globalAlpha;ctx.globalAlpha=al;ctx.beginPath();rrPath(ctx,W/2-w/2,top,w,bot-top,r);ctx.fillStyle=col;ctx.fill();ctx.globalAlpha=ga;}
function gameText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const px=hH?fit(ctx,T.head,1500,160*T.size,T.wHead,T.fontHead,T.track):0,spx=hS?fit(ctx,T.sub,1400,44*T.subSize,T.wSub,T.fontSub,.12,T.italicSub):0,cy=H/2-(hS?spx*.8:0);
  const sc=lerp(1.7,1,ease.out(st.tIn))*(1+.25*st.tOut);ctx.globalAlpha=clamp(st.tIn*1.5)*(1-st.tOut);
  if(hH){ctx.save();ctx.translate(W/2,cy);ctx.scale(sc,sc);ctx.transform(1,0,-.18,1,0,0);font(ctx,T.wHead,px,T.fontHead);track(ctx,T.track,px);ctx.textAlign='center';const adj=hasLS?T.track*px/2:0,by=px*.36;
    ctx.lineJoin='round';ctx.lineWidth=px*.16;ctx.strokeStyle=mix(C.c1,'#000000',.5);ctx.strokeText(T.head,adj+px*.05,by+px*.07);ctx.lineWidth=px*.09;ctx.strokeStyle=C.c1;ctx.strokeText(T.head,adj,by);
    const g=ctx.createLinearGradient(0,-px*.4,0,px*.4);g.addColorStop(0,C.text);g.addColorStop(.52,C.text);g.addColorStop(.53,C.c3);g.addColorStop(1,mix(C.c3,'#000000',.25));ctx.fillStyle=g;ctx.fillText(T.head,adj,by);untrack(ctx);ctx.restore();}
  if(hS)txt(ctx,T.sub,W/2,cy+(hH?px*.62:0)+spx*1.2,{px:spx,w:T.wSub,fam:T.fontSub,em:.12,it:T.italicSub,color:C.c2});
  if(hT){const tpx=34,tw=measure(ctx,T.tag,tpx,T.wSub,T.fontSub,.1)+60,ty=cy-(hH?px*.62:0)-70;ctx.save();ctx.translate(W/2,ty);ctx.transform(1,0,-.25,1,0,0);rect(ctx,-tw/2,-27,tw,54,C.c1);ctx.restore();
    txt(ctx,T.tag,W/2,ty+tpx*.36,{px:tpx,w:T.wSub,fam:T.fontSub,em:.1,color:C.text});}
  ctx.globalAlpha=1;}
function codeText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const full='< '+(T.head||'')+' />',o={w:T.wHead,fam:T.fontHead,em:T.track,align:'left'};const px=hH?fit(ctx,full,1700,120*T.size,T.wHead,T.fontHead,T.track):0;
  const spx=hS?fit(ctx,'// '+T.sub,1700,42*T.subSize,T.wSub,T.fontSub,0,T.italicSub):0,cy=H/2-(hS?spx*.7:0),y=cy+px*.36,dim=mix(C.bg,C.text,.55);
  {const bw=Math.min(1840,Math.max(hH?measure(ctx,full,px,T.wHead,T.fontHead,T.track):0,hS?measure(ctx,'// '+T.sub,spx,T.wSub,T.fontSub):0)+160);plate(ctx,bw,cy-(hH?px*.78:0)-(hT?80:40),cy+(hH?px*.55:0)+(hS?spx*2.1:0)+30,C.bg,st.tv*.9);}
  ctx.globalAlpha=st.tv;
  if(hH){o.px=px;const m=s=>measure(ctx,s,px,T.wHead,T.fontHead,T.track)+T.track*px,x0=W/2-(m(full)-T.track*px)/2,sl=(1-st.tIn+st.tOut)*240;
    txt(ctx,'<',x0-sl,y,Object.assign({},o,{color:C.c1}));txt(ctx,T.head,x0+m('< '),y,Object.assign({},o,{color:C.text}));txt(ctx,'/>',x0+m('< '+T.head+' ')+sl,y,Object.assign({},o,{color:C.c1}));}
  if(hS)txt(ctx,'// '+T.sub,W/2,cy+(hH?px*.55:0)+spx*1.4,{px:spx,w:T.wSub,fam:T.fontSub,it:T.italicSub,color:dim});
  if(hT)txt(ctx,'@'+T.tag,W/2,cy-(hH?px*.78:0)-24,{px:34,w:T.wSub,fam:T.fontSub,color:C.c2});ctx.globalAlpha=1;}
function prodText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag,em=T.track+.35*(1-st.tIn)+.2*st.tOut;
  const px=hH?fit(ctx,T.head,1600,170*T.size,T.wHead,T.fontHead,em):0,spx=hS?fit(ctx,T.sub,1500,40*T.subSize,T.wSub,T.fontSub,.04,T.italicSub):0,cy=H/2-(hS?spx*.8:0);
  {const bw=Math.min(1840,Math.max(hH?measure(ctx,T.head,px,T.wHead,T.fontHead,T.track):0,hS?measure(ctx,T.sub,spx,T.wSub,T.fontSub,.04,T.italicSub):0)+260);plate(ctx,bw,cy-(hH?px*.5+18:0)-(hT?100:40),cy+(hH?px*.48+18:0)+(hS?spx*2.2:0)+24,C.bg,st.tv*.92,6);}
  ctx.globalAlpha=st.tv;
  if(hH){txt(ctx,T.head,W/2,cy+px*.36,{px,w:T.wHead,fam:T.fontHead,em,color:C.text});const hw=(Math.min(1640,measure(ctx,T.head,px,T.wHead,T.fontHead,em))+120)*ease.out(seg(st.tIn,.2,1));
    rect(ctx,W/2-hw/2,cy-px*.5-18,hw,4,C.c1);rect(ctx,W/2-hw/2,cy+px*.48+14,hw,4,C.c1);}
  if(hT){const tw=measure(ctx,T.tag,30,T.wSub,T.fontSub,.2)+44,ty=cy-(hH?px*.5+18:0)-34;ctx.strokeStyle=C.text;ctx.lineWidth=3;ctx.strokeRect(W/2-tw/2,ty-36,tw,50);txt(ctx,T.tag,W/2,ty,{px:30,w:T.wSub,fam:T.fontSub,em:.2,color:C.text});}
  if(hS){const ch=[...T.sub],n=Math.floor(ch.length*clamp((st.tIn-.3)/.6));txt(ctx,ch.slice(0,n).join(''),W/2,cy+(hH?px*.48+18:0)+spx*1.5,{px:spx,w:T.wSub,fam:T.fontSub,em:.04,it:T.italicSub,color:C.c3});}
  ctx.globalAlpha=1;}
function theatreText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const px=hH?fit(ctx,T.head,1440,150*T.size,T.wHead,T.fontHead,T.track):0,spx=hS?fit(ctx,T.sub,1300,46*T.subSize,T.wSub,T.fontSub,.02,T.italicSub):0,cy=H/2-(hS?spx*.8:0)+20;
  ctx.globalAlpha=st.tv;const sc=lerp(.94,1,ease.out(st.tIn));
  if(hH){ctx.save();ctx.translate(W/2,cy);ctx.scale(sc,sc);txt(ctx,T.head,5,px*.36+7,{px,w:T.wHead,fam:T.fontHead,em:T.track,color:'rgba(0,0,0,.5)'});
    font(ctx,T.wHead,px,T.fontHead);track(ctx,T.track,px);ctx.textAlign='center';const g=ctx.createLinearGradient(0,-px*.4,0,px*.4);g.addColorStop(0,mix(C.c3,'#ffffff',.45));g.addColorStop(.5,C.c3);g.addColorStop(1,mix(C.c3,'#000000',.35));
    ctx.fillStyle=g;ctx.fillText(T.head,hasLS?T.track*px/2:0,px*.36);untrack(ctx);ctx.restore();
    const hw=Math.min(1400,measure(ctx,T.head,px,T.wHead,T.fontHead,T.track))*ease.out(seg(st.tIn,.2,1)),fy=cy+px*.5+18;if(hw>40){rect(ctx,W/2-hw/2,fy-1.5,hw/2-26,3,C.c3);rect(ctx,W/2+26,fy-1.5,hw/2-26,3,C.c3);
      ctx.fillStyle=C.c3;ctx.beginPath();ctx.moveTo(W/2,fy-12);ctx.lineTo(W/2+14,fy);ctx.lineTo(W/2,fy+12);ctx.lineTo(W/2-14,fy);ctx.closePath();ctx.fill();}}
  if(hT){const ty=cy-(hH?px*.62:0)-28,tw=measure(ctx,T.tag,30,700,T.fontHead,.3);txt(ctx,T.tag.toUpperCase(),W/2,ty,{px:30,w:700,fam:T.fontHead,em:.3,color:C.c3});
    [-1,1].forEach(s=>{const x=W/2+s*(tw/2+34);ctx.fillStyle=C.c3;ctx.beginPath();ctx.moveTo(x,ty-20);ctx.lineTo(x+8,ty-11);ctx.lineTo(x,ty-2);ctx.lineTo(x-8,ty-11);ctx.closePath();ctx.fill();});}
  if(hS)txt(ctx,T.sub,W/2,cy+(hH?px*.5+30:0)+spx*1.3,{px:spx,w:T.wSub,fam:T.fontSub,em:.02,it:T.italicSub,color:C.text});ctx.globalAlpha=1;}
function varietyText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const px=hH?fit(ctx,T.head,1360,150*T.size,T.wHead,T.fontHead,T.track):0,spx=hS?fit(ctx,T.sub,1200,40*T.subSize,T.wSub,T.fontSub,.12,T.italicSub):0;
  const hw=hH?measure(ctx,T.head,px,T.wHead,T.fontHead,T.track):(hS?measure(ctx,T.sub,spx,T.wSub,T.fontSub,.12):300),pw=Math.min(1760,Math.max(hw,hS?measure(ctx,T.sub,spx,T.wSub,T.fontSub,.12):0)+200);
  const ph=(hH?px*1.2:0)+(hS?spx*2:0)+80,s=ease.back(st.tIn)*(1-ease.in(st.tOut));if(s<=0)return;
  ctx.save();ctx.translate(W/2,H/2);ctx.scale(s,s);ctx.beginPath();rrPath(ctx,-pw/2,-ph/2,pw,ph,36);ctx.fillStyle=C.bg;ctx.fill();ctx.strokeStyle=C.c3;ctx.lineWidth=10;ctx.stroke();
  bulbRect(ctx,-pw/2+26,-ph/2+26,pw-52,ph-52,64,10,st,C);const top=-ph/2+40;
  if(hH){txt(ctx,T.head,8,top+px*.92+8,{px,w:T.wHead,fam:T.fontHead,em:T.track,color:C.c2});txt(ctx,T.head,0,top+px*.92,{px,w:T.wHead,fam:T.fontHead,em:T.track,color:C.text});}
  if(hS)txt(ctx,T.sub,0,top+(hH?px*1.2:0)+spx*1.3,{px:spx,w:T.wSub,fam:T.fontSub,em:.12,it:T.italicSub,color:C.c3});
  if(hT){const tpx=32,tw=measure(ctx,T.tag,tpx,T.wSub,T.fontSub,.1)+70,ty=-ph/2-10;fillPoly(ctx,[[-tw/2-24,ty-30],[tw/2+24,ty-30],[tw/2,ty+2],[tw/2+24,ty+34],[-tw/2-24,ty+34],[-tw/2,ty+2]],C.c1);
    txt(ctx,T.tag,0,ty+2+tpx*.36,{px:tpx,w:T.wSub,fam:T.fontSub,em:.1,color:C.text});}
  ctx.restore();}

/* =========================================================
   TEXT LAYERS — one per look, never mirrored
   ========================================================= */
function newsText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const exit=st.tOut,enter=1-st.tIn;
  const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const px=hH?fit(ctx,T.head,1680,150*T.size,T.wHead,T.fontHead,T.track):0;
  const spx=hS?fit(ctx,T.sub,1560,50*T.subSize,T.wSub,T.fontSub,.06,T.italicSub):0;
  const cy=H/2-(hS?spx*.9:0);ctx.globalAlpha=1-exit;
  if(hH){ctx.save();ctx.beginPath();ctx.rect(0,cy-px*.62,W,px*1.14);ctx.clip();
    txt(ctx,T.head,W/2,cy+px*.36+(enter-exit)*px*1.15,{px,w:T.wHead,fam:T.fontHead,em:T.track,color:C.text});ctx.restore();
    const hw=Math.min(1700,measure(ctx,T.head,px,T.wHead,T.fontHead,T.track)),rw=hw*ease.out(seg(st.tIn,.25,1));rect(ctx,W/2-rw/2,cy+px*.52+14,rw,8,C.c1);}
  if(hT){const tpx=38,tw=measure(ctx,T.tag,tpx,700,T.fontSub,.14)+48,th=60,ty=cy-(hH?px*.62:0)-th-26,g=ease.out(seg(st.tIn,0,.55));
    rect(ctx,W/2-tw/2,ty,tw*g,th,C.c1);ctx.save();ctx.beginPath();ctx.rect(W/2-tw/2,ty,tw*g,th);ctx.clip();
    txt(ctx,T.tag,W/2,ty+th/2+tpx*.36,{px:tpx,w:700,fam:T.fontSub,em:.14,color:C.text});ctx.restore();}
  if(hS){const y=cy+(hH?px*.52+14+8+30:0)+spx*.8;ctx.globalAlpha=(1-exit)*ease.out(seg(st.tIn,.35,1));
    txt(ctx,T.sub,W/2,y,{px:spx,w:T.wSub,fam:T.fontSub,em:.06,it:T.italicSub,color:C.text});}
  ctx.globalAlpha=1;}
function absText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const em=T.track+.5*(1-st.tIn)+.2*st.tOut;const px=hH?fit(ctx,T.head,1700,170*T.size,T.wHead,T.fontHead,em):0;
  const spx=hS?fit(ctx,T.sub,1500,40*T.subSize,T.wSub,T.fontSub,.32,T.italicSub):0;const cy=H/2-(hS?spx*.9:0);
  ctx.globalAlpha=st.tv;
  if(hH)txt(ctx,T.head,W/2,cy+px*.36,{px,w:T.wHead,fam:T.fontHead,em,color:C.text});
  if(hS)txt(ctx,T.sub,W/2,cy+(hH?px*.55:0)+spx*1.6,{px:spx,w:T.wSub,fam:T.fontSub,em:.32,it:T.italicSub,color:C.text});
  if(hT){const lw=70*ease.out(st.tIn);rect(ctx,120,140,lw,4,C.c1);txt(ctx,T.tag,210,154,{px:32,w:T.wSub,fam:T.fontSub,em:.2,align:'left',color:C.text});}
  ctx.globalAlpha=1;}
function playText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const px=hH?fit(ctx,T.head,1600,170*T.size,T.wHead,T.fontHead,T.track):0;const spx=hS?fit(ctx,T.sub,1400,56*T.subSize,T.wSub,T.fontSub,.02,T.italicSub):0;
  const cy=H/2-(hS?spx*.7:0);
  if(hH){const chars=[...T.head],n=chars.length;font(ctx,T.wHead,px,T.fontHead);const ws=chars.map(c=>ctx.measureText(c).width+T.track*px);
    const tot=ws.reduce((a,b)=>a+b,0)-T.track*px;let x=W/2-tot/2;ctx.lineJoin='round';ctx.textAlign='center';
    chars.forEach((ch,i)=>{const s=ease.back(stag(st.tIn,i,n,.5))*(1-ease.in(stag(st.tOut,i,n,.5)));const cx=x+ws[i]/2-T.track*px/2;x+=ws[i];if(s<=0||ch===' ')return;
      ctx.save();ctx.translate(cx,cy);ctx.rotate(Math.sin(i*1.9+st.t*10)*.07);ctx.scale(s,s);font(ctx,T.wHead,px,T.fontHead);
      ctx.lineWidth=px*.15;ctx.strokeStyle=C.c3;ctx.strokeText(ch,0,px*.36);ctx.fillStyle=C.text;ctx.fillText(ch,0,px*.36);ctx.restore();});}
  if(hS){const s=ease.back(seg(st.tIn,.3,1))*(1-ease.in(st.tOut));if(s>0){ctx.save();ctx.translate(W/2,cy+(hH?px*.6:0)+spx*1.1);ctx.scale(s,s);
    txt(ctx,T.sub,0,0,{px:spx,w:T.wSub,fam:T.fontSub,em:.02,it:T.italicSub,color:C.text});ctx.restore();}}
  if(hT){const s=ease.back(seg(st.tIn,.1,.8))*(1-ease.in(st.tOut));if(s>0){const tpx=40,tw=measure(ctx,T.tag,tpx,T.wSub,T.fontSub,.04)+56;
    ctx.save();ctx.translate(W/2-Math.min(700,(px?measure(ctx,T.head,px,T.wHead,T.fontHead,T.track):600)/2)+tw*.3,cy-(hH?px*.7:0)-50);ctx.rotate(-.1);ctx.scale(s,s);
    ctx.beginPath();rrPath(ctx,-tw/2,-36,tw,72,36);ctx.fillStyle=C.c1;ctx.fill();txt(ctx,T.tag,0,tpx*.36,{px:tpx,w:T.wSub,fam:T.fontSub,em:.04,color:C.text});ctx.restore();}}}
function bitText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const px=hH?fit(ctx,T.head,1600,110*T.size,T.wHead,T.fontHead,T.track):0;const spx=hS?fit(ctx,T.sub,1500,48*T.subSize,T.wSub,T.fontSub,.06,T.italicSub):0;
  const cy=H/2-(hS?spx*.6:0);
  if(hH||hS){const bw=Math.max(hH?measure(ctx,T.head,px,T.wHead,T.fontHead,T.track):0,hS?measure(ctx,T.sub,spx,T.wSub,T.fontSub,.06,T.italicSub):0)+140;
    const top=cy-(hH?px*.6:0)-(hT?90:40),bot=cy+(hH?px*.4+30:0)+(hS?spx*1.6:0)+40,g=Math.ceil(clamp(st.tIn*1.6)*4)/4*(st.tOut>.75?0:1);
    if(g>0){const bh=(bot-top)*g,by=(top+bot)/2-bh/2,bx=W/2-bw/2;rect(ctx,bx-12,by-12,bw+24,bh+24,C.c3);rect(ctx,bx-6,by-6,bw+12,bh+12,C.bg);rect(ctx,bx,by,bw,bh,C.bg);
      ctx.strokeStyle=C.c1;ctx.lineWidth=4;ctx.strokeRect(bx,by,bw,bh);}}
  if(hH){const chars=[...T.head],n=chars.length;const show=Math.min(Math.ceil(n*clamp(st.tIn*1.15)),Math.ceil(n*(1-st.tOut)));
    const full=measure(ctx,T.head,px,T.wHead,T.fontHead,T.track),x0=W/2-full/2,s=chars.slice(0,show).join(''),sh=Math.max(6,px*.09),y=cy+px*.4;
    txt(ctx,s,x0+sh,y+sh,{px,w:T.wHead,fam:T.fontHead,em:T.track,align:'left',color:C.c1});txt(ctx,s,x0,y,{px,w:T.wHead,fam:T.fontHead,em:T.track,align:'left',color:C.text});}
  if(hS&&st.tIn>.6&&st.tOut<.6)txt(ctx,T.sub,W/2,cy+(hH?px*.4+30:0)+spx*1.2,{px:spx,w:T.wSub,fam:T.fontSub,em:.06,it:T.italicSub,color:C.c2});
  if(hT&&st.tIn>.3&&st.tOut<.5&&Math.floor(st.frame/8)%2===0)txt(ctx,T.tag,W/2,cy-(hH?px*.6:0)-40,{px:30,w:T.wSub,fam:T.fontSub,em:.1,color:C.c3});}
function csText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const line='$ '+(T.head||'')+'_';const px=hH?fit(ctx,line,1700,110*T.size,T.wHead,T.fontHead,T.track):60;
  const spx=hS?fit(ctx,'// '+T.sub,1700,42*T.subSize,T.wSub,T.fontSub,0,T.italicSub):0;
  const cy=H/2-(hS?spx*.6:0),y=cy+px*.36;ctx.globalAlpha=1-st.tOut;
  const full=hH?measure(ctx,'$ '+T.head,px,T.wHead,T.fontHead,T.track):measure(ctx,'// '+(T.sub||''),spx||40,T.wSub,T.fontSub);
  const x0=W/2-Math.min(full,1700)/2;
  if(hH){const n=[...T.head].length,typed=Math.floor(n*clamp(st.tIn*1.25)),s=[...T.head].slice(0,typed).join('');
    txt(ctx,'$ ',x0,y,{px,w:T.wHead,fam:T.fontHead,em:T.track,align:'left',color:C.c1});const pw=measure(ctx,'$ ',px,T.wHead,T.fontHead,T.track)+(T.track*px);
    txt(ctx,s,x0+pw,y,{px,w:T.wHead,fam:T.fontHead,em:T.track,align:'left',color:C.text});
    const cw=measure(ctx,s,px,T.wHead,T.fontHead,T.track)+(s?T.track*px:0);const per=Math.max(2,Math.round(st.fps/4));
    if(Math.floor(st.frame/per)%2===0)rect(ctx,x0+pw+cw+4,y-px*.78,px*.55,px*.92,C.c1);}
  if(hS){const n=[...T.sub].length,typed=Math.floor(n*clamp((st.tIn-.55)/.45));txt(ctx,'// '+[...T.sub].slice(0,typed).join(''),x0,cy+(hH?px*.5:0)+spx*1.5,{px:spx,w:T.wSub,fam:T.fontSub,it:T.italicSub,align:'left',color:C.c2});}
  if(hT&&st.tIn>.2)txt(ctx,'[ '+T.tag+' ]',x0,cy-(hH?px*.75:0)-28,{px:32,w:T.wSub,fam:T.fontSub,em:.04,align:'left',color:C.c3});
  ctx.globalAlpha=1;}
const EQ=['φ = 1.6180339…','y = A sin(ωx + φ)','∀x ∈ ℝ, x² ≥ 0','r = cos(kθ)','A ∩ B ∩ C','{6, 3}'];
function mathText(ctx,st){const T=st.T,C=st.c;if(st.tv<=0)return;const hH=T.showHead&&T.head,hS=T.showSub&&T.sub,hT=T.showTag&&T.tag;
  const px=hH?fit(ctx,T.head,1640,140*T.size,T.wHead,T.fontHead,T.track):0;const spx=hS?fit(ctx,T.sub,1500,46*T.subSize,T.wSub,T.fontSub,.01,T.italicSub):0;
  const cy=H/2-(hS?spx*.8:0)+(1-st.tIn)*30;ctx.globalAlpha=st.tv;
  if(hH){txt(ctx,T.head,W/2,cy+px*.34,{px,w:T.wHead,fam:T.fontHead,em:T.track,color:C.text});
    const hw=Math.min(1640,measure(ctx,T.head,px,T.wHead,T.fontHead,T.track))*ease.out(seg(st.tIn,.2,1));rect(ctx,W/2-hw/2,cy+px*.5+10,hw,3,C.c2);rect(ctx,W/2-hw/2,cy+px*.5+20,hw,3,C.c2);}
  if(hT){const tw=measure(ctx,T.tag,30,T.wSub,T.fontSub,.28),ty=cy-(hH?px*.66:0)-30;txt(ctx,T.tag,W/2,ty,{px:30,w:T.wSub,fam:T.fontSub,em:.28,color:C.c2});
    rect(ctx,W/2-tw/2-110,ty-11,80,2,C.c2);rect(ctx,W/2+tw/2+30,ty-11,80,2,C.c2);}
  if(hS)txt(ctx,T.sub,W/2,cy+(hH?px*.5+24:0)+spx*1.3,{px:spx,w:T.wSub,fam:T.fontSub,em:.01,it:T.italicSub,color:C.text});
  ctx.globalAlpha=st.tv*.75;txt(ctx,EQ[st.variant]||'',W-120,H-100,{px:40,w:400,fam:'STIX Two Text',it:true,align:'right',color:C.c2});ctx.globalAlpha=1;}

/* =========================================================
   LOOKS
   ========================================================= */
const THEMES=[
 {id:'news',name:'Broadcast Newsroom',blurb:'Network news and sports opens',text:newsText,
  fonts:{fontHead:'Oswald',wHead:700,fontSub:'Barlow Condensed',wSub:600,upper:true,italicSub:false,track:.02},
  sample:{head:'Breaking News',sub:'LIVE COVERAGE FROM THE NEWSROOM',tag:'LIVE'},
  presets:[{name:'Network Red',bg:'#0b1f3a',c1:'#d7191f',c2:'#2f6fd6',c3:'#f2f4f7',text:'#ffffff'},
           {name:'Election Night',bg:'#10235e',c1:'#e8b62c',c2:'#3b8cff',c3:'#c8102e',text:'#ffffff'},
           {name:'Morning Desk',bg:'#20242b',c1:'#f28c28',c2:'#4ec1e0',c3:'#ffd166',text:'#ffffff'}],
  variants:[{name:'Bar Sweep',draw:barSweep},{name:'Globe Iris',draw:globe},{name:'Breaking Slash',draw:slash},{name:'Shutter Slats',draw:slats}]},
 {id:'abstract',name:'Abstract',blurb:'Shape-driven motion graphics',text:absText,
  fonts:{fontHead:'Montserrat',wHead:900,fontSub:'Montserrat',wSub:400,upper:true,italicSub:false,track:.04},
  sample:{head:'In Motion',sub:'SEGMENT TWO',tag:'02'},
  presets:[{name:'Neon Dusk',bg:'#160b2e',c1:'#ff2e88',c2:'#18d1e6',c3:'#8a5cff',text:'#ffffff'},
           {name:'Monochrome',bg:'#0d0d0d',c1:'#ffffff',c2:'#8c8c8c',c3:'#3a3a3a',text:'#ffffff'},
           {name:'Citrus',bg:'#0f3d3e',c1:'#ff8a1f',c2:'#c6f432',c3:'#2ec4b6',text:'#fffbea'}],
  variants:[{name:'Liquid Blob',draw:blob},{name:'Clock Shards',draw:shards},{name:'Ribbon Flow',draw:ribbons},{name:'Dot Field',draw:dotField}]},
 {id:'playful',name:'Playful',blurb:'Kids, game show and variety',text:playText,
  fonts:{fontHead:'Lilita One',wHead:400,fontSub:'Fredoka',wSub:600,upper:false,italicSub:false,track:.02},
  sample:{head:'Coming Up!',sub:'right after the break',tag:'Yay!'},
  presets:[{name:'Bubblegum',bg:'#ff5fa2',c1:'#ffd23f',c2:'#3bceac',c3:'#540d6e',text:'#ffffff'},
           {name:'Candy Shop',bg:'#fff1d6',c1:'#ef476f',c2:'#06d6a0',c3:'#118ab2',text:'#2b2d42'},
           {name:'Sunshine',bg:'#ffbe0b',c1:'#fb5607',c2:'#8338ec',c3:'#3a86ff',text:'#ffffff'}],
  variants:[{name:'Bubble Drop',draw:bubbles},{name:'Confetti Splat',draw:splat},{name:'Zigzag Curtain',draw:zigzag},{name:'Star Spin',draw:starSpin}]},
 {id:'bit',name:'8-Bit Nostalgia',blurb:'Stepped at 2-frame intervals with scanlines',text:bitText,post:scanlines,quant:true,
  fonts:{fontHead:'Press Start 2P',wHead:400,fontSub:'Silkscreen',wSub:400,upper:true,italicSub:false,track:.02},
  sample:{head:'Level 2',sub:'GET READY',tag:'PRESS START'},
  presets:[{name:'Arcade',bg:'#0b0b1a',c1:'#ff2fd0',c2:'#29e2ff',c3:'#ffe600',text:'#ffffff'},
           {name:'Handheld',bg:'#0f380f',c1:'#306230',c2:'#8bac0f',c3:'#9bbc0f',text:'#e0f8d0'},
           {name:'Console',bg:'#1d1d6b',c1:'#e40058',c2:'#3cbcfc',c3:'#fca044',text:'#ffffff'}],
  variants:[{name:'Pixel Dissolve',draw:dissolve},{name:'Block Stack',draw:blockStack},{name:'Stair Step',draw:stairs},{name:'Pixel Iris',draw:pixelIris}]},
 {id:'cs',name:'Computer Science',blurb:'Terminals, trees and sorting',text:csText,
  fonts:{fontHead:'JetBrains Mono',wHead:700,fontSub:'JetBrains Mono',wSub:400,upper:false,italicSub:false,track:0},
  sample:{head:'deploy --live',sub:'segment loaded in 0.016 s',tag:'OK'},
  presets:[{name:'Terminal',bg:'#050a06',c1:'#33ff66',c2:'#1f8a3c',c3:'#b6ffcf',text:'#e8ffe8'},
           {name:'Cyberdeck',bg:'#0a0f24',c1:'#00e5ff',c2:'#ff3ea5',c3:'#7cff4f',text:'#eaf6ff'},
           {name:'Blueprint',bg:'#0f3b82',c1:'#9cc7ff',c2:'#ffffff',c3:'#ffd24a',text:'#ffffff'}],
  variants:[{name:'Code Rain',draw:codeRain},{name:'Tree Search',draw:treeSearch},{name:'Terminal Boot',draw:terminalBoot},{name:'Sort Columns',draw:sortColumns}]},
 {id:'math',name:'Math',blurb:'Spirals, plots and proofs',text:mathText,
  fonts:{fontHead:'STIX Two Text',wHead:700,fontSub:'STIX Two Text',wSub:400,upper:false,italicSub:true,track:.01},
  sample:{head:'Part Two',sub:'in which the limit approaches the good part',tag:'LEMMA 2.1'},
  presets:[{name:'Chalkboard',bg:'#1f3a2e',c1:'#f4f1de',c2:'#f2cc59',c3:'#7fc8f8',text:'#f7f5ea'},
           {name:'Graph Paper',bg:'#f7f3e8',c1:'#1f5fbf',c2:'#d6453d',c3:'#2a2a2a',text:'#1b1b1b'},
           {name:'Golden Ratio',bg:'#1b1440',c1:'#d4a73a',c2:'#8f6bd8',c3:'#f0e2b6',text:'#fbf4dd'}],
  variants:[{name:'Golden Spiral',draw:goldenSpiral},{name:'Sine Fill',draw:sineFill},{name:'Symbol Tiles',draw:symbolTiles},{name:'Polar Rose',draw:polarRose}]}
];


[[0,[['Split Doors',splitDoors],['Chevron Push',chevronPush]]],[1,[['Triangle Mosaic',triMosaic],['Ring Ripple',ringRipple]]],[2,[['Candy Stripes',candyStripes],['Paint Drip',paintDrip]]],
 [3,[['Snake Fill',snakeFill],['Checker Flip',checkerFlip]]],[4,[['Hex Dump',hexDump],['Circuit Board',circuit]]],[5,[['Venn Expand',venn],['Hex Tiling',hexTiling]]]]
 .forEach(([k,list])=>list.forEach(([name,draw])=>THEMES[k].variants.push({name,draw})));
const V=(name,draw)=>({name,draw,hud:draw.hud});
THEMES.push(
 {id:'game',name:'Video Game',blurb:'Game HUDs, versus screens and level loads',text:gameText,
  fonts:{fontHead:'Russo One',wHead:400,fontSub:'Exo 2',wSub:700,upper:true,italicSub:true,track:.04},
  sample:{head:'Round 2',sub:'GET READY TO PLAY',tag:'1P'},
  presets:[{name:'Neon Arena',bg:'#0a0a1f',c1:'#ff3864',c2:'#2de2e6',c3:'#f6c90e',text:'#ffffff'},
           {name:'Forest Quest',bg:'#13241a',c1:'#6ab04c',c2:'#f0932b',c3:'#f9ca24',text:'#ffffff'},
           {name:'Frostbite',bg:'#0d1b2a',c1:'#4cc9f0',c2:'#b388ff',c3:'#f72585',text:'#ffffff'}],
  variants:[V('Loading Bar',loadingBar),V('Versus Split',versus),V('Hex Shield',hexShield),V('Speed Lines',speedLines),V('Power Burst',powerBurst),V('Diamond Wipe',diamondWipe)]},
 {id:'code',name:'Code',blurb:'Editors, syntax highlighting and diffs',text:codeText,
  fonts:{fontHead:'Fira Code',wHead:700,fontSub:'Fira Code',wSub:400,upper:false,italicSub:false,track:0},
  sample:{head:'Showtime',sub:'next segment loads in 3… 2… 1…',tag:'live'},
  presets:[{name:'Midnight',bg:'#1e1f29',c1:'#ff79c6',c2:'#f1fa8c',c3:'#8be9fd',text:'#f8f8f2'},
           {name:'Paper Light',bg:'#fdf6e3',c1:'#d33682',c2:'#2aa198',c3:'#268bd2',text:'#073642'},
           {name:'Ember',bg:'#272822',c1:'#f92672',c2:'#e6db74',c3:'#a6e22e',text:'#f8f8f2'}],
  variants:[V('Angle Brackets',angleBrackets),V('Syntax Lines',syntaxLines),V('Diff Wipe',diffWipe),V('Select All',selectAll),V('Scroll Through',scrollDoc),V('Editor Tabs',editorTabs)]},
 {id:'prod',name:'Production',blurb:'Film sets and live control rooms',text:prodText,
  fonts:{fontHead:'Bebas Neue',wHead:400,fontSub:'Courier Prime',wSub:700,upper:true,italicSub:false,track:.06},
  sample:{head:'Scene Two',sub:'Roll camera. Speed. Action.',tag:'TAKE 1'},
  presets:[{name:'Studio Black',bg:'#121212',c1:'#e5352c',c2:'#3a3a3a',c3:'#f1c40f',text:'#ffffff'},
           {name:'Slate Gray',bg:'#2b2f33',c1:'#ffffff',c2:'#5b6670',c3:'#f4a261',text:'#ffffff'},
           {name:'Golden Hour',bg:'#2a1a10',c1:'#f4a259',c2:'#6b3a22',c3:'#f4e285',text:'#fff6e8'}],
  variants:[V('Clapper Slate',clapper),V('Leader Sweep',leaderSweep),V('Film Strip',filmStrip),V('Viewfinder',viewfinder),V('Aperture',aperture),V('Color Bars',colorBars)]},
 {id:'theatre',name:'Theatre',blurb:'Velvet curtains, valances and footlights',text:theatreText,
  fonts:{fontHead:'Cinzel',wHead:700,fontSub:'Playfair Display',wSub:400,upper:true,italicSub:true,track:.06},
  sample:{head:'Act Two',sub:'the curtain rises after a brief intermission',tag:'Tonight'},
  presets:[{name:'Opera Red',bg:'#3a0910',c1:'#b3121f',c2:'#5e0c16',c3:'#d4a640',text:'#f6e7c1'},
           {name:'Royal Blue',bg:'#0a1633',c1:'#23439a',c2:'#0f2257',c3:'#d9b45a',text:'#f3ead2'},
           {name:'Emerald Hall',bg:'#05241a',c1:'#0f6b4a',c2:'#073a28',c3:'#d8b45c',text:'#f2ead0'}],
  variants:[V('Center Close',centerClose),V('Fly Drop',flyDrop),V('Austrian Raise',austrian),V('Spotlight',spotlight),V('Traveler Tabs',travelerTabs),V('Proscenium',proscenium)]},
 {id:'variety',name:'Variety Show',blurb:'Vintage marquee bulbs and showbiz backdrops',text:varietyText,
  fonts:{fontHead:'Shrikhand',wHead:400,fontSub:'Limelight',wSub:400,upper:false,italicSub:false,track:.01},
  sample:{head:"It's Showtime!",sub:'LIVE ON STAGE TONIGHT',tag:'Starring'},
  presets:[{name:'Showtime',bg:'#2a0f3a',c1:'#e2443b',c2:'#1fa38a',c3:'#ffd447',text:'#ffffff'},
           {name:'Sunday Matinee',bg:'#0e3b43',c1:'#f2a541',c2:'#c0392b',c3:'#fff2c4',text:'#ffffff'},
           {name:'Carnival',bg:'#4a0d1a',c1:'#f1c40f',c2:'#2980b9',c3:'#fff3d6',text:'#ffffff'}],
  variants:[V('Marquee Box',marqueeBox),V('Starburst',starburst),V('Sign Drop',signDrop),V('Candy Curtain',candyCurtain),V('Footlight Fan',footFan),V('Stage Iris',stageIris)]}
);

/* =========================================================
   12 · CUSTOM BUILDER — procedural engine
   ========================================================= */
const CDEF={mode:'stripes',shape:'rect',motion:'wipe',dir:'left',order:'lr',exit:'continue',exitOrder:'same',density:.35,tilt:0,stagger:.5,jitter:0,spin:0,layers:2,lag:.12,
  ease:'smooth',edge:'straight',alt:false,coloring:'solid',baseFill:'solid',outline:'none',outlineW:6,shadow:0,gap:0,round:0,bend:0,uneven:0,zoom:0,copies:1,brick:false,
  texture:'none',ox:.5,oy:.5,textStyle:1};
const CUSTOM_PRESETS=[
  {name:'Stripe Wipe',p:{mode:'stripes',motion:'wipe',dir:'left',order:'tb',tilt:20,density:.3,stagger:.5,layers:2,edge:'point',bend:.35,shadow:.5,textStyle:0}},
  {name:'Tile Grow',p:{mode:'grid',shape:'rect',motion:'grow',order:'center',density:.45,spin:90,layers:1,stagger:.6,round:.8,gap:.3,shadow:.4,textStyle:1}},
  {name:'Star Iris',p:{mode:'single',shape:'star',motion:'grow',spin:120,layers:2,lag:.14,outline:'all',outlineW:10,baseFill:'radial',textStyle:2}},
  {name:'Split Doors',p:{mode:'stripes',motion:'wipe',dir:'top',alt:true,density:0,stagger:0,layers:1,lag:.15,shadow:.7,baseFill:'vertical',textStyle:0}},
  {name:'Hex Burst',p:{mode:'grid',shape:'hex',motion:'grow',order:'center',density:.55,ease:'bouncy',layers:2,stagger:.6,coloring:'gradient',outline:'base',outlineW:4,textStyle:6}},
  {name:'Diagonal Blinds',p:{mode:'stripes',motion:'expand',dir:'left',tilt:45,density:.55,order:'diag',stagger:.6,layers:1,uneven:.6,texture:'scan',textStyle:7}}
].map(o=>({name:o.name,p:Object.assign({},CDEF,o.p)}));
const C_OPTS={
  shape:{grid:[['rect','Square'],['circle','Circle'],['diamond','Diamond'],['hex','Hexagon'],['tri','Triangle']],
         single:[['circle','Circle'],['rect','Box'],['diamond','Diamond'],['hex','Hexagon'],['oct','Octagon'],['tri','Triangle'],['star','Star'],['blob','Blob']]},
  motion:{stripes:[['wipe','Wipe'],['expand','Blinds'],['center','From middle']],grid:[['grow','Grow'],['slide','Slide in'],['flip','Flip'],['fade','Fade'],['swirl','Swirl'],['scatter','Scatter']],single:[['grow','Grow']]},
  dir:[['left','From left'],['right','From right'],['top','From top'],['bottom','From bottom']],
  order:[['lr','Left → right'],['rl','Right → left'],['tb','Top → bottom'],['bt','Bottom → top'],['center','Origin out'],['edges','Edges in'],['diag','Diagonal'],['clock','Clockwise'],['random','Random']],
  exit:[['continue','Continue'],['retrace','Retrace']],
  exitOrder:[['same','Same order'],['reverse','Reversed']],
  ease:[['smooth','Smooth'],['snappy','Snappy'],['bouncy','Bouncy'],['linear','Linear'],['stepped','Stepped']],
  edge:[['straight','Straight'],['round','Rounded'],['point','Arrow point'],['wave','Wave']],
  coloring:[['solid','By layer'],['gradient','Gradient'],['alternate','Alternating'],['random','Random']],
  baseFill:[['solid','Solid'],['vertical','Top glow'],['radial','Center glow'],['diagonal','Diagonal']],
  outline:[['none','None'],['base','Base only'],['all','All layers']],
  texture:[['none','None'],['scan','Scanlines'],['grid','Grid paper'],['dots','Halftone dots'],['hatch','Hatching'],['grain','Film grain']]
};
function cFix(P){P=Object.assign({},CDEF,P||{});if(!['stripes','grid','single'].includes(P.mode))P.mode='stripes';
  if(P.mix&&P.coloring==='solid')P.coloring='random';delete P.mix;
  if(P.mode!=='stripes'&&!C_OPTS.shape[P.mode].some(o=>o[0]===P.shape))P.shape=C_OPTS.shape[P.mode][0][0];
  if(!C_OPTS.motion[P.mode].some(o=>o[0]===P.motion))P.motion=C_OPTS.motion[P.mode][0][0];
  P.layers=Math.round(clamp(+P.layers,0,3));P.lag=clamp(+P.lag,0,.3);P.stagger=clamp(+P.stagger,0,.9);P.textStyle=Math.round(clamp(+P.textStyle,0,10));
  P.copies=Math.round(clamp(+P.copies||1,1,4));P.gap=clamp(+P.gap,0,.7);P.zoom=clamp(+P.zoom,0,.2);return P;}
function cEase(n){return n==='snappy'?(t=>t>=1?1:1-Math.pow(2,-10*t)):n==='bouncy'?ease.back:n==='linear'?(t=>t):n==='stepped'?(t=>Math.floor(t*6+1e-6)/6):ease.io;}
function cMaxDAt(ox,oy){return Math.max(Math.hypot(ox,oy),Math.hypot(W-ox,oy),Math.hypot(ox,H-oy),Math.hypot(W-ox,H-oy));}
function cMaxD(P){return cMaxDAt(P.ox*W,P.oy*H);}
function cOrder(P,x,y,k,st){const ox=P.ox*W,oy=P.oy*H;let o;
  switch(P.order){case 'rl':o=1-x/W;break;case 'tb':o=y/H;break;case 'bt':o=1-y/H;break;case 'center':o=Math.hypot(x-ox,y-oy)/cMaxD(P);break;
    case 'edges':o=1-Math.hypot(x-ox,y-oy)/cMaxD(P);break;case 'diag':o=(x/W+y/H)/2;break;case 'random':o=st.rnd(7000+k);break;
    case 'clock':o=(((Math.atan2(y-oy,x-ox)+Math.PI/2)/TAU)%1+1)%1;break;default:o=x/W;}
  o=clamp(o);if(P.jitter>0)o=clamp(o*(1-P.jitter)+st.rnd(7100+k)*P.jitter);return o;}
const ep=(p,o,spread)=>{const s=o*spread;return seg(p,s,s+1-spread);};

/* shared finish: colors, base fill, shadow, outline */
function cColor(L,nL,i,o,st,P,C){if(L===nL-1)return 'BG';const pal=[C.c1,C.c2,C.c3];
  switch(P.coloring){case 'random':return pal[Math.floor(st.rnd(7300+i*7+L*31)*3)];case 'gradient':return mix(pal[L%3],pal[(L+1)%3],Math.round(o*8)/8);
    case 'alternate':return pal[(L+(i%2))%3];default:return pal[L%3];}}
function cBase(ctx,C,P,local){const dx=local?-W/2:0,dy=local?-H/2:0;let g=null;
  if(P.baseFill==='vertical'){g=ctx.createLinearGradient(0,dy,0,dy+H);g.addColorStop(0,mix(C.bg,C.c1,.28));g.addColorStop(1,C.bg);}
  else if(P.baseFill==='radial'){g=ctx.createRadialGradient(dx+W/2,dy+H/2,0,dx+W/2,dy+H/2,1150);g.addColorStop(0,mix(C.bg,C.c1,.32));g.addColorStop(1,C.bg);}
  else if(P.baseFill==='diagonal'){g=ctx.createLinearGradient(dx,dy,dx+W,dy+H);g.addColorStop(0,C.bg);g.addColorStop(1,mix(C.bg,C.c2,.32));}
  return g||C.bg;}
function cShadow(ctx,P,on){if(on&&P.shadow>0){const m=ctx.getTransform(),sc=Math.hypot(m.a,m.b);ctx.shadowColor='rgba(0,0,0,'+(.55*P.shadow).toFixed(3)+')';ctx.shadowBlur=70*P.shadow*sc;ctx.shadowOffsetX=0;ctx.shadowOffsetY=20*P.shadow*sc;}
  else{ctx.shadowColor='rgba(0,0,0,0)';ctx.shadowBlur=0;ctx.shadowOffsetY=0;}}
function cPaint(ctx,st,P,p,key,local,rule){const C=st.c,[col,al]=key.split('|'),isBG=col==='BG';ctx.globalAlpha=al?+al:1;cShadow(ctx,P,true);ctx.fillStyle=isBG?cBase(ctx,C,P,local):col;
  rule?ctx.fill(p,rule):ctx.fill(p);cShadow(ctx,P,false);
  if(P.outline==='all'||(P.outline==='base'&&isBG)){ctx.lineWidth=P.outlineW;ctx.lineJoin='round';ctx.strokeStyle=isBG?mix(C.bg,C.text,.32):mix(col,C.text,.6);ctx.stroke(p);}ctx.globalAlpha=1;}
function cPaintAll(ctx,st,P,paths,local){paths.forEach((p,key)=>cPaint(ctx,st,P,p,key,local));}
function rPoly(p,pts,r){const n=pts.length;if(r<=.5){pts.forEach((q,i)=>i?p.lineTo(q[0],q[1]):p.moveTo(q[0],q[1]));p.closePath();return;}
  let minE=Infinity;for(let i=0;i<n;i++){const a=pts[i],b=pts[(i+1)%n];minE=Math.min(minE,Math.hypot(b[0]-a[0],b[1]-a[1]));}r=Math.min(r,minE/2);
  const a=pts[n-1],b=pts[0];p.moveTo((a[0]+b[0])/2,(a[1]+b[1])/2);for(let i=0;i<n;i++){const c=pts[i],d=pts[(i+1)%n];p.arcTo(c[0],c[1],d[0],d[1],r);}p.closePath();}

/* ---------- stripes ---------- */
function cStripes(ctx,st,P,E){const nL=P.layers+1,vert=P.dir==='top'||P.dir==='bottom',sign=(P.dir==='left'||P.dir==='top')?1:-1;
  const ang=((vert?90:0)+P.tilt)*Math.PI/180,ca=Math.cos(ang),sa=Math.sin(ang),A=P.bend*140,D=2300+2*A,n=Math.max(1,Math.round(lerp(2,24,P.density)));
  const ws=[];let tot=0;for(let i=0;i<n;i++){const w=1+P.uneven*.85*(st.rnd(7600+i)*2-1);ws.push(w);tot+=w;}
  const thAvg=D/n,ext=P.edge==='straight'?0:Math.min(thAvg*.7,260),LEN=D+2*ext,st0=-D/2-ext;
  const eF=v=>P.edge==='round'?ext*Math.sqrt(Math.max(0,1-(2*v-1)**2)):P.edge==='point'?ext*(1-Math.abs(2*v-1)):P.edge==='wave'?ext*(.5+.5*Math.sin(v*TAU)):0;
  const VS=P.edge==='straight'?[0,1]:[0,.0625,.125,.25,.375,.5,.625,.75,.875,.9375,1];
  const bands=[];let acc=-D/2;for(let i=0;i<n;i++){const th=ws[i]/tot*D,cy=acc+th/2;bands.push({y0:acc,th,o:cOrder(P,W/2-sa*cy,H/2+ca*cy,i,st),sg:(P.alt&&i%2)?-sign:sign});acc+=th;}
  const k=TAU/900,ph=st.t*2.4,bendY=x=>A?A*Math.sin(k*x+ph):0;
  const mT=ctx.getTransform(),ov=Math.max(1,1.6/Math.max(.01,Math.hypot(mT.a,mT.b)));
  const poly=(p,b,sg,uf,ut,v0,v1,vs,g)=>{const pts=[],map=(x,v)=>{const vv=g/2+v*(1-g);return [x,b.y0-ov/2+vv*(b.th+ov)+bendY(x)];};
    const edgeX=(x0,x1,v)=>{pts.push(map(x0,v));if(A){const s=x1>x0?1:-1;let k=s>0?Math.floor(x0/60)+1:Math.ceil(x0/60)-1;for(;s>0?k*60<x1:k*60>x1;k+=s)pts.push(map(k*60,v));}pts.push(map(x1,v));};
    edgeX(sg*uf(v0),sg*ut(v0),v0);vs.forEach(v=>{if(v>v0&&v<v1)pts.push(map(sg*ut(v),v));});edgeX(sg*ut(v1),sg*uf(v1),v1);
    for(let j=vs.length-1;j>=0;j--){const v=vs[j];if(v>v0&&v<v1)pts.push(map(sg*uf(v),v));}
    if(sg<0)pts.reverse();pts.forEach((q,i)=>i?p.lineTo(q[0],q[1]):p.moveTo(q[0],q[1]));p.closePath();};
  ctx.save();ctx.translate(W/2,H/2);ctx.rotate(ang);
  for(let L=0;L<nL;L++){const [pi,po]=lp(st,L,nL,P.lag);if(pi<=0)continue;const paths=new Map();
    bands.forEach((b,i)=>{const fi=E(ep(pi,b.o,P.stagger)),fo=E(ep(po,P.exitOrder==='reverse'?1-b.o:b.o,P.stagger)),out=st.b>0,sg=b.sg;
      const g=out?P.gap*clamp(fo):P.gap*(1-clamp(fi)),key=cColor(L,nL,i,b.o,st,P,st.c);let p=paths.get(key);if(!p){p=new Path2D();paths.set(key,p);}
      const cU=u=>()=>u;
      if(P.motion==='expand'){let v0=0,v1=fi;if(out){if(P.exit==='retrace'){v0=0;v1=1-fo;}else{v0=fo;v1=1;}}v0=clamp(v0);v1=clamp(v1,0,1);if(v1<=v0)return;
        if(sg<0){const t=v0;v0=1-v1;v1=1-t;}poly(p,b,1,cU(-D/2-1),cU(D/2+1),v0,v1,[0,1],g);}
      else if(P.motion==='center'){const HL=D/2+2;let a0=0,a1=HL*fi;if(out){if(P.exit==='retrace'){a0=0;a1=HL*(1-fo);}else{a0=HL*fo;a1=HL;}}a0=Math.max(0,a0);a1=Math.min(a1,HL*1.2);if(a1<=a0)return;
        if(a0<=0)poly(p,b,1,cU(-a1),cU(a1),0,1,[0,1],g);else{poly(p,b,1,cU(-a1),cU(-a0),0,1,[0,1],g);poly(p,b,1,cU(a0),cU(a1),0,1,[0,1],g);}}
      else{let head=st0+LEN*fi,tail=st0;if(out){if(P.exit==='retrace')head=st0+LEN*(1-fo);else tail=st0+LEN*fo;}if(head<=tail)return;
        poly(p,b,sg,v=>tail-ext+eF(v),v=>head-ext+eF(v),0,1,VS,g);}});
    cPaintAll(ctx,st,P,paths,true);}
  ctx.restore();}

/* ---------- grid ---------- */
const cTileCache=new Map();
function cTiles(shape,cell,hx,hy,brick){const key=shape+'|'+cell.toFixed(1)+'|'+hx+'|'+hy+'|'+brick;if(cTileCache.has(key))return cTileCache.get(key);const out=[];
  if(shape==='hex'){const R=cell*.6,dx=1.5*R,dy=Math.sqrt(3)*R,vs=[];for(let k=0;k<6;k++)vs.push([Math.cos(k*Math.PI/3)*R*1.03,Math.sin(k*Math.PI/3)*R*1.03]);
    for(let c=Math.floor(-hx/dx)-1;c*dx<=hx+dx;c++)for(let r=Math.floor(-hy/dy)-1;r*dy<=hy+dy;r++)out.push({x:c*dx,y:r*dy+((c%2+2)%2?dy/2:0),v:vs,h:R});}
  else if(shape==='tri'){const a=cell*1.25,h=a*Math.sqrt(3)/2,sc=1.03,up=[[-a/2,h/3],[0,-2*h/3],[a/2,h/3]].map(q=>[q[0]*sc,q[1]*sc]),dn=[[-a/2,-h/3],[a/2,-h/3],[0,2*h/3]].map(q=>[q[0]*sc,q[1]*sc]);
    for(let r=Math.floor(-hy/h)-1;r*h<=hy+h;r++)for(let j=Math.floor(-hx/(a/2))-2;j*(a/2)<=hx+a;j++){const x=j*a/2,yt=r*h;if((((j+r)%2)+2)%2===0)out.push({x,y:yt+2*h/3,v:up,h:h/3});else out.push({x,y:yt+h/3,v:dn,h:h/3});}}
  else{const dia=shape==='diamond',off=dia?0:.5,half=cell/2*1.015,rr=cell*1.01,vs=dia?[[0,-rr],[rr,0],[0,rr],[-rr,0]]:[[-half,-half],[half,-half],[half,half],[-half,half]],bk=brick&&!dia;
    for(let i=Math.floor(-hx/cell)-2;i*cell<=hx+cell;i++)for(let j=Math.floor(-hy/cell)-1;j*cell<=hy+cell;j++)out.push({x:(i+off+(bk&&((j%2+2)%2)?.5:0))*cell,y:(j+off)*cell,v:shape==='circle'?null:vs,r:cell*.74,h:dia?rr*.7:half});}
  if(cTileCache.size>40)cTileCache.clear();cTileCache.set(key,out);return out;}
function cGrid(ctx,st,P,E){const nL=P.layers+1,ang=P.tilt*Math.PI/180,ca=Math.cos(ang),sa=Math.sin(ang),cell=lerp(320,64,P.density);
  const tilted=Math.abs(P.tilt)>.01,cl=Math.round(cell),hx=tilted?1160:W/2+cl,hy=tilted?1160:H/2+cl,tiles=cTiles(P.shape,cell,hx,hy,!!P.brick);
  const order=tiles.map((t,k)=>cOrder(P,W/2+t.x*ca-t.y*sa,H/2+t.x*sa+t.y*ca,k,st));
  const dv={left:[-1,0],right:[1,0],top:[0,-1],bottom:[0,1]}[P.dir]||[-1,0],ldx=dv[0]*ca+dv[1]*sa,ldy=-dv[0]*sa+dv[1]*ca,dist=cell*2.2,spin=P.spin*Math.PI/180,horiz=P.dir==='left'||P.dir==='right';
  const swS=(P.dir==='right'||P.dir==='bottom')?-1:1,mT=ctx.getTransform(),ovk=1+(1.6/Math.max(.01,Math.hypot(mT.a,mT.b)))/cell;
  ctx.save();ctx.translate(W/2,H/2);ctx.rotate(ang);
  for(let L=0;L<nL;L++){const [pi,po]=lp(st,L,nL,P.lag);if(pi<=0)continue;const paths=new Map();
    tiles.forEach((t,k)=>{const o=order[k],fi=ep(pi,o,P.stagger);if(fi<=0)return;const fo=ep(po,P.exitOrder==='reverse'?1-o:o,P.stagger);if(st.b>0&&fo>=1)return;
      let sx=1,sy=1,ox=0,oy=0,rr=0,al=1,px=t.x,py=t.y,prog;const out=st.b>0&&fo>0,back=P.exit==='retrace';
      const rdir=st.rnd(7800+k)*TAU,rcx=Math.cos(rdir),rcy=Math.sin(rdir);
      if(out){const e=E(fo);prog=clamp(e);rr=fo*spin*(back?-1:1);
        switch(P.motion){case 'slide':{const d=back?e:-e;ox=ldx*dist*d;oy=ldy*dist*d;break;}case 'flip':if(horiz)sx=1-e;else sy=1-e;break;case 'fade':al=1-e;break;
          case 'swirl':{const a=e*Math.PI*.6*swS*(back?-1:1),s=1-.65*e;px=(t.x*Math.cos(a)-t.y*Math.sin(a))*s;py=(t.x*Math.sin(a)+t.y*Math.cos(a))*s;sx=sy=1-e;break;}
          case 'scatter':{const d=e*cell*5*(back?-1:1);ox=rcx*d;oy=rcy*d;sx=sy=1-.6*e;al=1-clamp(e*1.2);rr+=e*(st.rnd(7900+k)-.5)*3;break;}
          default:sx=sy=1-e;}}
      else{const e=E(fi);prog=1-clamp(e);rr=(1-fi)*spin;
        switch(P.motion){case 'slide':ox=ldx*dist*(1-e);oy=ldy*dist*(1-e);break;case 'flip':if(horiz)sx=e;else sy=e;break;case 'fade':al=e;break;
          case 'swirl':{const a=(1-e)*Math.PI*.6*swS,s=.35+.65*e;px=(t.x*Math.cos(a)-t.y*Math.sin(a))*s;py=(t.x*Math.sin(a)+t.y*Math.cos(a))*s;sx=sy=e;break;}
          case 'scatter':{const d=(1-e)*cell*5;ox=rcx*d;oy=rcy*d;sx=sy=.4+.6*e;al=clamp(e*1.2);rr+=(1-e)*(st.rnd(7900+k)-.5)*3;break;}
          default:sx=sy=e;}}
      const gm=(1-P.gap*prog)*ovk;sx*=gm;sy*=gm;
      if(sx<=0||sy<=0||al<=0)return;al=Math.min(1,Math.ceil(al*10)/10);
      const key=cColor(L,nL,k,o,st,P,st.c)+(al<1?'|'+al:'');let p=paths.get(key);if(!p){p=new Path2D();paths.set(key,p);}
      const cx=px+ox,cy=py+oy,cr=Math.cos(rr),sr=Math.sin(rr);
      if(!t.v){const rx=t.r*sx,ry=t.r*sy;p.moveTo(cx+rx*cr,cy+rx*sr);p.ellipse(cx,cy,rx,ry,rr,0,TAU);}
      else{const pts=t.v.map(q=>{const x=q[0]*sx,y=q[1]*sy;return [cx+x*cr-y*sr,cy+x*sr+y*cr];});rPoly(p,pts,P.round*t.h*prog*Math.min(sx,sy));}});
    cPaintAll(ctx,st,P,paths,true);}
  ctx.restore();}

/* ---------- single shape ---------- */
const C_INR={circle:1,rect:H/W,diamond:Math.SQRT1_2,hex:Math.sqrt(3)/2,oct:Math.cos(Math.PI/8),tri:.5,star:.6,blob:.85};
function cShape(P,t){const s=P.shape,f=C_INR[s]||1;return (ctx,cx,cy,r,rot)=>{
  if(s==='circle'){circlePath(ctx,cx,cy,r);return;}if(s==='blob'){blobPath(P.ox*97+3,t)(ctx,cx,cy,r);return;}
  let vs=[];const poly=(n,start,rad=k=>r)=>{for(let k=0;k<n;k++){const a=start+k*TAU/n;vs.push([Math.cos(a)*rad(k),Math.sin(a)*rad(k)]);}};
  if(s==='rect'){const hw=r,hh=r*H/W;vs=[[-hw,-hh],[hw,-hh],[hw,hh],[-hw,hh]];}else if(s==='diamond')poly(4,-Math.PI/2);else if(s==='hex')poly(6,0);
  else if(s==='oct')poly(8,Math.PI/8);else if(s==='tri')poly(3,-Math.PI/2);else poly(10,-Math.PI/2,k=>k%2?r*.6:r);
  const c=Math.cos(rot),sn=Math.sin(rot);rPoly(ctx,vs.map(q=>[cx+q[0]*c-q[1]*sn,cy+q[0]*sn+q[1]*c]),P.round*r*f*.6);};}
const holeCanvases=new Map();
function holeFill(ctx,styleFn,holes){const cv=ctx.canvas,key=cv.width+'x'+cv.height;let hc=holeCanvases.get(key);if(!hc){if(holeCanvases.size>6)holeCanvases.clear();hc=document.createElement('canvas');hc.width=cv.width;hc.height=cv.height;holeCanvases.set(key,hc);}
  const h=hc.getContext('2d');h.setTransform(1,0,0,1,0,0);h.globalCompositeOperation='source-over';h.globalAlpha=1;h.clearRect(0,0,hc.width,hc.height);h.setTransform(ctx.getTransform());
  h.fillStyle=styleFn(h);h.fillRect(-20,-20,W+40,H+40);h.globalCompositeOperation='destination-out';h.beginPath();holes(h);h.fill();h.globalCompositeOperation='source-over';
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(hc,0,0);ctx.restore();}
function cSingle(ctx,st,P,E){const C=st.c,nL=P.layers+1,f=C_INR[P.shape]||1,shp=cShape(P,st.t);
  const O=[[P.ox,P.oy],[1-P.ox,1-P.oy],[1-P.ox,P.oy],[P.ox,1-P.oy]].slice(0,P.copies).map(([x,y])=>({x:x*W,y:y*H,rm:cMaxDAt(x*W,y*H)/f*1.04}));
  for(let L=0;L<nL;L++){const [pi,po]=lp(st,L,nL,P.lag);if(pi<=0)continue;const key=cColor(L,nL,L,0,st,P,C);
    const rot=(P.tilt+(1-pi)*P.spin+(st.b>0?po*P.spin:0))*Math.PI/180,p=new Path2D();
    if(st.b>0&&po>0){const e=E(po);
      if(P.exit==='retrace'){let any=false;O.forEach(q=>{const r=(1-e)*q.rm;if(r>0){shp(p,q.x,q.y,r,rot);any=true;}});if(any)cPaint(ctx,st,P,p,key,false);}
      else{if(e>=1)continue;if(O.length===1){const q=O[0],r=e*q.rm;p.rect(-20,-20,W+40,H+40);if(r>0)shp(p,q.x,q.y,r,rot);cPaint(ctx,st,P,p,key,false,'evenodd');}
        else{holeFill(ctx,h=>key==='BG'?cBase(h,C,P,false):key.split('|')[0],h=>O.forEach(q=>{const r=e*q.rm;if(r>0)shp(h,q.x,q.y,r,rot);}));}}}
    else{let any=false;O.forEach(q=>{const r=E(pi)*q.rm;if(r>0){shp(p,q.x,q.y,r,rot);any=true;}});if(any)cPaint(ctx,st,P,p,key,false);}}}

function cTexture(ctx,st,P){if(!P.texture||P.texture==='none')return;const C=st.c;ctx.save();ctx.globalCompositeOperation='source-atop';const col=mix(C.bg,C.text,.14);ctx.fillStyle=col;ctx.strokeStyle=col;
  if(P.texture==='scan'){ctx.fillStyle='rgba(0,0,0,.2)';for(let y=0;y<H;y+=6)ctx.fillRect(0,y+3,W,3);}
  else if(P.texture==='grid'){ctx.lineWidth=2;ctx.beginPath();for(let x=0;x<=W;x+=60){ctx.moveTo(x,0);ctx.lineTo(x,H);}for(let y=0;y<=H;y+=60){ctx.moveTo(0,y);ctx.lineTo(W,y);}ctx.stroke();}
  else if(P.texture==='dots'){for(let y=15,r=0;y<H;y+=30,r++)for(let x=15+(r%2)*15;x<W;x+=30)ctx.fillRect(x-3,y-3,6,6);}
  else if(P.texture==='hatch'){ctx.lineWidth=6;ctx.beginPath();for(let x=-H;x<W;x+=40){ctx.moveTo(x,H);ctx.lineTo(x+H,0);}ctx.stroke();}
  else if(P.texture==='grain'){const fr=st.frame%6;for(let k=0;k<2400;k++){const s=9000+k*3+fr*7919;ctx.fillStyle=st.rnd(s+2)>.5?'rgba(255,255,255,.09)':'rgba(0,0,0,.14)';ctx.fillRect(st.rnd(s)*W,st.rnd(s+1)*H,4,4);}}
  ctx.restore();}
function customDraw(ctx,st){const P=st.P,E=cEase(P.ease);ctx.save();if(P.zoom>0){const z=1+P.zoom*st.t;ctx.translate(W/2,H/2);ctx.scale(z,z);ctx.translate(-W/2,-H/2);}
  if(P.mode==='grid')cGrid(ctx,st,P,E);else if(P.mode==='single')cSingle(ctx,st,P,E);else cStripes(ctx,st,P,E);ctx.restore();cTexture(ctx,st,P);}
function customText(ctx,st){const th=THEMES[st.P.textStyle]||THEMES[0];if(th.text!==customText)th.text(ctx,st);}
function randomCustom(){const R=Math.random,pick=a=>a[Math.floor(R()*a.length)][0],mode=['stripes','grid','single'][Math.floor(R()*3)],r2=x=>Math.round(x*100)/100;
  return cFix({mode,shape:mode==='stripes'?'rect':pick(C_OPTS.shape[mode]),motion:pick(C_OPTS.motion[mode]),dir:pick(C_OPTS.dir),order:pick(C_OPTS.order),exit:pick(C_OPTS.exit),exitOrder:pick(C_OPTS.exitOrder),
    density:r2(R()),tilt:R()<.4?0:Math.round(R()*120-60),stagger:r2(R()*.85),jitter:R()<.6?0:r2(R()*.6),spin:R()<.5?0:Math.round(R()*36)*10,layers:Math.floor(R()*4),lag:r2(.06+R()*.14),
    ease:pick(C_OPTS.ease),edge:pick(C_OPTS.edge),alt:R()<.3,coloring:pick(C_OPTS.coloring),baseFill:R()<.5?'solid':pick(C_OPTS.baseFill),outline:R()<.6?'none':pick(C_OPTS.outline),
    outlineW:Math.round(2+R()*12),shadow:R()<.5?0:r2(R()),gap:R()<.5?0:r2(R()*.6),round:R()<.5?0:r2(R()),bend:R()<.6?0:r2(R()),uneven:R()<.6?0:r2(R()),zoom:R()<.7?0:r2(R()*.15),
    copies:R()<.6?1:1+Math.floor(R()*4),brick:R()<.3,texture:R()<.65?'none':pick(C_OPTS.texture),ox:r2(.15+R()*.7),oy:r2(.15+R()*.7)});}
THEMES.push({id:'custom',name:'Custom Builder',blurb:'Starting points you can reshape with the builder below',text:customText,
  fonts:{fontHead:'Montserrat',wHead:900,fontSub:'Montserrat',wSub:700,upper:true,italicSub:false,track:.03},
  sample:{head:'Your Show',sub:'BUILT FROM SCRATCH',tag:'LIVE'},
  presets:[{name:'Studio',bg:'#101820',c1:'#f2aa4c',c2:'#3d9be9',c3:'#e94f64',text:'#ffffff'},
           {name:'Pop Art',bg:'#1a1aff',c1:'#ffe14d',c2:'#ff4fa3',c3:'#00e0b8',text:'#ffffff'},
           {name:'Paper',bg:'#f4efe6',c1:'#1d3557',c2:'#e63946',c3:'#a8dadc',text:'#1d1d1d'}],
  custom:true,variants:CUSTOM_PRESETS.map(cp=>({name:cp.name,draw:customDraw,preset:cp.p}))});
/* =========================================================
   VARIATIONS 7–10 FOR EVERY LOOK
   ========================================================= */
/* engine-backed variation: a tuned builder recipe drawn in the look's palette */
function EV(params){const P=cFix(Object.assign({},params,{textStyle:0}));return (ctx,st)=>customDraw(ctx,Object.assign({},st,{P}));}

/* news */
function lightSweep(ctx,st){const C=st.c,ang=-.35,D=2400;
  [C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.18);if(pi<=0||po>=1)return;const x1=lerp(-D/2-200,D/2+200,ease.io(pi)),x0=lerp(-D/2-200,D/2+200,ease.io(po));if(x1<=x0)return;
    ctx.save();ctx.translate(W/2,H/2);ctx.rotate(ang);rect(ctx,x0,-D/2,x1-x0,D,col);
    if(L===1&&pi<1){const g=ctx.createLinearGradient(x1-280,0,x1,0);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(1,'rgba(255,255,255,.5)');ctx.fillStyle=g;ctx.fillRect(Math.max(x0,x1-280),-D/2,Math.min(280,x1-x0),D);rect(ctx,x1-6,-D/2,6,D,C.c3);}
    ctx.restore();});}

/* playful */
function balloonRise(ctx,st){const C=st.c,pal=[C.c1,C.c2,C.c3];if(st.a<=0)return;
  const yT=st.b>0?lerp(-10,-H-260,ease.in(st.b)):lerp(H+260,-10,ease.io(seg(st.a,.3,1)));
  if(yT<H){const p=new Path2D();p.rect(-10,yT,W+20,H+260);for(let x=0;x<=W+160;x+=160){p.moveTo(x+80,yT+1);p.arc(x,yT+1,80,0,Math.PI,true);}ctx.fillStyle=C.bg;ctx.fill(p);}
  if(st.b>0)return;
  for(let k=0;k<12;k++){const d=st.rnd(9500+k)*.3,e=ease.out(seg(st.a,d,d+.55));if(e<=0||e>=1)continue;const x=(k+.5)/12*W+(st.rnd(9600+k)-.5)*80,y=lerp(H+200,-260,e),r=95;
    ctx.strokeStyle=mix(C.text,C.bg,.3);ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(x,y+r);ctx.quadraticCurveTo(x+20,y+r+80,x-10,y+r+170);ctx.stroke();
    ctx.fillStyle=pal[k%3];ctx.beginPath();ctx.ellipse(x,y,r*.86,r,0,0,TAU);ctx.fill();ctx.beginPath();ctx.moveTo(x-12,y+r+16);ctx.lineTo(x+12,y+r+16);ctx.lineTo(x,y+r-4);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.35)';ctx.beginPath();ctx.ellipse(x-r*.32,y-r*.38,r*.16,r*.26,-.5,0,TAU);ctx.fill();}}
function stickerSlap(ctx,st){const C=st.c,cards=[[C.c1,-.12,.38],[C.c2,.09,.62],[C.bg,-.04,1]];if(st.a<=0)return;
  cards.forEach(([col,rot,sz],i)=>{const [pi,po]=lp(st,i,3,.14);if(pi<=0||po>=1)return;let s=1,ox=0;
    if(st.b>0&&po>0)ox=ease.in(po)*W*1.7*(i%2?1:-1);else s=lerp(1.5,1,ease.back(pi));
    const w=sz<1?W*sz:2500,h=sz<1?H*sz*1.25:1700;ctx.save();ctx.translate(W/2+ox,H/2);ctx.rotate(rot);ctx.scale(s,s);ctx.globalAlpha=clamp(pi*3);
    ctx.beginPath();rrPath(ctx,-w/2+14,-h/2+20,w,h,44);ctx.fillStyle='rgba(0,0,0,.25)';ctx.fill();
    ctx.beginPath();rrPath(ctx,-w/2,-h/2,w,h,44);ctx.fillStyle=col;ctx.fill();ctx.lineWidth=16;ctx.strokeStyle=C.text;ctx.stroke();ctx.restore();ctx.globalAlpha=1;});}

/* 8-bit */
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
function ditherFade(ctx,st){const C=st.c,B=60;[C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.25);if(pi<=0)return;ctx.fillStyle=col;
  for(let j=0;j<18;j++)for(let i=0;i<32;i++){const th=(BAYER[(j%4)*4+i%4]+.5)/16*.62+(i/31)*.36;if(pi>th&&!(po>th))ctx.fillRect(i*B,j*B,B,B);}});}
const SPIRAL=(()=>{const cols=32,rows=18,ord=new Array(cols*rows);let x0=0,y0=0,x1=cols-1,y1=rows-1,k=0;
  while(x0<=x1&&y0<=y1){for(let x=x0;x<=x1;x++)ord[y0*cols+x]=k++;for(let y=y0+1;y<=y1;y++)ord[y*cols+x1]=k++;if(y0<y1)for(let x=x1-1;x>=x0;x--)ord[y1*cols+x]=k++;if(x0<x1)for(let y=y1-1;y>y0;y--)ord[y*cols+x0]=k++;x0++;y0++;x1--;y1--;}return ord;})();
function spiralBlocks(ctx,st){const C=st.c,B=60,N=576;[C.c2,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const nIn=pi*N,nOut=po*N;
  for(let id=0;id<N;id++){const k=SPIRAL[id];if(k<nIn&&k>=nOut){ctx.fillStyle=(L===1&&st.b<=0&&k>nIn-14&&pi<1)?C.c3:col;ctx.fillRect((id%32)*B,Math.floor(id/32)*B,B,B);}}});}
function rasterDraw(ctx,st){const C=st.c,B=60,cols=32,rows=18,N=cols*rows;[C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.22);if(pi<=0)return;const nIn=pi*N,nOut=po*N;
  for(let r=0;r<rows;r++){const s=r*cols,a=Math.floor(clamp(nIn-s,0,cols)),b=Math.floor(clamp(nOut-s,0,cols));if(a<=b)continue;const x0=(r%2?cols-a:b)*B;rect(ctx,x0,r*B,(a-b)*B,B,col);
    if(L===1&&st.b<=0&&a<cols&&a>0)rect(ctx,(r%2?cols-a:a-1)*B,r*B,B,B,C.c3);}});}
function diamondPixels(ctx,st){const C=st.c,B=60,md=24;[C.c3,C.c1,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,3,.14);if(pi<=0)return;ctx.fillStyle=col;
  for(let j=0;j<18;j++)for(let i=0;i<32;i++){const d=(Math.abs(i-15.5)+Math.abs(j-8.5))/md;if(st.b>0){if(d<po*1.03)continue;}else if(d>pi*1.001)continue;ctx.fillRect(i*B,j*B,B,B);}});}

/* computer science */
function binaryFlip(ctx,st){const C=st.c,cs=120,cols=16,rows=9;[C.c2,C.bg].forEach((col,L)=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0)return;const p=new Path2D(),tx=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){const id=j*cols+i,d=st.rnd(8000+id)*.5,s=st.b>0?1-ease.io(seg(po,d,d+.5)):ease.io(seg(pi,d,d+.5));if(s<=0)continue;
    const cy=j*cs+cs/2,h=cs*s+1;p.rect(i*cs-.5,cy-h/2,cs+1,h);if(L===1)tx.push([i*cs+cs/2,cy,s,id]);}
  ctx.fillStyle=col;ctx.fill(p);ctx.font='700 64px "JetBrains Mono", monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=mix(C.bg,C.c1,.28);
  tx.forEach(([x,y,s,id])=>{ctx.save();ctx.translate(x,y);ctx.scale(st.mirror?-1:1,s);ctx.fillText(st.rnd(8100+id)>.5?'1':'0',0,4);ctx.restore();});ctx.textBaseline='alphabetic';});}
function callStack(ctx,st){const C=st.c,n=10,rh=H/n,lbl=mix(C.bg,C.c1,.6),alt=mix(C.bg,C.c1,.08);if(st.a<=0)return;ctx.font='500 28px "JetBrains Mono", monospace';ctx.textAlign='center';const rows=[],bp=new Path2D();
  for(let r=0;r<n;r++){const slot=H-(r+1)*rh;let y;if(st.b>0){const e=ease.in(stag(st.b,n-1-r,n,.6));y=slot-e*(slot+rh+20);}else{const e=ease.out(stag(st.a,r,n,.6));if(e<=0)continue;y=lerp(-rh-20,slot,e);}
    if(y<=-rh)continue;rows.push([r,y]);bp.rect(-10,y-.5,W+20,rh+1);}
  ctx.fillStyle=C.bg;ctx.fill(bp);rows.forEach(([r,y])=>{if(r%2===0)rect(ctx,-10,y+1,W+20,rh-2,alt);rect(ctx,0,y,12,rh,C.c1);ctx.fillStyle=lbl;st.ftext(ctx,'#'+r+'  0x'+(0x7ff0-r*16).toString(16).toUpperCase()+'  render_frame()',300,y+rh/2+10);});}

/* math */
function spirograph(ctx,st){const C=st.c,ctr=[W/2,H/2];const info=iris(ctx,st,[C.c2,C.bg],circlePath,ctr,ctr,1126,.18);if(!info)return;ctx.save();clipIris(ctx,info,circlePath,ctr,ctr);
  const N=1200,vis=Math.floor(N*seg(st.a,.15,1)),fade=1-seg(st.b,0,.4),sc=96;ctx.globalAlpha=.32*fade;ctx.strokeStyle=C.c1;ctx.lineWidth=3;ctx.beginPath();
  for(let k=0;k<=vis;k++){const t=k/N*TAU*3,x=2*Math.cos(t)+4.2*Math.cos(t*2/3),y=2*Math.sin(t)-4.2*Math.sin(t*2/3);const px=W/2+x*sc,py=H/2+y*sc*.86;k?ctx.lineTo(px,py):ctx.moveTo(px,py);}
  ctx.stroke();ctx.restore();}
function riemann(ctx,st){const C=st.c,n=24,bw=W/n,ph=st.rnd(9)*6,f=x=>.5+.3*Math.sin(x*TAU*1.3+ph)+.12*Math.sin(x*TAU*3.1);if(st.a<=0)return;const alt=mix(C.bg,C.c1,.1);
  for(let i=0;i<n;i++){const xm=(i+.5)/n;let y;if(st.b>0)y=ease.in(stag(st.b,i,n,.5))*(H+10);else{const e1=ease.out(stag(seg(st.a,0,.6),i,n,.5)),e2=ease.io(seg(st.a,.55,1));y=H-lerp(f(xm)*H*e1,H,e2);}
    if(y>=H)continue;rect(ctx,i*bw-.5,y,bw+1,H-y+1,i%2?C.bg:alt);rect(ctx,i*bw,y,bw,5,C.c1);}
  const al=(1-seg(st.b,0,.3))*seg(st.a,.05,.3);if(al>0){ctx.globalAlpha=al;ctx.strokeStyle=C.c2;ctx.lineWidth=6;ctx.beginPath();for(let x=0;x<=W;x+=12){const y=H-f(x/W)*H;x?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();ctx.globalAlpha=1;}}
function unitCircle(ctx,st){const C=st.c,ctr=[W/2,H/2];const info=iris(ctx,st,[C.c3,C.c1,C.bg],circlePath,ctr,ctr,1126,.12);if(!info)return;ctx.save();clipIris(ctx,info,circlePath,ctr,ctr);
  const R=360,a=st.t*TAU*.75,x=Math.cos(a)*R,y=-Math.sin(a)*R;ctx.translate(W/2,H/2);ctx.strokeStyle=C.text;ctx.globalAlpha=.22;ctx.lineWidth=3;
  ctx.beginPath();ctx.moveTo(-W,0);ctx.lineTo(W,0);ctx.moveTo(0,-H);ctx.lineTo(0,H);ctx.stroke();ctx.beginPath();ctx.arc(0,0,R,0,TAU);ctx.stroke();
  for(let k=0;k<12;k++){const t=k*TAU/12;ctx.beginPath();ctx.moveTo(Math.cos(t)*(R-14),Math.sin(t)*(R-14));ctx.lineTo(Math.cos(t)*(R+14),Math.sin(t)*(R+14));ctx.stroke();}
  ctx.globalAlpha=.45;ctx.strokeStyle=C.c2;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(x,y);ctx.stroke();ctx.setLineDash([12,12]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,0);ctx.moveTo(x,y);ctx.lineTo(0,y);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle=C.c2;ctx.beginPath();ctx.arc(x,y,12,0,TAU);ctx.fill();ctx.restore();}
unitCircle.hud=(ctx,st)=>{if(st.tv<=0)return;const C=st.c,R=360;ctx.globalAlpha=st.tv*.55;ctx.fillStyle=C.text;ctx.font='italic 400 34px "STIX Two Text", serif';ctx.textAlign='center';
  [['0',R+50,0],['π/2',0,-R-34],['π',-R-50,0],['3π/2',0,R+60]].forEach(([s,x,y])=>ctx.fillText(s,W/2+x,H/2+y+12));ctx.globalAlpha=1;};

/* video game */
function healthBars(ctx,st){const C=st.c,n=9,rh=H/n,pal=[C.c1,C.c2,C.c3];
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.22);if(pi<=0)return;const paths=new Map(),ex=[];
    for(let r=0;r<n;r++){const x1=(W+10)*ease.out(stag(pi,r,n,.5)),x0=(W+10)*ease.in(stag(po,r,n,.5));ex.push([x0,x1]);if(x1<=x0)continue;const col=L?C.bg:pal[r%3];let p=paths.get(col);if(!p){p=new Path2D();paths.set(col,p);}p.rect(x0-1,r*rh-.5,x1-x0+2,rh+1);}
    paths.forEach((p,col)=>{ctx.fillStyle=col;ctx.fill(p);});
    ctx.fillStyle=L?mix(C.bg,C.text,.06):'rgba(0,0,0,.25)';ex.forEach(([x0,x1],r)=>{for(let x=96;x<x1;x+=96)if(x>x0)ctx.fillRect(x-3,r*rh+14,6,rh-28);});});}
function hazardWipe(ctx,st){const C=st.c,D=2400,dark=mix(C.bg,'#000000',.35);
  [0,1].forEach(L=>{const [pi,po]=lp(st,L,2,.2);if(pi<=0||po>=1)return;const x1=lerp(-D/2-10,D/2+10,ease.io(pi)),x0=lerp(-D/2-10,D/2+10,ease.io(po));if(x1<=x0)return;
    ctx.save();ctx.translate(W/2,H/2);if(L){rect(ctx,x0,-D/2,x1-x0,D,C.bg);}else{ctx.beginPath();ctx.rect(x0,-D/2,x1-x0,D);ctx.clip();rect(ctx,x0-1,-D/2,x1-x0+2,D,C.c3);ctx.fillStyle=dark;const off=(st.t*400)%160;
      for(let k=-22;k<22;k++){const sx=k*160+off;ctx.beginPath();ctx.moveTo(sx,-D/2);ctx.lineTo(sx+80,-D/2);ctx.lineTo(sx+80-D,D/2);ctx.lineTo(sx-D,D/2);ctx.closePath();ctx.fill();}}ctx.restore();});}

/* code */
const paneCache=new Map();
function panesOf(st){if(paneCache.has(st.seed))return paneCache.get(st.seed);const out=[];let c=0;
  const rec=(x,y,w,h,d)=>{if(d===0||w<300||h<200){out.push([x,y,w,h]);return;}const r=.35+st.rnd(9100+(c++)*7)*.3;
    if(w>h*1.15){const a=Math.round(w*r);rec(x,y,a,h,d-1);rec(x+a,y,w-a,h,d-1);}else{const a=Math.round(h*r);rec(x,y,w,a,d-1);rec(x,y+a,w,h-a,d-1);}};
  rec(0,0,W,H,4);if(paneCache.size>30)paneCache.clear();paneCache.set(st.seed,out);return out;}
function splitPanes(ctx,st){const C=st.c,panes=panesOf(st),n=panes.length,rk=ranks(n,71,st);if(st.a<=0)return;const fill=new Path2D(),frames=[];
  panes.forEach(([x,y,w,h],i)=>{const e=st.b>0?1-ease.in(stag(st.b,rk[i],n,.6)):ease.out(stag(st.a,rk[i],n,.6));if(e<=0)return;const ww=w*e+1,hh=h*e+1;fill.rect(x-.5,y-.5,ww,hh);frames.push([x,y,ww,hh]);});
  ctx.fillStyle=C.bg;ctx.fill(fill);
  frames.forEach(([x,y,w,h])=>{ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();rect(ctx,x,y,w,34,mix(C.bg,C.c1,.14));ctx.translate(x-110,y);
    for(let r=0;r*40+56<h;r++)drawCodeRow(ctx,st,r+Math.round(x+y)%40,44+r*40,40,.35);ctx.restore();ctx.strokeStyle=mix(C.bg,C.c1,.55);ctx.lineWidth=3;ctx.strokeRect(x+1.5,y+1.5,w-3,h-3);});}
function mergeConflict(ctx,st){const C=st.c,ours=mix(C.bg,'#2f81f7',.28),theirs=mix(C.bg,'#3fb950',.28);if(st.a<=0)return;const e=st.b>0?1-ease.io(st.b):ease.io(st.a),h=(H/2+2)*e;if(h<=0)return;
  rect(ctx,0,0,W,h,ours);rect(ctx,0,H-h,W,h,theirs);ctx.save();ctx.beginPath();ctx.rect(0,0,W,h);ctx.rect(0,H-h,W,h);ctx.clip();for(let r=0;r<20;r++)drawCodeRow(ctx,st,r+300,(r<10?h-H/2:H/2+(H/2-h))+r*54,54,.35);ctx.restore();
  rect(ctx,0,h-8,W,8,C.c1);rect(ctx,0,H-h,W,8,C.c2);}
mergeConflict.hud=(ctx,st)=>{if(st.tv<=0)return;ctx.globalAlpha=st.tv*.75;ctx.fillStyle=st.c.text;ctx.font='500 30px "JetBrains Mono", monospace';ctx.textAlign='left';
  ctx.fillText('<<<<<<< HEAD',60,60);ctx.fillText('>>>>>>> feature/next-segment',60,H-36);ctx.globalAlpha=1;};
function commitGraph(ctx,st){const C=st.c,n=6,lw=W/n,pal=[C.c1,C.c2,C.c3];if(st.a<=0)return;
  for(let i=0;i<n;i++){const cx=i*lw+lw/2,col=pal[i%3];let len=H+40,wd;
    if(st.b>0)wd=(lw+2)*(1-ease.in(stag(st.b,i,n,.5)));else{const g=stag(st.a,i,n,.4);len=ease.out(seg(g,0,.5))*(H+40);wd=lerp(14,lw+2,ease.io(seg(g,.45,1)));}
    if(wd<=0||len<=0)continue;if(wd>16)rect(ctx,cx-wd/2,-10,wd,len,C.bg);if(wd>8){rect(ctx,cx-7,-10,14,len,col);
      for(let y=90;y<len-10;y+=180){ctx.beginPath();ctx.arc(cx,y,22,0,TAU);ctx.fillStyle=C.bg;ctx.fill();ctx.lineWidth=7;ctx.strokeStyle=col;ctx.stroke();}}}}

/* production */
function storyboard(ctx,st){const C=st.c,fw=W/3,fh=H/2,line=mix(C.bg,C.text,.3);if(st.a<=0)return;
  for(let i=0;i<6;i++){const c=i%3,r=Math.floor(i/3),e=st.b>0?1-ease.in(stag(st.b,i,6,.5)):ease.back(stag(st.a,i,6,.5));if(e<=0)continue;
    ctx.save();ctx.translate(c*fw+fw/2,r*fh+fh/2);ctx.scale(e,e);ctx.rotate((1-Math.min(1,e))*(i%2?.08:-.08));rect(ctx,-fw/2-.5,-fh/2-.5,fw+1,fh+1,C.bg);
    ctx.strokeStyle=line;ctx.lineWidth=6;ctx.strokeRect(-fw/2+28,-fh/2+28,fw-56,fh-56);ctx.lineWidth=4;ctx.globalAlpha=.3;
    ctx.beginPath();ctx.moveTo(-fw/2+28,fh*.16);ctx.lineTo(fw/2-28,fh*.12);ctx.stroke();ctx.beginPath();ctx.arc((i%2?-1:1)*fw*.16,-fh*.04,40,0,TAU);ctx.moveTo((i%2?-1:1)*fw*.16,-fh*.04+40);ctx.lineTo((i%2?-1:1)*fw*.16,fh*.12);ctx.stroke();ctx.globalAlpha=1;ctx.restore();}}
storyboard.hud=(ctx,st)=>{if(st.tv<=0)return;ctx.globalAlpha=st.tv*.6;ctx.fillStyle=st.c.text;ctx.font='700 26px "Courier Prime", "Courier New", monospace';ctx.textAlign='left';
  ['1A','1B','1C','2A','2B','2C'].forEach((s,i)=>ctx.fillText(s,(i%3)*W/3+44,Math.floor(i/3)*H/2+70));ctx.globalAlpha=1;};
function lowerThird(ctx,st){const C=st.c,by=H*.7,bh=150;if(st.a<=0)return;
  if(st.b>0){const k=ease.io(seg(st.b,0,.5)),top=lerp(-2,by,k),bot=lerp(H+2,by+bh,k),x0=W*ease.io(seg(st.b,.5,1));if(x0>=W)return;rect(ctx,x0,top,W-x0+12,bot-top,C.bg);rect(ctx,x0,top,W-x0+12,8,C.c1);return;}
  const w=(W+20)*ease.out(seg(st.a,0,.45));rect(ctx,-10,by-10,(W+30)*ease.out(seg(st.a,0,.3)),bh+20,C.c1);
  const ex=ease.io(seg(st.a,.4,1)),top=lerp(by,-2,ex),bot=lerp(by+bh,H+2,ex);rect(ctx,-10,top,w,bot-top,C.bg);if(ex<1)rect(ctx,-10,top,w,8,C.c1);}

/* theatre */
function scrimFade(ctx,st){const C=st.c;if(st.a<=0)return;const al=st.b>0?1-ease.io(seg(st.b,0,.85)):ease.io(st.a);if(al>0){ctx.globalAlpha=al;velvet(ctx,{c1:mix(C.c1,C.bg,.3),c2:C.c2,c3:C.c3},-10,W+10,-10,H+10,90);
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(255,230,180,.18)');g.addColorStop(1,'rgba(0,0,0,.35)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;}valance(ctx,C,valY(st));}
function safetyCurtain(ctx,st){const C=st.c;if(st.a<=0)return;const yb=st.b>0?lerp(H+10,-30,ease.in(st.b)):lerp(-30,H+10,ease.out(st.a));if(yb<=0)return;const y0=yb-H-20,base=mix(C.bg,'#6d6a64',.55);
  rect(ctx,-10,y0,W+20,H+20,base);ctx.fillStyle=mix(base,'#000000',.25);for(let x=0;x<W;x+=240)ctx.fillRect(x,y0,5,H+20);for(let y=y0+180;y<yb;y+=180)ctx.fillRect(0,y,W,5);
  ctx.fillStyle=mix(base,'#ffffff',.25);for(let x=0;x<=W;x+=240)for(let y=y0+20;y<yb-10;y+=40){ctx.beginPath();ctx.arc(x+16,y,4,0,TAU);ctx.fill();}
  ctx.strokeStyle=C.c3;ctx.lineWidth=10;ctx.beginPath();ctx.ellipse(W/2,y0+20+H/2,700,340,0,0,TAU);ctx.stroke();ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(W/2,y0+20+H/2,730,370,0,0,TAU);ctx.stroke();
  rect(ctx,-10,yb-26,W+20,26,mix(base,'#000000',.45));}
function tiebackClose(ctx,st){const C=st.c,M=W/2+40;if(st.a<=0)return;let t,b;
  if(st.b>0){b=lerp(M,0,ease.io(seg(st.b,0,.7)));t=lerp(M,0,ease.io(seg(st.b,.3,1)));}else{t=lerp(0,M,ease.io(seg(st.a,0,.7)));b=lerp(0,M,ease.io(seg(st.a,.3,1)));}
  const side=(pts,x0,x1,edge)=>{ctx.save();ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.clip();curtain(ctx,C,x0,x1,-10,H,edge);ctx.restore();};
  if(t>0||b>0){side([[-10,-10],[t,-10],[(t+b)/2+((t-b)*.15),H*.55],[b,H+10],[-10,H+10]],-10,M,'right');side([[W+10,-10],[W-t,-10],[W-(t+b)/2-((t-b)*.15),H*.55],[W-b,H+10],[W+10,H+10]],W-M,W+10,'left');
    if(Math.abs(t-b)>20){[[(t+b)/2+((t-b)*.15),1],[W-(t+b)/2-((t-b)*.15),-1]].forEach(([x])=>{ctx.fillStyle=C.c3;ctx.beginPath();ctx.ellipse(x,H*.55,16,30,0,0,TAU);ctx.fill();});}}
  valance(ctx,C,valY(st));}
function followSpot(ctx,st){const C=st.c,lit={c1:mix(C.c1,'#ffffff',.18),c2:C.c1};if(st.a<=0)return;
  if(st.b>0){const rh=ease.io(st.b)*1140;if(rh>=1140)return;ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);if(rh>0)circlePath(ctx,W/2,H/2,rh);ctx.clip('evenodd');velvet(ctx,lit,-10,W+10,-10,H+10,120);ctx.restore();return;}
  const m=ease.out(seg(st.a,0,.6)),cx=lerp(W*.12,W/2,m),cy=lerp(H*.74,H/2,m),r=lerp(110,cMaxDAt(cx,cy)*1.02,ease.in(seg(st.a,.35,1)))*Math.min(1,st.a/.05);
  ctx.save();ctx.beginPath();circlePath(ctx,cx,cy,r);ctx.clip();velvet(ctx,lit,-10,W+10,-10,H+10,120);
  const g=ctx.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,'rgba(255,240,200,.3)');g.addColorStop(.8,'rgba(255,240,200,0)');g.addColorStop(1,'rgba(0,0,0,.4)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.restore();}

/* variety */
function confettiCannon(ctx,st){const C=st.c,o=[W/2,H+20];iris(ctx,st,[C.c1,C.c2,C.bg],circlePath,o,o,1480,.13);const pal=[C.c1,C.c2,C.c3,C.text],p=seg(st.a,0,.8);
  if(p<=0||p>=1||st.b>0)return;const t=p*1.3;
  for(const side of [-1,1])for(let k=0;k<60;k++){const s=10000+k+(side>0?100:0),th=(50+st.rnd(s)*32)*Math.PI/180,sp=1100+st.rnd(s+1)*900,vx=Math.cos(th)*sp*(side<0?1:-1),vy=-Math.sin(th)*sp;
    const x=(side<0?0:W)+vx*t,y=H+vy*t+1000*t*t;ctx.save();ctx.translate(x,y);ctx.rotate(t*9+k);ctx.globalAlpha=1-p*p*p;ctx.fillStyle=pal[k%4];ctx.fillRect(-14,-7,28,14);ctx.restore();}ctx.globalAlpha=1;}
function prizeWheel(ctx,st){const C=st.c,n=16,R=1250;if(st.a<=0)return;const spin=st.b>0?TAU*3+ease.out(st.b)*TAU:ease.out(st.a)*TAU*3;let ring;ctx.save();
  if(st.b>0){const rh=ease.io(st.b)*1150;if(rh>=1150){ctx.restore();return;}ctx.beginPath();ctx.rect(0,0,W,H);if(rh>0)circlePath(ctx,W/2,H/2,rh);ctx.clip('evenodd');ring=rh+40;}
  else{const rr=ease.io(st.a)*R;ctx.beginPath();circlePath(ctx,W/2,H/2,rr);ctx.clip();ring=rr-40;}
  const pal=[C.c1,C.c2,C.c3,mix(C.c1,C.bg,.45)];rect(ctx,0,0,W,H,pal[3]);for(let k=0;k<n;k++){if(k%4===3)continue;const a=spin+k*TAU/n;ctx.beginPath();ctx.moveTo(W/2,H/2);ctx.arc(W/2,H/2,R+400,a,a+TAU/n);ctx.closePath();ctx.fillStyle=pal[k%4];ctx.fill();}
  ctx.strokeStyle=C.bg;ctx.lineWidth=8;for(let k=0;k<n;k++){const a=spin+k*TAU/n;ctx.beginPath();ctx.moveTo(W/2,H/2);ctx.lineTo(W/2+Math.cos(a)*2000,H/2+Math.sin(a)*2000);ctx.stroke();}
  ctx.fillStyle=C.bg;ctx.beginPath();ctx.arc(W/2,H/2,110,0,TAU);ctx.fill();ctx.strokeStyle=C.c3;ctx.lineWidth=12;ctx.stroke();ctx.restore();
  if(ring>30&&ring<1060)bulbRing(ctx,W/2,H/2,ring,st,C);}

/* register: 4 per look */
EQ.push('hypotrochoid, R = 5, r = 3','Σ f(xᵢ) Δx','e^(iθ) = cos θ + i sin θ','{3, 6}');
[
 ['news',[['Light Sweep',lightSweep],['Ticker Bands',EV({mode:'stripes',motion:'wipe',alt:true,density:.4,stagger:.25,layers:2,ease:'snappy',order:'tb',lag:.1})],
          ['Box Zoom',EV({mode:'single',shape:'rect',layers:3,lag:.1,outline:'all',outlineW:8})],['Tile Flip',EV({mode:'grid',shape:'rect',motion:'flip',dir:'left',density:.4,order:'diag',stagger:.6,layers:2,outline:'base',outlineW:3})]]],
 ['abstract',[['Shatter',EV({mode:'grid',shape:'tri',motion:'scatter',density:.5,order:'random',stagger:.5,layers:1,coloring:'random',spin:90})],
          ['Wave Field',EV({mode:'stripes',motion:'expand',bend:1,uneven:.5,tilt:-20,density:.5,coloring:'gradient',layers:2,stagger:.6,order:'lr'})],
          ['Quad Bloom',EV({mode:'single',shape:'circle',copies:4,ox:.2,oy:.25,layers:3,lag:.1,coloring:'alternate'})],
          ['Bar Code',EV({mode:'stripes',motion:'wipe',dir:'top',uneven:1,density:.85,order:'random',stagger:.7,layers:1,ease:'snappy'})]]],
 ['playful',[['Balloon Rise',balloonRise],['Sticker Slap',stickerSlap],['Gumball Pop',EV({mode:'grid',shape:'circle',motion:'grow',ease:'bouncy',coloring:'random',density:.5,order:'random',stagger:.7,layers:1})],
          ['Wiggle Wipe',EV({mode:'stripes',motion:'wipe',edge:'wave',bend:.8,alt:true,density:.3,layers:2,stagger:.3})]]],
 ['bit',[['Dither Fade',ditherFade],['Spiral Blocks',spiralBlocks],['Raster Draw',rasterDraw],['Diamond Pixels',diamondPixels]]],
 ['cs',[['Binary Flip',binaryFlip],['Call Stack',callStack],['Packet Swarm',EV({mode:'grid',shape:'rect',motion:'slide',dir:'left',order:'random',density:.7,ease:'snappy',stagger:.7,layers:2,texture:'scan'})],
          ['Shader Pass',EV({mode:'grid',shape:'diamond',motion:'grow',order:'diag',coloring:'gradient',density:.55,stagger:.6,layers:2})]]],
 ['math',[['Spirograph',spirograph],['Riemann Sum',riemann],['Unit Circle',unitCircle],['Triangle Tessellation',EV({mode:'grid',shape:'tri',motion:'grow',order:'center',coloring:'alternate',density:.45,stagger:.6,layers:2,outline:'base',outlineW:3})]]],
 ['game',[['Health Bars',healthBars],['Hazard Wipe',hazardWipe],['Warp Portal',EV({mode:'grid',shape:'hex',motion:'swirl',order:'center',density:.55,stagger:.5,layers:2,coloring:'gradient'})],
          ['Respawn Scatter',EV({mode:'grid',shape:'rect',motion:'scatter',ease:'snappy',density:.6,order:'center',stagger:.5,layers:2,outline:'base',outlineW:3})]]],
 ['code',[['Split Panes',splitPanes],['Merge Conflict',mergeConflict],['Commit Graph',commitGraph],['List Expand',EV({mode:'stripes',motion:'expand',dir:'top',density:.75,order:'tb',stagger:.75,layers:1,ease:'snappy',outline:'base',outlineW:2})]]],
 ['prod',[['Storyboard',storyboard],['Lower Third',lowerThird],['Dolly Zoom',EV({mode:'single',shape:'rect',layers:3,lag:.12,zoom:.15,shadow:.6})],['Tally Iris',EV({mode:'single',shape:'circle',ox:.9,oy:.12,layers:2,lag:.12,shadow:.5})]]],
 ['theatre',[['Scrim Fade',scrimFade],['Safety Curtain',safetyCurtain],['Tieback Close',tiebackClose],['Follow Spot',followSpot]]],
 ['variety',[['Confetti Cannon',confettiCannon],['Prize Wheel',prizeWheel],['Card Flip',EV({mode:'grid',shape:'rect',motion:'flip',dir:'left',density:.12,order:'lr',stagger:.6,layers:2,outline:'all',outlineW:10,round:.6,gap:.2})],
          ['Ribbon Sweep',EV({mode:'stripes',motion:'wipe',tilt:-30,edge:'point',alt:true,density:.25,layers:3,lag:.1,stagger:.3})]]]
].forEach(([id,list])=>{const th=THEMES.find(t=>t.id===id);list.forEach(([name,draw])=>th.variants.push({name,draw,hud:draw.hud}));});
(()=>{const th=THEMES.find(t=>t.custom);[
  {name:'Hex Swirl',p:{mode:'grid',shape:'hex',motion:'swirl',order:'center',density:.5,stagger:.55,layers:2,coloring:'gradient',outline:'base',outlineW:3,textStyle:6}},
  {name:'Scatter Squares',p:{mode:'grid',shape:'rect',motion:'scatter',density:.55,order:'random',stagger:.6,layers:2,coloring:'random',round:.7,shadow:.4,textStyle:1}},
  {name:'Quad Circles',p:{mode:'single',shape:'circle',copies:4,ox:.18,oy:.22,layers:3,lag:.1,coloring:'alternate',outline:'all',outlineW:6,textStyle:11-9}},
  {name:'Bent Ribbons',p:{mode:'stripes',motion:'wipe',tilt:-25,bend:.8,edge:'round',alt:true,density:.22,layers:3,lag:.1,stagger:.35,shadow:.6,textStyle:10}}
 ].forEach(o=>{const p=Object.assign({},CDEF,o.p);CUSTOM_PRESETS.push({name:o.name,p});th.variants.push({name:o.name,draw:customDraw,preset:p});});})();

/* three extra palettes per look (6 each) */
const EXTRA_PALETTES={"news": [{"name": "Breaking Orange", "bg": "#141414", "c1": "#ff6a13", "c2": "#2b2b2b", "c3": "#ffffff", "text": "#ffffff"}, {"name": "Weather Teal", "bg": "#0b2e3a", "c1": "#1fb5ad", "c2": "#f2c14e", "c3": "#e8f6f5", "text": "#ffffff"}, {"name": "Sports Night", "bg": "#0a0a0a", "c1": "#00a3ff", "c2": "#ffd400", "c3": "#e10600", "text": "#ffffff"}], "abstract": [{"name": "Bauhaus", "bg": "#1b1b1b", "c1": "#e63b2e", "c2": "#f4c20d", "c3": "#1c5fd6", "text": "#fdfaf2"}, {"name": "Pastel Haze", "bg": "#2d2a4a", "c1": "#ffb3c6", "c2": "#a0e7e5", "c3": "#fbe7a1", "text": "#ffffff"}, {"name": "Ultraviolet", "bg": "#0b0221", "c1": "#7b2ff7", "c2": "#f107a3", "c3": "#00f0ff", "text": "#ffffff"}], "playful": [{"name": "Ocean Pop", "bg": "#00b4d8", "c1": "#ffe66d", "c2": "#ff6b6b", "c3": "#023e8a", "text": "#ffffff"}, {"name": "Lime Fizz", "bg": "#8ac926", "c1": "#ff006e", "c2": "#3a0ca3", "c3": "#ffbe0b", "text": "#ffffff"}, {"name": "Grape Soda", "bg": "#7209b7", "c1": "#f72585", "c2": "#4cc9f0", "c3": "#ffd60a", "text": "#ffffff"}], "bit": [{"name": "Lava Cave", "bg": "#1a0a0a", "c1": "#ff4d00", "c2": "#ffb000", "c3": "#fff1a8", "text": "#ffffff"}, {"name": "Ice Level", "bg": "#0b1e3f", "c1": "#5ad1ff", "c2": "#ffffff", "c3": "#a07dff", "text": "#ffffff"}, {"name": "Mono LCD", "bg": "#c7cfa2", "c1": "#5b6b3a", "c2": "#2e3820", "c3": "#8b9a5b", "text": "#1f2614"}], "cs": [{"name": "Amber Terminal", "bg": "#120a00", "c1": "#ffb000", "c2": "#a36a00", "c3": "#ffe0a3", "text": "#fff3db"}, {"name": "Mainframe", "bg": "#e8e8e0", "c1": "#0044cc", "c2": "#cc2200", "c3": "#333333", "text": "#111111"}, {"name": "Synthwave", "bg": "#1a0b2e", "c1": "#ff2a6d", "c2": "#05d9e8", "c3": "#d1f7ff", "text": "#ffffff"}], "math": [{"name": "Drafting Table", "bg": "#123a6b", "c1": "#e8f1ff", "c2": "#ffd166", "c3": "#7ab8ff", "text": "#ffffff"}, {"name": "Ink and Paper", "bg": "#fbfaf5", "c1": "#111111", "c2": "#c1121f", "c3": "#6c757d", "text": "#111111"}, {"name": "Fibonacci Sunset", "bg": "#2b1338", "c1": "#f9844a", "c2": "#f9c74f", "c3": "#90be6d", "text": "#ffffff"}], "game": [{"name": "Lava Boss", "bg": "#1c0303", "c1": "#ff3d00", "c2": "#ffc400", "c3": "#ff8a65", "text": "#ffffff"}, {"name": "Retro Cartridge", "bg": "#2f2f2f", "c1": "#e03c31", "c2": "#9fa3a9", "c3": "#ffd23f", "text": "#ffffff"}, {"name": "Toxic", "bg": "#071a0b", "c1": "#39ff14", "c2": "#b000ff", "c3": "#f0ff00", "text": "#ffffff"}], "code": [{"name": "Oceanic", "bg": "#0f1c2e", "c1": "#c792ea", "c2": "#c3e88d", "c3": "#82aaff", "text": "#eeffff"}, {"name": "Mono Green", "bg": "#0c0c0c", "c1": "#00ff7f", "c2": "#9e9e9e", "c3": "#00c3ff", "text": "#e0e0e0"}, {"name": "High Contrast", "bg": "#000000", "c1": "#ffff00", "c2": "#00ffff", "c3": "#ff00ff", "text": "#ffffff"}], "prod": [{"name": "Daylight", "bg": "#e9e6df", "c1": "#d62828", "c2": "#9a9a9a", "c3": "#003049", "text": "#111111"}, {"name": "Noir", "bg": "#050505", "c1": "#bfbfbf", "c2": "#222222", "c3": "#ffffff", "text": "#ffffff"}, {"name": "Teal and Orange", "bg": "#0f2d33", "c1": "#ff8c42", "c2": "#2a6f77", "c3": "#ffd8a8", "text": "#ffffff"}], "theatre": [{"name": "Black Box", "bg": "#0b0b0b", "c1": "#2c2c2c", "c2": "#121212", "c3": "#c0c0c0", "text": "#f2f2f2"}, {"name": "Rose Gold", "bg": "#2b0f17", "c1": "#a8475a", "c2": "#5c1e2b", "c3": "#e6b8a2", "text": "#fbeee6"}, {"name": "Amethyst", "bg": "#1d0b2e", "c1": "#6a2c91", "c2": "#34154a", "c3": "#e0c068", "text": "#f4ead5"}], "variety": [{"name": "Neon Lounge", "bg": "#0d0221", "c1": "#ff2079", "c2": "#0abdc6", "c3": "#fff700", "text": "#ffffff"}, {"name": "Circus Tent", "bg": "#3d0a0a", "c1": "#d00000", "c2": "#003f88", "c3": "#ffba08", "text": "#ffffff"}, {"name": "Golden Age", "bg": "#1a1410", "c1": "#a4161a", "c2": "#3e5641", "c3": "#f4d58d", "text": "#fff7e6"}], "custom": [{"name": "Mint", "bg": "#0b3d2e", "c1": "#64dfdf", "c2": "#ffd166", "c3": "#ef476f", "text": "#ffffff"}, {"name": "Sunset", "bg": "#2d0b3a", "c1": "#ff7b54", "c2": "#ffb26b", "c3": "#ffd56b", "text": "#ffffff"}, {"name": "Concrete", "bg": "#2a2a2a", "c1": "#f5f5f5", "c2": "#8a8a8a", "c3": "#ff3b30", "text": "#ffffff"}]};
THEMES.forEach(t=>{(EXTRA_PALETTES[t.id]||[]).forEach(p=>t.presets.push(p));});

/* =========================================================
   STATE + RENDER
   ========================================================= */
const FPS=[23.976,24,25,29.97,30,50,59.94,60];
function fpsLabel(f){return f===23.976?'23.98':String(f);}
function defaults(){const th=THEMES[0],p=th.presets[0];return Object.assign({theme:0,variant:0,preset:0,colors:{bg:p.bg,c1:p.c1,c2:p.c2,c3:p.c3,text:p.text},
  head:th.sample.head,sub:th.sample.sub,tag:th.sample.tag,showHead:true,showSub:true,showTag:true,size:1,subSize:1,
  fps:59.94,frames:150,cut:75,hold:20,dur25:true,mirror:false,seed:7,res:'3840x2160',prefix:'stinger',bgMode:'sources',textEdited:false},th.fonts);}

function cutWindow(s){const N=s.frames-1,c=s.cut/N,h=s.hold/N;const cIn=clamp(c-h/2,.1,.85),cOut=clamp(c+h/2,cIn+.0001,.92);
  return {cIn,cOut,first:Math.ceil(cIn*N-1e-9),last:Math.floor(cOut*N+1e-9)};}
function makeState(frame,s){const N=s.frames,th=THEMES[s.theme];let f=frame;if(th.quant&&f<N-1)f=Math.floor(f/2)*2;
  const t=f/(N-1),{cIn,cOut}=cutWindow(s),tr=frame/(N-1);let a=seg(tr,0,cIn),b=seg(tr,cOut,1);if(th.quant){const nI=Math.max(1,Math.round(cIn*(N-1)/2)),nO=Math.max(1,Math.round((1-cOut)*(N-1)/2));a=Math.floor(a*nI+1e-9)/nI;b=Math.floor(b*nO+1e-9)/nO;}const tIn=ease.out(seg(a,.55,1)),tOut=ease.in(seg(b,0,.5));
  const mirror=!!s.mirror,seed=s.seed|0;
  return {P:cFix(s.custom||(th.custom?th.variants[s.variant]&&th.variants[s.variant].preset:null)),t,a,b,frame:f,N,c:s.colors,seed,variant:s.variant,fps:s.fps,mirror,tIn,tOut,tv:tIn*(1-tOut),
    rnd:i=>rnd(i,seed),
    ftext:(ctx,str,x,y)=>{if(mirror){ctx.save();ctx.translate(x,y);ctx.scale(-1,1);ctx.fillText(str,0,0);ctx.restore();}else ctx.fillText(str,x,y);},
    T:{head:s.upper?(s.head||'').toUpperCase():(s.head||''),sub:s.sub||'',tag:s.tag||'',showHead:s.showHead,showSub:s.showSub,showTag:s.showTag,
       fontHead:s.fontHead,wHead:s.wHead,fontSub:s.fontSub,wSub:s.wSub,size:+s.size,subSize:+s.subSize,track:+s.track,italicSub:!!s.italicSub}};}
function renderStinger(ctx,scale,frame,s){const cv=ctx.canvas;ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,cv.width,cv.height);
  ctx.setTransform(scale,0,0,scale,0,0);const st=makeState(frame,s),th=THEMES[s.theme],v=th.variants[s.variant]||th.variants[0];
  ctx.save();if(st.mirror){ctx.translate(W,0);ctx.scale(-1,1);}v.draw(ctx,st);ctx.restore();
  if(v.hud){ctx.save();v.hud(ctx,st);ctx.restore();}
  ctx.save();ctx.textBaseline='alphabetic';th.text(ctx,st);ctx.restore();
  if(th.post){ctx.save();th.post(ctx,st);ctx.restore();}
  ctx.setTransform(1,0,0,1,0,0);}

window.Stinger50 = { W, H, FPS, THEMES, defaults, cutWindow, renderStinger };
})();
