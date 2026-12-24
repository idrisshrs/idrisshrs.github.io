/* Visite 3D facultative : une galerie en arc où les vraies captures sont les œuvres exposées.
   Rien n'est chargé (ni three.js ni textures) avant « Lancer la visite ». Le rendu s'arrête dès que plus rien ne bouge.
   Mise en scène unique : l’arc guidé des stations, avec mur courbe, anneaux de plafond, poussière et plaques de socle.
   Les couleurs viennent des variables --dk-* de la palette en cours : changer de palette relance la scène. */
const root = document.documentElement;
const tour = document.querySelector('[data-tour]');
const payload = JSON.parse(document.getElementById('tour-data')?.textContent ?? '{}');
const data = payload.stations ?? [];
const chapters = payload.chapters ?? [];
// Chaque station sait à quel chapitre elle appartient : la scène espace les chapitres et change leur teinte.
data.forEach((s) => { s.chapterIndex = Math.max(0, chapters.findIndex((c) => c.id === s.chapter)); });

if (tour && data.length) setup();

function setup() {
  const q = (sel) => tour.querySelector(sel);
  const startPane = q('.tour__start');
  const startButton = q('[data-tour-start]');
  const status = q('.tour__status');
  const view = q('.tour__view');
  const caption = { theme: q('[data-tour-theme]'), title: q('[data-tour-title]'), lead: q('[data-tour-lead]'), prov: q('[data-tour-prov]'), open: q('[data-tour-open]'), bar: q('[data-tour-bar]') };
  const stationButtons = [...tour.querySelectorAll('[data-station]')];
  const chapterButtons = [...tour.querySelectorAll('[data-chapter]')];
  const fromHash = () => data.findIndex((s) => `#${s.id}` === location.hash);
  let THREE = null;
  let scene = null;
  let index = Math.max(0, fromHash());
  let busy = false;

  function say(text) { status.textContent = text; }

  function select(next, { announce = true } = {}) {
    index = Math.max(0, Math.min(data.length - 1, next));
    const s = data[index];
    const chapter = chapters[s.chapterIndex];
    caption.theme.textContent = `${tour.dataset.chapterWord ?? 'Chapitre'} ${s.chapterIndex + 1} · ${chapter?.title ?? ''} · ${s.date}`;
    caption.title.textContent = s.title;
    caption.lead.textContent = s.lead;
    const note = s.prov || s.credit || '';
    if (caption.prov) { caption.prov.textContent = note; caption.prov.hidden = !note; }
    caption.open.href = s.url;
    caption.bar?.style.setProperty('--p', String((index + 1) / data.length));
    chapterButtons.forEach((b) => b.setAttribute('aria-current', String(b.dataset.chapter === s.chapter)));
    // Seules les stations du chapitre courant restent dans la barre : la liste reste courte et lisible.
    stationButtons.forEach((b, i) => { b.closest('li').hidden = data[i].chapter !== s.chapter; });
    stationButtons.forEach((b, i) => {
      if (i === index) {
        b.setAttribute('aria-current', 'true');
        // Fait défiler la barre des stations sans déplacer la page.
        const bar = b.closest('ul');
        bar.scrollTo({ left: b.offsetLeft - bar.offsetLeft - (bar.clientWidth - b.clientWidth) / 2 });
      } else b.removeAttribute('aria-current');
    });
    if (announce) scene?.go(index);
  }

  function leave(message) {
    scene?.dispose();
    scene = null;
    view.hidden = true;
    startPane.hidden = false;
    say(message ?? '');
    startButton.focus({ preventScroll: true });
  }

  function build() {
    scene = createScene(THREE, q('[data-tour-canvas]'), view, {
      onPick: (i) => (i === index ? caption.open.click() : select(i)),
      onSwipe: (step) => select(index + step),
      onLost: () => leave(tour.dataset.lost),
    });
    select(index, { announce: false });
    scene.go(index, true);
  }
  /** Palette changée : la scène est reconstruite, la station active est conservée. */
  function rebuild() {
    if (!scene) return;
    scene.dispose();
    build();
  }

  async function start() {
    if (busy || scene) return;
    busy = true;
    say(tour.dataset.load);
    try {
      THREE ??= await import('./three.module.min.js');
      view.hidden = false;
      build();
      startPane.hidden = true;
      say('');
      tour.scrollIntoView({ block: matchMedia('(max-height: 520px)').matches ? 'start' : 'nearest', behavior: root.dataset.motion === 'on' ? 'smooth' : 'auto' });
      q('[data-tour-canvas]').focus({ preventScroll: true });
    } catch (error) {
      console.warn(error);
      scene?.dispose();
      scene = null;
      leave(tour.dataset.unsupported);
      // Sans WebGL, relancer ne servirait à rien : seule la liste reste proposée.
      startButton.hidden = true;
      tour.classList.add('is-static');
    }
    busy = false;
  }

  startButton.addEventListener('click', start);
  q('[data-tour-exit]').addEventListener('click', () => leave());
  q('[data-tour-prev]').addEventListener('click', () => select(index - 1));
  q('[data-tour-next]').addEventListener('click', () => select(index + 1));
  stationButtons.forEach((b, i) => b.addEventListener('click', () => select(i)));
  chapterButtons.forEach((b) => b.addEventListener('click', () => select(Number(b.dataset.chapterFirst))));
  view.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (step) { e.preventDefault(); select(index + step); }
    else if (e.key === 'Escape') leave();
    else if (e.key === 'Enter' && e.target.matches('canvas')) caption.open.click();
  });
  addEventListener('hashchange', () => { const i = fromHash(); if (i >= 0 && scene) select(i); });
  new MutationObserver(rebuild).observe(root, { attributes: true, attributeFilter: ['data-palette'] });
  if (fromHash() >= 0) start();
}

