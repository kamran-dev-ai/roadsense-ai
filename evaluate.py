"""Group similar images, fit classifiers, tune on validation, report on test."""
import json
from neural import fit_ann
from pathlib import Path
import numpy as np
from train import WEB, overlap, StandardScaler, LogisticRegression, GroupShuffleSplit, DecisionTreeClassifier

def split(data):
    groups = np.arange(len(data))
    for i,row in enumerate(data):
        for j in range(i):
            if (row[4]^data[j][4]).bit_count() <= 5:
                groups[groups==groups[i]] = groups[j]
    def partition(ids,ratio):
        a,b = next(GroupShuffleSplit(1,test_size=ratio,random_state=42).split(ids,groups=groups[ids]))
        return ids[a],ids[b]
    rest,test = partition(np.arange(len(data)),.15)
    train,val = partition(rest,.17647)
    return train,val,test

def experiment(data):
    train,val,test = split(data)
    X, labels, matches, raw = [], [], [], []
    for _,truth,boxes,features,_ in data:
        t = np.array(truth).reshape(-1,4)
        iou = np.array([overlap(np.array(b),t) for b in boxes]).reshape(len(boxes),len(t))
        matches.append(iou)
        labels.extend(iou.max(axis=1,initial=0)>=.5)
        X.extend(features)
        raw.append(len(features))
    X,y = np.array(X),np.array(labels)
    indices = np.repeat(np.arange(len(data)),raw)
    mask = np.isin(indices,train)
    scaler = StandardScaler().fit(X[mask])
    Z = scaler.transform(X)
    lr = LogisticRegression(max_iter=1000).fit(Z[mask],y[mask])
    tree = DecisionTreeClassifier(max_depth=4,min_samples_leaf=12,random_state=42).fit(Z[mask],y[mask])
    scores = {'YOLO11n':1/(1+np.exp(-X[:,0])), 'Decision tree':tree.predict_proba(Z)[:,1],
              'Logistic regression':lr.predict_proba(Z)[:,1]}
    scores['ANN'], ann = fit_ann(Z,y,mask,np.isin(indices,val),scaler)
    results = {}
    for name,score in scores.items():
        per_image = np.split(score,np.cumsum(raw)[:-1])
        def measure(ids,threshold):
            tp,fp,fn = 0,0,0
            for i in ids:
                s = per_image[i]
                ious = matches[i].copy()
                for k in np.argsort(-s):
                    if s[k]<threshold: break
                    if ious[k].max(initial=0)>=.5:
                        tp+=1
                        ious[:,ious[k].argmax()]=0
                    else: fp+=1
                fn+=ious.shape[1]
            fn-=tp
            return dict(threshold=threshold,tp=tp,fp=fp,fn=fn,precision=tp/max(tp+fp,1),
                        recall=tp/max(tp+fn,1),f1=2*tp/max(2*tp+fp+fn,1))
        best = max((measure(val,k/100) for k in range(1,96)),key=lambda m:m['f1'])
        results[name]=dict(validation=best,test=measure(test,best['threshold']))
        if name == 'ANN':
            # Fixed operating point to demonstrate the cost of lowering the cutoff.
            sensitive = measure(test,.05)
    def export_node(i):
        t = tree.tree_
        if t.children_left[i] == -1:
            return float(t.value[i,0,1] / t.value[i,0].sum())
        return [int(t.feature[i]),float(t.threshold[i]*scaler.scale_[t.feature[i]]+scaler.mean_[t.feature[i]]),
                export_node(t.children_left[i]),export_node(t.children_right[i])]
    result = dict(sensitive=sensitive,ann=ann,tree=export_node(0),images=list(map(len,(train,val,test))),trainBoxes=int(mask.sum()),
                  positive=int(y[mask].sum()),results=results,
                  weights=(lr.coef_[0]/scaler.scale_).tolist(),
                  intercept=float(lr.intercept_[0]-np.dot(lr.coef_[0]/scaler.scale_,scaler.mean_)))
    (WEB/'experiment.json').write_text(json.dumps(result,indent=2))
    print(json.dumps(results,indent=2))
    return result

if __name__=='__main__':
    experiment(json.loads(Path('features.json').read_text()))
