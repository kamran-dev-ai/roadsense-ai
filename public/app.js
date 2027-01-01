const $ = (id) => document.getElementById(id)
const video = document.querySelector('video'),
  canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d'),
  frame = document.createElement('canvas'),
  fc = frame.getContext('2d', { willReadFrequently: true })
const input = document.createElement('canvas'),
  ic = input.getContext('2d', { willReadFrequently: true })
input.width = input.height = 320
let session,
  experiment,
  media,
  stream,
  url,
  version = 0,
  busy = false,
  boxes = [],
  show = true,
  pending = false
const percent = (p) => Math.round(p * 100) + '%'
const time = (t) =>
  Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
function overlap(a, b) {
  const w = Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l))
  const h = Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t))
  return (
    (w * h) /
    ((a.r - a.l) * (a.b - a.t) + (b.r - b.l) * (b.b - b.t) - w * h + 1e-10)
  )
}
// Same standardization, dense layers and activations as neural.py.
function neuralScore(features) {
  const net = experiment.ann
  let a = features.map((x, i) => (x - net.mean[i]) / net.scale[i])
  for (const [k, layer] of net.layers.entries()) {
    a = layer.b.map((bias, j) => {
      const z = a.reduce((sum, x, i) => sum + x * layer.w[i][j], bias)
      return k === net.layers.length - 1
        ? 1 / (1 + Math.exp(-z))
        : Math.max(0, z)
    })
  }
  return a[0]
}
function decode(data) {
  const rows = [],
    kept = []
  for (let i = 0; i < 2100; i++) {
    const [x, y, w, h, p, m] = [0, 1, 2, 3, 4, 5].map((j) => data[i + 2100 * j])
    if (p < 0.01 || p <= m) continue
    const features = [
      Math.log(p / Math.max(1 - p, 1e-7)),
      x / 320,
      y / 320,
      w / 320,
      h / 320,
      Math.log((w + 1) / (h + 1)),
      m,
    ]
    const z = features.reduce(
      (sum, f, j) => sum + f * experiment.weights[j],
      experiment.intercept,
    )
    let tree = experiment.tree
    while (Array.isArray(tree))
      tree = features[tree[0]] <= tree[1] ? tree[2] : tree[3]
    rows.push({
      features,
      tree,
      l: Math.max(0, (x - w / 2) / 320),
      r: Math.min(1, (x + w / 2) / 320),
      t: Math.max(0, (y - h / 2) / 320),
      b: Math.min(1, (y + h / 2) / 320),
      p,
      lr: 1 / (1 + Math.exp(-z)),
    })
  }
  for (const a of rows.sort((a, b) => b.p - a.p)) {
    if (!kept.some((b) => overlap(a, b) > 0.45)) {
      a.ann = neuralScore(a.features)
      kept.push(a)
    }
  }
  return kept
}

const enabled = (id) => $(id).getAttribute('aria-checked') === 'true'
const toggle = (id, v = !enabled(id)) =>
  $(id).setAttribute('aria-checked', String(v))
const keys = {
  ANN: 'ann',
  YOLO11n: 'p',
  'Decision tree': 'tree',
  'Logistic regression': 'lr',
}
let frameTime = 0,
  srcKind = '',
  pendingScene = 0,
  ready = false,
  entries = [],
  lastHit = '',
  cursor = 0
