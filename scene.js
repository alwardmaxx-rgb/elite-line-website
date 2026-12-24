// Elite Line: 3D voyage. One unit is one metre; bow points to +x, waterline is y = 0.
{
const $ = id => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const voyage = $('voyage'), stage = $('stage'), canvas = $('gl');
const copies = [...document.querySelectorAll('.copy')];
const END = 11; // length of the scroll timeline

// ---------- copy and navigation: works with or without WebGL ----------
const WINDOWS = [[-1, .7], [1.1, 3.4], [3.8, 5.3], [6, 7.7], [8.5, 99]];
const STOPS = { home: 0, shipping: 2, management: 4.5, operations: 6.8, maintenance: 9.6 };
let current = -1;
function showCopy(t) {
  const i = WINDOWS.findIndex(([a, b]) => t >= a && t < b);
  if (i !== current) { current = i; copies.forEach((c, j) => c.classList.toggle('on', j === i)); }
  const inside = scrollY < voyage.offsetHeight - 90, id = i > 0 ? Object.keys(STOPS)[i] : '';
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', inside && a.hash === '#' + id));
}
const scrollT = () => clamp(scrollY / (voyage.offsetHeight - stage.offsetHeight)) * END;
function placeStops() {
  for (const id in STOPS) $(id).style.top = STOPS[id] / END * (voyage.offsetHeight - stage.offsetHeight) + 'px';
}
placeStops();
addEventListener('scroll', () => showCopy(scrollT()), { passive: true });
showCopy(scrollT());

// ---------- theme ----------
const root = document.documentElement, darkQuery = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : darkQuery.matches;
const themeBtn = $('theme');
const labelTheme = () => { themeBtn.textContent = isDark() ? 'Day' : 'Night'; themeBtn.setAttribute('aria-label', isDark() ? 'Switch to day' : 'Switch to night'); };
themeBtn.addEventListener('click', () => { root.dataset.theme = isDark() ? 'light' : 'dark'; });
labelTheme();

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gsap.registerPlugin(ScrollTrigger);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.localClippingEnabled = true;

  // ---------- 1. camera ----------
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 1, 2600);
  scene.fog = new THREE.Fog('#ffe3cc', 260, 1300);

  // ---------- 2. lights ----------
  const key = new THREE.DirectionalLight('#ffe2bf', 3);
  key.position.set(95, 100, 120);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -125, right: 125, top: 95, bottom: -95, near: 20, far: 420 });
  key.shadow.normalBias = .35;
  const fill = new THREE.HemisphereLight('#bfe0f0', '#0f4d6e', .6);
  const rim = new THREE.DirectionalLight('#ffffff', 1);
  rim.position.set(-60, 70, -120);
  const harbour = new THREE.DirectionalLight('#ffc27a', 0); // quay lamps, night only
  harbour.position.set(70, 60, 60);
  scene.add(key, key.target, fill, rim, harbour);

  // ---------- 3. materials (PBR) ----------
  const canvasTex = (w, h, draw, colour = true) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const seeded = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(77);
  const plates = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#999'; g.fillRect(0, 0, w, h); g.fillStyle = '#555';
    g.fillRect(0, 0, 3, h); g.fillRect(0, 0, w, 3); g.fillRect(0, h / 2, w, 2);
  }, false);
  const ribs = canvasTex(256, 64, (g, w, h) => {
    for (let x = 0; x < w; x++) { const v = 128 + 110 * Math.tanh(3 * Math.sin(x / w * Math.PI * 2 * 20)); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, h); }
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4); g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h);
  }, false);
  const rust = canvasTex(1024, 128, (g, w, h) => {
    g.fillStyle = '#7d4436'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      g.fillStyle = ['#5f6b48', '#94906f', '#54291f', '#a5633f', '#6b3a2c'][i % 5]; g.globalAlpha = .25 + seeded() * .5;
      g.beginPath(); g.ellipse(seeded() * w, seeded() * h, 4 + seeded() * 26, 2 + seeded() * 8, 0, 0, 7); g.fill();
    }
  });
  const concrete = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#b9b2a4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = seeded() > .5 ? '#fff' : '#5d5648'; g.globalAlpha = seeded() * .09; const r = 1 + seeded() * 9; g.fillRect(seeded() * w, seeded() * h, r, r); }
    g.globalAlpha = .4; g.fillStyle = '#6f6859'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h);
  });
  const std = (color, roughness, metalness = 0, more) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: .5, ...more });
  const M = {
    hull: std('#0b3266', .45, .1, { bumpMap: plates, bumpScale: .5, side: THREE.DoubleSide }),
    boot: std('#ffffff', .45, .1, { side: THREE.DoubleSide }),
    red: std('#c23a22', .5, .1, { side: THREE.DoubleSide }),
    dirt: std('#ffffff', .95, 0, { map: rust, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    deck: std('#52677a', .8, .1, { side: THREE.DoubleSide }),
    white: std('#f2f6f8', .5, .05),
    orange: std('#f66a3a', .5, .1),
    steel: std('#5c6f82', .55, .5),
    dark: std('#14233a', .6, .3),
    glass: std('#0c2036', .1, 0, { emissive: '#ffcf85', emissiveIntensity: 0, envMapIntensity: 1.1 }),
    bronze: std('#c98f3c', .3, .9, { envMapIntensity: 1.2, side: THREE.DoubleSide }),
    yellow: std('#f2b33d', .55, .1),
    concrete: std('#ffffff', .92, 0, { map: concrete }),
    wood: std('#8c5a30', .9),
    lamp: new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffd98a', emissiveIntensity: 0 }),
    box: std('#ffffff', .7, .2, { bumpMap: ribs, bumpScale: 1.6 }),
    rock: std('#b98f80', 1, 0, { flatShading: true }),
  };

  // Static boxes are gathered per material and drawn as instances.
  const unit = new THREE.BoxGeometry(1, 1, 1), dummy = new THREE.Object3D();
  function kit(parent) {
    const lots = new Map();
    const add = (mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
      dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(w, h, d); dummy.updateMatrix();
      if (!lots.has(mat)) lots.set(mat, []); lots.get(mat).push(dummy.matrix.clone());
    };
    // thin bar between two points
    const a = new THREE.Vector3(), b = new THREE.Vector3(), fwd = new THREE.Vector3(0, 0, 1);
    add.bar = (mat, r, x1, y1, z1, x2, y2, z2) => {
      a.set(x1, y1, z1); b.set(x2, y2, z2); dummy.position.copy(a).lerp(b, .5); dummy.scale.set(r, r, a.distanceTo(b));
      dummy.quaternion.setFromUnitVectors(fwd, b.sub(a).normalize()); dummy.updateMatrix();
      if (!lots.has(mat)) lots.set(mat, []); lots.get(mat).push(dummy.matrix.clone());
    };
    add.build = () => lots.forEach((list, mat) => {
      const m = new THREE.InstancedMesh(unit, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x));
      m.castShadow = mat !== M.lamp; m.receiveShadow = true; m.frustumCulled = false; parent.add(m);
    });
    return add;
  }
  const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

  // ---------- ship ----------
  const ship = new THREE.Group(); scene.add(ship);
  const KEEL = -6.5, sheer = u => 9 + 4.5 * smooth(.87, .93, u) + 1.6 * smooth(.93, 1, u);
  function halfBeam(u, y) {
    const h = clamp((y - KEEL) / (9 - KEEL)), s = Math.max(0, (u - .72) / .28), a = Math.max(0, (.2 - u) / .2);
    const fore = 1 - Math.pow(s, mix(1.6, 3.4, h)), aft = mix(1 - .97 * Math.pow(a, 1.1), 1 - .12 * a * a, smooth(-5, 1.6, y));
    const q = clamp((y - KEEL) / 4), bilge = Math.pow(1 - Math.pow(1 - q, 2.4), 1 / 2.4), flat = .74 * (1 - Math.max(s, a) * .75);
    return 11.5 * fore * aft * (flat + (1 - flat) * bilge);
  }
  function hullX(u, y) {
    const s = Math.max(0, (u - .72) / .28), a = Math.max(0, (.2 - u) / .2);
    return -75 + 150 * u + s * s * (y > 0 ? y * .62 : y * .3) + a * a * Math.max(0, 1.5 - y) * 1.15;
  }
  {
    const low = [KEEL, KEEL, -6, -5.3, -4.4, -3.3, -2, -.8, .4], COL = 110, rowsUp = 7, R = low.length + 1 + rowsUp;
    const pos = [], uv = [], red = [], boot = [], navy = [];
    for (const side of [1, -1]) for (let i = 0; i <= COL; i++) for (let r = 0; r < R; r++) {
      const u = i / COL, y = r < low.length ? low[r] : mix(1.2, sheer(u), (r - low.length) / rowsUp);
      pos.push(hullX(u, y), y, side * (r ? halfBeam(u, y) : 0)); uv.push(u * 150 / 12, y / 6);
    }
    for (const k of [0, 1]) for (let i = 0; i < COL; i++) for (let r = 0; r < R - 1; r++) {
      const a = k * (COL + 1) * R + i * R + r, b = a + R, list = r < low.length - 1 ? red : r < low.length ? boot : navy;
      k ? list.push(a, a + 1, b, b, a + 1, b + 1) : list.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex([...red, ...boot, ...navy]); geo.computeVertexNormals();
    geo.addGroup(0, red.length, 0); geo.addGroup(red.length, boot.length, 1); geo.addGroup(red.length + boot.length, navy.length, 2);
    mesh(geo, [M.red, M.boot, M.hull], ship);
    const old = geo.clone(); old.clearGroups(); old.setIndex(red); old.attributes.uv.array.forEach((v, i, a) => { a[i] = i % 2 ? v * .9 : v * .16; });
    ship.dirt = mesh(old, M.dirt, ship); ship.dirt.castShadow = false;
    // deck and transom
    const dp = [], di = [];
    for (let i = 0; i <= COL; i++) { const u = i / COL, y = sheer(u) - 1.05; for (const s of [1, -1]) dp.push(hullX(u, y), y, s * halfBeam(u, y)); if (i < COL) di.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 2, 2 * i + 3, 2 * i + 1); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setIndex(di); dg.computeVertexNormals(); mesh(dg, M.deck, ship);
    const tp = [], ti = [], ys = [...low.slice(1), 1.2, 3, 5, 7, 9];
    ys.forEach((y, r) => { for (const s of [1, -1]) tp.push(hullX(0, y), y, s * halfBeam(0, y)); if (r) ti.push(2 * r - 2, 2 * r - 1, 2 * r, 2 * r, 2 * r - 1, 2 * r + 1); });
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setIndex(ti); tg.computeVertexNormals(); tg.setAttribute('uv', new THREE.Float32BufferAttribute(tp.filter((_, i) => i % 3 !== 0), 2)); mesh(tg, M.hull, ship);
    const bulb = mesh(new THREE.SphereGeometry(1, 28, 18), M.red, ship, 72, -3.6, 0); bulb.scale.set(9, 2.7, 2.3);
    ship.bulbDirt = mesh(new THREE.SphereGeometry(1.012, 28, 18), M.dirt, ship, 72, -3.6, 0); ship.bulbDirt.scale.copy(bulb.scale);
  }
  // logo artwork, taken from the page's own vector logo
  const art = (id, col) => { const s = $(id), v = s.getAttribute('viewBox').split(' ').map(Number);
    return canvasTex(1024, Math.round(1024 * v[3] / v[2]), (g, w) => { g.scale(w / v[2], w / v[2]); g.translate(-v[0], -v[1]);
      s.querySelectorAll('path').forEach(p => { const f = p.getAttribute('fill'); g.fillStyle = f === 'currentColor' ? col : f; g.fill(new Path2D(p.getAttribute('d'))); }); }); };
  const decal = (tex, w, h, x, y, z, ry) => { const m = mesh(new THREE.PlaneGeometry(w, h), std('#ffffff', .5, 0, { map: tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -3 }), ship, x, y, z); m.rotation.y = ry; m.castShadow = false; };
  const word = art('lw', '#ffffff'), mark = art('lm', '#082344');
  decal(word, 48, 6.35, 4, 5, 11.6, 0); decal(word, 48, 6.35, 4, 5, -11.6, Math.PI);

  // superstructure
  const facade = (cols, rows, lit) => canvasTex(cols * 32, rows * 48, (g, w, h) => {
    g.fillStyle = lit ? '#000' : '#f4f7f9'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < rows; r++) {
      if (!lit) { g.fillStyle = '#aebdc9'; g.fillRect(0, r * 48, w, 4); g.fillStyle = '#d6e0e7'; g.fillRect(0, r * 48 + 4, w, 3); }
      for (let c = 0; c < cols; c++) { if (lit && (c * 7 + r * 5) % 8 > 4) continue; g.fillStyle = lit ? '#ffd68c' : '#1d3f66'; g.fillRect(c * 32 + 9, r * 48 + 17, 14, 15); }
    }
  });
  M.house = {}; const wall = (c, r) => M.house[c + 'x' + r] ||= std('#ffffff', .5, .05, { map: facade(c, r), emissive: '#ffffff', emissiveMap: facade(c, r, true), emissiveIntensity: 0 });
  const front = wall(9, 5), sideW = wall(6, 5);
  mesh(new THREE.BoxGeometry(14, 15, 20), [front, front, M.white, M.white, sideW, sideW], ship, -55, 15.5, 0);
  const S = kit(ship);
  for (let i = 0; i < 6; i++) S(M.white, 15.6, .28, 21.6, -55, 8.4 + i * 3, 0);
  S(M.white, 13, .5, 26, -54.5, 23.3, 0); S(M.white, 12, 1.1, 25, -54.5, 24, 0); S(M.glass, 11.2, 1.7, 23.6, -54.5, 25.4, 0); S(M.white, 12.6, .7, 25.6, -54.5, 26.6, 0);
  for (let z = -11; z <= 11; z += 2.2) S(M.white, .22, 1.8, .22, -48.86, 25.4, z);
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) { S(M.white, 14.5, .09, .09, -55, 9.6 + i * 3, s * 10.75); for (let x = -62; x <= -48; x += 2) S(M.white, .07, 1.1, .07, x, 9.1 + i * 3, s * 10.75); }
  // mast, radar, domes
  for (const [x, z] of [[-58, 1.2], [-58, -1.2], [-56, 0]]) S.bar(M.white, .32, x, 27, z, -57.3, 37, 0);
  S(M.white, .3, .3, 7, -57.3, 33.5, 0); S(M.lamp, .7, .7, .7, -57.3, 37.4, 0);
  const radar = new THREE.Group(); radar.position.set(-55.6, 30.4, 0); ship.add(radar); mesh(new THREE.BoxGeometry(.5, .5, 5.4), M.orange, radar); S(M.steel, .5, 3, .5, -55.6, 28.6, 0);
  for (const [x, z, r] of [[-52, 6, 1.2], [-52, -6, 1.2], [-56, 8.5, .8]]) mesh(new THREE.SphereGeometry(r, 20, 14), M.white, ship, x, 27.8 + r * .6, z);
  // funnel
  const funnel = mesh(new THREE.CylinderGeometry(3.2, 4.1, 17, 28), M.orange, ship, -67.2, 16, 0); funnel.scale.z = 1.25;
  mesh(new THREE.CylinderGeometry(3.62, 3.78, 4.2, 28, 1), M.white, ship, -67.2, 18.6, 0).scale.z = 1.25;
  decal(mark, 5.6, 3, -67.2, 18.6, 4.75, 0); decal(mark, 5.6, 3, -67.2, 18.6, -4.75, Math.PI);
  for (const [x, z] of [[-68.6, .9], [-66, -.9], [-66.4, 1.5]]) mesh(new THREE.CylinderGeometry(.55, .55, 4.4, 14), M.dark, ship, x, 25.6, z);
  // free-fall lifeboat on its ramp
  S(M.steel, 11, .5, 1, -71, 12.8, 7.4, 0, 0, .42); S(M.steel, .5, 5, .5, -68, 11, 7.4);
  const boat = mesh(new THREE.CapsuleGeometry(1.5, 5.6, 8, 18), M.orange, ship, -70.6, 15.1, 7.4); boat.rotation.z = Math.PI / 2 + .42;
  // hatches, lashing bridges, bow gear
  const bayX = b => -39 + b * 13.25;
  for (let b = 0; b < 8; b++) { const w = 2 * halfBeam((bayX(b) + 81) / 150, 9) - 2.4; S(M.steel, 12.3, 1.5, w, bayX(b), 8.55, 0); }
  for (let b = 0; b <= 8; b++) { const x = bayX(b) - 6.62, h = halfBeam((x + 75) / 150, 9) - .5; for (const s of [1, -1]) S(M.steel, .4, 9, .5, x, 12.4, s * h); for (const y of [12, 14.7]) S(M.steel, .5, .25, 2 * h, x, y, 0); }
  S(M.steel, 4, 1.6, 7, 71, 14.2, 0); for (const z of [-3, 3]) { const w = mesh(new THREE.CylinderGeometry(1.1, 1.1, 2, 18), M.dark, ship, 74, 14.4, z); w.rotation.x = Math.PI / 2; }
  S.bar(M.white, .45, 70, 13, 0, 70, 25, 0); S.bar(M.white, .16, 70, 25, 0, 80, 14.6, 0); S.bar(M.white, .16, 70, 25, 0, 63, 14, 0); S(M.lamp, .7, .7, .7, 70, 25.4, 0);
  for (let i = 0; i < 74; i++) { const u = .02 + i / 74 * .96, y = sheer(u); for (const s of [1, -1]) S(M.white, .08, 1, .08, hullX(u, y), y + .5, s * (halfBeam(u, y) - .15)); }
  for (const s of [1, -1]) for (const up of [.5, 1]) for (let i = 0; i < 60; i++) { const u = .02 + i / 60 * .95, v = u + .95 / 60, a = sheer(u), b = sheer(v); S.bar(M.white, .07, hullX(u, a), a + up, s * (halfBeam(u, a) - .15), hullX(v, b), b + up, s * (halfBeam(v, b) - .15)); }
  for (const s of [1, -1]) { const u = .925, y = 8.6, z = s * (halfBeam(u, y) + .35); S(M.steel, .5, 3.4, .5, hullX(u, y), y, z); S(M.steel, 2.8, .55, .5, hullX(u, y), y - 1.5, z); }
  // rudder and propeller
  S(M.red, 4.2, 7.2, .7, -68.8, -2.6, 0); S(M.steel, 7, 1, 1, -60.5, -3.4, 0);
  const prop = new THREE.Group(); prop.position.set(-64.6, -3.4, 0); ship.add(prop);
  { const hub = mesh(new THREE.SphereGeometry(.85, 20, 14), M.bronze, prop); hub.scale.x = 1.5;
    const sh = new THREE.Shape(); sh.moveTo(-.4, .4); sh.bezierCurveTo(-1.7, 1.4, -1.5, 2.8, 0, 3); sh.bezierCurveTo(1.1, 2.7, 1, 1.3, .4, .4);
    const g = new THREE.ShapeGeometry(sh, 16); for (let i = 0; i < 5; i++) { const o = new THREE.Group(); o.rotation.x = i * Math.PI * 2 / 5; prop.add(o); const b = mesh(g, M.bronze, o); b.rotation.y = .75; } }
  S.build();

  // ---------- containers ----------
  const COLORS = ['#e9eef2', '#f66a3a', '#1d6fa5', '#2f9c95', '#f2b33d', '#b9382c', '#5b7f9c'].map(c => new THREE.Color(c));
  const boxGeo = new THREE.BoxGeometry(12.15, 2.56, 2.42), aboard = [], queue = [[], []];
  for (let b = 0; b < 8; b++) {
    const rows = Math.floor((2 * halfBeam((bayX(b) + 81) / 150, 9) - 1.6) / 2.5), high = [3, 4, 4, 3, 4, 4, 3, 2][b];
    for (let r = 0; r < rows; r++) for (let t = 0; t < high; t++) {
      const slot = { x: bayX(b), y: 10.6 + t * 2.62, z: (r - (rows - 1) / 2) * 2.5, c: COLORS[(b * 3 + r * 5 + t * 2 + r * t) % 7] };
      const crane = b === 2 ? 0 : b === 5 ? 1 : -1;
      crane >= 0 && t === high - 1 ? queue[crane].push(slot) : aboard.push(slot);
    }
  }
  const instances = (list, geo, mat, parent) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((s, i) => { dummy.rotation.set(0, s.r || 0, 0); dummy.scale.set(1, 1, 1); dummy.position.set(s.x, s.y, s.z); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, s.c); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m; };
  instances(aboard, boxGeo, M.box, ship);
  const cargo = queue.map(q => { q.sort((a, b) => a.z - b.z); return instances(q, boxGeo, M.box, ship); });

  // ---------- quay and cranes ----------
  const quay = new THREE.Group(); scene.add(quay);
  M.quay = std('#ffffff', .92, 0, { map: concrete.clone() }); M.quay.map.repeat.set(40, 6);
  mesh(new THREE.BoxGeometry(900, 22, 150), M.quay, quay, 0, -7, -89);
  const Q = kit(quay);
  Q(M.yellow, 900, .12, .7, 0, 4.06, -16); Q(M.steel, 900, .15, .4, 0, 4.08, -19); Q(M.steel, 900, .15, .4, 0, 4.08, -41);
  for (let x = -400; x <= 400; x += 16) { Q(M.dark, 2.4, 7, 1.6, x, .4, -13.3); Q(M.dark, 1.2, 1.4, 1.2, x + 8, 4.7, -15.2); }
  for (let x = -360; x <= 360; x += 60) { Q(M.steel, .6, 24, .6, x, 16, -58); Q(M.steel, 7, .4, .6, x, 28, -58); Q(M.lamp, 2.2, .5, 1.2, x - 2.6, 27.6, -58); Q(M.lamp, 2.2, .5, 1.2, x + 2.6, 27.6, -58); }
  for (const x of [-330, -230, -130, 150, 250, 350]) { Q(M.white, 74, 13, 34, x, 10.5, -128); Q(M.steel, 78, 1.4, 38, x, 17.6, -128); for (let i = -2; i < 3; i++) Q(M.dark, 9, 8, .4, x + i * 14, 8, -110.8); }
  for (const s of [-1, 1]) Q.bar(M.dark, .28, s < 0 ? -73 : 80, s < 0 ? 9 : 14, -7, s < 0 ? -104 : 112, 5, -15.2), Q.bar(M.dark, .28, s < 0 ? -73 : 80, s < 0 ? 9 : 14, -7, s < 0 ? -88 : 104, 5, -15.2);
  Q.build();
  const yard = []; for (let x = -26; x < 27; x++) for (let z = 0; z < 5; z++) { const h = (x * 7 + z * 11 + 400) % 5; for (let t = 0; t < h; t++) if (x % 7) yard.push({ x: x * 13.4, y: 5.3 + t * 2.62, z: -66 - z * 2.7 - (z > 2 ? 6 : 0), c: COLORS[(x * 3 + z * 5 + t * 2 + 700) % 7] }); }
  instances(yard, boxGeo, M.box, quay);

  const cranes = [0, 1].map(() => {
    const g = new THREE.Group(); quay.add(g); const C = kit(g), O = M.orange;
    for (const x of [-9, 9]) { for (const z of [-19, -41]) { C(O, 1.7, 39, 1.7, x, 23.5, z); C(M.dark, 4.6, 1.4, 1.6, x, 4.9, z); } C(O, 1.5, 1.8, 22, x, 17, -30); C(O, 1.5, 1.8, 22, x, 41.5, -30); C.bar(O, 1, x, 17.5, -19, x, 41, -41); C.bar(O, 1.1, x, 42, -19, 0, 62, -22); C.bar(O, .8, x, 42, -41, 0, 62, -22); }
    for (const z of [-19, -41]) { C(O, 18, 1.8, 1.5, 0, 17, z); C(O, 18, 1.8, 1.5, 0, 42, z); }
    for (const x of [-2.8, 2.8]) { C(O, 1.1, 2, 84, x, 43.4, -25); C.bar(M.steel, .35, x, 62, -22, x, 44.4, 14); C.bar(M.steel, .35, x, 62, -22, x, 44.4, -3); C.bar(M.steel, .35, x, 62, -22, x, 44.4, -64); }
    C(M.white, 9, 5.5, 13, 0, 47.2, -50); C(M.glass, 9.1, 1.4, 8, 0, 48, -50); C(M.lamp, 1.6, .5, 1.6, 0, 42.2, 14); C(M.lamp, 1.6, .5, 1.6, 0, 42.2, -8);
    C.build();
    const trolley = new THREE.Group(); g.add(trolley); const T = kit(trolley); T(M.dark, 6.4, 1.2, 5, 0, 41.8, 0); T(M.white, 2.6, 2.8, 2.6, 5, 39.6, 0); T(M.glass, 2.7, 1.3, 2.7, 5, 39.6, 0); T.build();
    const spreader = new THREE.Group(); trolley.add(spreader); const P = kit(spreader); P(M.yellow, 12, .5, 1, 0, 0, 0); P(M.yellow, 1, .5, 2.4, 5.6, 0, 0); P(M.yellow, 1, .5, 2.4, -5.6, 0, 0); P.build();
    const ropes = [[-2.4, -1], [2.4, -1], [-2.4, 1], [2.4, 1]].map(([x, z]) => { const m = mesh(unit, M.dark, trolley, x, 0, z); m.scale.set(.12, 1, .12); return m; });
    return { g, trolley, spreader, ropes };
  });
  // Each crane repeats one cycle: hoist from the quay, travel out, lower, return.
  function load(p) {
    cranes.forEach((c, k) => {
      const q = queue[k], n = q.length, f = clamp(p) * (n - .001), at = Math.floor(f), m = f - at, home = { y: 6.6, z: -30 }, s = q[at];
      c.g.position.x = s.x;
      let y, z, held = m < .8;
      if (p <= 0) { y = 34; z = -30; held = true; } else {
        z = m < .8 ? mix(home.z, s.z, smooth(.22, .56, m)) : mix(s.z, home.z, smooth(.86, 1, m));
        y = m < .8 ? (m < .4 ? mix(home.y, 28, smooth(0, .24, m)) : mix(28, s.y, smooth(.52, .8, m))) : mix(s.y, 28, smooth(.8, .9, m));
      }
      c.trolley.position.z = z; c.spreader.position.y = y + 1.55;
      c.ropes.forEach(r => { const l = 41.2 - y - 1.55; r.scale.y = l; r.position.y = 41.2 - l / 2; });
      q.forEach((b, i) => { dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
        if (i < at || p >= 1) dummy.position.set(b.x, b.y, b.z); else if (i === at) held ? dummy.position.set(b.x, y, z) : dummy.position.set(b.x, b.y, b.z); else dummy.position.set(b.x, -60, -60);
        dummy.updateMatrix(); cargo[k].setMatrixAt(i, dummy.matrix); });
      cargo[k].instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- dry dock ----------
  const dock = new THREE.Group(); scene.add(dock);
  M.floor = std('#d8d0c2', .95, 0, { map: concrete.clone() }); M.floor.map.repeat.set(30, 30);
  M.wall = std('#e4ddd0', .95, 0, { map: concrete.clone() }); M.wall.map.repeat.set(16, 1);
  mesh(new THREE.BoxGeometry(900, 2, 900), M.floor, dock, 0, -9.2, 300).castShadow = false;
  mesh(new THREE.BoxGeometry(900, 15, 120), M.wall, dock, 0, -2.3, -84);
  const D = kit(dock);
  for (let i = 0; i < 3; i++) D(M.concrete, 900, 13.5 - i * 4.2, 2.2, 0, -8.2 + (13.5 - i * 4.2) / 2, -23 + i * 2.2);
  D(M.yellow, 900, .4, .6, 0, 5.4, -25); for (let x = -300; x <= 300; x += 6) D(M.steel, .16, 1.6, .16, x, 6, -25);
  for (let x = -54; x <= 60; x += 6) { D(M.concrete, 2.6, .9, 5, x, -7.75, 0); D(M.wood, 2.6, .8, 4.4, x, -6.9, 0); if (x > -40 && x < 44) for (const s of [1, -1]) { D(M.concrete, 2, .9, 2, x, -7.75, s * 6.6); D(M.wood, 2, .8, 2, x, -6.9, s * 6.6); } }
  for (const x of [-210, 170]) { D(M.white, 90, 18, 40, x, 14, -84); D(M.steel, 94, 1.6, 44, x, 23.8, -84); D(M.dark, 26, 13, .5, x, 11.5, -63.8); }
  // slewing crane on the dock edge
  for (const [x, z] of [[24, -32], [36, -32], [24, -44], [36, -44]]) D(M.yellow, 1.2, 18, 1.2, x, 14, z);
  D(M.yellow, 14, 1.5, 14, 30, 23.5, -38); D(M.white, 7, 5, 7, 30, 27, -38); D(M.yellow, 2.4, 22, 2.4, 30, 40, -38); D.bar(M.yellow, 1.6, 30, 31, -38, 66, 52, -10); D.bar(M.dark, .25, 30, 51, -38, 66, 52, -10); D.bar(M.dark, .2, 66, 52, -10, 66, 30, -10); D(M.steel, 3, 2, 3, 66, 29, -10); D(M.steel, 6, 3, 5, 24, 27, -43);
  for (let x = -120; x <= 120; x += 48) { D(M.steel, .5, 22, .5, x, 16, -29); D(M.lamp, 5, 1, .6, x, 27, -28.4); }
  D.build();
  const lift = new THREE.Group(); dock.add(lift);
  { const L = kit(lift); L(M.yellow, 6, 1.6, 3, -7, -6.6, 18); L(M.dark, 2.6, 1.4, 2.6, -8.4, -5.2, 18); L.bar(M.yellow, .7, -8, -5, 18, -4, -1.6, 17); L.bar(M.yellow, .55, -4, -1.6, 17, 0, -2.6, 14.6); L(M.steel, 2.6, .25, 1.8, 0, -2.6, 13.8); for (const y of [-1.4, -2]) { L(M.steel, 2.6, .1, .1, 0, y, 14.6); L(M.steel, .1, .1, 1.8, 1.3, y, 13.8); L(M.steel, .1, .1, 1.8, -1.3, y, 13.8); }
    L.build(); for (const x of [-9, -5]) for (const z of [16.6, 19.4]) { const w = mesh(new THREE.CylinderGeometry(.85, .85, .7, 18), M.dark, lift, x, -7.35, z); w.rotation.x = Math.PI / 2; }
    mesh(new THREE.CapsuleGeometry(.36, .8, 5, 12), M.orange, lift, 0, -1.7, 13.8); mesh(new THREE.SphereGeometry(.34, 14, 10), M.yellow, lift, 0, -.65, 13.8); }
  const paintEdge = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0); M.dirt.clippingPlanes = [paintEdge];

  // ---------- sea, sky, land ----------
  const TAU = Math.PI * 2, ripples = canvasTex(256, 256, (g, w, h) => {
    const im = g.createImageData(w, h), W = []; for (let i = 0; i < 26; i++) W.push([Math.round(seeded() * 14 - 7), Math.round(seeded() * 14 - 7) || 1, seeded() * TAU]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let dx = 0, dy = 0; for (const [a, b, p] of W) { const c = Math.cos((a * x + b * y) / w * TAU + p) / (Math.abs(a) + Math.abs(b)); dx += a * c; dy += b * c; } const i = (y * w + x) * 4; im.data[i] = 128 + dx * 15; im.data[i + 1] = 128 + dy * 15; im.data[i + 2] = 255; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0);
  }, false);
  ripples.repeat.set(120, 120);
  const time = { value: 0 }, drift = { value: 0 };
  const seaMat = std('#0f6e99', .15, 0, { normalMap: ripples, normalScale: new THREE.Vector2(.3, .3), envMapIntensity: .55 });
  seaMat.onBeforeCompile = s => {
    s.uniforms.uTime = time; s.uniforms.uDrift = drift;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uDrift;')
      .replace('#include <normal_fragment_maps>', `vec2 flow = vec2(uDrift, 0.0);
        vec3 mapN = texture2D(normalMap, vNormalMapUv + flow + vec2(uTime * .021, uTime * .013)).xyz * 2.0 - 1.0;
        mapN += texture2D(normalMap, vNormalMapUv * .31 + flow * .31 - vec2(uTime * .009, uTime * .012)).xyz * 2.0 - 1.0;
        mapN += texture2D(normalMap, vNormalMapUv * 4.7 + flow * 4.7 + vec2(-uTime * .03, uTime * .02)).xyz * 2.0 - 1.0;
        mapN.xy *= normalScale; normal = normalize(tbn * vec3(mapN.xy, 1.6));`);
  };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(3400, 3400), seaMat); sea.rotation.x = -Math.PI / 2; sea.receiveShadow = true; scene.add(sea);
  const skyU = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, night: { value: 0 } };
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 top, low; uniform float night;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      void main(){ vec3 n = normalize(d); float k = smoothstep(.0, .42, n.y); vec3 c = mix(low, top, k);
        vec2 g = vec2(atan(n.z, n.x) * 90., n.y * 110.), f = fract(g) - .5; float s = step(.985, h(floor(g))) * smoothstep(.16, .0, length(f));
        c += s * night * smoothstep(.04, .3, n.y) * .8;
        vec3 m = normalize(vec3(-.62, .34, -.7)); float a = dot(n, m); c += night * (vec3(.95, .95, .88) * smoothstep(.99945, .9996, a) + vec3(.16, .2, .3) * pow(max(a, 0.), 260.));
        gl_FragColor = vec4(c, 1.); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 40, 24), skyMat); scene.add(sky);
  const land = new THREE.Group(); scene.add(land);
  for (const [z, high, n] of [[-520, 95, 1], [-800, 170, 2]]) {
    const g = new THREE.PlaneGeometry(3200, 260, 90, 5), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = (p.getY(i) + 130) / 260, r = (.5 + .5 * Math.sin(x * .006 * n + n * 2)) * .45 + .3 * Math.abs(Math.sin(x * .017 + n)) + .22 * Math.abs(Math.sin(x * .043 * n)); p.setY(i, v * high * (r + .12)); p.setZ(i, -v * 180 + seeded() * 26); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, M.rock); m.position.set(0, -3, z); land.add(m);
  }
  // wake
  const foamTex = canvasTex(1024, 256, (g, w, h) => {
    for (let i = 0; i < 5200; i++) { const x = seeded(), side = seeded() > .5 ? 1 : -1, edge = seeded() > .42, spread = .1 + x * .36, y = edge ? side * spread * (.9 + seeded() * .14) : (seeded() * 2 - 1) * (.11 + x * .06);
      g.globalAlpha = (1 - x) * (edge ? .5 : .4) * seeded(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse((1 - x) * w, h / 2 + y * h, 3 + seeded() * 12, 1 + seeded() * 3, 0, 0, 7); g.fill(); } });
  foamTex.wrapS = foamTex.wrapT = THREE.ClampToEdgeWrapping;
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(330, 92), new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false, opacity: 0 })); wake.rotation.x = -Math.PI / 2; wake.position.set(-88, .25, 0); ship.add(wake);
  // route: dashes on the water, with four marks
  const curve = new THREE.CatmullRomCurve3([[-150, 58], [-58, 6], [54, 34], [150, -46]].map(([x, z]) => new THREE.Vector3(x, .4, z)));
  const route = new THREE.Group(); scene.add(route);
  { const mat = new THREE.MeshBasicMaterial({ color: '#dff3fa', transparent: true, opacity: 0 }), dash = new THREE.InstancedMesh(unit, mat, 60), a = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i < 60; i++) { curve.getPointAt(i / 59, a); curve.getTangentAt(i / 59, t); dummy.position.copy(a); dummy.rotation.set(0, Math.atan2(-t.z, t.x), 0); dummy.scale.set(3.2, .1, .9); dummy.updateMatrix(); dash.setMatrixAt(i, dummy.matrix); }
    dash.frustumCulled = false; route.add(dash); route.mat = mat;
    route.dots = new THREE.MeshBasicMaterial({ color: '#f66a3a', transparent: true, opacity: 0 }); curve.points.forEach(p => { const m = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, .4, 28), route.dots); m.position.copy(p); route.add(m); }); }

  // reflections come from the same sky the viewer sees
  const pmrem = new THREE.PMREMGenerator(renderer), envs = {};
  const PAL = { day: { top: '#9dcbe3', low: '#ffe3cc', sea: '#0f6e99', key: '#ffe2bf', keyI: 3, hemi: .6, rim: 1, harbour: 0, glow: 0, exp: .92, rock: '#b98f80' }, night: { top: '#050f22', low: '#1b3a63', sea: '#06243f', key: '#9db8e8', keyI: .8, hemi: .45, rim: 1.3, harbour: .75, glow: 1, exp: 1.12, rock: '#33476a' } };
  for (const k in PAL) { const s = new THREE.Scene(), u = { top: { value: new THREE.Color(PAL[k].top) }, low: { value: new THREE.Color(PAL[k].low) }, night: { value: 0 } }, m = skyMat.clone(); m.uniforms = u; s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), m), new THREE.Mesh(new THREE.CircleGeometry(49, 24).rotateX(-Math.PI / 2).translate(0, -4, 0), new THREE.MeshBasicMaterial({ color: PAL[k].sea }))); envs[k] = pmrem.fromScene(s, 0, .1, 100).texture; }
  const cA = new THREE.Color(), cB = new THREE.Color(), lerpC = (out, k, n) => out.copy(cA.set(PAL.day[k])).lerp(cB.set(PAL.night[k]), n);
  const raw = (out, k, n) => { cA.setStyle(PAL.day[k], THREE.LinearSRGBColorSpace); cB.setStyle(PAL.night[k], THREE.LinearSRGBColorSpace); out.copy(cA).lerp(cB, n); };
  const mood = { n: isDark() ? 1 : 0 };
  function applyMood() {
    const n = mood.n, num = k => mix(PAL.day[k], PAL.night[k], n);
    raw(skyU.top.value, 'top', n); raw(skyU.low.value, 'low', n); skyU.night.value = n; lerpC(scene.fog.color, 'low', n); lerpC(seaMat.color, 'sea', n); lerpC(seaMat.emissive, 'sea', n); seaMat.emissiveIntensity = n * .75; lerpC(key.color, 'key', n); lerpC(M.rock.color, 'rock', n);
    key.intensity = num('keyI'); fill.intensity = num('hemi'); rim.intensity = num('rim'); harbour.intensity = num('harbour'); renderer.toneMappingExposure = num('exp');
    const env = n > .5 ? envs.night : envs.day; if (scene.environment !== env) scene.environment = env;
    M.lamp.emissiveIntensity = n * 5; M.glass.emissiveIntensity = n * .55; for (const k in M.house) M.house[k].emissiveIntensity = n * 1.5; dirty = true;
  }

  // ---------- scroll timeline (GSAP) ----------
  // az and el are degrees around the target; d is the distance from it.
  const V = { x: 6, y: 9, z: 0, az: 46, el: 4.6, d: 232, load: 0, away: 0, sail: 0, trip: 0, dock: 0, drain: 0, paint: 0, shift: 1 };
  let dirty = true;
  const tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { trigger: voyage, start: 'top 72px', end: 'bottom bottom', scrub: calm.matches ? true : 1 }, onUpdate: () => { dirty = true; renderer.shadowMap.needsUpdate = true; } });
  tl.to(V, { x: 4, y: 15, z: -7, az: 27, el: 27, d: 165, duration: 1.1 }, .5)
    .to(V, { load: 1, duration: 2, ease: 'none' }, 1.3)
    .to(V, { az: 12, duration: 1.6, ease: 'none' }, 1.6)
    .to(V, { x: -54, y: 14, z: 0, az: 50, el: 13, d: 82, duration: 1.1 }, 3.2)
    .to(V, { az: 72, duration: .9, ease: 'none' }, 4.3)
    .to(V, { away: 1, duration: 1 }, 5)
    .to(V, { x: 0, y: 0, z: 6, az: 0, el: 80, d: 455, shift: .75, duration: 1.2 }, 5.1)
    .to(V, { sail: 1, duration: .7 }, 5.4)
    .to(V, { trip: 1, duration: 1.9, ease: 'none' }, 5.9)
    .to(V, { dock: 1, duration: .5 }, 7.75)
    .to(V, { sail: 0, duration: .9 }, 7.7)
    .to(V, { x: -52, y: 2, z: 0, az: -44, el: 1.4, d: 132, shift: 1, duration: 1.2 }, 7.7)
    .to(V, { drain: 1, duration: .8 }, 8.35)
    .to(V, { paint: 1, duration: 1.7, ease: 'none' }, 9)
    .to(V, { x: 8, y: 5, az: 34, el: 2.4, d: 188, duration: 1.7 }, 9.2)
    .to({}, { duration: .1 }, END - .1);

  // ---------- turn the ship by hand ----------
  const turn = { yaw: 0, pitch: 0, vy: 0 }; let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: turn.yaw, pitch: turn.pitch }; canvas.setPointerCapture(e.pointerId); gsap.killTweensOf(turn); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; turn.yaw = drag.yaw - (e.clientX - drag.x) * .3; if (e.pointerType === 'mouse') turn.pitch = clamp(drag.pitch + (e.clientY - drag.y) * .12, -3, 32); dirty = true; });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { drag = null; });
  canvas.addEventListener('keydown', e => { const s = { ArrowLeft: -15, ArrowRight: 15 }[e.key]; if (s) { e.preventDefault(); gsap.to(turn, { yaw: turn.yaw + s, duration: calm.matches ? 0 : .3, ease: 'power3.out', onUpdate: () => { dirty = true; } }); } });
  addEventListener('scroll', () => { if ((turn.yaw || turn.pitch) && !drag && !gsap.isTweening(turn)) gsap.to(turn, { yaw: Math.round(turn.yaw / 360) * 360, pitch: 0, duration: .6, ease: 'power3.out', onUpdate: () => { dirty = true; }, onComplete: () => { turn.yaw = 0; } }); }, { passive: true });

  // ---------- labels pinned to the model ----------
  const LABELS = [
    [2, 'Bridge', 'certificates', -49, 26.4, 9], [2, 'Cabins', 'crew and pay', -48, 17, 9.6], [2, 'Engine room', 'technical care', -58, 5.4, 11.3],
    [3, 'Berth booked', '', -150, 1, 58], [3, 'Fuel ordered', '', -58, 1, 6], [3, 'Route checked', '', 54, 1, 34], [3, 'Arrival notice sent', '', 150, 1, -46],
    [4, 'Propeller', 'and rudder', -65, -3.4, 2.5], [4, 'Hull', 'cleaning and coating', -10, -1.5, 11.6], [4, 'Steel', 'thickness checks', 52, 1.5, 9.5],
  ].map(([s, a, b, x, y, z]) => { const el = document.createElement('div'); el.className = 'pin'; el.innerHTML = `<b>${a}</b>${b ? `<span>${b}</span>` : ''}`; $('pins').append(el); return { s, el, p: new THREE.Vector3(x, y, z), v: new THREE.Vector3() }; });

  let W, H, phone, slow = 0, dpr;
  function resize() {
    W = stage.clientWidth; H = stage.clientHeight; phone = W / H < .9; dpr = Math.min(devicePixelRatio, phone ? 1.5 : 2, slow ? 1 : 9);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); camera.aspect = W / H; camera.fov = phone ? 50 : 35; dirty = true; placeStops();
  }
  const target = new THREE.Vector3(), here = new THREE.Vector3(), ahead = new THREE.Vector3(), RAD = Math.PI / 180;
  function frame(dt) {
    if (!calm.matches) { time.value += dt; drift.value += dt * V.sail * .055; }
    const w = time.value, sway = Math.sin(w * TAU / 6), top = smooth(5.2, 6.2, tl.time()) * (1 - smooth(7.7, 8.6, tl.time()));
    // ship position
    curve.getPointAt(mix(.12, .88, V.trip), here); curve.getTangentAt(mix(.12, .88, V.trip), ahead);
    const float = 1 - V.drain;
    ship.position.set(here.x * V.sail, sway * .16 * float, here.z * V.sail); ship.rotation.set(Math.sin(w * TAU / 6 + 1) * .007 * float, -Math.atan2(ahead.z, ahead.x) * V.sail, sway * .0035 * float);
    radar.rotation.y = w * 1.6; prop.rotation.x += dt * V.sail * 6 * !calm.matches; wake.material.opacity = V.sail * .8; route.visible = V.sail > .01; route.mat.opacity = V.sail * .75; route.dots.opacity = V.sail;
    load(V.load);
    quay.position.set(-330 * V.away, 0, -330 * V.away); quay.visible = V.away < .995; land.visible = top < .9;
    dock.visible = V.dock > 0; dock.position.y = -24 * (1 - V.dock); sea.position.y = -11 * V.drain; sea.visible = V.drain < .99;
    const px = mix(-70, 84, V.paint); paintEdge.constant = -px; lift.position.x = clamp(px, -52, 62); ship.dirt.visible = ship.bulbDirt.visible = V.dock > .5;
    // camera
    const az = (V.az + turn.yaw + (phone ? 90 * smooth(5.2, 6.2, tl.time()) * (1 - smooth(7.7, 8.7, tl.time())) : 0)) * RAD, el = clamp(V.el + turn.pitch * (1 - top), -1, 84) * RAD, far = V.d * (phone ? mix(tl.time() < 1 ? 1.36 - .16 * smooth(.5, 1, tl.time()) : 1.2, .98, top) : Math.max(1, 1.45 / camera.aspect));
    target.set(V.x, V.y, V.z); camera.position.set(target.x + Math.sin(az) * Math.cos(el) * far, Math.max(target.y + Math.sin(el) * far, V.dock > .5 ? -5.5 : 3), target.z + Math.cos(az) * Math.cos(el) * far);
    camera.lookAt(target); phone ? camera.setViewOffset(W, H, 0, -H * (H < 640 ? .22 : .17), W, H) : camera.setViewOffset(W, H, -W * (H < 480 ? .23 : .14) * V.shift, -H * .1 * V.shift, W, H);
    sky.position.copy(camera.position); scene.fog.near = mix(260, 520, top); scene.fog.far = mix(1300, 1900, top);
    renderer.render(scene, camera);
    const taken = [];
    for (const l of LABELS) {
      l.v.copy(l.p); if (l.s !== 3) l.v.applyMatrix4(ship.matrixWorld); l.v.project(camera);
      const x = (l.v.x + 1) / 2 * W, y = (1 - l.v.y) / 2 * H, c = copies[l.s].getBoundingClientRect(), sr = stage.getBoundingClientRect();
      let hidden = l.s !== current || l.v.z > 1 || x < 12 || x > W - 40 || y > H - 30 || (x < c.right - sr.left + 10 && y < c.bottom - sr.top + 16 && y > c.top - sr.top - 40 && x > c.left - 120);
      const flip = x > W - 190, from = flip ? x - 180 : x, clash = taken.some(o => from < o.to && from + 180 > o.from && Math.abs(y - o.y) < 46);
      if (!hidden && clash) hidden = true; else if (!hidden) taken.push({ from, to: from + 180, y });
      l.el.classList.toggle('on', !hidden); l.el.classList.toggle('flip', flip); if (!hidden) l.el.style.transform = `translate(${x}px,${y}px)`;
    }
  }
  // The loop runs only while the stage is on screen.
  let raf = 0, last = 0, seen = 0, sum = 0;
  function tick(now) {
    raf = requestAnimationFrame(tick); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (calm.matches && !dirty) return; dirty = false; frame(dt);
    if (!slow && ++seen > 20) { sum += dt; if (seen === 80) { if (sum / 60 > .03) { slow = 1; resize(); } seen = 20; sum = 0; } }
  }
  resize(); applyMood(); load(0); renderer.shadowMap.needsUpdate = true; renderer.compile(scene, camera);
  const sized = new ResizeObserver(resize); sized.observe(stage);
  const watch = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) { last = performance.now(); dirty = true; raf = requestAnimationFrame(tick); } }); watch.observe(stage);
  const retheme = () => { labelTheme(); gsap.to(mood, { n: isDark() ? 1 : 0, duration: calm.matches ? 0 : .6, ease: 'power2.inOut', onUpdate: applyMood, onComplete: applyMood }); };
  const themeWatch = new MutationObserver(retheme); themeWatch.observe(root, { attributes: true, attributeFilter: ['data-theme'] }); darkQuery.addEventListener('change', retheme);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); stage.classList.remove('live'); });
  requestAnimationFrame(() => stage.classList.add('live'));
}
try { start(); } catch (err) { // no WebGL or no library: the illustration stays, and the page still works
  console.warn('3D scene unavailable:', err); const plain = new MutationObserver(labelTheme); plain.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
}
if (location.hash.length > 1 && $(location.hash.slice(1))) $(location.hash.slice(1)).scrollIntoView();
}
