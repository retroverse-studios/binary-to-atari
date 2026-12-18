// The page: wires the controls to the reading, drawing and sound code.
import { PALETTES, OPS } from './tables.js';
const SAMPLE = SAMPLE_B64;   // the made-up sample cart, put in by the build
const LEN={imp:1,imm:2,zp:2,zpx:2,zpy:2,izx:2,izy:2,rel:2,abs:3,abx:3,aby:3,ind:3};
const TIA=['VSYNC','VBLANK','WSYNC','RSYNC','NUSIZ0','NUSIZ1','COLUP0','COLUP1','COLUPF','COLUBK','CTRLPF','REFP0','REFP1','PF0','PF1','PF2','RESP0','RESP1','RESM0','RESM1','RESBL','AUDC0','AUDC1','AUDF0','AUDF1','AUDV0','AUDV1','GRP0','GRP1','ENAM0','ENAM1','ENABL','HMP0','HMP1','HMM0','HMM1','HMBL','VDELP0','VDELP1','VDELBL','RESMP0','RESMP1','HMOVE','HMCLR','CXCLR'];
const pals=PALETTES;
const TVS={ntsc:{fps:60,lines:262,vis:192},pal:{fps:50,lines:312,vis:228}};

const $=id=>document.getElementById(id);
const hex=(v,n=2)=>v.toString(16).toUpperCase().padStart(n,'0');
const radio=n=>document.querySelector(`input[name=${n}]:checked`).value;

// ---------- state ----------
const S={bytes:new Uint8Array(0),name:'',pieces:[],unused:null,ins:null,byteIns:null,look:null,tl:null,audio:null,startByte:0,hoverByte:-1,playByte:-1,isSample:false};

// ---------- loading ----------
function load(u8,name,isSample){
  stop();
  const cut=u8.length>65536;
  const b=cut?u8.slice(0,65536):u8;
  S.bytes=b;S.name=name;S.isSample=!!isSample;S.startByte=0;S.hoverByte=-1;
  const ps=b.length<=2048?2048:4096;S.pieces=[];
  for(let o=0;o<b.length;o+=ps){const len=Math.min(ps,b.length-o);const p={off:o,len,size:ps,base:ps===2048?0xF800:0xF000};if(len===ps){p.reset=b[o+ps-4]|b[o+ps-3]<<8}S.pieces.push(p)}
  // unused runs of 16+
  const un=new Uint8Array(b.length);let i=0;
  while(i<b.length){let j=i;while(j<b.length&&b[j]===b[i])j++;if(j-i>=16)un.fill(1,i,j);i=j}
  S.unused=un;
  decode();
  const kinds={2048:'2K cartridge size',4096:'4K cartridge size',8192:'8K (two 4K banks)',16384:'16K (four banks)',32768:'32K (eight banks)',65536:'64K (sixteen 4K pieces)'};
  $('fname').textContent=name;
  $('fmeta').textContent=`${b.length.toLocaleString()} bytes · ${kinds[b.length]||'not a cartridge size: raw bytes'}${cut?' · cut to the first 64 KB':''}`;
  $('sampleNote').textContent=isSample?'Made-up sample: a short 6502 program with sprite, colour and tune tables. Not a real game.':'';
  pieces();
  render();buildTimeline();
}
function decode(){
  const b=S.bytes,n=b.length,off=[],len=[],op=[];const bi=new Int32Array(n).fill(-1);
  for(const p of S.pieces){let i=p.off,end=p.off+p.len;while(i<end){const o=b[i];let l=LEN[OPS[o][1]];if(i+l>end)l=end-i;const k=off.length;off.push(i);len.push(l);op.push(o);for(let j=0;j<l;j++)bi[i+j]=k;i+=l}}
  S.ins={off:Int32Array.from(off),len:Int8Array.from(len),op:Uint8Array.from(op)};S.byteIns=bi;
}
function pieceOf(i){return S.pieces[Math.min(S.pieces.length-1,Math.floor(i/(S.pieces[0]?.size||4096)))]}
function addr(i){const p=pieceOf(i);return p.base+(i-p.off)}
function operand(k){const b=S.bytes,i=S.ins.off[k],l=S.ins.len[k];return l===2?b[i+1]:l===3?b[i+1]|b[i+2]<<8:-1}
function fmt(k){
  const o=S.ins.op[k],[m,md]=OPS[o],l=S.ins.len[k],v=operand(k),i=S.ins.off[k];
  if(l<LEN[md])return{t:'.byte $'+hex(o),c:''};
  let t=m,c='';
  const tiaW=a=>{if(a<0x80&&(a&0x3f)<TIA.length&&/ST|SAX/.test(m))c=TIA[a&0x3f]};
  switch(md){
    case'imm':t+=' #$'+hex(v);break;
    case'zp':t+=' $'+hex(v);tiaW(v);break;
    case'zpx':t+=' $'+hex(v)+',X';tiaW(v);break;
    case'zpy':t+=' $'+hex(v)+',Y';break;
    case'izx':t+=' ($'+hex(v)+',X)';break;
    case'izy':t+=' ($'+hex(v)+'),Y';break;
    case'rel':{const tg=(addr(i)+2+((v<<24)>>24))&0xffff;t+=' $'+hex(tg,4);break}
    case'abs':t+=' $'+hex(v,4);if(!(v&0x1080))tiaW(v&0x3f);break;
    case'abx':t+=' $'+hex(v,4)+',X';break;
    case'aby':t+=' $'+hex(v,4)+',Y';break;
    case'ind':t+=' ($'+hex(v,4)+')';break;
  }
  return{t,c};
}
function pieces(){
  $('pieces').innerHTML=S.pieces.map((p,k)=>{
    let un=0;for(let i=p.off;i<p.off+p.len;i++)un+=S.unused[i];
    const r=p.reset===undefined?'<span class="no">short piece</span>':(p.reset&0x1000)?`<span class="ok">$${hex(p.reset,4)} plausible</span>`:`<span class="no">$${hex(p.reset,4)} not a cart start</span>`;
    return `<tr><td>${k}</td><td class="mono">$${hex(p.base,4)} · ${p.len} B</td><td class="mono">${r}</td><td>${Math.round(un*100/p.len)}%</td></tr>`}).join('');
}

