(function(){'use strict';
/* motion.js */
/* Préférence de mouvement : système (prefers-reduced-motion) + interrupteur du site, mémorisé si possible. */
var root = document.documentElement;
var reduceQuery = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

function readPref(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
function writePref(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* stockage indisponible : le choix vaut pour la page */ } }
function motionOn() { return root.getAttribute('data-motion') === 'on'; }

function applyMotion(on) {
  root.setAttribute('data-motion', on ? 'on' : 'off');
  document.querySelectorAll('[data-motion-toggle]').forEach(function (b) {
    b.setAttribute('aria-pressed', String(on));
    var label = b.querySelector('[data-motion-label]');
    if (label) label.textContent = b.getAttribute(on ? 'data-l-on' : 'data-l-off');
  });
  document.dispatchEvent(new CustomEvent('ih:motion', { detail: { on: on } }));
}
function preferredMotion() {
  var stored = readPref('ih-motion') || 'auto';
  return !(stored === 'off' || (stored === 'auto' && reduceQuery.matches));
}

document.addEventListener('click', function (e) {
  if (!e.target.closest || !e.target.closest('[data-motion-toggle]')) return;
  var next = !motionOn();
  writePref('ih-motion', next ? 'on' : 'off');
  applyMotion(next);
});
if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', function () { applyMotion(preferredMotion()); });
applyMotion(preferredMotion());
window.ihReady = true;

// Si le module du parcours 3D n'arrive jamais, l'accueil ne reste pas en attente.
setTimeout(() => { const world = document.querySelector('[data-world]'); if (world && !world.dataset.state) world.classList.add('is-static'); }, 4000);
// Filet de sécurité : si le script de révélation ne démarre pas, rien ne reste masqué.
setTimeout(function () { if (!window.ihRevealReady) root.classList.add('reveal-off'); }, 3000);

/* ui.js */
/* Thème, en-tête, menu, copie d'adresse, comparateur et scène de l'accueil. */
(function () {
  var button = document.querySelector('[data-theme-toggle]');
  var meta = document.querySelector('meta[name="theme-color"]');
  function apply(theme) {
    root.setAttribute('data-theme', theme);
    if (meta) meta.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
    if (button) button.setAttribute('aria-label', button.getAttribute(theme === 'light' ? 'data-l-dark' : 'data-l-light'));
  }
  apply(root.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  if (!button) return;
  button.addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    writePref('ih-theme', next);
    if (motionOn() && document.startViewTransition) document.startViewTransition(function () { apply(next); });
    else apply(next);
  });
})();

(function () {
  var header = document.querySelector('.site-header');
  var bar = document.querySelector('.site-header__progress');
  var pending = false;
  function update() {
    pending = false;
    var y = window.scrollY;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    if (header) header.classList.toggle('is-scrolled', y > 8);
    if (bar) bar.style.transform = 'scaleX(' + (max > 400 ? Math.min(1, y / max) : 0) + ')';
  }
  window.addEventListener('scroll', function () { if (!pending) { pending = true; requestAnimationFrame(update); } }, { passive: true });
  update();

  var menu = document.querySelector('[data-menu]');
  if (!menu) return;
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
  });
  document.addEventListener('click', function (e) {
    if (menu.open && (!menu.contains(e.target) || e.target.closest('a'))) menu.open = false;
  });
  menu.addEventListener('focusout', function (e) {
    if (menu.open && e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false;
  });
})();

(function () {
  var button = document.querySelector('[data-copy]');
  var status = document.querySelector('.copy-status');
  if (!button) return;
  if (!navigator.clipboard) { button.hidden = true; return; }
  button.addEventListener('click', function () {
    navigator.clipboard.writeText(button.getAttribute('data-copy')).then(function () {
      status.textContent = button.getAttribute('data-done');
    }, function () { status.textContent = button.getAttribute('data-copy'); });
  });
})();

(function () {
  var range = document.querySelector('[data-compare-range]');
  var stage = document.querySelector('[data-compare]');
  if (range && stage) range.addEventListener('input', function () { stage.style.setProperty('--split', range.value + '%'); });
})();

