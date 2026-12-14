import * as T from 'three';

const TAU = 2 * Math.PI;
export const parts = {
  solar: {
    name: '太阳电池阵',
    en: 'SOLAR ARRAY',
    txt: '电池片将日光转换为电能，支撑光学载荷与平台连续运行。',
  },
  optics: {
    name: '双望远镜',
    en: 'TELESCOPE ASSEMBLY',
    txt: '两套望远镜夹角约 60°，分别沿相邻激光臂发射与接收近红外光。',
  },
  inertial: {
    name: '惯性参考组件',
    en: 'INERTIAL REFERENCE',
    txt: '两枚自由落体检验质量提供惯性基准，光学平台读取沿臂方向的相对位移。',
  },
  propulsion: {
    name: '微推力系统',
    en: 'MICROPROPULSION',
    txt: '无拖曳控制用微小推力修正星体位置，使平台跟随内部检验质量。',
  },
};
function prng(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function texture(type) {
  const c = document.createElement('canvas');
  c.width = type === 'solar' ? 512 : 384;
  c.height = type === 'solar' ? 512 : 256;
  const ctx = c.getContext('2d');
  const rand = prng(type === 'solar' ? 87 : 401);
  const w = c.width,
    h = c.height;
  if (type === 'solar') {
    ctx.fillStyle = '#0d1622';
    ctx.fillRect(0, 0, w, h);
    for (let y = 1; y < h; y += 32)
      for (let x = 1; x < w; x += 51) {
        const l = rand();
        const gradient = ctx.createLinearGradient(x, y, x + 50, y + 30);
        gradient.addColorStop(0, 'hsl(' + (213 + 6 * l) + ' 40% ' + (17 + l * 12) + '%)');
        gradient.addColorStop(1, 'hsl(' + (226 + 8 * l) + ' 39% ' + (9 + l * 5) + '%)');
        ctx.fillStyle = gradient;
        ctx.fillRect(x + 1, y + 1, 48, 29);
        ctx.fillStyle = '#8295a0';
        ctx.fillRect(x + 1, y + 15, 48, 0.75);
        ctx.fillStyle = '#42576e';
        for (let i = 3; i < 48; i += 4) ctx.fillRect(x + i, y + 2, 0.65, 27);
      }
    ctx.strokeStyle = '#a88f65';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 128);
      ctx.lineTo(w, i * 128);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#a98135';
    ctx.fillRect(0, 0, w, h);
    // Piecewise folds give the thermal blanket distinct creases at close range.
    const grid = [];
    const cols = 24,
      rows = 14;
    for (let y = 0; y <= rows; y++) {
      grid[y] = [];
      for (let x = 0; x <= cols; x++)
        grid[y].push([
          (w * (x + (x > 0 && x < cols ? (rand() - 0.5) * 0.9 : 0))) / cols,
          (h * (y + (y > 0 && y < rows ? (rand() - 0.5) * 0.9 : 0))) / rows,
        ]);
    }
    function tri(p, q, s) {
      const l = rand();
      const grad = ctx.createLinearGradient(p[0], p[1], s[0] + 1, s[1] + 1);
      grad.addColorStop(0, 'hsl(' + (38 + 4 * l) + ' 65% ' + (29 + 25 * l) + '%)');
      grad.addColorStop(0.82, 'hsl(43 75% ' + (37 + 26 * l) + '%)');
      grad.addColorStop(1, 'hsl(45 76% ' + (45 + 25 * l) + '%)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(...p);
      ctx.lineTo(...q);
      ctx.lineTo(...s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(53,34,11,.30)';
      ctx.lineWidth = 0.55;
      ctx.stroke();
    }
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const [p, q, s, d] = [grid[y][x], grid[y][x + 1], grid[y + 1][x + 1], grid[y + 1][x]];
        tri(p, q, s);
        tri(p, s, d);
      }
    ctx.fillStyle = 'rgba(62,42,22,.64)';
    for (let x = 0; x < w; x += 48) ctx.fillRect(x, 0, 2, h);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const materials = {};
function mat() {
  if (materials.gold) return materials;
  const std = (color, metalness, roughness, options = {}) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, ...options });
  const blanket = texture('foil');
  blanket.wrapS = T.RepeatWrapping;
  blanket.repeat.set(2, 1);
  Object.assign(materials, {
    gold: std(0xffe7ac, 0.58, 0.46, { map: blanket, bumpMap: blanket, bumpScale: 0.022 }),
    alloy: std(0xa9b4bd, 0.78, 0.32),
    dark: std(0x26303a, 0.64, 0.52),
    black: std(0x111820, 0.45, 0.5),
    ring: std(0xdec191, 0.74, 0.37),
    blue: std(0xc2d9ff, 0.11, 0.66, {
      map: texture('solar'),
      side: T.DoubleSide,
      envMapIntensity: 0.17,
    }),
    inner: std(0x131b24, 0.22, 0.45),
    glass: std(0x184d61, 0.52, 0.16, { emissive: 0x08252e, emissiveIntensity: 0.5 }),
    mass: std(0xf1cf78, 0.86, 0.24),
    bench: std(0xa69c8e, 0.46, 0.57),
    silver: std(0xdfecf5, 0.86, 0.27),
    line: new T.LineBasicMaterial({ color: 0x9bafbb, transparent: true, opacity: 0.38 }),
  });
  return materials;
}
function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(g, m);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
function cylinder(p, r1, r2, h, segments, m, x, y, z, theta = 0) {
  return mesh(p, new T.CylinderGeometry(r1, r2, h, segments, 1, false, theta), m, x, y, z);
}
function box(p, x, y, z, w, h, d, m) {
  return mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z);
}
function disc(p, r, sides, m, x, y, z, angle = 0) {
  const o = mesh(p, new T.CircleGeometry(r, sides, angle), m, x, y, z);
  o.rotation.x = -Math.PI / 2;
  return o;
}
function rod(p, from, to, r, m) {
  const a = new T.Vector3(...from),
    b = new T.Vector3(...to),
    d = b.clone().sub(a);
  const o = mesh(p, new T.CylinderGeometry(r, r, d.length(), 6), m);
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  return o;
}
function frontCylinder(p, r1, r2, length, z, m, segments = 24) {
  const o = cylinder(p, r1, r2, length, segments, m, 0, 0, z);
  o.rotation.x = Math.PI / 2;
  return o;
}
function frontRing(p, r, t, z, m) {
  const o = mesh(p, new T.TorusGeometry(r, t, 6, 32), m, 0, 0, z);
  return o;
}

