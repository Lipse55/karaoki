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
  /* afinado = las notas se sostienen y caen siempre sobre la misma escala (sirve en cualquier tonalidad) */
  function medidor(){
    const F=[];let tot=0,voz=0,X=0,Y=0,est=0,tr=[];
    const q=(x,y,e,v)=>{if(v<8)return null;const R=e>5?Math.hypot(x,y)/e:0;return Math.max(0,Math.min(1,.65*Math.min(1,R/.85)+.35*Math.min(1,e/v/.75)))};
    return{poner(f,r){let o={v:f>0,x:0,y:0,e:0,r};tot++;
      if(f>0){voz++;const c=1200*Math.log2(f/440);tr.push(c);if(tr.length>4)tr.shift();
        if(tr.length===4&&Math.max(...tr)-Math.min(...tr)<75){const m=tr.reduce((a,b)=>a+b)/4,a=m/100*2*Math.PI;o.x=Math.cos(a);o.y=Math.sin(a);o.e=1;X+=o.x;Y+=o.y;est++}}else tr=[];
      F.push(o);if(F.length>75)F.shift()},
    ahora(){const s=F.reduce((a,o)=>({v:a.v+o.v,x:a.x+o.x,y:a.y+o.y,e:a.e+o.e}),{v:0,x:0,y:0,e:0}),u=F.slice(-25).filter(o=>o.v).length/25;let l=0;for(let i=F.length-1;i>=0&&F[i].e;i--)l++;return{voz:u,q:q(s.x,s.y,s.e,s.v),larga:l,n:F.length}},
    total(){return{seg:voz>tot*.25?voz*.08:0,q:q(X,Y,est,voz)}}}
  }
  let el,img,raf=0,ac=null,an=null,buf,st=null,M=null,iv=0,vol=0,mood='',t0=0,callado=0,onMood=null,sx=1,vx=0;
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
  function montar(main,texto){main.innerHTML=`<div class="oki"><i class="on"></i><i class="on b"></i><img alt="Oki"><p>${texto}</p></div>`;el=main.firstElementChild;img=el.querySelector('img');mood='';if(!raf)raf=requestAnimationFrame(cuadro);pon('escuchando')}
  POSE.forEach(p=>{new Image().src='oki-'+p+'.webp'});
  async function micro(){
    if(st&&st.active)return true;
    try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:true}});
      await Promise.race([ac.resume(),new Promise(r=>setTimeout(r,800))]);if(ac.state!=='running'){soltar();return false}
      an=ac.createAnalyser();an.fftSize=2048;ac.createMediaStreamSource(st).connect(an);buf=new Float32Array(2048);return true}catch(e){soltar();return false}
  }
  function soltar(){clearInterval(iv);iv=0;if(st)st.getTracks().forEach(t=>t.stop());st=null;vol=0}
  function escuchar(cb){
    onMood=cb;M=medidor();callado=0;let k=0,ult=performance.now(),cambio=0;clearInterval(iv);
    iv=setInterval(()=>{const hoy=performance.now();if(hoy-ult<60)return;ult=hoy;an.getFloatTimeDomainData(buf);const[f,r]=tono(buf,ac.sampleRate);M.poner(f,r);vol+=(Math.min(1,r*7)-vol)*.35;k++;
      const a=M.ahora();if(k%8===0&&(mood==='bailando'||mood==='festejo'||mood==='oidos'||mood==='cantando'&&k%16===0))nota();
      if(a.n<22||hoy-cambio<1700)return;
      callado=a.voz<.3?callado+1:0;let m;
      if(callado)m=callado>110?'aburrido':'escuchando';
      else if(a.q===null)return;
      else if(a.q>=.72)m=a.larga>14?'festejo':mood==='bailando'&&hoy-t0>5000?'cantando':mood==='cantando'&&hoy-t0<4000?'cantando':'bailando';
      else if(a.q>=.56)m='cantando';else if(a.q>=.42)m='critico';else m='oidos';
      if(m!==mood){cambio=hoy;pon(m)}},80);
  }
  function voto(){const t=M?M.total():{seg:0};let v=6;if(t.seg>3&&t.q!==null)v=Math.max(2,Math.min(10,Math.round(2+8*(t.q-.25)/.6)));clearInterval(iv);iv=0;onMood=null;return v}
  const gesto=v=>pon(v>=10?'llorando':v>=8?'festejo':v>=6?'bailando':v>=4?'critico':'oidos');
  function desmontar(){cancelAnimationFrame(raf);raf=0;el=img=null;onMood=null}
  return{montar,micro,escuchar,voto,gesto,soltar,desmontar,pon,medidor,tono,get mood(){return mood},get texto(){return el&&el.querySelector('p')}};
})();
