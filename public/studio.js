// Keep the displayed frame and its detections together while inference is running.
const stageFrame = document.createElement('canvas')
const palette = {
  Orange: '#ff8445',
  Mint: '#54ebbb',
  Blue: '#72caff',
  Yellow: '#ffe75d',
}
let boxColor = palette.Orange
const prefKey = 'roadsense.preferences.v1'
const defaults = {
  initialModel: 'ANN',
  cameraChoice: 'environment',
  interval: '1',
  weight: '1',
  lineStyle: 'full',
  record: true,
  labels: true,
  light: false,
  color: palette.Orange,
}
function initStudio() {
  $('initialModel').innerHTML = $('model').innerHTML
  let prefs = defaults
  try {
    prefs = { ...defaults, ...JSON.parse(localStorage.getItem(prefKey)) }
  } catch {}
  for (const [name, col] of Object.entries(palette)) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.setAttribute('aria-label', name)
    btn.dataset.color = col
    btn.style.backgroundColor = col
    btn.onclick = () => {
      chooseColor(col)
      savePrefs()
      paint()
    }
    $('palette').append(btn)
  }
  restorePrefs(prefs)
  for (const id of ['record', 'labels', 'light']) {
    $(id).addEventListener('click', () => {
      savePrefs()
      $('interval').disabled = !enabled('record')
    })
  }
  $('settings').addEventListener('change', (e) => {
    if (e.target.id === 'initialModel') {
      $('model').value = e.target.value
      $('model').onchange()
    }
    if (e.target.id === 'interval') lastHit = ''
    savePrefs()
    paint()
  })
  $('restore').onclick = () => {
    restorePrefs(defaults)
    savePrefs()
    $('default').click()
  }
  $('mobileprefs').onclick = () => $('prefs').click()
  $('prefs').onclick = () => {
    $('settings').showModal()
    $('settings').querySelector('.preferenceBody').scrollTop = 0
  }

  $('presets').onclick = (e) => {
    if (!e.target.dataset.preset || !experiment) return
    $('threshold').value = cuts()[e.target.dataset.preset]
    $('threshold').oninput()
  }
  activity()
}
function chooseColor(col) {
  boxColor = Object.values(palette).includes(col) ? col : defaults.color
  for (const button of $('palette').children)
    button.setAttribute('aria-pressed', button.dataset.color === boxColor)
}
function restorePrefs(config) {
  for (const [id, value] of Object.entries(defaults)) {
    if (id === 'color') {
      chooseColor(config.color)
      continue
    }
    if (typeof value === 'boolean') {
      toggle(id, config[id] === true)
      continue
    }
    $(id).value = config[id]
    if (!$(id).value) $(id).value = value
  }
  $('interval').disabled = !enabled('record')
  document.documentElement.classList.toggle('light', enabled('light'))
  $('model').value = $('initialModel').value
}
function savePrefs() {
  const data = { color: boxColor }
  for (const [id, value] of Object.entries(defaults)) {
    if (id !== 'color')
      data[id] = typeof value === 'boolean' ? enabled(id) : $(id).value
  }
  try {
    localStorage.setItem(prefKey, JSON.stringify(data))
  } catch {}
}
function cuts() {
  const model = $('model').value
  return {
    sensitive: 5,
    balanced: Math.round(experiment.results[model].validation.threshold * 100),
    strict: 75,
  }
}
function updatePreset() {
  if (!experiment) return
  const values = cuts()
  for (const btn of $('presets').children) {
    btn.setAttribute(
      'aria-pressed',
      values[btn.dataset.preset] === +$('threshold').value,
    )
  }
}
function outline(c, x, y, w, h) {
  if ($('lineStyle').value === 'full') {
    c.strokeRect(x, y, w, h)
    return
  }
  const n = Math.min(w, h) * 0.29
  c.beginPath()
  for (const sx of [1, -1])
    for (const sy of [1, -1]) {
      const a = sx === 1 ? x : x + w,
        b = sy === 1 ? y : y + h
      c.moveTo(a + sx * n, b)
      c.lineTo(a, b)
      c.lineTo(a, b + sy * n)
    }
  c.stroke()
}
function refreshHUD(found) {
  $('savePoint').disabled = $('save').disabled = $('duel').disabled = false
  $('hudModel').textContent = $('model').selectedOptions[0].textContent.trim()
  $('hudCount').textContent = found.length + ' detected'
  $('hudScore').textContent = 'Top score  ' + $('score').textContent
}
function inspectBox(b, i) {
  if (!stream) video.pause()
  const W = frame.width,
    H = frame.height,
    w = (b.r - b.l) * W,
    h = (b.b - b.t) * H
  const x = Math.max(0, b.l * W - w * 0.18),
    y = Math.max(0, b.t * H - h * 0.25)
  const cropW = Math.max(1, Math.min(W - x, w * 1.36)),
    cropH = Math.max(1, Math.min(H - y, h * 1.5))
  $('detailImage').src = thumbnail(
    frame,
    Math.ceil(cropW),
    Math.ceil(cropH),
    x,
    y,
    cropW,
    cropH,
  )
  $('boxTitle').textContent = 'Pothole ' + String(i + 1).padStart(2, '0')
  $('dimensions').textContent = Math.round(w) + ' × ' + Math.round(h) + ' px'
  $('detailScores').replaceChildren()
  for (const [name, key] of Object.entries(keys)) {
    const row = document.createElement('div')
    row.className = 'row'
    row.innerHTML =
      '<span>' +
      name +
      '</span><i><b style="width:' +
      percent(b[key]) +
      '"></b></i><strong>' +
      percent(b[key]) +
      '</strong>'
    $('detailScores').append(row)
  }
  $('inspect').showModal()
}

