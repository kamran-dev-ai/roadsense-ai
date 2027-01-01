# RoadSense viva guide
## Demo ka order
1. Sample play karo. Laptop par P se presentation mode kholo aur Space se video pause karo. Esc se wapas aao. C se Compare kholo aur baseline aur ANN ko usi frame par dikhao.
2. Threshold 33% se 5% tak lao. Samjhao ke weak predictions bhi dikhne lagti hain.
3. Analytics mein model rankings aur ANN training curves dikhao. History se CSV export karo.
4. VS Code mein ML ke liye evaluate.py aur ANN ke liye neural.py kholo.

## Common questions

**Khud kya train kiya?** YOLO11n pretrained hai. Hum ne logistic regression, decision tree aur neural network train kiye. Ye YOLO ke banaye boxes ko dobara score karte hain.

**IoU kya hai?** Predicted aur real box ka common area divide by unka total union area. 0.50 ya zyada overlap par match allow kiya.

**NMS kyun lagayi?** Aik hi pothole ke multiple overlapping boxes kam karne ke liye. NMS cutoff 0.45 hai. Evaluation ka IoU cutoff 0.50 hai.

**Precision aur recall mein kya farq hai?** Precision batati hai ke jitni detections ki un mein kitni sahi thin. Recall batati hai ke asal potholes mein se kitne mile.

**Accuracy kyun nahi?** Background mein possible empty boxes ki fixed tadaad nahi hoti. Is liye object detection mein precision, recall aur F1 report kiye.

**ANN ko input kya milta hai?** Saat numbers. Box ki position, size, shape aur YOLO ke scores. CNN image par kaam karta hai aur dense ANN numbers par.

**801 parameters kaise aaye?** Biases mila kar (7+1)×32 + (32+1)×16 + (16+1)×1 = 801.

**Backpropagation kya karti hai?** Loss ke gradients har layer tak calculate karti hai. Adam un gradients se weights aur biases update karta hai.

**Epoch 7 kyun?** Validation loss sab se kam tha. Aage training loss kam hota raha lekin validation improve nahi hui. Ye overfitting ka signal hai.

**Kya ANN har pothole detect karti hai?** Nahi. Test set mein 261 mein se 141 detect huay. Threshold kam karne par 172 mile lekin false alarms 42 se 176 ho gaye.

**Kya ye project dono courses mein submit kar sakte hain?** Dono instructors ko shared project ka batao. ML mein comparative evaluation aur ANN mein network training aur loss curves present karo. Submission ke liye apne course rules follow karo.
