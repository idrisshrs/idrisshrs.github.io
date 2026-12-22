/* Accueil : texte qui se déchiffre, terminal du profil, puis une scène WebGL unique (fond en courbes de niveau, galerie de cartes,
   capture reconstituée en points). Tout le contenu existe déjà en HTML lisible : ce script n'ajoute que l'animation.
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
    lines.forEach((p, i) => setTimeout(() => decrypt(p, texts[i], texts[i].length > 40 ? 1100 : 600), calm() ? 0 : i * 700));
  }, { threshold: 0.35 }).observe(term);
});

/* ---------- Scène ---------- */
const rows = $$('.xrow[data-i]');
const card = $('.xcard');
const ringStage = $('[data-stage="ring"]');
const cloudStage = $('[data-stage="cloud"]');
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
  const still = $('.xstage__still', cloudStage);
  if (still && c.src) still.src = c.src;
  scene?.cloud.to(i);
}
rows.forEach((r) => {
  const pick = () => showCard(+r.dataset.i);
  r.addEventListener('pointerenter', pick);
  r.addEventListener('focus', pick);
});

let scene = null;
const wantsScene = items.length > 1 && ringStage && !navigator.connection?.saveData;
if (wantsScene) start().catch(() => { root.classList.remove('home3d'); scene = null; });
if (cloudStage && items.length) showCard(0);

