/* Accueil : texte qui se déchiffre, terminal du profil, puis une scène WebGL unique (fond en courbes de niveau, galerie de cartes
   posée sur sa pile de plateaux, un plateau sous chaque grande réalisation, capture reconstituée en points). Tout le contenu existe déjà en HTML lisible : ce script n'ajoute que l'animation.
   Rien de 3D n'est chargé avec « Économiser les données », sans WebGL ou si la scène échoue : les images fixes restent. */
const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = () => root.dataset.motion === 'off';
const payload = JSON.parse(document.getElementById('home-data')?.textContent ?? 'null');

/* « Réalisations » ne doit pas dépasser à moitié en bas du premier écran : si le titre tombe sur le bord, la section commence juste après. */
const suite = document.getElementById('realisations');
let largeurCalee = 0;
function caler() {
  if (!suite || innerWidth === largeurCalee) return; // la hauteur change toute seule sur téléphone (barre d'adresse) : on ne bouge pas
  largeurCalee = innerWidth;
  suite.style.marginTop = '';
  const titre = suite.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(suite).paddingTop);
  if (titre < innerHeight && titre > innerHeight - 180) suite.style.marginTop = `${Math.ceil(innerHeight - titre) + 8}px`;
}
caler();
document.fonts?.ready.then(() => { largeurCalee = 0; caler(); });
addEventListener('resize', caler);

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
    lines.forEach((p, i) => setTimeout(() => decrypt(p, texts[i], texts[i].length > 40 ? 1100 : 600), calm() ? 0 : i * 700));
  }, { threshold: 0.35 }).observe(term);
});

/* ---------- Scène ---------- */
const rows = $$('.xrow[data-i]');
const card = $('.xcard');
const ringStage = $('[data-stage="ring"]');
const cloudStage = $('[data-stage="cloud"]');
const stillImg = cloudStage && $('.xstage__still', cloudStage);
const items = payload?.cards ?? [];
let current = -1;

function showCard(i) {
  if (!card || i === current || !items[i]) return;
  current = i;
  const c = items[i];
  rows.forEach((r, k) => r.toggleAttribute('data-on', k === i));
  $('.xcard__kind', card).textContent = c.kind;
  decrypt($('.xcard__title', card), c.title, 600);
  $('.xcard__text', card).textContent = c.does;
  $('.xcard__prov', card).textContent = c.prov;
  const open = $('.xcard__open', card);
  if (open) open.href = c.url;
  // Avec la 3D, l'image nette n'est changée qu'une fois les points en place : elle ne saute pas avant eux.
  if (scene) { cloudStage?.classList.remove('is-net'); scene.cloud.to(i); } else if (stillImg?.offsetParent && c.src) stillImg.src = c.big ?? c.src;
}
rows.forEach((r) => {
  const pick = () => showCard(+r.dataset.i);
  r.addEventListener('pointerenter', pick);
  r.addEventListener('focus', pick);
});

let scene = null;
const wantsScene = items.length > 1 && ringStage && !navigator.connection?.saveData;
// Sans 3D (refusée ou en échec) : l'image de secours s'affiche tout de suite, sans attendre.
const sans3d = () => { root.classList.remove('home3d'); root.classList.add('sans3d'); };
if (wantsScene) start().catch(() => { sans3d(); scene = null; }); else sans3d();
if (cloudStage && items.length) showCard(0);

