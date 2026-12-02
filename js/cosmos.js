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
      pix.data[i] = 11 + glow * 18;
      pix.data[i + 1] = 11 + glow * 17;
      pix.data[i + 2] = 19 + glow * 32;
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
    const warm = rand(),
      shine = 0.38 + 0.62 * rand() ** 1.6;
    col.push(
      (warm > 0.9 ? 1 : 0.73 + 0.22 * rand()) * shine,
      (warm > 0.9 ? 0.85 : 0.85 + 0.15 * rand()) * shine,
      (warm > 0.9 ? 0.65 : 1) * shine
    );
    size.push(0.74 + 1.78 * rand() ** 4);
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
    uniforms: { density: { value: 1 } },
    vertexShader:
      'attribute float aSize; uniform float density; varying vec3 tint; void main(){tint=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,aSize*density);}',
    fragmentShader:
      'varying vec3 tint;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(tint,pow(max(0.,1.-d*1.83),.83)*.94);}',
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
  grad.addColorStop(0, '#d6e1ed');
  grad.addColorStop(0.35, '#7f8b95');
  grad.addColorStop(0.51, '#20262d');
  grad.addColorStop(1, '#45413c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#fff5dd';
  ctx.fillRect(18, 20, 37, 39);
  ctx.fillStyle = '#b1ddf3';
  ctx.fillRect(148, 34, 21, 50);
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
  scene.add(new T.HemisphereLight(0xcbe7ff, 0x74664d, 1.35));
  for (const [color, str, pos] of [
    [0xffefd2, 2.9, [-5, 9, 7]],
    [0x9ad9ff, 1.8, [6, 3, -7]],
  ]) {
    const light = new T.DirectionalLight(color, str);
    light.position.set(...pos);
    scene.add(light);
  }
}
export function earth() {
  const group = new T.Group();
  const texReady = { value: 0 };
  const texture = new T.TextureLoader().load('./assets/earth-day.jpg', () => {
    texReady.value = 1;
  });
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const lights = new T.Vector3(-0.76, 0.63, 0.32).normalize();
  const material = new T.ShaderMaterial({
    uniforms: { albedo: { value: texture }, lightDir: { value: lights }, texReady },
    vertexShader: `varying vec2 vUv;varying vec3 n;varying vec3 w;void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `uniform sampler2D albedo;uniform vec3 lightDir;uniform float texReady;varying vec2 vUv;varying vec3 n;varying vec3 w;
    void main(){vec3 N=normalize(n);vec3 V=normalize(cameraPosition-w);float l=dot(N,lightDir);float daylight=smoothstep(-.19,.68,l);
    vec3 fallback=vec3(.07,.16,.31);vec3 land=mix(fallback,texture2D(albedo,vUv).rgb,texReady);vec3 c=land*(.038+daylight*(.61+.39*max(l,0.)));
    float rim=pow(1.-max(0.,dot(N,V)),3.0);c+=vec3(.055,.32,.64)*rim*(.22+.78*smoothstep(-.27,.51,l));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    }`,
  });
  const globe = new T.Mesh(new T.SphereGeometry(1, 96, 64), material);
  group.add(globe);
  const air = new T.Mesh(
    new T.SphereGeometry(1.036, 80, 48),
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      side: T.BackSide,
      depthWrite: false,
      uniforms: { lightDir: { value: lights } },
      vertexShader:
        'varying vec3 n;varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader:
        'varying vec3 n;varying vec3 w;uniform vec3 lightDir;void main(){vec3 N=normalize(n);float f=clamp(1.+dot(N,normalize(cameraPosition-w))*3.65,0.,1.);float l=.19+.81*smoothstep(-.38,.54,dot(N,lightDir));gl_FragColor=vec4(.18,.53,1.,f*f*l*.70);}',
    })
  );
  group.add(air);
  globe.rotation.z = (-23.44 * Math.PI) / 180;
  return { root: group, globe, light: lights };
}
export function sun() {
  const group = new T.Group();
  const sunMat = new T.ShaderMaterial({
    vertexShader:
      'varying vec3 p;varying vec3 n;varying vec3 w;void main(){p=position;vec4 wp=modelMatrix*vec4(position,1.);w=wp.xyz;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*wp;}',
    fragmentShader: `varying vec3 p;varying vec3 n;varying vec3 w;float hash(vec3 v){v=fract(v*.3183099+vec3(.1,.2,.3));v*=17.;return fract(v.x*v.y*v.z*(v.x+v.y+v.z));}float noise3(vec3 v){vec3 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1)),f.x),f.y),f.z);}
    void main(){float s=.38*noise3(p*9.)+.35*noise3(p*33.)+.27*noise3(p*84.);float limb=clamp(dot(normalize(n),normalize(cameraPosition-w)),0.,1.);vec3 c=mix(vec3(.96,.35,.09),vec3(1.,.91,.56),smoothstep(.19,.82,s)*.65+.35*limb);gl_FragColor=vec4(c,1.);}`,
  });
  group.add(new T.Mesh(new T.SphereGeometry(1, 72, 48), sunMat));
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ct = c.getContext('2d');
  const grad = ct.createRadialGradient(128, 128, 3, 128, 128, 128);
  for (const [t, a] of [
    [0, 0.85],
    [0.21, 0.71],
    [0.29, 0.39],
    [0.41, 0.17],
    [0.66, 0.045],
    [1, 0],
  ])
    grad.addColorStop(t, 'rgba(255,157,66,' + a + ')');
  ct.fillStyle = grad;
  ct.fillRect(0, 0, 256, 256);
  const glow = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    })
  );
  glow.scale.set(7.0, 7.0, 1);
  group.add(glow);
  return group;
}
export function path(points, color, opacity = 1, dash = 0, loop = false) {
  const geo = new T.BufferGeometry().setFromPoints(points);
  const options = { color, transparent: true, opacity, depthWrite: false };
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
