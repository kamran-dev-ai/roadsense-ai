# RoadSense AI

[Open RoadSense](https://roadsense-ai-nu.vercel.app/) · [View the training notebook](RoadSense.ipynb) · [Download an annotated clip](RoadSense-demo.mp4)

RoadSense detects potholes in road photographs, recorded video and live camera feeds. It runs the detector and three optional classifiers in the browser, so you can inspect a frame, compare predictions and export findings without uploading your footage.

![RoadSense showing five detections on a wet highway, with confidence scores and inspection controls](docs/detector.jpg)

## Run locally

The repository includes the model weights, browser runtime and sample media. The local server requires Python 3 and uses only the standard library.

```sh
git clone https://github.com/kamran-dev-ai/roadsense-ai.git
cd roadsense-ai
python run.py
```

On Windows, use `py run.py` if Python is installed through the Windows launcher. The server opens a local URL in your default browser. Press **Ctrl+C** to stop it.

Use a current browser with WebAssembly SIMD support. Camera access requires HTTPS or localhost and permission from the user. For static hosting, serve the contents of [public/](public/) over HTTPS. The included [Vercel configuration](vercel.json) sets the output directory.

## Inspect a road

1. **Choose a source.** Play the built-in sample, upload an image or video, or start a stationary camera feed. The sample uses four road photographs with simulated camera movement.
2. **Inspect a detection.** Select a box from the results list to see its crop, pixel dimensions and scores from all four methods. Counts apply to the current frame. A pothole visible across several frames can appear more than once.
3. **Compare models.** Freeze a frame and select two methods. The comparison uses each method’s validation cutoff. Agreement means both methods kept the same candidate box. Save a side-by-side PNG for review.
4. **Export evidence.** Save annotated frames, export a filtered CSV or print the session report. Supported browsers can record annotated video without audio.

**Local storage.** Settings persist in the browser. History holds up to 120 snapshots in tab memory. Export anything you need before refreshing or closing the tab.

**Controls.** Press `Space` to pause, `←` or `→` to move half a second, `B` to toggle boxes, `S` to save a snapshot, `C` to compare models and `F` for full screen.

## Detection pipeline

A pretrained YOLO11n model proposes boxes on a 320 × 320 RGB frame. RoadSense keeps candidates with a pothole score of at least 0.01 and a lower manhole score. Non-maximum suppression removes overlapping candidates above 0.45 intersection over union (IoU).

The original detector score serves as the baseline. Three classifiers can rescore each candidate using the same seven features.

| Inputs | Representation |
| --- | --- |
| Detector output | Pothole log odds and manhole score |
| Location | Normalized horizontal and vertical center |
| Size | Normalized width and height |
| Shape | Log width-to-height ratio with one-pixel smoothing |

The classifiers are logistic regression, a decision tree with a maximum depth of four, and a neural network with 7 inputs, 32 and 16 hidden units, and one sigmoid output. The detector weights remain fixed. The neural network has 801 trainable parameters.

## Evaluation

The [Make ML Potholes Dataset](https://www.kaggle.com/datasets/andrewmvd/pothole-detection) contains 665 annotated images. Similar images were grouped by difference hash before splitting into 465 training, 100 validation and 100 test images. The training set yielded 1,901 candidates, including 893 positives.

Each method uses the cutoff that maximized validation F1. On the test set, each predicted box can match one of the 261 annotated potholes at IoU ≥ 0.50. Duplicate detections count as false positives.

| Method | Cutoff | Precision | Recall | F1 | Matches | False alarms | Misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| YOLO11n | 14% | 76.2% | 54.0% | 63.2% | 141 | 44 | 120 |
| + Decision tree | 23% | 74.7% | 52.1% | 61.4% | 136 | 46 | 125 |
| + Logistic regression | 24% | 71.2% | **55.9%** | 62.7% | 146 | 59 | 115 |
| + Neural network | 33% | **77.0%** | 54.0% | **63.5%** | 141 | 42 | 120 |

On this split, the neural network produced two fewer false alarms than YOLO11n at the same recall. Lowering its cutoff from 33% to 5% increased matches from 141 to 172 and false alarms from 42 to 176. Use **Balanced** for the validation cutoff, **Sensitive** for 5% or **Strict** for 75%.

<details>
<summary>View model scores and training curves</summary>

![Test precision, recall and F1 for each method, with neural network training and validation losses](metrics.png)

Training used Adam with a learning rate of 0.002, batches of 64 and L2 regularization. Validation loss reached its minimum at epoch 7. Early stopping restored those weights after epoch 27.

</details>

## Reproduce the results

Use Python 3.12 in a fresh virtual environment. Run the following commands from the repository root.

```sh
python -m pip install -r requirements.txt
python evaluate.py
```

[The evaluation script](evaluate.py) trains the three classifiers on the included [feature cache](features.json) and writes [model parameters and metrics](public/experiment.json). The cache contains filenames, labels, candidate boxes, features and image hashes. The original dataset is available separately.

To rebuild the cache, download the dataset as `potholes.zip` with `images/` and `annotations/` at the archive root.

```sh
python train.py potholes.zip
python evaluate.py
```

The [notebook](RoadSense.ipynb) reproduces the comparison and plots. [neural.py](neural.py) implements the training loop and checkpoint selection. To regenerate the annotated clip, install FFmpeg and DejaVu Sans, then run `python render_demo.py`.

## Limitations

The classifiers can only score boxes that the detector proposes. Shadows, standing water and repaired asphalt can cause false alarms. Small or distant potholes can be missed. Grouping similar images reduces duplication, but overlap with the detector’s pretraining data is unknown.

Scores describe individual predictions. They do not measure pothole depth, severity or road safety. Use recorded footage or a stationary camera. **Never operate RoadSense while driving.**

## Data and credits

- [YOLO11n by tahaUgan](https://huggingface.co/tahaUgan/pothole-yolo11n) supplies the pretrained 320-pixel ONNX model under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Make ML via Andrew MVD](https://www.kaggle.com/datasets/andrewmvd/pothole-detection) supplies the training data and road images 167 and 251 under the [Database Contents License v1.0](https://opendatacommons.org/licenses/dbcl/1.0/). The cached features are derived from these data.
- Sample scenes also use cropped, zoomed images 0026 and 0018 from [Dataset_90](https://universe.roboflow.com/imacs-pothole-detection-wo8mu/pothole-detection-irkz9) via [keremberke](https://huggingface.co/datasets/keremberke/pothole-segmentation) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [ONNX Runtime Web 1.20.1](public/ORT-LICENSE.txt) and the [Inter typeface](public/Inter-LICENSE.txt) are bundled with their respective licenses.