/* Réglages de la mise en scène : arc de stations, caméra guidée, œuvre principale et deux voisines inclinées. */
const look = { radius: 15, step: 0.36, chapterGap: 0.28, fov: 42, eye: 0.12, minDistance: 7, travel: 3, lead: 0.08, main: [5.3, 3.3], side: [2.8, 1.85], sides: [{ x: -3.1, y: 0.9, z: -1.1, turn: 0.4 }, { x: 3.1, y: -0.5, z: -1, turn: -0.4 }] };

const hexToRgb = (hex) => { const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (hex, alpha) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${alpha})`; };
const mix = (a, b, t) => { const x = hexToRgb(a), y = hexToRgb(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };

function createScene(THREE, canvas, view, { onPick, onSwipe, onLost }) {
  const STEP = look.step;
  const RADIUS = look.radius;
  const css = getComputedStyle(root);
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  const C = {
    bg: v('--dk-bg', '#101114'), bg2: v('--dk-bg-2', '#16171b'), surface: v('--dk-surface', '#202228'), surface2: v('--dk-surface-2', '#262930'),
    text: v('--dk-text', '#ecebe8'), text2: v('--dk-text-2', '#b9bbc2'), text3: v('--dk-text-3', '#9a9da7'), accent: v('--dk-accent', '#638bff'), accent2: v('--dk-accent-2', '#9ab0ff'),
    line: v('--dk-line', '#3a3d46'),
  };
  const FONT = v('--font-display', 'sans-serif');
  const MONO = v('--font-mono', 'monospace');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  scene.fog = new THREE.Fog(C.bg, 9, 24);
  const camera = new THREE.PerspectiveCamera(look.fov, 1, 0.1, 90);
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  let disposed = false;
  let frame = 0;
  let target = 0;
  let angle = 0;
  let distance = look.minDistance;
  const pointer = { x: 0, y: 0 };
  const moving = () => root.dataset.motion === 'on';
  /** Pièces dont la teinte suit le focus : l'œuvre active est lumineuse, les voisines en retrait. */
  const tinted = [];

  function texture(draw, width, height) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    draw(c.getContext('2d'), width, height);
    const t = keep(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    return t;
  }
  function plane(map, width, height, { opacity = 1, additive = false } = {}) {
    const material = keep(new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: !additive && opacity === 1, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    return new THREE.Mesh(keep(new THREE.PlaneGeometry(width, height)), material);
  }
  const roundRect = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const tint = (mesh, group, base = 0xffffff) => { mesh.material.color.set(base); tinted.push({ material: mesh.material, base: mesh.material.color.clone(), group }); };

  const glowTexture = (color) => texture((g, w) => {
    const gradient = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, w, w);
  }, 256, 256);
  const glows = [glowTexture(rgba(C.accent, 0.22)), glowTexture(rgba(C.accent2, 0.17))];
  // Une teinte par chapitre : de l'accent vers l'accent secondaire, pour que le changement de chapitre se voie.
  const hueOf = (k) => mix(C.accent, C.accent2, chapters.length > 1 ? k / (chapters.length - 1) : 0);
  const chapterGlows = chapters.map((_, k) => glowTexture(rgba(hueOf(k), 0.24)));

  /* Une capture dans sa fenêtre (ou son téléphone) ; le bord et la barre sont du décor, l'image est intacte. */
  function screen(image, { label, phone, credit }) {
    const width = phone ? 520 : 1400;
    const bar = phone || !label ? 0 : 64;
    const pad = phone ? 18 : 2;
    const imageWidth = width - pad * 2;
    const imageHeight = Math.round((imageWidth * image.naturalHeight) / image.naturalWidth);
    const foot = credit ? 48 : 0;
    const height = imageHeight + bar + pad * 2 + foot;
    const map = texture((g) => {
      roundRect(g, 0, 0, width, height, phone ? 70 : 28);
      g.fillStyle = C.surface;
      g.fill();
      g.save();
      roundRect(g, pad, pad + bar, imageWidth, imageHeight, phone ? 54 : [0, 0, 26, 26]);
      g.clip();
      g.drawImage(image, pad, pad + bar, imageWidth, imageHeight);
      g.restore();
      if (bar) {
        g.fillStyle = mix(C.surface2, C.text3, 0.35);
        for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(36 + i * 34, bar / 2, 10, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = C.text2;
        g.font = `500 28px ${MONO}`;
        g.textBaseline = 'middle';
        g.fillText(label, 150, bar / 2 + 2);
      }
      if (credit) {
        g.fillStyle = C.text2;
        g.font = `500 26px ${MONO}`;
        g.textBaseline = 'middle';
        g.fillText(credit, 26, height - foot / 2 - 2);
      }
      roundRect(g, 1, 1, width - 2, height - 2, phone ? 70 : 28);
      g.strokeStyle = rgba(C.text, 0.28);
      g.lineWidth = 2;
      g.stroke();
    }, width, height);
    return { map, ratio: width / height };
  }

  /* Station sans capture (expérience) : le titre et, le cas échéant, la chaîne réellement intégrée. */
  function card(station) {
    const map = texture((g, w, h) => {
      roundRect(g, 1, 1, w - 2, h - 2, 32);
      g.fillStyle = C.bg2;
      g.fill();
      g.strokeStyle = rgba(C.text, 0.28);
      g.lineWidth = 2;
      g.stroke();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = C.accent;
      g.font = `500 34px ${MONO}`;
      g.fillText(station.theme, w / 2, 130, w - 120);
      g.fillStyle = C.text;
      g.font = `700 140px ${FONT}`;
      g.fillText(station.title, w / 2, 290, w - 120);
      g.fillStyle = C.text3;
      g.font = `500 34px ${MONO}`;
      g.fillText(station.date ?? '', w / 2, 400, w - 120);
      const steps = station.steps ?? [];
      const box = 340;
      const gap = 70;
      let x = (w - (steps.length * box + (steps.length - 1) * gap)) / 2;
      steps.forEach((step, i) => {
        roundRect(g, x, 480, box, 120, 20);
        g.fillStyle = C.surface;
        g.fill();
        g.strokeStyle = C.accent;
        g.stroke();
        g.fillStyle = C.text;
        g.font = `600 40px ${FONT}`;
        g.fillText(step, x + box / 2, 540, box - 30);
        if (i < steps.length - 1) { g.fillStyle = C.accent2; g.fillRect(x + box + 10, 537, gap - 20, 6); }
        x += box + gap;
      });
    }, 1400, 760);
    return { map, ratio: 1400 / 760 };
  }

  /* Plaque de station (mise en scène B) : thème et titre posés devant le socle. */
  function plaque(station) {
    const map = texture((g, w, h) => {
      roundRect(g, 1, 1, w - 2, h - 2, 26);
      g.fillStyle = rgba(C.bg2, 0.92);
      g.fill();
      g.strokeStyle = rgba(C.text, 0.26);
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = C.accent;
      g.fillRect(34, 34, 6, h - 68);
      g.textBaseline = 'alphabetic';
      g.fillStyle = C.text3;
      g.font = `500 30px ${MONO}`;
      g.fillText(station.date ? `${station.date} · ${station.theme}` : station.theme, 68, 70, w - 110);
      g.fillStyle = C.text;
      g.font = `700 64px ${FONT}`;
      g.fillText(station.title, 68, 140, w - 110);
    }, 1024, 180);
    return { map, ratio: 1024 / 180 };
  }

  function block(width, height, depth, color) {
    return new THREE.Mesh(keep(new THREE.BoxGeometry(width, height, depth)), keep(new THREE.MeshBasicMaterial({ color })));
  }

  const FLOOR_Y = -1.76;
  function addScreen(group, shot, { maxWidth, maxHeight, x = 0, y = 0, z = 0, turn = 0, reflect = false, station = null }) {
    const width = Math.min(maxWidth, maxHeight * shot.ratio);
    const height = width / shot.ratio;
    const mesh = plane(shot.map, width, height);
    mesh.position.set(x, y, z);
    mesh.userData.screen = true;
    mesh.rotation.y = turn;
    group.add(mesh);
    tint(mesh, group);
    // Épaisseur : la même silhouette, assombrie, empilée derrière (coins arrondis compris).
    for (let k = 1; k <= 6; k++) {
      const edge = plane(shot.map, width, height);
      tint(edge, group, k === 6 ? mix(C.bg, C.surface, 0.25) : mix(C.surface, C.text3, 0.22));
      edge.position.z = -k * 0.022;
      mesh.add(edge);
    }
    if (reflect) {
      const spot = plane(glows[0], width * 1.5, 3.2, { additive: true });
      spot.rotation.x = -Math.PI / 2;
      spot.position.set(x, FLOOR_Y + 0.01, z + 0.5);
      group.add(spot);
      const plinth = block(width * 0.62, 0.1, 0.55, C.surface2);
      plinth.position.set(x, FLOOR_Y + 0.05, z);
      const rail = block(width * 0.62, 0.018, 0.018, group.userData.hue ?? C.accent);
      rail.position.set(0, 0.052, 0.275);
      plinth.add(rail);
      group.add(plinth);
      const mirror = plane(shot.map, width, height, { opacity: 0.09 });
      mirror.scale.y = -1;
      mirror.position.set(x, 2 * FLOOR_Y - y, z); // symétrique par rapport au sol
      mirror.rotation.y = turn;
      group.add(mirror);
      // Pas de plaque devant une capture créditée : le crédit reste lisible (il est aussi dans la légende).
      if (station && !station.credit) {
        const label = plaque(station);
        const sign = plane(label.map, Math.min(width * 0.8, 3), Math.min(width * 0.8, 3) / label.ratio);
        sign.position.set(x, FLOOR_Y + 0.3, z + 1.2);
        sign.rotation.x = -0.5;
        group.add(sign);
        tint(sign, group);
      }
    }
    return mesh;
  }

  /* Sol : disque dégradé, grille discrète et cercles de repère. */
  const floorMap = texture((g, w) => {
    const gradient = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gradient.addColorStop(0, mix(C.bg, C.surface, 0.5));
    gradient.addColorStop(0.7, mix(C.bg, C.surface, 0.12));
    gradient.addColorStop(1, C.bg);
    g.fillStyle = gradient;
    g.fillRect(0, 0, w, w);
    {
      g.strokeStyle = rgba(C.accent, 0.3);
      g.lineWidth = 3;
      [0.5, 0.64, 0.78].forEach((k) => { g.beginPath(); g.arc(w / 2, w / 2, (w / 2) * k, 0, Math.PI * 2); g.stroke(); });
    }
  }, 1024, 1024);
  const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(RADIUS + 9, 72)), keep(new THREE.MeshBasicMaterial({ map: floorMap })));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y - 0.012;
  scene.add(floor);
  const floorGrid = new THREE.GridHelper(70, 90, mix(C.bg, C.text3, 0.28), mix(C.bg, C.text3, 0.14));
  floorGrid.position.y = FLOOR_Y;
  floorGrid.material.transparent = true;
  floorGrid.material.opacity = 0.22;
  keep(floorGrid.geometry);
  keep(floorGrid.material);
  scene.add(floorGrid);

  {
    // Mur courbe autour de l'arc : dégradé vertical, lueur basse, bandes lumineuses au plafond, poussière figée.
    const wallMap = texture((g, w, h) => {
      const gradient = g.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, C.bg);
      gradient.addColorStop(0.5, mix(C.bg, C.surface, 0.42));
      gradient.addColorStop(1, mix(C.bg, C.accent, 0.05));
      g.fillStyle = gradient;
      g.fillRect(0, 0, w, h);
    }, 8, 256);
    const wall = new THREE.Mesh(keep(new THREE.CylinderGeometry(RADIUS + 7, RADIUS + 7, 15, 72, 1, true)), keep(new THREE.MeshBasicMaterial({ map: wallMap, side: THREE.BackSide, fog: false })));
    wall.position.y = FLOOR_Y + 7.5;
    scene.add(wall);
    [{ r: RADIUS + 1.5, y: 4.4 }, { r: RADIUS + 3.5, y: 5.6 }].forEach(({ r, y }) => {
      const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(r, 0.025, 6, 120)), keep(new THREE.MeshBasicMaterial({ color: C.accent2, transparent: true, opacity: 0.55 })));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      scene.add(ring);
    });
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * (RADIUS + 4);
      positions.set([Math.sin(a) * r, FLOOR_Y + 0.3 + Math.random() * 6, -Math.cos(a) * r], i * 3);
    }
    const dust = new THREE.BufferGeometry();
    dust.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    scene.add(new THREE.Points(keep(dust), keep(new THREE.PointsMaterial({ color: C.accent2, size: 0.05, transparent: true, opacity: 0.5, depthWrite: false }))));
  }

  /* Bandeau de chapitre : numéro, titre et période, posé au-dessus de la première station du chapitre. */
  function banner(chapter, k) {
    const map = texture((g, w, h) => {
      g.textBaseline = 'alphabetic';
      g.fillStyle = hueOf(k);
      g.font = `600 120px ${MONO}`;
      g.fillText(String(k + 1).padStart(2, '0'), 20, 140);
      g.fillStyle = C.text;
      g.font = `700 72px ${FONT}`;
      g.fillText(chapter.title, 210, 90, w - 230);
      g.fillStyle = C.text3;
      g.font = `500 36px ${MONO}`;
      g.fillText(chapter.period, 214, 144, w - 230);
      g.fillStyle = hueOf(k);
      g.fillRect(20, 172, 150, 6);
    }, 1100, 200);
    return { map, ratio: 1100 / 200 };
  }

  const angleOf = (i) => i * STEP + data[i].chapterIndex * look.chapterGap;
  const groups = data.map((station, i) => {
    const a = angleOf(i);
    const group = new THREE.Group();
    group.position.set(Math.sin(a) * RADIUS, 0, -Math.cos(a) * RADIUS);
    group.rotation.y = -a;
    group.userData.index = i;
    group.userData.angle = a;
    group.userData.hue = hueOf(station.chapterIndex);
    const glow = plane(chapterGlows[station.chapterIndex] ?? glows[i % 2], 13, 9, { additive: true });
    glow.position.z = -1.6;
    group.add(glow);
    const chapter = chapters[station.chapterIndex];
    if (chapter && chapter.first === i) {
      const b = banner(chapter, station.chapterIndex);
      const sign = plane(b.map, 3.9, 3.9 / b.ratio);
      sign.position.set(-0.6, 1.95, 0.1);
      group.add(sign);
      tint(sign, group);
    }
    scene.add(group);
    return group;
  });

  const load = (src) => new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

  async function fill(station, group) {
    const images = (await Promise.all(station.images.map(load))).filter(Boolean);
    if (disposed) return;
    if (!images.length) {
      addScreen(group, card(station), { maxWidth: look.main[0] + 0.2, maxHeight: 3.1, reflect: true, station });
    } else if (station.portrait) {
      const places = [{ x: 0, z: 0.45 }, { x: -1.7, z: -0.35, turn: 0.28 }, { x: 1.7, z: -0.35, turn: -0.28 }];
      images.slice(0, 3).forEach((image, i) => addScreen(group, screen(image, { phone: true }), { maxWidth: 1.55, maxHeight: 3.3, y: i ? -0.1 : 0.05, reflect: true, station: i === 0 ? station : null, ...places[i] }));
    } else {
      addScreen(group, screen(images[0], { label: station.title, credit: station.credit }), { maxWidth: look.main[0], maxHeight: look.main[1], reflect: true, station });
      images.slice(1, 3).forEach((image, i) => addScreen(group, screen(image, { label: station.title }), { maxWidth: look.side[0], maxHeight: look.side[1], ...look.sides[i] }));
    }
    refocus();
    draw();
  }
  const ready = document.fonts?.ready ?? Promise.resolve();
  ready.then(() => data.forEach((station, i) => fill(station, groups[i])));

  const hud = view.querySelector('.tour__hud');
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    distance = Math.max(look.minDistance, 3.9 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
    // Dégage la légende posée sur la scène. Sur petit écran elle est à côté : rien à décaler.
    if (getComputedStyle(hud).position === 'absolute') camera.setViewOffset(w, h, -w * 0.13, -h * 0.045, w, h);
    else camera.setViewOffset(w, h, 0, -h * 0.09, w, h); // petit écran : laisse de la place au bouton Quitter, au-dessus du bandeau de chapitre
    camera.updateProjectionMatrix();
    scene.fog.near = distance + 2;
    scene.fog.far = distance + 22;
    draw();
  }

  /** Œuvre active à pleine luminosité, voisines atténuées : le regard sait où se poser. */
  function refocus() {
    groups.forEach((group) => {
      const near = Math.max(0, 1 - Math.abs(angle - group.userData.angle) / (STEP * 0.9));
      const level = 0.46 + 0.54 * near;
      for (const t of tinted) if (t.group === group) t.material.color.copy(t.base).multiplyScalar(level);
    });
  }

  function place() {
    // Trajet guidé : la caméra recule pendant le déplacement puis revient sur l'œuvre ; en B le regard anticipe le virage.
    const gap = target - angle;
    const travel = moving() ? Math.min(Math.abs(gap), STEP) * look.travel : 0;
    const r = RADIUS - distance - travel;
    camera.position.set(Math.sin(angle) * r + pointer.x * 0.5, 0.25 + look.eye + pointer.y * 0.25 + (moving() ? travel * 0.12 : 0), -Math.cos(angle) * r);
    const gaze = angle + (moving() ? gap * look.lead : 0);
    camera.lookAt(Math.sin(gaze) * RADIUS, -0.5, -Math.cos(gaze) * RADIUS);
  }

  function step() {
    frame = 0;
    if (disposed || document.hidden) return;
    const gap = target - angle;
    angle = moving() && Math.abs(gap) > 0.0008 ? angle + gap * 0.085 : target;
    place();
    refocus();
    renderer.render(scene, camera);
    if (angle !== target) draw();
  }
  function draw() { if (!frame && !disposed) frame = requestAnimationFrame(step); }

  const ray = new THREE.Raycaster();
  let down = null;
  function pick(e) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: ((e.clientX - box.left) / box.width) * 2 - 1, y: -((e.clientY - box.top) / box.height) * 2 + 1 }, camera);
    // Seuls les écrans comptent : lueurs, socles, tranches, plaques et reflets ne sont pas cliquables.
    const screens = groups.flatMap((g) => g.children.filter((m) => m.userData.screen));
    const hit = ray.intersectObjects(screens, false)[0];
    return hit ? hit.object.parent.userData.index : null;
  }
  const onDown = (e) => { down = { x: e.clientX, y: e.clientY }; };
  const onUp = (e) => {
    if (!down) return;
    const dx = e.clientX - down.x;
    const moved = Math.hypot(dx, e.clientY - down.y);
    down = null;
    if (Math.abs(dx) > 50) onSwipe(dx < 0 ? 1 : -1);
    else if (moved < 8) { const i = pick(e); if (i !== null) onPick(i); }
  };
  const onMove = (e) => {
    if (e.pointerType !== 'mouse' || !moving()) return;
    const box = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - box.left) / box.width - 0.5;
    pointer.y = 0.5 - (e.clientY - box.top) / box.height;
    canvas.style.cursor = pick(e) === null ? 'grab' : 'pointer';
    draw();
  };
  const onContextLost = (e) => { e.preventDefault(); onLost(); };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('webglcontextlost', onContextLost);
  document.addEventListener('visibilitychange', draw);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    go(index, instant = false) {
      target = angleOf(index);
      if (instant) angle = target;
      draw();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      document.removeEventListener('visibilitychange', draw);
      disposables.forEach((x) => x.dispose());
      renderer.dispose();
    },
  };
}