function harness(parent, points, r, material) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  return mesh(parent, new T.TubeGeometry(curve, 22, r, 6, false), material);
}
function panelLabel(parent, mission) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#202831';
  ctx.fillRect(0, 0, 256, 72);
  ctx.fillStyle = '#e5d09b';
  ctx.fillRect(7, 9, 4, 54);
  ctx.font = 'bold 28px Arial';
  ctx.fillStyle = '#e7e5dd';
  ctx.fillText(mission === 'lisa' ? 'LISA' : 'TIANQIN', 21, 36);
  ctx.font = '13px monospace';
  ctx.fillStyle = '#c1bfb1';
  ctx.fillText('OPTICAL PAYLOAD', 21, 56);
  for (let i = 0; i < 15; i++) {
    ctx.fillStyle = i % 2 ? '#e9e5dd' : '#46505a';
    ctx.fillRect(181 + i * 4, 13, 2, 42);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  mesh(
    parent,
    new T.PlaneGeometry(0.38, 0.115),
    new T.MeshBasicMaterial({ map: tex, toneMapped: false }),
    0,
    0,
    0.021
  );
}
function serviceDetails(bus, sides, m, mission) {
  const apothem = Math.cos(Math.PI / sides) * 1.016;
  for (let i = 0; i < sides; i++) {
    const a = (TAU * i) / sides,
      facet = new T.Group();
    facet.position.set(apothem * Math.sin(a), -0.12, apothem * Math.cos(a));
    facet.rotation.y = a;
    bus.add(facet);
    if (i === 1) {
      panelLabel(facet, mission);
    }
    if (i % 3 === 0) {
      box(facet, 0, 0, 0.012, 0.49, 0.25, 0.022, m.black);
      for (let k = 0; k < 6; k++)
        box(facet, 0, -0.094 + k * 0.037, 0.028, 0.42, 0.008, 0.009, m.alloy);
    } else {
      for (const x of [-0.2, 0.2]) {
        const o = cylinder(facet, 0.016, 0.016, 0.013, 6, m.silver, x, 0.16, 0.018);
        o.rotation.x = Math.PI / 2;
      }
    }
  }
  cylinder(bus, 0.83, 0.83, 0.021, sides, m.black, 0, 0.185, 0);
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    rod(
      bus,
      [0.21 * Math.sin(a), 0.2, 0.21 * Math.cos(a)],
      [0.77 * Math.sin(a), 0.2, 0.77 * Math.cos(a)],
      0.012,
      m.alloy
    );
  }
  for (const sign of [-1, 1]) {
    harness(
      bus,
      [
        [sign * 0.73, 0.2, -0.22],
        [sign * 0.8, 0.22, 0.04],
        [sign * 0.73, 0.23, 0.35],
        [sign * 0.55, 0.23, 0.45],
        [sign * 0.5, 0.24, 0.6],
      ],
      0.018,
      m.ring
    );
    harness(
      bus,
      [
        [sign * 0.68, 0.2, -0.25],
        [sign * 0.75, 0.22, 0.04],
        [sign * 0.68, 0.23, 0.34],
        [sign * 0.49, 0.22, 0.43],
        [sign * 0.45, 0.24, 0.6],
      ],
      0.012,
      m.black
    );
  }
}
function telescope(parent, sign, m, detail) {
  const g = new T.Group();
  g.position.set(sign * 0.37, 0.03, 0.5);
  g.rotation.y = (sign * Math.PI) / 6;
  parent.add(g);
  frontCylinder(g, 0.245, 0.26, 0.63, 0.26, m.dark);
  frontCylinder(g, 0.31, 0.245, 0.28, 0.66, m.gold);
  frontCylinder(g, 0.32, 0.32, 0.16, 0.83, m.black);
  frontCylinder(g, 0.246, 0.246, 0.012, 0.918, m.glass);
  frontRing(g, 0.289, 0.029, 0.92, m.alloy);
  if (detail) {
    for (let i = 0; i < 5; i++) frontRing(g, 0.238 + i * 0.002, 0.012, 0.04 + i * 0.105, m.alloy);
    frontRing(g, 0.225, 0.014, 0.929, m.dark);
    for (let i = 0; i < 3; i++) {
      const a = (TAU * i) / 3;
      rod(g, [0, 0, 0.935], [0.23 * Math.cos(a), 0.23 * Math.sin(a), 0.935], 0.009, m.black);
    }
    frontCylinder(g, 0.074, 0.062, 0.038, 0.944, m.dark);
    for (const side of [-1, 1])
      rod(g, [side * 0.24, -0.27, -0.02], [side * 0.29, -0.09, 0.68], 0.027, m.alloy);
  }
}
// Each detailed subsystem owns its materials. Maps and geometry can stay shared.
function subsystem(group, accent) {
  const clones = new Map();
  const weight = { value: 0 };
  group.traverse(node => {
    const original = node.material;
    if (!original?.isMeshStandardMaterial) return;
    if (!clones.has(original)) {
      const material = original.clone();
      material.onBeforeCompile = shader => {
        shader.uniforms.selection = weight;
        shader.uniforms.accent = { value: accent };
        shader.fragmentShader = 'uniform vec3 accent; uniform float selection;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
            float edge = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 2.8);
            totalEmissiveRadiance += selection * accent * (.047 + .48 * edge);
          `
        );
      };
      clones.set(original, material);
    }
    node.material = clones.get(original);
  });
  return (target, dt, instant) => {
    const next = instant ? target : T.MathUtils.damp(weight.value, target, 12, dt);
    if (Math.abs(next - weight.value) < .0001 && !instant) return;
    weight.value = next;
    for (const [original, material] of clones) {
      material.color.copy(original.color).multiplyScalar(.84 + .19 * next);
      material.envMapIntensity = original.envMapIntensity * (.86 + .37 * next);
    }
  };
}

function alignmentBeams(telescopes) {
  const beams = [];
  const geometry = new T.CylinderGeometry(.105, .036, 2.2, 24, 1, true);
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: T.AdditiveBlending,
    uniforms: { beamColor: { value: new T.Color() } },
    vertexShader: `
      varying float distanceAlong;
      varying vec3 eyeNormal, viewDirection;
      void main() {
        distanceAlong = uv.y;
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        eyeNormal = normalMatrix * normal;
        viewDirection = -eye.xyz;
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: `
      varying float distanceAlong;
      varying vec3 eyeNormal, viewDirection;
      uniform vec3 beamColor;
      void main() {
        float facing = abs(dot(normalize(eyeNormal), normalize(viewDirection)));
        float core = .12 + .56 * pow(facing, 2.);
        gl_FragColor = vec4(beamColor, core * pow(1. - distanceAlong, 1.85));
        #include <colorspace_fragment>
      }
    `,
  });
  for (const telescope of telescopes) {
    const beam = mesh(telescope, geometry, material, 0, 0, .97 + 1.1);
    beam.rotation.x = Math.PI / 2;
    beams.push(beam);
  }
  return (visible, color) => {
    material.uniforms.beamColor.value.set(color);
    for (const beam of beams) beam.visible = visible;
  };
}

function assemblyGuides(root) {
  const guide = new T.Group();
  root.add(guide);
  const dashed = new T.LineDashedMaterial({
    transparent: true, depthWrite: false, toneMapped: false, dashSize: .038, gapSize: .028,
  });
  const ring = new T.RingGeometry(.026, .035, 18);
  const outline = new T.MeshBasicMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide,
  });
  const axes = [];
  for (const sign of [-1, 1]) {
    for (const [x, z, y, delta] of [
      [.67, .64, -.34, -.32], [.42, -.24, .19, .83],
      [.57, .72, .08, .48], [.66, -.47, .28, 1.51]
    ]) {
      const geometry = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 1, 0)]);
      const line = new T.Line(geometry, dashed);
      line.computeLineDistances();
      line.position.set(sign * x, y, z);
      const marker = mesh(guide, ring, outline);
      marker.rotation.x = Math.PI / 2;
      guide.add(line);
      axes.push({ line, marker, delta });
    }
  }
  return (f, color) => {
    guide.visible = f > .02;
    if (!guide.visible) return;
    dashed.color.set(color);
    outline.color.set(color);
    dashed.opacity = .61 * f;
    outline.opacity = .85 * f;
    for (const { line, marker, delta } of axes) {
      line.scale.y = f * delta;
      marker.position.copy(line.position);
      marker.position.y += line.scale.y;
    }
  };
}

