import * as T from 'three';
import { TAU, eventTypes, waveKinematics, waveform } from './science.js';
import { circle, path, corona } from './cosmos.js?v=3';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const sourceNames = { chirp: ['主黑洞', '伴黑洞'], binary: ['白矮星 A', '白矮星 B'] };
const discVertex = `
  varying vec2 v;
  void main() {
    v = uv * 2. - 1.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

function blackHole(radius, tint) {
  const root = new T.Group(), facing = new T.Group();
  root.add(new T.Mesh(
    new T.SphereGeometry(radius, 64, 40),
    new T.MeshBasicMaterial({ color: 0x010306, toneMapped: false })
  ));
  // Accretion and silhouette overlays use display-space tints.
  const common = {
    uniforms: { tint: { value: new T.Vector3(...tint) } },
    side: T.DoubleSide, transparent: true, forceSinglePass: true,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
    vertexShader: discVertex,
  };
  const material = new T.ShaderMaterial({
    ...common,
    fragmentShader: `
      varying vec2 v;
      uniform vec3 tint;
      void main() {
        float radius = length(v);
        float edge = abs(radius - .468);
        float width = max(.003, fwidth(radius) * .63);
        float line = 1. - smoothstep(.001, .001 + width, edge);
        float ring = .92 * line + .54 * exp(-edge * 59.) + .12 * exp(-edge * 15.);
        float asym = .72 + .28 * cos(atan(v.y, v.x) + .42);
        vec3 hot = mix(tint, vec3(1.,.95,.83), line * .92);
        gl_FragColor = vec4(hot, clamp(ring * asym * smoothstep(.443,.463,radius),0.,1.));
      }
    `,
  });
  facing.add(new T.Mesh(new T.PlaneGeometry(radius * 4.4, radius * 4.4), material));
  root.add(facing);
  const disk = new T.Mesh(new T.PlaneGeometry(radius * 5.6, radius * 5.6), new T.ShaderMaterial({
    ...common,
    fragmentShader: `
      varying vec2 v;
      uniform vec3 tint;
      void main() {
        float r = length(v), a = atan(v.y, v.x);
        float band = smoothstep(.36,.455,r) * (1.-smoothstep(.48,.94,r));
        float streak = .60 + .22 * sin(163.*r + 2.8*sin(3.*a+23.*r))
                            + .12 * sin(287.*r + 2.*sin(6.*a));
        float approaching = .5 + .5 * cos(a + .65);
        float beam = .23 + .99 * pow(approaching, 1.48);
        vec3 color = mix(vec3(.84,.27,.095), tint, approaching);
        float heat = (.66 * approaching + .25) * (1. - smoothstep(.43, .76, r));
        gl_FragColor = vec4(mix(color, vec3(1.,.93,.74),heat), band * streak * beam);
      }
    `,
  }));
  disk.rotation.x = -Math.PI * .47;
  disk.rotation.z = .24;
  root.add(disk);
  return { root, facing };
}

function dwarf(radius, warm) {
  const group = new T.Group();
  group.scale.setScalar(radius);
  const color = warm ? 0xffe4be : 0xcde6ff;
  const star = new T.Mesh(new T.SphereGeometry(1, 64, 40), new T.ShaderMaterial({
    uniforms: {
      rim: { value: new T.Color(color) },
      core: { value: new T.Color(warm ? 0xfffdf7 : 0xffffff) },
    },
    vertexShader: `
      varying vec3 n, w, p;
      void main() {
        vec4 wp = modelMatrix * vec4(position,1.);
        n = mat3(modelMatrix) * normal;
        p = position;
        w = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 n, w, p;
      uniform vec3 rim, core;
      void main() {
        float mu = clamp(dot(normalize(n), normalize(cameraPosition-w)), 0., 1.);
        vec3 point = normalize(p);
        float convection = sin(89.*point.x + 3.*sin(point.z*14.)) * sin(128.*point.y + sin(point.x*34.));
        float lum = (.18 + .47 * mu + .53 * mu * mu) * (1. + .06 * convection);
        vec3 color = mix(rim * rim, core, .84 * pow(mu, 2.4)) * lum;
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  group.add(star, corona(color, 3.2, .28, 4.), corona(color, 6.6, .13, 3.6));
  return group;
}

function fadingTrack(tint) {
  const track = path(Array.from({ length: 101 }, () => V()), 0xffffff, .93);
  const colors = [];
  const color = new T.Color(tint);
  for (let i = 0; i <= 100; i++) {
    const progress = i / 100;
    colors.push(color.r, color.g, color.b, progress ** 1.65);
  }
  track.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  track.material.vertexColors = true;
  track.frustumCulled = false;
  return track;
}

function binaryReference() {
  const group = new T.Group();
  for (const fraction of [.53, .47]) {
    group.add(path(circle(5.1 * fraction), 0x99a8c7, .30, .068));
  }
  group.add(
    path([V(-.22,0,0),V(.22,0,0)], 0xbbc7db, .74),
    path([V(0,0,-.22),V(0,0,.22)], 0xbbc7db, .74)
  );
  return group;
}

function displacementLines(count) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(count * 6), 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(count * 6), 3));
  const lines = new T.LineSegments(geometry, new T.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: .79, depthWrite: false, toneMapped: false,
  }));
  lines.frustumCulled = false;
  return lines;
}