// ---------- look ----------
function rot(n,x,y,rx,ry){if(!ry){if(rx){x=n-1-x;y=n-1-y}return[y,x]}return[x,y]}
function d2xy(n,d){let x=0,y=0,t=d;for(let s=1;s<n;s*=2){const rx=1&(t>>1),ry=1&(t^rx);[x,y]=rot(s,x,y,rx,ry);x+=s*rx;y+=s*ry;t>>=2}return[x,y]}
function arrange(ws,hs,gap,budget){
  // place pieces left to right in rows within a width budget
  const pos=[];let x=0,y=0,rowH=0,W=0;
  ws.forEach((w,k)=>{if(x>0&&x+w>budget){x=0;y+=rowH+gap;rowH=0}pos.push([x,y]);x+=w+gap;rowH=Math.max(rowH,hs[k]);W=Math.max(W,x-gap)});
  return{pos,W,H:y+rowH};
}
function applyView(){
  const w=radio('view')==='watch',mode=radio('look');
  ['cm','ss','tv'].forEach(m=>$('opt-'+m).hidden=w||m!==mode);
  $('lookModes').hidden=w;$('opt-watch').hidden=!w;$('scr').hidden=w;$('wv').hidden=!w;$('hover').hidden=w;$('watchHint').hidden=!w;
  return w;
}
const nowByte=()=>S.audio&&S.playByte>=0?S.playByte:S.startByte;
function render(){
  if(applyView()){drawWatch(nowByte());return}
  const mode=radio('look');
  const pal=pals[radio('tv')].u32,b=S.bytes,n=b.length;
  let L;
  if(!n){L={w:1,h:1,px:new Uint32Array(1),c2b:new Int32Array(1).fill(-1),rect:new Float32Array(0),sx:1}}
  else if(mode==='cm'){
    const hil=$('cmLayout').value==='hil';
    const lay=S.pieces.map(p=>{if(!hil)return{w:64,h:Math.ceil(p.len/64),f:i=>[i%64,Math.floor(i/64)]};let s=1;while(s*2*s*2<=p.len)s*=2;const bl=s*s,nb=Math.ceil(p.len/bl);return{w:s,h:s*nb,f:i=>{const[x,y]=d2xy(s,i%bl);return[x,y+s*Math.floor(i/bl)]}}});
    const cols=S.pieces.length<=4?S.pieces.length:S.pieces.length<=8?4:8;
    const A=arrange(lay.map(l=>l.w),lay.map(l=>l.h),2,lay[0].w*cols+2*(cols-1));
    L=alloc(A.W,A.H,1);
    S.pieces.forEach((p,k)=>{const[ox,oy]=A.pos[k];for(let i=0;i<p.len;i++){const[x,y]=lay[k].f(i),g=p.off+i;put(L,ox+x,oy+y,pal[b[g]>>1],g);rect(L,g,ox+x,oy+y,1,1)}});
  }else if(mode==='ss'){
    const H=+$('ssH').value,flip=$('ssFlip').checked,bw=$('ssWide').checked?2:1,fg=pal[+$('ssCol').value],dim=0xff1a1410,bg=0xff000000;
    $('ssSw').style.background=`rgb(${pals[radio('tv')].rgb[+$('ssCol').value]})`;
    const cw=8*bw,gap=2,lay=S.pieces.map(p=>{const nc=Math.ceil(p.len/H);return{nc,w:nc*(cw+gap)-gap,h:H}});
    const A=arrange(lay.map(l=>l.w),lay.map(l=>l.h),10,Math.max(lay[0].w,1100));
    L=alloc(A.W,A.H,1);L.px.fill(0xff0b0908);
    S.pieces.forEach((p,k)=>{const[ox,oy]=A.pos[k];for(let i=0;i<p.len;i++){const c=Math.floor(i/H);let r=i%H;if(flip){const colLen=Math.min(H,p.len-c*H);r=colLen-1-r}const g=p.off+i,v=b[g],x0=ox+c*(cw+gap),y=oy+r,u=S.unused[g];for(let bit=0;bit<8;bit++){const on=v&(0x80>>bit);for(let q=0;q<bw;q++)put(L,x0+bit*bw+q,y,on?(u?dim|0x404040:fg):bg,g)}rect(L,g,x0,y,cw,1)}});
  }else{
    const tv=TVS[radio('tv')],H=tv.vis,bpl=$('tvBg').checked?1:5,bpf=bpl*H,K=Math.max(1,Math.ceil(n/bpf)),mir=$('tvMir').checked;
    const fr=$('tvF');fr.max=K-1;if(+fr.value>K-1)fr.value=K-1;const f=+fr.value;$('tvFn').textContent=`${f+1} of ${K}`;
    L=alloc(160,H,2);L.tv={bpl,bpf,H};const st=f*bpf;
    for(let y=0;y<H;y++){const base=st+y*bpl;if(base>=n){for(let x=0;x<160;x++)put(L,x,y,0xff000000,-1);continue}
      const bg=pal[b[base]>>1];
      if(bpl===1){for(let x=0;x<160;x++)put(L,x,y,bg,base);continue}
      const pf=pal[(b[base+1]??0)>>1],p0=b[base+2]??0,p1=b[base+3]??0,p2=b[base+4]??0;
      for(let x=0;x<160;x++){const blk=x>>2;let j=blk<20?blk:(mir?39-blk:blk-20);let on,src;
        if(j<4){on=p0&(0x10<<j);src=base+2}else if(j<12){on=p1&(0x80>>(j-4));src=base+3}else{on=p2&(1<<(j-12));src=base+4}
        put(L,x,y,on?pf:bg,on?Math.min(src,n-1):base)}}
  }
  S.look=L;
  const cv=$('cv');cv.width=L.w;cv.height=L.h;cv.style.aspectRatio=`${L.w*L.sx}/${L.h}`;
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(L.px.buffer),L.w,L.h),0,0);
  sizeOvl();drawOvl();
}
function alloc(w,h,sx){return{w,h,sx,px:new Uint32Array(w*h).fill(0xff000000),c2b:new Int32Array(w*h).fill(-1),rect:new Float32Array(S.bytes.length*4).fill(-1)}}
function put(L,x,y,c,g){const k=y*L.w+x;L.px[k]=c;L.c2b[k]=g}
function rect(L,g,x,y,w,h){L.rect.set([x,y,w,h],g*4)}
function byteRect(g){const L=S.look;if(!L||g<0||g>=S.bytes.length)return null;
  if(L.tv){const f=Math.floor(g/L.tv.bpf),y=Math.floor((g%L.tv.bpf)/L.tv.bpl);if(f!==+$('tvF').value)return null;return[0,y,160,1]}
  const r=L.rect.subarray(g*4,g*4+4);return r[0]<0?null:[...r]}

