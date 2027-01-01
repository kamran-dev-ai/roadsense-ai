"""Write annotated sample footage with FFmpeg and the exported verifier."""
import subprocess
import json
from PIL import Image,ImageDraw,ImageFont
from train import WEB, proposals, np, ort

model=json.loads((WEB/'experiment.json').read_text())
session=ort.InferenceSession(str(WEB/'pothole2v_320.onnx'))
font=ImageFont.truetype('DejaVuSans-Bold.ttf',20)
yellow='#ffda29'
size=(960,630)
with subprocess.Popen(['ffmpeg','-loglevel','error','-i',str(WEB/'demo.mp4'),'-vf','fps=10','-pix_fmt','rgb24','-f','rawvideo','-'],stdout=subprocess.PIPE) as source, subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-s','960x630','-r','10','-pix_fmt','rgb24','-i','-','-pix_fmt','yuv420p','-c:v','libx264','-crf','19','-movflags','faststart','RoadSense-demo.mp4'],stdin=subprocess.PIPE) as target:
    while raw:=source.stdout.read(960*630*3):
        frame=Image.frombytes('RGB',size,raw)
        x=np.asarray(frame.resize((320,320),Image.Resampling.BILINEAR),dtype=np.float32).transpose(2,0,1)[None]/255
        b,f=proposals(session.run(None,{session.get_inputs()[0].name:x})[0][0])
        ann=model['ann']
        a=(f-ann['mean'])/ann['scale']
        for i,layer in enumerate(ann['layers']):
            a=a@layer['w']+layer['b']
            if i<2:
                a=np.maximum(0,a)
        scores=1/(1+np.exp(-a[:,0]))
        draw=ImageDraw.Draw(frame)
        for box,p in zip(b,scores):
            if p<model['results']['ANN']['validation']['threshold']: continue
            l,t,r,d=box*np.array(size*2)
            draw.rectangle((l,t,r,d),outline=yellow,width=4)
            y=max(0,t-31)
            draw.rectangle((l,y,l+169,y+31),fill=yellow)
            draw.text((l+7,y+3),f'Pothole  {p:.0%}',font=font,fill='black')
        draw.rectangle((0,588,960,630),fill='#191c1e')
        draw.text((18,598),'RoadSense AI    /    YOLO11n + ANN     •     Photo montage',font=font,fill='white')
        target.stdin.write(frame.tobytes())
    target.stdin.close()
    assert source.wait()==target.wait()==0
