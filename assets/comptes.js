/* Profils des commerciaux et bibliothèque personnelle du site des propals (04/12/2026).
   Demande d'Ilian : « tu peux faire en sorte que chaque commercial […] puisse se connecter ? créer un profil sécurisé avec un mdp
   pour pouvoir récupérer depuis n'importe ou la propale qu'on a faite. Il faut qu'on puisse l'enregistrer dans bibliothèque et qu'on
   puisse la récupérer. Pour le moment, donne moi des mdp provisoirs pour chaque commercial […] il clique en haut a droite sur se
   connecter, il clique sur un profil de commercial a son nom, et je lui donne ensuite le mdp provisoir, qu'il doit changer en confirmant. »
   Choix d'Ilian : Supabase, « mais pour l'instant en local » ; chacun ne voit que ses propals ; un profil Ilian en plus des commerciaux.

   BRANCHÉ SUR SUPABASE (04/12/2026, projet créé par Ilian, région Irlande) :
   - Les comptes sont ceux qu'Ilian a créés dans Supabase (Authentication > Users), avec le mot de passe provisoire de chacun.
     Les mots de passe ne sont écrits nulle part dans le site : Supabase les vérifie.
   - Première connexion : tant que le compte n'a pas « mdp_change: true » dans ses métadonnées, le site demande un nouveau mot de
     passe (tapé deux fois) et l'envoie à Supabase, avec mdp_change: true.
   - La bibliothèque est la table public.propals (outils/supabase-propals.sql) : chacun ne lit, n'écrit et ne retire que ses propals
     (règles RLS dans la base, pas seulement dans ce fichier).
   - La clé ci-dessous est la clé « publishable » : elle est faite pour être dans une page web. La clé secrète (service_role) et le
     mot de passe de la base ne doivent JAMAIS être mis ici.
   - Les adresses des profils sont ici, car Supabase connecte par adresse e-mail. Ce fichier est en ligne depuis le 04/12/2026,
     avec l'accord d'Ilian (« Oui, publie ») : le dépôt GitHub étant public, ces adresses sont lisibles par tous.
   - Une adresse vide ou fausse se corrige dans la fenêtre de connexion ; celle qui marche est retenue par ce navigateur.
   - « Rester connecté » (17/12/2026, Ilian : « il puisse cocher une option "rester connecter" […] sans avoir a mettre son mot de
     passe a chaque fois ») : voir « la connexion » plus bas. Le mot de passe n'est jamais gardé.
   - Mot de passe oublié : Ilian remet un mot de passe provisoire dans Supabase (Users > le compte > Reset password ou
     « Update user ») et retire mdp_change des métadonnées (voir À lire.md). */
