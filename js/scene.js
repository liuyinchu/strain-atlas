import * as T from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import {
  missions,
  ephemeris,
  armPatterns,
  polarization,
  waveform,
  waveKinematics,
  responses,
  eventTypes,
  timeText,
  pairs,
  TAU,
} from './science.js';
import { sky, studio, earth, sun, path, circle, glowTexture } from './cosmos.js?v=3';
import { buildCraft, parts } from './spacecraft.js?v=3';
import { SourceModel } from './sources.js?v=3';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const worldUp = V(0, 1, 0),
  glow = glowTexture();
const viewNames = {
  formation: '编队视图',
  orbit: '轨道全景',
  craft: '航天器特写',
  source: '波源视图',
};
export { viewNames };
function clearLines(group) {
  for (const obj of [...group.children]) {
    obj.geometry?.dispose();
    obj.material?.dispose();
    group.remove(obj);
  }
}
function makeArm() {
  const root = new T.Group();
  const tube = (r, color, opacity) => {
    const mesh = new T.Mesh(
      new T.CylinderGeometry(r, r, 1, 8),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        blending: T.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    root.add(mesh);
    return mesh;
  };
  const core = tube(0.0105, 0x94e2d5, 0.92),
    halo = tube(0.048, 0x94e2d5, 0.095);
  const photons = [0, 1].map(() => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        toneMapped: false,
        color: 0xc2fff0,
        transparent: true,
        opacity: 0.96,
        blending: T.AdditiveBlending,
        depthWrite: false,
      })
    );
    root.add(sprite);
    return sprite;
  });
  return { root, core, halo, photons };
}
function makeWaves() {
  const root = new T.Group();
  const shared = {
    bodyCenter: { value: V() },
    bodyRadius: { value: 0 },
    strain: { value: new T.Vector2() },
    envelope: { value: 0 },
    waveColor: { value: new T.Color() },
  };
  const plane = new T.PlaneGeometry(18, 18);
  for (let i = 0; i < 3; i++) {
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      toneMapped: false,
      uniforms: { ...shared, strength: { value: 0 } },
      vertexShader: `
        varying vec2 xy;
        varying vec3 worldPoint;
        void main() {
          xy = uv * 2. - 1.;
          vec4 wp = modelMatrix * vec4(position, 1.);
          worldPoint = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 bodyCenter, waveColor;
        uniform float strength, bodyRadius, envelope;
        uniform vec2 strain;
        varying vec2 xy;
        varying vec3 worldPoint;
        void main() {
          // The local axes follow the wave's two polarization basis vectors.
          mat2 h = mat2(strain.x, strain.y, strain.y, -strain.x);
          vec2 p = xy - .20 * (h * xy);
          float r = length(p);
          float edge = 1. - smoothstep(.56, .98, length(xy));
          float gap = distance(bodyCenter, worldPoint) - bodyRadius;
          float clearance = max(.04, .22 * bodyRadius);
          float mask = bodyRadius > 0. ? smoothstep(.0, clearance, gap) : 1.;
          float period = r * 6.3;
          float delta = abs(fract(period + .5) - .5);
          float fw = max(.006, fwidth(period));
          float narrow = 1. - smoothstep(.004, .009 + fw, delta);
          float broad = exp(-delta*delta*32.);
          float lobes = dot(xy, h * xy) / max(.0001, dot(xy,xy));
          float crosshair = min(abs(p.x),abs(p.y));
          float axis = 1. - smoothstep(.0, max(.001, fwidth(crosshair)), crosshair);
          float glow = (.018 + .075 * broad + .32 * narrow + .084 * axis) * (1. + .42 * lobes);
          float alpha = glow * edge * mask * strength * (.38 + .72 * envelope);
          gl_FragColor = vec4(waveColor, alpha);
          #include <colorspace_fragment>
        }
      `,
    });
    root.add(new T.Mesh(plane, material));
  }
  return { root, uniforms: shared, basis: new T.Matrix4() };
}

function referenceDial() {
  const dial = new T.Group();
  dial.position.y = -.84;
  for (const radius of [1.7, 2.5, 3.3]) {
    dial.add(path(circle(radius), 0x7886aa, radius === 2.5 ? .52 : .31, radius === 1.7 ? .065 : 0));
  }
  const ticks = [];
  for (let i = 0; i < 72; i++) {
    const theta = TAU * i / 72;
    const inner = i % 12 === 0 ? 2.94 : i % 6 === 0 ? 3.11 : 3.24;
    for (const r of [inner, 3.3]) ticks.push(V(r * Math.cos(theta), 0, r * Math.sin(theta)));
    if (i % 12 === 0) {
      for (const r of [1.72, 2.55]) ticks.push(V(r * Math.cos(theta), 0, r * Math.sin(theta)));
    }
  }
  ticks.push(V(-.34,0,0), V(.34,0,0), V(0,0,-.34), V(0,0,.34));
  dial.add(new T.LineSegments(
    new T.BufferGeometry().setFromPoints(ticks),
    new T.LineBasicMaterial({color: 0x92a4cb, opacity: .52, transparent: true, toneMapped: false, depthWrite: false})
  ));
  return dial;
}

function trailingSector() {
  const geometry = new T.RingGeometry(1.05, 6.45, 36, 6, 0, Math.PI / 9);
  const material = new T.ShaderMaterial({
    transparent: true,
    toneMapped: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    uniforms: { opacity: { value: .045 } },
    vertexShader: `
      varying float falloff;
      void main() {
        falloff = smoothstep(1., 2.5, length(position)) * (1. - .7 * smoothstep(3., 6.45, length(position)));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying float falloff;
      uniform float opacity;
      void main() { gl_FragColor = vec4(1., .72, .52, opacity * falloff); }
    `,
  });
  const sector = new T.Mesh(geometry, material);
  sector.rotation.x = -Math.PI / 2;
  return sector;
}

