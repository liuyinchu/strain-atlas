import { icon } from './icons.js?v=2';

const $ = (id) => document.getElementById(id);
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 860px)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const closing = new WeakMap();
let displayedView;

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_SHEET = 'cubic-bezier(0.32, 0.72, 0, 1)';

function animate(element, frames, duration, easing = EASE_OUT) {
  if (motion.matches || !element?.animate) return null;
  return element.animate(frames, { duration, easing });
}

export function softenChange(element, y = 4) {
  if (element)
    animate(
      element,
      [
        { opacity: 0.42, transform: `translateY(${y}px)` },
        { opacity: 1, transform: 'none' },
      ],
      220
    );
}

export function placeSegmented(group) {
  if (!group) return;
  const thumb = group.querySelector('.seg-thumb');
  const active = group.querySelector('[aria-checked="true"], [aria-selected="true"]');
  if (!thumb || !active || !active.offsetWidth) return;
  thumb.style.width = active.offsetWidth + 'px';
  thumb.style.transform = 'translateX(' + active.offsetLeft + 'px)';
  if (!group.classList.contains('ready')) {
    requestAnimationFrame(() => group.classList.add('ready'));
  }
}

export function placeAllSegmented() {
  placeIndicator();
  document.querySelectorAll('.segmented').forEach((group) => placeSegmented(group));
}

function placeIndicator() {
  const tabs = $('view-tabs');
  if (!tabs) return;
  const active = tabs.querySelector('[aria-selected="true"]');
  if (!active || !active.offsetWidth) return;
  const indicator = $('tab-indicator');
  indicator.style.width = active.offsetWidth + 'px';
  indicator.style.transform = 'translateX(' + active.offsetLeft + 'px)';
  if (!tabs.classList.contains('ready')) requestAnimationFrame(() => tabs.classList.add('ready'));
}

export function syncView(view, label) {
  if (displayedView === view) {
    requestAnimationFrame(placeAllSegmented);
    return;
  }
  displayedView = view;
  for (const tab of $('view-tabs').querySelectorAll('[role=tab]')) {
    const selected = tab.dataset.view === view;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  $('viewport').setAttribute('aria-labelledby', 'view-' + view);
  $('current-view').textContent = label;
  placeIndicator();
  requestAnimationFrame(placeAllSegmented);
}

let layerAnimation;
export function closeLayers(restoreFocus = false) {
  const trigger = $('layers-btn'),
    panel = $('layer-pop');
  if (trigger.getAttribute('aria-expanded') !== 'true') return;
  trigger.setAttribute('aria-expanded', 'false');
  layerAnimation?.cancel();
  layerAnimation = animate(
    panel,
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translateY(-4px) scale(0.97)' },
    ],
    120
  );
  if (layerAnimation) {
    layerAnimation.onfinish = () => {
      panel.hidden = true;
    };
  } else {
    panel.hidden = true;
  }
  if (restoreFocus) trigger.focus({ preventScroll: true });
}

export function toggleLayers(focusFirst = false) {
  const trigger = $('layers-btn'),
    panel = $('layer-pop');
  if (trigger.disabled) return;
  if (trigger.getAttribute('aria-expanded') === 'true') {
    closeLayers();
    return;
  }
  layerAnimation?.cancel();
  panel.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  layerAnimation = animate(
    panel,
    [
      { opacity: 0, transform: 'translateY(-6px) scale(0.96)' },
      { opacity: 1, transform: 'none' },
    ],
    190
  );
  if (focusFirst) panel.querySelector('input:not(:disabled)')?.focus({ preventScroll: true });
}

function bindLayers() {
  const trigger = $('layers-btn');
  trigger.addEventListener('click', (e) => {
    toggleLayers(e.detail === 0);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.layer-tools')) closeLayers();
  });
  trigger.parentElement.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !trigger.parentElement.contains(e.relatedTarget)) closeLayers();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && trigger.getAttribute('aria-expanded') === 'true') {
      e.preventDefault();
      closeLayers(true);
    }
  });
}