// ---------- watch: the rolling picture ----------
const wsm=document.createElement('canvas'),wv=$('wv');
function lineInto(px,y,base,bpl,mir,pal){
  const b=S.bytes,n=b.length,row=y*160;
  if(base<0||base>=n){px.fill(0xff000000,row,row+160);return}
  const bg=pal[b[base]>>1];
  if(bpl===1){px.fill(bg,row,row+160);return}
  const pf=pal[(b[base+1]??0)>>1],p0=b[base+2]??0,p1=b[base+3]??0,p2=b[base+4]??0;
  for(let x=0;x<160;x++){const blk=x>>2,j=blk<20?blk:(mir?39-blk:blk-20);
    const on=j<4?p0&(0x10<<j):j<12?p1&(0x80>>(j-4)):p2&(1<<(j-12));px[row+x]=on?pf:bg}
}
function drawWatch(cur,f=0){
  const tv=TVS[radio('tv')],H=tv.vis,bpl=+$('wLines').value,mir=$('wMir').checked,look=$('wCrt').value,pal=pals[radio('tv')].u32;
  const px=new Uint32Array(160*H),mid=H>>1,top=Math.floor(Math.max(0,cur)/bpl)-mid;
  for(let y=0;y<H;y++)lineInto(px,y,(top+y)*bpl,bpl,mir,pal);
  wsm.width=160;wsm.height=H;wsm.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer),160,H),0,0);
  const SX=4,SY=3,W=160*SX,HH=H*SY;if(wv.width!==W||wv.height!==HH){wv.width=W;wv.height=HH}
  const c=wv.getContext('2d');c.save();c.imageSmoothingEnabled=false;c.filter='none';c.globalAlpha=1;c.globalCompositeOperation='source-over';
  let seed=(Math.imul(cur+1,2654435761)^Math.imul(f+1,40503))>>>0;const rnd=()=>(seed=(Math.imul(seed,1103515245)+12345)>>>0)/4294967296;
  if(look==='static'){ // poor reception: lines slip sideways a little
    c.fillStyle='#000';c.fillRect(0,0,W,HH);
    for(let y=0;y<H;y++){const dx=rnd()<0.06?Math.round((rnd()-0.5)*10):0;c.drawImage(wsm,0,y,160,1,dx,y*SY,W,SY)}
  }else c.drawImage(wsm,0,0,W,HH);
  if(look!=='off'){c.fillStyle='rgba(0,0,0,0.42)';for(let y=0;y<H;y++)c.fillRect(0,y*SY+SY-1,W,1)}
  if(look==='crt'||look==='static'){
    c.globalCompositeOperation='lighter';c.globalAlpha=0.28;c.filter='blur(4px)';c.drawImage(wsm,0,0,W,HH);
    c.filter='none';c.globalAlpha=1;c.globalCompositeOperation='source-over';
    const g=c.createRadialGradient(W/2,HH/2,HH*0.35,W/2,HH/2,W*0.62);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,0.6)');c.fillStyle=g;c.fillRect(0,0,W,HH);
  }
  if(look==='static'){
    const sn=c.getImageData(0,0,W,HH),d=sn.data;for(let i=0;i<d.length;i+=4){const v=rnd()*255;d[i]=d[i]*0.8+v*0.2;d[i+1]=d[i+1]*0.8+v*0.2;d[i+2]=d[i+2]*0.8+v*0.2}c.putImageData(sn,0,0);
    const bar=(f*3)%(HH+120)-60;const gb=c.createLinearGradient(0,bar-60,0,bar+60);gb.addColorStop(0,'rgba(255,255,255,0)');gb.addColorStop(0.5,'rgba(255,255,255,0.09)');gb.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=gb;c.fillRect(0,bar-60,W,120);
  }
  // the line being heard
  const y0=mid*SY+SY/2;c.fillStyle='#ff5a2e';
  c.beginPath();c.moveTo(0,y0-9);c.lineTo(14,y0);c.lineTo(0,y0+9);c.fill();
  c.beginPath();c.moveTo(W,y0-9);c.lineTo(W-14,y0);c.lineTo(W,y0+9);c.fill();
  c.restore();
}

