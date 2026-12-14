import * as T from 'three';

function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function noise(x, y) {
  const hash = (i, j) => {
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  let i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const lower = hash(i, j) * (1 - u) + hash(i + 1, j) * u,
    upper = hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u;
  return lower * (1 - v) + upper * v;
}
export function sky() {
  const g = new T.Group(),
    canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 384;
  const ctx = canvas.getContext('2d'),
    pix = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const u = x / canvas.width,
        v = y / canvas.height,
        b = 0.46 + 0.13 * Math.sin(u * Math.PI * 2 + 0.7);
      const cloud =
        noise(u * 9, v * 8) * 0.55 +
        noise(u * 27, v * 26) * 0.29 +
        noise(u * 77, v * 72) * 0.12 +
        noise(u * 200, v * 170) * 0.04;
      const glow = Math.exp(-((v - b) ** 2) / 0.011) * Math.max(0, cloud - 0.28) * 1.8;
      const i = (y * canvas.width + x) * 4;
      pix.data[i] = 9 + glow * 13;
      pix.data[i + 1] = 10 + glow * 15;
      pix.data[i + 2] = 18 + glow * 29;
      pix.data[i + 3] = 255;
    }
  ctx.putImageData(pix, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const dome = new T.Mesh(
    new T.SphereGeometry(900, 32, 16),
    new T.MeshBasicMaterial({
      map,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  dome.renderOrder = -100;
  g.add(dome);
  const rand = random(1271),
    pos = [],
    col = [],
    size = [];
  for (let i = 0; i < 15400; i++) {
    const y = 2 * rand() - 1,
      a = rand() * 2 * Math.PI,
      edge = Math.sqrt(1 - y * y),
      r = 550 + rand() * 220;
    pos.push(r * edge * Math.cos(a), r * y, r * edge * Math.sin(a));
    const spectralType = rand();
    const radiance = 0.35 + 0.65 * rand() ** 1.65;
    const tint = spectralType < 0.06 ? [1, 0.73, 0.52]
      : spectralType < 0.35 ? [1, 0.95, 0.88] : [0.76, 0.85, 1];
    col.push(...tint.map(channel => channel * radiance));
    size.push(0.90 + 1.78 * rand() ** 5);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.setAttribute('aSize', new T.Float32BufferAttribute(size, 1));
  const mat = new T.ShaderMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    uniforms: { density: { value: 1 } },
    vertexShader: `
      attribute float aSize;
      uniform float density;
      varying vec3 tint;
      void main() {
        tint = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = max(1.3, aSize * density);
      }
    `,
    // Star tints are authored in display space like the sky texture.
    fragmentShader: `
      varying vec3 tint;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.;
        float alpha = exp(-2.9 * r * r) * (1. - smoothstep(0.76, 1., r));
        gl_FragColor = vec4(tint, alpha * 0.92);
      }
    `,
  });
  const stars = new T.Points(geo, mat);
  stars.renderOrder = -90;
  g.add(stars);
  return { root: g, setDensity: (n) => (mat.uniforms.density.value = n) };
}
export function studio(renderer, scene) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#394755';
  ctx.fillRect(0, 0, 256, 128);
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#bacde2');
  grad.addColorStop(0.35, '#71839a');
  grad.addColorStop(0.51, '#101629');
  grad.addColorStop(1, '#393531');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#fff5dd';
  ctx.fillRect(18, 20, 27, 35);
  ctx.fillStyle = '#b1ddf3';
  ctx.fillRect(148, 34, 15, 45);
  ctx.fillStyle = '#fff';
  ctx.fillRect(215, 24, 7, 64);
  const tex = new T.CanvasTexture(c);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.colorSpace = T.SRGBColorSpace;
  const gen = new T.PMREMGenerator(renderer),
    rt = gen.fromEquirectangular(tex);
  scene.environment = rt.texture;
  gen.dispose();
  tex.dispose();
  scene.add(new T.HemisphereLight(0xcbdeff, 0x725543, 0.83));
  for (const [color, str, pos] of [
    [0xffedcf, 2.48, [-5, 9, 7]],
    [0x9bcaff, 1.62, [6, 3, -7]],
  ]) {
    const light = new T.DirectionalLight(color, str);
    light.position.set(...pos);
    scene.add(light);
  }
}
const sphereVertex = `
  varying vec2 texCoord;
  varying vec3 worldPoint;
  varying vec3 worldNormal;
  varying vec3 localDir;
  void main() {
    texCoord = uv;
    localDir = normalize(position);
    worldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.);
    worldPoint = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export function earth() {
  const root = new T.Group();
  const texReady = { value: 0 };
  const texture = new T.TextureLoader().load('./assets/earth-day.jpg', () => {
    texReady.value = 1;
  });
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const light = new T.Vector3(-0.76, 0.63, 0.32).normalize();
  const material = new T.ShaderMaterial({
    uniforms: { albedo: { value: texture }, lightDir: { value: light }, texReady },
    vertexShader: sphereVertex,
    fragmentShader: `
      uniform sampler2D albedo;
      uniform vec3 lightDir;
      uniform float texReady;
      varying vec2 texCoord;
      varying vec3 worldPoint;
      varying vec3 worldNormal;
      void main() {
        vec3 N = normalize(worldNormal);
        vec3 V = normalize(cameraPosition - worldPoint);
        float mu = clamp(dot(N, V), 0., 1.);
        float l = dot(N, lightDir);
        float daylight = smoothstep(-.13, .51, l);
        vec3 texel = mix(vec3(.05, .12, .26), texture2D(albedo, texCoord).rgb, texReady);
        // Sampled sRGB textures have already been decoded into linear light.
        float water = smoothstep(.012, .095, texel.b - max(texel.r, texel.g) * .92)
                    * (1. - smoothstep(.16, .45, texel.r)) * texReady;
        vec3 H = normalize(V + lightDir);
        float nh = max(0., dot(N, H));
        float fresnel = .025 + .975 * pow(1. - mu, 5.);
        float glint = (.16 * pow(nh, 28.) + 1.15 * pow(nh, 145.))
                    * (.17 + 3.8 * fresnel) * water * daylight;
        float twilight = smoothstep(-.18, .01, l) * (1. - smoothstep(.01, .21, l));
        vec3 color = texel * (.021 + daylight * (.43 + .57 * max(l, 0.)));
        color += vec3(.003, .006, .018) * (1. - daylight);
        color += twilight * mix(vec3(.006,.011,.029), vec3(.062,.027,.011), smoothstep(-.10,.12,l));
        color += vec3(1., .89, .73) * glint;
        float horizon = pow(1. - mu, 3.7);
        color += vec3(.045, .24, .59) * horizon * (.17 + .83 * smoothstep(-.28, .52, l));
        color += vec3(.26, .53, .86) * pow(1. - mu, 10.) * smoothstep(-.2, .4, l);
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const globe = new T.Mesh(new T.SphereGeometry(1, 96, 64), material);
  globe.rotation.z = (-23.44 * Math.PI) / 180;
  const atmosphere = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: { lightDir: { value: light } },
    vertexShader: sphereVertex,
    fragmentShader: `
      varying vec3 worldPoint;
      varying vec3 worldNormal;
      uniform vec3 lightDir;
      void main() {
        vec3 N = normalize(worldNormal);
        float side = max(0., -dot(N, normalize(cameraPosition - worldPoint)));
        float solar = .14 + .86 * smoothstep(-.45, .45, dot(N, lightDir));
        float density = smoothstep(.0, .31, side);
        float alpha = solar * (.15 * density + .72 * pow(density, 3.2));
        gl_FragColor = vec4(mix(vec3(.14,.29,.82),vec3(.37,.69,1.),density), alpha);
      }
    `,
  });
  root.add(globe, new T.Mesh(new T.SphereGeometry(1.045, 96, 64), atmosphere));
  return { root, globe, light };
}

