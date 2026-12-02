import { Vector3 } from 'three';

export const TAU = 2 * Math.PI;
const DEG = Math.PI / 180;
const AU = 149597870.7;
const LIGHT_KM_S = 299792.458;
const EARTH_MU = 398600.4418;
const TQ_RADIUS = 100000;
const TQ_PERIOD = (TAU * Math.sqrt(TQ_RADIUS ** 3 / EARTH_MU)) / 86400;
const YEAR = 365.256;
const vector = (x, y, z) => new Vector3(x, z, -y);
const longitude = 120.44 * DEG;
const latitude = -4.7 * DEG;
const tqNormal = vector(
  Math.cos(latitude) * Math.cos(longitude),
  Math.cos(latitude) * Math.sin(longitude),
  Math.sin(latitude)
);
const tqU = vector(-Math.sin(longitude), Math.cos(longitude), 0);
const tqV = new Vector3().crossVectors(tqNormal, tqU).normalize();

export const missions = {
  tianqin: {
    name: '天琴计划',
    en: 'TIANQIN',
    code: 'TQ',
    arm: Math.sqrt(3) * TQ_RADIUS,
    period: TQ_PERIOD,
    radius: TQ_RADIUS,
    radiusText: '100,000 km',
  },
  lisa: {
    name: 'LISA',
    en: 'LISA',
    code: 'LS',
    arm: 2500000,
    period: YEAR,
    radius: AU,
    radiusText: '1.00 AU',
  },
};

export const eventTypes = {
  chirp: {
    name: '双黑洞啁啾',
    en: 'BINARY CHIRP',
    duration: 5400,
    band: '0.8–3.0 mHz',
    description: '用频率与振幅渐增的合成波形，示意大质量双黑洞旋近。',
  },
  binary: {
    name: '双白矮星',
    en: 'WHITE DWARF BINARY',
    duration: 1200,
    band: '6.22 mHz',
    description: '采用天琴验证源 J0806 的引力波频率，生成近单色合成信号。',
  },
  packet: {
    name: '窄带波包',
    en: 'WAVE PACKET',
    duration: 3600,
    band: '2.4 mHz',
    description: '高斯包络包围一个窄带振荡，便于观察波包的到达与消退。',
  },
};

// A right-handed ecliptic frame maps to Three.js as (X, Z, −Y).
export function ephemeris(id, days) {
  const zero = new Vector3();
  if (id === 'tianqin') {
    const phase = (TAU * (days % TQ_PERIOD)) / TQ_PERIOD + 0.35;
    const local = [0, 1, 2].map((k) => {
      const a = phase + (TAU * k) / 3;
      return tqU
        .clone()
        .multiplyScalar(TQ_RADIUS * Math.cos(a))
        .addScaledVector(tqV, TQ_RADIUS * Math.sin(a));
    });
    return { center: zero, local, earth: zero, normal: tqNormal.clone() };
  }
  const earthAngle = (TAU * (days % YEAR)) / YEAR + 1.5;
  const theta = earthAngle - 20 * DEG;
  const radial = vector(Math.cos(theta), Math.sin(theta), 0);
  const tangent = vector(-Math.sin(theta), Math.cos(theta), 0);
  const vertical = vector(0, 0, 1);
  const a = missions.lisa.arm / (2 * Math.sqrt(3));
  const local = [0, 1, 2].map((k) => {
    const d = theta - (TAU * k) / 3;
    return radial
      .clone()
      .multiplyScalar(-a * Math.cos(d))
      .addScaledVector(tangent, 2 * a * Math.sin(d))
      .addScaledVector(vertical, -Math.sqrt(3) * a * Math.cos(d));
  });
  const normal = new Vector3()
    .crossVectors(local[1].clone().sub(local[0]), local[2].clone().sub(local[0]))
    .normalize();
  return {
    center: radial.multiplyScalar(AU),
    local,
    normal,
    earth: vector(AU * Math.cos(earthAngle), AU * Math.sin(earthAngle), 0),
  };
}

const fixedSource = vector(-0.36, 0.45, 0.817).normalize();
// p and q span the plane perpendicular to propagation. J0806 sits on the TQ normal.
export function polarization(type) {
  const from = type === 'binary' ? tqNormal : fixedSource;
  const travel = from.clone().negate();
  const east = new Vector3().crossVectors(new Vector3(0, 1, 0), travel).normalize();
  const north = new Vector3().crossVectors(travel, east);
  const p = east.clone().multiplyScalar(Math.cos(0.36)).addScaledVector(north, Math.sin(0.36));
  return { travel, p, q: new Vector3().crossVectors(travel, p) };
}

// Amplitudes are in units of 10⁻²¹. The chirp is a parametric illustration.
export function waveKinematics(type, u) {
  u = Math.max(0, Math.min(1, u));
  let phase, amplitude, ellipticity, frequency;
  if (type === 'chirp') {
    frequency = 0.0008 + (0.003 - 0.0008) * u ** 3;
    phase = TAU * eventTypes.chirp.duration * (0.0008 * u + ((0.003 - 0.0008) * u ** 4) / 4);
    amplitude = (0.22 + 0.86 * u ** 2.2) * Math.min(1, (1 - u) / 0.09);
    ellipticity = 0.65;
  } else if (type === 'binary') {
    frequency = 0.00622;
    phase = TAU * frequency * eventTypes.binary.duration * u + 0.4;
    amplitude = 0.68;
    ellipticity = 0.78;
  } else {
    frequency = 0.0024;
    phase = TAU * frequency * eventTypes.packet.duration * u;
    amplitude = Math.exp(-((u - 0.5) ** 2) / 0.028);
    ellipticity = 0.43;
  }
  return { phase, amplitude, ellipticity, frequency };
}
export function waveform(type, u) {
  const { phase, amplitude, ellipticity } = waveKinematics(type, u);
  return [amplitude * Math.sin(phase), amplitude * ellipticity * Math.cos(phase)];
}

const pairs = [
  [0, 1],
  [1, 2],
  [2, 0],
];
export { pairs };
export function armPatterns(local, pol) {
  return pairs.map(([a, b]) => {
    const n = local[b].clone().sub(local[a]).normalize();
    const x = n.dot(pol.p),
      y = n.dot(pol.q);
    return [(x * x - y * y) / 2, x * y];
  });
}
export function responses(patterns, h) {
  return patterns.map(([a, b]) => a * h[0] + b * h[1]);
}
export function delay(id) {
  return missions[id].arm / LIGHT_KM_S;
}
export function timeText(s) {
  const whole = Math.floor(Math.max(0, s));
  return (
    String(Math.floor(whole / 60)).padStart(2, '0') + ':' + String(whole % 60).padStart(2, '0')
  );
}