// overlay
const ovl=$('ovl');
function sizeOvl(){const cv=$('cv'),r=cv.getBoundingClientRect(),d=devicePixelRatio||1;ovl.style.width=r.width+'px';ovl.style.height=r.height+'px';ovl.width=Math.round(r.width*d);ovl.height=Math.round(r.height*d)}
function drawOvl(){
  const c=ovl.getContext('2d'),L=S.look;c.clearRect(0,0,ovl.width,ovl.height);if(!L)return;
  const kx=ovl.width/L.w,ky=ovl.height/L.h,d=devicePixelRatio||1;
  const box=(g,len,col,lw)=>{c.strokeStyle=col;c.lineWidth=lw*d;for(let j=0;j<len;j++){const r=byteRect(g+j);if(!r)continue;const pad=2*d;c.strokeRect(r[0]*kx-pad,r[1]*ky-pad,r[2]*kx+2*pad,r[3]*ky+2*pad)}};
  if(S.playByte>=0)box(S.playByte,S.playLen||1,'#ff5a2e',2.5);
  if(S.hoverByte>=0)box(S.hoverByte,1,'#ffffff',1.5);
}
function cellAt(e){const L=S.look,r=ovl.getBoundingClientRect();const x=Math.floor((e.clientX-r.left)/r.width*L.w),y=Math.floor((e.clientY-r.top)/r.height*L.h);if(x<0||y<0||x>=L.w||y>=L.h)return-1;return L.c2b[y*L.w+x]}
ovl.addEventListener('pointermove',e=>{const g=cellAt(e);S.hoverByte=g;showByte(g);if(!S.audio)listing(g);drawOvl()});
ovl.addEventListener('pointerleave',()=>{S.hoverByte=-1;drawOvl()});
ovl.addEventListener('click',e=>{const g=cellAt(e);if(g<0)return;S.startByte=g;buildTimeline();start()});
function showByte(g){
  if(g<0){$('hover').textContent='Point at the picture to read a byte. Click to play from there.';return}
  const v=S.bytes[g],p=pieceOf(g),k=S.pieces.indexOf(p),f=fmt(S.byteIns[g]);
  $('hover').textContent=`Offset $${hex(g,5)} · piece ${k}, address $${hex(addr(g),4)} · value $${hex(v)} (${v.toString(2).padStart(8,'0')}) · colour $${hex(v&0xfe)}${S.unused[g]?' · unused run':''} · ${f.t}${f.c?' ; '+f.c:''}`;
}
function listing(g){
  if(!S.ins||!S.bytes.length){$('listing').textContent='';return}
  const k=g>=0?S.byteIns[g]:S.byteIns[S.startByte]??0,from=Math.max(0,k-5),to=Math.min(S.ins.off.length,from+15),b=S.bytes,out=[];
  for(let j=from;j<to;j++){const i=S.ins.off[j],l=S.ins.len[j],f=fmt(j);const bytes=[...b.subarray(i,i+l)].map(x=>hex(x)).join(' ');
    out.push(`<div class="${j===k?'cur':''}${f.c?' tia':''}">${hex(addr(i),4)}  ${bytes.padEnd(9)} ${f.t.padEnd(16)}${f.c?'; '+f.c:''}</div>`)}
  $('listing').innerHTML=out.join('');
}

