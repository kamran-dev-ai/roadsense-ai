const icons = {
  compare: 'M3 4h7v16H3zM14 4h7v16h-7z',
  keyboard:
    'M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15h8',
  print: 'M6 9V3h12v6m0 9h3V9H3v9h3m0-4h12v7H6zM17 11h1',
  back: 'M5 5v14M19 5 9 12l10 7z',
  forward: 'M19 5v14M5 5l10 7-10 7z',
  monitor:
    'M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4M7 8h10v8H7z',
  chart: 'M4 4v16h17M9 15v-4m5 4V5m5 10V8',
  history: 'M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v6l3 2',
  settings:
    'M4 6h3m4 0h9M4 12h10m4 0h2M4 18h4m4 0h8M7 4h4v4H7zM14 10h4v4h-4zM8 16h4v4H8z',
  camera:
    'M3 6h11a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM15 10l7-4v12l-7-4',
  upload: 'M4 15v5h16v-5M12 16V3m-6 6 6-6 6 6',
  save: 'M4 16v4h16v-4M12 3v12m-6-6 6 6 6-6',
  expand: 'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
  play: 'M6 4v16l13-8z',
  pause: 'M6 4h3v16H6zM15 4h3v16h-3z',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  cross:
    'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 2v5m0 10v5M2 12h5m10 0h5M11 12h2',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  chip: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  film: 'M3 5h18v14H3zM7 5v14M17 5v14M3 10h4m10 0h4M3 14h4m10 0h4',
  photo: 'M4 4h16v16H4zM4 16l5-5 4 4 2-2 5 5M15 9h.5',
  close: 'M6 6l12 12m0-12L6 18',
  down: 'M6 9l6 6 6-6',
  reset: 'M4 10a8 8 0 1 1 1 7m-1-13v6h6',
  trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  check: 'M4 12l5 5L20 6',
  eye: 'M2 12Q12-4 22 12Q12 28 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  box: 'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  folder: 'M3 5h7l2 3h9v12H3z',
  warn: 'M12 3 2 21h20zM12 10v4m0 3v.5',
  spark: 'M2 12h5l3-9 4 18 3-9h5',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  next: 'M9 5l7 7-7 7',
}
function icon(name) {
  return (
    '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="' +
    icons[name] +
    '"/></svg>'
  )
}
document
  .querySelectorAll('[data-icon]')
  .forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)))