export function buildCraft(mission, detail = true) {
  const m = mat(),
    root = new T.Group(),
    bus = new T.Group(),
    optics = new T.Group(),
    solar = new T.Group(),
    core = new T.Group(),
    jets = new T.Group();
  root.add(bus, core, optics, solar, jets);
  const lisa = mission === 'lisa',
    sides = lisa ? 10 : 8;
  cylinder(bus, 1.03, 1.0, 0.52, sides, m.gold, 0, -0.14, 0, Math.PI / sides);
  cylinder(bus, 1.06, 1.04, 0.073, sides, m.dark, 0, -0.415, 0, Math.PI / sides);
  cylinder(bus, 1.06, 1.04, 0.061, sides, m.ring, 0, 0.142, 0, Math.PI / sides);
  const panelR = lisa ? 1.46 : 1.07;
  cylinder(solar, panelR, panelR, 0.055, lisa ? 48 : 8, m.dark, 0, 0.44, 0, Math.PI / 8);
  disc(solar, panelR * 0.984, lisa ? 48 : 8, m.blue, 0, 0.484, 0, lisa ? 0 : Math.PI / 8);
  if (detail) {
    const rim = new T.Mesh(
      new T.RingGeometry(panelR * 0.976, panelR, lisa ? 48 : 8, 1, lisa ? 0 : Math.PI / 8),
      m.alloy
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.485;
    solar.add(rim);
    for (let n = 0; n < (lisa ? 8 : 4); n++) {
      const a = (TAU * n) / (lisa ? 8 : 4) + Math.PI / 8;
      rod(
        solar,
        [0.1 * Math.cos(a), 0.49, 0.1 * Math.sin(a)],
        [panelR * 0.94 * Math.cos(a), 0.49, panelR * 0.94 * Math.sin(a)],
        0.007,
        m.ring
      );
    }
  }
  if (!lisa) {
    for (const sign of [-1, 1]) {
      box(solar, sign * 1.35, 0.22, 0, 1.1, 0.072, 0.12, m.alloy);
      box(solar, sign * 1.65, 0.244, -0.04, 1.06, 0.076, 1.12, m.dark);
      const wing = mesh(solar, new T.PlaneGeometry(1.01, 1.06), m.blue, sign * 1.65, 0.285, -0.04);
      wing.rotation.x = -Math.PI / 2;
      if (detail) rod(solar, [sign * 0.82, 0.38, -0.29], [sign * 1.52, 0.2, -0.54], 0.025, m.ring);
    }
  }
  for (const sign of [-1, 1]) telescope(optics, sign, m, detail);
  if (detail) {
    serviceDetails(bus, sides, m, mission);
    for (let i = 0; i < sides; i++) {
      const a = (TAU * i) / sides + Math.PI / sides,
        x = Math.sin(a),
        z = Math.cos(a);
      rod(bus, [x * 1.008, -0.365, z * 1.008], [x * 1.042, 0.1, z * 1.042], 0.021, m.ring);
      cylinder(
        solar,
        0.034,
        0.034,
        0.015,
        8,
        m.silver,
        x * panelR * 0.92,
        0.494,
        z * panelR * 0.92
      );
    }
    for (const sign of [-1, 1]) {
      const x = sign * 0.42;
      const board = box(core, x, 0.179, 0.13, 0.66, 0.075, 0.82, m.bench);
      board.rotation.y = (sign * Math.PI) / 6;
      box(core, x, 0.318, -0.04, 0.212, 0.212, 0.212, m.mass);
      box(core, x, 0.22, -0.04, 0.305, 0.027, 0.305, m.dark);
      for (const dx of [-0.145, 0.145])
        for (const dz of [-0.145, 0.145])
          rod(core, [x + dx, 0.225, -0.04 + dz], [x + dx, 0.434, -0.04 + dz], 0.012, m.alloy);
      for (const side of [-1, 1]) {
        rod(
          core,
          [x - 0.145, 0.433, -0.04 + side * 0.145],
          [x + 0.145, 0.433, -0.04 + side * 0.145],
          0.012,
          m.ring
        );
      }
      for (let j = 0; j < 3; j++) {
        const mirror = box(core, x + (j - 1) * 0.13, 0.258, 0.38, 0.084, 0.13, 0.045, m.silver);
        mirror.rotation.y = 0.45 * j;
      }
      const sensor = box(core, x, 0.253, -0.3, 0.34, 0.09, 0.12, m.dark);
      sensor.rotation.y = sign * 0.18;
    }
    for (let j = 0; j < 4; j++) {
      const a = ((j + 0.5) * TAU) / 4,
        g = new T.Group();
      g.position.set(0.91 * Math.sin(a), -0.32, 0.91 * Math.cos(a));
      g.rotation.y = a;
      jets.add(g);
      box(g, 0, 0, 0, 0.32, 0.18, 0.18, m.alloy);
      for (const side of [-1, 1]) {
        const cone = mesh(
          g,
          new T.ConeGeometry(0.084, 0.145, 12, 1, true),
          m.dark,
          side * 0.081,
          -0.07,
          0.118
        );
        cone.rotation.x = -Math.PI * 0.66;
        frontRing(g, 0.042, 0.009, 0.101, m.ring);
      }
    }
    for (const x of [-0.64, 0.64])
      for (const z of [-0.5, 0.5])
        rod(bus, [x, -0.44, z], [x * 0.89, -0.58, z * 0.89], 0.04, m.alloy);
    if (lisa) {
      for (let i = 0; i < 6; i++) {
        const a = (TAU * i) / 6;
        rod(
          solar,
          [0.61 * Math.sin(a), 0.17, 0.61 * Math.cos(a)],
          [1.15 * Math.sin(a), 0.41, 1.15 * Math.cos(a)],
          0.028,
          m.alloy
        );
      }
    }
  }
  const anchors = {};
  function anchor(which, parent, x, y, z) {
    const a = new T.Object3D();
    a.position.set(x, y, z);
    parent.add(a);
    anchors[which] = a;
  }
  anchor('solar', solar, lisa ? -1.38 : -1.85, lisa ? .5 : .29, .16);
  anchor('optics', optics, 0.8, 0.03, 1.26);
  anchor('inertial', core, -0.42, 0.35, -0.04);
  anchor('propulsion', jets, 0.67, -0.36, 0.74);
  if (!detail) return { root };

  const accent = new T.Color();
  const groups = { bus, solar, optics, inertial: core, propulsion: jets };
  const partsToLight = Object.entries(groups).map(([key, group]) => ({
    key, apply: subsystem(group, accent),
  }));
  const setBeams = alignmentBeams(optics.children.filter(child => child.isGroup));
  const guides = assemblyGuides(root);
  function update(f, state, hoverKey, dt) {
    accent.set(state.colors.accent);
    for (const { key, apply } of partsToLight) {
      const intensity = key === state.part ? 1 : key === hoverKey ? .61 : 0;
      apply(intensity, dt, state.reduced || dt === 0);
    }
    guides(f, state.colors.secondary);
    setBeams(state.layers.links, state.colors.diff);
    solar.position.y = f * 1.51;
    core.position.y = f * 0.83;
    optics.position.y = f * 0.48;
    jets.position.y = -f * 0.32;
  }
  return { root, anchors, update };
}
