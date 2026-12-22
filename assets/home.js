/* Accueil : texte qui se déchiffre, terminal du profil, grande capture à vignettes, puis une scène WebGL unique : le nom qui se compose
   en points, les captures posées en volume et la traversée des couches au défilement. Tout le contenu existe déjà en HTML lisible.
   Rien de 3D n'est chargé avec « Économiser les données », sans WebGL ou si la scène échoue : les images fixes restent. */
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = () => root.dataset.motion === 'off';
const payload = JSON.parse(document.getElementById('home-data')?.textContent ?? 'null');

/* ---------- Texte déchiffré : le vrai texte reste dans le DOM pour les lecteurs d'écran ---------- */
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+<>/=';
function decrypt(el, text = el._real ?? el.textContent, duration = 900, delay = 0) {
  if (!el._shown) {
    // La hauteur du vrai texte est gardée pendant l'animation : la page ne bouge pas sous le doigt.
    if (!calm()) el.style.height = `${el.getBoundingClientRect().height}px`;
    el.textContent = '';
    el._real = text;
    el._read = Object.assign(document.createElement('span'), { className: 'sr-only' });
    el._shown = Object.assign(document.createElement('span'), { className: 'dc' });
    el._shown.setAttribute('aria-hidden', 'true');
    el.append(el._read, el._shown);
  }
  el._real = text;
  el._read.textContent = text;
  const token = (el._token = (el._token ?? 0) + 1);
  if (calm()) { el._shown.textContent = text; el.style.height = ''; return; }
  const n = text.length;
  const settle = [...text].map((_, i) => delay + (i / n) * duration * 0.65 + Math.random() * duration * 0.35);
  const start = performance.now();
  (function step() {
    if (el._token !== token) return;
    const t = performance.now() - start;
    let out = '';
    let done = true;
    for (let i = 0; i < n; i++) {
      if (text[i] === ' ' || t >= settle[i]) out += text[i];
      else { done = false; out += CHARS[(Math.random() * CHARS.length) | 0]; }
    }
    el._shown.textContent = out;
    if (!done) requestAnimationFrame(step); else el.style.height = '';
  })();
}

// Premier écran : au chargement. Le reste : quand il entre dans la page.
const onLoad = $$('.xhero [data-dec]');
onLoad.forEach((el, i) => decrypt(el, undefined, 900, 120 + i * 150));
const reveal = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  decrypt(e.target, undefined, 900);
  reveal.unobserve(e.target);
}), { threshold: 0.3 });
$$('[data-dec]').filter((el) => !onLoad.includes(el)).forEach((el) => reveal.observe(el));

/* ---------- Terminal : les lignes s'écrivent quand il apparaît ---------- */
const term = $('.xterm__body');
// Les hauteurs se mesurent avec la vraie police : mesurées avant son arrivée, elles changeraient pendant la lecture.
if (term) document.fonts.ready.then(() => {
  const lines = $$('p', term);
  const texts = lines.map((p) => p.textContent);
  // Les lignes restent vides (mais lisibles par les lecteurs d'écran) jusqu'à ce que le terminal apparaisse.
  if (!calm()) lines.forEach((p, i) => { const h = p.getBoundingClientRect().height; decrypt(p, texts[i], 1); p._token++; p._shown.textContent = ''; p.style.height = `${h}px`; });
  let typed = false;
  new IntersectionObserver((entries, io) => {
    if (typed || !entries[0].isIntersecting) return;
    typed = true;
    io.disconnect();
    lines.forEach((p, i) => setTimeout(() => decrypt(p, texts[i], texts[i].length > 40 ? 600 : 350), calm() ? 0 : i * 220));
  }, { threshold: 0.35 }).observe(term);
});

