/* Site des propals : travailler à plusieurs en direct sur une propal (15/12/2026).
   Ilian : « quand il y a 2 personnes qui travaillent en même temps sur une proposition commerciale, on voit la souris bouger
   un peu comme sur Figma. Qu'ils puissent travailler ensemble en temps réel. »
   - Connexion temps réel de Supabase (Realtime, protocole Phoenix 1.0.0, sans bibliothèque externe), en canal PRIVÉ
     « propal:<propriétaire>:<identifiant> » : seuls le propriétaire et ceux avec qui il partage peuvent y entrer
     (règles dans outils/supabase-partages.sql).
   - Ce fichier gère la connexion, qui est là, les curseurs des autres et la zone où chacun écrit. Les changements de la propal
     elle-même passent par app.js (événements « patch », « a-jour », « relire »).
   Rien n'est gardé : quand on quitte la propal, les autres voient le curseur disparaître. */
(function () {
  'use strict';
  // Une couleur par profil, dans l'ordre de comptes.js ; texte blanc lisible sur chacune (contraste 4,5:1 au moins, mesuré).
  const COULEURS = ['#c62a2f', '#3e63dd', '#0d7d72', '#b54708', '#8e4ec6', '#b42373', '#0b6e99', '#8a6d3b'];
  const ATTENTES = [1000, 2000, 5000, 10000, 20000];   // avant de se reconnecter, après une coupure
  const ABSENT = 45000, PRESENT = 15000, BATTEMENT = 25000;
  const moiSession = Math.random().toString(36).slice(2, 10);   // un onglet = une présence
  const reduit = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let C = null;                 // {sujet, moi, url, cle, jeton(), surMessage(evt, donnees, qui), surPresents(liste), surRejoint()}
  let ws = null, ref = 0, joinRef = null, joint = false, ferme = true, essais = 0;
  let minuteurBattement = null, minuteurRelance = null, minuteurPresent = null, minuteurJeton = null, dernierJeton = null;
  const PRESENTS = new Map();   // session → {qui, vu, curseur: {page, x, y} | null, focus: clé | null, el, cadre, pos}

  /* ---------- la connexion ---------- */
  const topic = () => 'realtime:' + C.sujet;
  function envoyerBrut(m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }
  function brancher() {
    if (!C || ferme) return;
    let adresse;
    try { adresse = C.url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(C.cle) + '&vsn=1.0.0'; } catch (e) { return; }
    const ce = ws = new WebSocket(adresse);
    ce.onopen = async () => {
      if (ce !== ws) return;
      let jeton;
      try { jeton = await C.jeton(); } catch (e) { ce.close(); return; }
      if (ce !== ws) return;
      dernierJeton = jeton;
      joinRef = String(++ref);
      // Le jeton de la personne connectée part avec l'entrée dans le canal : Supabase vérifie alors ses droits sur la propal.
      envoyerBrut({topic: topic(), event: 'phx_join', ref: joinRef, join_ref: joinRef, payload: {
        config: {broadcast: {ack: false, self: false}, presence: {key: '', enabled: false}, postgres_changes: [], private: true},
        access_token: jeton}});
      clearInterval(minuteurBattement);
      minuteurBattement = setInterval(() => envoyerBrut({topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref)}), BATTEMENT);
    };
    ce.onmessage = e => { if (ce === ws) recevoir(e.data); };
    ce.onclose = () => {
      if (ce !== ws) return;
      joint = false; ws = null;
      clearInterval(minuteurBattement);
      if (!ferme) relancer();
    };
    ce.onerror = () => { /* onclose suit */ };
  }
  function relancer(attente) {
    clearTimeout(minuteurRelance);
    minuteurRelance = setTimeout(brancher, attente || ATTENTES[Math.min(essais++, ATTENTES.length - 1)]);
  }
  function couper(attente) {
    joint = false;
    clearInterval(minuteurBattement); clearInterval(minuteurPresent); clearInterval(minuteurJeton);
    if (ws) { const w = ws; ws = null; try { w.close(); } catch (e) { /* rien */ } }
    if (!ferme) relancer(attente);
  }
  function recevoir(brut) {
    let m; try { m = JSON.parse(brut); } catch (e) { return; }
    if (!C || m.topic !== topic()) return;
    if (m.event === 'phx_reply' && m.ref === joinRef) {
      if (m.payload && m.payload.status === 'ok') {
        joint = true; essais = 0;
        envoyer('bonjour', {qui: C.moi});
        clearInterval(minuteurPresent);
        minuteurPresent = setInterval(() => { envoyer('present', {qui: C.moi}); nettoyer(); }, PRESENT);
        clearInterval(minuteurJeton);
        minuteurJeton = setInterval(rafraichirJeton, 60000);
        if (C.surRejoint) C.surRejoint();
      } else couper(60000);   // refus : les règles du direct ne sont pas encore dans Supabase, ou la propal n'est plus partagée
      return;
    }
    if (m.event === 'phx_error' || m.event === 'phx_close') { couper(); return; }
    if (m.event !== 'broadcast' || !m.payload) return;
    const evt = m.payload.event, d = m.payload.payload || {};
    const s = d.session;
    if (!s || s === moiSession) return;
    if (evt === 'aurevoir') { retirer(s); return; }
    const connu = PRESENTS.get(s);
    const p = connu || {curseur: null, focus: null, el: null, cadre: null, pos: null};
    if (d.qui && typeof d.qui === 'object') p.qui = {nom: String(d.qui.nom || ''), prenom: String(d.qui.prenom || ''), initiales: String(d.qui.initiales || '').slice(0, 3), couleur: /^#[0-9a-f]{6}$/i.test(d.qui.couleur) ? d.qui.couleur : COULEURS[0]};
    if (!p.qui) return;
    p.vu = Date.now();
    if (!connu) { PRESENTS.set(s, p); annoncerPresents(); }
    if (evt === 'bonjour') envoyer('present', {qui: C.moi});
    if (evt === 'curseur') { p.curseur = d.page ? {page: String(d.page), x: +d.x || 0, y: +d.y || 0} : null; animer(); }
    if (evt === 'focus') { p.focus = d.cle ? String(d.cle) : null; p.zone = null; animer(); }
    if (C.surMessage) C.surMessage(evt, d, p.qui);
    if (evt === 'patch' && PRESENTS.size) animer();   // le texte reçu agrandit la zone : son cadre suit
  }
  async function rafraichirJeton() {
    if (!joint || !C) return;
    try {
      const j = await C.jeton();
      if (j && j !== dernierJeton) { dernierJeton = j; envoyerBrut({topic: topic(), event: 'access_token', ref: String(++ref), join_ref: joinRef, payload: {access_token: j}}); }
    } catch (e) { /* la session a expiré : comptes.js le signale */ }
  }
  function envoyer(evt, donnees) {
    if (!joint) return false;
    envoyerBrut({topic: topic(), event: 'broadcast', ref: String(++ref), join_ref: joinRef,
      payload: {type: 'broadcast', event: evt, payload: Object.assign({session: moiSession}, donnees)}});
    return true;
  }

  /* ---------- qui est là ---------- */
  function retirer(s) {
    const p = PRESENTS.get(s);
    if (!p) return;
    if (p.el) p.el.remove();
    if (p.cadre) p.cadre.remove();
    PRESENTS.delete(s);
    annoncerPresents();
  }
  function nettoyer() { const t = Date.now(); for (const [s, p] of PRESENTS) if (t - p.vu > ABSENT) retirer(s); }
  function presents() { return [...PRESENTS.values()].filter(p => p.qui).map(p => p.qui); }
  function annoncerPresents() { if (C && C.surPresents) C.surPresents(presents()); }

  /* ---------- les curseurs et les zones des autres ---------- */
  // Un calque au-dessus des pages, qui ne prend aucun clic. Chaque curseur suit la page où il est : il bouge avec le défilement.
  let calque = null;
  function leCalque() {
    if (!calque || !calque.isConnected) {
      calque = document.createElement('div');
      calque.className = 'direct-calque';
      calque.setAttribute('aria-hidden', 'true');
      document.body.append(calque);
    }
    return calque;
  }
  // Flèche : picto « mouse-pointer-2 » de Lucide (licence ISC).
  const FLECHE = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z"/></svg>';
  function slideDe(cle) {
    const page = document.querySelector('#planches .page[data-cle="' + CSS.escape(cle) + '"]');
    if (!page || page.classList.contains('hors')) return null;
    return page.querySelector('.slide');
  }
  function zoneDe(cle) {
    for (const u of document.querySelectorAll('#planches .slide [data-u]')) if (u._cle === cle) return u;
    return null;
  }
  let image = null, avant = 0;
  function animer() { if (!image) { avant = performance.now(); image = requestAnimationFrame(dessiner); } }
  function dessiner(t) {
    image = null;
    const dt = Math.min(64, Math.max(0, t - avant)); avant = t;
    const planches = document.getElementById('planches');
    const vue = planches && planches.offsetParent ? planches.getBoundingClientRect() : null;
    let bouge = false;
    for (const p of PRESENTS.values()) {
      const couleur = p.qui.couleur;
      // Le curseur
      const sl = vue && p.curseur ? slideDe(p.curseur.page) : null;
      if (sl) {
        const r = sl.getBoundingClientRect(), k = r.width / 1280 || 1;
        const tx = r.left + p.curseur.x * k, ty = r.top + p.curseur.y * k;
        const dedans = tx >= vue.left - 4 && tx <= vue.right && ty >= vue.top - 4 && ty <= vue.bottom;
        if (!p.el) {
          p.el = document.createElement('div');
          p.el.className = 'direct-curseur';
          p.el.innerHTML = FLECHE + '<span class="direct-nom"></span>';
          leCalque().append(p.el);
        }
        p.el.style.setProperty('--c', couleur);
        p.el.querySelector('.direct-nom').textContent = p.qui.prenom || p.qui.nom;
        // Le curseur glisse vers sa cible (lissage exponentiel, environ 80 ms) : il suit sans à-coups entre deux messages.
        if (!p.pos || reduit()) p.pos = {x: tx, y: ty};
        else { const a = 1 - Math.exp(-dt / 80); p.pos.x += (tx - p.pos.x) * a; p.pos.y += (ty - p.pos.y) * a; }
        if (Math.abs(tx - p.pos.x) > 0.3 || Math.abs(ty - p.pos.y) > 0.3) bouge = true;
        p.el.style.transform = 'translate3d(' + p.pos.x.toFixed(1) + 'px,' + p.pos.y.toFixed(1) + 'px,0)';
        p.el.classList.toggle('vu', dedans);
      } else if (p.el) { p.el.classList.remove('vu'); p.pos = null; }
      // La zone où il écrit : un cadre à sa couleur, avec son prénom.
      if (vue && p.focus) {
        if (!p.zone || !p.zone.isConnected) p.zone = zoneDe(p.focus);
        const z = p.zone && !p.zone.closest('.page.hors') ? p.zone.getBoundingClientRect() : null;
        if (z && z.width) {
          if (!p.cadre) {
            p.cadre = document.createElement('div');
            p.cadre.className = 'direct-zone';
            p.cadre.innerHTML = '<span class="direct-nom"></span>';
            leCalque().append(p.cadre);
          }
          p.cadre.style.setProperty('--c', couleur);
          p.cadre.querySelector('.direct-nom').textContent = (p.qui.prenom || p.qui.nom) + ' écrit ici';
          Object.assign(p.cadre.style, {left: (z.left - 3) + 'px', top: (z.top - 3) + 'px', width: (z.width + 6) + 'px', height: (z.height + 6) + 'px'});
          p.cadre.classList.toggle('vu', z.bottom > vue.top && z.top < vue.bottom);
        } else if (p.cadre) p.cadre.classList.remove('vu');
      } else if (p.cadre) p.cadre.classList.remove('vu');
    }
    if (bouge) animer();
  }
  // Défilement, changement de taille, pages qui bougent : on replace.
  addEventListener('scroll', () => { if (PRESENTS.size) animer(); }, true);
  addEventListener('resize', () => { if (PRESENTS.size) animer(); });

  /* ---------- mon curseur et ma zone, envoyés aux autres ---------- */
  let dernierEnvoi = 0, enAttente = null, minuteurCurseur = null, dehors = true;
  function position(e) {
    const page = e.target && e.target.closest && e.target.closest('#planches .page');
    const sl = page && page.querySelector('.slide');
    if (!sl) return null;
    const r = sl.getBoundingClientRect(), k = r.width / 1280 || 1;
    return {page: page.dataset.cle, x: Math.round((e.clientX - r.left) / k), y: Math.round((e.clientY - r.top) / k)};
  }
  function envoyerCurseur() {
    minuteurCurseur = null;
    if (!enAttente) return;
    dernierEnvoi = performance.now();
    envoyer('curseur', enAttente);
    enAttente = null;
  }
  function sortir() { if (joint && !dehors) { dehors = true; clearTimeout(minuteurCurseur); minuteurCurseur = null; enAttente = {page: null}; envoyerCurseur(); } }
  document.addEventListener('pointermove', e => {
    if (!joint || !PRESENTS.size || e.pointerType === 'touch') return;
    const p = position(e);
    if (!p) { sortir(); return; }
    dehors = false;
    enAttente = p;
    // 20 positions par seconde au plus ; la dernière part toujours.
    const reste = 50 - (performance.now() - dernierEnvoi);
    if (reste <= 0) envoyerCurseur();
    else if (!minuteurCurseur) minuteurCurseur = setTimeout(envoyerCurseur, reste);
  }, {passive: true});
  document.documentElement.addEventListener('pointerleave', sortir);
  document.addEventListener('visibilitychange', () => { if (document.hidden) sortir(); });
  document.addEventListener('focusin', e => {
    const u = e.target;
    if (joint && u.matches && u.matches('#planches .slide [data-u]') && u._cle) envoyer('focus', {cle: u._cle});
  });
  document.addEventListener('focusout', e => {
    const u = e.target;
    if (joint && u.matches && u.matches('#planches .slide [data-u]')) envoyer('focus', {cle: null});
  });
  addEventListener('pagehide', () => { if (joint) envoyer('aurevoir', {}); });

  /* ---------- entrer, sortir ---------- */
  function ouvrir(conf) {
    if (C && !ferme && conf && C.sujet === conf.sujet) { Object.assign(C, conf); return; }
    fermer();
    C = conf; ferme = false; essais = 0;
    brancher();
  }
  function fermer() {
    if (joint) envoyer('aurevoir', {});
    ferme = true;
    couper();
    clearTimeout(minuteurRelance);
    for (const s of [...PRESENTS.keys()]) retirer(s);
    C = null;
  }
  const couleurDe = i => COULEURS[((i % COULEURS.length) + COULEURS.length) % COULEURS.length];
  window.DIRECT = {ouvrir, fermer, envoyer, presents, couleurDe, actif: () => joint, sujet: () => (C && !ferme ? C.sujet : null)};
})();
