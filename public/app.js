const $ = id=>document.getElementById(id)
const video=document.querySelector('video'), canvas=document.querySelector('canvas')
const ctx=canvas.getContext('2d'), frame=document.createElement('canvas'), fc=frame.getContext('2d',{willReadFrequently:true})
const input=document.createElement('canvas'), ic=input.getContext('2d',{willReadFrequently:true})
input.width=input.height=320
let session, experiment, media, stream, url, version=0, busy=false, boxes=[], show=true, pending=false
const percent=p=>Math.round(p*100)+'%'
const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
function overlap(a,b){
  const w=Math.max(0,Math.min(a.r,b.r)-Math.max(a.l,b.l))
  const h=Math.max(0,Math.min(a.b,b.b)-Math.max(a.t,b.t))
  return w*h/((a.r-a.l)*(a.b-a.t)+(b.r-b.l)*(b.b-b.t)-w*h+1e-10)
}
// Same standardization, dense layers and activations as neural.py.
function neuralScore(features){
  const net=experiment.ann
  let a=features.map((x,i)=>(x-net.mean[i])/net.scale[i])
  for(const [k, layer] of net.layers.entries()){
    a=layer.b.map((bias,j)=>{
      const z=a.reduce((sum,x,i)=>sum+x*layer.w[i][j],bias)
      return k===net.layers.length-1?1/(1+Math.exp(-z)):Math.max(0,z)
    })
  }
  return a[0]
}
function decode(data){
  const rows=[], kept=[]
  for(let i=0;i<2100;i++){
    const [x,y,w,h,p,m]=[0,1,2,3,4,5].map(j=>data[i+2100*j])
    if(p<.01 || p<=m)continue
    const features=[Math.log(p/Math.max(1-p,1e-7)),x/320,y/320,w/320,h/320,Math.log((w+1)/(h+1)),m]
    const z=features.reduce((sum,f,j)=>sum+f*experiment.weights[j],experiment.intercept)
    let tree=experiment.tree
    while(Array.isArray(tree))tree=features[tree[0]]<=tree[1]?tree[2]:tree[3]
    rows.push({features,tree,l:Math.max(0,(x-w/2)/320),r:Math.min(1,(x+w/2)/320),
      t:Math.max(0,(y-h/2)/320),b:Math.min(1,(y+h/2)/320),p,lr:1/(1+Math.exp(-z))})
  }
  for(const a of rows.sort((a,b)=>b.p-a.p)){
    if(!kept.some(b=>overlap(a,b)>.45)){a.ann=neuralScore(a.features);kept.push(a)}
  }
  return kept
}
function paint(){
  if(!media || !frame.width)return
  const W=canvas.width=frame.width,H=canvas.height=frame.height
  ctx.drawImage(frame,0,0)
  const key={'ANN':'ann','YOLO11n':'p','Decision tree':'tree','Logistic regression':'lr'}[$('model').value]
  const found=boxes.filter(b=>b[key]>=$('threshold').value/100).sort((a,b)=>b[key]-a[key])
  $('count').textContent=found.length
  $('score').textContent=found.length?percent(found[0][key]):'—'
  $('list').textContent=found.length?'':'No boxes above this threshold.'
  const size=Math.max(12,Math.round(W/43))
  ctx.lineWidth=Math.max(2,size/7)
  ctx.font='bold '+size+'px Arial'
  found.forEach((b,i)=>{
    const label=percent(b[key])
    const row=document.createElement('div')
    row.className='row'
    row.innerHTML='<span>Pothole '+(i+1)+'</span><meter min="0" max="1" value="'+b[key]+'"></meter><b>'+label+'</b>'
    $('list').append(row)
    if(!show)return
    const x=b.l*W,y=b.t*H,w=(b.r-b.l)*W,h=(b.b-b.t)*H
    ctx.strokeStyle='#ffda29'
    ctx.fillStyle='#ffcf1717'
    ctx.fillRect(x,y,w,h)
    ctx.strokeRect(x,y,w,h)
    const txt='Pothole  '+label, width=ctx.measureText(txt).width+size
    const left=Math.min(x,W-width), top=Math.max(0,y-size*1.6)
    ctx.fillStyle='#ffda29'
    ctx.fillRect(left,top,width,size*1.6)
    ctx.fillStyle='#151711'
    ctx.fillText(txt,left+size*.5,top+size*1.16)
  })
}
async function analyze(){
  if(!session||!media)return
  if(busy){pending=true;return}
  if(media===video&&video.readyState<2)return
  busy=true
  const current=version
  try{
    const w=media.videoWidth||media.naturalWidth,h=media.videoHeight||media.naturalHeight
    const scale=Math.min(1,1280/Math.max(w,h))
    frame.width=Math.max(1,Math.round(w*scale));frame.height=Math.max(1,Math.round(h*scale))
    fc.drawImage(media,0,0,frame.width,frame.height)
    ic.imageSmoothingQuality='high'
    ic.drawImage(frame,0,0,320,320)
    const pixels=ic.getImageData(0,0,320,320).data, x=new Float32Array(307200)
    for(let i=0;i<102400;i++)for(let c=0;c<3;c++)x[i+c*102400]=pixels[4*i+c]/255
    const start=performance.now()
    const out=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',x,[1,3,320,320])})
    if(current!==version)return
    $('speed').textContent=Math.round(performance.now()-start)+' ms'
    boxes=decode(out[session.outputNames[0]].data)
    $('state').textContent=media===video&&!video.paused?'Running':'Ready'
    paint()
  }catch(e){fail('Inference failed. Reload this page in a recent browser.',e);video.pause()}
  finally{
    busy=false
    if(pending||(media===video&&!video.paused)){pending=false;requestAnimationFrame(analyze)}
  }
}
function fail(msg,e){$('message').textContent=msg;$('state').textContent='Error';console.error(e)}
function reset(){
  version++;media=null;boxes=[];video.pause()
  stream?.getTracks().forEach(t=>t.stop())
  stream=null;video.srcObject=null
  video.removeAttribute('src');video.load()
  if(url)URL.revokeObjectURL(url)
  url=null
  $('camera').lastChild.textContent='Camera'
  $('message').textContent='';$('seek').value=0
  $('count').textContent=$('score').textContent='—'
  $('list').textContent='Preparing frame…'
  $('state').textContent='Loading…'
  $('speed').textContent=''
  canvas.width=960;canvas.height=630;canvas.style.backgroundImage='none'
}
function controls(type,caption,movie){
  $('source').textContent=type
  $('caption').textContent=caption
  $('seek').disabled=$('play').disabled=!movie
  $('clock').textContent=movie?'0:00':type==='CAMERA'?'LIVE':'STILL'
}
function sample(){
  reset()
  canvas.style.backgroundImage='url(road.jpg)'
  controls('SAMPLE CLIP','Sample clip made from four road photos. Try your own photo or video.',true)
  media=video
  const id=version
  fetch('demo.mp4').then(r=>r.blob()).then(blob=>{
    if(id===version){url=URL.createObjectURL(blob);video.src=url}
  }).catch(()=>{if(id===version)video.src='demo.mp4'})
}
$('demo').onclick=sample
$('upload').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  reset();e.target.value=''
  const id=version
  url=URL.createObjectURL(file)
  if(file.type.startsWith('image/')){
    controls('PHOTO',file.name,false)
    const img=new Image();img.src=url
    try{await img.decode();if(version===id){media=img;analyze()}}
    catch(e){if(version===id)fail('Image unavailable. Try JPG or PNG.',e)}
  }else{
    controls('VIDEO',file.name,true);media=video;video.src=url
  }
}
$('camera').onclick=async()=>{
  if(stream)return sample()
  const id=version
  let device
  try{
    device=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
    if(id!==version){device.getTracks().forEach(t=>t.stop());return}
    reset();stream=device
    controls('CAMERA','Stop the camera before leaving the demo.',false)
    $('camera').lastChild.textContent='Stop'
    media=video;video.srcObject=stream;await video.play()
  }catch(e){
    if(device){device.getTracks().forEach(t=>t.stop());sample()}
    $('message').textContent='Camera unavailable. Allow camera access over HTTPS or upload a file.'
  }
}
video.onerror=()=>{if(video.getAttribute('src'))fail('Unsupported video. Try an H.264 MP4 or WebM.',video.error)}
$('play').onclick=()=>video.paused?video.play().catch(e=>fail('Cannot play this video.',e)):video.pause()
video.onplay=()=>{$('play').textContent='Ⅱ';analyze()}
video.onpause=()=>{$('play').textContent='▶︎';if(media===video)analyze()}
video.onloadeddata=()=>{if(!stream&&media===video&&video.duration>.02)video.currentTime=.01;else analyze()}
video.onseeked=()=>{if(media===video)analyze()}
video.onloadedmetadata=video.ontimeupdate=()=>{
  if(media!==video||stream||!Number.isFinite(video.duration))return
  $('seek').max=video.duration;$('seek').value=video.currentTime
  $('clock').textContent=time(video.currentTime)+' / '+time(video.duration)
}
$('seek').oninput=e=>video.currentTime=+e.target.value
$('boxes').onclick=()=>{show=!show;$('boxes').textContent=show?'Hide boxes':'Show boxes';$('boxes').setAttribute('aria-pressed',show);paint()}
$('threshold').oninput=()=>{$('level').textContent=$('threshold').value+'%';paint()}
$('model').onchange=()=>{
  if(!experiment)return
  $('threshold').value=100*experiment.results[$('model').value].validation.threshold
  $('threshold').oninput()
}
$('save').onclick=()=>{
  if(!media||!session||$('count').textContent==='—')return
  const a=document.createElement('a');a.download='roadsense-frame.png';a.href=canvas.toDataURL();a.click()
}
function tab(study){
  if(study){if(stream)sample();else video.pause()}
  $('detector').hidden=study;$('report').hidden=!study
  $('study').classList.toggle('active',study);$('lab').classList.toggle('active',!study)
}
$('study').onclick=()=>tab(true);$('lab').onclick=()=>tab(false)
window.addEventListener('pagehide',()=>{if(stream)sample()})
async function start(){
  sample()
  experiment=await (await fetch('experiment.json')).json()
  $('split').textContent='665 images · '+experiment.images[0]+' train / '+experiment.images[1]+' validation / '+experiment.images[2]+' test · '+experiment.trainBoxes+' training proposals'
  for(const [name,r] of Object.entries(experiment.results)){
    const t=r.test
    const values=[name,percent(t.threshold),...[t.precision,t.recall,t.f1].map(x=>(100*x).toFixed(1)+'%'),t.tp,t.fp,t.fn]
    document.querySelector('tbody').insertRow().innerHTML=values.map(v=>'<td>'+v+'</td>').join('')
  }
  const history=experiment.ann.history
  for(let i=0;i<2;i++){
    const path=history.map((pair,k)=>(k?'L':'M')+(24+k*552/(history.length-1))+' '+(175-145*(pair[i]-.28)/.25)).join(' ')
    $('curve'+i).setAttribute('d',path)
  }
  ort.env.wasm.numThreads=1
  session=await ort.InferenceSession.create('pothole2v_320.onnx',{executionProviders:['wasm']})
  analyze()
}
start().catch(e=>fail('Could not load the model. Use the hosted link or a local HTTP server.',e))