/* ---------- Grande capture du premier écran et ses vignettes ---------- */
const items = payload?.cards ?? [];
const showFrame = $('.xshow__frame');
const thumbs = $$('[data-thumb]');
let shown = 0;
let scene = null;
function pick(i, byUser = true) {
  if (byUser) scene?.hold();
  if (!items[i]) return;
  if (i !== shown) {
    shown = i;
    $('[data-show-img]').src = items[i].big;
    $('[data-show-title]').textContent = items[i].title;
    $$('[data-show-link]').forEach((a) => { a.href = items[i].url; });
    thumbs.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
  }
  scene?.show(i);
}
const neighbour = (d) => (shown + d + items.length) % items.length;
thumbs.forEach((b, i) => b.addEventListener('click', () => pick(i)));
if (showFrame) {
  // Le mur suit le doigt à l'horizontale ; le geste vertical reste le défilement de la page.
  const wall = showFrame.parentElement;
  let from = null;
  wall.addEventListener('touchstart', (e) => { from = { x: e.touches[0].clientX, y: e.touches[0].clientY, side: false }; scene?.hold(); }, { passive: true });
  wall.addEventListener('touchmove', (e) => {
    if (!from) return;
    const dx = e.touches[0].clientX - from.x; const dy = e.touches[0].clientY - from.y;
    if (!from.side && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.3) from.side = true;
    if (from.side) scene?.drag(dx);
  }, { passive: true });
  const end = (e) => {
    if (!from) return;
    const dx = (e.changedTouches[0]?.clientX ?? from.x) - from.x; const { side } = from;
    from = null;
    if (side) pick(Math.abs(dx) > 40 ? neighbour(dx < 0 ? 1 : -1) : shown);
  };
  wall.addEventListener('touchend', end, { passive: true });
  wall.addEventListener('touchcancel', end, { passive: true });
  // Un clic sur l'écran de gauche ou de droite l'amène au centre.
  wall.addEventListener('click', (e) => {
    if (e.target !== wall) return;
    const r = showFrame.getBoundingClientRect();
    if (e.clientY < r.bottom) pick(neighbour(e.clientX > r.left + r.width / 2 ? 1 : -1));
  });
}

/* ---------- Les tuiles arrivent du fond quand on les atteint ---------- */
const tiles = $$('.xtile');
if (!calm() && tiles.length) {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.remove('is-far');
    io.unobserve(e.target);
  }), { threshold: 0.15 });
  tiles.forEach((el, i) => { el.classList.add('is-far'); el.style.setProperty('--d', `${(i % 4) * 70}ms`); io.observe(el); });
}

/* ---------- Scène 3D ---------- */
if (items.length && showFrame && !navigator.connection?.saveData) start().catch(() => { root.classList.remove('home3d', 'intro'); $$('.is-3d').forEach((el) => el.classList.remove('is-3d')); scene = null; });