function showDialog(el) {
  closeLayers();
  const previous = closing.get(el);
  if (previous) {
    previous.cancel();
    closing.delete(el);
  }
  if (el.open) return;
  el.showModal();
  document.documentElement.classList.add('modal-open');
  if (el.id === 'inspect-sheet') {
    $('inspect-open').setAttribute('aria-expanded', 'true');
    requestAnimationFrame(placeAllSegmented);
  }
  const isSheet = el.classList.contains('sheet');
  const from = isSheet ? 'translateY(36px)' : 'translateY(10px) scale(0.972)';
  animate(
    el,
    [
      { opacity: 0, transform: from },
      { opacity: 1, transform: 'none' },
    ],
    isSheet ? 300 : 230,
    isSheet ? EASE_SHEET : EASE_OUT
  );
}

function closeDialog(el) {
  if (!el.open || closing.has(el)) return;
  const isSheet = el.classList.contains('sheet');
  const current = el.style.transform || 'none';
  const delta = isSheet ? Math.max(48, el.getBoundingClientRect().height * 0.24) : 6;
  const to =
    current === 'none'
      ? isSheet
        ? `translateY(${delta}px)`
        : `translateY(${delta}px) scale(0.982)`
      : `${current} translateY(${delta}px)`;
  const out = animate(
    el,
    [
      { opacity: 1, transform: current },
      { opacity: 0, transform: to },
    ],
    isSheet ? 185 : 135,
    isSheet ? EASE_SHEET : EASE_OUT
  );
  if (!out) {
    el.close();
    return;
  }
  closing.set(el, out);
  out.onfinish = () => {
    if (closing.get(el) === out) {
      closing.delete(el);
      el.close();
    }
  };
}

function bindAccordions() {
  for (const details of document.querySelectorAll('.guide-topic')) {
    const summary = details.querySelector('summary');
    const content = details.querySelector('.topic-content');
    if (!summary || !content) continue;
    let activeAnim = null;
    summary.addEventListener('click', (e) => {
      if (motion.matches || !content.animate) return;
      e.preventDefault();
      activeAnim?.cancel();
      if (details.open) {
        const startHeight = content.offsetHeight;
        activeAnim = content.animate(
          [
            { height: startHeight + 'px', opacity: 1, paddingBottom: '14px' },
            { height: '0px', opacity: 0, paddingBottom: '0px' },
          ],
          { duration: 210, easing: EASE_OUT }
        );
        activeAnim.onfinish = () => {
          details.open = false;
          activeAnim = null;
        };
      } else {
        details.open = true;
        const targetHeight = content.scrollHeight;
        activeAnim = content.animate(
          [
            { height: '0px', opacity: 0, paddingBottom: '0px' },
            { height: targetHeight + 'px', opacity: 1, paddingBottom: '14px' },
          ],
          { duration: 250, easing: EASE_OUT }
        );
        activeAnim.onfinish = () => {
          activeAnim = null;
        };
      }
    });
  }
}