function thumbnail(
  source,
  w,
  h,
  sx = 0,
  sy = 0,
  sw = source.width,
  sh = source.height,
) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d').drawImage(source, sx, sy, sw, sh, 0, 0, w, h)
  return c.toDataURL('image/jpeg', 0.83)
}
// Draw boxes on a clean copy of the current frame, keeping score tags apart.
function paint() {
  if (!media || !ready) return
  const W = frame.width,
    H = frame.height
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W
    canvas.height = H
  }
  ctx.drawImage(frame, 0, 0)
  const key = keys[$('model').value]
  const found = boxes
    .filter((b) => b[key] >= $('threshold').value / 100)
    .sort((a, b) => b[key] - a[key])
  $('count').textContent = $('total').textContent = found.length
  $('score').textContent = found.length ? percent(found[0][key]) : '—'
  $('list').textContent = found.length
    ? ''
    : 'No potholes above this threshold.'
  const size = Math.max(
    10,
    Math.round(W / (canvas.clientWidth < 500 ? 37 : 46)),
  )
  $('savePoint').disabled = $('save').disabled = $('duel').disabled = false
  const used = []
  ctx.lineWidth = Math.max(1.4, (size / 7) * Number($('weight').value))
  ctx.font = 'bold ' + size + 'px Arial'
  found.forEach((b, i) => {
    const score = percent(b[key])
    const x = b.l * W,
      y = b.t * H,
      w = (b.r - b.l) * W,
      h = (b.b - b.t) * H
    if (i < 24) {
      const el = document.createElement('button')
      el.className = 'hit'
      el.onclick = () => inspectBox(b, i)
      el.innerHTML =
        '<img alt=""><div>Pothole ' +
        String(i + 1).padStart(2, '0') +
        '<span><i style="width:' +
        score +
        '"></i></span></div><b>' +
        score +
        '</b>'
      el.firstChild.src = thumbnail(
        frame,
        108,
        76,
        x,
        y,
        Math.max(1, w),
        Math.max(1, h),
      )
      el.insertAdjacentHTML('beforeend', icon('next'))
      $('list').append(el)
    }
    if (!show) return
    ctx.strokeStyle = boxColor
    ctx.fillStyle = boxColor + '16'
    ctx.fillRect(x, y, w, h)
    outline(ctx, x, y, w, h)
    if (!enabled('labels')) return
    const width = ctx.measureText(score).width + size,
      height = size * 1.47
    const left = Math.min(x, W - width)
    const place = [
      [left, y - height],
      [left, y + h],
      [x + w - width, y - height],
      [x + w, y],
      [x - width, y],
      [left, y],
    ].find(
      ([a, c]) =>
        a >= 0 &&
        a + width <= W &&
        c >= 0 &&
        c + height <= H &&
        !used.some(
          (p) => p[0] < a + width && p[1] < c + height && p[2] > a && p[3] > c,
        ),
    )
    if (!place) return
    const [a, c] = place
    used.push([a, c, a + width, c + height])
    ctx.fillStyle = boxColor
    ctx.beginPath()
    ctx.roundRect(a, c, width, height, size * 0.18)
    ctx.fill()
    ctx.fillStyle = '#180b05'
    ctx.fillText(score, a + size * 0.5, c + size * 1.09)
  })
  if (found.length > 24) $('list').append('Showing top 24 scores')
}
// History stays in memory. Never include a user file name in CSV rows.
function capture(foundTime, saved = false) {
  if ((!saved && !enabled('record')) || !ready || $('detector').hidden) return
  const t = Math.floor(foundTime),
    token = version + '-' + Math.floor(t / Number($('interval').value))
  if (!saved && lastHit === token) return
  if (!saved) lastHit = token
  const width = Math.min(720, canvas.width),
    height = Math.round((width * canvas.height) / canvas.width)
  entries.unshift({
    id: ++cursor,
    saved,
    source: srcKind,
    second: t,
    model: $('model').value,
    threshold: +$('threshold').value,
    count: +$('count').textContent,
    score: $('score').textContent,
    ms: parseInt($('speed').textContent),
    src: thumbnail(canvas, width, height),
  })
  if (entries.length > 120) {
    const oldest = entries.findLastIndex((e) => !e.saved)
    entries.splice(oldest < 0 ? 120 : oldest, 1)
  }
  activity()
  if (!$('log').hidden) renderLog()
}
async function analyze() {
  if (!session || !media || media === frame) return
  if (busy) {
    pending = true
    return
  }
  if (media === video && video.readyState < 2) return
  busy = true
  const current = version
  try {
    const timestamp = media === video ? video.currentTime : 0
    const w = media.videoWidth || media.naturalWidth,
      h = media.videoHeight || media.naturalHeight
    const scale = Math.min(1, 1280 / Math.max(w, h))
    stageFrame.width = Math.max(1, Math.round(w * scale))
    stageFrame.height = Math.max(1, Math.round(h * scale))
    stageFrame
      .getContext('2d')
      .drawImage(media, 0, 0, stageFrame.width, stageFrame.height)
    ic.imageSmoothingQuality = 'high'
    ic.drawImage(stageFrame, 0, 0, 320, 320)
    const pixels = ic.getImageData(0, 0, 320, 320).data,
      x = new Float32Array(307200)
    for (let i = 0; i < 102400; i++)
      for (let c = 0; c < 3; c++) x[i + c * 102400] = pixels[4 * i + c] / 255
    const start = performance.now()
    const out = await session.run({
      [session.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, 320, 320]),
    })
    if (current !== version) return
    frameTime = timestamp
    frame.width = stageFrame.width
    frame.height = stageFrame.height
    fc.drawImage(stageFrame, 0, 0)
    $('speed').textContent = Math.round(performance.now() - start) + ' ms'
    boxes = decode(out[session.outputNames[0]].data)
    $('state').textContent =
      media === video && !video.paused ? 'Running' : 'Ready'
    ready = true
    paint()
    capture(frameTime)
  } catch (e) {
    fail('Inference failed. Reload this page in a recent browser.', e)
    video.pause()
  } finally {
    busy = false
    if (pending || (media === video && !video.paused)) {
      pending = false
      requestAnimationFrame(analyze)
    }
  }
}
function fail(msg, e) {
  $('message').textContent = msg
  $('state').textContent = 'Error'
  console.error(e)
}
function reset() {
  finishRecording()
  ready = false
  $('savePoint').disabled = $('save').disabled = $('duel').disabled = true
  version++
  media = null
  boxes = []
  video.pause()
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  video.srcObject = null
  video.removeAttribute('src')
  video.load()
  if (url) URL.revokeObjectURL(url)
  url = null
  $('camera').lastChild.textContent = 'Live camera'
  $('message').textContent = ''
  $('seek').value = 0
  $('count').textContent = $('score').textContent = '—'
  $('list').textContent = 'Preparing frame…'
  $('state').textContent = 'Loading…'
  $('speed').textContent = '—'
  $('total').textContent = '0'
  $('play').innerHTML = icon('play')
  fill('seek')
  canvas.width = 960
  canvas.height = 540
  canvas.style.backgroundImage = 'none'
}
function controls(type, caption, movie) {
  srcKind = type
  $('source').textContent = caption
  $('recVideo').disabled = type === 'PHOTO' || !canRecord
  $('back').disabled = $('forward').disabled = $('rate').disabled = !movie
  video.playbackRate = 1
  $('rate').textContent = '1×'
  markScene()
  $('seek').disabled = $('play').disabled = !movie
  $('clock').textContent = movie ? '0:00' : type === 'CAMERA' ? 'LIVE' : 'STILL'
}
function sample(n = 0, autoplay = false) {
  pendingScene = n * 4 + 0.01
  reset()
  canvas.style.backgroundImage = 'url(road' + n + '.jpg)'
  controls('Sample', 'Sample video', true)
  media = video
  const id = version
  fetch('demo.mp4?v=2')
    .then((r) => r.blob())
    .then((blob) => {
      if (id === version) {
        url = URL.createObjectURL(blob)
        video.src = url
        if (autoplay) video.play().catch(() => {})
      }
    })
    .catch(() => {
      if (id === version) video.src = 'demo.mp4?v=2'
    })
}
$('demo').onclick = () => playSample(0)
$('upload').onclick = () => $('file').click()
$('file').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  reset()
  e.target.value = ''
  const id = version
  url = URL.createObjectURL(file)
  if (file.type.startsWith('image/')) {
    controls('PHOTO', file.name, false)
    const img = new Image()
    img.src = url
    try {
      await img.decode()
      if (version === id) {
        media = img
        analyze()
      }
    } catch (e) {
      if (version === id) fail('Image unavailable. Try JPG or PNG.', e)
    }
  } else {
    controls('VIDEO', file.name, true)
    media = video
    video.src = url
  }
}
$('camera').onclick = async () => {
  if (stream) return sample()
  const id = version
  let device
  try {
    device = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: $('cameraChoice').value } },
      audio: false,
    })
    if (id !== version || $('detector').hidden) {
      device.getTracks().forEach((t) => t.stop())
      return
    }
    reset()
    stream = device
    controls('CAMERA', 'Camera · Live', false)
    $('camera').lastChild.textContent = 'Stop'
    media = video
    video.srcObject = stream
    await video.play()
  } catch (e) {
    if (device) {
      device.getTracks().forEach((t) => t.stop())
      sample()
    }
    $('message').textContent =
      'Camera unavailable. Allow camera access over HTTPS or upload a file.'
  }
}
video.onerror = () => {
  if (video.getAttribute('src'))
    fail('Unsupported video. Try an H.264 MP4 or WebM.', video.error)
}
$('play').onclick = () =>
  video.paused
    ? video.play().catch((e) => fail('Cannot play this video.', e))
    : video.pause()