// Both models receive a copy of the same pixels and proposals, even if the video has moved on.
const frozen = document.createElement('canvas')
let candidates = []
function openCompare() {
  if (!ready) return
  frozen.width = frame.width
  frozen.height = frame.height
  frozen.getContext('2d').drawImage(frame, 0, 0)
  candidates = boxes.slice()
  $('pair').replaceChildren()
  for (const side of ['A', 'B']) {
    const card = document.createElement('article')
    card.innerHTML =
      '<div class="row"><b>' +
      side +
      '</b><select aria-label="Model ' +
      side +
      '" id="model' +
      side +
      '">' +
      $('model').innerHTML +
      '</select></div><canvas id="canvas' +
      side +
      '" aria-label="Detection result ' +
      side +
      '"></canvas><div class="resultline" id="result' +
      side +
      '"></div>'
    $('pair').append(card)
    const select = $('model' + side)
    select.value =
      side === 'A'
        ? $('model').value
        : $('model').value === 'YOLO11n'
          ? 'ANN'
          : 'YOLO11n'
    select.onchange = drawPair
  }
  drawPair()
}
function drawPair() {
  const sets = []
  for (const side of ['A', 'B']) {
    const model = $('model' + side).value,
      key = keys[model]
    const cutoff = experiment.results[model].validation.threshold
    const view = $('canvas' + side),
      c = view.getContext('2d')
    const W = (view.width = frozen.width),
      H = (view.height = frozen.height)
    c.drawImage(frozen, 0, 0)
    const items = candidates.filter((b) => b[key] >= cutoff)
    sets.push(new Set(items))
    const color = side === 'A' ? '#ff8445' : '#57e7c1'
    c.strokeStyle = color
    c.lineWidth = Math.max(2, W / 280)
    c.font = 'bold ' + Math.round(W / 35) + 'px Arial'
    for (const b of items) {
      const x = b.l * W,
        y = b.t * H
      outline(c, x, y, W * (b.r - b.l), H * (b.b - b.t))
      const txt = percent(b[key]),
        tagWidth = c.measureText(txt).width + W / 65
      const left = Math.min(x, W - tagWidth),
        top = Math.max(0, y - W / 26)
      c.fillStyle = color
      c.fillRect(left, top, tagWidth, W / 26)
      c.fillStyle = '#091216'
      c.fillText(txt, left + W / 130, top + W / 34)
    }
    const top = items.length
      ? percent(Math.max(...items.map((b) => b[key])))
      : '—'
    $('result' + side).innerHTML =
      '<div>Boxes<strong>' +
      items.length +
      '</strong></div><div>Top score<strong>' +
      top +
      '</strong></div><div>Model cutoff<strong>' +
      percent(cutoff) +
      '</strong></div>'
  }
  const common = [...sets[0]].filter((b) => sets[1].has(b)).length
  const counts = [sets[0].size - common, common, sets[1].size - common]
  ;['leftOnly', 'shared', 'rightOnly'].forEach((id, i) => {
    $(id).textContent = counts[i]
    document.querySelectorAll('.matchbar span')[i].style.flex = counts[i]
  })
}
$('changeFrame').onclick = () => tab('lab')
$('exportPair').onclick = () => {
  const out = document.createElement('canvas'),
    c = out.getContext('2d')
  const height = Math.min(850, Math.round((780 * frozen.height) / frozen.width))
  const width = Math.round((height * frozen.width) / frozen.height)
  out.width = 1640
  out.height = height + 220
  c.fillStyle = '#10141a'
  c.fillRect(0, 0, out.width, out.height)
  c.font = 'bold 32px Arial'
  c.fillStyle = 'white'
  c.fillText('RoadSense AI   /   Model comparison', 30, 52)
  for (const [side, x] of [
    ['A', 30],
    ['B', 830],
  ]) {
    c.fillStyle = side === 'A' ? '#ff8445' : '#57e7c1'
    c.font = 'bold 26px Arial'
    c.fillText(
      side + '    ' + $('model' + side).selectedOptions[0].textContent.trim(),
      x,
      110,
    )
    c.drawImage($('canvas' + side), x + (780 - width) / 2, 130, width, height)
    c.font = '24px Arial'
    c.fillStyle = 'white'
    c.fillText(
      Array.from($('result' + side).children)
        .map((el) => el.firstChild.textContent + ' ' + el.lastChild.textContent)
        .join('     •     '),
      x,
      height + 184,
    )
  }
  const a = document.createElement('a')
  a.href = out.toDataURL()
  a.download = 'RoadSense-comparison.png'
  a.click()
}
function previewEntry(x) {
  $('still').src = $('download').href = x.src
  $('download').download = 'RoadSense-' + x.id + '.jpg'
  $('detail').textContent =
    x.model + ' · ' + x.threshold + '% cutoff · ' + x.ms + ' ms'
  $('review').showModal()
}
function activity() {
  const items = entries.slice(0, 36).reverse()
  $('samples').textContent =
    entries.length + ' ' + (entries.length === 1 ? 'frame' : 'frames')
  $('frameRoll').replaceChildren()
  for (const x of entries.slice(0, 5)) {
    const el = document.createElement('button')
    el.title = 'Review ' + time(x.second)
    el.innerHTML = '<img alt="Review frame"><span>' + time(x.second) + '</span>'
    el.firstChild.src = x.src
    el.onclick = () => previewEntry(x)
    $('frameRoll').append(el)
  }
  $('trace').replaceChildren()
  $('trace').hidden = items.length === 1
  const peak = Math.max(1, ...items.map((x) => x.count))
  if (!items.length) {
    $('trace').textContent = 'No snapshots yet'
    return
  }
  for (const x of items) {
    const b = document.createElement('button')
    b.title = time(x.second) + ' · ' + x.count + ' detections'
    b.setAttribute('aria-label', b.title)
    b.style.setProperty('--height', Math.max(7, (100 * x.count) / peak) + '%')
    b.className = x.saved ? 'saved' : ''
    b.onclick = () => previewEntry(x)
    $('trace').append(b)
  }
}
$('savePoint').onclick = () => {
  capture(frameTime, true)
  $('savePoint').innerHTML = icon('check') + 'Saved'
  setTimeout(
    () => ($('savePoint').innerHTML = icon('bookmark') + 'Save frame'),
    1200,
  )
}
$('print').onclick = () => window.print()
function step(seconds) {
  if ($('seek').disabled || !Number.isFinite(video.duration)) return
  video.pause()
  video.currentTime = Math.min(
    video.duration,
    Math.max(0, video.currentTime + seconds),
  )
}
$('back').onclick = () => step(-0.5)
$('forward').onclick = () => step(0.5)
const exitPresentation = () => {
  $('screen').classList.remove('presenting', 'expanded')
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
}
$('leave').onclick = exitPresentation
$('present').onclick = () => {
  $('screen').classList.add('presenting')
  $('full').click()
}
$('full').addEventListener(
  'click',
  () => {
    if (
      !$('screen').classList.contains('expanded') &&
      !document.fullscreenElement
    )
      return
    if (document.fullscreenElement) $('screen').classList.remove('presenting')
  },
  true,
)
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) $('screen').classList.remove('presenting')
})
const shortcuts = [
  ['Play / pause', 'Space'],
  ['Step 0.5 seconds', '←  →'],
  ['Toggle boxes', 'B'],
  ['Save snapshot', 'S'],
  ['Compare models', 'C'],
  ['Presentation', 'P'],
  ['Full screen', 'F'],
  ['Exit', 'Esc'],
]
for (const [label, key] of shortcuts) {
  const row = document.createElement('div')
  row.className = 'row pref'
  row.innerHTML = '<span>' + label + '</span><kbd>' + key + '</kbd>'
  $('keylist').append(row)
}
$('help').onclick = () => $('shortcuts').showModal()
window.addEventListener('keydown', (e) => {
  if (
    e.altKey ||
    e.metaKey ||
    e.ctrlKey ||
    e.repeat ||
    document.querySelector('dialog[open]')
  )
    return
  if (e.key === 'Escape') {
    exitPresentation()
    return
  }
  if ($('detector').hidden || e.target.matches('input,select,textarea')) return
  const key = e.key.toLowerCase()
  if (
    key === ' ' &&
    e.target.matches('button,a') &&
    e.target.matches(':focus-visible') &&
    e.target.id !== 'play'
  )
    return
  const id = {
    ' ': 'play',
    arrowleft: 'back',
    arrowright: 'forward',
    b: 'boxes',
    s: 'savePoint',
    c: 'duel',
    p: 'present',
    f: 'full',
  }[key]
  if (!id) return
  e.preventDefault()
  if (key === 'c') exitPresentation()
  if (key === 'p' && $('screen').classList.contains('presenting'))
    return exitPresentation()
  $(id).click()
})