export class SourceModel {
  constructor() {
    this.root = new T.Group();
    this.chirp = new T.Group();
    this.binary = new T.Group();
    this.packet = new T.Group();
    this.root.add(this.chirp, this.binary, this.packet);
    this.holes = [blackHole(0.78, [1, 0.51, 0.19]), blackHole(0.58, [1, 0.72, 0.43])];
    this.dwarfs = [dwarf(0.62, false), dwarf(0.84, true)];
    this.chirp.add(...this.holes.map((h) => h.root));
    this.binary.add(...this.dwarfs);
    this.circles = new T.Group();
    this.root.add(this.circles);
    for (let k = 0; k < 3; k++) this.circles.add(path(circle(1, 200), 0xcbb38e, 0.44));
    this.trails = [fadingTrack(0xa7c6db), fadingTrack(0xf4bf8b)];
    this.root.add(...this.trails);
    this.binaryGuide = binaryReference();
    this.binary.add(this.binaryGuide);
    this.reference = new T.Group();
    this.packet.add(this.reference);
    this.reference.add(path(circle(3.85), 0x8d9da6, 0.67, 0.11));
    const dots = new T.InstancedMesh(
      new T.SphereGeometry(0.095, 16, 10),
      new T.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x0c171a,
        metalness: 0.31,
        roughness: 0.42,
      }),
      36
    );
    this.packet.add(dots);
    this.dots = dots;
    dots.frustumCulled = false;
    this.offsets = displacementLines(dots.count);
    this.reference.add(this.offsets);
    this.stretch = new T.Color();
    this.compress = new T.Color();
    this.dotColor = new T.Color();
    this.translation = new T.Matrix4();
    for (let i = 0; i < 4; i++) {
      const a = (TAU * i) / 8;
      const dir = V(Math.cos(a), 0, Math.sin(a));
      const arm = path([dir.clone().multiplyScalar(-.96),dir.multiplyScalar(.96)],
        i % 2 === 0 ? 0xfab387 : 0xcba6f7, .52);
      this.reference.add(arm);
    }
    this.shape = path(circle(3.85, 144), 0x97e8c9, 0.82);
    this.shape.frustumCulled = false;
    this.packet.add(this.shape);
    this.reference.add(
      path([V(-4.8, 0, 0), V(4.8, 0, 0)], 0xbd9060, 0.58, 0.12),
      path([V(0, 0, -4.8), V(0, 0, 4.8)], 0x7c9baa, 0.58, 0.12)
    );
    this.labels = [];
    this.root.visible = false;
  }
  update(s, cam) {
    const id = s.event,
      progress = s.progress;
    this.chirp.visible = id === 'chirp';
    this.binary.visible = id === 'binary';
    this.packet.visible = id === 'packet';
    this.circles.visible = id !== 'packet' && s.layers.waves;
    this.trails.forEach((l) => (l.visible = id !== 'packet' && s.layers.orbits));
    this.reference.visible = s.layers.orbits;
    this.binaryGuide.visible = s.layers.orbits;
    if (id === 'packet') {
      const [hp, hc] = waveform(id, progress),
        pos = (a, r) => {
          const x = r * Math.cos(a),
            z = r * Math.sin(a);
          return V(x + 0.38 * (hp * x + hc * z), 0, z + 0.38 * (hc * x - hp * z));
        };
      const { position, color } = this.offsets.geometry.attributes;
      this.stretch.set(s.colors.diff);
      this.compress.set(s.colors.negative);
      for (let i = 0; i < this.dots.count; i++) {
        const a = TAU * i / this.dots.count;
        const current = pos(a, 3.85);
        const x = 3.85 * Math.cos(a), z = 3.85 * Math.sin(a);
        const radial = ((current.x - x) * x + (current.z - z) * z) / 3.85;
        const amount = T.MathUtils.smoothstep(radial, -.34, .34);
        const tint = this.dotColor.lerpColors(this.compress, this.stretch, amount);
        this.dots.setMatrixAt(i, this.translation.makeTranslation(current.x, 0, current.z));
        this.dots.setColorAt(i, tint);
        position.setXYZ(i * 2, x, 0, z);
        position.setXYZ(i * 2 + 1, current.x, 0, current.z);
        color.setXYZ(i * 2, tint.r * .35, tint.g * .35, tint.b * .35);
        color.setXYZ(i * 2 + 1, tint.r, tint.g, tint.b);
      }
      color.needsUpdate = true;
      position.needsUpdate = true;
      this.dots.instanceColor.needsUpdate = true;
      this.dots.instanceMatrix.needsUpdate = true;
      const buffer = this.shape.geometry.attributes.position;
      for (let i = 0; i < buffer.count; i++) {
        const p = pos((TAU * i) / (buffer.count - 1), 3.85);
        buffer.setXYZ(i, p.x, 0, p.z);
      }
      buffer.needsUpdate = true;
      this.labels = [
        { p: pos(0.5, 3.85), name: '自由检验粒子', color: '#94e2d5' },
        { p: V(-3.85, 0, 0), name: '参考圆环', color: '#bac2de' },
      ];
      return;
    }
    const kin = waveKinematics(id, progress),
      orbitPhase = kin.phase / 2 + 0.46,
      ratio = id === 'chirp' ? 0.43 : 0.53;
    const sep = id === 'chirp' ? 6.7 * Math.pow(0.0008 / kin.frequency, 2 / 3) : 5.1;
    const bodies = id === 'chirp' ? this.holes.map((h) => h.root) : this.dwarfs;
    const radii = [sep * ratio, sep * (1 - ratio)];
    for (let i = 0; i < 2; i++) {
      const ang = orbitPhase + Math.PI * i,
        r = radii[i];
      bodies[i].position.set(Math.cos(ang) * r, 0, -Math.sin(ang) * r);
      if (id === 'chirp') this.holes[i].facing.quaternion.copy(cam.quaternion);
      const buffer = this.trails[i].geometry.attributes.position;
      for (let j = 0; j < buffer.count; j++) {
        const f = j / (buffer.count - 1),
          t = ang - (1 - f) * Math.PI * 1.36,
          rad = r * (1 + (id === 'chirp' ? 0.13 : 0) * (1 - f));
        buffer.setXYZ(j, rad * Math.cos(t), -0.04, -rad * Math.sin(t));
      }
      buffer.needsUpdate = true;
    }
    this.labels = bodies.map((b, i) => ({
      p: b.position,
      name: sourceNames[id][i],
      color: id === 'chirp' ? '#fab387' : '#89dceb',
    }));
    this.circles.children.forEach((ring, k) => {
      const f = (progress * eventTypes[id].duration * (id === 'chirp' ? 0.001 : 0.003) + k / 3) % 1;
      const points = ring.geometry.attributes.position;
      const radius = 4.1 + 3.4 * f;
      for (let n = 0; n < points.count; n++) {
        const theta = TAU * n / (points.count - 1);
        const phase = 2 * theta - kin.phase + f * TAU;
        const r = radius * (1 + .056 * Math.cos(phase));
        points.setXYZ(n, r * Math.cos(theta), .11 * Math.sin(phase), -r * Math.sin(theta));
      }
      points.needsUpdate = true;
      ring.frustumCulled = false;
      ring.position.y = -0.15;
      ring.material.opacity = .39 * Math.sin(f * Math.PI) ** .65 * (1 - .64 * f);
    });
  }
}