function bindGallery(captures) {
  const gallery = $('gallery'),
    grid = $('gallery-grid'),
    detail = $('gallery-detail');
  let selected = -1,
    gridScroll = 0;

  const showGrid = (restore = false) => {
    const old = selected;
    selected = -1;
    detail.hidden = true;
    grid.hidden = false;
    if (restore) {
      gallery.scrollTop = gridScroll;
      grid.children[old]?.focus({ preventScroll: true });
    }
  };

  const showFrame = (i, dir = 0) => {
    if (selected < 0) gridScroll = gallery.scrollTop;
    selected = i;
    const [mission, view, title] = captures[i];
    const url = './captures/' + mission + '-' + view + '.png';
    const img = $('frame-image');
    img.src = url;
    img.alt = title;
    $('frame-title').textContent = title;
    $('frame-count').textContent = String(i + 1).padStart(2, '0') + ' / ' + String(captures.length).padStart(2, '0');
    $('frame-original').href = url;
    grid.hidden = true;
    detail.hidden = false;
    gallery.scrollTop = 0;
    if (dir !== 0) {
      animate(
        img,
        [
          { opacity: 0.35, transform: `translateX(${dir * 14}px) scale(0.992)` },
          { opacity: 1, transform: 'none' },
        ],
        220
      );
    } else {
      softenChange(img, 5);
    }
  };

  const openGallery = () => {
    if (!grid.childElementCount) {
      captures.forEach(([mission, view, title], index) => {
        const link = document.createElement('a');
        link.href = './captures/' + mission + '-' + view + '.png';
        link.target = '_blank';
        link.rel = 'noopener';

        const thumb = document.createElement('div');
        thumb.className = 'gallery-thumb';
        const img = document.createElement('img');
        img.src = './captures/thumbs/' + mission + '-' + view + '.jpg';
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.width = 480;
        img.height = 270;
        thumb.append(img);

        const cap = document.createElement('div');
        cap.className = 'gallery-cap';
        const caption = document.createElement('span');
        caption.textContent = title;
        const idx = document.createElement('b');
        idx.className = 'gallery-index';
        idx.textContent = String(index + 1).padStart(2, '0');
        cap.append(caption, idx);

        link.append(thumb, cap);
        grid.append(link);
        link.addEventListener('click', (e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          showFrame(index, 0);
          $('frame-back').focus({ preventScroll: true });
        });
      });
    }
    showGrid();
    showDialog(gallery);
  };

  $('gallery-btn').addEventListener('click', openGallery);
  const advance = (step) => showFrame((selected + step + captures.length) % captures.length, step);
  $('frame-prev').addEventListener('click', () => advance(-1));
  $('frame-next').addEventListener('click', () => advance(1));
  $('frame-back').addEventListener('click', () => showGrid(true));
  $('frame-title').setAttribute('aria-live', 'polite');

  gallery.addEventListener('keydown', (e) => {
    if (selected < 0 || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      advance(e.key === 'ArrowRight' ? 1 : -1);
    }
  });
  gallery.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (selected >= 0) showGrid(true);
    else closeDialog(gallery);
  });

  return openGallery;
}

function bindCardSheen() {
  if (!finePointer.matches) return;
  document.addEventListener('pointermove', (e) => {
    if (motion.matches) return;
    const card = e.target.closest('.mission-option');
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', e.clientX - r.left + 'px');
    card.style.setProperty('--my', e.clientY - r.top + 'px');
  });
}

function bindRadioKeyNav() {
  for (const group of document.querySelectorAll('[role="radiogroup"]')) {
    group.addEventListener('keydown', (e) => {
      const items = Array.from(group.querySelectorAll('[role="radio"]:not(:disabled)'));
      const i = items.indexOf(e.target);
      if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
      const map = {
        ArrowLeft: (i + items.length - 1) % items.length,
        ArrowUp: (i + items.length - 1) % items.length,
        ArrowRight: (i + 1) % items.length,
        ArrowDown: (i + 1) % items.length,
        Home: 0,
        End: items.length - 1,
      };
      if (!(e.key in map)) return;
      e.preventDefault();
      const target = items[map[e.key]];
      target.click();
      target.focus({ preventScroll: true });
    });
  }
}

