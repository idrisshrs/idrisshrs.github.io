/* Accueil : une route de nuit que le défilement parcourt, avec une porte à chaque réalisation.
   La 3D ne dessine que le décor. Les captures restent des images HTML, grandes et nettes : sans WebGL ni
   JavaScript, la même page se lit, le décor en moins. */
const root = document.documentElement;
const world = document.querySelector('[data-world]');
const canvas = world?.querySelector('[data-world-canvas]');

const SPACING = 20;
// Téléphone et fenêtres peu hautes : défilement normal, sans 3D ni scènes épinglées (même condition que world.css).
const flow = matchMedia('(max-width: 900px), (max-height: 559px)').matches;

function giveUp() {
  world.classList.remove('is-live');
  world.classList.add('is-static');
}

// Une scène reste en place pendant que le décor avance seulement si elle tient entre l'en-tête et le bas de l'écran ; sinon elle défile normalement, sans rien couper.
// Mesuré en svh comme le CSS, pour que la barre d'adresse d'un téléphone ne fasse pas basculer les scènes en plein défilement.
function fitScenes() {
  const probe = document.createElement('i');
  probe.style.cssText = 'position:absolute;visibility:hidden;height:100svh;width:0';
  const rest = document.createElement('i');
  rest.style.cssText = 'position:absolute;visibility:hidden;width:0;height:var(--rest)';
  world.append(probe, rest);
  const frame = probe.offsetHeight - parseFloat(getComputedStyle(root).getPropertyValue('--header-h')) - rest.offsetHeight;
  probe.remove();
  rest.remove();
  for (const station of world.querySelectorAll('[data-station]')) {
    const pin = station.querySelector('.world__pin');
    pin.style.minHeight = '0';
    const natural = pin.offsetHeight;
    pin.style.minHeight = '';
    station.classList.toggle('is-tall', natural > frame + 2);
  }
}
if (world && !flow && !world.classList.contains('is-static')) {
  // Premier calcul une fois les polices prêtes : la page change de hauteur à ce moment, donc on remet ensuite sur la scène demandée par l'adresse (#etape-N, changement de langue) si la personne n'a pas encore défilé.
  let moved = false;
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(type, () => { moved = true; }, { once: true, passive: true });
  const settle = () => {
    fitScenes();
    if (!moved && location.hash.length > 1) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ behavior: 'instant' });
  };
  Promise.race([document.fonts?.ready, new Promise((done) => setTimeout(done, 1500))]).then(settle);
  let fitTimer = 0;
  let fitWidth = innerWidth;
  addEventListener('resize', () => {
    if (innerWidth === fitWidth) return;
    fitWidth = innerWidth;
    clearTimeout(fitTimer);
    fitTimer = setTimeout(fitScenes, 120);
  });
}

