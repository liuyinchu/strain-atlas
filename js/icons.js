const paths = {
  adjust:
    '<path d="M4 6h5m4 0h7M4 12h10m4 0h2M4 18h3m4 0h9"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
  previous: '<path d="m14.5 5-7 7 7 7"/>',
  next: '<path d="m9.5 5 7 7-7 7"/>',
  collapse: '<path d="M4 8h4V4m12 4h-4V4M4 16h4v4m12-4h-4v4"/>',
  gallery:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="1.4"/><path d="m4 18 5-5 3 3 4-5 5 6"/>',
  book: '<path d="M12 6c-2.7-2.4-6.2-2.2-9-1.2v13.4c3-.8 6.2-.7 9 1.3 2.8-2 6-2.1 9-1.3V4.8C18.2 3.8 14.7 3.6 12 6Zm0 0v13"/>',
  camera: '<path d="M3 8.2h4l1.5-2.9h7L17 8.2h4v11.3H3z"/><circle cx="12" cy="13.6" r="3.25"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5"/>',
  triangle:
    '<path d="m5 17 7-12 7 12H5Z"/><circle cx="5" cy="17" r="1.7"/><circle cx="12" cy="5" r="1.7"/><circle cx="19" cy="17" r="1.7"/>',
  orbit:
    '<ellipse cx="12" cy="12" rx="10" ry="4.7" transform="rotate(-30 12 12)"/><circle cx="12" cy="12" r="2.5"/><path d="M18.7 4.5h.1"/>',
  craft:
    '<path d="m8 11 5-5 5 5-5 5-5-5ZM3 7l3-3 3 3-3 3-3-3Zm12 12 3-3 3 3-3 3-3-3ZM8 9l2 2m4 3 3 3m-9-2-4 4m1-6a5 5 0 0 1 5 5"/>',
  focus:
    '<path d="M8.5 4H4v4.5m11-4.5h5v4.5M20 15v5h-5m-6.5 0H4v-5"/><circle cx="12" cy="12" r="2.6"/>',
  expand: '<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  ruler: '<path d="m3.5 15.5 12-12 5 5-12 12-5-5Zm5-4 2.5 2.5m1-6 2.5 2.5m1-6L18 7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  beam: '<path d="m13 2-8.5 12H11l-1 8 9.5-13H13z"/>',
  play: '<path d="m7 4 13 8-13 8z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M6.5 4.5h4v15h-4zm7 0h4v15h-4z" stroke="none" fill="currentColor"/>',
  chevron: '<path d="m7 10 5 5 5-5"/>',
  mouse: '<rect x="6" y="2.5" width="12" height="19" rx="5.5"/><path d="M12 3v6"/>',
  waveform: '<path d="M2 12h4l2-5 2.5 10L14 3l2.5 16 2.2-7H22"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  optic: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="m16 5 1 3"/>',
  cube: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm-8 4.5L12 12l8-4.5M12 12v9"/>',
  thrust: '<path d="m9 4 6 0 1 7-8 0 1-7Zm1 10-2 5m6-5 2 5m-4-4v6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  external: '<path d="M14 5h5v5m0-5-8.5 8.5M10 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  touch: '<path d="M12 11v8m0-8a2 2 0 1 1 4 0v4.5a4.5 4.5 0 0 1-4.5 4.5H10a4 4 0 0 1-3.6-2.3L5 14.5a1.6 1.6 0 0 1 2.7-1.7L9 14.5V8.5a1.5 1.5 0 1 1 3 0V11Z"/><path d="M7.5 5.5a6.5 6.5 0 0 1 9 0"/>',
  keyboard: '<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><path d="M6.5 9.5h.01M10 9.5h.01M13.5 9.5h.01M17 9.5h.01M8 14.5h8"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.1-5.2L4.5 9m0-4.5V9H9"/>',
};
export function icon(name) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (paths[name] || '') +
    '</svg>'
  );
}
export function icons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = icon(el.dataset.icon);
  });
}
