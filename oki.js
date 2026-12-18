/* Oki vive en un celular mientras alguien canta: escucha, reacciona y al final vota.
   No graba ni manda audio: solo mide la voz adentro del celu. */
const OKI=(()=>{
  const POSE=['escuchando','aburrido','bailando','cantando','critico','festejo','llorando','oidos'];
  /* tono de la voz por autocorrelación, con volumen mínimo */
  function tono(b,sr){
    let r=0;for(const x of b)r+=x*x;r=Math.sqrt(r/b.length);if(r<.006)return[0,r];
    const n=b.length>>1,lo=Math.floor(sr/900),hi=Math.min(n,Math.floor(sr/80));let e0=0;for(let i=0;i<n;i+=2)e0+=b[i]*b[i];
    const c=new Float32Array(hi+2);let mx=0;for(let l=lo;l<=hi;l++){let s=0,e=0;for(let i=0;i<n;i+=2){s+=b[i]*b[i+l];e+=b[i+l]*b[i+l]}c[l]=s/Math.sqrt(e0*e+1e-12);if(c[l]>mx)mx=c[l]}
    if(mx<.6)return[0,r];
    for(let l=lo+1;l<hi;l++)if(c[l]>.9*mx&&c[l]>=c[l-1]&&c[l]>=c[l+1]){const d=(c[l-1]-c[l+1])/(2*(c[l-1]-2*c[l]+c[l+1])||1);return[sr/(l+d),r]}
    return[0,r];
  }
  /* ---------- oído con sensor de notas ----------
     1) qué nota canta la persona (cada 70 ms)
     2) qué notas y qué tonalidad tiene la música que suena de fondo
     3) le pega = está justo sobre una nota, y esa nota es de la canción.
     No conoce la melodía exacta del tema: compara con la tonalidad. */
  const NOTAS=['Do','Do#','Re','Re#','Mi','Fa','Fa#','Sol','Sol#','La','La#','Si'];
  const KM=[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],Km=[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17],EM=[0,2,4,5,7,9,11],Em=[0,2,3,5,7,8,10,11];
  const corr=(a,b,r)=>{let ma=0,mb=0;for(let i=0;i<12;i++){ma+=a[i]/12;mb+=b[i]/12}let n=0,x=0,y=0;for(let i=0;i<12;i++){const u=a[(i+r)%12]-ma,v=b[i]-mb;n+=u*v;x+=u*u;y+=v*v}return n/Math.sqrt(x*y+1e-9)};
  function medidor(){
    const F=[],C=new Float32Array(12);let tot=0,voz=0,est=0,pts=0,tr=[],tx=0,ty=0,tw=0,esc=null,SX=0,SY=0,kk=0;
    /* la música de fondo: picos del espectro que no son de la voz */
    function fondo(sp,hz,f){
      const a=Math.ceil(120/hz),b=Math.min(sp.length-2,Math.floor(1100/hz));let mx=-200;for(let i=a;i<b;i++)if(sp[i]>mx)mx=sp[i];if(mx<-85)return;
      for(let i=a;i<b;i++){if(sp[i]<mx-32||sp[i]<-88||sp[i]<sp[i-1]||sp[i]<sp[i+1])continue;
        const d=(sp[i-1]-sp[i+1])/(2*(sp[i-1]-2*sp[i]+sp[i+1])||1),fr=(i+d)*hz;
        if(f>0){const k=Math.max(1,Math.round(fr/f));if(Math.abs(1200*Math.log2(fr/(k*f)))<70)continue}
        const c=1200*Math.log2(fr/440)+900,w=Math.pow(10,(sp[i]-mx)/40),an=c/100*2*Math.PI;tx+=w*Math.cos(an);ty+=w*Math.sin(an);tw+=w;C[((Math.round(c/100)%12)+12)%12]+=w}
      if(++kk%12===0&&tw>25){let m=-1,s=-1;for(let r=0;r<12;r++)for(const[T,E]of[[KM,EM],[Km,Em]]){const v=corr(C,T,r);if(v>m){s=m;m=v;esc={r,E,v}}else if(v>s)s=v}if(m<.5)esc=null}}
    /* desafinación general de la pista (si se la escucha bien); si no, la del propio cantante */
    const corrida=()=>tw>25&&Math.hypot(tx,ty)/tw>.35?Math.atan2(ty,tx)/(2*Math.PI)*100:est>20&&Math.hypot(SX,SY)/est>.5?Math.atan2(SY,SX)/(2*Math.PI)*100:0;
    return{poner(f,r,sp,hz){
      tot++;if(sp&&tot%3===0)fondo(sp,hz,f);const o={v:f>0,e:0,p:0,r,nota:'',d:0};
      if(f>0){voz++;const c=1200*Math.log2(f/440)+900;tr.push(c);if(tr.length>4)tr.shift();const q=[...tr].sort((a,b)=>a-b),m=(q[(q.length-1)>>1]+q[q.length>>1])/2,x=m-corrida(),st=Math.round(x/100);o.d=Math.round(x-st*100);const pc=((st%12)+12)%12;o.nota=NOTAS[pc];
        if(tr.length===4&&q[3]-q[0]<80){o.e=1;est++;const a=m/100*2*Math.PI;SX+=Math.cos(a);SY+=Math.sin(a);
          o.p=Math.max(0,Math.min(1,(38-Math.abs(o.d))/24))*(!esc||esc.E.includes((pc-esc.r+12)%12)?1:.35);pts+=o.p}}else tr=[];
      F.push(o);if(F.length>34)F.shift();return o},
    ahora(){const L=F.slice(-30);let v=0,e=0,p=0,l=0;for(const o of L){v+=o.v;e+=o.e;p+=o.p}for(let i=F.length-1;i>=0&&F[i].e&&F[i].p>.5;i--)l++;return{voz:F.slice(-16).filter(o=>o.v).length/16,q:v<8?null:e<4?.15:p/e*.8+Math.min(1,e/v/.6)*.2,larga:l,n:F.length}},
    total(){return{seg:voz>tot*.3?voz*.07:0,q:est>12?pts/est*.8+Math.min(1,est/voz/.6)*.2:voz>40?.1:null,tono:esc?NOTAS[esc.r]+(esc.E===EM?' mayor':' menor'):''}}}
  }
  let el,img,raf=0,ac=null,an=null,an2=null,sp=null,onVivo=null,buf,st=null,M=null,iv=0,vol=0,mood='',t0=0,callado=0,onMood=null,sx=1,vx=0;
  const DATA={escuchando:['#2b2550',.8,3],cantando:['#4a3410',2.2,6],bailando:['#5a3d08',3.4,12],festejo:['#6b4a05',4.2,7],critico:['#2a2730',.7,5],oidos:['#5b0f2c',9,4],aburrido:['#1b1a20',.4,3],llorando:['#143a5a',3,4]};
  function pon(m){if(m===mood)return;mood=m;t0=performance.now();vx+=.09;if(img)img.src='oki-'+m+'.webp';if(el)el.style.setProperty('--c',DATA[m][0]);if(onMood)onMood(m)}
  function nota(){if(!el||document.hidden)return;const s=document.createElement('span'),bad=mood==='oidos';s.className='nt';s.textContent=bad?['💥','🙉','⚡'][Math.random()*3|0]:['♪','♫','♪','⭐'][Math.random()*4|0];s.style.left=8+Math.random()*80+'%';s.style.fontSize=26+Math.random()*30+'px';el.appendChild(s);setTimeout(()=>s.remove(),1800)}
  /* cuerpo blandito: se estira con el volumen, rebota al cambiar de gesto */
  function cuadro(t){
    raf=requestAnimationFrame(cuadro);if(!img)return;const s=t/1000,[,w,g]=DATA[mood];vx+=(1+vol*.16-sx)*.16;vx*=.82;sx+=vx;
    const salto=mood==='festejo'?Math.abs(Math.sin(s*5.2))*9:mood==='bailando'?Math.abs(Math.sin(s*3.4))*4:Math.sin(s*1.6)*1,tb=mood==='oidos'?Math.sin(s*46)*1.1:0;
    img.style.transform=`translate(${tb}%,${-salto}%) rotate(${mood==='oidos'?Math.sin(s*7)*2.5:Math.sin(s*w)*g*(.5+vol*.5)}deg) scale(${(2-sx).toFixed(3)},${sx.toFixed(3)})`;
    if(el){el.style.setProperty('--v',(vol*1.0).toFixed(2))}
  }
  function montar(main,texto){main.innerHTML=`<div class="oki"><i class="on"></i><i class="on b"></i><img alt="Oki"><div class="sen" hidden><b>–</b><i><u></u></i><em></em></div><p>${texto}</p></div>`;el=main.firstElementChild;img=el.querySelector('img');mood='';if(!raf)raf=requestAnimationFrame(cuadro);pon('escuchando')}
  POSE.forEach(p=>{new Image().src='oki-'+p+'.webp'});
  async function micro(){
    if(st&&st.active)return true;
    try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:true}});
      await Promise.race([ac.resume(),new Promise(r=>setTimeout(r,800))]);if(ac.state!=='running'){soltar();return false}
      const src=ac.createMediaStreamSource(st);an=ac.createAnalyser();an.fftSize=2048;an2=ac.createAnalyser();an2.fftSize=8192;an2.smoothingTimeConstant=.3;src.connect(an);src.connect(an2);sp=new Float32Array(an2.frequencyBinCount);buf=new Float32Array(2048);return true}catch(e){soltar();return false}
  }
  function soltar(){clearInterval(iv);iv=0;if(st)st.getTracks().forEach(t=>t.stop());st=null;vol=0}
  function escuchar(cb,vivo){
    onMood=cb;onVivo=vivo;M=medidor();callado=0;let k=0,ult=performance.now(),cambio=0,cand='',cn=0;clearInterval(iv);const S=el.querySelector('.sen');S.hidden=false;const[sb,su,se]=[S.querySelector('b'),S.querySelector('u'),S.querySelector('em')];let vis=0;
    iv=setInterval(()=>{const hoy=performance.now();if(hoy-ult<50)return;ult=hoy;an.getFloatTimeDomainData(buf);an2.getFloatFrequencyData(sp);const[f,r]=tono(buf,ac.sampleRate),o=M.poner(f,r,sp,ac.sampleRate/8192);vol+=(Math.min(1,r*7)-vol)*.45;k++;
      /* sensor a la vista: la nota y si le pega */
      if(o.e){vis=6;sb.textContent=o.nota;su.style.left=50+Math.max(-48,Math.min(48,o.d))+'%';S.className='sen '+(o.p>=.6?'si':o.p>=.25?'casi':'no');se.textContent=o.p>=.6?'¡En la nota!':o.p>=.25?'Casi…':'Fuera de la nota'}else if(--vis<0){S.className='sen';sb.textContent='♪';se.textContent='Te escucho…'}
      if(onVivo)onVivo({v:+vol.toFixed(2),n:vis>0?sb.textContent:'',p:S.className.slice(4),m:mood});
      const a=M.ahora();if(k%9===0&&(mood==='bailando'||mood==='festejo'||mood==='oidos'||mood==='cantando'&&k%18===0))nota();
      if(a.n<12)return;
      callado=a.voz<.25?callado+1:0;let m;
      if(callado>4)m=callado>120?'aburrido':'escuchando';else if(callado||a.q===null)return;
      else if(a.q>=.78)m=a.larga>13?'festejo':mood==='bailando'&&hoy-t0>5000?'cantando':mood==='cantando'&&hoy-t0<3000?'cantando':'bailando';
      else if(a.q>=.6)m='cantando';else if(a.q>=.46)m='critico';else m='oidos';
      if(m===cand)cn++;else{cand=m;cn=1}
      if(m!==mood&&cn>=4&&hoy-cambio>900){cambio=hoy;pon(m);if(onVivo)onVivo({v:+vol.toFixed(2),n:vis>0?sb.textContent:'',p:S.className.slice(4),m})}},70);
  }
  const nota10=q=>Math.max(2,Math.min(10,Math.round(2+8*(q-.42)/.55)));
  function voto(){const t=M?M.total():{seg:0};let v=6;if(t.seg>3&&t.q!==null)v=nota10(t.q);clearInterval(iv);iv=0;onMood=onVivo=null;const S=el&&el.querySelector('.sen');if(S)S.hidden=true;return v}
  const gesto=v=>pon(v>=10?'llorando':v>=8?'festejo':v>=6?'bailando':v>=4?'critico':'oidos');
  function desmontar(){cancelAnimationFrame(raf);raf=0;el=img=null;onMood=null}
  return{nota10,montar,micro,escuchar,voto,gesto,soltar,desmontar,pon,medidor,tono,get mood(){return mood},get texto(){return el&&el.querySelector('p')}};
})();