video.onplay = () => {
  $('play').innerHTML = icon('pause')
  analyze()
}
video.onpause = () => {
  $('play').innerHTML = icon('play')
  finishRecording()
  if (media === video) analyze()
}
video.onloadeddata = () => {
  if (!stream && media === video && video.duration > 0.02)
    video.currentTime = srcKind === 'Sample' ? pendingScene : 0.01
  else analyze()
}
video.onseeked = () => {
  if (media === video) analyze()
}
video.onloadedmetadata = video.ontimeupdate = () => {
  if (media !== video || stream || !Number.isFinite(video.duration)) return
  $('seek').max = video.duration
  $('seek').value = video.currentTime
  fill('seek')
  markScene()
  $('clock').textContent =
    time(video.currentTime) + ' / ' + time(video.duration)
}
$('seek').oninput = (e) => {
  fill('seek')
  video.currentTime = +e.target.value
}
$('boxes').onclick = () => {
  show = !show
  toggle('boxes', show)
  paint()
}
$('threshold').oninput = () => {
  fill('threshold')
  updatePreset()
  $('level').textContent = $('threshold').value + '%'
  paint()
}
$('model').onchange = () => {
  if (!experiment) return
  $('threshold').value =
    100 * experiment.results[$('model').value].validation.threshold
  $('threshold').oninput()
}
$('save').onclick = () => {
  if (!media || !session || $('count').textContent === '—') return
  const a = document.createElement('a')
  a.download = 'roadsense-frame.png'
  a.href = canvas.toDataURL()
  a.click()
}
function fill(id) {
  const el = $(id)
  el.style.setProperty(
    '--fill',
    (100 * (el.value - el.min)) / (el.max - el.min) + '%',
  )
}
const scenes = ['City highway', 'Forest road', 'Broken asphalt', 'Rural bend']
function markScene() {
  const n =
    srcKind === 'Sample' ? Math.min(3, Math.floor(video.currentTime / 4)) : -1
  Array.from($('scenes').children).forEach((el, i) =>
    el.classList.toggle('active', i === n),
  )
  if (n >= 0) $('source').textContent = 'Sample 0' + (n + 1) + ' · ' + scenes[n]
}
function playSample(n) {
  if (srcKind !== 'Sample' || video.readyState < 2) {
    sample(n, true)
    return
  }
  video.pause()
  video.currentTime = n * 4 + 0.01
  if (n === 0) video.play().catch(() => {})
}
scenes.forEach((name, i) => {
  const button = document.createElement('button')
  button.className = 'scene'
  button.innerHTML =
    '<img src="road' +
    i +
    '.jpg" alt=""><span>' +
    name +
    '</span><small>' +
    time(i * 4) +
    '</small>' +
    icon('check')
  button.onclick = () => {
    if (srcKind === 'Sample' && video.readyState >= 2) {
      video.pause()
      video.currentTime = i * 4 + 0.01
    } else sample(i)
    $('screen').scrollIntoView({ block: 'nearest' })
  }
  $('scenes').append(button)
})
$('rate').onclick = () => {
  const r = video.playbackRate
  video.playbackRate = r === 1 ? 1.5 : r === 1.5 ? 2 : r === 2 ? 0.5 : 1
  $('rate').textContent = video.playbackRate + '×'
}
$('full').onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen()
  const screen = $('screen')
  if (screen.requestFullscreen && !screen.classList.contains('expanded')) {
    try {
      await screen.requestFullscreen()
      return
    } catch {}
  }
  screen.classList.toggle('expanded')
}
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $('screen').classList.remove('expanded')
})
$('default').onclick = () => {
  $('model').value = $('initialModel').value
  $('model').onchange()
  show = true
  toggle('boxes', true)
  paint()
}
$('prefs').onclick = () => $('settings').showModal()
document
  .querySelectorAll('[data-close]')
  .forEach((el) => (el.onclick = () => el.closest('dialog').close()))