// ---------- listen: TIA synth (port of 6502.ts PCMChannel, MIT) ----------
class Ch{constructor(){this.c=0;this.f=0;this.v=0;this.en=false;this.nf=false;this.nb4=false;this.hold=false;this.div=0;this.noise=0;this.pulse=0}
  p0(){if(this.en){this.nb4=!!(this.noise&1);switch(this.c&3){case 0:case 1:this.hold=false;break;case 2:this.hold=(this.noise&0x1e)!==2;break;case 3:this.hold=!this.nb4}
      this.nf=(this.c&3)===0?(!!((this.pulse^this.noise)&1)||!(this.noise!==0||this.pulse!==0x0a)||!(this.c&0x0c)):(!!(((this.noise&4)?1:0)^(this.noise&1))||this.noise===0)}
    this.en=this.div===this.f;if(this.div===this.f||this.div===0x1f)this.div=0;else this.div++}
  p1(){let pf=false;if(this.en){switch(this.c>>>2){case 0:pf=!!(((this.pulse&2)?1:0)^(this.pulse&1))&&this.pulse!==0x0a&&!!(this.c&3);break;case 1:pf=!(this.pulse&8);break;case 2:pf=!this.nb4;break;case 3:pf=!(!!(this.pulse&2)||!(this.pulse&0x0e))}
      this.noise>>>=1;if(this.nf)this.noise|=0x10;if(!this.hold){this.pulse=~(this.pulse>>>1)&7;if(pf)this.pulse|=8}}
    return(this.pulse&1)*this.v}}
const MIX=new Float32Array(31);for(let v=0;v<=30;v++)MIX[v]=v/30*(30+30)/(30+v);

// tuning (AUDF values within 20 cents of A minor pentatonic), drums after Cartwright / Slocum
const SC12=[31,26,23,19,17,15,11,9,8,7,5,4];   // AUDC 12, low to high
const SC4=[29,26,23,19,17,14,11,9,8];          // AUDC 4, low to high
const LOADS=/^(LDA|LDX|LDY|LAX|LAR)$/,STORES=/^(STA|STX|STY|SAX)$/,ALU=/^(ADC|SBC|AND|ORA|EOR|CMP|CPX|CPY|BIT)$/,BR=/^B(CC|CS|EQ|MI|NE|PL|VC|VS)$/,ODD=/^(\?\?\?|ALR|AXS|DCP|ARR|SLO|ISC|ANC|ATX|RRA|RLA)$/;

