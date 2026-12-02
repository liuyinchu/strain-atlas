import * as T from 'three';
import { TAU, eventTypes, waveKinematics, waveform } from './science.js';
import { circle, path, glowTexture } from './cosmos.js?v=2';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const sourceNames = { chirp: ['主黑洞', '伴黑洞'], binary: ['白矮星 A', '白矮星 B'] };
function veil(size, color, opacity) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: glowTexture(),
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    })
  );
  sprite.scale.setScalar(size);
  return sprite;
}
function blackHole(radius, tint) {
  const root = new T.Group(),
    facing = new T.Group();
  root.add(
    new T.Mesh(
      new T.SphereGeometry(radius, 64, 40),
      new T.MeshBasicMaterial({ color: 0x010306, toneMapped: false })
    )
  );
  // These rings identify the silhouette in the conceptual source view.
  const material = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Vector3(...tint) } },
    side: T.DoubleSide,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader:
      'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform vec3 tint;void main(){float r=length(v);float a=atan(v.y,v.x);float edge=abs(r-.46);float ring=exp(-edge*130.)+.46*exp(-edge*42.)+.13*exp(-edge*15.);float asym=.65+.35*cos(a+.42);float mask=smoothstep(.42,.463,r);vec3 col=mix(tint,vec3(1.,.94,.80),exp(-edge*180.)*.75);gl_FragColor=vec4(col,clamp(ring*asym*mask,0.,1.));}`,
  });
  facing.add(new T.Mesh(new T.PlaneGeometry(radius * 4.4, radius * 4.4), material));
  root.add(facing);
  const ring = new T.Mesh(
    new T.PlaneGeometry(radius * 5.6, radius * 5.6),
    new T.ShaderMaterial({
      uniforms: { tone: { value: new T.Vector3(...tint) } },
      side: T.DoubleSide,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader:
        'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform vec3 tone;void main(){float r=length(v),a=atan(v.y,v.x);float band=smoothstep(.38,.49,r)*(1.-smoothstep(.53,.92,r));float streak=.55+.20*sin(184.*r+3.*sin(3.*a+23.*r))+.12*sin(347.*r+2.*sin(6.*a));float l=.62+.38*cos(a+.65);vec3 c=mix(tone,vec3(1.,.86,.69),.48*(1.-smoothstep(.44,.74,r)));gl_FragColor=vec4(c,clamp(band*streak*l,0.,1.));}`,
    })
  );
  ring.rotation.x = -Math.PI * 0.47;
  ring.rotation.z = 0.24;
  root.add(ring);
  return { root, facing };
}
function dwarf(radius, warm) {
  const g = new T.Group(),
    color = warm ? 0xffe6c3 : 0xd0e9ff;
  const star = new T.Mesh(
    new T.SphereGeometry(radius, 60, 40),
    new T.ShaderMaterial({
      uniforms: { tone: { value: new T.Color(color) } },
      vertexShader:
        'varying vec3 n;varying vec3 w;varying vec3 p;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;n=normalize(mat3(modelMatrix)*normal);p=normalize(position);gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader:
        'uniform vec3 tone;varying vec3 n;varying vec3 w;varying vec3 p;void main(){float mu=max(0.,dot(normalize(n),normalize(cameraPosition-w)));float gran=.015*sin(p.x*122.+sin(p.y*46.))*sin(p.z*127.);vec3 c=mix(tone*vec3(.68,.75,.89),vec3(1.),.31+.63*pow(mu,.63)+gran);gl_FragColor=vec4(c,1.);}',
    })
  );
  g.add(star, veil(radius * 5, color, 0.3));
  return g;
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
    this.trails = [0, 1].map((i) => {
      const line = path(
        Array.from({ length: 101 }, () => V()),
        i ? 0xc9ae84 : 0x91a6b2,
        0.55
      );
      line.frustumCulled = false;
      this.root.add(line);
      return line;
    });
    this.reference = new T.Group();
    this.packet.add(this.reference);
    this.reference.add(path(circle(3.85), 0x8d9da6, 0.67, 0.11));
    const dots = new T.InstancedMesh(
      new T.SphereGeometry(0.095, 16, 10),
      new T.MeshStandardMaterial({
        color: 0x91efcf,
        emissive: 0x20483c,
        metalness: 0.31,
        roughness: 0.42,
      }),
      36
    );
    this.packet.add(dots);
    this.dots = dots;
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
    if (id === 'packet') {
      const [hp, hc] = waveform(id, progress),
        pos = (a, r) => {
          const x = r * Math.cos(a),
            z = r * Math.sin(a);
          return V(x + 0.38 * (hp * x + hc * z), 0, z + 0.38 * (hc * x - hp * z));
        };
      const matrix = new T.Matrix4();
      for (let i = 0; i < 36; i++)
        this.dots.setMatrixAt(i, matrix.makeTranslation(...pos((TAU * i) / 36, 3.85).toArray()));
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
      ring.scale.setScalar(4.1 + 3.4 * f);
      ring.position.y = -0.15;
      ring.material.opacity = 0.07 + 0.35 * (1 - f) ** 2;
    });
  }
}