async function start() {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'home3d__canvas' });
  canvas.setAttribute('aria-hidden', 'true');
  const THREE = await import('./three.module.min.js');
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  document.body.prepend(canvas);
  root.classList.add('home3d');
  // iOS peut retirer la 3D quand on change d'application : l'image fixe réapparaît, puis la scène reprend d'elle-même.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); sans3d(); });
  canvas.addEventListener('webglcontextrestored', () => root.classList.add('home3d'));

  const mobile = () => innerWidth < 900;
  const coarse = matchMedia('(pointer: coarse)').matches;
  let H = innerHeight;
  /* Le navigateur fait glisser la page avant que le script puisse suivre : un mur dessiné dans la toile fixe rebondit.
     Il est donc recopié dans une petite toile posée à sa place dans la page. La toile fixe garde le fond et l'index. */
  const slot = Object.assign(document.createElement('canvas'), { className: 'home3d__slot' });
  slot.setAttribute('aria-hidden', 'true');
  ringStage.prepend(slot);
  const ink = slot.getContext('2d');
  let slow = false;
  const dprFor = () => slow ? 1 : Math.max(1, Math.min(devicePixelRatio, mobile() ? 2.25 : 2, Math.sqrt((mobile() ? 2.6e6 : 3.6e6) / (innerWidth * H))));
  const maxAniso = R.capabilities.getMaxAnisotropy();
  R.setClearColor(0, 0);
  R.autoClear = false;
  R.toneMapping = THREE.ACESFilmicToneMapping;

  const scn = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  cam.position.z = 22;
  const HALF_H = Math.tan((17.5 * Math.PI) / 180) * 22;
  let halfW = HALF_H;

  /* Couleurs : sombre = valeurs validées à l'écran, lues comme du linéaire (fond plus profond) ; clair = teintes exactes du thème. */
  const THEMES = {
    dark: { c0: '#050506', c1: '#101113', c2: '#202226', c3: '#8e939c', cl: '#cfd2d8', vig: 0.5, linear: true, add: true, plate: '#8a93a4', edge: '#ffffff', op: 0.92 },
    light: { c0: '#f6f6f5', c1: '#f0f0ee', c2: '#e8e8e5', c3: '#dcdcd8', cl: '#2a2a30', vig: 0.05, linear: false, add: false, plate: '#e4e6ea', edge: '#3a3d44', op: 0.8 },
  };
  const bgU = { uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uMouse: { value: new THREE.Vector2() }, uScroll: { value: 0 }, uVig: { value: 0.5 }, uLine: { value: 0.14 }, c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, c3: { value: new THREE.Color() }, cl: { value: new THREE.Color() } };
  const bgScene = new THREE.Scene();
  const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform vec2 uRes, uMouse; uniform float uTime, uScroll, uVig, uLine; uniform vec3 c0, c1, c2, c3, cl;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0., a = .5; for(int i = 0; i < 5; i++){ v += a*n(p); p = p*2.03 + vec2(1.7, 9.2); a *= .5; } return v; }
    void main(){
      vec2 uv = gl_FragCoord.xy / uRes; float asp = uRes.x / uRes.y;
      vec2 p = (uv - .5) * vec2(asp, 1.) * 1.7; p.y += uScroll * .00022; float t = uTime * .035;
      vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t));
      vec2 r = vec2(fbm(p + 3.*q + vec2(1.7, 9.2) + t*1.5), fbm(p + 3.*q + vec2(8.3, 2.8) - t));
      float f = fbm(p + 3.*r + uMouse*.25);
      vec3 col = mix(c0, c1, smoothstep(.1, .62, f)); col = mix(col, c2, smoothstep(.45, .95, length(q)) * .6);
      float lv = f * 16.; float line = 1. - clamp(abs(fract(lv - .5) - .5) / fwidth(lv), 0., 1.);
      vec2 mu = uMouse + vec2(.5); float t2 = uTime * .12;
      float gm = exp(-pow(length((uv - mu) * vec2(asp, 1.)), 2.) * 4.5);
      float ga = exp(-pow(length((uv - vec2(.78 + .08*sin(t2), .42 + .1*cos(t2*.8))) * vec2(asp, 1.)), 2.) * 3.2);
      float gb = exp(-pow(length((uv - vec2(.12 + .06*cos(t2*.7), .85 + .05*sin(t2))) * vec2(asp, 1.)), 2.) * 5.);
      float glow = gm*.16 + ga*.2 + gb*.09;
      col = mix(col, c3, clamp(glow, 0., 1.) * .8);
      col = mix(col, cl, line * (uLine + gm*.16 + ga*.1));
      col *= 1. - uVig * length(uv - .5);
      gl_FragColor = vec4(col, 1.);
    }`,
  })));
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = [];
  for (let i = 0; i < 1500; i++) dustPos.push((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 38, -30 + Math.random() * 34);
  dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ size: 0.09, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  scn.add(dust);
  const cardBg = { value: new THREE.Color() };
  const cardEdge = { value: new THREE.Color() };

  /* Plateaux de métal : la pile sous le mur, et un plateau sous chaque grande réalisation. Validés par Idriss, ne pas les retirer. */
  const wallScene = new THREE.Scene();
  const deckScene = new THREE.Scene();
  // Reflets de studio dessinés (boîtes à lumière et bande basse) : ce sont eux qui donnent le métal.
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
  const studio = new THREE.PMREMGenerator(R).fromEquirectangular(env).texture;
  for (const sc of [wallScene, deckScene]) {
    sc.environment = studio;
    const key = new THREE.DirectionalLight('#ffffff', 1.3);
    key.position.set(5, 9, 12);
    sc.add(key);
  }
  const plateGeo = (() => {
    const s = new THREE.Shape(); const a = 4; const r = 0.6;
    s.moveTo(-a + r, -a); s.lineTo(a - r, -a); s.quadraticCurveTo(a, -a, a, -a + r); s.lineTo(a, a - r);
    s.quadraticCurveTo(a, a, a - r, a); s.lineTo(-a + r, a); s.quadraticCurveTo(-a, a, -a, a - r); s.lineTo(-a, -a + r); s.quadraticCurveTo(-a, -a, -a + r, -a);
    return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 6 }).rotateX(-Math.PI / 2);
  })();
  const plateEdges = new THREE.EdgesGeometry(plateGeo, 30);
  const plateMat = new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.3, clearcoat: 1, transparent: true, envMapIntensity: 1.8, emissive: '#10131a' });
  const edgeMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.75 });
  const circuit = (seed) => {
    const k = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
    const g = k.getContext('2d');
    g.scale(2, 2);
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
    const tx = new THREE.CanvasTexture(k);
    tx.anisotropy = maxAniso;
    return tx;
  };
  function makePlate(home, seed) {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(plateGeo, plateMat), new THREE.LineSegments(plateEdges, edgeMat));
    let top = null;
    if (seed) {
      top = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4), new THREE.MeshBasicMaterial({ map: circuit(seed), transparent: true, opacity: 0.5, depthWrite: false }));
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.37;
      group.add(top);
    }
    home.add(group);
    return { group, top };
  }
  const stack = Array.from({ length: 6 }, (_, i) => makePlate(wallScene, i === 0 ? 1 : 0));
  // Chaque plateau a, comme le mur, sa toile posée dans la page : il ne peut pas rebondir au défilement.
  const decks = $$('.vcase__link').map((host, i) => {
    const el = Object.assign(document.createElement('canvas'), { className: 'home3d__slot' });
    el.setAttribute('aria-hidden', 'true');
    host.prepend(el);
    return { host, shot: $('.vcase__shot', host), el, ink: el.getContext('2d'), plate: makePlate(deckScene, i + 11) };
  });

  let line = 0.1;
  function applyTheme() {
    const T = THEMES[root.dataset.theme === 'light' ? 'light' : 'dark'];
    for (const k of ['c0', 'c1', 'c2', 'c3', 'cl']) {
      bgU[k].value.set(T[k]);
      if (!T.linear) bgU[k].value.convertLinearToSRGB();
    }
    bgU.uVig.value = T.vig;
    line = T.linear ? 0.1 : 0.06;
    dustMat.color.set(T.cl);
    dustMat.blending = T.add ? THREE.AdditiveBlending : THREE.NormalBlending;
    dustMat.opacity = T.add ? 0.4 : 0.22;
    dustMat.needsUpdate = true;
    plateMat.color.set(T.plate); plateMat.opacity = T.op;
    edgeMat.color.set(T.edge);
    for (const p of [...stack, ...decks.map((d) => d.plate)]) p.top?.material.color.set(T.edge);
    cardBg.value.set(T.linear ? '#0c0c0e' : '#f6f6f5');
    cardEdge.value.set(T.linear ? '#e6e6e8' : '#3a3a40');
  }
  new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* Galerie de cartes : les captures réelles des projets */
  const N = items.length;
  const ring = new THREE.Group();
  wallScene.add(ring);
  const CARD_W = 5.6;
  const CARD_H = 3.5;
  const cardMat = (tex) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTex: { value: tex }, uDim: { value: 1 }, uAlpha: { value: 1 }, uShift: { value: 0 }, uBg: cardBg, uEdge: cardEdge },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D uTex; uniform float uDim, uAlpha, uShift; uniform vec3 uBg, uEdge; varying vec2 vUv;
    void main(){
      vec2 p = (vUv - .5) * vec2(1.6, 1.); vec2 q = abs(p) - vec2(.8, .5) + .035; float d = length(max(q, 0.)) - .035; if (d > 0.) discard;
      // Biais négatif : la carte lit un niveau plus fin de l'image, le texte des captures reste net.
      float r = texture2D(uTex, vUv + vec2(uShift, 0.), -.8).r, g = texture2D(uTex, vUv, -.8).g, b = texture2D(uTex, vUv - vec2(uShift, 0.), -.8).b;
      vec3 c = mix(uBg, vec3(r, g, b), uDim); c = mix(c, uEdge, smoothstep(-.006, 0., d) * .5);
      gl_FragColor = vec4(c, uAlpha);
      #include <colorspace_fragment>
    }`,
  });
  const loader = new THREE.TextureLoader();
  const cards = items.map((c, i) => {
    // Une carte dont l'image n'est pas arrivée reste invisible, au lieu d'un rectangle noir.
    const tex = loader.load(c.src, () => { mesh.userData.pret = true; });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), cardMat(tex));
    mesh.userData.i = i;
    ring.add(mesh);
    return mesh;
  });
  let pos = 0;
  let goal = 0;
  let lastUser = -99;
  let hovered = -1;
  // Largeur vue du mur, en unités de la scène : sur téléphone, moins de cartes mais plus grandes.
  const ringSpan = () => (innerWidth < 700 ? 8.4 : 11.2);
  const wrap = (k) => ((k + N / 2) % N + N) % N - N / 2;
  const ringTo = (i) => { goal = pos + wrap(i - pos); };
  const step = (d) => { goal = Math.round(goal) + d; lastUser = clock.getElapsedTime(); };

  /* Capture en grille de points : le projet se reconstitue pixel par pixel */
  const GX = 260;
  const GY = 162;
  const NPX = GX * GY;
  const PW = 8.4;
  const PH = PW / 1.6;
  const geo = new THREE.BufferGeometry();
  const aA = new Float32Array(NPX * 3); const aB = new Float32Array(NPX * 3);
  const cA = new Float32Array(NPX * 3); const cB = new Float32Array(NPX * 3);
  const aS = new Float32Array(NPX); const aR = new Float32Array(NPX * 3);
  for (let i = 0; i < NPX; i++) {
    const u = (i % GX) / (GX - 1);
    aS[i] = 0.55 * Math.random() + 0.45 * u;
    const a = Math.random() * 6.283; const z = Math.random() * 2 - 1; const r = Math.sqrt(1 - z * z);
    aR[i * 3] = r * Math.cos(a) * (0.5 + Math.random()); aR[i * 3 + 1] = r * Math.sin(a) * (0.5 + Math.random()); aR[i * 3 + 2] = z * 1.5;
  }
  for (const [name, arr, size] of [['position', new Float32Array(NPX * 3), 3], ['aA', aA, 3], ['aB', aB, 3], ['cA', cA, 3], ['cB', cB, 3], ['aS', aS, 1], ['aR', aR, 3]]) geo.setAttribute(name, new THREE.BufferAttribute(arr, size));
  const PU = { uMix: { value: 1 }, uTime: { value: 0 }, uWorld: { value: 0.036 }, uScale: { value: 1 }, uMouse: { value: new THREE.Vector2(9, 9) }, uPush: { value: 1 }, uAlpha: { value: 0 } };
  const pointMat = new THREE.ShaderMaterial({
    uniforms: PU, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aA; attribute vec3 aB; attribute vec3 cA; attribute vec3 cB; attribute float aS; attribute vec3 aR; uniform float uMix, uTime, uWorld, uScale, uPush; uniform vec2 uMouse; varying vec3 vC;
    void main(){
      float t = clamp(uMix*1.8 - aS*.8, 0., 1.); t = t*t*(3. - 2.*t); vec3 p = mix(aA, aB, t);
      p += aR * sin(t*3.14159) * 3.2; p.z += sin(uTime*.9 + p.x*1.4 + p.y*1.1) * .05;
      vec2 d = p.xy - uMouse; float m = exp(-dot(d, d) * 1.6); p.xy += normalize(d + vec2(1e-4)) * m * .45 * uPush; p.z += m * 1.1 * uPush;
      vC = mix(cA, cB, t); vec4 mv = modelViewMatrix * vec4(p, 1.); gl_PointSize = uWorld * uScale / -mv.z; gl_Position = projectionMatrix * mv;
    }`,
    fragmentShader: 'uniform float uAlpha; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * 1.04 + .03, uAlpha); }',
  });
  const cloudObj = new THREE.Points(geo, pointMat);
  cloudObj.frustumCulled = false;
  scn.add(cloudObj);
  /* Au repos, la vraie image de la page s'affiche en pleine définition ; les points ne servent qu'à passer d'un projet à l'autre. */
  let settle = 0;
  function showStill() {
    const k = cloud.cur;
    if (stillImg.dataset.k === String(k)) { if (stillImg.dataset.ok) cloudStage.classList.add('is-net'); return; }
    // Chargée tout de suite : prête avant qu'on arrive à la liste.
    stillImg.loading = 'eager';
    stillImg.dataset.k = k;
    delete stillImg.dataset.ok;
    stillImg.src = items[k].big ?? items[k].src;
    stillImg.decode().then(() => { if (stillImg.dataset.k === String(k)) stillImg.dataset.ok = '1'; }, () => {});
  }
  const cloud = {
    cur: -1, want: 0, data: null, loading: null,
    load() {
      this.loading ??= Promise.all(items.map((c) => new Promise((ok) => {
        const im = new Image();
        im.onload = () => {
          const cv = Object.assign(document.createElement('canvas'), { width: GX, height: GY });
          const cx = cv.getContext('2d', { willReadFrequently: true });
          cx.drawImage(im, 0, 0, GX, GY);
          ok(cx.getImageData(0, 0, GX, GY).data);
        };
        im.onerror = () => ok(null);
        im.src = c.src;
      }))).then((d) => { this.data = d; this.to(this.want); });
    },
    fill(k, P, C) {
      const d = this.data[k];
      if (!d) return false;
      for (let i = 0; i < NPX; i++) {
        const r = d[i * 4] / 255; const g = d[i * 4 + 1] / 255; const b = d[i * 4 + 2] / 255;
        const L = 0.3 * r + 0.59 * g + 0.11 * b;
        P[i * 3] = ((i % GX) / (GX - 1) - 0.5) * PW; P[i * 3 + 1] = (0.5 - Math.floor(i / GX) / (GY - 1)) * PH; P[i * 3 + 2] = (L - 0.45) * 0.55;
        C[i * 3] = r; C[i * 3 + 1] = g; C[i * 3 + 2] = b;
      }
      return true;
    },
    bake() {
      for (let i = 0; i < NPX; i++) {
        let t = Math.min(1, Math.max(0, PU.uMix.value * 1.8 - aS[i] * 0.8)); t = t * t * (3 - 2 * t);
        for (let c = 0; c < 3; c++) { aA[i * 3 + c] += (aB[i * 3 + c] - aA[i * 3 + c]) * t; cA[i * 3 + c] += (cB[i * 3 + c] - cA[i * 3 + c]) * t; }
      }
    },
    flush() { for (const n of ['aA', 'aB', 'cA', 'cB']) geo.attributes[n].needsUpdate = true; },
    to(k) {
      this.want = k;
      if (!this.data) { if (cloudStage && !mobile()) this.load(); return; }
      if (k === this.cur || !this.data[k]) return;
      if (this.cur < 0 || calm()) { this.fill(k, aB, cB); this.fill(k, aA, cA); PU.uMix.value = 1; } else { this.bake(); this.fill(k, aB, cB); PU.uMix.value = 0; }
      this.cur = k;
      this.flush();
    },
  };
  scene = { cloud };
  if (cloudStage && !mobile()) cloud.load();

  /* Placement : la scène suit les emplacements (data-stage) de la page */
  const placements = {
    ring: { obj: ring, ids: ['ring'], g: { x: 0, y: 0, s: 1, a: 0 }, t: { x: 0, y: 0, s: 1, a: 0 } },
    cloud: { obj: cloudObj, ids: ['cloud'], g: { x: 0, y: 0, s: 1, a: 0 }, t: { x: 0, y: 0, s: 1, a: 0 } },
  };
  const stages = $$('[data-stage]');
  /* Téléphone : le fond est calculé à part, moins finement et une image sur deux. Le mur garde toute sa netteté sans vider la batterie. */
  const back = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const sheet = new THREE.Scene();
  sheet.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: back.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 u; void main(){ gl_FragColor = vec4(texture2D(t, u).rgb, 1.); }',
  })));
  let stale = true;
  let width = 0;
  function size() {
    // Au doigt, la barre d'adresse change la hauteur à chaque geste : seule la largeur compte.
    if (coarse && width === innerWidth) return;
    width = innerWidth;
    H = coarse ? canvas.clientHeight || innerHeight : innerHeight;
    R.setPixelRatio(dprFor());
    R.setSize(innerWidth, H, false);
    cam.aspect = innerWidth / H;
    cam.updateProjectionMatrix();
    halfW = HALF_H * cam.aspect;
    const soft = mobile() ? 1.25 : R.getPixelRatio();
    bgU.uRes.value.set(innerWidth * soft, H * soft);
    if (mobile()) back.setSize(Math.round(innerWidth * soft), Math.round(H * soft));
    stale = true;
  }
  addEventListener('resize', size);
  function place(key, o) {
    const W = innerWidth;
    let best = null; let bestArea = 0;
    for (const el of stages) {
      if (!o.ids.includes(el.dataset.stage)) continue;
      const r = el.getBoundingClientRect();
      const area = Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0)) * r.width;
      if (area > bestArea) { bestArea = area; best = [el, r]; }
    }
    if (!best || bestArea < 30000) { o.t.a = 0; return; }
    const [el, r] = best;
    const cap = key === 'ring' ? +(el.dataset.cap ?? 0) : 0;
    const ww = (r.width / W) * 2 * halfW;
    const wh = ((r.height - cap) / H) * 2 * HALF_H;
    o.t.x = ((r.left + r.width / 2) / W - 0.5) * 2 * halfW;
    o.t.y = -((r.top + (r.height - cap) / 2) / H - 0.5) * 2 * HALF_H;
    o.t.s = key === 'ring' ? Math.min(ww / ringSpan(), wh / (mobile() ? 5.1 : 7.6)) : Math.min(ww / PW, wh / PH);
    if (key === 'ring') o.t.y += o.t.s * (mobile() ? 0.6 : 1.35);
    o.t.a = 1;
  }

  /* Interaction */
  let mx = 0; let my = 0;
  const ndc = new THREE.Vector2(9, 9);
  const aim = (e) => ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / H) * 2 + 1);
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; aim(e); }, { passive: true });
  const ray = new THREE.Raycaster();
  const front = () => ((Math.round(pos) % N) + N) % N;
  addEventListener('click', (e) => {
    if (placements.ring.g.a < 0.5 || !ringStage) return;
    if (e.detail) aim(e);
    const r = ringStage.getBoundingClientRect();
    const x = (ndc.x + 1) / 2 * innerWidth; const y = (1 - ndc.y) / 2 * H;
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObjects(cards)[0];
    if (!hit) return;
    const i = hit.object.userData.i;
    if (i === front()) { location.href = items[i].url; return; }
    ringTo(i);
    lastUser = clock.getElapsedTime();
  });
  const capTitle = $('[data-ring-title]');
  const capOpen = $('[data-ring-open]');
  const capNum = $('[data-ring-n]');
  let shown = -1;
  const setCaption = (i) => {
    if (i === shown) return;
    shown = i;
    if (capNum) capNum.textContent = String(i + 1).padStart(2, '0');
    if (capTitle) decrypt(capTitle, items[i].title, 500);
    if (capOpen) capOpen.href = items[i].url;
  };
  /* Au doigt : le mur suit le geste, puis se pose sans rebond sur le projet le plus proche. */
  let hold = null;
  ringStage.addEventListener('touchstart', (e) => { const p = e.touches[0]; hold = { x: p.clientX, y: p.clientY, from: pos, last: p.clientX, at: performance.now(), v: 0, side: false }; }, { passive: true });
  ringStage.addEventListener('touchmove', (e) => {
    if (!hold) return;
    const p = e.touches[0]; const dx = p.clientX - hold.x;
    if (!hold.side) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(p.clientY - hold.y) * 1.2) return;
      hold.side = true;
    }
    const now = performance.now();
    hold.v = hold.v * 0.6 + ((p.clientX - hold.last) / Math.max(8, now - hold.at)) * 0.4;
    hold.last = p.clientX; hold.at = now;
    pos = goal = hold.from - dx / (ringStage.offsetWidth * 4.3 / ringSpan());
    lastUser = clock.getElapsedTime();
  }, { passive: true });
  const drop = () => {
    if (hold?.side) {
      const moved = pos - hold.from;
      // Un petit geste vif suffit pour passer au projet suivant.
      goal = Math.round(pos - (performance.now() - hold.at < 80 ? hold.v * 0.3 : 0));
      if (goal === Math.round(hold.from) && Math.abs(moved) > 0.2) goal += Math.sign(moved);
      lastUser = clock.getElapsedTime();
    }
    hold = null;
  };
  ringStage.addEventListener('touchend', drop, { passive: true });
  ringStage.addEventListener('touchcancel', drop, { passive: true });
  $('[data-ring-prev]')?.addEventListener('click', () => step(-1));
  $('[data-ring-next]')?.addEventListener('click', () => step(1));

  /* Boucle */
  const clock = new THREE.Clock();
  applyTheme();
  size();
  let hiddenTab = false;
  document.addEventListener('visibilitychange', () => { hiddenTab = document.hidden; });
  /** Dessine une scène dans un coin de la toile WebGL et la recopie à sa place dans la page (x, y, w, h en pixels d'écran ; r = bloc hôte). */
  function paint(el, ctx, what, r, x, y, w, h) {
    const dpr = R.getPixelRatio();
    const pw = Math.round(w * dpr); const ph = Math.round(h * dpr);
    if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; }
    Object.assign(el.style, { width: `${w}px`, height: `${h}px`, left: `${x - r.left}px`, top: `${y - r.top}px` });
    cam.setViewOffset(innerWidth, H, x, y, w, h);
    R.setScissorTest(true);
    R.setViewport(0, H - h, w, h); R.setScissor(0, H - h, w, h);
    R.clear();
    R.render(what, cam);
    ctx.clearRect(0, 0, pw, ph);
    ctx.drawImage(canvas, 0, 0, pw, ph, 0, 0, pw, ph);
    R.setScissorTest(false);
    R.setViewport(0, 0, innerWidth, H);
    cam.clearViewOffset();
  }
  function drawWall() {
    const r = ringStage.getBoundingClientRect();
    const x = Math.max(0, Math.floor(r.left - r.width * 0.35));
    const w = Math.floor(Math.min(root.clientWidth, r.right + r.width * 0.35)) - x;
    if (!ring.visible || r.bottom < 0 || r.top > innerHeight || w < 1) return;
    paint(slot, ink, wallScene, r, x, r.top, w, Math.round(Math.min(H, r.height)));
  }
  function setPlate(p, x, y, z, width, tilt, turn) {
    // Plus loin que la page : on compense la perspective pour rester sous le bon bloc.
    const deep = (22 - z) / 22;
    p.group.position.set(x * deep, y * deep, z);
    p.group.scale.setScalar((width * deep) / 11.6);
    p.group.rotation.set(tilt, Math.PI / 4 + turn, 0);
  }
  /** La pile sous le mur s'écarte un peu quand on commence à descendre. */
  function placeStack(t, still) {
    const g = placements.ring.g;
    const small = mobile();
    const open = still || small ? 0 : Math.min(1, scrollY / (H * 0.6));
    const width = g.s * (small ? 6.2 : 8.2);
    const turn = still ? 0 : Math.sin(t * 0.3) * 0.06 + mx * 0.25;
    stack.forEach((p, i) => {
      p.group.visible = i < (small ? 3 : innerWidth < 1101 ? 4 : 6);
      setPlate(p, g.x, g.y - g.s * ((small ? 1.72 : 2.2) + i * (small ? 0.2 : 0.3 + 0.1 * open)), -2 - i * 0.02, width * (1 - i * 0.012), small ? 0.24 : 0.33, turn + i * 0.035 * open);
    });
  }
  function drawDecks(t, still) {
    const unit = (2 * HALF_H) / H;
    for (const d of decks) {
      const r = d.host.getBoundingClientRect();
      if (r.bottom < -40 || r.top > innerHeight + 40 || !r.width) continue;
      const b = d.shot.getBoundingClientRect();
      const small = mobile();
      const off = still ? 0 : Math.max(-1, Math.min(1, (b.top + b.height / 2 - H / 2) / H));
      const w = b.width * unit;
      for (const o of decks) o.plate.group.visible = o === d;
      setPlate(d.plate, (b.left + b.width / 2 - innerWidth / 2) * unit, -(b.bottom - H / 2) * unit - w * 0.045, -1.5, w * (small ? 1.04 : 1.12), 0.31 - off * 0.08, off * 0.7 + (still ? 0 : Math.sin(t * 0.3) * 0.05 + mx * 0.2));
      d.plate.top.material.opacity = 0.3 + 0.45 * (1 - Math.min(1, Math.abs(off) * 1.6));
      const side = b.width * 0.12;
      const x = Math.max(0, Math.floor(b.left - side));
      const y = Math.round(b.bottom - b.width * 0.2);
      paint(d.el, d.ink, deckScene, r, x, y, Math.floor(Math.min(root.clientWidth, b.right + side)) - x, Math.min(H, Math.round(r.bottom - y + 70)));
    }
  }

  let turn = 0; let last = 0; let pace = 16;
  function frame(now) {
    requestAnimationFrame(frame);
    if (hiddenTab) return;
    // Ordinateur sans carte graphique : moins de points et une image sur deux, pour que la page reste facile à faire défiler.
    if (now && last && now - last < 1000) pace += (now - last - pace) * 0.05;
    last = now;
    if (!slow && ++turn > 60 && pace > 48) { slow = true; width = 0; size(); }
    if (slow && ++turn % 2) return;
    const t = clock.getElapsedTime();
    const still = calm();
    for (const key in placements) {
      const o = placements[key];
      place(key, o);
      // Position exacte à chaque image ; seule l'apparition reste progressive.
      for (const p of ['x', 'y', 's', 'a']) o.g[p] += (o.t[p] - o.g[p]) * (still || p !== 'a' ? 1 : 0.07);
      o.obj.position.set(o.g.x, o.g.y, 0);
      o.obj.scale.setScalar(o.g.s);
      o.obj.visible = o.g.a > 0.01;
    }
    if (!still && t - lastUser > 6 && t > 3.2 && Math.floor(t / 4) !== ring.userData.n) { ring.userData.n = Math.floor(t / 4); goal = Math.round(goal) + 1; }
    pos += (goal - pos) * (still ? 1 : 0.07);
    setCaption(front());
    ray.setFromCamera(ndc, cam);
    const hit = placements.ring.g.a > 0.5 ? ray.intersectObjects(cards)[0] : null;
    hovered = hit ? hit.object.userData.i : -1;
    cards.forEach((m, i) => {
      const k = wrap(i - pos); const a = Math.abs(k);
      m.position.set(Math.sign(k) * (a < 1 ? a * 4.3 : 4.3 + (a - 1) * 1.7), 0, -a * 1.7);
      m.rotation.y = -Math.max(-1, Math.min(1, k)) * 0.72;
      m.scale.setScalar(1 - Math.min(a, 1.4) * 0.05);
      const u = m.material.uniforms;
      u.uAlpha.value = (m.userData.pret ? placements.ring.g.a : 0) * (1 - Math.min(1, Math.max(0, (a - 1.3) / 0.9)));
      u.uDim.value = 1 - 0.5 * Math.min(a, 1);
      u.uShift.value += ((hovered === i && !still ? 0.004 : 0) - u.uShift.value) * 0.15;
      m.renderOrder = 10 - a;
    });
    ring.rotation.y = still ? 0 : mx * 0.22;
    ring.rotation.x = still ? 0 : -my * 0.1 + 0.04;
    cloudObj.rotation.y = still ? 0 : mx * 0.22 * (1 - settle);
    cloudObj.rotation.x = still ? 0 : -my * 0.12 * (1 - settle);
    if (PU.uMix.value < 1) PU.uMix.value = Math.min(1, PU.uMix.value + 1 / 100);
    PU.uTime.value = still ? 0 : t;
    if (stillImg && cloud.cur >= 0 && PU.uMix.value >= 1) showStill();
    const want = cloudStage?.classList.contains('is-net') ? 1 : 0;
    settle += (want - settle) * (still ? 1 : want ? 0.1 : 0.35);
    PU.uAlpha.value = placements.cloud.g.a * (1 - settle);
    PU.uScale.value = R.getPixelRatio() * H / (2 * Math.tan((17.5 * Math.PI) / 180)) * placements.cloud.g.s;
    PU.uWorld.value = PW / GX * 1.12;
    PU.uPush.value = still ? 0 : 1;
    const s = Math.max(0.001, placements.cloud.g.s);
    PU.uMouse.value.set((ndc.x * halfW - placements.cloud.g.x) / s, (ndc.y * HALF_H - placements.cloud.g.y) / s);
    bgU.uTime.value = still ? 0 : t;
    bgU.uScroll.value = scrollY;
    bgU.uMouse.value.set(mx, -my);
    dust.rotation.y = still ? 0 : t * 0.012 + mx * 0.12;
    dust.position.set(still ? 0 : -mx * 1.2, scrollY * 0.006, 0);
    placeStack(t, still);
    drawWall();
    drawDecks(t, still);
    // Les lignes s'effacent un peu dès qu'on lit : elles ne gênent plus le texte.
    bgU.uLine.value = line * (1 - (mobile() ? 0.6 : 0.35) * Math.min(1, scrollY / (H * 0.7)));
    if (mobile()) {
      if (stale) { R.setRenderTarget(back); R.render(bgScene, bgCam); R.setRenderTarget(null); }
      stale = !stale;
    }
    R.clear();
    R.render(mobile() ? sheet : bgScene, bgCam);
    R.render(scn, cam);
  }
  frame();
}