// Les flèches, la liste et les miniatures mènent à un projet en glissant : assez lentement pour que le décor ait le temps de suivre.
{
  let run = 0;
  const stop = () => { run++; };
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(type, stop, { passive: true });
  addEventListener('click', (e) => {
    const link = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
    const goal = link && link.hash.length > 1 ? document.getElementById(decodeURIComponent(link.hash.slice(1))) : null;
    if (flow || !goal || !world?.contains(goal) || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (root.dataset.motion !== 'on' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    const from = scrollY;
    goal.scrollIntoView({ behavior: 'instant', block: 'start' });
    const to = scrollY;
    scrollTo({ top: from, behavior: 'instant' });
    history.pushState(null, '', link.hash);
    const distance = Math.abs(to - from);
    const ms = Math.min(2600, 1300 + (distance / innerHeight) * 160);
    const mine = ++run;
    const began = performance.now();
    const step = (now) => {
      if (mine !== run) return;
      const t = Math.min(1, (now - began) / ms);
      scrollTo({ top: from + (to - from) * (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), behavior: 'instant' });
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// Barre du parcours : indépendante de la 3D.
const bar = world?.querySelector('.world__nav');
if (bar) {
  const steps = [...bar.querySelectorAll('[data-world-step]')];
  const targets = [...world.querySelectorAll('[data-station], [data-finale]')];
  const rail = [...(bar.parentElement.querySelector('[data-rail]')?.querySelectorAll('a') ?? [])];
  const menu = bar.querySelector('[data-index]');
  const now = bar.querySelector('[data-now]');
  const count = bar.querySelector('[data-count]');
  const after = ['#competences', '#parcours'].find((id) => document.querySelector(id));
  const next = bar.querySelector('[data-next]');
  const lang = document.querySelector('.lang-switch');
  const where = bar.parentElement.querySelector('[data-where]');
  const whereNow = where?.querySelector('[data-where-now]');
  const whereBar = where?.querySelector('[data-where-bar]');
  const otherPage = lang?.getAttribute('href');
  const spy = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const i = targets.indexOf(entry.target);
      const step = steps[i];
      steps.forEach((a) => (a === step ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
      rail.forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
      now.textContent = step ? step.textContent : entry.target.querySelector('h2, h3').textContent;
      count.textContent = step ? `${i + 1}/${steps.length}` : '';
      if (whereNow) whereNow.textContent = step ? `${i + 1}/${steps.length}  ${step.textContent}` : entry.target.querySelector('h2, h3').textContent;
      whereBar?.style.setProperty('--p', `${Math.min(100, Math.round(((i + 1) / steps.length) * 100))}%`);
      where?.classList.toggle('is-done', !step);
      bar.querySelector('[data-prev]').setAttribute('href', i > 0 ? `#${targets[i - 1].id}` : '#main');
      const following = i < targets.length - 1 ? `#${targets[i + 1].id}` : after;
      next.style.visibility = following ? '' : 'hidden';
      if (following) next.setAttribute('href', following);
      lang?.setAttribute('href', `${otherPage}#${entry.target.id}`);
    }
  }, { rootMargin: '-50% 0px -50% 0px' });
  targets.forEach((el) => spy.observe(el));
  // La navigation n'apparaît qu'une fois arrivé aux projets et s'efface en les quittant ; la liste ne se referme qu'en quittant le parcours.
  const section = bar.parentElement;
  const railList = bar.parentElement.querySelector('[data-rail]');
  const onScroll = () => {
    const box = section.getBoundingClientRect();
    const off = box.top >= innerHeight * 0.5 || box.bottom <= innerHeight * 0.5;
    bar.classList.toggle('is-off', off);
    railList?.classList.toggle('is-off', off);
    where?.classList.toggle('is-off', off);
    if (box.bottom < innerHeight * 0.8 || box.top >= innerHeight * 0.5) menu.open = false;
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) menu.open = false; });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menu.open) return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });
}

// Les trois questions : une réponse à la fois, au choix du visiteur. Sans script, les trois se suivent.
for (const list of world?.querySelectorAll('[data-fil]') ?? []) {
  const tabs = [...list.parentElement.querySelectorAll('[data-tab]')];
  const nodes = [...list.querySelectorAll('.fil__node')];
  const show = (kind) => {
    tabs.forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.tab === kind)));
    nodes.forEach((n) => n.classList.toggle('is-on', n.classList.contains(`fil__node--${kind}`)));
  };
  tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.tab)));
  list.classList.add('is-tabbed');
  tabs[0]?.parentElement.classList.add('is-ready');
  show('do');
  list.querySelector('[data-gate]')?.addEventListener('click', ({ currentTarget }) => {
    currentTarget.disabled = true;
    list.querySelector('.fil__done').textContent = currentTarget.dataset.done;
  });
}

// Arrivé après le repli (réseau lent) : la page reste ordinaire, la remettre en scène ferait tout sauter.
if (world && canvas && !world.classList.contains('is-static')) {
  world.dataset.state = 'loading';
  start().catch((error) => { console.warn(error); giveUp(); });
}

