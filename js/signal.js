import { eventTypes, waveform } from './science.js';

// Width and height are logical pixels. The caller owns the backing store.
export function renderSignal(g, w, h, dpr, sample, { hover = null, poster = false } = {}) {
  if (w < 80 || h < 36) return;
  const { event, active, progress, playing, reduced, colors, series, a, b } = sample;
  const count = series.length - 1;
  const left = 33, right = 11;
  const top = poster ? 10 : 8, bottom = poster ? 21 : 17;
  const ww = w - left - right, hh = h - top - bottom;
  const mid = top + hh / 2;
  const yOf = value => mid - hh * .45 * value;
  const snap = x => (Math.floor(x * dpr) + .5) / dpr;
  const xx = snap(left + ww * progress);
  g.save();
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);

  // Y-axis ticks
  g.font = '500 ' + (poster ? 13 : 10) + 'px ui-monospace, "SF Mono", Menlo, monospace';
  g.textBaseline = 'middle';
  g.textAlign = 'right';
  g.fillStyle = '#9399b2';
  g.fillText('+1', left - 7, top + 2);
  g.fillStyle = '#a6adc8';
  g.fillText('0', left - 7, mid);
  g.fillStyle = '#9399b2';
  g.fillText('−1', left - 7, top + hh - 2);

  // Horizontal precision grid
  g.lineWidth = 0.75;
  for (let i = 0; i <= 4; i++) {
    const yy = top + (hh * i) / 4;
    g.save();
    if (i === 2) {
      g.strokeStyle = 'rgba(147, 153, 178, 0.22)';
      g.setLineDash([3, 3]);
    } else {
      g.strokeStyle = 'rgba(205, 214, 244, 0.05)';
    }
    g.beginPath();
    g.moveTo(left, yy);
    g.lineTo(w - right, yy);
    g.stroke();
    g.restore();
  }

  // Vertical time divisions
  const e = eventTypes[event],
    divisions = w < 420 ? 4 : 8;
  for (let i = 0; i <= divisions; i++) {
    const xx = left + (ww * i) / divisions;
    g.strokeStyle = 'rgba(205, 214, 244, 0.045)';
    g.beginPath();
    g.moveTo(xx, top);
    g.lineTo(xx, top + hh);
    g.stroke();
    if (i % 2 === 0 || divisions === 4) {
      g.fillStyle = '#9399b2';
      g.textAlign = i === 0 ? 'left' : i === divisions ? 'right' : 'center';
      const minutes = e.duration * i / divisions / 60;
      g.fillText(minutes + 'm', xx, h - (poster ? 8 : 6));
    }
  }


  const differential = new Path2D();
  const incoming = new Path2D();
  for (let i = 0; i <= count; i++) {
    const [plus, cross] = series[i];
    const x = left + ww * i / count;
    incoming.lineTo(x, yOf(plus));
    differential.lineTo(x, yOf(a * plus + b * cross));
  }
  const area = new Path2D(differential);
  area.lineTo(left + ww, mid);
  area.lineTo(left, mid);
  area.closePath();
  const fill = g.createLinearGradient(0, top, 0, top + hh);
  fill.addColorStop(0, colors.diff + '33');
  fill.addColorStop(.5, colors.diff + '05');
  fill.addColorStop(1, colors.diff + '33');

  function paintTraces(x0, x1, opacity, glow) {
    if (x1 <= x0) return;
    g.save();
    g.beginPath();
    g.rect(x0, 0, x1 - x0, top + hh + 3);
    g.clip();
    g.globalAlpha = opacity;
    g.fillStyle = fill;
    g.fill(area);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = colors.plus;
    g.lineWidth = poster ? 1.7 : 1.35;
    g.stroke(incoming);
    g.strokeStyle = colors.diff;
    g.lineWidth = poster ? 2.1 : 1.75;
    if (glow) {
      g.shadowColor = colors.diff + '78';
      g.shadowBlur = 5 * dpr;
    }
    g.stroke(differential);
    g.restore();
  }

  if (active) {
    const start = Math.max(left, xx - Math.min(ww * .28, 120));
    if (xx > start) {
      const sweep = g.createLinearGradient(start, 0, xx, 0);
      sweep.addColorStop(0, colors.accent + '00');
      sweep.addColorStop(.86, colors.accent + '13');
      sweep.addColorStop(1, colors.accent + '32');
      g.fillStyle = sweep;
      g.fillRect(start, top, xx - start, hh);
    }
    paintTraces(left - 2, xx, 1, true);
    paintTraces(xx, w - right + 2, .6, false);
  } else {
    paintTraces(left - 2, w - right + 2, 1, false);
  }

  const dot = (x, y, radius, color) => {
    g.beginPath();
    g.arc(x, y, radius, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  };
  if (hover !== null) {
    const hx = snap(left + hover * ww);
    const [plus, cross] = waveform(event, hover);
    const value = a * plus + b * cross;
    g.save();
    g.strokeStyle = '#cdd6f48c';
    g.lineWidth = 1;
    g.setLineDash([2.5, 3]);
    g.beginPath();
    g.moveTo(hx, top);
    g.lineTo(hx, top + hh);
    g.stroke();
    g.setLineDash([]);
    for (const [y, color] of [[yOf(plus), colors.plus], [yOf(value), value < 0 ? colors.negative : colors.diff]]) {
      dot(hx, y, 3.25, color);
      dot(hx, y, 1.85, '#181825');
    }
    g.restore();
  }

  const head = g.createLinearGradient(0, top, 0, top + hh);
  head.addColorStop(0, colors.accent);
  head.addColorStop(1, colors.accent + '77');
  g.fillStyle = head;
  const stroke = Math.max(1, Math.round((poster ? 1.5 : 1) * dpr));
  const x0 = Math.round(xx * dpr - stroke / 2) / dpr;
  const center = x0 + stroke / (2 * dpr);
  g.fillRect(x0, top, stroke / dpr, hh + 1);
  g.fillStyle = colors.accent;
  g.beginPath();
  g.moveTo(center-3.5, top-3);
  g.lineTo(center+3.5, top-3);
  g.lineTo(center, top+3);
  g.closePath();
  g.fill();
  if (active) {
    const [plus, cross] = waveform(event, progress);
    const value = a * plus + b * cross;
    const tint = value < 0 ? colors.negative : colors.diff;
    const breath = playing && !reduced && !poster ? 1 + .85 * Math.sin(progress * Math.PI * 20) : 0;
    dot(center, yOf(plus), 2.45, colors.plus);
    dot(center, yOf(value), 5.65 + breath, tint + '44');
    dot(center, yOf(value), 2.85, tint);
  }
  g.restore();
}