function buildTimeline(){
  stop();
  const mode=radio('listen');$('opt-reg').hidden=mode!=='reg';$('opt-ops').hidden=mode!=='ops';
  const b=S.bytes,n=b.length,MAXF=18000,regs=[],marks=[];
  const push=(r,o,l)=>{regs.push(...r);marks.push(o,l)};
  if(mode==='reg'){
    const hold=+$('regHold').value,one=$('regOne').checked,bpe=one?3:6;$('regHoldN').textContent=hold;
    for(let o=S.startByte;o<n&&marks.length/2<MAXF;o+=bpe){
      if(S.unused[o]){let j=o;while(j<n&&S.unused[j])j++;for(let h=0;h<hold;h++)push([0,0,0,0,0,0],o,Math.min(bpe,j-o));o=j-bpe;continue}
      const g=j=>o+j<n?b[o+j]:0;
      const r=[g(0)&15,g(1)&31,g(2)&15,one?0:g(3)&15,one?0:g(4)&31,one?0:g(5)&15];for(let h=0;h<hold;h++)push(r,o,Math.min(bpe,n-o))}
    $('lsAbout').textContent=`Each frame plays the next ${bpe} bytes as ${one?'AUDC0, AUDF0, AUDV0':'AUDC0, AUDF0, AUDV0, AUDC1, AUDF1, AUDV1'}. Unused runs are one short rest.`;
  }else{
    const step=+$('opsStep').value;$('opsStepN').textContent=step;
    let c0=[12,0,0],c1=[0,0,0],d1=2,ring=false;
    for(let k=S.byteIns[S.startByte]??0;k<S.ins.off.length&&marks.length/2<MAXF;k++){
      if(S.unused[S.ins.off[k]]){const i=S.ins.off[k];while(k+1<S.ins.off.length&&S.unused[S.ins.off[k+1]])k++;c0[2]=0;c1[2]=0;for(let h=0;h<step;h++)push([0,0,0,0,0,0],i,1);continue}
      const o=S.ins.op[k],[m,md]=OPS[o],v=operand(k),opd=v<0?o:v&255,i=S.ins.off[k],l=S.ins.len[k];ring=false;
      const audio=(md==='zp'||md==='abs')&&v>=0&&!(v&0x1080)&&(v&0x3f)>=0x15&&(v&0x3f)<=0x1a;
      if(LOADS.test(m))c0=[12,SC12[opd%12],10];
      else if(STORES.test(m))c0=[4,SC4[opd%9],audio?15:8];
      else if(ALU.test(m))c0=[12,SC12[opd%6],6];
      else if(BR.test(m)){c1=[8,0,8];d1=2}
      else if(m==='JSR'||m==='JMP'){c1=[15,30,14];d1=2}
      else if(m==='RTS'||m==='RTI'){c1=[8,8,12];d1=2}
      else if(ODD.test(m)||(m==='NOP'&&o!==0xEA)){c1=[3,5,6];d1=1}
      else if(m==='BRK'||o===0xEA){c0=[c0[0],c0[1],0];c1=[c1[0],c1[1],0]}
      else ring=true;
      for(let h=0;h<step;h++){push([c0[0],c0[1],c0[2],c1[0],c1[1],c1[2]],i,l);c1[2]=Math.max(0,c1[2]-d1);if(ring)c0[2]=Math.max(0,c0[2]-1)}
    }
    $('lsAbout').textContent='Loads, stores and arithmetic play notes on channel 0; branches, jumps and returns play drums on channel 1; BRK ($00) and NOP rest. Unused runs are one short rest.';
  }
  const tv=TVS[radio('tv')],spf=tv.lines*2,F=marks.length/2,out=new Float32Array(Math.max(1,F*spf)),A=new Ch(),B=new Ch();
  let w=0,y=0,px=0;
  for(let f=0;f<F;f++){const r=regs.slice(f*6,f*6+6);A.c=r[0];A.f=r[1];A.v=r[2];B.c=r[3];B.f=r[4];B.v=r[5];
    for(let s=0;s<spf;s++){A.p0();B.p0();const x=MIX[A.p1()+B.p1()];y=0.995*(y+x-px);px=x;out[w++]=y*0.8}}
  S.tl={regs:Uint8Array.from(regs),marks:Int32Array.from(marks),frames:F,rate:tv.fps*spf,fps:tv.fps,spf,pcm:out,capped:F>=MAXF};
  S.playByte=-1;updatePlay(0);listing(S.startByte);
}