(function () {
  var stage = document.querySelector('[data-stage]');
  if (!stage) return;
  var tabs = Array.prototype.slice.call(stage.querySelectorAll('[role="tab"]'));
  function select(index, focus) {
    tabs.forEach(function (tab, i) {
      var on = i === index;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).classList.toggle('is-active', on);
    });
    if (focus) tabs[index].focus();
    if (tabs[index].scrollIntoView && focus) tabs[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { select(i, false); });
    tab.addEventListener('keydown', function (e) {
      var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      select((i + step + tabs.length) % tabs.length, true);
    });
  });
  // Inclinaison légère à la souris seulement ; retour au repos quand le pointeur s'éloigne.
  if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  stage.addEventListener('pointermove', function (e) {
    if (!motionOn()) return;
    var box = stage.getBoundingClientRect();
    stage.style.setProperty('--ry', ((e.clientX - box.left) / box.width - 0.5) * 5 + 'deg');
    stage.style.setProperty('--rx', (0.5 - (e.clientY - box.top) / box.height) * 3.5 + 'deg');
  });
  stage.addEventListener('pointerleave', function () { stage.style.setProperty('--rx', '0deg'); stage.style.setProperty('--ry', '0deg'); });
})();

(function () {
  // Lueur d'accueil qui suit le pointeur : souris seulement, animations actives, une mise à jour par image.
  var hero = document.querySelector('.hero');
  if (!hero || !window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var pending = false, x = 30, y = 20;
  hero.addEventListener('pointermove', function (e) {
    if (!motionOn()) return;
    var box = hero.getBoundingClientRect();
    x = ((e.clientX - box.left) / box.width) * 100;
    y = ((e.clientY - box.top) / box.height) * 100;
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; hero.style.setProperty('--mx', x.toFixed(1) + '%'); hero.style.setProperty('--my', y.toFixed(1) + '%'); });
  });
})();

/* scramble.js */
/* Déchiffrement des titres : le texte réel reste dans le DOM (lu tel quel par les lecteurs d'écran) ;
   une couche aria-hidden le dessine de gauche à droite pendant moins d'une seconde, puis disparaît. */
(function () {
  var targets = Array.prototype.slice.call(document.querySelectorAll('[data-scramble]'));
  if (!targets.length) return;
  var UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
  var LOWER = 'abcdefghkmnopqrstuvwxyz';
  var running = new Map();

  function words(el) {
    if (el._words) return el._words;
    var text = el.textContent;
    el.textContent = '';
    el._words = text.split(/(\s+)/).filter(Boolean).map(function (part) {
      if (/^\s+$/.test(part)) { el.appendChild(document.createTextNode(part)); return null; }
      var word = document.createElement('span');
      word.className = 'sc-word';
      var real = document.createElement('span');
      real.className = 'sc-real';
      real.textContent = part;
      word.appendChild(real);
      el.appendChild(word);
      return word;
    }).filter(Boolean);
    return el._words;
  }

  function glyph(ch) {
    if (!/[\p{L}\p{N}]/u.test(ch)) return ch;
    var pool = ch === ch.toLowerCase() ? LOWER : UPPER;
    return pool.charAt(Math.floor(Math.random() * pool.length));
  }

  function finish(el) {
    var state = running.get(el);
    if (!state) return;
    cancelAnimationFrame(state.frame);
    state.layers.forEach(function (layer) { layer.node.remove(); layer.word.classList.remove('is-scrambling'); });
    running.delete(el);
  }

  function play(el) {
    if (!motionOn() || running.has(el)) return;
    var layers = words(el).map(function (word) {
      var real = word.firstChild.firstChild;
      var text = real.textContent;
      var range = document.createRange();
      var node = document.createElement('span');
      node.className = 'sc-fx';
      node.setAttribute('aria-hidden', 'true');
      var cells = Array.from(text).map(function (ch, i) {
        range.setStart(real, i);
        range.setEnd(real, i + 1);
        var cell = document.createElement('i');
        cell.style.width = range.getBoundingClientRect().width + 'px';
        node.appendChild(cell);
        return { cell: cell, ch: ch };
      });
      word.appendChild(node);
      word.classList.add('is-scrambling');
      return { word: word, node: node, cells: cells };
    });
    var total = layers.reduce(function (n, l) { return n + l.cells.length; }, 0);
    var duration = Math.max(350, Math.min(900, total * 18));
    var started = null;
    var lastSwap = 0;
    var state = { layers: layers, frame: 0 };
    running.set(el, state);
    function tick(now) {
      if (started === null) started = now;
      var done = Math.floor(((now - started) / duration) * (total + 3));
      var swap = now - lastSwap > 45;
      if (swap) lastSwap = now;
      var index = 0;
      layers.forEach(function (layer) {
        layer.cells.forEach(function (c) {
          var pending = index++ >= done;
          if (!pending) { c.cell.textContent = c.ch; c.cell.removeAttribute('data-pending'); }
          else if (swap || !c.cell.textContent) { c.cell.textContent = glyph(c.ch); c.cell.setAttribute('data-pending', ''); }
        });
      });
      if (done < total) state.frame = requestAnimationFrame(tick);
      else finish(el);
    }
    state.frame = requestAnimationFrame(tick);
  }

  var seen = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { seen.unobserve(e.target); play(e.target); }
    });
  }, { threshold: 0.6 }) : null;

  function arm() {
    // Un titre principal et deux titres de section au plus : l'effet reste une signature, pas un bruit de fond.
    var sections = 0;
    targets.forEach(function (el) {
      if (el.tagName === 'H1') play(el);
      else if (seen && sections < 2 && el.textContent.length <= 40) { sections++; seen.observe(el); }
    });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(arm); else arm();

  document.addEventListener('ih:motion', function (e) { if (!e.detail.on) Array.from(running.keys()).forEach(finish); });
})();

