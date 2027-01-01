"""Train the binary neural verifier with a separate validation set."""
from copy import deepcopy
import numpy as np
from sklearn.metrics import log_loss
from sklearn.neural_network import MLPClassifier

def fit_ann(Z, y, train, valid, scaler):
    # partial_fit performs one epoch while preserving Adam's optimizer state.
    net = MLPClassifier(hidden_layer_sizes=(32,16), activation="relu",
                        solver="adam", batch_size=64, learning_rate_init=.002,
                        alpha=.001, random_state=42)
    history = []
    best_loss = np.inf
    for epoch in range(1,151):
        net.partial_fit(Z[train], y[train], classes=[False,True])
        losses = [log_loss(y[m],net.predict_proba(Z[m])[:,1],labels=[False,True])
                  for m in (train,valid)]
        history.append(losses)
        if losses[1] < best_loss - 1e-5:
            best_loss, best_epoch, best = losses[1], epoch, deepcopy(net)
        if epoch - best_epoch >= 20:
            break
    export = dict(mean=scaler.mean_.tolist(),scale=scaler.scale_.tolist(),
                  layers=[dict(w=w.tolist(),b=b.tolist()) for w,b in zip(best.coefs_, best.intercepts_)],
                  history=history,epoch=best_epoch)
    return best.predict_proba(Z)[:,1], export