// ---------- playback ----------
let raf=0;
async function start(extra){
  if(!extra)stop();if(!S.tl||!S.tl.frames)return;
  try{const ctx=S.ctx||(S.ctx=new AudioContext());await ctx.resume();
    const buf=ctx.createBuffer(1,S.tl.pcm.length,S.tl.rate);buf.copyToChannel(S.tl.pcm,0);
    const src=ctx.createBufferSource();src.buffer=buf;src.connect(ctx.destination);if(extra)src.connect(extra);src.start();
    S.audio={src,t0:ctx.currentTime};src.onended=()=>{if(S.audio&&S.audio.src===src)stop(true)};
    $('play').textContent='Stop';raf=requestAnimationFrame(tick);
  }catch(e){$('xMsg').textContent='Sound could not start in this view: '+e.message}
}
function stop(ended){if(S.rec&&S.rec.state!=='inactive'){const r=S.rec;S.rec=null;r.stop()}if(S.audio){try{S.audio.src.onended=null;S.audio.src.stop()}catch(e){}S.audio=null}cancelAnimationFrame(raf);$('play').textContent='Play';if(ended){S.playByte=-1;drawOvl()}}
function tick(){if(!S.audio)return;const t=S.ctx.currentTime-S.audio.t0,f=Math.floor(t*S.tl.fps);if(f>=S.tl.frames){stop(true);return}updatePlay(f,t);raf=requestAnimationFrame(tick)}
function updatePlay(f,t=0){
  const T=S.tl;if(!T)return;$('progBar').style.width=(T.frames?f/T.frames*100:0)+'%';
  $('ptime').textContent=`${t.toFixed(1)} s of ${(T.frames/T.fps).toFixed(1)} s · ${T.frames.toLocaleString()} frames${T.capped?' (first 5 minutes)':''}`;
  const r=T.regs.subarray(f*6,f*6+6);
  const cell=(v,mx)=>`<span>${v}<div class="bar"><i style="width:${v/mx*100}%"></i></div></span>`;
  $('regs').innerHTML=`<span class="h"></span><span class="h">AUDC</span><span class="h">AUDF</span><span class="h">AUDV</span><span>Ch 0</span>${cell(r[0]|0,15)}${cell(r[1]|0,31)}${cell(r[2]|0,15)}<span>Ch 1</span>${cell(r[3]|0,15)}${cell(r[4]|0,31)}${cell(r[5]|0,15)}`;
  if(S.audio){const g=T.marks[f*2];S.playByte=g;S.playLen=T.marks[f*2+1];
    if(radio('view')==='watch')drawWatch(g,f);
    else{if(S.look&&S.look.tv){const fr=Math.floor(g/S.look.tv.bpf);if(fr!==+$('tvF').value){$('tvF').value=fr;render()}}drawOvl()}if(f%4===0){listing(g);const ff=fmt(S.byteIns[g]);$('nowOp').textContent=`$${hex(addr(g),4)}  ${ff.t}${ff.c?' ; '+ff.c:''}`}}
  scope(f);
}
const sc=$('scope');
function scope(f){const T=S.tl,d=devicePixelRatio||1,r=sc.getBoundingClientRect();sc.width=r.width*d;sc.height=r.height*d;const c=sc.getContext('2d');c.clearRect(0,0,sc.width,sc.height);
  if(!T)return;const n=Math.min(T.spf*2,T.pcm.length),o=Math.min(f*T.spf,Math.max(0,T.pcm.length-n));c.strokeStyle='#ff6a3d';c.lineWidth=1.5*d;c.beginPath();
  for(let i=0;i<n;i++){const x=i/n*sc.width,y=sc.height/2-(T.pcm[o+i]||0)*sc.height*0.9;i?c.lineTo(x,y):c.moveTo(x,y)}c.stroke()}

// ---------- tv animation ----------
let anim=0,animLast=0;
$('tvAnim').onclick=()=>{if(anim){cancelAnimationFrame(anim);anim=0;$('tvAnim').textContent='Animate';return}$('tvAnim').textContent='Pause';
  const step=ts=>{if(ts-animLast>1000/TVS[radio('tv')].fps*6){animLast=ts;const fr=$('tvF');fr.value=(+fr.value+1)%(+fr.max+1);render()}anim=requestAnimationFrame(step)};anim=requestAnimationFrame(step)};