/* reveal.js */
/* Révélations au défilement. Le CSS ne masque que si JavaScript et les animations sont actifs. */
(function () {
  var items = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  var show = function (el) { el.classList.add('is-in'); };
  if (!('IntersectionObserver' in window)) { items.forEach(show); return; }
  window.ihRevealReady = true;
  var io = new IntersectionObserver(function (entries) {
    var delay = 0;
    entries.forEach(function (e) {
      if (!e.isIntersecting) {
        // Arrivée par ancre : tout ce qui est au-dessus de l'écran est déjà là, sans animation.
        if (e.boundingClientRect.top < 0) { show(e.target); io.unobserve(e.target); }
        return;
      }
      e.target.style.setProperty('--rd', Math.min(delay++, 5) * 0.08 + 's');
      show(e.target);
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.15 });
  items.forEach(function (el) {
    if (el.closest('details:not([open])')) show(el); // jamais masqué : il apparaît tel quel à l'ouverture
    else io.observe(el);
  });
  window.addEventListener('beforeprint', function () { items.forEach(show); });
})();

/* showcase.js */
/* Galerie des réalisations : scène à panneau central sur grand écran, défilement aimanté sinon.
   Flèches, clavier, balayage et points ; aucune rotation automatique. */
document.querySelectorAll('[data-showcase]').forEach(function (box) {
  var track = box.querySelector('.showcase__track');
  var slides = Array.prototype.slice.call(box.querySelectorAll('[data-slide]'));
  var dots = Array.prototype.slice.call(box.querySelectorAll('[data-dot]'));
  var counter = box.querySelector('[data-current]');
  var progress = box.querySelector('.showcase__progress span');
  var n = slides.length;
  if (n < 2) { var controls = box.querySelector('.showcase__controls'); if (controls) controls.hidden = true; return; }
  var wide = window.matchMedia ? matchMedia('(min-width: 900px)') : { matches: false };
  var current = 0;

  function paint() {
    var staged = box.classList.contains('is-stage');
    slides.forEach(function (slide, i) {
      var d = (i - current + n) % n;
      slide.classList.toggle('is-active', d === 0);
      slide.classList.toggle('is-next', d === 1);
      slide.classList.toggle('is-prev', d === n - 1 && n > 2);
      slide.inert = staged && d !== 0;
    });
    dots.forEach(function (dot, i) { if (i === current) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current'); });
    if (counter) counter.textContent = String(current + 1);
    if (progress) progress.style.transform = 'scaleX(' + (current + 1) / n + ')';
  }

  function go(index) {
    current = (index + n) % n;
    paint();
    if (!box.classList.contains('is-stage')) {
      var slide = slides[current];
      track.scrollTo({ left: slide.offsetLeft - track.offsetLeft - (track.clientWidth - slide.clientWidth) / 2, behavior: motionOn() ? 'smooth' : 'auto' });
    }
  }

  function layout() {
    box.classList.toggle('is-stage', wide.matches);
    if (wide.matches) track.scrollLeft = 0;
    paint();
  }
  if (wide.addEventListener) wide.addEventListener('change', layout);
  layout();

  box.querySelector('[data-prev]').addEventListener('click', function () { go(current - 1); });
  box.querySelector('[data-next]').addEventListener('click', function () { go(current + 1); });
  dots.forEach(function (dot, i) { dot.addEventListener('click', function () { go(i); }); });
  box.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    go(current + (e.key === 'ArrowRight' ? 1 : -1));
  });

  // Un clic à côté du panneau actif (sur un voisin en retrait) le fait venir au centre.
  track.addEventListener('click', function (e) {
    if (!box.classList.contains('is-stage') || e.target.closest('.slide.is-active')) return;
    var active = slides[current].getBoundingClientRect();
    if (e.clientX < active.left) go(current - 1);
    else if (e.clientX > active.right) go(current + 1);
  });

  var startX = null;
  track.addEventListener('pointerdown', function (e) { startX = box.classList.contains('is-stage') ? e.clientX : null; });
  track.addEventListener('pointerup', function (e) {
    if (startX === null) return;
    var dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 60) go(current + (dx < 0 ? 1 : -1));
  });

  var pending = false;
  track.addEventListener('scroll', function () {
    if (pending || box.classList.contains('is-stage')) return;
    pending = true;
    requestAnimationFrame(function () {
      pending = false;
      var middle = track.scrollLeft + track.clientWidth / 2;
      var best = 0;
      var distance = Infinity;
      slides.forEach(function (slide, i) {
        var center = slide.offsetLeft - track.offsetLeft + slide.clientWidth / 2;
        if (Math.abs(center - middle) < distance) { distance = Math.abs(center - middle); best = i; }
      });
      if (best !== current) { current = best; paint(); }
    });
  }, { passive: true });
});

/* annex.js */
/* Adresses avec ancre : ouvre les repliables (annexes, limites, légende) qui contiennent la cible, puis y amène la vue.
   Les liens de l'Explorer et des pages de domaine visent des chapitres rangés en annexe : sans cela ils tomberaient sur un bloc fermé. */
(function () {
  function openFor() {
    var id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    var el = id ? document.getElementById(id) : null;
    if (!el) return;
    var opened = false;
    for (var n = el; n; n = n.parentElement) {
      if (n.tagName === 'DETAILS' && !n.open) { n.open = true; opened = true; }
    }
    var auto = el.querySelector && el.querySelector('details[data-autoopen]');
    if (auto && !auto.open) { auto.open = true; opened = true; }
    if (opened) el.scrollIntoView();
  }
  window.addEventListener('hashchange', openFor);
  openFor();
})();

/* labfilter.js */
/* Filtre des pages de projets (catalogue et laboratoire) : sans JavaScript tout est visible ; avec, un clic filtre sur place
   (la page reste la même) et l'état vit dans l'adresse (#c=domaine), donc une porte de l'accueil ouvre déjà le bon filtre.
   Le catalogue a plusieurs rubriques (data-group) : une rubrique dont toutes les fiches sont masquées disparaît aussi.
   La recherche (data-filter-search) croise le domaine choisi et le texte visible de la fiche. */
(function () {
  var bar = document.querySelector('[data-filters]');
  var grids = Array.prototype.slice.call(document.querySelectorAll('[data-grid]'));
  if (!bar || !grids.length) return;
  var buttons = Array.prototype.slice.call(bar.querySelectorAll('[data-filter]'));
  var cards = [];
  grids.forEach(function (g) { cards = cards.concat(Array.prototype.slice.call(g.querySelectorAll('.lcard'))); });
  var groups = Array.prototype.slice.call(document.querySelectorAll('[data-group]'));
  var count = document.querySelector('[data-filter-count]');
  var lead = document.querySelector('[data-filter-lead]');
  var empty = document.querySelector('[data-filter-empty]');
  var search = document.querySelector('[data-filter-search]');
  var leads = {};
  try { leads = JSON.parse(document.querySelector('[data-filter-leads]').textContent); } catch (e) { /* pas de texte d'introduction */ }
  var known = buttons.map(function (b) { return b.getAttribute('data-filter'); });
  var current = 'all';
  var fold = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
  var texts = cards.map(function (c) { return fold(c.textContent); });

  function apply(id, push) {
    if (known.indexOf(id) < 0) id = 'all';
    current = id;
    var q = search ? fold(search.value.trim()) : '';
    var shown = 0;
    cards.forEach(function (c, i) {
      var ok = (id === 'all' || (' ' + c.getAttribute('data-cats') + ' ').indexOf(' ' + id + ' ') >= 0) && (!q || texts[i].indexOf(q) >= 0);
      c.hidden = !ok;
      if (ok) shown++;
    });
    groups.forEach(function (g) { g.hidden = !g.querySelector('.lcard:not([hidden])'); });
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === id)); });
    if (count) count.textContent = (shown === 1 ? count.getAttribute('data-tpl-one') : count.getAttribute('data-tpl-many')).replace('{n}', shown);
    if (lead) { lead.textContent = leads[id] || ''; lead.hidden = !leads[id]; }
    if (empty) empty.hidden = shown !== 0;
    if (push) {
      try { history.replaceState(null, '', id === 'all' ? location.pathname + location.search : '#c=' + id); } catch (e) { /* adresse non modifiable : le filtre reste actif */ }
    }
  }

  bar.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-filter]');
    if (b) apply(b.getAttribute('data-filter'), true);
  });
  if (search) search.addEventListener('input', function () { apply(current, false); });
  function fromHash() { var m = /^#c=([\w-]+)$/.exec(location.hash); apply(m ? m[1] : 'all', false); }
  window.addEventListener('hashchange', fromHash);
  fromHash();
})();