// Record only the rendered canvas, with no audio or external upload.
const canRecord = Boolean(window.MediaRecorder && canvas.captureStream)
let recorder = null,
  clipURL = null
$('recVideo').hidden = !canRecord
function finishRecording() {
  if (recorder && recorder.state === 'recording') recorder.stop()
}
$('recVideo').onclick = async () => {
  if (recorder) {
    finishRecording()
    return
  }
  if (!ready || media !== video || !canRecord) return
  const chunks = []
  const captureStream = canvas.captureStream(20)
  try {
    const mime = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(
      (t) => MediaRecorder.isTypeSupported(t),
    )
    const currentRecorder = (recorder = new MediaRecorder(
      captureStream,
      mime ? { mimeType: mime } : {},
    ))
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    recorder.onstop = () => {
      const type = currentRecorder.mimeType || chunks[0]?.type || 'video/webm'
      captureStream.getTracks().forEach((track) => track.stop())
      recorder = null
      $('recVideo').setAttribute('aria-pressed', 'false')
      $('recVideo').lastChild.textContent = 'REC'
      if (!chunks.length) {
        $('message').textContent = 'No frames recorded. Play a longer clip.'
        return
      }
      if (clipURL) URL.revokeObjectURL(clipURL)
      clipURL = URL.createObjectURL(new Blob(chunks, { type }))
      $('clipDownload').download =
        'RoadSense-recording.' + (type.includes('mp4') ? 'mp4' : 'webm')
      $('outputVideo').src = $('clipDownload').href = clipURL
      exitPresentation()
      $('clip').showModal()
    }
    recorder.start(1000)
    $('recVideo').setAttribute('aria-pressed', 'true')
    $('recVideo').lastChild.textContent = 'Stop'
    if (video.paused) await video.play()
  } catch {
    finishRecording()
    if (recorder?.state !== 'recording') recorder = null
    captureStream.getTracks().forEach((track) => track.stop())
    $('message').textContent =
      'Recording unavailable. Try a recent Chrome or Edge browser.'
  }
}
$('clip').onclose = () => {
  $('outputVideo').pause()
  $('outputVideo').removeAttribute('src')
  $('outputVideo').load()
  $('clipDownload').removeAttribute('href')
  if (clipURL) URL.revokeObjectURL(clipURL)
  clipURL = null
}
