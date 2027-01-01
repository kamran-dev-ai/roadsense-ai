# RoadSense AI
[Open the live detector](https://roadsense-ai-nu.vercel.app/) · [Training notebook](RoadSense.ipynb) · [Annotated demo](RoadSense-demo.mp4)

**Semester 5 · Machine Learning and Artificial Neural Networks**

Can a learned second stage improve a pretrained pothole detector? This project compares three trained classifiers using identical object proposals. It includes a browser demo, CPU training, a notebook with results, and a short annotated video.

## Run in VS Code
Open the extracted project or cloned repository. In the VS Code terminal run

```sh
python run.py
```

On Windows, `py run.py` also works. A browser tab opens automatically. Python 3 is the only prerequisite for serving the bundled detector. Use a recent browser with WebAssembly SIMD. Opening index.html directly from the filesystem will block model loading.

1. Play the 16-second sample or upload a road image or video. An H.264 MP4 works in most browsers.
2. Pause on a pothole. Switch between YOLO11n, logistic regression, decision tree and the ANN. Changing model restores its validation threshold.
3. Adjust the score slider, hide boxes or save a labeled PNG. Counts refer to the current frame, not unique potholes throughout the clip.
4. Open **Analytics** to rank models, inspect loss at each epoch and activate the selected detector. In **History**, review sampled frames and export filtered results as CSV. Camera mode requires localhost or HTTPS and browser permission. Use recorded footage or a stationary camera. Never use this demo while driving.

## Present on a laptop
- Choose **Present** or press **P** to show the frame, model name, box count and top score full screen. Press **Esc** to leave. The keyboard icon lists shortcuts.
- Use **Space** to pause, the arrow keys to step half a second, **B** to toggle boxes, and **S** to save a frame to History.
- Click a pothole in the list to see its crop, dimensions in image pixels and all four model scores. These scores describe the selected proposal. They do not measure physical size or severity.
- Press **C** or select **Compare** to freeze the current frame. Choose two models and save a side-by-side PNG. Each uses its validation cutoff. Agreement counts shared proposal IDs, even if two boxes cover the same pothole.
- **REC** records the rendered frames without audio on supported browsers. Stop to download the clip. Test the browser on the presentation laptop before class. Frame rate depends on the device.

## Settings and review
Settings saves the default model, preferred camera, theme, overlay color, line weight and style, score labels and snapshot preferences on this browser. Camera changes apply on the next start. Sensitive mode uses 5%, Balanced uses each model's validation threshold, and Strict uses 75%.

History holds up to 120 snapshots in tab memory. Set the automatic interval to 1, 2, 5 or 10 seconds, or turn it off and save manually. Filter results and print a report or export CSV. Refresh the page to clear snapshots. Media stays in the browser. Browser resizing and compression can change predictions slightly.

## Experiment report
The frozen detector is [tahaUgan's 320-pixel YOLO11n](https://huggingface.co/tahaUgan/pothole-yolo11n). Its weights were supplied pretrained. We trained the second stage ourselves using the [Make ML Potholes Dataset via Andrew MVD](https://www.kaggle.com/datasets/andrewmvd/pothole-detection). The dataset has 665 labeled images. Similar images are grouped by 64-bit difference hash within Hamming distance five before a seeded group split. We used 465 training, 100 validation and 100 test images. Hash grouping cannot guarantee independent scenes or exclude overlap with YOLO pretraining.

### Machine Learning
- Convert images to RGB, resize to 320 × 320 and divide by 255. Keep proposals with pothole score at least 0.01 and above the manhole score. Apply non-maximum suppression at IoU 0.45.
- Label proposals positive if their maximum intersection over union with a ground truth box is at least 0.50. We obtained 1,901 training proposals, including 893 positives.
- Features are the pothole score in log odds, normalized center x and y, normalized width and height, log aspect ratio with one-pixel smoothing, and the manhole score.
- Standardize using only training statistics. Fit logistic regression and a decision tree with depth 4 and at least 12 samples per leaf. Choose the detection cutoff for each method by validation F1.

### Artificial Neural Networks
The dense network in [neural.py](neural.py) learns a binary score for each proposal. It has **7 → 32 → 16 → 1** units and 801 trainable parameters. Hidden layers use ReLU, the output uses sigmoid and training minimizes binary cross-entropy with L2 regularization. Adam uses a 0.002 learning rate and batches of 64. Training stopped at epoch 27 after 20 epochs without sufficient validation improvement. We restored epoch 7. JS uses exported weights and biases to run the same forward pass.

![Test performance and ANN training history](metrics.png)

### Test results
One predicted box can match only one label at IoU ≥ 0.50. The 100 test images contain 261 annotated potholes. Unmatched detections count as false positives and unmatched labels as false negatives.

| Method | Cutoff | Precision | Recall | F1 | TP | FP | FN |
|---|---:|---:|---:|---:|---:|---:|---:|
| YOLO11n | 14% | 76.2% | 54.0% | 63.2% | 141 | 44 | 120 |
| + Decision tree | 23% | 74.7% | 52.1% | 61.4% | 136 | 46 | 125 |
| + Logistic regression | 24% | 71.2% | 55.9% | 62.7% | 146 | 59 | 115 |
| + ANN | 33% | 77.0% | 54.0% | 63.5% | 141 | 42 | 120 |

The ANN removed two false positives at the same recall as the original detector. This small gain may vary across splits. Logistic regression had the highest recall at the selected cutoffs. A separate sensitivity check at 5% ANN cutoff detected 172 potholes with 176 false positives. Scores indicate model output and do not guarantee a correct detection.

A second stage cannot recover potholes for which YOLO proposes no box. Shadows, puddles, road patches, blur, small distant potholes and different camera angles can cause errors. Future work should fine-tune a detector on independently collected local images, include roads without potholes and hold out entire routes. This academic demo has no safety certification.

## Reproduce the training
Use Python 3.12 in a fresh environment. Run these commands from the root.

```sh
python -m pip install -r requirements.txt
python evaluate.py
```

This trains all three verifiers from the included features.json and writes public/experiment.json. Open RoadSense.ipynb in VS Code with a Jupyter kernel to rerun training and regenerate the plots. To rebuild the feature cache first, download the linked dataset as potholes.zip with images/ and annotations/ at its root, then run

```sh
python train.py potholes.zip
python evaluate.py
```

The full collection of original images is not bundled. The cached records contain filenames, normalized truth boxes, proposed boxes, feature vectors and hashes. Run render_demo.py with FFmpeg and DejaVu Sans installed to regenerate RoadSense-demo.mp4. For a static deployment the output directory is public. The included vercel.json specifies that folder.

## Credits
- Pretrained 320 ONNX model by tahaUgan, CC BY 4.0 per its model card. Microsoft ONNX Runtime Web 1.20.1 under the included MIT license.
- Make ML, Potholes Dataset, via Andrew MVD. [Database Contents License v1.0](https://opendatacommons.org/licenses/dbcl/1.0/). Cached features are derived from this dataset.
- The example is a pan-and-zoom montage of four still images, not a continuous dashcam recording. [Dataset_90](https://universe.roboflow.com/imacs-pothole-detection-wo8mu/pothole-detection-irkz9) via [keremberke](https://huggingface.co/datasets/keremberke/pothole-segmentation), images 0026 and 0018 cropped and zoomed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The highway and forest scenes use Make ML photos 167 and 251 (DbCL v1.0). These examples are for illustration only. The annotated version adds frame-by-frame ANN predictions.
- Inter variable font by Rasmus Andersson and contributors (SIL Open Font License 1.1, included).