/* lightbox.js */
/* Agrandir une capture : les captures d'interface contiennent du petit texte, et la version de la page est réduite.
   Amélioration progressive : sans JavaScript l'image reste telle quelle. Boîte de dialogue native (focus piégé, Échap, retour du focus). */
(function () {
  if (!window.HTMLDialogElement) return;
  var body = document.body;
  var labelOpen = body.getAttribute('data-zoom-open') || 'Enlarge';
  var labelClose = body.getAttribute('data-zoom-close') || 'Close';
  var labelPrev = body.getAttribute('data-zoom-prev') || 'Previous image';
  var labelNext = body.getAttribute('data-zoom-next') || 'Next image';
  var labelCount = body.getAttribute('data-zoom-count') || '{i} / {n}';
  var labelFull = document.documentElement.lang === 'en' ? 'Actual size' : 'Taille réelle';
  var full = null;
  function setFull(on) {
    full.setAttribute('aria-pressed', String(on));
    dlg.classList.toggle('is-full', on);
  }
  var imgs = Array.prototype.slice.call(document.querySelectorAll('img[data-zoom]'));

  // Boîte de dialogue créée à la première ouverture (les pages sans capture agrandissable n'ont pas à la porter).
  // Les images d'une même galerie (data-gallery) se parcourent : flèches du clavier, boutons, balayage tactile.
  var dlg = null, big = null, cap = null, count = null, prev = null, next = null, opener = null, group = [], index = 0, touchX = null;
  function ensure() {
    if (dlg) return;
    dlg = document.createElement('dialog');
    dlg.className = 'lightbox';
    dlg.innerHTML = '<form method="dialog" class="lightbox__bar"><button class="lightbox__close" aria-label="' + labelClose + '"><span aria-hidden="true">×</span></button></form>'
      + '<button type="button" class="lightbox__full" aria-pressed="false">' + labelFull + '</button>'
      + '<figure class="lightbox__fig"><span class="lightbox__view"><img alt=""></span><figcaption></figcaption></figure>'
      + '<button type="button" class="lightbox__nav lightbox__nav--prev" aria-label="' + labelPrev + '"><span aria-hidden="true">‹</span></button>'
      + '<button type="button" class="lightbox__nav lightbox__nav--next" aria-label="' + labelNext + '"><span aria-hidden="true">›</span></button>'
      + '<p class="lightbox__count" aria-live="polite"></p>';
    document.body.appendChild(dlg);
    big = dlg.querySelector('img');
    cap = dlg.querySelector('figcaption');
    count = dlg.querySelector('.lightbox__count');
    prev = dlg.querySelector('.lightbox__nav--prev');
    next = dlg.querySelector('.lightbox__nav--next');
    prev.addEventListener('click', function () { go(-1); });
    next.addEventListener('click', function () { go(1); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    // Taille réelle : un clic sur l'image (ou le bouton) bascule, puis on fait défiler dans la capture.
    full = dlg.querySelector('.lightbox__full');
    full.addEventListener('click', function () { setFull(full.getAttribute('aria-pressed') !== 'true'); });
    big.addEventListener('click', function () { setFull(full.getAttribute('aria-pressed') !== 'true'); });
    dlg.addEventListener('close', function () { if (opener) opener.focus(); big.removeAttribute('src'); });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { go(-1); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { go(1); e.preventDefault(); }
    });
    // Balayage à un doigt ; à deux doigts, le navigateur garde le pincement (zoom).
    dlg.addEventListener('touchstart', function (e) { touchX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    dlg.addEventListener('touchend', function (e) {
      if (touchX === null || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - touchX;
      touchX = null;
      if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  function largest(img) {
    var best = img.currentSrc || img.src, w = 0;
    (img.getAttribute('srcset') || '').split(',').forEach(function (part) {
      var p = part.trim().split(/\s+/);
      var n = parseInt(p[1], 10);
      if (n > w) { w = n; best = p[0]; }
    });
    return best;
  }
  function clean(node) { return node ? node.textContent.replace(/\s+/g, ' ').trim() : ''; }

  function show(i) {
    var img = group[i];
    index = i;
    setFull(false);
    big.src = largest(img);
    big.alt = img.alt;
    var fig = img.closest('figure');
    var text = fig && fig.querySelector('[data-lb-cap]');
    var meta = fig && fig.querySelector('[data-lb-meta]');
    var legacy = fig && fig.querySelector('figcaption');
    cap.textContent = text ? clean(text) + (meta ? ' · ' + clean(meta) : '') : (legacy ? clean(legacy) : img.alt);
    var many = group.length > 1;
    prev.hidden = next.hidden = count.hidden = !many;
    count.textContent = many ? labelCount.replace('{i}', i + 1).replace('{n}', group.length) : '';
    var own = img.parentNode && img.parentNode.querySelector && img.parentNode.querySelector('.zoomable__btn');
    if (own) opener = own;
  }
  function go(step) {
    if (group.length < 2) return;
    show((index + step + group.length) % group.length);
  }
  function open(img, trigger) {
    ensure();
    opener = trigger;
    var name = img.getAttribute('data-gallery');
    group = name ? imgs.filter(function (x) { return x.getAttribute('data-gallery') === name; }) : [img];
    if (group.indexOf(img) < 0) group = [img];
    show(group.indexOf(img));
    dlg.showModal();
  }
  // Autres scripts (scènes de l'Explorer) : agrandir une image donnée, sans l'envelopper.
  window.V4 = window.V4 || {};
  window.V4.zoom = open;
  window.V4.zoomLabel = labelOpen;

  imgs.forEach(function (img) {
    var wrap = document.createElement('span');
    wrap.className = 'zoomable';
    img.parentNode.insertBefore(wrap, img);
    wrap.appendChild(img);
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'zoomable__btn';
    b.setAttribute('aria-label', labelOpen);
    b.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M12 3h5v5M8 17H3v-5M17 3l-5.5 5.5M3 17l5.5-5.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    b.addEventListener('click', function () { open(img, b); });
    // Un clic sur l'image elle-même agrandit aussi (le bouton reste l'accès au clavier).
    img.addEventListener('click', function () { open(img, b); });
    wrap.appendChild(b);
  });
})();

})();