export function corona(color, size, opacity, falloff = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  const edge = 2 / size;
  for (let i = 0; i <= 64; i++) {
    const r = i / 64;
    const outside = Math.max(0, (r - edge) / (1 - edge));
    const alpha = (1 - outside) ** falloff;
    gradient.addColorStop(r, 'rgba(255,255,255,' + alpha + ')');
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const sprite = new T.Sprite(new T.SpriteMaterial({
    map: new T.CanvasTexture(canvas), color, opacity, transparent: true,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  sprite.scale.setScalar(size);
  return sprite;
}

export function sun() {
  const group = new T.Group();
  const uTime = { value: 0 };
  const material = new T.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: sphereVertex,
    fragmentShader: `
      varying vec3 localDir;
      varying vec3 worldPoint;
      varying vec3 worldNormal;
      uniform float uTime;
      float hash(vec3 v) {
        v = fract(v * .3183099 + vec3(.1,.2,.3)) * 17.;
        return fract(v.x * v.y * v.z * (v.x + v.y + v.z));
      }
      float noise3(vec3 v) {
        vec3 i = floor(v), f = fract(v);
        f = f*f*(3.-2.*f);
        vec3 X=vec3(1.,0.,0.), Y=X.zxy, Z=X.yzx;
        float a = mix(hash(i), hash(i+X), f.x);
        float b = mix(hash(i+Y), hash(i+X+Y), f.x);
        float c = mix(hash(i+Z), hash(i+X+Z), f.x);
        float d = mix(hash(i+Y+Z),hash(i+1.), f.x);
        return mix(mix(a,b,f.y),mix(c,d,f.y),f.z);
      }
      void main() {
        vec3 p = normalize(localDir);
        float mu = clamp(dot(normalize(worldNormal), normalize(cameraPosition-worldPoint)), 0., 1.);
        vec3 flow = vec3(.052, -.027, .043) * uTime;
        float cell = .25 * noise3(8.*p+flow) + .40 * noise3(32.*p-flow*1.7)
                   + .35 * noise3(75.*p+flow*2.2);
        float limb = pow(mu, .68);
        vec3 radiance = mix(vec3(.66, .062, .006), vec3(2.75, 1.23, .32), limb);
        radiance *= .48 + 1.04 * smoothstep(.23, .76, cell);
        radiance += vec3(.62,.39,.18) * pow(mu, 3.);
        gl_FragColor = vec4(radiance, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  group.add(
    new T.Mesh(new T.SphereGeometry(1, 80, 48), material),
    corona(0xffb958, 3.6, .48, 4.2),
    corona(0xff934a, 8.8, .18, 3.4)
  );
  group.userData.time = uTime;
  return group;
}
export function path(points, color, opacity = 1, dash = 0, loop = false) {
  const geo = new T.BufferGeometry().setFromPoints(points);
  const options = { color, transparent: true, opacity, depthWrite: false, toneMapped: false };
  const mat = dash
    ? new T.LineDashedMaterial({ ...options, dashSize: dash, gapSize: dash * 0.85 })
    : new T.LineBasicMaterial(options);
  const line = loop ? new T.LineLoop(geo, mat) : new T.Line(geo, mat);
  if (dash) line.computeLineDistances();
  return line;
}
export function circle(r, segments = 192) {
  return Array.from(
    { length: segments + 1 },
    (_, i) =>
      new T.Vector3(
        r * Math.cos((i * 2 * Math.PI) / segments),
        0,
        r * Math.sin((i * 2 * Math.PI) / segments)
      )
  );
}
export function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.13, 'rgba(255,255,255,.78)');
  g.addColorStop(0.3, 'rgba(255,255,255,.26)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(c);
}