async function start() {
  const THREE = await import('./three.module.min.js');
  const canvas = Object.assign(document.createElement('canvas'), { className: 'home3d__canvas' });
  canvas.setAttribute('aria-hidden', 'true');
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  document.body.prepend(canvas);
  root.classList.add('home3d');
  /* Au doigt, le navigateur fait glisser la page avant que le script puisse suivre : un écran 3D dessiné dans une toile fixe rebondit.
     Sur écran tactile, chaque écran est donc recopié dans une petite toile posée dans la page : elle défile avec elle, au pixel près.
     La toile fixe ne garde que le fond, qui n'est calé sur rien. */
  const flow = matchMedia('(pointer: coarse)').matches;
  root.classList.toggle('home3d-flow', flow);
  // Hauteur de la fenêtre barre d'adresse repliée : elle ne change pas pendant le défilement.
  let H = innerHeight;
  /* iOS peut retirer le contexte 3D (mémoire, retour d'arrière-plan) : les captures HTML doivent alors réapparaître, puis s'effacer à son retour. */
  let screens = [];
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    canvas.hidden = true;
    root.classList.remove('home3d', 'intro');
    $$('.is-3d').forEach((el) => el.classList.remove('is-3d'));
    $$('.home3d__film').forEach((v) => v.pause());
  });
  canvas.addEventListener('webglcontextrestored', () => {
    canvas.hidden = false;
    root.classList.add('home3d');
    screens.filter((s) => s.ready).forEach((s) => s.el.classList.add('is-3d'));
  });

  const mobile = () => innerWidth < 900;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const dprFor = () => Math.max(1, Math.min(devicePixelRatio, mobile() ? 1.75 : 2, Math.sqrt((mobile() ? 1.6e6 : 3.8e6) / (innerWidth * H))));
  const maxAniso = R.capabilities.getMaxAnisotropy();
  R.setClearColor(0, 0);
  R.autoClear = false;
  R.toneMapping = THREE.ACESFilmicToneMapping;

  const scn = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  cam.position.z = 22;
  const HALF_H = Math.tan((17.5 * Math.PI) / 180) * 22;
  let halfW = HALF_H;

  /* Reflets de studio dessinés (deux boîtes à lumière et une bande basse) : ce sont eux qui donnent le métal et le verre. */
  const ec = Object.assign(document.createElement('canvas'), { width: 512, height: 256 });
  const eg = ec.getContext('2d');
  eg.fillStyle = '#090a0c'; eg.fillRect(0, 0, 512, 256);
  for (const [x, y, w, h, a] of [[40, 35, 115, 45, 1], [305, 20, 45, 130, 0.85], [190, 10, 90, 15, 0.5], [0, 195, 512, 9, 0.3], [430, 90, 30, 60, 0.6]]) {
    const g = eg.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, `rgba(235,238,245,${a})`); g.addColorStop(1, 'rgba(235,238,245,0)');
    eg.fillStyle = g; eg.fillRect(x - w / 2, y - h / 2, w * 2, h * 2);
  }
  const env = new THREE.CanvasTexture(ec);
  env.mapping = THREE.EquirectangularReflectionMapping;
  env.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(R);
  scn.environment = pmrem.fromEquirectangular(env).texture;
  const key = new THREE.DirectionalLight('#ffffff', 1.3);
  key.position.set(5, 9, 12);
  scn.add(key);

  /* Fond : lueurs argentées seules (les courbes de niveau ont été retirées à la demande d'Idriss). */
  const THEMES = {
    dark: { c0: '#050506', c1: '#101113', c3: '#8e939c', dust: '#cfd2d8', vig: 0.5, linear: true, plate: '#8a93a4', edge: '#ffffff', frame: '#2a2d33', op: 0.86 },
    light: { c0: '#f6f6f5', c1: '#eeeeec', c3: '#d6d6d2', dust: '#2a2a30', vig: 0.05, linear: false, plate: '#e4e6ea', edge: '#3a3d44', frame: '#c9ccd2', op: 0.7 },
  };
  const bgU = { uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uMouse: { value: new THREE.Vector2() }, uVig: { value: 0.5 }, c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c3: { value: new THREE.Color() } };
  const bgScene = new THREE.Scene();
  const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform vec2 uRes, uMouse; uniform float uTime, uVig; uniform vec3 c0, c1, c3;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec2 uv = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y; float t = uTime * .12;
      float gm = exp(-pow(length((uv - uMouse - .5) * vec2(asp, 1.)), 2.) * 4.);
      float ga = exp(-pow(length((uv - vec2(.8 + .08*sin(t), .6 + .1*cos(t*.8))) * vec2(asp, 1.)), 2.) * 2.2);
      float gb = exp(-pow(length((uv - vec2(.1 + .06*cos(t*.7), .2 + .05*sin(t))) * vec2(asp, 1.)), 2.) * 4.);
      vec3 col = mix(c0, c1, uv.y * .6);
      col = mix(col, c3, clamp(gm*.12 + ga*.2 + gb*.09, 0., 1.) * .8);
      col += (h(gl_FragCoord.xy) - .5) * .01;
      col *= 1. - uVig * length(uv - .5);
      gl_FragColor = vec4(col, 1.);
    }`,
  })));

  const glowTex = (() => {
    const k = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    const g = k.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(230,234,242,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(k);
  })();
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = [];
  for (let i = 0; i < (mobile() ? 600 : 1400); i++) dustPos.push((Math.random() - 0.5) * 44, (Math.random() - 0.5) * 34, -26 + Math.random() * 30);
  dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ size: 0.13, map: glowTex, transparent: true, opacity: 0.5, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  scn.add(dust);

  /* Formes : écran épais à coins arrondis, plateau, fil. */
  const rounded = (w, h, r) => {
    const s = new THREE.Shape(); const x = -w / 2; const y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  };
  const extrude = (w, h, r, depth) => new THREE.ExtrudeGeometry(rounded(w, h, r), { depth, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 6 });
  const frameMat = new THREE.MeshPhysicalMaterial({ metalness: 0.95, roughness: 0.25, clearcoat: 1, envMapIntensity: 1.4 });
  const plateMat = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.3, clearcoat: 1, transparent: true, envMapIntensity: 1.8, emissive: '#10131a' });
  const edgeMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.75 });
  const wireMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35 });

  const loader = new THREE.TextureLoader();
  const cache = new Map();
  const texture = (i, done) => {
    // La version 800 px ne suffit que si l'écran affiche moins de 800 pixels réels : sur un iPhone, elle serait floue.
    const url = mobile() && innerWidth * devicePixelRatio <= 800 ? items[i].src : items[i].big;
    let t = cache.get(url);
    if (!t) {
      t = loader.load(url, (x) => { x.userData.ok = true; x.userData.waiting?.forEach((f) => f()); });
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      t.userData.waiting = [];
      cache.set(url, t);
    }
    if (done) { if (t.userData.ok) done(); else t.userData.waiting.push(done); }
    return t;
  };

  const bodyGeo = extrude(8.24, 5.24, 0.26, 0.28);
  function makeScreen(el, i) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, frameMat);
    body.position.z = -0.35;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshBasicMaterial({ toneMapped: false }));
    group.add(body, face);
    group.visible = false;
    scn.add(group);
    return { el, i, group, face, ready: false };
  }

  const plateGeo = extrude(8, 8, 0.6, 0.3);
  plateGeo.rotateX(-Math.PI / 2);
  const plateEdges = new THREE.EdgesGeometry(plateGeo, 30);
  const circuit = (seed) => {
    const k = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const g = k.getContext('2d');
    let s = seed * 99 + 3;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const at = () => 16 * (1 + Math.floor(rnd() * 14));
    g.strokeStyle = 'rgba(255,255,255,.14)';
    for (let v = 16; v < 256; v += 16) { g.beginPath(); g.moveTo(v, 8); g.lineTo(v, 248); g.moveTo(8, v); g.lineTo(248, v); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2; g.fillStyle = '#fff';
    for (let n = 0; n < 7; n++) {
      let x = at(); let y = at();
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 3; j++) { if (j % 2) y = at(); else x = at(); g.lineTo(x, y); }
      g.stroke(); g.fillRect(x - 3, y - 3, 6, 6);
    }
    return new THREE.CanvasTexture(k);
  };
  function makePlate(seed, detail = true) {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(plateGeo, plateMat), new THREE.LineSegments(plateEdges, edgeMat));
    let top = null;
    if (detail) {
      top = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4), new THREE.MeshBasicMaterial({ map: circuit(seed), transparent: true, opacity: 0.5, depthWrite: false }));
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.37;
      group.add(top);
    }
    group.visible = false;
    scn.add(group);
    return { group, top };
  }

  const wall = items.map((_, i) => makeScreen(showFrame, i));
  const heroStack = items.map((_, i) => makePlate(i + 1, i === 0));
  const steps = $$('.xstep__shot').map((el) => makeScreen(el, +el.dataset.screen));
  /* Les vraies vidéos des projets jouent sur leur écran quand l'étage est au centre ; chargées à ce moment-là seulement, muettes. */
  for (const s of steps) {
    if (!s.el.dataset.video || calm()) continue;
    const button = $(`[data-pause="${s.i}"]`);
    s.film = { url: s.el.dataset.video, el: null, map: null, held: false, button };
    button?.addEventListener('click', () => {
      s.film.held = !s.film.held;
      button.setAttribute('aria-pressed', String(s.film.held));
    });
  }
  function roll(s, near) {
    const f = s.film;
    if (!f) return;
    if (near && !f.el) {
      f.el = Object.assign(document.createElement('video'), { src: f.url, muted: true, loop: true, playsInline: true, preload: 'auto', className: 'home3d__film' });
      f.el.setAttribute('aria-hidden', 'true');
      f.el.setAttribute('playsinline', '');
      document.body.append(f.el);
      f.map = new THREE.VideoTexture(f.el);
      f.map.colorSpace = THREE.SRGBColorSpace;
      // Vidéos 16:9 sur un écran 16:10 : on rogne les côtés au lieu d'étirer l'image.
      f.map.repeat.set((8 / 5) / (16 / 9), 1);
      f.map.offset.set((1 - f.map.repeat.x) / 2, 0);
    }
    if (!f.el) return;
    const want = near && !f.held;
    if (want && f.el.paused) f.el.play().catch(() => {});
    else if (!want && !f.el.paused) f.el.pause();
    // Tant que la première image n'est pas décodée, l'écran garde la capture.
    const map = near && f.el.readyState >= 2 && f.el.videoWidth > 16 && f.el.currentTime > 0 ? f.map : texture(s.i);
    if (s.face.material.map !== map) { s.face.material.map = map; s.face.material.needsUpdate = true; }
    if (f.button) f.button.hidden = !near;
  }
  const plates = steps.map((s) => makePlate(s.i + 11));
  screens = [...wall, ...steps];
  const wire = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((steps.length + 1) * 3), 3)), wireMat);
  wire.frustumCulled = false;
  scn.add(wire);
  const packet = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  packet.scale.setScalar(1.15);
  scn.add(packet);
  const trail = Array.from({ length: 10 }, () => { const s = packet.clone(); s.material = packet.material.clone(); scn.add(s); return s; });

  /* La capture HTML reste en place (lien, lecteurs d'écran) et s'efface seulement quand son écran 3D est prêt. */
  const ready = (s, i) => texture(i, () => { s.face.material.map = texture(i); s.face.material.needsUpdate = true; s.ready = true; s.el.classList.add('is-3d'); });
  ready(wall[0], 0);
  const N = items.length;
  const wrap = (k) => ((k + N / 2) % N + N) % N - N / 2;
  let pos = 0; let goal = 0; let speed = 0; let held = null; let auto = !calm(); let turn = 5;
  scene = {
    show(i) { held = null; goal = Math.round(pos + wrap(i - pos)); if (calm()) { pos = goal; speed = 0; } },
    drag(dx) { held ??= pos; pos = held - Math.max(-1, Math.min(1, dx / (showFrame.offsetWidth * 0.8))); speed = 0; },
    hold() { auto = false; },
  };
  showFrame.parentElement.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') auto = false; });
  showFrame.parentElement.addEventListener('focusin', () => { auto = false; });

  /* Petites toiles posées dans la page (écran tactile seulement). */
  const slots = !flow ? [] : [[showFrame, wall, heroStack, 0.16, 0.95], ...steps.map((x, i) => [x.el, [x], [plates[i]], 0.14, 0.34])].map(([el, own, base, up, down]) => {
    const c = Object.assign(document.createElement('canvas'), { className: 'home3d__slot' });
    c.setAttribute('aria-hidden', 'true');
    el.append(c);
    return { el, own, base, up, down, c, g: c.getContext('2d') };
  });

  const applyTheme = () => {
    const T = THEMES[root.dataset.theme === 'light' ? 'light' : 'dark'];
    for (const k of ['c0', 'c1', 'c3']) { bgU[k].value.set(T[k]); if (!T.linear) bgU[k].value.convertLinearToSRGB(); }
    bgU.uVig.value = T.vig;
    dustMat.color.set(T.dust);
    dustMat.blending = T.linear ? THREE.AdditiveBlending : THREE.NormalBlending;
    dustMat.opacity = T.linear ? 0.5 : 0.25;
    dustMat.needsUpdate = true;
    plateMat.color.set(T.plate); plateMat.opacity = T.op;
    edgeMat.color.set(T.edge); wireMat.color.set(T.edge);
    frameMat.color.set(T.frame);
    for (const s of [packet, ...trail]) { s.material.blending = T.linear ? THREE.AdditiveBlending : THREE.NormalBlending; s.material.color.set(T.linear ? '#ffffff' : '#44474e'); s.material.needsUpdate = true; }
    for (const p of [...heroStack, ...plates]) if (p.top) p.top.material.color.set(T.edge);
  };
  new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  let width = 0;
  function size() {
    // Au doigt, la barre d'adresse change la hauteur à chaque geste : seule la largeur compte.
    if (flow && width === innerWidth) return;
    width = innerWidth;
    H = flow ? canvas.clientHeight || innerHeight : innerHeight;
    R.setPixelRatio(dprFor());
    R.setSize(innerWidth, H, false);
    cam.aspect = innerWidth / H;
    cam.updateProjectionMatrix();
    halfW = HALF_H * cam.aspect;
    bgU.uRes.value.set(innerWidth * R.getPixelRatio(), H * R.getPixelRatio());
  }
  addEventListener('resize', size);

  // Seule la souris incline la scène : au doigt, elle suivrait le défilement et ondulerait.
  let mx = 0; let my = 0;
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; } }, { passive: true });

  /* Ouverture : des points jaillissent en volume et composent le nom à sa place exacte, puis le vrai titre prend le relais. */
  let intro = null;
  async function makeIntro() {
    const h1 = $('.xhero__name');
    // Sur une connexion lente la scène arrive tard : on ne fait pas disparaître un nom déjà lu.
    if (!h1 || calm() || scrollY > 40 || performance.now() > 1800) return;
    root.classList.add('intro');
    const release = () => root.classList.remove('intro');
    setTimeout(release, 3600);
    await document.fonts.ready;
    const spans = $$('span', h1).filter((x) => x.parentElement === h1);
    const box = h1.getBoundingClientRect();
    const cv = Object.assign(document.createElement('canvas'), { width: Math.ceil(innerWidth), height: Math.ceil(box.height + 40) });
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.textBaseline = 'middle'; g.fillStyle = '#fff';
    for (const s of spans) {
      const st = getComputedStyle(s); const r = s.getBoundingClientRect();
      g.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
      if ('letterSpacing' in g) g.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing;
      g.fillText(s.textContent, r.left, r.top - box.top + 20 + r.height / 2);
    }
    const data = g.getImageData(0, 0, cv.width, cv.height).data;
    const gap = 2;
    const pts = [];
    for (let y = 0; y < cv.height; y += gap) for (let x = 0; x < cv.width; x += gap) if (data[(y * cv.width + x) * 4 + 3] > 120) pts.push(x, y + box.top - 20);
    const n = pts.length / 2;
    if (!n) return release();
    const to = new Float32Array(n * 3); const from = new Float32Array(n * 3); const seed = new Float32Array(n);
    const unit = (2 * HALF_H) / H;
    for (let i = 0; i < n; i++) {
      to.set([(pts[i * 2] - innerWidth / 2) * unit, -(pts[i * 2 + 1] - H / 2) * unit, 0], i * 3);
      const a = Math.random() * 6.283; const d = 4 + Math.random() * 14;
      from.set([Math.cos(a) * d, Math.sin(a) * d * 0.8, -18 + Math.random() * 30], i * 3);
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(to, 3));
    geo.setAttribute('aFrom', new THREE.BufferAttribute(from, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const U = { uIn: { value: 0 }, uOut: { value: 0 }, uSize: { value: 1 }, uTo: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color(root.dataset.theme === 'light' ? '#141416' : '#f2f3f6') } };
    const points = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, depthTest: false,
      vertexShader: `attribute vec3 aFrom; attribute float seed; uniform float uIn, uOut, uSize; uniform vec3 uTo; varying float vA;
        void main(){ float k = clamp(uIn*1.45 - seed*.45, 0., 1.); k = 1. - pow(1. - k, 3.);
          vec3 p = mix(aFrom, position, k);
          p.x += sin(k*3.14159) * sin(seed*61.) * 2.5; p.y += sin(k*3.14159) * cos(seed*47.) * 2.5;
          float o = clamp(uOut*1.6 - seed*.6, 0., 1.); o = o*o;
          p = mix(p, uTo + vec3(sin(seed*91.)*3.5, cos(seed*57.)*2.2, sin(seed*33.)*3.), o);
          vA = (1. - o) * (.35 + .65*k);
          vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * 22. / -mv.z; }`,
      fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ vec2 c = gl_PointCoord - .5; if (dot(c,c) > .25) discard; gl_FragColor = vec4(uCol, vA); }',
    }));
    points.frustumCulled = false;
    scn.add(points);
    intro = { points, U, t0: clock.getElapsedTime(), release };
  }

  const clock = new THREE.Clock();
  applyTheme();
  size();
  makeIntro();
  let hiddenTab = false;
  document.addEventListener('visibilitychange', () => { hiddenTab = document.hidden; });

  const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
  /** Pose un écran sur le rectangle de sa capture HTML ; loin du centre, il bascule et recule. `turnBy` : son rang dans le mur (0 = au centre). */
  function place(s, still, t, turnBy = 0) {
    const r = s.el.getBoundingClientRect();
    const on = r.bottom > -H * 0.5 && r.top < H * 1.5 && r.width > 0;
    const far = Math.abs(turnBy);
    s.group.visible = on && s.ready && far < 2.2;
    if (!on) return { on: false };
    if (!s.ready && far < 2.2) ready(s, s.i);
    const unit = (2 * HALF_H) / H;
    const cx = (r.left + r.width / 2 - innerWidth / 2) * unit;
    const cy = -(r.top + r.height / 2 - H / 2) * unit;
    const w = r.width * unit;
    const off = Math.max(-1.2, Math.min(1.2, (r.top + r.height / 2 - H * 0.5) / H));
    // Au doigt, la bascule est plus douce.
    const k = still ? 0 : smooth((Math.abs(off) - 0.08) / 0.8) * (flow ? 0.6 : 1);
    const side = cx > 0.5 ? -1 : 1;
    const near = Math.min(far, 1);
    s.group.position.set(cx + Math.sign(turnBy) * w * (mobile() ? near * 0.56 + Math.max(0, far - 1) * 0.2 : near * 0.33 + Math.max(0, far - 1) * 0.05), cy, -k * 5 - far * w * 0.24);
    s.group.scale.setScalar(w / 8.3);
    s.group.rotation.set(still ? 0 : Math.sign(off) * k * 0.55 - my * 0.12, (still ? 0 : side * (0.1 + k * 0.6) * (1 - near) + mx * 0.22 + (coarse ? Math.sin(t * 0.7 + s.i) * 0.05 : 0)) - Math.max(-1, Math.min(1, turnBy)) * 0.72, 0);
    s.face.material.color.setScalar(1 - near * 0.5);
    return { on: true, cx, cy, h: r.height * unit, w, off };
  }
  function placePlate(p, x, y, width, off, still, t, z = -1.5) {
    p.group.visible = true;
    p.group.position.set(x, y, z);
    p.group.scale.setScalar(width / 11.6);
    // Sur téléphone le plateau est plus plat : il ne doit pas déborder sur le texte placé dessous.
    const tilt = mobile() ? 0.27 - off * 0.06 : still ? 0.4 : 0.42 - off * 0.22;
    p.group.rotation.set(tilt, Math.PI / 4 + (still ? 0 : off * (mobile() ? 0.5 : 1.1) + Math.sin(t * 0.3) * 0.06 + mx * 0.25), 0);
  }

  /** Dessine chaque écran visible dans un coin de la toile WebGL, puis le recopie dans sa toile de page ; il reste ensuite le fond seul. */
  function drawSlots() {
    const all = [...screens, ...heroStack, ...plates];
    const seen = new Map(all.map((x) => [x, x.group.visible]));
    const dpr = R.getPixelRatio();
    dust.visible = false;
    if (intro) intro.points.visible = false;
    all.forEach((x) => { x.group.visible = false; });
    R.setScissorTest(true);
    for (const s of slots) {
      const r = s.el.getBoundingClientRect();
      const x = s.el === showFrame ? Math.max(0, r.left - r.width * 0.5) : Math.max(0, r.left - r.width * 0.1);
      const w = Math.round(Math.min(innerWidth, r.right + r.left - x) - x);
      const top = r.width * s.up; const h = Math.round(Math.min(H, r.height + top + r.width * s.down));
      if (r.top - top > H || r.top - top + h < 0 || !w) continue;
      if (s.w !== w || s.h !== h) {
        s.w = w; s.h = h;
        s.c.width = Math.round(w * dpr); s.c.height = Math.round(h * dpr);
        Object.assign(s.c.style, { width: `${w}px`, height: `${h}px`, left: `${x - r.left}px`, top: `${-top}px` });
      }
      const mine = [...s.own, ...s.base];
      mine.forEach((x2) => { x2.group.visible = seen.get(x2); });
      cam.setViewOffset(innerWidth, H, x, r.top - top, w, h);
      R.setViewport(0, H - h, w, h); R.setScissor(0, H - h, w, h);
      R.clear();
      R.render(scn, cam);
      s.g.clearRect(0, 0, s.c.width, s.c.height);
      s.g.drawImage(canvas, 0, 0, s.c.width, s.c.height, 0, 0, s.c.width, s.c.height);
      mine.forEach((x2) => { x2.group.visible = false; });
    }
    R.setScissorTest(false);
    R.setViewport(0, 0, innerWidth, H);
    cam.clearViewOffset();
    dust.visible = true;
    if (intro) intro.points.visible = true;
  }

  let before = 0;
  function frame() {
    requestAnimationFrame(frame);
    if (hiddenTab) return;
    const t = clock.getElapsedTime();
    const dt = Math.min(0.033, t - before);
    before = t;
    const still = calm();
    const unit = (2 * HALF_H) / H;

    // Le mur : un ressort à peine élastique ramène l'écran choisi au centre.
    if (held === null) {
      if (auto && !still && !intro && t > turn) { turn = t + 4.5; if (scrollY < H * 0.6) pick(neighbour(1), false); }
      for (let i = 0; i < 2; i++) { speed += ((goal - pos) * 85 - speed * 13.5) * (dt / 2); pos += speed * (dt / 2); }
      if (still) { pos = goal; speed = 0; }
    }
    let h = { on: false };
    wall.forEach((x, i) => { const at = place(x, still, t, wrap(i - pos)); if (at.on) h = at; });
    heroStack.forEach((p, i) => {
      // Téléphone : trois couches qui ne s'écartent pas, pour rester sous les vignettes sans toucher le texte.
      if (!h.on || (mobile() && i > 2)) { p.group.visible = false; return; }
      const open = still || mobile() ? 0 : smooth(scrollY / (innerHeight * 0.7));
      const full = showFrame.parentElement.offsetWidth * unit;
      placePlate(p, h.cx, h.cy - h.h / 2 - full * (mobile() ? 0.48 : 0.4) - i * full * (0.028 + 0.05 * open), full * (mobile() ? 0.66 : 0.74), h.off + i * 0.03 * open, still, t, -2 - i * 0.02);
      p.group.scale.multiplyScalar(1 - i * 0.012);
    });

    // La traversée : un plateau par étage, un fil qui les relie, la requête qui descend au rythme du défilement.
    const anchors = [];
    steps.forEach((s, i) => {
      const at = place(s, still, t);
      const p = plates[i];
      if (s.ready) roll(s, at.on && Math.abs(at.off) < 0.42);
      if (!at.on) { p.group.visible = false; const r = s.el.getBoundingClientRect(); anchors.push([(r.left + r.width / 2 - innerWidth / 2) * unit, -(r.top + r.height * 0.9 - H / 2) * unit]); return; }
      const y = at.cy - at.h / 2 - at.w * 0.07;
      placePlate(p, at.cx, y, at.w * (mobile() ? 0.9 : 1.18), at.off, still, t);
      p.top.material.opacity = 0.28 + 0.5 * (1 - Math.min(1, Math.abs(at.off) * 2));
      anchors.push([at.cx, y]);
    });
    const wp = wire.geometry.attributes.position;
    const top = h.on ? [h.cx, h.cy - h.h / 2] : [anchors[0]?.[0] ?? 0, HALF_H * 2];
    [top, ...anchors].forEach(([x, y], i) => wp.setXYZ(i, x, y, -1.5));
    wp.needsUpdate = true;
    // La requête se tient aux deux tiers de l'écran et glisse le long du fil.
    const aim = -HALF_H * 0.42;
    let px = null;
    for (let i = 0; i < anchors.length; i++) {
      const a = i ? anchors[i - 1] : top;
      const b = anchors[i];
      if (a[1] >= aim && b[1] <= aim) { const k = smooth((a[1] - aim) / Math.max(0.001, a[1] - b[1])); px = a[0] + (b[0] - a[0]) * k; break; }
    }
    // Sur une colonne étroite le fil et la requête traverseraient les paragraphes.
    wire.visible = !mobile() && !flow;
    packet.visible = px !== null && !still && !mobile() && !flow;
    trail.forEach((s) => { s.visible = packet.visible; });
    if (packet.visible) {
      const bob = Math.sin(t * 3) * 0.08;
      packet.position.set(px, aim + bob, -1.3);
      trail.forEach((s, i) => { s.position.set(px, aim + bob + (i + 1) * 0.2, -1.3); s.scale.setScalar(0.85 - i * 0.07); s.material.opacity = 0.45 - i * 0.042; });
    }

    if (intro) {
      const e = t - intro.t0;
      intro.U.uIn.value = smooth(e / 1.15);
      intro.U.uOut.value = smooth((e - 1.9) / 0.85);
      intro.U.uSize.value = R.getPixelRatio() * (mobile() ? 3.1 : 2.4);
      if (h.on) intro.U.uTo.value.set(h.cx, h.cy, 0);
      if (e > 1.8) intro.release();
      if (e > 2.95 || scrollY > (flow ? 24 : innerHeight * 0.5)) { intro.release(); scn.remove(intro.points); intro.points.geometry.dispose(); intro = null; }
    }
    bgU.uTime.value = still ? 0 : t;
    bgU.uMouse.value.set(mx, -my);
    dust.position.set(still ? 0 : -mx * 1.4, ((scrollY * unit * 0.25 + 17) % 34) - 17, 0);
    dust.rotation.y = still ? 0 : Math.sin(t * 0.05) * 0.12 + mx * 0.12;
    if (flow) drawSlots();
    R.clear();
    R.render(bgScene, bgCam);
    R.render(scn, cam);
  }
  frame();
}
