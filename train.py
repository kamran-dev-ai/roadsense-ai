"""Reproduce the RoadSense proposal verification experiment."""
import json, sys, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from PIL import Image
import onnxruntime as ort
from sklearn.model_selection import GroupShuffleSplit
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier

WEB = Path(__file__).resolve().parent / "public"

def overlap(a, b):
    # xyxy, normalized to image width and height
    inter = np.prod(np.maximum(0, np.minimum(a[2:], b[:,2:])-np.maximum(a[:2], b[:,:2])), axis=1)
    return inter/(np.prod(a[2:]-a[:2])+np.prod(b[:,2:]-b[:,:2],axis=1)-inter+1e-10)

def proposals(pred):
    rows = pred.T
    rows = rows[(rows[:,4]>=.01)&(rows[:,4]>rows[:,5])]
    boxes, features = [], []
    for i in np.argsort(-rows[:,4]):
        x,y,w,h,p,m = map(float,rows[i])
        b = np.clip(np.array([x-w/2,y-h/2,x+w/2,y+h/2])/320,0,1)
        if boxes and overlap(b,np.array(boxes)).max()>.45:
            continue
        boxes.append(b)
        features.append([np.log(p/max(1-p,1e-7)), x/320,y/320,w/320,h/320,
                         np.log((w+1)/(h+1)),m])
    return np.array(boxes).reshape(-1,4), np.array(features).reshape(-1,7)

def extract(path):
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    net = ort.InferenceSession(str(WEB/'pothole2v_320.onnx'),opts)
    records = []
    with zipfile.ZipFile(path) as data:
        for name in sorted(n for n in data.namelist() if n.endswith('.xml')):
            root = ET.fromstring(data.read(name))
            file = 'images/'+Path(name).stem+'.png'
            with data.open(file) as f:
                im = Image.open(f).convert('RGB')
            truth = np.array([[float(o.findtext(k)) for k in ('xmin','ymin','xmax','ymax')]
                             for o in root.findall('object/bndbox')]).reshape(-1,4)/np.array(im.size*2)
            frame = np.asarray(im.resize((320,320), Image.Resampling.BILINEAR),dtype=np.float32)/255
            out = net.run(None,{net.get_inputs()[0].name:frame.transpose(2,0,1)[None]})[0][0]
            boxes, feats = proposals(out)
            thumb = np.asarray(im.convert('L').resize((9,8)))
            dhash = int.from_bytes(np.packbits(thumb[:,1:]>thumb[:,:-1]).tobytes(),'big')
            records.append((file, truth, boxes, feats, dhash))
            if len(records)%100==0: print(len(records),flush=True)
    return records

if __name__=='__main__':
    data = extract(sys.argv[1])
    Path('features.json').write_text(json.dumps(data,default=lambda x:x.tolist()))