export class Observatory {
  constructor(container, labels, state, onPick) {
    this.container = container;
    this.labels = labels;
    this.state = state;
    this.renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setClearColor(0x090a12);
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.setAttribute(
      'aria-label',
      '三维场景，方向键旋转，加减键缩放，Home 复位'
    );
    container.prepend(this.renderer.domElement);
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(38, 1, 0.035, 1200);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.085,
      rotateSpeed: 0.65,
      zoomSpeed: 0.82,
      minDistance: 2.25,
      maxDistance: 75,
      enablePan: true,
    });
    this.gestureUntil = 0;
    this.controls.addEventListener('start', () => {
      this.flight = null;
      this.gestureUntil = Infinity;
    });
    this.controls.addEventListener('end', () => {
      this.gestureUntil = performance.now() + 460;
    });
    this.renderer.domElement.addEventListener('keydown', (e) => {
      if (
        !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'Home'].includes(e.key)
      )
        return;
      e.preventDefault();
      this.flight = null;
      this.gestureUntil = performance.now() + 220;
      if (e.key === 'Home') {
        this.resetCamera(true);
        return;
      }
      const pose = new T.Spherical().setFromVector3(
        this.camera.position.clone().sub(this.controls.target)
      );
      if (e.key === 'ArrowLeft') pose.theta -= 0.11;
      if (e.key === 'ArrowRight') pose.theta += 0.11;
      if (e.key === 'ArrowUp') pose.phi -= 0.085;
      if (e.key === 'ArrowDown') pose.phi += 0.085;
      if (e.key === '+' || e.key === '=') pose.radius *= 0.89;
      if (e.key === '-') pose.radius /= 0.89;
      pose.makeSafe();
      pose.radius = T.MathUtils.clamp(
        pose.radius,
        this.controls.minDistance,
        this.controls.maxDistance
      );
      this.camera.position.setFromSpherical(pose).add(this.controls.target);
      this.controls.update();
    });
    this.background = sky();
    this.scene.add(this.background.root);
    studio(this.renderer, this.scene);
    this.earth = earth();
    this.sun = sun();
    this.scene.add(this.earth.root, this.sun);
    this.orbits = new T.Group();
    this.scene.add(this.orbits);
    this.trailAngle = new T.Group();
    this.scene.add(this.trailAngle);
    const wedge = (angle, radius) => V(radius * Math.cos(angle), 0, -radius * Math.sin(angle));
    for (const angle of [0, Math.PI / 9])
      this.trailAngle.add(path([wedge(angle, 1.05), wedge(angle, 6.45)], 0xafa184, 0.55, 0.11));
    this.trailAngle.add(
      path(
        Array.from({ length: 37 }, (_, i) => wedge(((i / 36) * Math.PI) / 9, 2.4)),
        0xf0c18a,
        0.88
      )
    );
    this.trailAngle.add(trailingSector());
    this.floor = referenceDial();
    this.scene.add(this.floor);
    this.arms = pairs.map(makeArm);
    this.arms.forEach((v) => this.scene.add(v.root));
    this.waves = makeWaves();
    this.stretched = new T.Color(state.colors.diff);
    this.compressed = new T.Color(state.colors.negative);
    this.sources = new SourceModel();
    this.scene.add(this.waves.root, this.sources.root);
    this.low = {};
    this.high = {};
    for (const id of Object.keys(missions)) {
      const proxy = buildCraft(id, false).root;
      this.low[id] = [proxy, proxy.clone(), proxy.clone()];
      this.high[id] = buildCraft(id, true);
      for (const obj of [...this.low[id], this.high[id].root]) {
        obj.visible = false;
        this.scene.add(obj);
      }
    }
    this.screenPoints = [];
    this.positions = [V(), V(), V()];
    this.exploded = 0;
    this.projected = new T.Vector3();
    this.width = 0;
    this.height = 0;
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.hud = Array.from(
      container.parentElement.querySelectorAll(
        '.mission-heading,.scene-tools,.view-tabs,.stage-key,.scale-control,#layer-pop'
      )
    );
    this.hudDirty = true;
    this.hudObserver = new ResizeObserver(() => {
      this.hudDirty = true;
    });
    for (const control of this.hud) this.hudObserver.observe(control);
    const layers = container.querySelector('#layer-pop');
    this.menuObserver = new MutationObserver(() => { this.hudDirty = true; });
    this.menuObserver.observe(layers, { attributes: true, attributeFilter: ['hidden'] });
    const canvas = this.renderer.domElement;
    const pointers = new Set();
    let down = null;
    const hitAt = (e) => {
      const rect = container.getBoundingClientRect(),
        x = e.clientX - rect.left,
        y = e.clientY - rect.top;
      return this.screenPoints.find(
        (p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h
      );
    };
    const hover = (key) => {
      this.hoverKey = key;
      canvas.dataset.hotspot = String(!!key);
    };
    canvas.addEventListener('pointerdown', (e) => {
      pointers.add(e.pointerId);
      down =
        pointers.size === 1 && e.button === 0
          ? { id: e.pointerId, x: e.clientX, y: e.clientY }
          : null;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) down = null;
      if (!e.buttons && e.pointerType !== 'touch') hover(hitAt(e)?.key);
    });
    canvas.addEventListener('pointerleave', () => hover(null));
    canvas.addEventListener('pointercancel', (e) => {
      pointers.delete(e.pointerId);
      down = null;
      hover(null);
    });
    canvas.addEventListener('pointerup', (e) => {
      const tap =
        down?.id === e.pointerId && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 5;
      pointers.delete(e.pointerId);
      down = null;
      if (tap) {
        const hit = hitAt(e);
        if (hit) {
          hover(null);
          onPick(hit.key);
        }
      }
    });
    this.resize();
    this.configure(true);
  }
  baseDistance(aspect) {
    const { view, mission } = this.state;
    if (view === 'craft') return Math.max(6.9, 7.5 / aspect);
    if (view === 'source') return Math.max(13.2, 17.2 / aspect);
    if (view === 'orbit' && mission === 'lisa') return Math.max(19.3, 25.0 / aspect);
    if (view === 'formation' && mission === 'lisa') return Math.max(19.5, 24.3 / aspect);
    return Math.max(view === 'orbit' ? 20.4 : 17.55, (view === 'orbit' ? 26.3 : 23.1) / aspect);
  }
  resize() {
    const box = this.container.getBoundingClientRect(),
      w = Math.round(box.width),
      h = Math.round(box.height);
    if (!w || !h || (w === this.width && h === this.height)) return;
    this.hudDirty = true;
    const prev = this.width ? this.width / this.height : null;
    this.width = w;
    this.height = h;
    this.pr = Math.min(window.devicePixelRatio || 1, 1.8);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(w, h, false);
    this.labels.width = Math.round(w * this.pr);
    this.labels.height = Math.round(h * this.pr);
    if (prev) {
      if (this.flight) this.finishMotion();
      const offset = this.camera.position.clone().sub(this.controls.target);
      this.camera.position
        .copy(this.controls.target)
        .addScaledVector(offset, this.baseDistance(w / h) / this.baseDistance(prev));
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }
  isMoving(now) {
    return (
      !!this.flight ||
      now < this.gestureUntil ||
      (this.state.view === 'craft' &&
        !this.state.reduced &&
        Math.abs(this.exploded - (this.state.explode ? 1 : 0)) > 0.003)
    );
  }
  freezeView() {
    if (!this.width || this.state.reduced || !this.container.animate) return;
    // Capture the old reference frame before switching scenes with different spatial origins.
    const frozen = document.createElement('canvas'),
      live = this.renderer.domElement;
    frozen.className = 'scene-previous';
    frozen.setAttribute('aria-hidden', 'true');
    frozen.width = live.width;
    frozen.height = live.height;
    this.render();
    const ctx = frozen.getContext('2d');
    ctx.drawImage(live, 0, 0);
    ctx.drawImage(this.labels, 0, 0);
    const previous = this.container.querySelector('.scene-previous');
    if (previous) {
      ctx.globalAlpha = Number(getComputedStyle(previous).opacity);
      ctx.drawImage(previous, 0, 0, frozen.width, frozen.height);
      previous.remove();
      previous.getAnimations().forEach((a) => a.cancel());
    }
    this.container.append(frozen);
    const fade = frozen.animate(
      [
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(1.012)' },
      ],
      {
        duration: 230,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }
    );
    fade.onfinish = () => frozen.remove();
  }
  finishMotion() {
    if (this.flight) {
      this.controls.target.copy(this.flight.endTarget);
      this.camera.position.copy(this.flight.endPosition);
      this.flight = null;
      this.controls.update();
    }
    const previous = this.container.querySelector('.scene-previous');
    if (previous) {
      previous.getAnimations().forEach((a) => a.cancel());
      previous.remove();
    }
  }
  advanceCamera() {
    const f = this.flight;
    if (!f) return;
    const t = Math.min(1, (performance.now() - f.start) / 480),
      eased = 1 - (1 - t) ** 4;
    const pose = new T.Spherical(
      T.MathUtils.lerp(f.from.radius, f.to.radius, eased),
      T.MathUtils.lerp(f.from.phi, f.to.phi, eased),
      T.MathUtils.lerp(f.from.theta, f.to.theta, eased)
    );
    this.controls.target.lerpVectors(f.fromTarget, f.endTarget, eased);
    this.camera.position.setFromSpherical(pose).add(this.controls.target);
    if (t === 1) this.flight = null;
  }
  resetCamera(animate = false) {
    const origin =
      animate && !this.state.reduced
        ? { target: this.controls.target.clone(), position: this.camera.position.clone() }
        : null;
    this.flight = null;
    const s = this.state,
      a = this.width / this.height || 1;
    let dir,
      center = V();
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.reset();
    this.controls.enableDamping = !s.reduced;
    this.controls.target.set(0, 0, 0);
    if (s.view === 'craft') {
      dir = V(3.65, 2.52, 4.7);
      center.y = 0.42;
    } else if (s.view === 'source') {
      dir = V(0.26, 0.62, 1.1);
    } else if (s.mission === 'lisa' && s.view === 'orbit') {
      dir = V(0.82, -0.88, -0.52);
      center.y = 0.65;
    } else if (s.mission === 'lisa') {
      const ep = ephemeris('lisa', s.days);
      dir = ep.normal
        .clone()
        .multiplyScalar(0.8)
        .addScaledVector(ep.local[0].clone().normalize(), 0.63);
      if (dir.y < -0.1) dir.negate();
    } else {
      dir = s.view === 'formation' ? V(0.25, 0.91, 0.73) : V(-0.31, 1.08, 0.86);
    }
    const distance = this.baseDistance(a);
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(dir.normalize(), distance);
    this.controls.minDistance = s.view === 'craft' ? 2.3 : 3.1;
    this.controls.maxDistance = s.view === 'craft' ? 16 : 65;
    this.controls.update();
    if (origin) {
      const from = new T.Spherical().setFromVector3(origin.position.clone().sub(origin.target));
      const to = new T.Spherical().setFromVector3(this.camera.position.clone().sub(center));
      const delta = to.theta - from.theta;
      to.theta = from.theta + Math.atan2(Math.sin(delta), Math.cos(delta));
      this.flight = {
        start: performance.now(),
        from,
        to,
        fromTarget: origin.target,
        endTarget: center.clone(),
        endPosition: this.camera.position.clone(),
      };
      this.camera.position.copy(origin.position);
      this.controls.target.copy(origin.target);
      this.controls.update();
    }
    this.camera.updateMatrixWorld();
  }
  configure(reset, animate = false) {
    const s = this.state,
      craft = s.view === 'craft',
      source = s.view === 'source';
    this.hoverKey = null;
    this.renderer.domElement.dataset.hotspot = 'false';
    this.sources.root.visible = source;
    for (const id of Object.keys(missions)) {
      this.high[id].root.visible = craft && s.mission === id;
      this.low[id].forEach((o) => (o.visible = !craft && !source && id === s.mission));
    }
    this.floor.visible = craft;
    this.rebuildOrbits();
    if (reset) this.resetCamera(animate);
    this.frame(0, performance.now() / 1000);
  }
  systemScale() {
    const s = this.state,
      m = missions[s.mission];
    if (s.mission === 'tianqin') return { unit: 6.45 / m.radius, magnify: 1 };
    if (s.view === 'orbit') return { unit: 6.45 / m.radius, magnify: s.equal ? 1 : 16 };
    return { unit: 6.45 / (m.arm / Math.sqrt(3)), magnify: 1 };
  }
  rebuildOrbits() {
    clearLines(this.orbits);
    const s = this.state;
    if (s.view === 'craft' || s.view === 'source') return;
    const { unit, magnify } = this.systemScale(),
      tq = s.mission === 'tianqin';
    const add = (pts, c, o, d = 0, stroke = 0) => {
      this.orbits.add(path(pts, c, o, d));
      if (stroke) {
        const loop = new T.CatmullRomCurve3(pts.slice(0, -1), true);
        const tube = new T.TubeGeometry(loop, pts.length - 1, stroke, 5, true);
        this.orbits.add(
          new T.Mesh(
            tube,
            new T.MeshBasicMaterial({
              color: c,
              transparent: true,
              opacity: o * 0.78,
              toneMapped: false,
              depthWrite: false,
            })
          )
        );
      }
    };
    if (tq) {
      const ep = ephemeris('tianqin', 0),
        u = ep.local[0].normalize(),
        v = V().crossVectors(ep.normal, u).normalize();
      const point = (a, r) =>
        u
          .clone()
          .multiplyScalar(Math.cos(a) * r)
          .addScaledVector(v, Math.sin(a) * r);
      add(
        Array.from({ length: 241 }, (_, k) => point((k * TAU) / 240, 6.45)),
        0x82a6b6,
        0.67,
        0,
        0.01
      );
      const fine = [], major = [];
      for (let k = 0; k < 108; k++) {
        const theta = (k * TAU) / 108;
        if (k % 9) {
          fine.push(point(theta, 6.45), point(theta, 6.52));
          continue;
        }
        // Use physical width for the major ticks, since WebGL lineWidth is often fixed at 1 px.
        const start = point(theta, 6.43), end = point(theta, 6.64);
        const offset = point(theta + Math.PI / 2, .014);
        const a = start.clone().sub(offset), b = start.add(offset);
        const c = end.clone().sub(offset), d = end.add(offset);
        major.push(a,b,c, c,b,d);
      }
      this.orbits.add(
        new T.LineSegments(
          new T.BufferGeometry().setFromPoints(fine),
          new T.LineBasicMaterial({ color: 0x91a3c1, transparent: true, opacity: .53, toneMapped: false })
        ),
        new T.Mesh(
          new T.BufferGeometry().setFromPoints(major),
          new T.MeshBasicMaterial({color: s.colors.secondary, transparent: true, opacity: .87,
            depthWrite: false, side: T.DoubleSide, toneMapped: false})
        )
      );
      add(circle(6.45), 0x8294aa, 0.43, 0.11);
      if (s.view === 'orbit') {
        add(circle(4.45), 0x64808d, 0.19, 0.07);
        add(circle(8.1), 0x64808d, 0.18, 0.085);
      }
    } else {
      const sampled = Array.from({ length: 217 }, (_, i) =>
        ephemeris('lisa', (missions.lisa.period * i) / 216)
      );
      if (s.view === 'orbit') add(circle(6.45), 0xc8a16b, 0.6, 0.12);
      [0x8ab7be, 0xaa9ab7, 0x93a8c2].forEach((color, k) => {
        add(
          sampled.map((ep) =>
            ep.local[k]
              .clone()
              .multiplyScalar(unit * magnify)
              .addScaledVector(ep.center, s.view === 'orbit' ? unit : 0)
          ),
          color,
          s.view === 'orbit' ? 0.59 : 0.46,
          s.view === 'orbit' ? 0 : 0.12,
          s.view === 'orbit' ? 0.011 : 0
        );
      });
    }
  }
  updatePositions() {
    const s = this.state,
      tq = s.mission === 'tianqin',
      global = s.view === 'orbit' && !tq;
    const ep = ephemeris(s.mission, s.days),
      { unit, magnify } = this.systemScale();
    this.ep = ep;
    this.patterns = armPatterns(ep.local, polarization(s.event));
    this.strain = waveform(s.event, s.progress);
    this.currentResponses = responses(this.patterns, this.strain);
    this.center = global ? ep.center.clone().multiplyScalar(unit) : V();
    for (let i = 0; i < 3; i++)
      this.positions[i]
        .copy(ep.local[i])
        .multiplyScalar(unit * magnify)
        .add(this.center);
    this.earth.root.visible = s.view !== 'craft' && s.view !== 'source' && (tq || global);
    this.sun.visible = global;
    if (this.earth.root.visible) {
      this.earth.root.position.copy(ep.earth).multiplyScalar(unit);
      const r = s.equal ? 6371 * unit : tq ? (s.view === 'orbit' ? 1.08 : 2.15) : 0.235;
      this.earth.root.scale.setScalar(r);
      this.earth.globe.rotation.y = 2.64 + (s.days % 1) * TAU;
      if (global) this.earth.light.copy(this.earth.root.position).negate().normalize();
      else this.earth.light.set(-0.73, 0.57, 0.42).normalize();
    }
    this.trailAngle.visible = global && s.layers.orbits;
    if (global) {
      this.sun.position.set(0, 0, 0);
      this.sun.scale.setScalar(s.equal ? 696340 * unit : 0.91);
      this.trailAngle.rotation.y = Math.atan2(-ep.center.z, ep.center.x);
    }
    this.orbits.visible = s.layers.orbits && s.view !== 'craft' && s.view !== 'source';
    this.floor.visible = s.view === 'craft' && s.layers.orbits;
    const size = global ? (s.equal ? 0.009 : 0.085) : tq ? 0.24 : 0.3;
    const normal = V()
      .crossVectors(
        this.positions[1].clone().sub(this.positions[0]),
        this.positions[2].clone().sub(this.positions[0])
      )
      .normalize();
    if (normal.dot(V(-5, 9, 7)) < 0) normal.negate();
    if (s.view !== 'craft' && s.view !== 'source')
      for (let i = 0; i < 3; i++) {
        const obj = this.low[s.mission][i];
        obj.position.copy(this.positions[i]);
        obj.scale.setScalar(size);
        const f = this.positions[(i + 1) % 3]
          .clone()
          .add(this.positions[(i + 2) % 3])
          .multiplyScalar(0.5)
          .sub(obj.position)
          .normalize();
        const right = V().crossVectors(normal, f).normalize();
        obj.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right, normal, f));
      }
  }
  frame(dt, clock, capturing = false) {
    if (!this.width) return;
    this.lastClock = clock;
    const s = this.state,
      craft = s.view === 'craft',
      global = s.view === 'orbit' && s.mission === 'lisa';
    this.updatePositions();
    if (global && !s.reduced) this.sun.userData.time.value += dt;
    if (craft) {
      const target = s.explode ? 1 : 0;
      this.exploded = s.reduced || capturing ? target : T.MathUtils.damp(this.exploded, target, 8, dt);
      this.high[s.mission].update(this.exploded, s, capturing ? null : this.hoverKey, dt);
    }
    const shrink = global ? (s.equal ? 0.035 : 0.67) : 1;
    pairs.forEach(([a, b], i) => {
      const arm = this.arms[i];
      arm.root.visible = s.layers.links && !craft && s.view !== 'source';
      if (!arm.root.visible) return;
      const start = this.positions[a],
        end = this.positions[b],
        delta = end.clone().sub(start),
        len = delta.length(),
        mid = start.clone().lerp(end, 0.5);
      const q = new T.Quaternion().setFromUnitVectors(worldUp, delta.normalize());
      for (const obj of [arm.core, arm.halo]) {
        obj.position.copy(mid);
        obj.quaternion.copy(q);
        obj.scale.set(shrink, len, shrink);
      }
      const value = s.activeEvent ? this.currentResponses[i] : 0;
      const compression = T.MathUtils.smoothstep(-value, 0, .30);
      arm.core.material.color.lerpColors(this.stretched, this.compressed, compression);
      arm.halo.material.color.copy(arm.core.material.color);
      arm.halo.material.opacity = .085 + Math.abs(value) * .25;
      arm.photons.forEach((p, k) => {
        const t = (clock * (s.reduced ? 0 : 0.16) + i * 0.317 + k * 0.36) % 1;
        p.position.copy(start).lerp(end, k ? 1 - t : t);
        p.scale.setScalar((k ? .21 : .32) * shrink);
      });
    });
    const { root, uniforms, basis } = this.waves;
    root.visible = s.activeEvent && s.layers.waves && !craft && s.view !== 'source';
    if (root.visible) {
      const pol = polarization(s.event);
      const scale = global ? (s.equal ? .012 : .17) : 1;
      root.quaternion.setFromRotationMatrix(basis.makeBasis(pol.p, pol.q, pol.travel));
      root.position.copy(this.center);
      root.scale.setScalar(scale);
      uniforms.strain.value.set(...this.strain);
      uniforms.waveColor.value.set(s.colors.plus);
      uniforms.envelope.value = waveKinematics(s.event, s.progress).amplitude;
      const body = global ? this.sun : this.earth.root;
      uniforms.bodyCenter.value.copy(body.position);
      uniforms.bodyRadius.value = body.visible ? body.scale.x * 1.04 : 0;
      root.children.forEach((wave, i) => {
        const t = (s.progress * 3.15 + i / 3) % 1;
        wave.position.z = -10 + 20 * t;
        wave.material.uniforms.strength.value = Math.sin(Math.PI * t) ** .65;
      });
    }
    this.advanceCamera();
    this.controls.update();
    if (s.view === 'source') this.sources.update(s, this.camera);
    this.render();
    this.paintLive();
  }
  render() {
    this.background.root.position.copy(this.camera.position);
    this.background.setDensity(this.renderer.getPixelRatio());
    this.renderer.render(this.scene, this.camera);
  }
  location(world, w, h) {
    const pos = this.projected.copy(world).project(this.camera);
    if (pos.z < -1 || pos.z > 1 || Math.abs(pos.x) > 1.08 || Math.abs(pos.y) > 1.08) return null;
    return { x: (0.5 + pos.x * 0.5) * w, y: (0.5 - pos.y * 0.5) * h };
  }
  reservedAreas() {
    if (this.hudDirty) {
      const base = this.container.getBoundingClientRect();
      this.hudRects = [];
      for (const node of this.hud) {
        if (node.hidden) continue;
        const rect = node.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const menu = node.id === 'layer-pop';
        // Reserve the full popover even while its transform is animating.
        const pad = menu ? 12 : 5;
        const width = menu ? node.offsetWidth : rect.width;
        const height = menu ? node.offsetHeight : rect.height;
        this.hudRects.push({
          x: rect.right - base.left - width - pad,
          y: rect.top - base.top - pad,
          w: width + 2 * pad,
          h: height + 2 * pad,
          menu,
        });
      }
      this.hudDirty = false;
    }
    return this.hudRects;
  }
  annotate(ctx, w, h, k = 1, hit = false) {
    const s = this.state;
    if (hit) this.screenPoints = [];
    const reserved = hit ? [...this.reservedAreas()] : [
      { x: 0, y: 0, w: 945, h: 190 },
      { x: 0, y: h - 105, w, h: 105 },
    ];
    if (!hit && s.activeEvent) reserved.push({ x: w - 660, y: 0, w: 660, h: 195 });
    const menu = reserved.find(rect => rect.menu);
    const overlap = (p, r) =>
      Math.max(0, Math.min(p.x + p.w, r.x + r.w) - Math.max(p.x, r.x)) *
      Math.max(0, Math.min(p.y + p.h, r.y + r.h) - Math.max(p.y, r.y));
    const place = (x, y, width, height, anchor) => {
      const bounded = (xx, yy) => ({
        x: T.MathUtils.clamp(xx, 5 * k, w - width - 5 * k),
        y: T.MathUtils.clamp(yy, 5 * k, h - height - 5 * k),
        w: width, h: height,
      });
      const first = bounded(x, y);
      const candidates = [first];
      if (anchor) {
        const side = x < anchor.x ? 1 : -1;
        const mirror = anchor.x + side * (width / 2 + 22 * k) - width / 2;
        candidates.push(bounded(mirror, y), bounded(x, 2 * anchor.y - y - height));
      }
      for (const r of reserved) {
        if (!overlap(first, r)) continue;
        candidates.push(
          bounded(x, r.y - height - 4 * k), bounded(x, r.y + r.h + 4 * k),
          bounded(r.x - width - 4 * k, y), bounded(r.x + r.w + 4 * k, y)
        );
      }
      let best = first, minimum = Infinity;
      for (const p of candidates) {
        const collision = reserved.reduce((sum,r) => sum + overlap(p,r), 0);
        const coversAnchor = anchor && anchor.x >= p.x - 6*k && anchor.x <= p.x+p.w + 6*k &&
          anchor.y >= p.y-6*k && anchor.y <= p.y+p.h + 6*k;
        const score = 50 * collision + (coversAnchor ? 150*k : 0) + Math.hypot(p.x-x,p.y-y);
        if (score < minimum) { best = p; minimum = score; }
      }
      reserved.push({ x:best.x-2*k, y:best.y-2*k, w:width+4*k, h:height+4*k });
      return best;
    };
    const font = (px) =>
      '500 ' + px * k + 'px ui-monospace, "SF Mono", Menlo, "PingFang SC", monospace';
    const mark = (pos, txt, color, ox, oy, key) => {
      if (!pos) return;
      const interactive = Boolean(key);
      const hot = hit && interactive && key === this.hoverKey;
      const selected = s.view === 'craft' && key === s.part;
      const ink = selected || hot ? s.colors.accent : color;
      const small = hit && w < 560;
      ctx.font = font((interactive ? 11.5 : 10.5) - (small ? .6 : 0));
      const width = ctx.measureText(txt).width + (interactive ? 23 : 13) * k;
      const height = (interactive ? 22 : 19) * k;
      const preferLeft = ox < 0;
      const x0 = pos.x + ox * k - (preferLeft ? width : 0);
      const label = place(x0, pos.y + oy * k - height * .5, width, height, pos);
      const left = label.x + width * .5 < pos.x;
      const x = left ? label.x + width : label.x;
      const y = label.y + height * .5;
      const obscured = menu && (overlap(label,menu) ||
        (pos.x >= menu.x && pos.x <= menu.x+menu.w && pos.y >= menu.y && pos.y <= menu.y+menu.h));
      const alpha = obscured ? .18 : 1;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = ink;
      ctx.lineWidth = (interactive ? .95 : .8) * k;
      ctx.globalAlpha = alpha * (hot ? .95 : interactive ? .66 : .54);
      if (!interactive) ctx.setLineDash([2 * k, 3 * k]);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      if (Math.abs(x - pos.x) > 12 * k) {
        ctx.lineTo(x + (left ? 8 : -8) * k, y);
        ctx.lineTo(x, y);
      } else {
        ctx.lineTo(T.MathUtils.clamp(pos.x, label.x + 4*k, label.x + width - 4*k),
          pos.y < y ? label.y : label.y + height);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ink;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, (interactive ? 1.9 : 1.15) * k, 0, TAU);
      ctx.fill();
      if (interactive) {
        ctx.globalAlpha = alpha * (hot ? .95 : .64);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, (hot ? 7 : 5) * k, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = interactive ? 'rgba(22,23,36,.91)' : 'rgba(17,18,30,.63)';
      ctx.beginPath();
      ctx.roundRect(label.x, label.y, width, height, 5 * k);
      if (hot) {
        ctx.shadowBlur = 11 * k;
        ctx.shadowColor = s.colors.accent + '77';
      }
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = hot ? ink : selected ? ink + 'aa' : 'rgba(205,214,244,.19)';
      if (interactive) ctx.stroke();
      if (interactive) {
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(label.x + 8*k, y, 2*k, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, label.x + (interactive ? 15 : 6.5)*k, y + .35*k);
      ctx.restore();
      if (interactive && hit && !obscured) {
        this.screenPoints.push({ x: label.x-3, y: label.y-4, w: width+6, h: height+8, key });
        this.screenPoints.push({ x: pos.x-15, y: pos.y-15, w: 30, h: 30, key });
      }
    };
    const loc = (v) => this.location(v, w, h);
    ctx.save();
    ctx.lineJoin = 'round';
    // A moving anchor can cross a control even when the text itself fits.
    // Intersect each exclusion separately so overlapping controls never punch holes.
    for (const rect of reserved) {
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(rect.x, rect.y, rect.w, rect.h);
      ctx.clip('evenodd');
    }
    if (s.view === 'source') {
      if (s.layers.labels)
        this.sources.labels.forEach((label, i) => {
          const pos = loc(label.p);
          if (pos)
            mark(pos, label.name, label.color, (pos.x < w / 2 ? -1 : 1) * (s.event === 'packet' ? 27 : 64),
              i === 0 ? -36 : 36, null);
        });
    } else if (s.view === 'craft') {
      if (s.layers.labels) {
        const high = this.high[s.mission],
          ordered = Object.keys(parts).filter(
            (key) => s.explode || key !== 'inertial' || s.part === 'inertial'
          );
        const center = loc(high.root.position);
        const spread = T.MathUtils.clamp((w / k) * .13, 54, 150);
        const vertical = { solar: -29, inertial: -12, optics: -15, propulsion: 38 };
        for (const key of ordered) {
          const pos = loc(high.anchors[key].getWorldPosition(V()));
          if (!pos) continue;
          const solar = key === 'solar';
          const sign = (solar ? pos.x < (center?.x ?? w/2) : key === 'inertial') ? -1 : 1;
          const reach = solar ? 42 : spread;
          mark(pos, parts[key].name, '#bac2de', sign * reach, vertical[key], key);
        }
      }
    } else {
      const ps = this.positions.map((p) => {
        if (this.earth.root.visible) {
          const dir = p.clone().sub(this.camera.position),
            len = dir.length();
          dir.divideScalar(len);
          const delta = this.earth.root.position.clone().sub(this.camera.position),
            t = delta.dot(dir);
          if (
            t > 0 &&
            t < len &&
            delta.addScaledVector(dir, -t).length() < this.earth.root.scale.x * 0.97
          )
            return null;
        }
        return loc(p);
      });
      const global = s.mission === 'lisa' && s.view === 'orbit';
      const compact =
        global &&
        (s.equal ||
          (ps.every(Boolean) &&
            Math.max(...pairs.map(([a, b]) => Math.hypot(ps[a].x - ps[b].x, ps[a].y - ps[b].y))) <
              113 * k));
      if (s.layers.labels) {
        this.positions.forEach((_, i) => {
          const pt = ps[i];
          if (!pt) return;
          if (compact) return;
          const key = 'sat' + i,
            txt = missions[s.mission].code + '–0' + (i + 1);
          const left = pt.x > w * 0.72;
          mark(
            pt,
            txt,
            s.colors.diff,
            left ? -22 : 22,
            global ? [-22, 17, 31][i] : [-24, -23, 25][i],
            key
          );
        });
        if (this.earth.root.visible) {
          const pt = loc(this.earth.root.position),
            radius = this.earth.root.scale.x;
          if (pt) {
            const right = V(1, 0, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(radius);
            const edge = loc(this.earth.root.position.clone().add(right)),
              rp = edge ? Math.abs(pt.x - edge.x) : 10 * k;
            const anchor = { x: pt.x - rp * 0.6, y: pt.y + rp * 0.7 };
            mark(
              anchor,
              '地球 EARTH',
              '#89b4fa',
              global ? -17 : -23,
              global ? -15 : 18,
              null
            );
          }
        }
        if (global) {
          const sol = loc(V());
          if (sol) mark(sol, '太阳 SUN', '#f9e2af', 53, 36, null);
          if (compact) mark(loc(this.center), 'LISA 编队', s.colors.diff, 27, 14, 'formation');
          if (s.layers.orbits) {
            const az = this.trailAngle.rotation.y + Math.PI / 18;
            mark(
              loc(V(2.4 * Math.cos(az), 0, -2.4 * Math.sin(az))),
              '20°',
              '#fab387',
              2,
              -16,
              null
            );
          }
        }
        if (s.layers.links && !global && ps[0] && ps[1]) {
          let best = null;
          for (const [a, b] of pairs) {
            if (!ps[a] || !ps[b]) continue;
            const mid = { x: (ps[a].x + ps[b].x) / 2, y: (ps[a].y + ps[b].y) / 2 };
            const dx = Math.abs(ps[a].x - ps[b].x),
              dy = Math.abs(ps[a].y - ps[b].y);
            const score = dx - 0.8 * dy + (mid.y > h * 0.5 ? 30 * k : 0);
            if (!best || best.score < score) best = { ...mid, score };
          }
          if (best && h > 280 * k) {
            const label = Math.round(missions[s.mission].arm).toLocaleString('en-US') + ' km';
            ctx.font = font(10);
            const tw = ctx.measureText(label).width;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const offsetY = best.y < h / 2 ? -23 : 5;
            const tag = place(best.x - tw / 2 - 7 * k, best.y + offsetY * k, tw + 14 * k, 18 * k);
            ctx.fillStyle = 'rgba(24, 24, 37, 0.86)';
            ctx.beginPath();
            ctx.roundRect(tag.x, tag.y, tag.w, tag.h, 5 * k);
            ctx.fill();
            ctx.lineWidth = 0.8 * k;
            ctx.strokeStyle = 'rgba(148, 226, 213, 0.28)';
            ctx.stroke();
            ctx.fillStyle = s.colors.diff;
            ctx.fillText(label, tag.x + tag.w / 2, tag.y + tag.h / 2 + 0.3 * k);
          }
        }
      } else if (hit) {
        ps.forEach((p, i) => {
          if (p) this.screenPoints.push({ x: p.x - 15, y: p.y - 15, w: 30, h: 30, key: 'sat' + i });
        });
      }
    }
    ctx.restore();
  }
  paintLive() {
    const ctx = this.labels.getContext('2d');
    ctx.setTransform(this.pr, 0, 0, this.pr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this.annotate(ctx, this.width, this.height, 1, true);
  }
  async capture(renderWaveform) {
    this.finishMotion();
    // Keep transient pointer emphasis out of the poster.
    this.frame(0, this.lastClock || 0, true);
    const s = this.state,
      w = 2560,
      h = 1440,
      m = missions[s.mission],
      renderer = this.renderer,
      cam = this.camera;
    const output = document.createElement('canvas');
    output.width = w;
    output.height = h;
    const ctx = output.getContext('2d');
    const oldAspect = cam.aspect,
      oldFov = cam.fov,
      oldPR = renderer.getPixelRatio(),
      a = w / h;
    try {
      cam.aspect = a;
      if (a < oldAspect)
        cam.fov = T.MathUtils.radToDeg(
          2 * Math.atan((Math.tan(T.MathUtils.degToRad(oldFov / 2)) * oldAspect) / a)
        );
      cam.updateProjectionMatrix();
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
      this.background.setDensity(2);
      this.background.root.position.copy(cam.position);
      renderer.render(this.scene, cam);
      ctx.drawImage(renderer.domElement, 0, 0, w, h);
      this.annotate(ctx, w, h, 2, false);
      const grad = ctx.createLinearGradient(0, 0, 0, 260);
      grad.addColorStop(0, 'rgba(17, 17, 27, 0.86)');
      grad.addColorStop(1, 'rgba(17, 17, 27, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, 260);
      ctx.fillStyle = s.colors.accent;
      ctx.font = '600 24px ui-monospace, Menlo, monospace';
      ctx.fillText('STRAIN ATLAS  /  ' + m.en, 75, 76);
      ctx.fillStyle = '#cdd6f4';
      ctx.font = '600 62px Inter, "PingFang SC", sans-serif';
      ctx.fillText(
        (s.view === 'source' ? eventTypes[s.event].name : m.name) + '  ·  ' + viewNames[s.view],
        72,
        162
      );
      ctx.fillStyle = 'rgba(24, 24, 37, 0.92)';
      ctx.fillRect(0, h - 100, w, 100);
      ctx.strokeStyle = 'rgba(205, 214, 244, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h - 100);
      ctx.lineTo(w, h - 100);
      ctx.stroke();
      ctx.font = '500 24px Inter, "PingFang SC", sans-serif';
      ctx.fillStyle = '#cdd6f4';
      let detail =
        s.view === 'source'
          ? '响应阵列 ' + m.name + '  /  ' + eventTypes[s.event].band
          : s.view === 'craft'
            ? m.code + '–0' + (s.sat + 1) + '  /  ' + (s.explode ? '分解视图' : '装配视图')
            : '名义臂长 ' +
              Math.round(m.arm).toLocaleString('en-US') +
              ' km  /  ' +
              (s.equal ? '距离等比' : '展示比例');
      if (s.activeEvent)
        detail +=
          '  /  ' +
          eventTypes[s.event].name +
          ' ' +
          timeText(s.progress * eventTypes[s.event].duration);
      if (s.activeEvent && renderWaveform) {
        const gw = 540,
          gh = 92,
          gx = w - gw - 64,
          gy = 53;
        ctx.fillStyle = 'rgba(24, 24, 37, 0.92)';
        ctx.beginPath();
        ctx.roundRect(gx - 16, gy - 32, gw + 32, gh + 46, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(205, 214, 244, 0.16)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.font = '500 18px Inter, "PingFang SC", sans-serif';
        ctx.fillStyle = s.colors.plus;
        ctx.fillText('入射 h₊', gx + 5, gy - 8);
        ctx.fillStyle = s.colors.diff;
        ctx.fillText('两臂差分  ' + m.code + '–0' + (s.sat + 1), gx + 105, gy - 8);
        const waveformCanvas = renderWaveform(gw, gh);
        ctx.drawImage(waveformCanvas, gx, gy, gw, gh);
      }
      ctx.font = '500 24px Inter, "PingFang SC", sans-serif';
      ctx.fillStyle = '#bac2de';
      ctx.fillText(detail, 75, h - 41);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9399b2';
      ctx.font = '21px Inter, "PingFang SC", sans-serif';
      ctx.fillText(
        '教学模拟  ·  轨道 T+' +
          s.days.toFixed(2) +
          ' d' +
          (this.earth.root.visible ? '  ·  地球影像 NASA/GSFC' : ''),
        w - 75,
        h - 41
      );
    } finally {
      cam.aspect = oldAspect;
      cam.fov = oldFov;
      cam.updateProjectionMatrix();
      renderer.setPixelRatio(oldPR);
      renderer.setSize(this.width, this.height, false);
      this.render();
      this.paintLive();
    }
    return new Promise((resolve, reject) =>
      output.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG 编码失败'))), 'image/png')
    );
  }
}
