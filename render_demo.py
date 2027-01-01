"""Write annotated sample footage with FFmpeg and the exported verifier."""
import subprocess
import json
from PIL import Image,ImageDraw,ImageFont
from train import WEB, proposals, np, ort

model=json.loads((WEB/'experiment.json').read_text())
session=ort.InferenceSession(str(WEB/'pothole2v_320.onnx'))
font=ImageFont.truetype('DejaVuSans-Bold.ttf',20)
orange='#ff863f'
size=(960,540)
with subprocess.Popen(['ffmpeg','-loglevel','error','-i',str(WEB/'demo.mp4'),'-vf','fps=10','-pix_fmt','rgb24','-f','rawvideo','-'],stdout=subprocess.PIPE) as source, subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-s','960x540','-r','10','-pix_fmt','rgb24','-i','-','-pix_fmt','yuv420p','-c:v','libx264','-crf','19','-movflags','faststart','RoadSense-demo.mp4'],stdin=subprocess.PIPE) as target:
    while raw:=source.stdout.read(960*540*3):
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
        placed=[]
        for box,p in zip(b,scores):
            if p<model['results']['ANN']['validation']['threshold']: continue
            l,t,r,d=box*np.array(size*2)
            draw.rectangle((l,t,r,d),outline=orange,width=4)
            for x,y in [(l,t-31),(l,d),(r-72,t-31),(l-72,t),(r,t)]:
                if 0<=x<=888 and 0<=y<=466 and not any(abs(x-a)<72 and abs(y-b)<31 for a,b in placed):
                    draw.rounded_rectangle((x,y,x+72,y+31),radius=4,fill=orange)
                    draw.text((x+8,y+3),f'{p:.0%}',font=font,fill='black')
                    placed.append((x,y))
                    break
        draw.rectangle((0,498,960,540),fill='#191c1e')
        draw.text((18,508),'RoadSense AI    /    YOLO11n + ANN     •     Photo montage',font=font,fill='white')
        target.stdin.write(frame.tobytes())
    target.stdin.close()
    assert source.wait()==target.wait()==0