async function start() {
  const THREE = await import('./three.module.min.js');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  const small = matchMedia('(max-width: 800px)').matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2));

  const css = getComputedStyle(root);
  const color = (name, fallback) => new THREE.Color(css.getPropertyValue(name).trim() || fallback);
  const bg = color('--dk-bg', '#0c0c0e');
  const gold = color('--dk-accent', '#ffffff');
  const blue = color('--dk-road', '#767b87');
  const ice = color('--dk-star', '#d3d6de');

  const scene = new THREE.Scene();
  scene.background = bg;
  scene.fog = new THREE.Fog(bg, 18, 75);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 220);

  const stops = [...world.querySelectorAll('[data-world-stop]')];
  const stations = [...world.querySelectorAll('[data-station]')];
  const finale = stops.findIndex((el) => el.matches('[data-finale]'));
  const captions = stops.map((el) => [...el.querySelectorAll('.world__shots, .hero3__copy, .world__card')]);
  const length = (stations.length + 2) * SPACING;
  const wide = innerWidth / innerHeight > 1.05;
  const road = (z) => Math.sin(z / 15) * 2.6;

  const glow = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const gradient = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  const sprite = (tint, size, opacity) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: tint, opacity, fog: false, ...add }));
    s.scale.setScalar(size);
    scene.add(s);
    return s;
  };

  /* ---------- La route : deux bords bleus, le fil doré au milieu ---------- */
  const uniforms = { uTime: { value: 0 }, uBlue: { value: blue }, uGold: { value: gold }, uFar: { value: 1 } };
  const half = wide ? 4.2 : 2.6;
  const positions = [];
  const uvs = [];
  const index = [];
  const slices = Math.ceil(length + 30);
  for (let i = 0; i <= slices; i++) {
    const z = 30 - i * ((length + 60) / slices);
    positions.push(road(z) - half, 0, z, road(z) + half, 0, z);
    uvs.push(0, -z, 1, -z);
    if (i < slices) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeometry.setIndex(index);
  scene.add(new THREE.Mesh(roadGeometry, new THREE.ShaderMaterial({
    ...add,
    side: THREE.DoubleSide,
    uniforms,
    vertexShader: `
      varying vec2 vUv; varying float vDist;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime, uFar; uniform vec3 uBlue, uGold; varying vec2 vUv; varying float vDist;
      void main() {
        float x = abs(vUv.x - 0.5);
        float edge = smoothstep(0.455, 0.49, x) + smoothstep(0.34, 0.5, x) * 0.28;
        float wire = 1.0 - smoothstep(0.006, 0.02, x);
        float halo = (1.0 - smoothstep(0.0, 0.14, x)) * 0.3;
        float bar = 1.0 - smoothstep(0.0, 0.07, abs(fract(vUv.y / 2.5) - 0.5) * 2.5);
        float flow = smoothstep(0.55, 1.0, fract((vUv.y + uTime * 5.0) / 11.0));
        vec3 c = uBlue * (edge + bar * 0.3 + 0.07) + uGold * (wire * (0.75 + flow) + halo * (0.6 + flow));
        gl_FragColor = vec4(c, 1.0 - smoothstep(25.0 * uFar, 85.0 * uFar, vDist));
      }`,
  })));

  /* ---------- Les portes : bleues en chemin, dorées devant chaque réalisation ---------- */
  const gateWidth = wide ? 12 : 6.4;
  const gateHeight = wide ? 7 : 8.6;
  const gateShape = (() => {
    const s = new THREE.Shape();
    const w = gateWidth / 2;
    const h = gateHeight;
    const r = 1.6;
    s.moveTo(-w, 0);
    s.lineTo(-w, h - r);
    s.quadraticCurveTo(-w, h, -w + r, h);
    s.lineTo(w - r, h);
    s.quadraticCurveTo(w, h, w, h - r);
    s.lineTo(w, 0);
    return new THREE.CatmullRomCurve3(s.getSpacedPoints(90).map((p) => new THREE.Vector3(p.x, p.y, 0)), false, 'catmullrom', 0.05);
  })();
  const thin = new THREE.TubeGeometry(gateShape, 120, 0.035, 6);
  const thick = new THREE.TubeGeometry(gateShape, 120, 0.2, 8);
  const ring = (geometry, tint, opacity, z) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: tint, opacity, ...add }));
    mesh.position.set(road(z), 0, z);
    mesh.rotation.y = Math.atan(-Math.cos(z / 15) * 2.6 / 15);
    scene.add(mesh);
    return mesh;
  };
  for (let z = -4; z > -length; z -= 5) ring(thin, blue, 0.5, z);
  const gates = stations.map((_, i) => {
    const z = -(i + 1) * SPACING - 9;
    return [ring(thin, gold, 1, z), ring(thick, gold, 0.16, z)];
  });

  /* ---------- Ciel : étoiles, deux nébuleuses, des paquets qui remontent la route ---------- */
  const count = Math.round((small ? 1500 : 2600) * Math.max(1, length / 140));
  const star = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    star.set([side * (3 + Math.random() ** 1.6 * 45), -6 + Math.random() * 42, 25 - Math.random() * (length + 90)], i * 3);
    seed[i] = Math.random();
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(star, 3));
  starGeometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const starMaterial = new THREE.ShaderMaterial({
    ...add,
    uniforms: { uTime: uniforms.uTime, uScale: { value: 1 }, uCold: { value: ice }, uWarm: { value: gold } },
    vertexShader: `
      attribute float seed; uniform float uTime, uScale; varying float vAlpha; varying float vSeed;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.2 + seed * seed * seed * 7.0) * uScale * clamp(26.0 / -mv.z, 0.55, 2.2);
        vAlpha = (0.45 + 0.55 * sin(uTime * (0.6 + seed) + seed * 40.0)) * smoothstep(110.0, 20.0, -mv.z);
        vSeed = seed;
      }`,
    fragmentShader: `
      uniform vec3 uCold, uWarm; varying float vAlpha; varying float vSeed;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vSeed > 0.82 ? uWarm : uCold, vAlpha * smoothstep(0.5, 0.05, d));
      }`,
  });
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.frustumCulled = false;
  scene.add(stars);
  const nebulae = [[sprite(blue, 90, 0.42), -26, 18, -70], [sprite(color('--dk-nebula', '#2c2e38'), 70, 0.26), 30, 6, -75], [sprite(gold, 26, 0.3), 0, 3, -80]];
  const packets = Array.from({ length: 14 }, (_, i) => sprite(i % 3 ? gold : ice, 0.55, 0.95));

  /* ---------- Cadrage et défilement ---------- */
  let width = 0;
  let height = 0;
  let marks = [];
  let target = 0;
  let current = 0;
  let born = 0;
  function measure() {
    marks = stops.map((el) => { const box = el.getBoundingClientRect(); return box.top + scrollY + box.height / 2; });
    marks[0] = innerHeight / 2;
    follow();
  }
  function follow() {
    const middle = scrollY + innerHeight / 2;
    let i = 0;
    while (i < marks.length - 1 && middle > marks[i + 1]) i++;
    const span = (marks[i + 1] ?? marks[i] + 1) - marks[i];
    target = Math.min(marks.length - 1, Math.max(0, i + (middle - marks[i]) / span));
  }
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    starMaterial.uniforms.uScale.value = renderer.getPixelRatio() * (height / 800);
    measure();
    request();
  }

  const moving = () => root.dataset.motion === 'on';
  const pointer = { x: 0, y: 0 };
  const view = { x: 0, y: 0 };
  const eye = new THREE.Vector3();
  const gaze = new THREE.Vector3();
  const ease = (x) => x * x * (3 - 2 * x);
  const overviewEye = new THREE.Vector3(wide ? 34 : 20, wide ? 30 : 38, -length * 0.3);
  const overviewLook = new THREE.Vector3(0, 0, -length * 0.55);

  function place(time) {
    const last = finale >= 0 ? finale : stops.length;
    const along = Math.min(current, last - 1);
    const z = 9 - along * SPACING;
    const age = moving() && born ? Math.min(1, (time * 1000 - born) / 2200) : 1;
    const arrive = 1 - (1 - age) ** 3;
    view.x += (pointer.x - view.x) * 0.06;
    view.y += (pointer.y - view.y) * 0.06;
    eye.set(road(z) + view.x * 1.4, (wide ? 3 : 3.3) + view.y * 0.6 + (1 - arrive) * 3, z + (1 - arrive) * 18);
    gaze.set(road(z - 16), wide ? 2.4 : 3, z - 16);
    // Dernier arrêt : on prend de la hauteur, le parcours entier se voit d'un coup.
    const over = finale >= 0 ? ease(Math.min(1, Math.max(0, current - (finale - 1)))) : 0;
    eye.lerp(overviewEye, over);
    gaze.lerp(overviewLook, over);
    camera.position.copy(eye);
    camera.lookAt(gaze);
    scene.fog.near = 18 + over * 70;
    scene.fog.far = 75 + over * 160;
    uniforms.uFar.value = 1 + over * 2.4;
    uniforms.uTime.value = moving() ? time : 0;

    for (const [n, x, y, dz] of nebulae) n.position.set(eye.x + x, y, eye.z + dz);
    packets.forEach((p, i) => {
      const run = (i / packets.length + (moving() ? time * 0.035 : 0)) % 1;
      const pz = z - 46 + run * 52;
      p.position.set(road(pz) + (i % 2 ? 0.5 : -0.5) * (i % 3 ? 0 : half * 1.4), 0.16, pz);
    });
    gates.forEach(([line, halo], i) => {
      const near = Math.max(0, 1 - Math.abs(current - (i + 1)));
      halo.material.opacity = 0.1 + near * (moving() ? 0.2 + Math.sin(time * 2.4) * 0.05 : 0.2);
      line.material.opacity = 0.55 + near * 0.45;
    });

    // Le texte et la capture arrivent ensemble, avec une légère bascule : ils ne se croisent pas en route.
    captions.forEach((els, i) => {
      // Plateau : tant qu'on est près de l'arrêt, texte et capture restent à plat ; la bascule ne joue que sur le reste du trajet.
      const raw = moving() ? Math.max(-1, Math.min(1, i - target)) : 0;
      const d = Math.sign(raw) * Math.max(0, Math.abs(raw) - 0.22) / 0.78;
      for (const el of els) {
        el.style.setProperty('--d', d.toFixed(3));
      }
    });
  }

  /* La vidéo d'écran ne tourne que devant elle : ailleurs elle s'arrête. */
  const films = stations.map((s, i) => [s.querySelector('[data-world-film]'), i + 1]).filter(([video]) => video);
  function play() {
    for (const [video, at] of films) {
      const on = visible && moving() && Math.abs(current - at) < 0.5;
      if (!on) { if (!video.paused) video.pause(); } else if (video.paused) video.play().catch(() => {});
    }
  }

  /* ---------- Boucle : seulement quand le parcours est à l'écran ---------- */
  let frame = 0;
  let visible = true;
  let last = 0;
  function render(now) {
    frame = 0;
    if (!visible || document.hidden || !width) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    // Animations coupées : le décor reste fixe, il ne suit pas le défilement.
    // Le décor suit le défilement avec une vitesse maximale : un saut d'un projet à l'autre reste une traversée, pas un éclair.
    const gap = target - current;
    const cap = dt * Math.max(0.9, Math.abs(gap) * 0.55);
    current = moving() ? current + Math.max(-cap, Math.min(cap, gap * (1 - Math.exp(-dt * 3.6)))) : 0;
    place(now / 1000);
    play();
    renderer.render(scene, camera);
    if (moving()) request();
  }
  function request() { if (!frame) frame = requestAnimationFrame(render); }

  addEventListener('scroll', () => { follow(); request(); }, { passive: true });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !moving()) return;
    pointer.x = e.clientX / innerWidth - 0.5;
    pointer.y = 0.5 - e.clientY / innerHeight;
  }, { passive: true });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; play(); request(); }).observe(world);
  document.addEventListener('visibilitychange', request);
  document.addEventListener('ih:motion', request);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    giveUp();
    visible = false;
    captions.flat().forEach((el) => el.style.removeProperty('--d'));
  });

  world.classList.add('is-live');
  new ResizeObserver(resize).observe(canvas);
  new ResizeObserver(() => { measure(); request(); }).observe(world);
  resize();
  current = target;
  // Page rouverte au milieu du parcours : pas d'entrée à rejouer.
  if (current < 0.2) born = performance.now();
  request();
}