export function bindWorkspace(captures, selectView, shortcuts = {}) {
  bindLayers();
  bindAccordions();
  bindCardSheen();
  bindRadioKeyNav();
  const openGallery = bindGallery(captures);
  const openGuide = () => showDialog($('guide'));

  const sheet = $('inspect-sheet'),
    mission = $('mission-switch'),
    details = $('inspector-details');
  const handle = sheet.querySelector('.dialog-heading');
  let drag = null;

  handle.addEventListener('pointerdown', (e) => {
    if (closing.has(sheet) || e.button !== 0 || e.target.closest('button')) return;
    sheet.getAnimations().forEach((animation) => animation.cancel());
    drag = { id: e.pointerId, y: e.clientY, start: performance.now(), offset: 0 };
    handle.setPointerCapture(e.pointerId);
  });

  handle.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const raw = e.clientY - drag.y;
    // Elastic rubber-band resistance when pulling upward past rest position
    drag.offset = raw >= 0 ? raw : -Math.pow(-raw, 0.62) * 1.6;
    if (!motion.matches) sheet.style.transform = 'translateY(' + drag.offset.toFixed(1) + 'px)';
  });

  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { offset, start } = drag;
    drag = null;
    if (
      e.type === 'pointerup' &&
      (offset > 68 || (offset > 24 && offset / Math.max(1, performance.now() - start) > 0.52))
    ) {
      closeDialog(sheet);
    } else {
      const from = sheet.style.transform;
      sheet.style.transform = '';
      if (from) animate(sheet, [{ transform: from }, { transform: 'none' }], 260, EASE_SHEET);
    }
  };
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', endDrag);

  const adapt = () => {
    if (!narrow.matches && sheet.open) {
      closing.get(sheet)?.cancel();
      closing.delete(sheet);
      sheet.close();
    }
    (narrow.matches ? $('mobile-missions') : $('mission-home')).append(mission);
    (narrow.matches ? $('sheet-slot') : $('detail-home')).append(details);
    requestAnimationFrame(placeAllSegmented);
  };
  adapt();
  narrow.addEventListener('change', adapt);

  $('inspect-open').addEventListener('click', () => showDialog(sheet));
  $('guide-btn').addEventListener('click', openGuide);

  const tabs = $('view-tabs');
  const ro = new ResizeObserver(placeAllSegmented);
  ro.observe(tabs);
  document.querySelectorAll('.segmented').forEach((g) => ro.observe(g));
  document.fonts?.ready.then(placeAllSegmented);

  tabs.addEventListener('keydown', (e) => {
    const list = Array.from(tabs.querySelectorAll('[role=tab]'));
    const i = list.indexOf(e.target);
    if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
    const offsets = {
      ArrowLeft: (i + list.length - 1) % list.length,
      ArrowRight: (i + 1) % list.length,
      Home: 0,
      End: list.length - 1,
    };
    if (!(e.key in offsets)) return;
    e.preventDefault();
    const next = list[offsets[e.key]];
    selectView(next.dataset.view);
    next.focus({ preventScroll: true });
  });

  for (const el of document.querySelectorAll('dialog')) {
    el.querySelector('[data-close]')?.addEventListener('click', () => closeDialog(el));
    if (el.id !== 'gallery') {
      el.addEventListener('cancel', (e) => {
        e.preventDefault();
        closeDialog(el);
      });
    }
    let outside = false;
    const isBackdrop = (e) => {
      const r = el.getBoundingClientRect();
      return (
        e.target === el &&
        (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      );
    };
    el.addEventListener('pointerdown', (e) => {
      outside = isBackdrop(e);
    });
    el.addEventListener('click', (e) => {
      if (outside && isBackdrop(e)) closeDialog(el);
      outside = false;
    });
    el.addEventListener('close', () => {
      document.documentElement.classList.toggle(
        'modal-open',
        !!document.querySelector('dialog[open]')
      );
      if (el === sheet) {
        el.style.transform = '';
        drag = null;
        $('inspect-open').setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Global Linear-style keyboard shortcuts (ignored inside dialogs & interactive inputs)
  const viewByDigit = { 1: 'formation', 2: 'orbit', 3: 'craft', 4: 'source' };
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
      return;
    }
    if (e.key in viewByDigit) {
      e.preventDefault();
      selectView(viewByDigit[e.key]);
      return;
    }
    if (e.code === 'Space') {
      if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return;
      e.preventDefault();
      shortcuts.playEvent?.();
      return;
    }
    const lower = e.key.toLowerCase();
    if (lower === 'r') {
      e.preventDefault();
      shortcuts.resetCamera?.();
    } else if (lower === 'l') {
      e.preventDefault();
      toggleLayers(false);
    } else if (lower === 'e') {
      shortcuts.toggleExplode?.();
    } else if (lower === 'g') {
      e.preventDefault();
      openGallery();
    } else if (e.key === '?') {
      e.preventDefault();
      openGuide();
    }
  });
}

export function syncFullscreen() {
  const active =
    !!document.fullscreenElement ||
    document.querySelector('.stage-shell').classList.contains('full-window');
  const control = $('fullscreen'),
    title = active ? '退出全屏' : '全屏场景';
  control.setAttribute('aria-label', title);
  control.setAttribute('aria-pressed', String(active));
  control.title = title;
  control.querySelector('i').innerHTML = icon(active ? 'collapse' : 'expand');
}