// ---------- export ----------
function save(filename,blob){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  $('xMsg').textContent='Saved '+filename;
}
const base=()=>(S.name||'file').replace(/\.[^.]*$/,'').replace(/[^\w -]+/g,'_');
$('wRec').onclick=async()=>{
  if(S.rec){stop(true);return}
  if(!window.MediaRecorder||!wv.captureStream){$('xMsg').textContent='This browser cannot record video.';return}
  stop();const ctx=S.ctx||(S.ctx=new AudioContext());await ctx.resume();
  const dest=ctx.createMediaStreamDestination(),vs=wv.captureStream(TVS[radio('tv')].fps);
  const mt=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
  const rec=new MediaRecorder(new MediaStream([...vs.getVideoTracks(),...dest.stream.getAudioTracks()]),mt?{mimeType:mt,videoBitsPerSecond:5e6}:{}),parts=[];
  rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
  rec.onstop=()=>{$('wRec').textContent='Record video';save(`${base()} watch ${radio('tv')}.webm`,new Blob(parts,{type:'video/webm'}))};
  S.rec=rec;rec.start(1000);$('wRec').textContent='Stop recording';$('xMsg').textContent='Recording… it stops at the end of the sound.';
  start(dest);
};
$('xPng').onclick=()=>{if(radio('view')==='watch'){wv.toBlob(bl=>save(`${base()} watch ${radio('tv')}.png`,bl),'image/png');return}const L=S.look,k=Math.max(1,Math.floor(1600/Math.max(L.w*L.sx,L.h))),c=document.createElement('canvas');c.width=L.w*L.sx*k;c.height=L.h*k;const x=c.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage($('cv'),0,0,c.width,c.height);c.toBlob(bl=>save(`${base()} ${radio('look')} ${radio('tv')}.png`,bl),'image/png')};
$('xJson').onclick=()=>{const T=S.tl,fr=[];for(let f=0;f<T.frames;f++)fr.push([...T.regs.subarray(f*6,f*6+6)]);save(`${base()} registers.json`,new Blob([JSON.stringify({tv:radio('tv'),fps:T.fps,registers:['AUDC0','AUDF0','AUDV0','AUDC1','AUDF1','AUDV1'],frames:fr})],{type:'application/json'}))};
$('xWav').onclick=()=>{const T=S.tl;if(!T||!T.frames)return;save(`${base()} ${radio('listen')} ${radio('tv')}.wav`,wav(T.pcm,T.rate))};
// 16-bit mono WAV at the TIA's own rate (31,440 or 31,200 samples a second)
function wav(pcm,rate){const n=pcm.length,buf=new ArrayBuffer(44+n*2),d=new DataView(buf),s=(o,t)=>{for(let k=0;k<t.length;k++)d.setUint8(o+k,t.charCodeAt(k))};
  s(0,'RIFF');d.setUint32(4,36+n*2,true);s(8,'WAVE');s(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);s(36,'data');d.setUint32(40,n*2,true);
  for(let k=0;k<n;k++)d.setInt16(44+k*2,Math.max(-32768,Math.min(32767,Math.round(pcm[k]*32767))),true);
  return new Blob([buf],{type:'audio/wav'})}

// ---------- wiring ----------
$('open').onclick=()=>$('file').click();
$('file').onchange=async e=>{const f=e.target.files[0];if(f)load(new Uint8Array(await f.arrayBuffer()),f.name)};
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',async e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f)load(new Uint8Array(await f.arrayBuffer()),f.name)});
const loadSample=()=>load(Uint8Array.from(atob(SAMPLE),c=>c.charCodeAt(0)),'sample-cart.bin',true);
$('sample').onclick=loadSample;
$('play').onclick=()=>S.audio?stop(true):start();
$('fromStart').onclick=()=>{S.startByte=0;buildTimeline();start()};
for(const id of['cmLayout','ssH','ssFlip','ssWide','ssCol','tvBg','tvMir','tvF'])$(id).addEventListener('input',render);
for(const id of['wLines','wMir','wCrt'])$(id).addEventListener('input',render);
for(const el of document.querySelectorAll('input[name=view]'))el.addEventListener('change',()=>{render();if(radio('view')==='look')sizeOvl(),drawOvl()});
for(const el of document.querySelectorAll('input[name=look]'))el.addEventListener('change',()=>{render();drawOvl()});
for(const el of document.querySelectorAll('input[name=tv]'))el.addEventListener('change',()=>{render();buildTimeline()});
for(const el of document.querySelectorAll('input[name=listen]'))el.addEventListener('change',buildTimeline);
for(const id of['regHold','regOne','opsStep'])$(id).addEventListener('input',buildTimeline);
new ResizeObserver(()=>{sizeOvl();drawOvl()}).observe($('scr'));
loadSample();