$('light').onclick = () => {
  toggle('light')
  document.documentElement.classList.toggle('light', enabled('light'))
}
$('record').onclick = () => toggle('record')
$('labels').onclick = () => {
  toggle('labels')
  paint()
}
function tab(which) {
  if (which !== 'lab') {
    finishRecording()
    if (stream) {
      version++
      pending = false
      video.pause()
      stream.getTracks().forEach((t) => t.stop())
      stream = null
      video.srcObject = null
      media = frame
      $('camera').lastChild.textContent = 'Live camera'
      controls('PHOTO', 'Camera · Snapshot', false)
      $('state').textContent = 'Ready'
    } else video.pause()
  }
  for (const [id, pane] of Object.entries({
    lab: 'detector',
    duel: 'comparePage',
    study: 'report',
    history: 'log',
  })) {
    $(pane).hidden = id !== which
    $(id).classList.toggle('active', id === which)
    $(id).setAttribute('aria-current', id === which ? 'page' : 'false')
  }
  if (which === 'lab' && media === video && video.paused && !ready) analyze()
  if (which === 'duel') openCompare()
  if (which === 'history') renderLog()
  if (which === 'study') {
    $('compare').value = $('model').value
    metrics()
  }
  window.scrollTo(0, 0)
}
for (const id of ['lab', 'duel', 'study', 'history'])
  $(id).onclick = () => tab(id)