(function () {
  'use strict';
  const SUPA = {url: 'https://wzqsemgwrryvtiurdjhn.supabase.co', cle: 'sb_publishable_fFpwLpuyUhSwT7y39p4pyg_qv4V_dYW'};
  // Ilian : « les adresses mails c'est toujours @green-cube.fr ». Adresses relevées le 04/12/2026 sur la liste des comptes Supabase (capture d'Ilian).
  const PROFILS = [
    {id: 'ilian', nom: 'Ilian Laffitte', fonction: '', email: 'digital@green-cube.fr'},
    {id: 'philippe', nom: 'Philippe Arezes', fonction: 'Fondateur', email: 'philippe.arezes@green-cube.fr'},
    {id: 'gregory', nom: 'Grégory Bignaud', fonction: 'Directeur du développement commercial', email: 'gregory.bignaud@green-cube.fr'},
    {id: 'jean-paul', nom: 'Jean-Paul Otto', fonction: 'Chargé d’affaires', email: 'jean-paul.otto@green-cube.fr'},
    {id: 'laurent', nom: 'Laurent Dubois', fonction: 'Responsable grands comptes', email: 'laurent.dubois@green-cube.fr'},
    {id: 'salma', nom: 'Salma Chriquat', fonction: '', email: 'salma.chriquat@green-cube.fr'},
    {id: 'thomas-denis', nom: 'Thomas-Denis Da Rocha', fonction: '', email: 'thomas.denis@green-cube.fr'},
    {id: 'thomas-hocine', nom: 'Thomas Hocine', fonction: '', email: 'thomas.hocine@green-cube.fr'},
  ];
  const MIN = 8;
  const K_SESSION = 'gc-propals-v1:session', K_ADRESSES = 'gc-propals-v1:adresses', K_ACCES = 'gct-propals-acces';   // K_ACCES : l'accès au site (assets/acces.js)
  const lireJson = (k, s) => { try { return JSON.parse(s.getItem(k)); } catch (e) { return null; } };
  const profil = id => PROFILS.find(p => p.id === id) || null;
  const prenom = p => p.nom.split(' ')[0];
  const initiales = p => p.nom.split(/[\s-]+/).filter(Boolean).slice(0, 2).map(m => m[0]).join('').toUpperCase();
  const adresse = p => (lireJson(K_ADRESSES, localStorage) || {})[p.id] || p.email || '';
  function retenirAdresse(p, email) {
    const t = lireJson(K_ADRESSES, localStorage) || {};
    if (email === p.email) delete t[p.id]; else t[p.id] = email;
    try { localStorage.setItem(K_ADRESSES, JSON.stringify(t)); } catch (e) { /* rien */ }
  }

  /* ---------- appels à Supabase (sans bibliothèque externe) ---------- */
  function Refus(code, statut) { const e = new Error(code); e.code = code; e.statut = statut || 0; return e; }
  async function appel(chemin, o) {
    o = o || {};
    const h = Object.assign({apikey: SUPA.cle}, o.entetes || {});
    if (o.jeton) h.Authorization = 'Bearer ' + o.jeton;
    if (o.corps !== undefined) h['Content-Type'] = 'application/json';
    const ctl = new AbortController(), minuteur = setTimeout(() => ctl.abort(), o.delai || 25000);
    let r;
    try { r = await fetch(SUPA.url + chemin, {method: o.methode || 'GET', headers: h, body: o.corps === undefined ? undefined : JSON.stringify(o.corps), signal: ctl.signal, cache: 'no-store'}); }
    catch (e) { throw Refus(ctl.signal.aborted ? 'delai' : 'reseau'); }
    finally { clearTimeout(minuteur); }
    const texte = await r.text();
    let d = null;
    try { d = texte ? JSON.parse(texte) : null; } catch (e) { /* réponse vide ou non JSON */ }
    if (!r.ok) throw Refus((d && (d.error_code || d.code || d.error)) || 'http', r.status);
    return d;
  }
  // Les refus de Supabase, dits simplement.
  function francais(e) {
    const c = e && e.code, s = e && e.statut;
    if (c === 'reseau') return 'Impossible de joindre le serveur des propals. Vérifiez la connexion à internet. Si cela continue, le projet Supabase est peut-être en pause : Ilian peut le relancer depuis supabase.com.';
    if (c === 'delai') return 'Le serveur des propals ne répond pas. Réessayez dans un instant.';
    if (c === 'expire') return 'Votre connexion a expiré : reconnectez-vous en haut à droite.';
    if (c === 'invalid_credentials' || c === 'invalid_grant') return 'Adresse ou mot de passe incorrect.';
    if (c === 'over_request_rate_limit' || s === 429) return 'Trop d’essais d’un coup. Attendez quelques minutes, puis réessayez.';
    if (c === 'weak_password') return 'Ce mot de passe est trop simple. Choisissez-en un plus long ou plus varié.';
    if (c === 'same_password') return 'Choisissez un mot de passe différent de l’actuel.';
    if (c === 'reauthentication_needed') return 'Pour changer le mot de passe, déconnectez-vous, reconnectez-vous, puis recommencez.';
    if (c === 'email_not_confirmed') return 'Ce compte n’est pas encore confirmé dans Supabase. Voyez avec Ilian.';
    if (c === 'user_banned') return 'Ce compte est bloqué. Voyez avec Ilian.';
    if (s === 413) return 'Cette propal est trop lourde pour la bibliothèque (images trop lourdes ?).';
    if (c === 'connexion') return 'Connectez-vous d’abord, en haut à droite.';
    return `Le serveur des propals a refusé la demande${s ? ' (erreur ' + s + ')' : ''}. Réessayez ; si cela continue, prévenez Ilian.`;
  }

  /* ---------- la connexion ----------
     Sans la case « Rester connecté », elle reste dans cet onglet (sessionStorage) et se perd quand on le ferme.
     Avec la case, ce navigateur la garde (localStorage), ainsi que l'accès au site, jusqu'à « Se déconnecter ».
     Ce qui est gardé, c'est la connexion donnée par Supabase (elle se renouvelle toute seule), jamais le mot de passe. */
  const lireDans = nom => { try { return lireJson(K_SESSION, window[nom]); } catch (e) { return null; } };
  const ecrireDans = (nom, s) => { try { window[nom].setItem(K_SESSION, JSON.stringify(s)); return true; } catch (e) { return false; } };
  const retirerDe = (nom, k) => { try { window[nom].removeItem(k); } catch (e) { /* rien */ } };
  const accesRetenu = () => { try { return !!localStorage.getItem(K_ACCES); } catch (e) { return false; } };
  const session = () => lireDans('sessionStorage') || lireDans('localStorage');
  // rester : la case, au moment de se connecter. Sans valeur (connexion renouvelée, mot de passe changé), on garde là où elle est déjà.
  function garder(s, rester) {
    const longtemps = rester === undefined ? !lireDans('sessionStorage') && !!lireDans('localStorage') : rester;
    if (longtemps && ecrireDans('localStorage', s)) {
      retirerDe('sessionStorage', K_SESSION);
      try { const a = sessionStorage.getItem(K_ACCES); if (a) localStorage.setItem(K_ACCES, a); } catch (e) { /* rien */ }
      return;
    }
    if (longtemps || rester === false) retirerDe('localStorage', K_SESSION);   // navigateur plein, ou case décochée : cet onglet seulement
    ecrireDans('sessionStorage', s);
  }
  function oublier() { retirerDe('sessionStorage', K_SESSION); retirerDe('localStorage', K_SESSION); }
  function depuis(d, id) {
    return {profil: id, uid: d.user.id, email: d.user.email, acces: d.access_token, rafraichir: d.refresh_token,
      expire: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
      provisoire: !(d.user.user_metadata && d.user.user_metadata.mdp_change === true)};
  }
  const entrer = (email, mdp) => appel('/auth/v1/token?grant_type=password', {methode: 'POST', corps: {email, password: mdp}});
  function actuel() { const s = session(); return s && s.uid && s.acces ? profil(s.profil) : null; }
  function signaler() { rendreBarre(); window.dispatchEvent(new CustomEvent('compte-change', {detail: actuel()})); }
  function expiree() { oublier(); signaler(); annoncer(francais(Refus('expire')), true); return Refus('expire'); }
  // Plusieurs onglets partagent la même connexion : un seul la renouvelle à la fois, les autres reprennent le résultat.
  async function unSeulOnglet(f) {
    let commence = false;
    const g = () => { commence = true; return f(); };
    if (!navigator.locks) return g();
    try { return await navigator.locks.request('gc-propals-session', g); }
    catch (e) { if (commence) throw e; return g(); }
  }
  let renouvellement = null;
  async function jeton() {
    const s = session();
    if (!s || !s.acces) throw Refus('connexion');
    if (s.expire - 60 > Date.now() / 1000) return s.acces;
    if (!renouvellement) renouvellement = unSeulOnglet(async () => {
      const a = session();   // relue ici : un autre onglet vient peut-être de la renouveler, ou de se déconnecter
      if (!a || !a.acces) throw Refus('connexion');
      if (a.expire - 60 > Date.now() / 1000) return a.acces;
      let d;
      try { d = await appel('/auth/v1/token?grant_type=refresh_token', {methode: 'POST', corps: {refresh_token: a.rafraichir}}); }
      catch (e) { if (e.statut >= 400 && e.statut < 500 && e.statut !== 429) throw expiree(); throw e; }   // 429 : trop de demandes, on réessaiera
      const n = depuis(d, a.profil), la = session();
      if (!la || la.uid !== n.uid) throw Refus('connexion');   // déconnexion pendant l'appel : on ne reconnecte pas
      garder(n); return n.acces;
    }).finally(() => { renouvellement = null; });
    return renouvellement;
  }
  async function rest(chemin, o) {
    try { return await appel('/rest/v1/' + chemin, Object.assign({}, o, {jeton: await jeton()})); }
    catch (e) { if (e.statut === 401) throw expiree(); throw e; }
  }
  function deconnecter() {
    const s = session();
    oublier(); retirerDe('localStorage', K_ACCES);   // cet ordinateur ne retient plus rien : ni le profil, ni l'accès au site
    signaler();
    if (s && s.acces) appel('/auth/v1/logout?scope=local', {methode: 'POST', jeton: s.acces}).catch(() => {});
  }

  // Connexion ou déconnexion dans un autre onglet (avec « Rester connecté ») : celui-ci suit. Une connexion renouvelée ne change rien.
  window.addEventListener('storage', e => {
    if (e.key !== K_SESSION || e.storageArea === sessionStorage || lireDans('sessionStorage')) return;
    const qui = t => { try { return JSON.parse(t).uid || null; } catch (x) { return null; } };
    if (qui(e.oldValue) !== qui(e.newValue)) signaler();
  });

  // La bibliothèque du profil connecté, et depuis le 15/12/2026 les propals que des collègues partagent avec lui
  // (table « partages », outils/supabase-partages.sql) : il peut les lire et les modifier, pas les ajouter ni les retirer.
  // Tant que ce SQL n'a pas été lancé dans Supabase, tout marche comme avant (colonne modifie_par et fonction absentes : on s'en passe).
  const humain = f => async (...a) => { try { return await f(...a); } catch (e) { throw new Error(francais(e)); } };
  const moi = () => { const s = session(); if (!s || !s.uid) throw Refus('connexion'); return s.uid; };
  const q = encodeURIComponent;
  const CHAMPS = 'id,proprietaire,client,projet,solutions,modifie,enregistre';
  let sansModifiePar = false;   // colonne absente (SQL pas encore lancé) : on ne la redemande plus jusqu'au prochain chargement
  async function lister(filtre, ordre) {
    if (!sansModifiePar) {
      try { return (await rest(`propals?select=${CHAMPS},modifie_par&${filtre}&order=${ordre}`)) || []; }
      catch (e) { if (e.statut !== 400) throw e; sansModifiePar = true; }
    }
    return (await rest(`propals?select=${CHAMPS}&${filtre}&order=${ordre}`)) || [];
  }
  const resumeDe = (propal, resume) => ({client: resume.client || null, projet: resume.projet || null, solutions: resume.solutions || [], modifie: propal.modifie || null});
  let collegues = null;          // uid → profil (ou {nom: adresse}) des collègues liés par un partage, lu une fois par connexion
  const BIBLIO = {
    liste: humain(async () => lister('proprietaire=eq.' + q(moi()), 'enregistre.desc')),
    // Les propals des collègues qui les partagent avec moi, les plus récemment modifiées d'abord.
    partagees: humain(async () => {
      try { return await lister('proprietaire=neq.' + q(moi()), 'modifie.desc.nullslast'); }
      catch (e) { if (e.statut === 400 || e.statut === 404) return []; throw e; }
    }),
    collegues: humain(async () => {
      if (collegues) return collegues;
      let r = [];
      try { r = (await rest('rpc/mes_collegues', {methode: 'POST', corps: {}})) || []; }
      catch (e) { if (e.statut !== 404 && e.statut !== 400) throw e; }
      collegues = {};
      for (const x of r) collegues[x.uid] = PROFILS.find(p => p.email.toLowerCase() === String(x.email || '').toLowerCase()) || {id: '', nom: x.email || 'Un collègue'};
      return collegues;
    }),
    lire: humain(async (id, proprietaire) => {
      const r = await rest(`propals?select=contenu&id=eq.${q(id)}&proprietaire=eq.${q(proprietaire || moi())}`);
      return r && r[0] ? r[0].contenu : null;
    }),
    // Ma propal, la première fois : on l'ajoute (ou on la remplace).
    enregistrer: humain(async (propal, resume) => {
      const quand = new Date().toISOString();
      await jeton();
      await rest('propals?on_conflict=proprietaire,id', {methode: 'POST', entetes: {Prefer: 'resolution=merge-duplicates,return=minimal'},
        corps: Object.assign({id: String(propal.id), proprietaire: moi(), enregistre: quand, contenu: propal}, resumeDe(propal, resume))});
      return quand;
    }),
    // Une propal déjà en ligne, à moi ou partagée avec moi : on la met à jour. Faux si elle n'y est plus (retirée, ou plus partagée).
    maj: humain(async (proprietaire, propal, resume) => {
      const r = await rest(`propals?proprietaire=eq.${q(proprietaire)}&id=eq.${q(propal.id)}&select=id`, {methode: 'PATCH',
        entetes: {Prefer: 'return=representation'}, corps: Object.assign({contenu: propal}, resumeDe(propal, resume))});
      return !!(r && r.length);
    }),
    supprimer: humain(async id => { await rest(`propals?id=eq.${q(id)}&proprietaire=eq.${q(moi())}`, {methode: 'DELETE', entetes: {Prefer: 'return=minimal'}}); }),
  };
  window.addEventListener('compte-change', () => { collegues = null; });

  /* ---------- barre du haut : « Se connecter » ou le profil connecté ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  function rendreBarre() {
    const zone = document.getElementById('compte');
    if (!zone) return;
    const p = actuel();
    zone.innerHTML = p
      ? `<button type="button" class="compte-puce" data-compte="menu" aria-haspopup="menu" aria-expanded="false"><span class="compte-ini" aria-hidden="true">${esc(initiales(p))}</span><span class="compte-nom">${esc(prenom(p))}</span></button>
         <div class="compte-menu" role="menu" hidden><p class="compte-qui">${esc(p.nom)}</p>
           <button type="button" role="menuitem" data-compte="changer">Changer mon mot de passe</button>
           <button type="button" role="menuitem" data-compte="deconnexion">Se déconnecter</button></div>`
      : '<button type="button" class="btn btn-compte" data-compte="connexion">Se connecter</button>';
  }
  function menu(ouvrir) {
    const m = document.querySelector('#compte .compte-menu'), b = document.querySelector('#compte .compte-puce');
    if (!m) return;
    m.hidden = !ouvrir; b.setAttribute('aria-expanded', String(!!ouvrir));
    if (ouvrir) m.querySelector('button').focus();
  }

  /* ---------- fenêtre de connexion ---------- */
  let dlg = null, choisi = null, attente = null;   // attente : connexion avec le mot de passe provisoire, pas encore validée
  function fenetre() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.id = 'connexion';
    dlg.setAttribute('aria-labelledby', 'connexion-titre');
    document.body.append(dlg);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // clic sur le fond : on ferme
    dlg.addEventListener('close', () => { attente = null; if (choisi) delete choisi.provisoire; });
    return dlg;
  }
  const champ = (id, libelle, auto, type, valeur, aide) => `<label class="cx-champ" for="${id}"><span>${libelle}</span><input id="${id}" type="${type || 'password'}" autocomplete="${auto}"${valeur ? ` value="${esc(valeur)}"` : ''}${aide ? ` placeholder="${esc(aide)}"` : ''} required${type === 'email' ? ' spellcheck="false" autocapitalize="off"' : ''}></label>`;
  function etape(nom) {
    const d = fenetre(), p = choisi;
    const fermer = '<button type="button" class="cx-fermer" data-compte="fermer" aria-label="Fermer">×</button>';
    if (nom === 'profils') {
      d.innerHTML = `<div class="cx">${fermer}<h2 id="connexion-titre">Se connecter</h2><p class="cx-sous">Choisissez votre profil.</p>
        <div class="cx-profils">${PROFILS.map(x => `<button type="button" class="cx-profil" data-profil="${esc(x.id)}"><span class="compte-ini" aria-hidden="true">${esc(initiales(x))}</span><span><b>${esc(x.nom)}</b>${x.fonction ? `<small>${esc(x.fonction)}</small>` : ''}</span></button>`).join('')}</div></div>`;
    } else if (nom === 'mdp') {
      const a = adresse(p);
      d.innerHTML = `<form class="cx" data-form="mdp" novalidate>${fermer}<button type="button" class="cx-retour" data-compte="retour">← Changer de profil</button>
        <h2 id="connexion-titre">${esc(p.nom)}</h2><p class="cx-sous">Tapez votre mot de passe. La première fois, c’est le mot de passe provisoire donné par Ilian.</p>
        ${champ('cx-email', 'Adresse e-mail', 'username', 'email', a, 'prenom.nom@green-cube.fr')}
        ${champ('cx-mdp', 'Mot de passe', 'current-password')}
        <label class="cx-rester"><input type="checkbox" id="cx-rester"${accesRetenu() ? ' checked' : ''}><span>Rester connecté<small>À ne pas cocher sur un ordinateur partagé.</small></span></label><p class="cx-erreur" role="alert"></p>
        <button type="submit" class="btn btn-noir cx-ok">Se connecter</button></form>`;
    } else if (nom === 'nouveau' || nom === 'changer') {
      d.innerHTML = `<form class="cx" data-form="${nom}" novalidate>${fermer}
        <h2 id="connexion-titre">${nom === 'nouveau' ? `Bienvenue, ${esc(prenom(p))}` : 'Changer mon mot de passe'}</h2>
        <p class="cx-sous">${nom === 'nouveau' ? 'Ce mot de passe était provisoire. Choisissez le vôtre, puis tapez-le une deuxième fois pour le confirmer.' : 'Tapez votre mot de passe actuel, puis le nouveau deux fois.'}</p>
        ${nom === 'changer' ? champ('cx-actuel', 'Mot de passe actuel', 'current-password') : ''}
        ${champ('cx-nouveau', 'Nouveau mot de passe', 'new-password')}${champ('cx-confirme', 'Confirmez le mot de passe', 'new-password')}
        <p class="cx-regle">${MIN} caractères au moins.</p><p class="cx-erreur" role="alert"></p>
        <button type="submit" class="btn btn-noir cx-ok">Enregistrer mon mot de passe</button></form>`;
    }
    const vide = [...d.querySelectorAll('input')].find(i => !i.value);
    const f = vide || d.querySelector('input, .cx-profil');
    if (f) f.focus();
  }
  function ouvrirFenetre(nom) {
    const d = fenetre();
    if (nom === 'changer') choisi = Object.assign({}, actuel());
    etape(nom);
    if (!d.open) d.showModal();
  }
  const erreur = (f, t) => { const e = f.querySelector('.cx-erreur'); e.textContent = t; };
  async function soumettre(f) {
    const v = id => (f.querySelector('#' + id) || {}).value || '';
    const bouton = f.querySelector('.cx-ok');
    bouton.disabled = true;
    try {
      if (f.dataset.form === 'mdp') {
        const email = v('cx-email').trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erreur(f, 'Tapez votre adresse e-mail (prenom.nom@green-cube.fr).');
        if (!v('cx-mdp')) return erreur(f, 'Tapez votre mot de passe.');
        choisi.rester = f.querySelector('#cx-rester').checked;
        let d;
        try { d = await entrer(email, v('cx-mdp')); }
        catch (e) { erreur(f, francais(e)); if (e.code === 'invalid_credentials' || e.code === 'invalid_grant') f.querySelector('#cx-mdp').select(); return; }
        retenirAdresse(choisi, email);
        const s = depuis(d, choisi.id);
        if (s.provisoire) { attente = s; choisi.provisoire = v('cx-mdp'); etape('nouveau'); return; }
        garder(s, choisi.rester); dlg.close(); signaler(); annoncer(`Bonjour ${prenom(choisi)}, vous êtes connecté.`);
        return;
      }
      const n = v('cx-nouveau'), c = v('cx-confirme');
      let s;
      if (f.dataset.form === 'changer') {
        const ici = session();
        if (!ici) return erreur(f, francais(Refus('expire')));
        if (!v('cx-actuel')) return erreur(f, 'Tapez votre mot de passe actuel.');
        try { s = depuis(await entrer(ici.email, v('cx-actuel')), ici.profil); }
        catch (e) { return erreur(f, e.code === 'invalid_credentials' || e.code === 'invalid_grant' ? 'Le mot de passe actuel est incorrect.' : francais(e)); }
      } else {
        s = attente;
        if (!s) { etape('mdp'); return; }
      }
      if (n.length < MIN) return erreur(f, `Le nouveau mot de passe doit faire ${MIN} caractères au moins.`);
      if (n !== c) return erreur(f, 'Les deux mots de passe ne sont pas identiques.');
      if (n === (f.dataset.form === 'nouveau' ? choisi.provisoire : v('cx-actuel'))) return erreur(f, f.dataset.form === 'nouveau' ? 'Choisissez un mot de passe différent du provisoire.' : 'Choisissez un mot de passe différent de l’actuel.');
      try { await appel('/auth/v1/user', {methode: 'PUT', jeton: s.acces, corps: {password: n, data: {mdp_change: true}}}); }
      catch (e) { return erreur(f, francais(e)); }
      s.provisoire = false;
      garder(s, choisi.rester); attente = null; delete choisi.provisoire;   // sans la case (mot de passe changé) : on garde comme avant
      dlg.close(); signaler(); annoncer(f.dataset.form === 'nouveau' ? `Votre mot de passe est enregistré. Bonjour ${prenom(choisi)} !` : 'Votre nouveau mot de passe est enregistré.');
    } catch (e) {
      erreur(f, 'Une erreur est survenue : ' + e.message);
    } finally { bouton.disabled = false; }
  }
  function annoncer(t, alerte) { if (typeof window.gcMessage === 'function') window.gcMessage(t, !!alerte); }

  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-compte], [data-profil]');
    const m = document.querySelector('#compte .compte-menu');
    if (m && !m.hidden && !(e.target.closest && e.target.closest('#compte'))) menu(false);
    if (!t) return;
    const a = t.dataset.compte;
    if (t.dataset.profil) { choisi = Object.assign({}, profil(t.dataset.profil)); etape('mdp'); }
    else if (a === 'connexion') ouvrirFenetre('profils');
    else if (a === 'retour') etape('profils');
    else if (a === 'fermer') dlg.close();
    else if (a === 'menu') menu(m.hidden);
    else if (a === 'changer') { menu(false); ouvrirFenetre('changer'); }
    else if (a === 'deconnexion') { menu(false); deconnecter(); annoncer('Vous êtes déconnecté.'); }
  });
  document.addEventListener('submit', e => { const f = e.target.closest('#connexion form'); if (f) { e.preventDefault(); soumettre(f); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = document.querySelector('#compte .compte-menu'); if (m && !m.hidden) { menu(false); document.querySelector('#compte .compte-puce').focus(); } } });

  // Pour le direct (assets/direct.js) : l'adresse du serveur, la clé publique, le jeton de la personne connectée.
  const direct = {url: SUPA.url, cle: SUPA.cle, jeton};
  const uid = () => { const s = session(); return s && s.acces ? s.uid : null; };
  window.COMPTES = {PROFILS, actuel, deconnecter, ouvrir: () => ouvrirFenetre('profils'), biblio: BIBLIO, prenom, initiales, uid, direct, enLigne: true};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', rendreBarre); else rendreBarre();
})();
