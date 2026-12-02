import * as T from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import {
  missions,
  ephemeris,
  armPatterns,
  polarization,
  waveform,
  responses,
  eventTypes,
  timeText,
  pairs,
  TAU,
} from './science.js';
import { sky, studio, earth, sun, path, circle, glowTexture } from './cosmos.js?v=2';
import { buildCraft, parts } from './spacecraft.js';
import { SourceModel } from './sources.js?v=2';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const worldUp = V(0, 1, 0),
  zAxis = V(0, 0, 1),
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
  const core = tube(0.012, 0x93f2d9, 0.85),
    halo = tube(0.04, 0x40d5ad, 0.12);
  const photons = [0, 1].map(() => {
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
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
  for (let i = 0; i < 3; i++) {
    const mat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { strength: { value: 0 } },
      vertexShader:
        'varying vec2 xy;void main(){xy=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 xy;uniform float strength;void main(){float r=length(xy);float edge=1.-smoothstep(.58,1.,r);vec2 cells=abs(fract(xy*9.+.5)-.5)/max(fwidth(xy*9.),vec2(.0001));float grid=1.-min(min(cells.x,cells.y),1.);float ring=1.-smoothstep(.005,.02,abs(r-.70));float a=(.034+.19*grid+.26*ring)*edge*strength;gl_FragColor=vec4(.95,.61,.29,a);}`,
    });
    root.add(new T.Mesh(new T.PlaneGeometry(18, 18), mat));
  }
  return root;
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
    this.renderer.setClearColor(0x0b0b14);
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
    this.floor = new T.Group();
    for (const r of [1.7, 2.5, 3.3])
      this.floor.add(
        path(
          circle(r).map((p) => p.setY(-0.77)),
          0x546674,
          0.24,
          r === 2.5 ? 0.07 : 0
        )
      );
    this.scene.add(this.floor);
    this.arms = pairs.map(makeArm);
    this.arms.forEach((v) => this.scene.add(v.root));
    this.waves = makeWaves();
    this.sources = new SourceModel();
    this.scene.add(this.waves, this.sources.root);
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
        '.mission-heading,.scene-tools,.view-tabs,.stage-key,.scale-control'
      )
    );
    this.hudDirty = true;
    this.hudObserver = new ResizeObserver(() => {
      this.hudDirty = true;
    });
    for (const control of this.hud) this.hudObserver.observe(control);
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
    if (view === 'formation' && mission === 'lisa') return Math.max(18.9, 23.8 / aspect);
    return Math.max(view === 'orbit' ? 19.0 : 16.4, (view === 'orbit' ? 25.7 : 23.1) / aspect);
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
    this.controls.enableDamping = true;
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
      const tick = [];
      for (let k = 0; k < 108; k++) {
        const major = k % 9 === 0;
        tick.push(
          point((k * TAU) / 108, 6.45),
          point((k * TAU) / 108, 6.45 + (major ? 0.16 : 0.06))
        );
      }
      this.orbits.add(
        new T.LineSegments(
          new T.BufferGeometry().setFromPoints(tick),
          new T.LineBasicMaterial({ color: 0x73909d, transparent: true, opacity: 0.57 })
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
    this.currentResponses = responses(this.patterns, waveform(s.event, s.progress));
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
  frame(dt, clock) {
    if (!this.width) return;
    this.lastClock = clock;
    const s = this.state,
      craft = s.view === 'craft',
      global = s.view === 'orbit' && s.mission === 'lisa';
    this.updatePositions();
    if (craft) {
      const target = s.explode ? 1 : 0;
      this.exploded = s.reduced ? target : T.MathUtils.damp(this.exploded, target, 8, dt);
      this.high[s.mission].explode(this.exploded);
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
      arm.core.material.color.set(value < -0.12 ? 0xabbff7 : 0x94f6dc);
      arm.halo.material.opacity = 0.105 + Math.abs(value) * 0.28;
      arm.photons.forEach((p, k) => {
        const t = (clock * (s.reduced ? 0 : 0.16) + i * 0.317 + k * 0.36) % 1;
        p.position.copy(start).lerp(end, k ? 1 - t : t);
        p.scale.setScalar((k ? 0.185 : 0.285) * shrink);
      });
    });
    this.waves.visible = s.activeEvent && s.layers.waves && !craft && s.view !== 'source';
    if (this.waves.visible) {
      const pol = polarization(s.event),
        travel = pol.travel,
        scale = global ? (s.equal ? 0.012 : 0.17) : 1;
      this.waves.quaternion.setFromUnitVectors(zAxis, travel);
      this.waves.position.copy(this.center);
      this.waves.scale.setScalar(scale);
      this.waves.children.forEach((w, i) => {
        const t = (s.progress * 3.15 + i / 3) % 1;
        w.position.z = -10 + 20 * t;
        w.material.uniforms.strength.value = Math.sin(Math.PI * t) ** 0.65;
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
      this.hudRects = this.hud
        .map((node) => node.getBoundingClientRect())
        .filter((rect) => rect.width && rect.height)
        .map((rect) => ({
          x: rect.left - base.left - 4,
          y: rect.top - base.top - 4,
          w: rect.width + 8,
          h: rect.height + 8,
        }));
      this.hudDirty = false;
    }
    return this.hudRects;
  }
  annotate(ctx, w, h, k = 1, hit = false) {
    const s = this.state;
    if (hit) this.screenPoints = [];
    const reserved = hit ? [...this.reservedAreas()] : [];
    const place = (x, y, width, height) => {
      const bounded = (xx, yy) => ({
        x: T.MathUtils.clamp(xx, 3 * k, Math.max(3 * k, w - width - 3 * k)),
        y: T.MathUtils.clamp(yy, 3 * k, Math.max(3 * k, h - height - 3 * k)),
        w: width,
        h: height,
      });
      const overlap = (p, r) =>
        Math.max(0, Math.min(p.x + p.w, r.x + r.w) - Math.max(p.x, r.x)) *
        Math.max(0, Math.min(p.y + p.h, r.y + r.h) - Math.max(p.y, r.y));
      const first = bounded(x, y),
        collisions = reserved.filter((r) => overlap(first, r) > 0);
      let best = first;
      if (collisions.length) {
        const candidates = [first];
        for (const r of collisions)
          candidates.push(
            bounded(x, r.y - height - 3 * k),
            bounded(x, r.y + r.h + 3 * k),
            bounded(r.x - width - 3 * k, y),
            bounded(r.x + r.w + 3 * k, y)
          );
        let minimum = Infinity;
        for (const p of candidates) {
          const score =
            reserved.reduce((sum, r) => sum + overlap(p, r), 0) * 20 + Math.hypot(p.x - x, p.y - y);
          if (score < minimum) {
            best = p;
            minimum = score;
          }
        }
      }
      reserved.push(best);
      return best;
    };
    const font = (px) =>
      '500 ' + px * k + 'px ui-monospace, "SF Mono", Menlo, "PingFang SC", monospace';
    const mark = (pos, txt, color, ox, oy, key, subtle = false) => {
      if (!pos) return;
      ctx.font = font(subtle ? 10 : 11);
      const hasDot = !!key;
      const padLeft = (hasDot ? 15 : 7) * k;
      const padRight = 7 * k;
      const tw = ctx.measureText(txt).width;
      const boxW = tw + padLeft + padRight;
      const boxH = 21 * k;
      const label = place(pos.x + ox * k, pos.y + (oy - 10.5) * k, boxW, boxH);
      const x = label.x,
        boxY = label.y,
        y = boxY + boxH * 0.5;
      const startX = T.MathUtils.clamp(pos.x, x, x + label.w),
        startY = T.MathUtils.clamp(pos.y, boxY, boxY + label.h);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(startX, startY);
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.52;
      ctx.lineWidth = 0.85 * k;
      ctx.stroke();
      ctx.globalAlpha = 0.82;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 1.8 * k, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
      const hot = hit && key && key === this.hoverKey;
      ctx.fillStyle = hot ? 'rgba(49, 50, 68, 0.96)' : 'rgba(24, 24, 37, 0.84)';
      ctx.beginPath();
      ctx.roundRect(x, boxY, boxW, boxH, 5 * k);
      ctx.fill();
      ctx.lineWidth = k;
      ctx.strokeStyle = hot ? '#b4befe' : 'rgba(205, 214, 244, 0.14)';
      ctx.stroke();
      if (hasDot) {
        ctx.fillStyle = hot ? '#b4befe' : color;
        ctx.beginPath();
        ctx.arc(x + 8 * k, y, 2.2 * k, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = hot ? '#cdd6f4' : color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, x + padLeft, y + 0.4 * k);
      if (key && hit) {
        this.screenPoints.push({ x: x - 3, y: boxY - 4, w: boxW + 6, h: boxH + 8, key });
        this.screenPoints.push({ x: pos.x - 15, y: pos.y - 15, w: 30, h: 30, key });
      }
    };
    const loc = (v) => this.location(v, w, h);
    ctx.save();
    ctx.lineJoin = 'round';
    if (s.view === 'source') {
      if (s.layers.labels)
        this.sources.labels.forEach((label, i) => {
          const pos = loc(label.p);
          if (pos)
            mark(pos, label.name, label.color, pos.x < w / 2 ? -97 : 36, i === 0 ? -34 : 32, null);
        });
    } else if (s.view === 'craft') {
      if (s.layers.labels) {
        const high = this.high[s.mission],
          ordered = Object.keys(parts).filter(
            (key) => s.explode || key !== 'inertial' || s.part === 'inertial'
          );
        const occupied = [];
        ordered.forEach((key) => {
          const pos = loc(high.anchors[key].getWorldPosition(V()));
          if (!pos) return;
          const left = key === 'solar' || key === 'inertial';
          let oy = key === 'solar' ? -26 : key === 'optics' ? 10 : key === 'propulsion' ? 37 : -8;
          for (const other of occupied)
            if (other.left === left && Math.abs(pos.y + oy * k - other.y) < 22 * k) oy += 28;
          occupied.push({ left, y: pos.y + oy * k });
          mark(
            pos,
            parts[key].name,
            key === s.part ? '#f9e2af' : '#bac2de',
            left ? -111 : 43,
            oy,
            key
          );
        });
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
            '#94e2d5',
            left ? -54 : 17,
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
              global ? -72 : -73,
              global ? -15 : 18,
              null,
              true
            );
          }
        }
        if (global) {
          const sol = loc(V());
          if (sol) mark(sol, '太阳 SUN', '#f9e2af', 20, 33, null, true);
          if (compact) mark(loc(this.center), 'LISA 编队', '#94e2d5', 27, 14, 'formation');
          if (s.layers.orbits) {
            const az = this.trailAngle.rotation.y + Math.PI / 18;
            mark(
              loc(V(2.4 * Math.cos(az), 0, -2.4 * Math.sin(az))),
              '20°',
              '#fab387',
              2,
              -16,
              null,
              true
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
            const tag = place(best.x - tw / 2 - 7 * k, best.y + 5 * k, tw + 14 * k, 18 * k);
            ctx.fillStyle = 'rgba(24, 24, 37, 0.86)';
            ctx.beginPath();
            ctx.roundRect(tag.x, tag.y, tag.w, tag.h, 5 * k);
            ctx.fill();
            ctx.lineWidth = 0.8 * k;
            ctx.strokeStyle = 'rgba(148, 226, 213, 0.28)';
            ctx.stroke();
            ctx.fillStyle = '#94e2d5';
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
  async capture(graph) {
    this.finishMotion();
    this.frame(0, this.lastClock || 0);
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
      ctx.fillStyle = s.mission === 'lisa' ? '#fab387' : '#b4befe';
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
      if (s.activeEvent && graph) {
        const gw = 528,
          gh = 85,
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
        ctx.fillStyle = '#fab387';
        ctx.fillText('入射 h₊', gx + 5, gy - 8);
        ctx.fillStyle = '#94e2d5';
        ctx.fillText('两臂差分  ' + m.code + '–0' + (s.sat + 1), gx + 105, gy - 8);
        ctx.drawImage(graph, gx, gy, gw, gh);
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