window.addEventListener('pagehide', () => {
  if (stream) sample()
})
function filtered() {
  const i = $('filter').selectedIndex
  return entries.filter(
    (x) =>
      i === 0 || (i === 3 ? x.saved : i === 1 ? x.count > 0 : x.count === 0),
  )
}
function renderLog() {
  const items = filtered()
  $('nFrames').textContent = items.length
  $('positiveFrames').textContent = items.filter((e) => e.count > 0).length
  $('peak').textContent = Math.max(0, ...items.map((e) => e.count))
  $('print').disabled = !items.length
  $('gallery').replaceChildren()
  $('clear').disabled = !entries.length
  $('csv').disabled = !items.length
  $('logcount').textContent =
    items.length + ' snapshot' + (items.length === 1 ? '' : 's')
  if (!items.length)
    $('gallery').innerHTML =
      '<div class="empty">No snapshots for this view.</div>'
  for (const x of items) {
    const card = document.createElement('button')
    const title = (x.saved ? '★ ' : '') + x.source + ' · ' + time(x.second)
    card.className = 'snap'
    card.innerHTML =
      '<img alt=""><div>' +
      title +
      '<small>' +
      x.model +
      ' · ' +
      x.count +
      ' detected</small></div>'
    card.firstChild.src = x.src
    card.onclick = () => previewEntry(x)
    $('gallery').append(card)
  }
}
$('clear').onclick = () => $('confirm').showModal()
$('erase').onclick = () => {
  entries = []
  activity()
  lastHit = ''
  renderLog()
  $('still').removeAttribute('src')
  $('download').removeAttribute('href')
  $('confirm').close()
}
$('filter').onchange = renderLog
$('csv').onclick = () => {
  const rows = [
    'snapshot,source,second,model,cutoff_percent,detected,top_score,inference_ms',
  ]
  filtered().forEach((x) =>
    rows.push(
      [
        x.id,
        x.source,
        x.second,
        x.model,
        x.threshold,
        x.count,
        x.score,
        x.ms,
      ].join(','),
    ),
  )
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([rows.join('\r\n')], { type: 'text/csv' }),
  )
  a.download = 'RoadSense-session.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