async function start() {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'home3d__canvas' });
  canvas.setAttribute('aria-hidden', 'true');
  const THREE = await import('./three.module.min.js');
  const R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  document.body.prepend(canvas);
  root.classList.add('home3d');
  // iOS peut retirer la 3D quand on change d'application : l'image fixe réapparaît, puis la scène reprend d'elle-même.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); root.classList.remove('home3d'); });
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
  const dprFor = () => Math.max(1, Math.min(devicePixelRatio, mobile() ? 2.25 : 2, Math.sqrt((mobile() ? 2.6e6 : 3.6e6) / (innerWidth * H))));
  const maxAniso = R.capabilities.getMaxAnisotropy();
  R.setClearColor(0, 0);
  R.autoClear = false;

  const scn = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  cam.position.z = 22;
  const HALF_H = Math.tan((17.5 * Math.PI) / 180) * 22;
  let halfW = HALF_H;

  /* Couleurs : sombre = valeurs validées à l'écran, lues comme du linéaire (fond plus profond) ; clair = teintes exactes du thème. */
  const THEMES = {
    dark: { c0: '#050506', c1: '#101113', c2: '#202226', c3: '#8e939c', cl: '#cfd2d8', vig: 0.5, linear: true, add: true },
    light: { c0: '#f6f6f5', c1: '#f0f0ee', c2: '#e8e8e5', c3: '#dcdcd8', cl: '#2a2a30', vig: 0.05, linear: false, add: false },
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
  const dustMat = new THREE.PointsMaterial({ size: 0.09, transparent: true, opacity: 0.4, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  scn.add(dust);
  const cardBg = { value: new THREE.Color() };
  const cardEdge = { value: new THREE.Color() };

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
    cardBg.value.set(T.linear ? '#0c0c0e' : '#f6f6f5');
    cardEdge.value.set(T.linear ? '#e6e6e8' : '#3a3a40');
  }
  new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* Galerie de cartes : les captures réelles des projets */
  const N = items.length;
  const ring = new THREE.Group();
  scn.add(ring);
  const CARD_W = 5.6;
  const CARD_H = 3.5;
  const cardMat = (tex) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTex: { value: tex }, uDim: { value: 1 }, uAlpha: { value: 1 }, uShift: { value: 0 }, uBg: cardBg, uEdge: cardEdge },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D uTex; uniform float uDim, uAlpha, uShift; uniform vec3 uBg, uEdge; varying vec2 vUv;
    void main(){
      vec2 p = (vUv - .5) * vec2(1.6, 1.); vec2 q = abs(p) - vec2(.8, .5) + .035; float d = length(max(q, 0.)) - .035; if (d > 0.) discard;
      float r = texture2D(uTex, vUv + vec2(uShift, 0.)).r, g = texture2D(uTex, vUv).g, b = texture2D(uTex, vUv - vec2(uShift, 0.)).b;
      vec3 c = mix(uBg, vec3(r, g, b), uDim); c = mix(c, uEdge, smoothstep(-.006, 0., d) * .5);
      gl_FragColor = vec4(c, uAlpha);
      #include <colorspace_fragment>
    }`,
  });
  const loader = new THREE.TextureLoader();
  const cards = items.map((c, i) => {
    const tex = loader.load(c.src);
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
  const ringSpan = () => (innerWidth < 700 ? 8.4 : 12);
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
  /* Au repos, la capture s'affiche nette (image réelle en pleine définition) ; le nuage de points ne sert qu'à la transition entre deux projets. */
  const crispCache = new Map();
  const crisp = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), cardMat(null));
  crisp.position.z = 0.02;
  crisp.renderOrder = 5;
  crisp.visible = false;
  cloudObj.add(crisp);
  let settle = 0;
  const crispTex = (k) => {
    let tx = crispCache.get(k);
    if (!tx) {
      tx = loader.load(items[k].big ?? items[k].src, (t) => { t.userData.ok = true; });
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = maxAniso;
      crispCache.set(k, tx);
      if (crispCache.size > 4) {
        for (const [key, old] of crispCache) if (key !== k && key !== cloud.cur) { old.dispose(); crispCache.delete(key); break; }
      }
    }
    return tx;
  };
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
    o.t.s = key === 'ring' ? Math.min(ww / ringSpan(), wh / 3.9) : Math.min(ww / 8.8, wh / 5.6);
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
  /** Dessine le mur dans un coin de la toile WebGL et le recopie à sa place dans la page. */
  function drawWall() {
    const r = ringStage.getBoundingClientRect();
    const x = Math.max(0, Math.floor(r.left - r.width * 0.35));
    const w = Math.floor(Math.min(root.clientWidth, r.right + r.width * 0.35)) - x;
    const h = Math.round(Math.min(H, r.height));
    if (!ring.visible || r.bottom < 0 || r.top > innerHeight || w < 1) return;
    const dpr = R.getPixelRatio();
    const pw = Math.round(w * dpr); const ph = Math.round(h * dpr);
    if (slot.width !== pw || slot.height !== ph) { slot.width = pw; slot.height = ph; }
    Object.assign(slot.style, { width: `${w}px`, height: `${h}px`, left: `${x - r.left}px`, top: '0px' });
    const others = [dust, cloudObj].map((o) => [o, o.visible]);
    others.forEach(([o]) => { o.visible = false; });
    cam.setViewOffset(innerWidth, H, x, r.top, w, h);
    R.setScissorTest(true);
    R.setViewport(0, H - h, w, h); R.setScissor(0, H - h, w, h);
    R.clear();
    R.render(scn, cam);
    ink.clearRect(0, 0, pw, ph);
    ink.drawImage(canvas, 0, 0, pw, ph, 0, 0, pw, ph);
    R.setScissorTest(false);
    R.setViewport(0, 0, innerWidth, H);
    cam.clearViewOffset();
    others.forEach(([o, v]) => { o.visible = v; });
    ring.visible = false;
  }

  function frame() {
    requestAnimationFrame(frame);
    if (hiddenTab) return;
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
      u.uAlpha.value = placements.ring.g.a * (1 - Math.min(1, Math.max(0, (a - 1.3) / 0.9)));
      u.uDim.value = 1 - 0.5 * Math.min(a, 1);
      u.uShift.value += ((hovered === i && !still ? 0.004 : 0) - u.uShift.value) * 0.15;
      m.renderOrder = 10 - a;
    });
    ring.rotation.y = still ? 0 : mx * 0.22;
    ring.rotation.x = still ? 0 : -my * 0.1 + 0.04;
    cloudObj.rotation.y = still ? 0 : mx * 0.22;
    cloudObj.rotation.x = still ? 0 : -my * 0.12;
    if (PU.uMix.value < 1) PU.uMix.value = Math.min(1, PU.uMix.value + 1 / 100);
    PU.uTime.value = still ? 0 : t;
    let want = 0;
    if (cloud.cur >= 0 && PU.uMix.value >= 1) {
      const tx = crispTex(cloud.cur);
      if (tx.userData.ok) { crisp.material.uniforms.uTex.value = tx; want = 1; }
    }
    settle += (want - settle) * (still ? 1 : want ? 0.1 : 0.35);
    crisp.visible = settle > 0.01;
    crisp.material.uniforms.uAlpha.value = placements.cloud.g.a * settle;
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
    drawWall();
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
