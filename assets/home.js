/* Accueil : ouvre la ligne de projet visée par l'adresse (#etape-N) et fait fonctionner la démonstration d'approbation. */
(function () {
  function openFromHash() {
    var target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (target && target.tagName === 'DETAILS') target.open = true;
  }
  openFromHash();
  addEventListener('hashchange', openFromHash);
  document.querySelectorAll('[data-gate]').forEach(function (gate) {
    gate.addEventListener('click', function () {
      gate.disabled = true;
      gate.nextElementSibling.textContent = gate.dataset.done;
    });
  });
})();