let metric = 'f1'
const fmt = (x) => (100 * x).toFixed(1) + '%'
const names = {
  ANN: 'Neural network',
  'Decision tree': 'Decision tree',
  YOLO11n: 'YOLO11n baseline',
  'Logistic regression': 'Logistic regression',
}
function metrics() {
  if (!experiment) return
  const selected = $('compare').value
  const t = experiment.results[selected].test
  $('rings').innerHTML = ['precision', 'recall', 'f1']
    .map(
      (k, i) =>
        '<div><div class="donut"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" stroke="var(--line)" stroke-width="8" fill="none"/><circle cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="' +
        100 * t[k] +
        ' 100" stroke-linecap="round" fill="none" stroke-width="8" stroke="var(--' +
        ['mint', 'blue', 'accent'][i] +
        ')"/></svg><b>' +
        fmt(t[k]) +
        '</b></div>' +
        ['Precision', 'Recall', 'F1 score'][i] +
        '</div>',
    )
    .join('')
  $('errors').innerHTML = [
    ['Matched', t.tp],
    ['False alarms', t.fp],
    ['Missed', t.fn],
  ]
    .map(([k, v]) => '<div><b>' + v + '</b>' + k + '</div>')
    .join('')
  $('bars').replaceChildren()
  for (const [id, r] of Object.entries(experiment.results).sort(
    (a, b) => b[1].test[metric] - a[1].test[metric],
  )) {
    const el = document.createElement('button')
    const p = fmt(r.test[metric])
    el.classList.toggle('active', id === selected)
    el.innerHTML =
      '<div class="row">' +
      names[id] +
      '<b>' +
      p +
      '</b></div><span><i style="width:' +
      p +
      '"></i></span>'
    el.onclick = () => {
      $('compare').value = id
      metrics()
    }
    $('bars').append(el)
  }
}
$('compare').innerHTML = $('model').innerHTML
$('compare').onchange = metrics
$('use').onclick = () => {
  $('model').value = $('compare').value
  $('model').onchange()
  tab('lab')
}
$('rank').onclick = (e) => {
  if (!e.target.dataset.metric) return
  metric = e.target.dataset.metric
  for (const el of $('rank').children)
    el.classList.toggle('active', el === e.target)
  metrics()
}
$('epochrange').oninput = () => {
  if (!experiment) return
  const i = +$('epochrange').value
  $('marker').setAttribute('cx', 36 + ((i - 1) * 540) / 26)
  $('marker').setAttribute(
    'cy',
    175 - (145 * (experiment.ann.history[i - 1][1] - 0.28)) / 0.25,
  )
  $('epoch').textContent = i
  $('lossvalue').textContent = experiment.ann.history[i - 1]
    .map((x) => x.toFixed(3))
    .join(' / ')
  fill('epochrange')
}
async function start() {
  initStudio()
  fill('threshold')
  sample()
  experiment = await (await fetch('experiment.json')).json()
  $('model').onchange()
  metrics()
  const history = experiment.ann.history
  for (let i = 0; i < 2; i++) {
    const path = history
      .map(
        (pair, k) =>
          (k ? 'L' : 'M') +
          (36 + (k * 540) / (history.length - 1)) +
          ' ' +
          (175 - (145 * (pair[i] - 0.28)) / 0.25),
      )
      .join(' ')
    $('curve' + i).setAttribute('d', path)
  }
  $('epochrange').oninput()
  ort.env.wasm.numThreads = 1
  session = await ort.InferenceSession.create('pothole2v_320.onnx', {
    executionProviders: ['wasm'],
  })
  analyze()
}
window.addEventListener('DOMContentLoaded', () =>
  start().catch((e) =>
    fail(
      'Could not load the model. Use the hosted link or a local HTTP server.',
      e,
    ),
  ),
)
