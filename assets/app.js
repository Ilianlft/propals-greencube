/* Site des propals Green Cube (V1).
   Tout se passe dans le navigateur : rien n'est envoyé en ligne. La propal en cours est gardée dans ce
   navigateur (localStorage) et peut être enregistrée dans un fichier .json pour la rouvrir ailleurs.
   Seules les zones prévues sont modifiables : textes entre crochets, cases à cocher, emplacements d'image.
   La mise en page, les photos et les couleurs viennent des pages sources (outils/assembler.js). */
'use strict';
(() => {
const D = window.PROPAL_DATA;
// Styles propres aux modules (tableaux serrés, pictos, petites étiquettes), placés après propal.css comme dans les sources.
document.head.append(Object.assign(document.createElement('style'), {textContent: D.styles}));
const ANC = window.ANCIENNES_PROPALS || {fiches: [], source: ''};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const NB = ' ';
const pad = n => String(n).padStart(2, '0');
const fmt = n => new Intl.NumberFormat('fr-FR', {maximumFractionDigits: 2}).format(n).replace(/[   ]/g, NB);
const nombre = s => {
  const m = String(s ?? '').replace(/[\s  ]/g, '').replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : null;
};
const isoDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateFR = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || ''); };
const isoDepuisFR = t => { const m = String(t).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : null; };

/* ---------- stockage dans le navigateur ---------- */
const K_INDEX = 'gc-propals-v1:index', K_DERNIERE = 'gc-propals-v1:derniere', kPropal = id => 'gc-propals-v1:p:' + id;
const K_BUNDLES = 'gc-propals-v1:bundles';          // le matériel enregistré comme bundle, proposé dans toutes les propals
const STOCK = {
  lire(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  ecrire(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  retirer(k) { try { localStorage.removeItem(k); } catch (e) { /* rien à faire */ } },
};

/* ---------- réglages ---------- */
// Les 5 pages de la propal courte sont le cadre de toute propal : ce sont elles qu'on voit quand rien n'est coché.
const GEN = D.sources.find(s => s.type === 'commun');
const MODULES = D.sources.filter(s => s.type === 'module');
// Les fiches produits : une page par produit, à cocher. Elles forment une partie à elles quand au moins une est cochée.
const FICHES = D.sources.find(s => s.type === 'fiches');
const FAMILLES = FICHES ? [...new Set(FICHES.slides.map(s => s.data.famille).filter(Boolean))] : [];
const COUPURE = GEN.slides.findIndex(s => /^\(03\)/.test(s.nom));        // les solutions s'insèrent avant (03) Notre offre
// La page « Matériel proposé » (bundle) : le matériel choisi dans le panneau, avec ses quantités. Au-delà de 10 produits, elle passe sur plusieurs pages
// (10 et non 12 depuis le 04/11/2026 : en nouvelle charte, six lignes par colonne étaient trop serrées).
// Depuis le 04/12/2026, une page par solution (télécom, cybersécurité, sécurité…) : 12 pages au plus pour 64 fiches et 20 lignes sans fiche.
const BUNDLE = {cle: 'bundle', type: 'bundle', titre: 'Matériel proposé', court: 'Matériel proposé'};
const PAR_PAGE = 10, NB_PAGES_BUNDLE = 12, MAX_AUTRES = 20;
// La page « Récapitulatif » (02/12/2026, Ilian : « à chaque fois que je coche quelque chose, je veux qu'à la fin de chaque propal,
// il y ait une page constante d'un récapitulatif […] un tableau qui récapitule ce qu'on prend »). Toujours après le comparatif.
// Elle se remplit seule avec ce qui est coché dans les pages gardées pour le PDF : cases des pages, matériel et quantités,
// options du bandeau des pages (data-option), matériel proposé, fiches, solutions ajoutées au comparatif, formules retenues.
// Deux colonnes par page ; au-delà, des pages « (suite) ».
const RECAP = {cle: 'recap', type: 'recap', titre: 'Récapitulatif', court: 'Récapitulatif'};
const NB_PAGES_RECAP = 4;
const NOTE_RECAP = 'Cette page se remplit toute seule et sort toujours en fin de propal. Tout ce qui est coché dans la propal y arrive, rangé en quatre blocs : achat, location, abonnement, maintenance. Le type de chaque ligne est choisi par le site : un clic sur la pastille de couleur à gauche de la ligne le change. Chaque ligne a son nom et sa quantité, pas de prix : le prix se tape à la main dans le sous-total de chaque bloc, avec « / mois » ou « / an » à côté (l’achat se paie une fois). Chaque sous-total remplit sa formule dans « Notre offre », et un prix tapé et retenu dans « Notre offre » revient ici. Les solutions ajoutées au comparatif y ont déjà leur prix : ne les comptez pas dans le sous-total. En bas, les totaux (à payer une fois, par mois, par an) s’additionnent seuls et se tapent aussi à la main. La quantité se tape dans la ligne ; quand elle vient d’une page (liste du matériel, bloc 5), la saisie y retourne aussi. Une page retirée du PDF n’y compte pas. Rien de coché : la page ne sort pas dans le PDF.';
let RECAP_PAGES = [[[], []]], RECAP_NB = 0, RECAP_LIGNES = new Map(), RECAP_SOMMES = {}, RECAP_MANQUE = {prix: 0, qte: 0};
// Les quatre types du récapitulatif (03/12/2026) : chacun sa couleur (du plus foncé au plus clair : vert profond, olive, citron,
// blanc cerclé), son picto Lucide (licence ISC : tag, calendar-clock, refresh-cw, wrench) et sa façon de payer.
const TYPES_RECAP = ['achat', 'location', 'abonnement', 'maintenance'];
const TYPE_RECAP = {
  achat: {nom: 'Achat', quand: 'payé une fois', mois: false},
  location: {nom: 'Location', quand: 'par mois', mois: true},
  abonnement: {nom: 'Abonnement', quand: 'par mois', mois: true},
  maintenance: {nom: 'Maintenance', quand: 'par mois', mois: true},
};
const LUCIDE_RECAP = {
  achat: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="C"/>',
  location: '<path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h5"/><path d="M17.5 17.5 16 16.3V14"/><circle cx="16" cy="16" r="6"/>',
  abonnement: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  maintenance: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>',
};
const PICTO_RECAP = {achat: '#b4c946', location: '#ffffff', abonnement: '#010506', maintenance: '#0e2725'};
const ICONES_RECAP = Object.fromEntries(TYPES_RECAP.map(T => [T, 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="${PICTO_RECAP[T]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LUCIDE_RECAP[T].replace('fill="C"', `fill="${PICTO_RECAP[T]}"`)}</svg>`)]));
// Le matériel ajouté à la main n'a pas de photo : un picto Lucide « package » (licence ISC), en noir sur l'aplat citron.
const PICTO_COLIS = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAYAAABS3GwHAAAN6UlEQVR4nOydW6xcVRnHv7Vn5hxIEJCb4CVpJOoDYiLogxrtNF6TRh5QLibGtIliKeADPijY2J4XTYwkPqhINUFDBDVofDDxwWiniYIQqCRWSFQMJFqIheCDQM/Mmb341szep9P2nH1m9l6Xb+31/yUnM3PaM7P3mvVf3/9b14wASJiMAEgYCAAkDQQAkgYCAEkDAYCkgQBA0kAAIGm6BPzQPaufZXlfa7X95C91f/qoBuVvlNKHzWM+HB4g4BxFwB1c6blC7z9Z0RdDKVoxjxCDOyAAFzSs+GeiBiYyQAj2gQAski0tHdCa9pNDTFSAEOwBAdjAeou/NRCCHToE6mMqfqdzL1f+A/xqG/mln3U7SqseJwlrzxCoBSJATVRv+ZDPFr8KRIP6YBxgQYzPV70lLaXyG0zeYa7JXBuBhUAEmJcAPr8uiAjzgxxgK8L6/LogP5gTRIAKJPn8uiAaVIMcYAMk+vy6ID+oBhFgloh8fl0QEU4FOYAhTp9fF+QHMyQfAdrg8+uCaJBwDtAmn18X5AcpCsDYHW71XU9a2xw10DrbMfkZDdXkh5+XU59DkLIQ0rFAwRNcU/HVCq2dGFT9Lx8zSquY2KI8G2x1nW0hBQFcxK3bn/nxcgpEHa8tQggJ5AetFkDWW7qPTf5nKRjztfpVQAhuaacAjN3J9P1sbi+jIDSv+LOU3hxCsE+7xgFO7c9/HXlnkuDuprXVFZt97Ho8Hpgf03/PL/sUhlaOH7QmAoTuz/fZQsIW2SP6btDw/fnTbk2fFcJ8luk+DdV12qZu03gjQCTdmq5BftCM+HKA4PN23Pj8uiA/aEZUFsj4fKXysF6f6AgtZX8nYYiwRfzdxGaLoogAk0LNOlzxRczUfJ/K81v5esaUj/9IwjDRgK9rJWBEMBH6wCQimGsRjmwBFHaHn+0iWXS5pf0wX9tnqNt5kcbjoySM0hbxdZq9RvvknyiEIFMA8czPv4ib2U9lve5btFLHKc//TYJAfrA14nqBYp6fP+0N6d5D9MpzJBCMH5yJmAggzOfXhSNXfgvyg00RZ4vCC0Cuz6+LyQ8+wvd0I/KDTREjhHACaP86XJMffHqSH2TZf5EfbEjw/CBIDpDiOlxF6q581P020cvPk0BSzQ+8RgABPv9RVrzx5u8k/7yf84O9RX7wJxJGqvmBNwGEbWHWpy/s0/n4Qcq6D6lMnc//8A7yS6/ID64v8oO/kTAk5Ac+ReBeAEGT3E3m7eTjf3Hle4A62TE2oO9mf3Iu+eXiIj94c5Ef/IcEISA/4DrT7VPWe9Z1buBWAJMZm3kQy2M8pR4Nd1cWYJ4fYTF8j79oUw4fJN9ouopzg89PW7yzniIavUyCCGyLtnEHyS7X0cCZAKaTovS95J1pq69Hqz+e8w/GXMB/oF73gUzThfz6SvKPGT+4ma3ZiCvcQySMwEJwaomcCCCM3284TXk8fpHzg19xJXyY84ML+DdvJ78scdT6KNvF6zg/OM7X8yQJI2B+YOzQYRd2yEk36HSFli8cLUzp9W7i/GA/l9AbKQAswh/mef4jGo0eJYGEaOTMdG+yjPX1AD7ng099/uoOJ6uyRqODem34Vv6Mb1IAdK6/wPnBI1ye3yI65xISRoj1B9PxI7tYtUD+WoWFfX5dTH7we84PfhYwP/iA6oyRH0zZZjsfsBpS3FufwOtwu8sfVxndRlrvpDAc1abFHQ4fJIH4Wp9s0wpZiwDFzffJCULW4ebjpzk5vZ/HD57n2H81+d976BL+5q/n8YM38fjBc9yNe4wE4Wv8wGYUsKYkV62/4B0HzmbR38mt3T4KRFE23+WnL5BAXM75shUFrEQAt62/36HxBVjjazrEXZa/4J4Ekx+EmF9kRtn3FPnBwySIok7sIldY6ha1Y4GyrvF828gdcteXjscv8PjBL7kMHinGD95GflnmSPAxLp9ri/GDpygknqa+8D1vY9H/hBpiJYz47Pcvu93EbsTU6+3h/GA/abqUAsBdpwdzyg9yN+7j5JMAG5XZsEHNI8D0xneRP/ok1xaZ+UWPcSt8N1+fefUh8s/VLIKbivL5K79+lVwScmGTBRvUeCAsy/I+BUD4/pSvcITax12WV3AT9XMKQFE+T3PX7e3kiMm+rIE3KmtK9JvjihbCcPhkPhreqHO1k73bb8k/53HLfBeXzxO0tHQt2SL4OWtTbDS+zS2Q+wR4XuTuP6PH/2Bb9FMePzjOEeE97NTPIb9cyp97Q9bpXqY72TG2afW2bRG3jltR00S4VadEit+fcjT6vh6NLudE/hsUAE36i5wfPF6UzwWL/K2EfVld0DiL9jvzczFEb9u9tHRFptVerpR7KQz/06RWaLT6nar/FHqx/FY07QlqtQBKRAuhs7xTdehWDl+foDA8Ucwv+vUpvw1+/sJ8QABzIv78297yLYpyrnDqYgoAW6N7ePzgB6Q758dQ8UsggAURfprJOWw57mDLcSeBuWgqgFYlwfMgfPzg/yzOr7EluZIzVpFTnttGcAHgoLcNGA6P6rXhdTx+8El+9Ri1FjWgwAQXgLEjoURgMEIQ2206Xv0Nh/j3cm/NbVxZRE55rsf0ZM3JctbQV0INaZoDzHo47F9fyblcPl/l8rmDIub0MrZZf2pdDzXExQ1ACBUsLb2Lxw/28PjBzRQVGy9nhQA2uQGcf7sFy8vXqFx/nZ9dTaKpXscNAWxxA4gGW9Bb/pKiiRAuJFHMt4EBBDDnDUAIlZzH5fMVKfnBImUFASx4AxDC5mS95bs5N9hDwVh82xoIoMYNTEWgtgc9MV6SEILP26m/XxME0OAGko8GAiasmf78JvOrQgsg6qkQIfannCXkaHLo5YjF+QtK7OTCOYk6ApxOEhHh5KEjgbC7PSUskOUtr8PnB2rAtuSwdSGEtztH2O582XaLDwE42PPd0JpoIMHnU/Y5Gp24jxwAATgSQEnMQgi/HFH/To9GN/CTl8gREIBjAZREJYTgPp/+wnbndh8JLnqBPCFh2rXZWaGyx6jYbydc5S+nKQ+vir13Z16SiQCziIsGAnx+qDENWKAAAiiRIATzmPJgHgQQUAAl0ve+cUPg46bKqwhcf7oEJvkBi4DSEIGMii+F5HaF2IzQ0yp84PRY2UiBAE6jjUIo5+2IXtgTCOQAVXDvjNmCO15rJN/uIAeQDFecnGgQX34Anz8vsEBzEJMtgs9fDFigGsjsNuVWX8BGU4uCqRARMokIOtshIyLI2WUtRpAD1CV4fgCfbwNEgIaEyA/g8+2BHMAybvODOH1+FegGbRnltAqDPSHA7rgCAnBAOeJqIz9ouu0IqAYWyDEon2rQDQpAQCAAkDQQAEgaCAAkDQQAkgYCAEkDAYCkgQBA0kAAIGkgAJA0EABIGggAJA0EAJIGAgBJAwGApIEAQNJAACBpIACQNBAASBoIACQNBACSBgIASQMBgKSBAEDSQAAgaSAAkDQQAEgaCwJQA2pC96w+gTRp/N03rHuECAACYo6gpcA0FoBS+jA1gP8+0jN4QVOabh3ftO4ZGgsgz7MBNUL3zakqBJJCyncuwgKZlgAiSAj2/jZOz2ne+Fo4IGPyJg0POVh/H0Ur5ekqbQEHZJyKzTPUbJSNpSOSTDau+9SQIhJMnrdNCMnDrb7J97RuXk+mNO8BMlgRgDnAjW+uTxYoWwcjBIigBRQVn5u0PlnEJMA2bIe18GrLBp3xvpHbopQtkMsjY22Vi7Uk2NVB0aYATSVCkhwRptXvLR9yVflt1jWrrYurKLD+/sWNxxQRkooA63bHls/fGJtlYvWcYFNB3Z2SjvxALI58/kZM6hjZw3rrYkKf6xZg/bMiyA/aHgFc+vzTcfF9Oylc11bojM8TLITWCsCT3ZnFRVlYtUAlWmc7lMoPkScwfuARj3ZnFtvWZ/19yRE+Q+Ms0qJBayJAgBa/xOV36rRwQ4nAIEUIbRBAyO/RuAlaOzEgRzidDGcq4OQGLA1bLwLGDyzguD+/GjVwXfknn0KeCB0NzGOIiBBlBAhodww+o7fXwg0pAkMIWxSVAAJXfIPv7yiIv0xJCLEIIPR3MrE8o9Ud5JlwCRa3NmZNaNuFIF4AwVt94/XVimuvv+mnU2AkRAPz6KybTaoAEq/461dBQmirLRIngAR9fhXihtnbJgRJAkjV51chdp5JW/IDEQKA3dkUzDSswEZ+EFQAqPhbEsVii5htURABwOfPTVTrTWMUgm8BwOcvRnwLriPLD7wJAHanFvEJoCCW/MC5AFDxGxGtAEqk2yJnAoDPt0L0AiiRKgQXAoDPt0drBDBBYH5gVQCwO9ZplwAKJOUHVgSAiu+MVgqgRIIQmn++nY2Ha396C3fsnqXVAigJ75ljpD0+v4oOJYAejweU9Q5nmX6WX/YJVDBZi7ub1lZXKAGSEMCEfO0ZI4Ss2zFRr0/gNGYqPpcVJUISFmgjYItO0nafX0WyAihJWwhp+Pwq0rFAm5BmfpCWz68ieQFMSCY/SNPnV5G8BdqINtqilH1+FRBABe0QAnx+FbBAFcSdH8DnzwMEsBXR5Qfw+YsAC7Qgkm0RfP7iQAA1kSUE+Py6wALVREZ+AJ/fFAigCcHyA/h8W8ACWcSHLYLPtwsE4ICpENR2ewtZ2rsiKzQQgEPK88nqRwVUfNdAAJ6YEcM17GPewE9ezy/PLv75Vf7dS6Tpn0rpQ3meDVDp/QABgKRxekwqANKBAEDSQAAgaSAAkDQQAEgaCAAkDQQAkuY1AAAA//9ygQsuAAAABklEQVQDALyaaZvCoD1IAAAAAElFTkSuQmCC';
const PRODUITS = new Set(FICHES ? FICHES.slides.map(s => s.data.produit).filter(Boolean) : []);
const NOM_SOLUTION = '(02) Notre solution', NOM_OFFRE = '(03) Notre offre', NOM_COMPARATIF = '(04) Le comparatif';
// Pages de matériel rattachées à une partie : si la partie est décochée, la page part avec elle.
const LIENS_MATERIEL = {securite: [[/alarme/i, '3.1'], [/caméra|enregistreur|autres équipements|vidéoprotection/i, '3.3'], [/contrôle d.accès/i, '3.4']]};
// Cases de (01) « Ce que vous avez déjà » reprises dans « Situation actuelle » de chaque solution
// (numéros des zones de la propal courte en nouvelle charte, depuis le 04/11/2026).
// Le 12/11/2026, ces numéros et ceux de U01 ont été recalés d'un cran : la case « Ordinateurs » est la zone 5, pas la 6.
const SITUATION_01 = {securite: [12, 13, 14], informatique: [5, 6, 7, 8, 10], reseaux: [9, 10, 11]};
// (01) Votre situation : les prestataires actuels (zone 17) et ce que le client paie aujourd'hui (zone 18).
const U01 = {prestataire: 17, montant: 18};
// Depuis le 12/11/2026 (demande d'Ilian) : chaque case de « Ce que vous avez déjà » (zones 5 à 16) a son prestataire (19 à 30)
// et son prix par mois (31 à 42), visibles seulement quand la case est cochée. Ils remplissent les prestataires, le total
// payé aujourd'hui et la colonne « Aujourd'hui » du comparatif (service, prestataire, prix).
// Le 04/12/2026, deux colonnes Achat et Location (cases 54 à 65) ; le même jour, Ilian : « je reveux une seule colonne, mais en dessous
// de la liste, je veux une case "location" si jamais ca a été loué, c'est tout. Juste une case location » : une case par ligne (5 à 16)
// et une seule case « Location » sous la liste (66). Les propals faites avec les deux colonnes : voir migrerLocation01.
// Le même jour, Ilian : « rajoute le prix a coté de la partie "location" » : son prix par mois (67), visible quand la case est cochée,
// compté dans « Ce que vous payez aujourd'hui » et dans la colonne « Aujourd'hui » du comparatif (ligne « Location du matériel »).
const SIT01 = {cases: 5, prestataires: 19, prix: 31, nb: 12, location: 66, prixLocation: 67, anciennesLocation: 54};
const enPlace01 = (P, k) => { const cb = P.unites.get(SIT01.cases + k); return !!cb && coche(cb); };
function migrerLocation01() {
  // Une ligne cochée en location (ancienne case 54 + k) reste en place, et la case « Location » sous la liste se coche.
  const P = page('(01) Votre situation'), cb0 = P && P.unites.get(SIT01.cases);
  if (!cb0) return;
  const cle = u => cb0._cle.replace(/\|\d+$/, '|' + u), a = k => Object.prototype.hasOwnProperty.call(S.cases, k);
  let loue = false;
  for (let k = 0; k < SIT01.nb; k++) {
    const vieille = cle(SIT01.anciennesLocation + k);
    if (!a(vieille)) continue;
    if (S.cases[vieille]) { S.cases[cle(SIT01.cases + k)] = true; loue = true; }
    delete S.cases[vieille];
  }
  if (loue && !a(cle(SIT01.location))) S.cases[cle(SIT01.location)] = true;
}
// Depuis le 01/12/2026 (notes d'Ilian) : « Ce dont vous avez besoin » propose cinq besoins à cocher (case, texte, et pour « Autre » son titre).
// Non coché : grisé dans le site, absent du PDF, et les besoins cochés se partagent la place.
const BESOINS = [{cb: 43, txt: 48}, {cb: 44, txt: 49}, {cb: 45, txt: 50}, {cb: 46, txt: 51}, {cb: 47, txt: 52, titre: 53}];
// Zones reliées aux informations du panneau (numéro de zone dans la slide → information).
// Sur la couverture, la numérotation part de 5 (data-u-premier) : 5 est le logo du client. Les zones 0 à 4 étaient les chiffres
// de Green Cube, devenus du texte fixe repris du catalogue le 06/11/2026 (demande d'Ilian).
const INFOS = {
  'Green Cube / Client': {6: 'client', 7: 'projet', 8: 'date', 9: 'validite', 10: 'commercial', 11: 'tel', 12: 'email'},
  [NOM_COMPARATIF]: {31: 'commercial', 32: 'tel'},
};
// « Notre offre » : les prix et les cases « Retenue » de l'achat, de la location, des abonnements et de la maintenance.
const OFFRE = {prix: {achat: 0, location: 2, abonnements: 5, maintenance: 7}, retenue: {achat: 9, location: 10, abonnements: 11, maintenance: 12}};
// « Le comparatif » : numéros des zones dans l'ordre du code, Green Cube d'abord (six lignes nom + prix, le total, l'économie),
// puis aujourd'hui. Sur la page, depuis le 12/11/2026 (demande d'Ilian), aujourd'hui est à gauche et Green Cube à droite, sur le noir :
// seules les positions ont changé dans la source, pas cet ordre, pour que les propals enregistrées restent justes.
const COMP = {gc: [0, 2, 4, 6, 8, 10], gcTotal: 12, eco: 13, pourcent: 14, ecoTotal: 15, ans: 16, auj: [17, 19, 21, 23, 25, 27], aujTotal: 29};
// Les notes des modules citent des pages qui ne sont pas dans la propal courte.
const noteCourte = t => t
  .replace(/les pages communes \(?4\.2\)? Votre maintenance(?:, \(?4\.3\)? En cas de panne)? et \(?5\.1\)? Notre offre/, 'le contrat de maintenance et « Notre offre »')
  .replace(/, et reporter le même nombre en \(?4\.2\)? Votre maintenance/, '')
  .replace(/les pages communes \(?4\.2\)? et \(?4\.3\)?/, 'le détail de la maintenance (pages communes de la propal longue, dossier 04)')
  .replace(/la page commune \(?5\.2\)? Le comparatif/, 'la page « Le comparatif »')
  .replace(/la partie \(05\) Notre offre/, '« Notre offre »')
  .replace(/\(?5\.1\)? Notre offre/, '« Notre offre »');
const DATES = new Set(['date', 'validite']);

MODULES.forEach(m => {
  m.parties = [];
  m.slides.forEach(s => {
    const r = s.nom.match(/^\((3\.\d)\)\s*(.*)$/);
    if (r && /\b(inter|cit)\b/.test(s.classes) && !m.parties.find(p => p.id === r[1]))
      m.parties.push({id: r[1], titre: r[2], maintenance: /maintenance/i.test(r[2]), materiel: /matériel/i.test(r[2])});
  });
});

// À plusieurs en direct (15/12/2026, voir « à plusieurs en direct » plus bas) : la propal en ligne à laquelle S est liée,
// la propal telle que les autres l'ont (ce qui en diffère part chez eux), et « en train d'appliquer un changement reçu ».
let LIEN = null, BASE = null, DISTANT = false;
let S = null;                      // la propal ouverte
let AUTO = new Map(), AUTOCB = new Map(), CHIFFRES = {};
let alerteStockage = false;
const PAGES = [];
const AJOUTS = [];                // les cases « Ajouter cette solution » de fin de partie
let COMP_RETIREES = null;         // sous « Le comparatif », les lignes calculées retirées (écran seulement)
let LIGNE_ACHAT = new Set();      // lignes calculées du comparatif dont la flèche du prix dit « achat » (03/12/2026)
let LIGNE_AN = new Set();         // lignes calculées du comparatif payées par an (03/12/2026)
let OFFRE_AN = {};                // « Notre offre » : location, abonnements, maintenance par an (calculé à chaque changement)
const OFFRE_PERIODE = ['location', 'abonnements', 'maintenance'];
let LIGNE_AUTO = new Map();       // ligne du comparatif (clé de sa première zone) → ligne calculée qu'elle montre
const page = nom => PAGES.find(p => p.src === GEN && p.nom === nom);

const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function nouvelle() {
  const auj = new Date(), fin = new Date(); fin.setDate(fin.getDate() + 30);
  const now = new Date().toISOString();
  return {
    format: 'propal-green-cube', version: 1,
    id: nouvelId(), cree: now, modifie: now,
    infos: {client: '', projet: '', reference: '', date: isoDate(auj), validite: isoDate(fin), commercial: '', fonction: '', tel: '', email: ''},
    modules: Object.fromEntries(MODULES.map(m => [m.cle, {on: false, parties: {}}])),
    maintenance: '', retirees: {}, valeurs: {}, cases: {}, images: {}, ajouts: {}, fiches: {},
    options: {},                                    // les options cochées dans le bandeau d'une page (clé de la page → true), 02/12/2026
    recap: {types: {}, an: {}},                             // le type choisi à la main pour une ligne du récapitulatif (clé de la ligne → achat, location…), 03/12/2026
    bundle: {on: false, items: {}, autres: []},    // items : produit → quantité ; autres : matériel hors fiches, sans photo
    ordre: null,                                    // l'ordre des pages quand le commercial en a déplacé
    // Le comparatif (01/12/2026) : les lignes calculées que le commercial a retirées (« gc:Maintenance », « auj:Wi-Fi (Orange) »…)
    // et, pour une ligne calculée qu'il a modifiée à la main, la ligne qu'elle remplace (clé de la zone → clé de la ligne).
    // Depuis le 03/12/2026 : les lignes Green Cube payées à l'achat (clé de la ligne calculée, sinon de sa zone → true).
    // Et les lignes Green Cube payées par an (même clé → true, ou false pour revenir par mois).
    comp: {retires: [], remplace: {}, achats: {}, ans: {}},
    // « Notre offre » (03/12/2026) : location, abonnements, maintenance par an (true) ou par mois (false) ; sans choix, ce que disent les lignes.
    offre: {an: {}},
  };
}
function normaliser(p) {
  const n = nouvelle();
  const o = Object.assign(n, p || {});
  o.infos = Object.assign(nouvelle().infos, (p && p.infos) || {});
  o.modules = Object.assign(nouvelle().modules, (p && p.modules) || {});
  for (const k of ['retirees', 'valeurs', 'cases', 'images', 'ajouts', 'fiches', 'defauts', 'options']) if (!o[k] || typeof o[k] !== 'object') o[k] = {};
  const rt = p && p.recap && p.recap.types && typeof p.recap.types === 'object' ? p.recap.types : {};
  const ra = p && p.recap && p.recap.an && typeof p.recap.an === 'object' ? p.recap.an : {};
  o.recap = {types: Object.fromEntries(Object.entries(rt).filter(([, v]) => TYPES_RECAP.includes(v))), an: Object.fromEntries(Object.entries(ra).filter(([, v]) => v === true))};
  o.bundle = nettoyerBundle(p && p.bundle);
  o.ordre = Array.isArray(o.ordre) ? o.ordre.filter(k => typeof k === 'string') : null;
  const c = p && p.comp && typeof p.comp === 'object' ? p.comp : {};
  o.comp = {retires: (Array.isArray(c.retires) ? c.retires : []).filter(k => typeof k === 'string'),
            remplace: Object.fromEntries(Object.entries(c.remplace && typeof c.remplace === 'object' ? c.remplace : {}).filter(([, v]) => typeof v === 'string')),
            achats: Object.fromEntries(Object.entries(c.achats && typeof c.achats === 'object' ? c.achats : {}).filter(([, v]) => typeof v === 'boolean')),
            ans: Object.fromEntries(Object.entries(c.ans && typeof c.ans === 'object' ? c.ans : {}).filter(([, v]) => typeof v === 'boolean'))};
  const oa = p && p.offre && p.offre.an && typeof p.offre.an === 'object' ? p.offre.an : {};
  o.offre = {an: Object.fromEntries(Object.entries(oa).filter(([k, v]) => OFFRE_PERIODE.includes(k) && typeof v === 'boolean'))};
  return o;
}
// Un bundle lu dans une propal, dans le navigateur ou dans un fichier : seuls les produits connus et des quantités de 1 à 999.
const qteOk = q => Math.min(999, Math.max(1, Math.round(parseFloat(q)) || 1));
function nettoyerBundle(x) {
  x = x && typeof x === 'object' ? x : {};
  const items = {};
  for (const [k, q] of Object.entries(x.items && typeof x.items === 'object' ? x.items : {})) if (PRODUITS.has(k)) items[k] = qteOk(q);
  const autres = (Array.isArray(x.autres) ? x.autres : []).filter(a => a && String(a.nom || '').trim()).slice(0, MAX_AUTRES)
    .map(a => ({id: String(a.id || nouvelId()), nom: String(a.nom).trim().slice(0, 32), sert: String(a.sert || '').trim().slice(0, 130), qte: qteOk(a.qte)}));
  return {on: !!x.on, items, autres};
}

/* ---------- construction des slides ---------- */
function construire() {
  const ordre = [
    ...GEN.slides.slice(0, COUPURE).map(s => [GEN, s]),
    ...MODULES.flatMap(m => m.slides.map(s => [m, s])),
    // Les pages « Matériel proposé » sont dessinées par rendreBundle() selon le matériel choisi.
    ...Array.from({length: NB_PAGES_BUNDLE}, (x, i) => [BUNDLE, {nom: i ? 'Matériel proposé (suite)' : 'Matériel proposé', classes: 'slide', data: {}, html: ''}]),
    ...(FICHES ? FICHES.slides.map(s => [FICHES, s]) : []),
    ...GEN.slides.slice(COUPURE).map(s => [GEN, s]),
    // Le récapitulatif, dessiné par rendreRecap() selon ce qui est coché.
    ...Array.from({length: NB_PAGES_RECAP}, (x, i) => [RECAP, {nom: i ? 'Récapitulatif (suite)' : 'Récapitulatif', classes: 'slide', data: {}, html: '', note: i ? '' : NOTE_RECAP}]),
  ];
  const vus = new Set(), planches = $('#planches');
  for (const [src, s] of ordre) {
    let cle = src.cle + '|' + s.nom;
    while (vus.has(cle)) cle += '+';
    vus.add(cle);
    const art = document.createElement('article');
    art.className = 'page';
    art.dataset.cle = cle;
    art.dataset.src = src.cle;                 // les styles propres à la source ne valent que sous cette page (outils/assembler.js)
    // Les attributs data-* de la slide source (data-liste, data-dos…) : des règles de style s'y accrochent.
    const attrs = Object.entries(s.data || {}).map(([k, v]) => ` data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${esc(v)}"`).join('');
    // La poignée : picto « grip-vertical » de Lucide (licence ISC). Tout le bandeau sert à glisser la page (voir « Glisser une page »).
    art.innerHTML = `<div class="page-tete" title="Glisser pour déplacer la page"><span class="page-poignee" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/></svg></span><span class="page-no"></span><span class="page-nom"></span><span class="page-partie"></span><span class="page-marque">Ajoutée</span>`
      + `<span class="page-deplacer"><button type="button" class="btn-page" data-deplacer="-1">Monter</button><button type="button" class="btn-page" data-deplacer="1">Descendre</button></span>`
      // Une option de la page (reconnaissance faciale, QR code…) se coche ici, hors de la slide, et part dans le récapitulatif.
      + (s.data && s.data.option ? `<label class="page-option" title="L’option « ${esc(s.data.option)} » arrive dans la page « Récapitulatif », à la fin de la propal"><input type="checkbox" data-recap-option> Ajouter au récapitulatif</label>` : '')
      + `<label class="page-garder"><input type="checkbox" checked> Dans le PDF</label></div>`
      + `<div class="cadre-slide"><section class="${esc(s.classes)}"${attrs}>${s.html.replace(/<img\b/g, '<img loading="lazy" decoding="async"')}</section></div>`
      + (s.note ? `<details class="page-note"><summary>Note pour le commercial</summary><p>${esc(noteCourte(s.note))}</p></details>` : '');
    const el = art.querySelector('section.slide');
    const P = {cle, src, s, nom: s.nom, el, page: art, unites: new Map(), textes: []};
    art._P = P;
    if (src === FICHES) P.produit = s.data.produit || null;
    if (src === BUNDLE) { P.bundle = PAGES.filter(x => x.src === BUNDLE).length; el._page = P; }
    if (src === RECAP) { P.recap = PAGES.filter(x => x.src === RECAP).length; el._page = P; }
    if (s.data && s.data.option) P.option = s.data.option;
    if (src.type === 'module') {
      const r = s.nom.match(/^\((3\.\d)\)/);
      P.partie = r ? r[1] : null;
      const pt = src.parties.find(p => p.id === P.partie);
      if (pt && pt.materiel) {
        const sans = s.nom.replace(/^\(3\.\d\)\s*/, '');
        for (const [re, id] of LIENS_MATERIEL[src.cle] || []) if (re.test(sans)) { P.materielDe = id; break; }
      }
    }
    el.querySelectorAll('[data-u]').forEach(u => {
      P.unites.set(+u.dataset.u, u);
      u._page = P;
      u._cle = cle + '|' + u.dataset.u;
      if (u.classList.contains('champ')) {
        u._ph = u.innerHTML;
        u._phTexte = u.textContent.trim();
        u.contentEditable = 'plaintext-only';
        u.setAttribute('role', 'textbox');
        u.setAttribute('aria-label', u._phTexte.replace(/^\[|\]$/g, ''));
      } else if (u.classList.contains('cb')) {
        u.setAttribute('role', 'checkbox');
        u.tabIndex = 0;
      } else if (u.hasAttribute('data-image')) {
        u._ph = u.innerHTML;
        u.setAttribute('role', 'button');
        u.setAttribute('aria-label', 'Ajouter une image : ' + u.dataset.image);
        u.tabIndex = 0;
      }
    });
    // Les textes qui contiennent un numéro de partie. « nu » : un numéro seul (« 03 », « 3.1 ») dans un numéro en contour,
    // une étiquette ou la liste « Dans cette partie ».
    // Une page de solution qui porte un « 01 » a une liste numérotée (01, 02, 03…) : son « 03 » est un rang, pas un numéro de partie
    // (17/12/2026, Ilian : « dans la partie centrex, il y a un problème d'indexation » : 01, 02, 04, 04, 05, 06).
    const liste = P.src.type === 'module' && [...el.querySelectorAll('.no')].some(x => x.textContent.trim() === '01');
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const n = w.currentNode;
      if (liste && /^\s*0\d\s*$/.test(n.nodeValue) && n.parentElement.closest('.no')) continue;
      if (!/\d/.test(n.nodeValue) || n.parentElement.closest('.champ, [data-image], .besoin-no')) continue;   // les numéros des besoins (01) se calculent à part
      if (P.produit && n.parentElement.classList.contains('sn')) { P.snFiche = n; continue; }
      // (le numéro d'une étape, « 03 Nous vous l'expédions » dans Office (.tt) ou « 03 Le pare-feu bloque » dans la Cybersécurité (.ch),
  // n'est pas un numéro de partie : il ne change pas ; pas plus que « 03 Starlink » dans « Internet et secours » de l'Opérateur télécom (.sec-l))
      P.textes.push({n, orig: n.nodeValue, lab: !!n.parentElement.closest('.lab, .no, .dans .l b, [data-sous-partie] > .ol') && !n.parentElement.closest('.tt, .ch, .sec-l')});
    }
    planches.append(art);
    PAGES.push(P);
  }
  // En fin de partie (alarme, vidéoprotection, infogérance…), une case pour ajouter la solution au comparatif. Elle ne sort pas dans le PDF.
  for (const m of MODULES) for (const pt of m.parties) {
    if (pt.maintenance || pt.materiel) continue;
    const pages = PAGES.filter(P => P.src === m && P.partie === pt.id);
    if (!pages.length) continue;
    const cle = m.cle + '|' + pt.id, el = document.createElement('aside');
    el.className = 'ajout';
    el.dataset.ajout = cle;
    el.innerHTML = `<label class="ajout-choix"><input type="checkbox" data-ajout-on><span><b>Ajouter cette solution au comparatif</b>`
      + `<span class="ajout-fin">Fin de la partie « ${esc(pt.titre)} »</span></span></label>`
      + `<label class="ajout-champ"><span>Nom dans le comparatif</span><input type="text" data-ajout-nom maxlength="34" placeholder="${esc(pt.titre)}" autocomplete="off"></label>`
      + `<label class="ajout-champ ajout-prix"><span>€ HT</span><input type="text" data-ajout-prix inputmode="decimal" maxlength="12" placeholder="Inclus" autocomplete="off"></label>`;
    pages[pages.length - 1].page.after(el);
    AJOUTS.push({m, pt, cle, el});
  }
  // Le comparatif (01/12/2026) : une croix devant chaque ligne pour la retirer (écran seulement), et sous la page la liste des lignes
  // calculées retirées, avec « Rétablir ».
  const pc = page(NOM_COMPARATIF);
  if (pc) {
    for (const u of [...COMP.gc, ...COMP.auj]) {
      const z = pc.unites.get(u), td = z && z.closest('td');
      if (!td) continue;
      td.classList.add('avec-suppr');
      td.insertAdjacentHTML('afterbegin', `<button type="button" class="suppr-ligne ecran-seul" data-suppr-ligne="${u}" title="Retirer cette ligne du comparatif" aria-label="Retirer cette ligne du comparatif">×</button>`);
    }
    COMP_RETIREES = Object.assign(document.createElement('aside'), {className: 'comp-retirees'});
    pc.page.after(COMP_RETIREES);
    // Depuis le 03/12/2026, chaque ligne Green Cube se paie par mois ou à l'achat (Ilian : « dans la partie un seul partenaire, il faut
    // qu'on puisse choisir en HT par mois, ou un achat tout court »). La pastille devant le prix bascule ; « achat » sort dans le PDF,
    // « par mois » reste à l'écran (l'en-tête dit déjà « € HT / mois »). L'achat sort du total par mois et se déduit de l'économie.
    for (const u of COMP.gc) {
      const z = pc.unites.get(u + 1), td = z && z.closest('td');
      if (td) td.insertAdjacentHTML('afterbegin', `<span class="type-comp ecran-seul" role="button" tabindex="0" aria-pressed="false" data-type-comp="${u}">par mois</span>`);
    }
    const lib = pc.unites.get(66);
    if (lib) lib.insertAdjacentHTML('afterend', '<span class="achat-total"></span>');
    const ans = pc.unites.get(COMP.ans), phrase = ans && ans.closest('.t');
    const fin = phrase && [...phrase.childNodes].reverse().find(n => n.nodeType === 3 && /ans\.\s*$/.test(n.textContent));
    if (fin) { fin.textContent = fin.textContent.replace(/\.\s*$/, ''); fin.after(Object.assign(document.createElement('span'), {className: 'fin-eco', textContent: '.'})); }
  }
  // « Notre offre » (03/12/2026, Ilian : « dans la partie maintenance, on doit pouvoir choisir ht /an aussi ») : sous le prix de la location,
  // des abonnements et de la maintenance, « / mois » ou « / an » (écran seulement) ; le « par mois » de la page devient « par an ».
  const po = page(NOM_OFFRE);
  if (po) for (const c of $$('.offre-col[data-formule]', po.el)) {
    const k = c.dataset.formule, pt = [...c.children].find(e => e.matches('.pt'));
    const n = OFFRE_PERIODE.includes(k) && pt && [...pt.childNodes].find(x => x.nodeType === 3 && x.textContent.includes('par mois'));
    if (!n) continue;
    const mot = n.splitText(n.textContent.indexOf('par mois'));
    mot.splitText('par mois'.length);
    mot.replaceWith(Object.assign(document.createElement('span'), {className: 'per-offre', textContent: 'par mois'}));
    pt.classList.add('avec-per');
    pt.insertAdjacentHTML('beforeend', `<span class="per-choix ecran-seul" role="group" aria-label="${NOMS_OFFRE[k]} : par mois ou par an">`
      + `<button type="button" data-offre-per="${k}" data-per="mois" aria-pressed="true">/ mois</button><button type="button" data-offre-per="${k}" data-per="an" aria-pressed="false">/ an</button></span>`);
  }
  PAGES.filter(P => P.src.type === 'module').forEach(P => {
    const pt = P.src.parties.find(p => p.id === P.partie);
    const intro = P.src.slides[0] === P.s;
    if (intro || (pt && pt.materiel && /\b(inter|cit)\b/.test(P.s.classes))) preparerListe(P);
  });
}

// Liste « Dans cette partie » d'un intercalaire : les lignes des parties retirées disparaissent, les autres se resserrent.
// Dans l'ouverture d'une solution, la liste tient sur deux colonnes, lues de haut en bas (3.1 à 3.4, puis 3.5…).
function preparerListe(P) {
  const dans = $('.dans', P.el);
  if (!dans) return;
  const lignes = $$('.l', dans).map(e => {
    const b = e.querySelector('b'), no = b ? b.textContent.trim() : '';
    return {e, id: /^3\.\d$/.test(no) ? no : null, txt: e.textContent};
  });
  if (lignes.length < 2) return;
  // Le nombre de colonnes est celui de la page source (style de la page ou feuille de style) : une liste sur une colonne, comme
  // l'ouverture d'Office (03/12/2026), le reste.
  const gtc = (dans.style.gridTemplateColumns || getComputedStyle(dans).gridTemplateColumns || '').trim();
  const cols = !gtc || gtc === 'none' ? 1 : gtc.split(/\s+/).length;
  P.liste = {lignes, cols};
}

/* ---------- ce qui est affiché ---------- */
const etatModule = m => S.modules[m.cle] || (S.modules[m.cle] = {on: false, parties: {}});
function partieVisible(m, pt) {
  const st = etatModule(m);
  return !!st.on && st.parties[pt.id] !== false && !(pt.maintenance && S.maintenance === 'non');
}
const fichesCochees = () => (FICHES ? FICHES.slides : []).filter(s => s.data.produit && S.fiches[s.data.produit]);
const estPageSolution = P => P.src === GEN && P.nom === NOM_SOLUTION;
// La page « Notre solution » se remplit à la main. Une solution ou une fiche cochée prend sa place, sauf si elle a déjà été remplie.
function pageSolutionAffichee() {
  if (!MODULES.some(m => etatModule(m).on) && !fichesCochees().length && !S.bundle.on) return true;
  return [...page(NOM_SOLUTION).unites.values()].some(u => Object.prototype.hasOwnProperty.call(S.valeurs, u._cle) || S.images[u._cle]);
}
function pageVisible(P) {
  if (estPageSolution(P)) return pageSolutionAffichee();
  if (P.src === FICHES) return !!P.produit && !!S.fiches[P.produit];     // pas de page d'ouverture : la propal reste courte
  if (P.src === BUNDLE) return S.bundle.on && P.bundle < planBundle().length;
  if (P.src === RECAP) return P.recap < RECAP_PAGES.length;                 // la première page est toujours là
  if (P.src.type !== 'module') return true;
  const m = P.src;
  if (!etatModule(m).on) return false;
  for (const id of [P.partie, P.materielDe]) {
    const pt = id && m.parties.find(p => p.id === id);
    if (pt && !partieVisible(m, pt)) return false;
  }
  return true;
}
// Ce qui prend un numéro de partie : chaque page de la propal courte sauf la couverture, chaque solution, le matériel proposé, chaque fiche.
const PARTIES_GEN = {'(01) Votre situation': 'situation', [NOM_SOLUTION]: 'solution', [NOM_OFFRE]: 'offre', [NOM_COMPARATIF]: 'comparatif'};
function partieNumerotee(P) {
  if (P.src === GEN) return PARTIES_GEN[P.nom] || null;
  if (P.src === FICHES) return P.produit ? 'fiche:' + P.produit : null;
  if (P.src === BUNDLE) return 'bundle';
  if (P.src === RECAP) return 'recap';
  return P.src.type === 'module' ? P.src.cle : null;
}
// Les numéros suivent l'ordre des pages, déplacées ou non : (01) pour la première partie, et ainsi de suite.
// Une partie dont toutes les pages sont retirées du PDF ne prend pas de numéro.
function numeros(L) {
  const N = {no: {}};
  let n = 0;
  for (const P of L) {
    if (!P.visible || S.retirees[P.cle]) continue;
    const k = partieNumerotee(P);
    if (k && !(k in N.no)) N.no[k] = ++n;
  }
  N.offre = N.no.offre;
  MODULES.forEach(m => {
    if (!N.no[m.cle]) return;
    const sub = {};
    let j = 0;
    // Une sous-partie dont toutes les pages sont retirées du PDF ne prend pas de numéro : les suivantes remontent (3.2 devient 3.1).
    for (const P of L) if (P.src === m && P.visible && !S.retirees[P.cle] && P.partie && !(P.partie in sub)) sub[P.partie] = `${N.no[m.cle]}.${++j}`;
    N[m.cle] = {P: N.no[m.cle], sub};
  });
  return N;
}
// Renumérotation des titres et des renvois écrits dans les pages.
function renum(src, t, N, lab) {
  if (src === GEN) {
    if (!N.no.solution) t = t.replace(/\s*Le détail du matériel[^.]*\./, '');
    const cles = ['situation', 'solution', 'offre', 'comparatif'];
    // Le numéro en contour d'une page (« 01 ») suit le numéro de sa partie.
    if (lab && /^\s*0[1-4]\s*$/.test(t)) return t.replace(/0([1-4])/, (x, a) => { const k = N.no[cles[a - 1]]; return k ? pad(k) : x; });
    return t.replace(/\(0([1-4])\)/g, (x, a) => { const k = N.no[cles[a - 1]]; return k ? `(${pad(k)})` : x; });
  }
  if (src.type !== 'module') return t;
  const n = N[src.cle];
  if (!n) return t;
  if (lab && /^\s*03\s*$/.test(t)) return t.replace('03', pad(n.P));
  if (lab && /^\s*3\.[1-9]\s*$/.test(t)) return t.replace(/3\.[1-9]/, x => n.sub[x] || x);
  const offre = N.offre ? `(${pad(N.offre)}) Notre offre` : '« Notre offre »';
  // Les renvois ensuite, pour qu'un numéro déjà changé ne le soit pas une seconde fois. « Notre offre » garde son numéro ;
  // le détail de la maintenance n'est pas dans la propal courte : le renvoi va au contrat.
  return t.replace(/\((03)\)|\((3\.[1-9])\)|((?:voir|en)\s)(3\.[1-9])\b/g, (x, a, b, v, c) => {
    if (a) return `(${pad(n.P)})`;
    if (b) return n.sub[b] ? `(${n.sub[b]})` : x;
    return n.sub[c] ? v + n.sub[c] : x;
  })
    // (les modules en nouvelle charte écrivent « en 4.2 Votre maintenance », sans parenthèses)
    .replace(/visites par an figure en \(?4\.2\)? Votre maintenance/, `visites par an figure en ${offre}`)
    .replace(/en \(?4\.2\)? Votre maintenance\s*;\s*les horaires, en \(?4\.3\)? En cas de panne/, 'dans votre contrat de maintenance, comme les horaires')
    .replace(/en \(?4\.[23]\)? (?:Votre maintenance|En cas de panne)/, 'dans votre contrat de maintenance')
    .replace(/\((?:05|5\.1)\) Notre offre|\b(?:5\.1|05) Notre offre/, offre);
}

/* ---------- ordre des pages ---------- */
// L'ordre des sources, sauf si le commercial a déplacé des pages : S.ordre garde alors la liste de toutes les pages,
// cachées comprises, pour qu'une page qui arrive en cochant une case prenne sa place habituelle.
function ordre() {
  if (!S || !S.ordre) return PAGES;
  const parCle = new Map(PAGES.map(P => [P.cle, P])), L = [], vus = new Set();
  for (const k of S.ordre) { const P = parCle.get(k); if (P && !vus.has(P)) { vus.add(P); L.push(P); } }
  // Une page absente de l'ordre gardé (une page source ajoutée depuis) se place après celle qui la précède d'habitude.
  PAGES.forEach((P, i) => { if (!vus.has(P)) { vus.add(P); L.splice(i ? L.indexOf(PAGES[i - 1]) + 1 : 0, 0, P); } });
  return coller(L);
}
// Les pages « Matériel proposé (suite) » et « Récapitulatif (suite) » restent collées à la première : elles bougent en bloc.
const enBloc = P => P.src === BUNDLE || P.src === RECAP;
const rangBloc = P => P.src === BUNDLE ? P.bundle : P.recap;
function coller(L) {
  for (const src of [BUNDLE, RECAP]) {
    const suite = P => P.src === src && rangBloc(P);
    const suites = L.filter(suite);
    if (!suites.length) continue;
    L = L.filter(P => !suite(P));
    L.splice(L.findIndex(P => P.src === src) + 1, 0, ...suites.sort((a, b) => rangBloc(a) - rangBloc(b)));
  }
  return L;
}
const blocDe = (P, vis) => enBloc(P) ? vis.filter(x => x.src === P.src) : [P];
function deplacer(P, cible, apres) {
  if (P && enBloc(P)) P = PAGES.find(x => x.src === P.src);
  if (cible && enBloc(cible) && !apres) cible = PAGES.find(x => x.src === cible.src);
  if (!P || !cible || P === cible) return;
  const L = ordre().filter(x => x !== P);
  L.splice(L.indexOf(cible) + (apres ? 1 : 0), 0, P);
  const R = coller(L);
  S.ordre = R.every((x, i) => x === PAGES[i]) ? null : R.map(x => x.cle);
}
// Les pages suivent l'ordre à l'écran ; le bandeau « Ajouter cette solution » suit la dernière page de sa partie.
function rangerPages(L) {
  const planches = $('#planches'), actuel = $$('#planches > .page');
  if (!L.every((P, i) => actuel[i] === P.page)) L.forEach(P => planches.append(P.page));
  for (const a of AJOUTS) {
    const ps = L.filter(P => P.src === a.m && P.partie === a.pt.id), der = ps[ps.length - 1];
    if (der && der.page.nextElementSibling !== a.el) der.page.after(a.el);
  }
}
const annoncerPlace = P => message(P.no ? `« ${sansNumero(P.nomAffiche)} » est maintenant la page ${P.no}.` : `« ${sansNumero(P.nomAffiche)} » a été déplacée. Elle reste retirée du PDF.`, false, 3500);
// « Monter » et « Descendre » : la page passe avant ou après la page affichée voisine.
function decaler(P, sens, depuisPanneau) {
  if (!P) return;
  const vis = ordre().filter(x => x.visible), bloc = blocDe(P, vis);
  const cible = sens < 0 ? vis[vis.indexOf(bloc[0]) - 1] : vis[vis.indexOf(bloc[bloc.length - 1]) + 1];
  if (!cible) return;
  deplacer(P, cible, sens > 0);
  changer();
  annoncerPlace(P);
  P.page.scrollIntoView({block: 'start'});
  const b = depuisPanneau ? $(`#p-pages [data-deplacer-cle="${CSS.escape(P.cle)}"][data-sens="${sens}"]`) : P.page.querySelector(`[data-deplacer="${sens}"]`);
  const autre = depuisPanneau ? $(`#p-pages [data-deplacer-cle="${CSS.escape(P.cle)}"][data-sens="${-sens}"]`) : P.page.querySelector(`[data-deplacer="${-sens}"]`);
  const f = b && !b.disabled ? b : autre;
  if (f) f.focus({preventScroll: true});
}

/* ---------- page « Matériel proposé » (bundle) ---------- */
// Ce que la page reprend d'une fiche : nom, marque, modèle, à quoi il sert et la photo. La marque et le modèle à confirmer
// sont des zones de la fiche : on prend ce que le commercial y a tapé.
function infoFiche(P) {
  if (!P.info) {
    // Fiche en nouvelle charte : la marque et la référence sous le nom (.ref), « À quoi il sert » en chapô, la photo dans son cadre
    // (un produit sans photo a un grand picto, dans un cadre .picto, ou une zone d'image : la page met alors le picto de colis).
    // Un picto ou un logo garde le fond de son cadre (03/12/2026) : le logo blanc de Cyna est posé sur du noir dans sa fiche.
    const img = $('.cadre img', P.el), picto = img && img.closest('.picto');
    P.info = {marque: $('.ref .lab', P.el), modele: $('.ref .txt', P.el), sert: $('.chapo', P.el),
      photo: img ? {src: img.getAttribute('src'), boite: img.dataset.boite || '', alt: img.alt, contenir: !!picto, fond: picto ? picto.style.backgroundColor : ''} : null};
  }
  const lire = e => { if (!e) return ''; const u = uniteDe(e); return (u ? texte(u) : e.textContent).replace(/\s+/g, ' ').trim(); };
  return {nom: P.s.data.nom || sansNumero(P.nom), marque: lire(P.info.marque), modele: lire(P.info.modele), sert: lire(P.info.sert), photo: P.info.photo};
}
// Le matériel choisi : les produits dans l'ordre du catalogue, puis le matériel ajouté à la main (sans photo).
function elementsBundle() {
  const b = S.bundle, L = [];
  for (const P of PAGES) if (P.produit && b.items[P.produit]) L.push(Object.assign({cle: P.produit, qte: b.items[P.produit], solution: solutionDe(P.s.data.famille)}, infoFiche(P)));
  for (const a of b.autres) L.push({cle: 'autre:' + a.id, nom: a.nom, sert: a.sert, marque: '', modele: '', photo: null, qte: a.qte, solution: 'Autre matériel'});
  return L;
}
const pagesBundle = n => Math.max(1, Math.ceil(n / PAR_PAGE));
// Une page par solution (04/12/2026, Ilian : « une page pour telecom, une page pour cybersécurité etc. Ca doit être différent
// en fonction des solutions »). La solution vient de la famille de la fiche ; alarme, contrôle d'accès et vidéoprotection font
// une seule page Sécurité. Les solutions suivent l'ordre du catalogue, le matériel sans fiche vient en dernier. Au-delà de 10 produits,
// une solution passe sur plusieurs pages, à parts égales.
const solutionDe = f => /^Sécurité( :|$)/.test(f || '') ? 'Sécurité' : f || 'Autre matériel';   // pas de \b : « é » n'est pas une lettre pour \b
function planBundle() {
  const groupes = new Map();
  for (const it of elementsBundle()) { if (!groupes.has(it.solution)) groupes.set(it.solution, []); groupes.get(it.solution).push(it); }
  const plan = [];
  for (const [solution, L] of groupes) {
    const nb = pagesBundle(L.length), par = Math.ceil(L.length / nb);
    for (let i = 0; i < nb; i++) plan.push({solution, suite: i > 0, items: L.slice(i * par, (i + 1) * par)});
  }
  return plan.length ? plan : [{solution: '', suite: false, items: []}];
}
const nomProduit = k => { const P = PAGES.find(x => x.produit === k); return P ? P.s.data.nom || sansNumero(P.nom) : k; };
// La zone du contenu, sous le titre et au-dessus du bas de page, alignée sur les autres pages de la nouvelle charte
// (titre en haut à gauche, texte vertical sur le bord gauche, numéro de page dans le carré citron en bas à droite).
const BX = 96, BW = 1088, BY = 200, BB = 640;
// Le texte « À quoi il sert » doit tenir dans sa carte ou sa ligne. Mesuré avec la police des slides, il garde au besoin
// sa première partie entière, jusqu'à une virgule ou « : » ; sinon il se coupe au dernier mot qui tient, avec « … ».
const REGLE = document.createElement('canvas').getContext('2d');
const PT = '13.5px Montserrat', SERT_C = '12px Montserrat', TXT = '15px Montserrat';   // .pt, .mp-sert-c et .txt
function nbLignes(t, larg, police) {
  if (!document.fonts.check(police)) return Math.ceil(t.length * parseFloat(police) * 0.62 / larg);   // police pas encore chargée : estimation prudente
  REGLE.font = police;
  let n = 1, l = '';
  for (const m of t.split(/\s+/)) {
    const e = l ? l + ' ' + m : m;
    if (l && REGLE.measureText(e).width > larg) { n++; l = m; } else l = e;
  }
  return n;
}
function ajuste(t, larg, lignes, police) {
  if (!t || nbLignes(t, larg, police) <= lignes) return t;
  for (const m of [...t.matchAll(/\s*[:;,]\s/g)].reverse()) {
    const c = t.slice(0, m.index) + '.';
    if (m.index >= 20 && nbLignes(c, larg, police) <= lignes) return c;
  }
  let r = '';
  for (const w of t.split(/\s+/)) { if (nbLignes((r ? r + ' ' : '') + w + ' …', larg, police) > lignes) break; r = (r ? r + ' ' : '') + w; }
  return r.replace(/[\s,;:]+$/, '') + '…';
}
// La photo du produit, dans un cadre blanc comme sur les fiches ; sans photo, le picto de colis sur l'aplat citron.
// bord : le filet et la marge blanche du cadre (tableau et liste compacte), retirés de la place laissée à la photo.
function photoBundle(it, w, h, bord = 0) {
  const st = `width:${w}px;height:${h}px`, p = it.photo;
  if (!p) { const c = Math.round(Math.min(w, h) * 0.42); return `<div class="mp-sans" style="${st}"><img src="${PICTO_COLIS}" alt="" style="width:${c}px;height:${c}px"></div>`; }
  if (p.contenir) return `<div class="mp-cadre" style="${st}${p.fond ? ';background:' + p.fond : ''}"><img class="mp-photo contenir" src="${esc(p.src)}" alt="${esc(p.alt)}" style="width:${Math.round(w * 0.56)}px;height:${Math.round(h * 0.56)}px"></div>`;
  return `<div class="mp-cadre" style="${st}"><div class="mp-vue"><img class="mp-photo" src="${esc(p.src)}" alt="${esc(p.alt)}" data-boite="${esc(p.boite)}" data-cadre="${w - bord} ${h - bord}"></div></div>`;
}
// Le cadrage d'une photo de cette page (04/11/2026, Ilian : « il faut que les images soient bien centrés afin que le produit
// soit au centre de l'image et qu'on le voit en entier »). data-boite donne la place du produit dans la photo, en % (gauche,
// haut, droite, bas), relevée dans produits.js des fiches ; sans elle, la photo entière compte comme le produit.
// La photo est agrandie autant que possible sans couper le produit (avec une marge), et le produit va au centre du cadre.
// Quand la photo ne peut pas remplir le cadre sans décentrer le produit de plus de 10 %, la partie visible se resserre
// autour de lui, au milieu du cadre blanc. Ni position absolue ni object-fit : le PDF dessine l'image à sa place réelle
// et la coupe au bord de .mp-vue, comme l'écran.
function cadrerPhoto(img) {
  const nw = img.naturalWidth, nh = img.naturalHeight;
  if (!nw || !nh) { if (!img.complete) img.addEventListener('load', () => cadrerPhoto(img), {once: true}); return; }
  const [fw, fh] = img.dataset.cadre.split(' ').map(Number);
  const b = (img.dataset.boite || '').trim().split(/\s+/).map(Number);
  const ok = b.length === 4 && b.every(v => v >= 0 && v <= 100) && b[2] > b[0] && b[3] > b[1];
  const [x0, y0, x1, y1] = ok ? b.map(v => v / 100) : [0, 0, 1, 1];
  const marge = !ok ? 1 : Math.min(fw, fh) < 80 ? 1.1 : 1.16;
  const s = Math.min(fw / ((x1 - x0) * nw * marge), fh / ((y1 - y0) * nh * marge), 1.5);
  // Sur un axe : f la place, L la photo affichée, c le centre du produit et t sa taille (affichés). Rend [partie visible, décalage].
  const axe = (f, L, c, t) => {
    const v = Math.min(f, L), o = Math.min(0, Math.max(v - L, v / 2 - c));
    if (Math.abs(o + c - v / 2) <= 0.1 * v && o + c - t / 2 >= -0.5 && o + c + t / 2 <= v + 0.5) return [v, o];
    const w = Math.min(f, 2 * Math.min(c, L - c));
    return [w, w / 2 - c];
  };
  const [vw, ox] = axe(fw, nw * s, (x0 + x1) / 2 * nw * s, (x1 - x0) * nw * s);
  const [vh, oy] = axe(fh, nh * s, (y0 + y1) / 2 * nh * s, (y1 - y0) * nh * s);
  const px = v => Math.round(v * 100) / 100 + 'px';
  img.parentElement.style.cssText = `width:${px(vw)};height:${px(vh)}`;
  img.style.cssText = `width:${px(nw * s)};height:${px(nh * s)};margin:${px(oy)} 0 0 ${px(ox)}`;
  img.classList.add('cadree');
}
const qteBundle = (q, taille) => `<div class="mp-qte"><span class="lab">Quantité</span><span class="T4 ol" style="font-size:${taille}px">${q}</span></div>`;
const marqueBundle = (it, cl = '') => it.marque ? `<div class="lab${cl}">${esc(it.marque)}</div>` : '';
// 1 à 3 produits : des cartes, photo en haut (une seule carte : photo à gauche).
function cartesBundle(items) {
  const n = items.length, h = BB - BY;
  // Un seul produit (03/12/2026, Ilian : « là c'est moche ») : comme une fiche, la photo dans son cadre à gauche avec le carré citron,
  // le texte sur le fond de la page à droite, la quantité dans un bandeau noir en bas.
  if (n === 1) {
    const it = items[0], pw = 560, tx = BX + pw + 56, tw = BX + BW - tx;
    return `<div class="ab cadre mp-une-photo" style="left:${BX}px;top:${BY}px;width:${pw}px;height:${h}px">${photoBundle(it, pw - 20, h - 20)}</div>`
      + `<div class="carre" style="left:${BX + pw - 44}px;top:${BB - 44}px;width:88px;height:88px"></div>`
      + `<div class="ab mp-une" style="left:${tx}px;top:${BY}px;width:${tw}px;height:${h}px">${marqueBundle(it)}<div class="T4">${esc(it.nom)}</div>`
      + (it.modele ? `<div class="txt mp-modele">${esc(it.modele)}</div>` : '')
      + (it.sert ? `<div class="lab mp-quoi">À quoi il sert</div><div class="txt">${esc(ajuste(it.sert, tw, 6, TXT))}</div>` : '')
      + `<div class="ap-noir fd mp-une-qte"><span class="lab">Quantité</span><span class="T4">${it.qte}</span></div></div>`;
  }
  // Une carte sans marque ou sans modèle garde leurs lignes, pour que les noms restent alignés d'une carte à l'autre.
  const gap = 24, w = Math.floor((BW - gap * (n - 1)) / n), hPhoto = n === 2 ? 210 : 150;
  const marques = items.some(it => it.marque), modeles = items.some(it => it.modele);
  return items.map((it, i) => `<div class="ab mp-carte" style="left:${BX + i * (w + gap)}px;top:${BY}px;width:${w}px;height:${h}px">${photoBundle(it, w - 18, hPhoto)}`
    + `<div class="mp-corps">${marqueBundle(it) || (marques ? '<div class="lab">&nbsp;</div>' : '')}<div class="T4" style="font-size:${n === 2 ? 32 : 26}px">${esc(it.nom)}</div>`
    + (it.modele || modeles ? `<div class="txt mp-modele">${it.modele ? esc(it.modele) : '&nbsp;'}</div>` : '')
    + (it.sert ? `<div class="pt mp-sert">${esc(ajuste(it.sert, w - 50, n === 2 ? 5 : 3, PT))}</div>` : '') + qteBundle(it.qte, 52) + '</div></div>').join('');
}
// 4 à 6 produits : un tableau, une ligne par produit.
function listeBundle(items) {
  const n = items.length, y = BY + 34;
  const h = Math.min(100, Math.floor((BB - y) / n)), ph = h - 14, pw = Math.min(124, Math.round(ph * 1.4)), cols = `${pw}px 300px minmax(0,1fr) 110px`;
  return `<div class="ab mp-tete" style="left:${BX}px;top:${BY}px;width:${BW}px;grid-template-columns:${cols}"><span class="lab" style="grid-column:span 2">Matériel</span><span class="lab">À quoi il sert</span><span class="lab mp-droite">Quantité</span></div>`
    + items.map((it, i) => `<div class="ab mp-ligne" style="left:${BX}px;top:${y + i * h}px;width:${BW}px;height:${h}px;grid-template-columns:${cols}">${photoBundle(it, pw, ph, 10)}`
      + `<div class="mp-nom">${marqueBundle(it)}<div class="T5">${esc(it.nom)}</div>${it.modele && h >= 84 ? `<div class="pt mp-modele">${esc(it.modele)}</div>` : ''}</div>`
      + `<div class="pt">${esc(ajuste(it.sert, BW - pw - 300 - 110 - 72, Math.floor((h - 6) / 19.6), PT))}</div><div class="T4 ol mp-droite" style="font-size:44px">${it.qte}</div></div>`).join('');
}
// 7 à 10 produits par page : deux colonnes de cinq lignes au plus.
function compactBundle(items) {
  const gauche = Math.ceil(items.length / 2), colW = (BW - 40) / 2, cols = '64px minmax(0,1fr) 64px', y = BY + 30, h = Math.floor((BB - y) / 5);
  return [items.slice(0, gauche), items.slice(gauche)].map((part, c) => {
    if (!part.length) return '';
    const x = BX + c * (colW + 40);
    return `<div class="ab mp-tete c" style="left:${x}px;top:${BY}px;width:${colW}px;grid-template-columns:${cols}"><span class="lab" style="grid-column:span 2">Matériel</span><span class="lab mp-droite">Quantité</span></div>`
      + part.map((it, i) => `<div class="ab mp-ligne c" style="left:${x}px;top:${y + i * h}px;width:${colW}px;height:${h}px;grid-template-columns:${cols}">${photoBundle(it, 64, Math.min(64, h - 14), 10)}`
        + `<div class="mp-nom">${marqueBundle(it, ' mp-marque-c')}<div class="mp-nom-c">${esc(it.nom)}</div>${it.sert ? `<div class="mp-sert-c">${esc(ajuste(it.sert, colW - 160, 2, SERT_C))}</div>` : ''}</div>`
        + `<div class="T4 ol mp-droite" style="font-size:34px">${it.qte}</div></div>`).join('');
  }).join('');
}
// La page se redessine seulement quand son contenu change. Chaque page montre une solution, dans une étiquette citron sous le titre ;
// le nom de la page dans la liste des pages la reprend (« Matériel proposé › Cybersécurité »).
function rendreBundle(P, N) {
  const pg = planBundle()[P.bundle] || {solution: '', suite: false, items: []}, items = pg.items;
  P.nom = 'Matériel proposé' + (pg.solution ? ' › ' + pg.solution : '') + (pg.suite ? ' (suite)' : '');
  const no = N.no.bundle ? `<span class="no t">${pad(N.no.bundle)}</span>` : '';
  const sig = JSON.stringify([no, pg]);
  if (P.sig === sig) return;
  P.sig = sig;
  const chapo = pg.suite ? '' : 'Le matériel prévu pour votre installation, avec les quantités.';
  let h = `<div class="tete">${no}<span class="T3 t">Matériel <span class="ol">proposé</span>${pg.suite ? ' <span class="ol">(suite)</span>' : ''}</span></div>`
    + (pg.solution || chapo ? `<div class="ab chapo t" style="left:96px;top:146px;width:${BW}px">${pg.solution ? `<span class="mp-solution">${esc(pg.solution)}</span>` : ''}${chapo}</div>` : '');
  if (!items.length) h += `<div class="ab ecran-seul mp-vide" style="left:${BX}px;top:${BY}px;width:${BW}px;height:${BB - BY}px"><div><b>Aucun matériel choisi pour l’instant.</b><br>Cochez les produits dans le panneau de gauche, bloc 5 « Le matériel proposé ». La page s’adapte au nombre de produits. Ce cadre ne sort pas dans le PDF.</div></div>`;
  else if (items.length <= 3) h += cartesBundle(items);
  else if (items.length <= 6) h += listeBundle(items);
  else h += compactBundle(items);
  P.el.innerHTML = h + '<div class="dos t"><span>Proposition commerciale</span><i></i><span class="b">Matériel proposé</span></div><div class="num t"></div>';
  $$('.mp-photo[data-cadre]', P.el).forEach(cadrerPhoto);
}
// Les bundles enregistrés dans ce navigateur, proposés dans toutes les propals.
function lireBundles() {
  const L = STOCK.lire(K_BUNDLES);
  return (Array.isArray(L) ? L : []).filter(b => b && String(b.nom || '').trim() && b.id)
    .map(b => Object.assign(nettoyerBundle(b), {id: String(b.id), nom: String(b.nom).trim().slice(0, 40), modifie: String(b.modifie || '')}));
}
const ecrireBundles = L => STOCK.ecrire(K_BUNDLES, L.map(b => ({id: b.id, nom: b.nom, items: b.items, autres: b.autres, modifie: b.modifie})));
let bundleVersion = 0;                 // change quand le matériel est remplacé d'un coup : le panneau se reconstruit
function ajouterBundle(b) {
  const liste = lireBundles(), deja = liste.find(x => x.nom.toLowerCase() === b.nom.toLowerCase());
  if (deja && !confirm(`Le bundle « ${deja.nom} » existe déjà. Le remplacer ?`)) return false;
  const nouveau = {id: deja ? deja.id : nouvelId(), nom: b.nom, items: Object.assign({}, b.items), autres: b.autres.map(a => Object.assign({}, a)), modifie: new Date().toISOString()};
  if (!ecrireBundles([nouveau, ...liste.filter(x => x !== deja)])) { message('Le navigateur n’a plus de place pour garder ce bundle.', true); return false; }
  return true;
}
function enregistrerBundle() {
  const champ = $('#p-bundle [data-bundle-nom]'), nom = champ.value.trim().slice(0, 40);
  if (!elementsBundle().length) { message('Choisissez d’abord le matériel du bundle.', true); return; }
  if (!nom) { message('Donnez un nom au bundle, par exemple « Bureau de 10 postes ».', true); champ.focus(); return; }
  if (!ajouterBundle({nom, items: S.bundle.items, autres: S.bundle.autres})) return;
  champ.value = '';
  bundleVersion++;
  majPanneau();
  message(`Bundle « ${nom} » enregistré : il sera proposé dans vos prochaines propals.`, false, 5000);
}
function chargerBundle(b) {
  if (elementsBundle().length && !confirm(`Remplacer le matériel déjà choisi par le bundle « ${b.nom} » ?`)) return;
  const avant = new Set(PAGES.filter(P => P.visible).map(P => P.cle));
  S.bundle = {on: true, items: Object.assign({}, b.items), autres: b.autres.map(a => Object.assign({}, a))};
  bundleVersion++;
  changer();
  signaler(avant, `Bundle « ${b.nom} »`);
}
function exporterBundle(b) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({format: 'bundle-green-cube', version: 1, nom: b.nom, items: b.items, autres: b.autres, modifie: b.modifie})], {type: 'application/json'}));
  a.download = `Bundle - ${b.nom}.json`.replace(/[\\/:*?"<>|]/g, '-');
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function ajouterAutre() {
  const z = $('#p-bundle'), champ = k => $(`[data-autre-champ="${k}"]`, z);
  const nom = champ('nom').value.trim();
  if (!nom) { message('Donnez un nom au matériel.', true); champ('nom').focus(); return; }
  if (S.bundle.autres.length >= MAX_AUTRES) { message(`${MAX_AUTRES} lignes au plus dans « Autre matériel ».`, true); return; }
  S.bundle.autres.push({id: nouvelId(), nom: nom.slice(0, 32), sert: champ('sert').value.trim().slice(0, 130), qte: qteOk(champ('qte').value)});
  champ('nom').value = ''; champ('sert').value = ''; champ('qte').value = '1';
  changer();
  $('#p-bundle [data-autre-champ="nom"]').focus();
  message(`« ${nom} » ajouté au matériel proposé.`);
}
// Un fichier de bundle reçu d'un collègue rejoint « Vos bundles ».
function importerBundle(p) {
  const b = nettoyerBundle(p), nom = String(p.nom || '').trim().slice(0, 40) || 'Bundle sans nom';
  if (!Object.keys(b.items).length && !b.autres.length) { message('Ce bundle ne contient aucun produit connu de ce site.', true); return; }
  if (!ajouterBundle({nom, items: b.items, autres: b.autres})) return;
  bundleVersion++;
  if ($('#vue-bibliotheque').classList.contains('active')) rendreBibliotheque(); else if (S) majPanneau();
  message(`Bundle « ${nom} » ajouté à vos bundles : choisissez-le dans le bloc 5 d’une propal.`, false, 6000);
}

/* ---------- valeurs des zones ---------- */
function infoDe(u) { const map = u._page.src === GEN && INFOS[u._page.nom]; return map ? map[+u.dataset.u] : null; }
function brut(u) {
  if (u._lire) return u._lire();                     // une zone du récapitulatif lit sa ligne (03/12/2026)
  const k = infoDe(u);
  if (k) { const v = S.infos[k]; return v ? {t: DATES.has(k) ? dateFR(v) : v, src: 'info'} : null; }
  if (Object.prototype.hasOwnProperty.call(S.valeurs, u._cle)) return {t: S.valeurs[u._cle], src: 'saisie'};
  if (AUTO.has(u._cle)) return {t: AUTO.get(u._cle), src: 'auto'};
  return null;
}
const texte = u => (u && (brut(u) || {}).t) || '';
const coche = u => Object.prototype.hasOwnProperty.call(S.cases, u._cle) ? !!S.cases[u._cle] : !!AUTOCB.get(u._cle);
const uniteDe = e => e && (e.matches('[data-u]') ? e : e.querySelector('[data-u]'));
const estMateriel = P => { const d = P.s.data; return !!(d.liste || d.grille || d.tableau || d.services); };

// Les lignes cochées d'une page de matériel : nom, quantité, tarif. En nouvelle charte, chaque équipement est une ligne
// .rg (la case en premier, puis le nom, à quoi il sert, la quantité [data-champ="0"] et parfois le tarif) ; les services
// « Inclus dans l'offre » sont des cases suivies de leur libellé (.coche).
const sansRenvoi = t => t.replace(/\s*\(voir [^)]*\)/, '').replace(/\s+/g, ' ').trim();
function lignesMateriel(P) {
  const d = P.s.data, res = [], rangs = $$('.rg.it', P.el);
  const champ = (r, k) => r.querySelector(`[data-champ="${k}"]`);
  const val = e => e ? texte(uniteDe(e)) : '';
  if (d.grille === 'cameras') {
    const type = /dôme/i.test(P.nom) ? 'Caméra dôme' : /tube/i.test(P.nom) ? 'Caméra tube' : 'Caméra';
    for (const r of rangs) {
      const c = champ(r, 'Modèle');
      if (!c) continue;
      const modele = val(c), qte = val(champ(r, '0'));
      if (modele || nombre(qte)) res.push({nom: type + (modele ? ' ' + modele : ''), qte, zq: uniteDe(champ(r, '0'))});
    }
    return res;
  }
  if (d.grille === 'nvr') {
    // Une colonne par modèle d'enregistreur : son nom est dans l'en-tête de la colonne (NVR 4, NVR 8…).
    const tetes = $$('.rg.tete-l > *', P.el);
    for (const r of rangs) [...r.children].forEach((col, j) => {
      const cb = col.matches('.op') && col.querySelector('.cb');
      if (!cb || !coche(cb)) return;
      const h = tetes[j] && (tetes[j].querySelector('.T5') || tetes[j]);
      res.push({nom: 'Enregistreur ' + (h ? h.textContent.trim() : ''), qte: val(champ(r, '0')), zq: uniteDe(champ(r, '0'))});
    });
    return res;
  }
  const titre = ($('.tete .T3', P.el) || {}).textContent || '';
  for (const cb of $$('.cb', P.el)) {
    if (!coche(cb)) continue;
    const r = cb.closest('.rg');
    if (!r) {                                            // un service coché, avec son libellé à côté
      const lib = cb.parentElement.matches('.coche') ? sansRenvoi(cb.parentElement.textContent) : '';
      if (lib) res.push({nom: lib, qte: ''});
      continue;
    }
    if (r.firstElementChild !== cb) continue;            // case d'une colonne (à garder, à remplacer…)
    const lab = $$('.txt', r).find(e => !e.dataset.champ && !e.querySelector('.champ'));
    const modele = champ(r, 'Modèle');
    const nom = (lab ? sansRenvoi(lab.textContent) : val(modele)) || titre.trim() || 'Équipement';
    const tarif = champ(r, 'Tarif');
    res.push({nom, qte: val(champ(r, '0')), prix: val(tarif), zq: uniteDe(champ(r, '0')), zp: uniteDe(tarif)});
  }
  return res;
}
// Le nom du service à côté d'une case. En (01), la ligne contient aussi le prestataire et le prix : seul « .sit-nom » compte.
const libelleCase = cb => {
  const l = cb.parentElement;
  if (!l || !l.matches('.coche')) return '';
  return (l.querySelector('.sit-nom') || l).textContent.replace(/\s+/g, ' ').trim();
};

// Tous les calculs, dans l'ordre où ils dépendent les uns des autres.
function calculer() {
  AUTO = new Map(); AUTOCB = new Map(); CHIFFRES = {};
  const auto = (P, u, v) => { const el = P && P.unites.get(u); if (el && v != null && v !== '') AUTO.set(el._cle, String(v)); };
  const autoCb = (P, u, v) => { const el = P && P.unites.get(u); if (el) AUTOCB.set(el._cle, !!v); };
  const p01 = page('(01) Votre situation'), pOffre = page(NOM_OFFRE), pComp = page(NOM_COMPARATIF);

  // (01) Votre situation : chaque case cochée, avec son prestataire et son prix par mois. Les prestataires (sans doublon)
  // et le total remplissent « Vos prestataires actuels » et « Ce que vous payez aujourd'hui » ; on peut taper par-dessus.
  const lignes01 = [];
  if (p01) {
    // « Ce dont vous avez besoin » (01/12/2026) : un besoin dont on a écrit le texte se coche seul ; on peut le décocher.
    BESOINS.forEach(b => autoCb(p01, b.cb, !!texte(p01.unites.get(b.txt)) || (b.titre != null && !!texte(p01.unites.get(b.titre)))));
    const prests = [];
    let total = 0, chiffre = false;
    for (let k = 0; k < SIT01.nb; k++) {
      const cb = p01.unites.get(SIT01.cases + k);
      if (!cb || !enPlace01(p01, k)) continue;
      const prest = texte(p01.unites.get(SIT01.prestataires + k)).replace(/\s+/g, ' ').trim();
      const prix = nombre(texte(p01.unites.get(SIT01.prix + k)));
      if (prest && !prests.some(p => p.toLowerCase() === prest.toLowerCase())) prests.push(prest);
      if (prix == null) continue;
      total += prix; chiffre = true;
      const nom = libelleCase(cb) + (prest ? ' (' + prest + ')' : '');
      lignes01.push({nom: nom.length > 40 ? nom.slice(0, 39).trim() + '…' : nom, prix});
    }
    const cbLoc = p01.unites.get(SIT01.location), prixLoc = cbLoc && coche(cbLoc) ? nombre(texte(p01.unites.get(SIT01.prixLocation))) : null;
    if (prixLoc != null) { total += prixLoc; chiffre = true; lignes01.push({nom: 'Location actuelle', prix: prixLoc}); }   // nom distinct de la « Location du matériel » de Green Cube (04/12/2026)
    // Deux lignes au plus dans « Vos prestataires actuels » (environ 84 caractères) : au-delà, « et 3 autres ».
    const liste = k => prests.slice(0, k).join(', ') + (k < prests.length ? ` et ${prests.length - k} autre${prests.length - k > 1 ? 's' : ''}` : '');
    let k = prests.length;
    while (k > 1 && liste(k).length > 84) k--;
    if (prests.length) auto(p01, U01.prestataire, liste(k));
    if (chiffre) auto(p01, U01.montant, fmt(total));
  }

  // « Avant et après » de chaque solution : à gauche ce qui existe, à droite le matériel coché.
  for (const m of MODULES) {
    const pages = PAGES.filter(p => p.src === m && pageVisible(p));
    const aa = pages.find(p => /Avant et après$/.test(p.nom));
    if (!aa) continue;
    const avant = [], apres = [];
    for (const p of pages) if (estMateriel(p)) (p.s.data.grille === 'parc' ? avant : apres).push(...lignesMateriel(p));
    if (!avant.length && p01) for (const u of SITUATION_01[m.cle] || []) {
      const cb = p01.unites.get(u);
      if (cb && enPlace01(p01, u - SIT01.cases)) avant.push({nom: libelleCase(cb), qte: ''});
    }
    for (const [base, lignes] of [[0, avant], [40, apres]]) {
      let L = lignes;
      if (L.length > 13) L = L.slice(0, 12).concat([{nom: `Autres équipements (${L.length - 12})`, qte: ''}]);
      const court = t => t.length > 36 ? t.slice(0, 35).trim() + '…' : t;
      L.forEach((l, k) => { auto(aa, base + 3 * k, court(l.nom)); auto(aa, base + 3 * k + 1, l.qte); if (l.prix) auto(aa, base + 3 * k + 2, l.prix); });
    }
  }

  // Totaux de tous les tableaux qui ont une ligne « Total » (la zone est dans la dernière case de la ligne ;
  // le « € » écrit à côté de la zone dans la page n'est pas répété).
  const zoneCase = c => { const u = c && uniteDe(c); return u && u.classList.contains('champ') ? u : null; };
  for (const P of PAGES) if (pageVisible(P)) $$('table.tb', P.el).forEach(t => {
    const tot = t.querySelector('tr.total, tr.tot');
    const caseTot = tot && [...tot.cells].pop(), cible = zoneCase(caseTot);
    if (!cible) return;
    let somme = 0, vu = false;
    for (const tr of t.rows) {
      if (tr === tot || tr.querySelector('th')) continue;
      const u = zoneCase([...tr.cells].pop());
      const n = u ? nombre(texte(u)) : null;
      if (n != null) { somme += n; vu = true; }
    }
    const euroAcote = /€/.test([...caseTot.childNodes].filter(n => n !== cible).map(n => n.textContent).join(''));
    if (vu) AUTO.set(cible._cle, fmt(somme) + (euroAcote ? '' : NB + '€'));
  });

  // « Notre offre » : depuis le 03/12/2026, ses prix viennent du récapitulatif, type par type, sans les solutions ajoutées au comparatif,
  // qui y ont déjà leur ligne ; un prix tapé ici reste celui du commercial. Tout ce qui est retenu part dans le comparatif : la location,
  // les abonnements et la maintenance par mois ou par an, l'achat payé une fois (déduit de l'économie sur plusieurs années).
  const lignesR = lignesRecap(pOffre);
  const lignesOffre = [];
  OFFRE_AN = Object.fromEntries(OFFRE_PERIODE.map(k => [k, offreAn(k, lignesR)]));
  if (pOffre) {
    const prix = u => nombre(texte(pOffre.unites.get(u))), retenu = u => coche(pOffre.unites.get(u));
    const {prix: X, retenue: R} = OFFRE;
    const duRecap = {};
    for (const c of $$('.offre-col[data-formule]', pOffre.el)) {
      const k = c.dataset.formule, an = !!OFFRE_AN[k], s = $('.per-offre', c);
      if (s) s.textContent = an ? 'par an' : 'par mois';
      for (const b of $$('[data-offre-per]', c)) b.setAttribute('aria-pressed', String((b.dataset.per === 'an') === an));
    }
    for (const [k, T] of Object.entries(OFFRE_TYPE)) {
      const s = sousTotalSaisi(T), z = pOffre.unites.get(X[k]);       // le sous-total tapé dans le récapitulatif (03/12/2026)
      duRecap[k] = s != null && !Object.prototype.hasOwnProperty.call(S.valeurs, z._cle);
      if (s != null && !(k === 'maintenance' && S.maintenance === 'non')) auto(pOffre, X[k], fmt(s));
    }
    const achat = prix(X.achat), loc = prix(X.location), abo = prix(X.abonnements), mt = prix(X.maintenance);
    // Achat et location tapés tous deux à la main : c'est un choix, le commercial coche. Un prix qui vient du récapitulatif n'est pas
    // une autre formule mais une partie de l'offre (le câblage acheté, le matériel loué) : les deux sont retenus.
    autoCb(pOffre, R.achat, duRecap.achat || (achat != null && (loc == null || duRecap.location)));
    autoCb(pOffre, R.location, duRecap.location || (loc != null && (achat == null || duRecap.achat)));
    autoCb(pOffre, R.abonnements, abo > 0);
    autoCb(pOffre, R.maintenance, S.maintenance === 'oui' || (!S.maintenance && mt > 0));
    if (S.maintenance === 'non') auto(pOffre, X.maintenance, '0');
    if (achat > 0 && retenu(R.achat)) lignesOffre.push({nom: 'Achat du matériel', prix: achat, achat: true});
    if (loc != null && retenu(R.location)) lignesOffre.push({nom: 'Location du matériel', prix: loc, an: OFFRE_AN.location});
    if (abo != null && retenu(R.abonnements)) lignesOffre.push({nom: 'Abonnements', prix: abo, an: OFFRE_AN.abonnements});
    if (mt != null && retenu(R.maintenance)) lignesOffre.push({nom: 'Maintenance', prix: mt, an: OFFRE_AN.maintenance});
  }
  // Le comparatif : aujourd'hui (situation actuelle chiffrée, sinon le montant de (01)) contre Green Cube.
  // Côté Green Cube : les solutions ajoutées en fin de partie ; pour une solution sans ajout, le total de son « Avant et après » ; puis l'offre retenue.
  if (pComp) {
    let gauche = [], droite = [];
    const ajoutees = solutionsAjoutees();
    for (const m of MODULES) {
      const aa = PAGES.find(p => p.src === m && /Avant et après$/.test(p.nom) && pageVisible(p));
      if (aa) for (let k = 0; k < 13; k++) {
        const pr = nombre(texte(aa.unites.get(3 * k + 2)));
        if (pr != null) gauche.push({nom: texte(aa.unites.get(3 * k)) || m.court, prix: pr, m});
      }
      const siennes = ajoutees.filter(l => l.m === m);
      if (siennes.length) droite.push(...siennes);
      else if (aa) { const tot = nombre(texte(aa.unites.get(79))); if (tot != null) droite.push({nom: m.court, prix: tot, m}); }
    }
    // Depuis le 12/11/2026 : les prix tapés à côté des cases de (01) passent en premier, une ligne par service avec son prestataire.
    // Au-delà de six lignes, les dernières se regroupent en « Autres services ».
    // Depuis le 01/12/2026, une ligne modifiée à la main devient celle du commercial : la ligne calculée qu'elle montrait ne revient pas
    // plus bas ; une ligne retirée (la croix) ne revient pas non plus, sauf avec « Rétablir ».
    const zc = u => pComp.unites.get(u), tapee = u => Object.prototype.hasOwnProperty.call(S.valeurs, zc(u)._cle);
    const manuelle = u => tapee(u) || tapee(u + 1);
    for (const k of Object.keys(S.comp.remplace)) {
      const u = [...COMP.gc, ...COMP.auj].find(x => zc(x)._cle === k);
      if (u == null || !manuelle(u)) delete S.comp.remplace[k];
    }
    const prises = new Set([...S.comp.retires, ...Object.values(S.comp.remplace)]);
    const libresG = COMP.gc.filter(u => !manuelle(u)), libresA = COMP.auj.filter(u => !manuelle(u));
    if (lignes01.length) {
      const n = Math.max(libresA.length, 1);
      gauche = lignes01.length > n
        ? lignes01.slice(0, n - 1).concat([{nom: `Autres services (${lignes01.length - n + 1})`, prix: lignes01.slice(n - 1).reduce((s, l) => s + l.prix, 0)}])
        : lignes01.slice();
    } else if (gauche.length > 6) gauche = MODULES.map(m => ({nom: m.court + ', aujourd’hui', prix: gauche.filter(l => l.m === m).reduce((s, l) => s + l.prix, 0), n: gauche.filter(l => l.m === m).length})).filter(l => l.n);
    if (!gauche.length && p01) {
      const a = nombre(texte(p01.unites.get(U01.montant)));
      const nom = texte(p01.unites.get(U01.prestataire)) || 'Vos prestataires actuels';
      if (a != null) gauche = [{nom: nom.length > 40 ? nom.slice(0, 39).trim() + '…' : nom, prix: a}];
    }
    droite.push(...lignesOffre);
    // Une ligne tapée à la main garde sa place : le calcul remplit les lignes libres.
    // (« gauche » : ce que le client paie aujourd'hui, à gauche de la page ; « droite » : Green Cube, à droite de la page, sur le noir.)
    const libres = libresG, max = Math.max(libres.length, 1);
    // Six lignes au plus : on regroupe en une ligne la solution qui en a le plus, autant de fois qu'il faut, puis le reste passe en « Autres services ».
    // Depuis le 03/12/2026, on ne regroupe que des prix de même période (par mois, par an, achat).
    const perL = l => l.achat ? 'achat' : l.an ? 'an' : 'mois';
    while (droite.length > max) {
      const nb = new Map(), grp = l => l.m && !l.groupe ? l.m.cle + '|' + perL(l) : null;
      droite.forEach(l => { const g = grp(l); if (g) nb.set(g, (nb.get(g) || 0) + 1); });
      const [g, n] = [...nb].sort((x, y) => y[1] - x[1])[0] || [];
      if (!g || n < 2) break;
      const siennes = droite.filter(l => grp(l) === g), i = droite.indexOf(siennes[0]), l0 = siennes[0], per = perL(l0);
      const prix = siennes.reduce((t, l) => t + l.prix, 0);
      droite = droite.filter(l => grp(l) !== g);
      droite.splice(i, 0, {m: l0.m, groupe: true, nom: l0.m.court, cleGc: 'gc:' + l0.m.court + (per === 'mois' ? '' : '|' + per), prix,
        achat: l0.achat, an: l0.an, aff: prix === 0 && siennes.every(l => l.aff) ? 'Inclus' : null});
    }
    if (droite.length > max) {
      // Le reste en une ligne : de même période si possible (achats et prix par an d'abord, à leur place), sinon ramené au mois.
      const tete = droite.filter(l => perL(l) !== 'mois'), ordre = tete.length < max ? [...tete, ...droite.filter(l => perL(l) === 'mois')] : droite;
      const reste = ordre.slice(max - 1), une = new Set(reste.map(perL)).size === 1;
      const prix = reste.reduce((t, l) => t + (une ? l.prix : l.achat ? 0 : l.an ? l.prix / 12 : l.prix), 0);
      droite = ordre.slice(0, max - 1).concat([{nom: 'Autres services', prix: Math.round(prix * 100) / 100, achat: une && !!reste[0].achat, an: une && !!reste[0].an}]);
    }
    LIGNE_AUTO = new Map(); LIGNE_ACHAT = new Set(); LIGNE_AN = new Set();
    // Jamais deux fois la même ligne d'un même côté (04/12/2026, Ilian : « des fois on voit 2 fois la partie location dans le comparatif
    // […] ca ne doit pas arriver ») : une ligne calculée dont le nom est déjà tapé à la main, ou déjà placée, n'est pas ajoutée.
    const nomN = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const placer = (cote, lignes, cases) => { const vus = new Set((cote === 'gc' ? COMP.gc : COMP.auj).filter(manuelle).map(u => nomN(texte(zc(u)))));
      const une = new Map();   // deux lignes calculées du même nom et de même période : une seule ligne, prix additionnés
      lignes = lignes.filter(l => { const k = nomN(l.nom), kp = k + '|' + (l.achat ? 'achat' : l.an ? 'an' : 'mois');
        if (vus.has(k)) return false;
        if (une.has(kp)) { une.get(kp).prix += l.prix || 0; return false; }
        une.set(kp, l); return true; });
      return lignes.map(l => Object.assign(l, {cle: l.cleGc || cote + ':' + l.nom})).filter(l => !prises.has(l.cle))
      .slice(0, cases.length).forEach((l, k) => {
        auto(pComp, cases[k], l.nom); auto(pComp, cases[k] + 1, l.aff || fmt(l.prix));
        LIGNE_AUTO.set(zc(cases[k])._cle, l.cle);
        if (l.achat) LIGNE_ACHAT.add(l.cle);
        else if (l.an) LIGNE_AN.add(l.cle);
      }); };
    placer('auj', gauche, libresA);
    placer('gc', droite, libres);
    // Les totaux suivent ce qui est écrit dans les lignes, calculé ou tapé à la main.
    const somme = (lignes, garder = () => true) => {
      let t = 0, vu = false;
      for (const u of lignes) {
        if (!garder(u)) continue;
        const nom = texte(pComp.unites.get(u)), n = nombre(texte(pComp.unites.get(u + 1)));
        if (nom || n != null) { vu = true; t += n || 0; }
      }
      return vu ? t : null;
    };
    // Côté Green Cube, le total est par mois : une ligne payée par an y compte pour un douzième ; les lignes à l'achat sont additionnées
    // à part (03/12/2026).
    const Ls = somme(COMP.auj), Rm = somme(COMP.gc, u => !enAchat(u) && !enAn(u)), Ran = somme(COMP.gc, enAn), achats = somme(COMP.gc, enAchat);
    const An = Ran || 0, A = achats || 0;
    const Rs = Rm != null || Ran != null ? Math.round(((Rm || 0) + An / 12) * 100) / 100 : achats != null ? 0 : null;
    if (Ls != null) auto(pComp, COMP.aujTotal, fmt(Ls));
    if (Rs != null) auto(pComp, COMP.gcTotal, fmt(Rs));
    const at = $('.achat-total', pComp.el);
    if (at) at.textContent = A > 0 || An > 0 ? ' par mois' + (An > 0 ? ', prix par an / 12' : '') + (A > 0 ? ` · achat ${fmt(A)}${NB}€${NB}HT` : '') : '';
    const L = nombre(texte(pComp.unites.get(COMP.aujTotal))), R = nombre(texte(pComp.unites.get(COMP.gcTotal)));
    CHIFFRES = {L, R, achat: A, an: An, actuel: p01 ? nombre(texte(p01.unites.get(U01.montant))) : null};
    // L'économie par an compare les prix par mois ; sur plusieurs années, l'achat est déduit. Pas d'économie au bout : rien de calculé.
    if (L != null && R != null && L > R) {
      const ans = nombre(texte(pComp.unites.get(COMP.ans))) || 5;
      const eco = (L - R) * 12, net = eco * ans - A;
      if (net > 0) {
        auto(pComp, COMP.eco, fmt(Math.round(eco)));
        auto(pComp, COMP.pourcent, String(Math.round((L - R) / L * 100)));
        auto(pComp, COMP.ans, String(ans));
        auto(pComp, COMP.ecoTotal, fmt(Math.round(net)));
        Object.assign(CHIFFRES, {eco, ans, net});
      }
    }
    const fe = $('.fin-eco', pComp.el);
    if (fe) fe.textContent = A > 0 ? ', achat déduit.' : '.';
  }
  // Le récapitulatif, en dernier : il reprend les prix tapés à la main dans « Notre offre ».
  majRecap(lignesR, pOffre);
}

/* ---------- page « Récapitulatif » (02/12/2026, rangée par type le 03/12/2026) ---------- */
// Le nom d'une case dans le récapitulatif : son attribut data-recap (« - » : la case n'y va pas), sinon le texte à côté de la case,
// sinon, quand ce texte ne dit rien seul (« Proposée », « Retenu »…), le titre de son bloc.
const propre = t => String(t || '').replace(/\s+/g, ' ').trim();
const MOTS_SEULS = /^(proposée?s?|retenue?s?|option retenue|compris dans l’offre|oui|non)$/i;
const BLOC_CASE = '.it, .cv, .tc, .dem, tr, .carte.ph';   // .carte.ph : téléphones et casques de l'Opérateur télécom (03/12/2026)
function nomCase(cb) {
  if (cb.dataset.recap) return cb.dataset.recap === '-' ? '' : cb.dataset.recap;
  const l = cb.parentElement && cb.parentElement.matches('.coche') ? propre(cb.parentElement.textContent) : '';
  if (l && !MOTS_SEULS.test(l)) return sansRenvoi(l);
  const b = cb.closest(BLOC_CASE), titre = b && (b.querySelector('.T5, .T4') || (b.matches('tr') && b.cells[1]));
  return titre ? sansRenvoi(propre(titre.textContent)) : l;
}
// La zone de quantité du bloc d'une case (« Prises », « Qté », « Écrans »…), s'il y en a une.
const zoneQteBloc = b => b && b.querySelector('.qte .champ[data-u], .choix [data-champ] .champ[data-u]');
const prixMois = n => n == null ? '' : n === 0 ? 'Inclus' : fmt(n) + NB + '€' + NB + '/' + NB + 'mois';

// Demande d'Ilian du 03/12/2026 : « je veux le nom du produit. Si c'est un achat, une location, une maintenance ou un abonnement,
// et le prix, et les quantités toujours […] qu'on puisse s'y repérer dans le récapitulatif ». Ses choix : quatre blocs par type ;
// le site choisit le type, le commercial le change d'un clic ; quantité et prix à remplir, modifiables à la main ; les sous-totaux
// remplissent « Notre offre », où l'on peut encore taper un prix à la main.
//
// Chaque ligne a une clé stable (sa case, sa zone de quantité, sa solution…). Quand sa quantité ou son prix existent déjà dans une
// page (liste du matériel, « Ajouter cette solution au comparatif », bloc 5), la zone du récapitulatif les montre et la saisie y
// retourne : la propal dit partout la même chose. Sinon, la saisie est gardée sous « RECAP|clé|q » et « RECAP|clé|p ».
// Une case peut donner son type dans la source (data-recap-type), comme les services de la Cybersécurité (03/12/2026).
const ABONNEMENT = /abonnement|télésurveillance|licence|forfait|hébergement|infogérance|sauvegarde en ligne/i;
const typeDefaut = (nom, partie, materiel) => /maintenance/i.test(nom + ' ' + partie) ? 'maintenance'
  : ABONNEMENT.test(nom) || ABONNEMENT.test(partie) ? 'abonnement' : materiel;
// Le matériel est acheté, sauf quand « Notre offre » dit, à la main, qu'il est loué.
function typeMateriel(pOffre) {
  if (!pOffre) return 'achat';
  const {prix: X, retenue: R} = OFFRE;
  const caseMain = u => { const z = pOffre.unites.get(u); return z && Object.prototype.hasOwnProperty.call(S.cases, z._cle) ? !!S.cases[z._cle] : null; };
  const prixMain = u => { const z = pOffre.unites.get(u); return !!z && Object.prototype.hasOwnProperty.call(S.valeurs, z._cle) && nombre(S.valeurs[z._cle]) != null; };
  if (caseMain(R.location) === true && caseMain(R.achat) !== true) return 'location';
  if (caseMain(R.location) !== false && prixMain(X.location) && !prixMain(X.achat)) return 'location';
  return 'achat';
}
const lirePropre = (k, auto) => () => Object.prototype.hasOwnProperty.call(S.valeurs, k) ? {t: S.valeurs[k], src: 'saisie'}
  : auto != null && auto !== '' ? {t: String(auto), src: 'auto'} : null;
const ecrirePropre = k => t => { if (t) S.valeurs[k] = t; else delete S.valeurs[k]; };
const parZone = (z, q) => q ? {lireQ: () => brut(z), ecrireQ: ecrirePropre(z._cle)} : {lireP: () => brut(z), ecrireP: ecrirePropre(z._cle)};
const prixDe = t => /^inclus$/i.test(propre(t)) ? 0 : nombre(t);
const valeurQ = it => it.fixe ? '' : propre((it.lireQ() || {}).t);
// Par mois, par an ou payé une fois (03/12/2026, Ilian : « dans le récapitulatif, je veux qu'on puisse cocher HT / mois, par An, ou achat
// direct »). Depuis le 03/12/2026 (soir), plus de prix par ligne : seuls les prix tapés dans les pages (flèche) et les solutions ajoutées au comparatif gardent leur période.
const parAn = it => it.type !== 'achat' && !!(it.fixe ? it.an : S.recap.an[it.cle]);
const periode = it => it.type === 'achat' ? 'fois' : parAn(it) ? 'an' : 'mois';

// Toutes les lignes, dans l'ordre de la propal. Seules comptent les pages affichées et gardées pour le PDF.
function lignesRecap(pOffre) {
  const imprimee = P => pageVisible(P) && !S.retirees[P.cle];
  const mat = typeMateriel(pOffre), L = [], vues = new Map();
  const ajouter = it => {
    const n = (vues.get(it.cle) || 0) + 1;
    vues.set(it.cle, n);
    if (n > 1) it.cle += '#' + n;
    const kq = 'RECAP|' + it.cle + '|q', kp = 'RECAP|' + it.cle + '|p';
    if (!it.lireQ) Object.assign(it, {lireQ: lirePropre(kq, it.qAuto), ecrireQ: ecrirePropre(kq)});
    if (!it.lireP) Object.assign(it, {lireP: lirePropre(kp, it.pAuto), ecrireP: ecrirePropre(kp)});
    it.type = S.recap.types[it.cle] || it.defaut;
    it.i = L.length;
    L.push(it);
  };
  const rangDe = (m, id) => { const pt = id && m.parties.find(p => p.id === id); return MODULES.indexOf(m) * 100 + (pt ? m.parties.indexOf(pt) + 1 : 0); };
  // Une solution ajoutée au comparatif en fin de partie : en tête de sa partie. Son prix est celui tapé sous la partie.
  for (const a of AJOUTS) {
    const v = S.ajouts[a.cle];
    if (!v || !v.on || !partieVisible(a.m, a.pt)) continue;
    ajouter({cle: 'aj|' + a.cle, nom: propre(v.nom) || a.pt.titre, defaut: 'abonnement', rang: rangDe(a.m, a.pt.id), ajout: true, qAuto: '1', ancre: a.el.querySelector('[data-ajout-prix]'),
      lireP: () => propre(v.prix) ? {t: propre(v.prix), src: 'saisie'} : null,
      ecrireP: t => { v.prix = t; if (t) v.on = true; }});
  }
  for (const P of ordre()) {
    if (P.src.type !== 'module' || !imprimee(P) || /Avant et après$/.test(P.nom)) continue;
    const id = P.materielDe || P.partie, pt = id && P.src.parties.find(p => p.id === id);
    const partie = pt ? pt.titre : sansNumero(P.nom), rang = rangDe(P.src, id);
    if (estMateriel(P)) {
      if (P.s.data.grille === 'parc') continue;                     // « Ce que vous avez déjà » : la situation actuelle, pas l'offre
      for (const l of lignesMateriel(P)) ajouter(Object.assign({cle: 'mat|' + (l.zq ? l.zq._cle : P.cle + '|' + l.nom), nom: l.nom, defaut: typeDefaut(l.nom, '', mat), rang, ancre: l.zp},
        l.zq ? parZone(l.zq, true) : {qAuto: l.qte}, l.zp ? parZone(l.zp, false) : {}));
      continue;
    }
    if (P.option && S.options[P.cle]) ajouter({cle: 'opt|' + P.cle, nom: P.option, defaut: typeDefaut(P.option, partie, mat), rang});
    for (const cb of $$('.cb[data-u]', P.el)) {
      if (!coche(cb)) continue;
      const nom = nomCase(cb), zq = zoneQteBloc(cb.closest(BLOC_CASE));
      if (nom) ajouter(Object.assign({cle: 'cb|' + cb._cle, nom, defaut: TYPES_RECAP.includes(cb.dataset.recapType) ? cb.dataset.recapType : typeDefaut(nom, partie, 'achat'), rang}, zq ? parZone(zq, true) : {}));
    }
    // Une quantité tapée sans case à côté (la platine de rue, le moniteur intérieur…) compte aussi.
    for (const q of $$('.qte', P.el)) {
      const b = q.closest(BLOC_CASE);
      if (!b || b.querySelector('.cb')) continue;
      const titre = b.querySelector('.T5, .T4'), zq = zoneQteBloc(b);
      if (!titre || !zq || !(nombre(texte(zq)) > 0)) continue;
      const nom = sansRenvoi(propre(titre.textContent));
      ajouter(Object.assign({cle: 'q|' + zq._cle, nom, defaut: typeDefaut(nom, partie, mat), rang}, parZone(zq, true)));
    }
  }
  const pb = PAGES.find(P => P.src === BUNDLE);
  if (S.bundle.on && !S.retirees[pb.cle]) for (const it of elementsBundle()) {
    const nom = it.nom + (it.modele ? ' ' + it.modele : '');
    ajouter({cle: 'bu|' + it.cle, nom, defaut: typeDefaut(nom, '', mat), rang: 10000,
      lireQ: () => ({t: fmt(it.qte), src: 'saisie'}),
      ecrireQ: t => {                                   // la quantité du bloc 5 : de 1 à 999
        const n = parseInt(t, 10);
        if (!(n >= 1)) return;
        const a = S.bundle.autres.find(x => 'autre:' + x.id === it.cle);
        if (a) a.qte = Math.min(999, n); else S.bundle.items[it.cle] = Math.min(999, n);
      }});
  }
  const dansBundle = new Set(S.bundle.on ? Object.keys(S.bundle.items) : []);
  for (const P of PAGES) if (P.produit && S.fiches[P.produit] && !dansBundle.has(P.produit) && !S.retirees[P.cle]) {
    const nom = P.s.data.nom || sansNumero(P.nom);
    ajouter({cle: 'fi|' + P.produit, nom, defaut: typeDefaut(nom, '', mat), rang: 10001});
  }
  return L.sort((a, b) => a.rang - b.rang || a.i - b.i);
}
// « Notre offre » et ses quatre formules, dans le vocabulaire du récapitulatif.
const OFFRE_TYPE = {achat: 'achat', location: 'location', abonnements: 'abonnement', maintenance: 'maintenance'};
const NOMS_OFFRE = {achat: 'Achat du matériel', location: 'Location du matériel', abonnements: 'Abonnements', maintenance: 'Contrat de maintenance'};
// Location, abonnements, maintenance de « Notre offre » : par an si le commercial l'a choisi (dans l'offre ou à côté du sous-total
// du récapitulatif), sinon par mois.
const offreAn = k => OFFRE_PERIODE.includes(k) && S.offre.an[k] === true;
// Depuis le 03/12/2026 (Ilian : « tu peux enlever le prix par ligne dans le recap, et faut qu'on puisse le remplir manuellement », choix
// « Plus de prix par ligne ») : les lignes n'ont plus de prix ni de période. Chaque bloc a un sous-total tapé à la main, gardé sous
// « RECAP|st|type », qui remplit sa formule de « Notre offre » ; un prix tapé et retenu dans « Notre offre » s'affiche à sa place.
// Les totaux s'additionnent seuls et se tapent aussi à la main (« RECAP|tot|fois », « |mois », « |an »).
const K_OFFRE = {achat: 'achat', location: 'location', abonnement: 'abonnements', maintenance: 'maintenance'};
const cleST = T => 'RECAP|st|' + T, cleTot = p => 'RECAP|tot|' + p;
const aValeur = k => Object.prototype.hasOwnProperty.call(S.valeurs, k);
const perBloc = T => T === 'achat' ? 'fois' : OFFRE_AN[K_OFFRE[T]] ? 'an' : 'mois';
const sousTotalSaisi = T => aValeur(cleST(T)) ? prixDe(S.valeurs[cleST(T)]) : null;
// La zone de prix de « Notre offre » pour ce type, quand un prix y est tapé à la main et compte (page gardée, formule retenue).
function offreMain(T, pOffre) {
  const z = pOffre && pOffre.unites.get(OFFRE.prix[K_OFFRE[T]]), r = pOffre && pOffre.unites.get(OFFRE.retenue[K_OFFRE[T]]);
  return z && r && aValeur(z._cle) && coche(r) && pageVisible(pOffre) && !S.retirees[pOffre.cle] ? z : null;
}
const lireSousTotal = (T, pOffre) => { const z = offreMain(T, pOffre); return z ? {t: S.valeurs[z._cle], src: 'saisie'} : aValeur(cleST(T)) ? {t: S.valeurs[cleST(T)], src: 'saisie'} : null; };
function ecrireSousTotal(T, pOffre, t) {
  const z = offreMain(T, pOffre);
  if (z) delete S.valeurs[z._cle];                       // la saisie d'ici remplace celle de « Notre offre », qui la reprend
  if (t) S.valeurs[cleST(T)] = t; else delete S.valeurs[cleST(T)];
}
const lireTotal = p => aValeur(cleTot(p)) ? {t: S.valeurs[cleTot(p)], src: 'saisie'}
  : RECAP_SOMMES.total && RECAP_SOMMES.total[p] != null ? {t: fmt(Math.round(RECAP_SOMMES.total[p] * 100) / 100), src: 'auto'} : null;
// Les quatre blocs, les sous-totaux, les totaux et les pages.
function majRecap(lignes, pOffre) {
  const blocs = TYPES_RECAP.map(type => ({type, items: lignes.filter(it => it.type === type)}));
  // Un bloc sans ligne garde sa place quand il a un prix (tapé ici, ou tapé et retenu dans « Notre offre ») : une ligne à son nom
  // (« Location du matériel »), puis son sous-total.
  for (const b of blocs) if (!b.items.length && lireSousTotal(b.type, pOffre)) {
    const k = K_OFFRE[b.type];
    b.items.push({cle: 'offre|' + k, nom: NOMS_OFFRE[k], type: b.type, fixe: true});
  }
  const pleins = blocs.filter(b => b.items.length);
  // Les sommes, par période : payé une fois, par mois, par an. Chaque bloc a son sous-total (tapé à la main), le bas du tableau les totaux.
  RECAP_SOMMES = {total: {}};
  const vues = new Set();
  for (const b of pleins) {
    const p = perBloc(b.type), v = lireSousTotal(b.type, pOffre), n = v ? prixDe(v.t) : null;
    vues.add(p);
    RECAP_SOMMES[b.type] = n == null ? {} : {[p]: n};
    if (n != null) RECAP_SOMMES.total[p] = (RECAP_SOMMES.total[p] || 0) + n;
  }
  RECAP_LIGNES = new Map(pleins.flatMap(b => b.items.map(it => [it.cle, it])));
  RECAP_NB = RECAP_LIGNES.size;
  // Ce qui manque : un sous-total sans prix, une quantité (sauf pour les lignes fixes).
  RECAP_MANQUE = {prix: pleins.filter(b => RECAP_SOMMES[b.type][perBloc(b.type)] == null).length, qte: 0};
  for (const b of pleins) for (const it of b.items) if (!it.fixe && !valeurQ(it)) RECAP_MANQUE.qte++;
  majFleches();
  RECAP_PAGES = paginerRecap(pleins, {fois: vues.has('fois'), mois: vues.has('mois'), an: vues.has('an')});
}
const QUAND = {fois: 'payé une fois', mois: 'par mois', an: 'par an'};
const persDe = b => [perBloc(b.type)];
// Deux colonnes par page, remplies à la hauteur : sous l'en-tête du tableau, RECAP_H px pour le nom d'un bloc (34 px), une ligne (28 px),
// un sous-total (30 px) et un total (40 px). Le nom d'un bloc ne reste pas seul en bas d'une colonne, son sous-total ne part pas seul
// en haut de la suivante ; un bloc coupé reprend son nom, suivi de « (suite) », en haut de la colonne suivante.
const RECAP_H = 410, H_LIGNE = 28, H_GROUPE = 34, H_SOUS = 30, H_TOTAL = 40;
function paginerRecap(blocs, tot) {
  const pages = [];
  let cols = [], col = [], h = 0;
  const fermer = () => { cols.push(col); col = []; h = 0; if (cols.length === 2) { pages.push(cols); cols = []; } };
  const poser = (l, haut) => { col.push(l); h += haut; };
  // Un bloc qui mêle des prix par mois et par an a deux sous-totaux, un par période.
  for (const b of blocs) {
    const pers = persDe(b), quand = pers.map(p => QUAND[p]).join(' et ');
    b.items.forEach((it, i) => {
      const der = i === b.items.length - 1, besoin = H_LIGNE + (der ? H_SOUS * pers.length : 0);
      if (i === 0 && col.length && h + H_GROUPE + besoin > RECAP_H) fermer();
      else if (i > 0 && h + besoin > RECAP_H) fermer();
      if (i === 0 || !col.length) poser({g: b.type, quand, suite: i > 0}, H_GROUPE);
      poser({cle: it.cle}, H_LIGNE);
      if (der) for (const p of pers) poser({st: b.type, per: p, plusieurs: pers.length > 1}, H_SOUS);
    });
  }
  const totaux = ['fois', 'mois', 'an'].filter(p => tot[p]);
  if (totaux.length) {
    if (h + H_TOTAL * totaux.length > RECAP_H) fermer();
    for (const t of totaux) poser({total: t}, H_TOTAL);
  }
  if (col.length) fermer();
  if (cols.length) { cols.push([]); pages.push(cols); }
  if (pages.length > NB_PAGES_RECAP) {                 // au-delà de quatre pages, la dernière ligne dit ce qui ne tient pas
    const reste = pages.slice(NB_PAGES_RECAP).flat(2).filter(l => l.cle).length, der = pages[NB_PAGES_RECAP - 1][1];
    der.splice(der.length - 1, 1, {autres: reste});
    pages.length = NB_PAGES_RECAP;
  }
  return pages.length ? pages : [[[], []]];
}
// Un nom trop long pour sa colonne est coupé au dernier mot qui tient, avec « … » (mesuré avec la police des tableaux).
function couper(t, larg, police) {
  if (!document.fonts.check(police)) return t.length > 44 ? t.slice(0, 43).trim() + '…' : t;
  REGLE.font = police;
  if (REGLE.measureText(t).width <= larg) return t;
  let s = t;
  while (s.length > 1 && REGLE.measureText(s + '…').width > larg) s = s.slice(0, s.lastIndexOf(' ') > 0 ? s.lastIndexOf(' ') : s.length - 1);
  return s.trim() + '…';
}
const RX = 96, RW = 524, RG = 40, RY = 200, RQ = 56, RP = 132, POLICE_RECAP = '13px Montserrat';
const SUFFIXE = {fois: NB + '€', mois: NB + '€' + NB + '/' + NB + 'mois', an: NB + '€' + NB + '/' + NB + 'an'};
const TOTAL_NOM = {fois: 'À payer une fois', mois: 'Total par mois', an: 'Total par an'};
const tuileRecap = T => `<span class="rc-tuile rc-${T}"><img alt="" src="${ICONES_RECAP[T]}"></span>`;
// À côté du sous-total de la location, des abonnements et de la maintenance (écran seulement) : par mois ou par an, comme dans « Notre offre ».
const choixPerBloc = (T, per) => T === 'achat' ? '' : `<span class="per-choix ecran-seul" role="group" aria-label="Sous-total ${TYPE_RECAP[T].nom.toLowerCase()} : par mois ou par an">`
  + [['mois', '/ mois'], ['an', '/ an']].map(([p, t]) => `<button type="button" data-offre-per="${K_OFFRE[T]}" data-per="${p}" aria-pressed="${p === per}" title="Payé ${QUAND[p]}">${t}</button>`).join('') + '</span>';
function tableRecap(lignes, x) {
  const larg = RW - RQ - RP - 10 - 20;                  // 20 px pour la pastille du type
  return `<table class="tb recap-tb" style="left:${x}px;top:${RY}px;width:${RW}px"><colgroup><col><col style="width:${RQ}px"><col style="width:${RP}px"></colgroup>`
    + '<thead><tr><th>Ce que vous prenez</th><th class="d">Qté</th><th class="d">Prix HT</th></tr></thead><tbody>'
    + lignes.map(l => {
      if (l.g) return `<tr class="rc-g rc-${l.g}"><td colspan="3">${tuileRecap(l.g)}<span class="rc-titre">${TYPE_RECAP[l.g].nom}</span><span class="rc-quand">${l.quand || TYPE_RECAP[l.g].quand}${l.suite ? ' (suite)' : ''}</span></td></tr>`;
      if (l.st) return `<tr class="rc-st rc-${l.st}" data-rc-st="${l.st}" data-rc-p="${l.per}"><td colspan="2">Sous-total ${TYPE_RECAP[l.st].nom.toLowerCase()}${choixPerBloc(l.st, l.per)}</td>`
        + '<td class="d"><span class="champ" data-u="0" data-rz="st">[Prix]</span><span class="rc-u"></span></td></tr>';
      if (l.total) return `<tr class="total" data-rc-tot="${l.total}"><td colspan="2">${TOTAL_NOM[l.total]}</td><td class="d"><span class="champ" data-u="0" data-rz="tot">[Total]</span><span class="rc-u"></span></td></tr>`;
      if (l.autres) return `<tr><td colspan="3">… et ${l.autres} autre${l.autres > 1 ? 's' : ''} élément${l.autres > 1 ? 's' : ''}</td></tr>`;
      const it = RECAP_LIGNES.get(l.cle), T = TYPE_RECAP[it.type];
      const pastille = it.fixe
        ? `<span class="rc-pastille rc-${it.type}"></span>`
        : `<button type="button" class="rc-pastille rc-${it.type}" data-rc-ligne="${esc(it.cle)}" title="${T.nom} : cliquez pour changer le type" aria-label="Type : ${T.nom}. Changer le type"></button>`;
      // Une ligne : la pastille du type, le nom et la quantité. Pas de prix par ligne : il se tape dans le sous-total du bloc.
      const q = it.fixe ? '' : '<span class="champ" data-u="0" data-rz="q">[Qté]</span>';
      return `<tr class="rc-l" data-rc="${esc(it.cle)}"><td title="${esc(it.nom)}">${pastille}<span class="rc-n">${esc(couper(it.nom, larg, POLICE_RECAP))}</span></td><td class="d">${q}</td><td class="d"></td></tr>`;
    }).join('')
    + '</tbody></table>';
}
function rendreRecap(P, N) {
  const cols = RECAP_PAGES[P.recap] || [[], []];
  const no = N.no.recap ? `<span class="no t">${pad(N.no.recap)}</span>` : '';
  const forme = cols.map(c => c.map(l => { const it = l.cle && RECAP_LIGNES.get(l.cle); return it ? [it.cle, it.type, periode(it), it.nom, !!it.fixe] : l; }));
  const sig = JSON.stringify([no, forme, document.fonts.check(POLICE_RECAP)]);
  // Pendant une saisie dans le tableau, on ne le redessine pas (la zone disparaîtrait sous les doigts) : il le sera à la fin de la saisie.
  const enSaisie = document.activeElement && document.activeElement._rc && P.el.contains(document.activeElement);
  if (P.sig !== sig && !enSaisie) {
    P.sig = sig;
    let h = `<div class="tete">${no}<span class="T3 t">Votre <span class="ol">récapitulatif</span>${P.recap ? ' <span class="ol">(suite)</span>' : ''}</span></div>`
      + (P.recap ? '' : `<div class="ab chapo t" style="left:96px;top:146px;width:1088px">Tout ce que comprend cette proposition, rangé par achat, location, abonnement et maintenance.</div>`);
    if (!cols[0].length) h += `<div class="ab ecran-seul mp-vide" style="left:${RX}px;top:${RY}px;width:${RW * 2 + RG}px;height:440px"><div><b>Rien n’est coché pour l’instant.</b><br>Tout ce que vous cochez dans la propal arrive ici, rangé par achat, location, abonnement et maintenance&nbsp;: le matériel et ses quantités, les options (bouton « Ajouter au récapitulatif » au-dessus d’une page), le câblage, les solutions ajoutées au comparatif. Ce cadre ne sort pas dans le PDF.</div></div>`;
    else h += cols.map((c, i) => c.length ? tableRecap(c, RX + i * (RW + RG)) : '').join('');
    P.el.innerHTML = h + '<div class="dos t"><span>Proposition commerciale</span><i></i><span class="b">Green Cube Technologies</span></div><div class="num t"></div>';
    for (const tr of $$('tr.rc-l', P.el)) for (const z of $$('.champ[data-rz]', tr)) {
      const it = RECAP_LIGNES.get(tr.dataset.rc);
      Object.assign(z, {_page: P, _cle: 'RECAP|' + it.cle + '|q', _ph: z.innerHTML, _phTexte: z.textContent.trim(), _rc: it.cle});
      z.contentEditable = 'plaintext-only';
      z.setAttribute('role', 'textbox');
      z.setAttribute('aria-label', 'Quantité : ' + it.nom);
    }
    // Les sous-totaux et les totaux se tapent à la main (03/12/2026).
    for (const tr of $$('tr[data-rc-st], tr[data-rc-tot]', P.el)) {
      const z = $('.champ[data-rz]', tr), st = tr.dataset.rcSt, p = tr.dataset.rcTot;
      Object.assign(z, {_page: P, _cle: st ? cleST(st) : cleTot(p), _ph: z.innerHTML, _phTexte: z.textContent.trim(), _rc: st ? 'st|' + st : 'tot|' + p});
      z.contentEditable = 'plaintext-only';
      z.setAttribute('role', 'textbox');
      z.setAttribute('aria-label', st ? 'Sous-total ' + TYPE_RECAP[st].nom.toLowerCase() + ', prix HT' : TOTAL_NOM[p] + ', prix HT');
    }
  }
  // Les valeurs, les sous-totaux et les totaux suivent chaque saisie sans redessiner le tableau : une zone en cours de saisie garde la main.
  const pOffre = page(NOM_OFFRE);
  for (const z of $$('.champ[data-rz]', P.el)) {
    if (z.dataset.rz === 'q') {
      const it = RECAP_LIGNES.get(z._rc);
      if (!it) continue;
      Object.assign(z, {_lire: it.lireQ, _ecrire: it.ecrireQ});
      rendreUnite(z);
      continue;
    }
    const tr = z.closest('tr'), st = tr.dataset.rcSt, p = tr.dataset.rcP || tr.dataset.rcTot;
    Object.assign(z, st ? {_lire: () => lireSousTotal(st, pOffre), _ecrire: t => ecrireSousTotal(st, pOffre, t)}
      : {_lire: () => lireTotal(p), _ecrire: t => { if (t) S.valeurs[cleTot(p)] = t; else delete S.valeurs[cleTot(p)]; }});
    rendreUnite(z);
    const v = z._lire();
    z.nextElementSibling.textContent = v && /\d/.test(z.textContent) ? SUFFIXE[p] : '';
    tr.classList.toggle('rc-sans', !v);
  }
}
// « Notre offre » : la location, les abonnements ou la maintenance par mois ou par an (aussi à côté du sous-total du récapitulatif).
// Le prix passe d'une période à l'autre (× 12 ou ÷ 12), qu'il soit tapé dans l'offre ou dans le récapitulatif.
function choisirPeriodeOffre(k, an) {
  if (!OFFRE_PERIODE.includes(k) || !!OFFRE_AN[k] === an) return;
  S.offre.an[k] = an;
  const conv = v => fmt(Math.round((an ? v * 12 : v / 12) * 100) / 100);
  const P = page(NOM_OFFRE), z = P && P.unites.get(OFFRE.prix[k]);
  const v = z && Object.prototype.hasOwnProperty.call(S.valeurs, z._cle) ? prixDe(S.valeurs[z._cle]) : null;
  if (v) S.valeurs[z._cle] = conv(v);
  const w = sousTotalSaisi(OFFRE_TYPE[k]);
  if (w) S.valeurs[cleST(OFFRE_TYPE[k])] = conv(w);
  changer();
  message(`${NOMS_OFFRE[k]} : prix HT ${an ? 'par an' : 'par mois'}. Le comparatif et le récapitulatif suivent.`);
}
// La petite flèche à côté d'un prix tapé dans une page (03/12/2026, demande d'Ilian : « une toute petite flèche à côté du prix qui nous
// laisse choisir si c'est de l'achat ou de la location ») : achat, location par mois ou par an. Elle range la ligne dans le récapitulatif
// et dans « Notre offre ». Posée en absolu, elle ne prend pas de place dans la slide, et elle ne sort pas dans le PDF.
const CHEVRON = '<svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const libelleFleche = it => it.type === 'achat' ? 'achat' : it.type === 'location' ? (parAn(it) ? 'loc./an' : 'loc./mois') : TYPE_RECAP[it.type].nom.toLowerCase() + (parAn(it) ? '/an' : '');
function majFleches() {
  const vues = new Set();
  for (const it of RECAP_LIGNES.values()) {
    const a = it.ancre;
    if (!a || !a.isConnected) continue;
    let b = a.nextElementSibling;
    if (!b || !b.classList.contains('fl-type')) { b = document.createElement('button'); b.type = 'button'; b.className = 'fl-type ecran-seul'; b.dataset.choix = 'achat location location-an'; a.after(b); }
    const l = libelleFleche(it), h = esc(l) + CHEVRON;
    if (b.innerHTML !== h) b.innerHTML = h;
    b.dataset.rcLigne = it.cle;
    b.title = 'Achat, location par mois ou par an';
    b.setAttribute('aria-label', `« ${it.nom} » : ${l}. Changer`);
    b.hidden = false;
    vues.add(b);
  }
  for (const b of $$('.fl-type')) if (!vues.has(b)) b.hidden = true;
}
// Le type d'une ligne se change d'un clic sur sa pastille : un petit menu propose les quatre types.
let MENU_TYPE = null;
function fermerMenuType() { if (MENU_TYPE) { MENU_TYPE.remove(); MENU_TYPE = null; } }
function ouvrirMenuType(bouton) {
  const cle = bouton.dataset.rcLigne, it = RECAP_LIGNES.get(cle), ouvert = MENU_TYPE && MENU_TYPE._cle === cle;
  fermerMenuType();
  if (!it || ouvert) return;
  const m = document.createElement('div');
  m.className = 'rc-menu';
  m.setAttribute('role', 'menu');
  // Choix proposés : ceux de la flèche à côté d'un prix (achat, location par mois, par an), sinon les quatre types (la période se
  // choisit à côté du sous-total du bloc).
  const choix = (bouton.dataset.choix || 'achat location abonnement maintenance').split(' ');
  m._fleche = choix.includes('location-an');
  const actuel = m._fleche && it.type === 'location' && parAn(it) ? 'location-an' : it.type;
  m.innerHTML = `<div class="rc-menu-t">${esc(it.nom)}</div>` + choix.map(C => { const T = C === 'location-an' ? 'location' : C, quand = C === 'location-an' ? 'par an' : TYPE_RECAP[T].quand;
    return `<button type="button" role="menuitemradio" aria-checked="${C === actuel}" data-rc-choix="${C}">${tuileRecap(T)}<span><b>${TYPE_RECAP[T].nom}</b><i>${quand}</i></span></button>`; }).join('');
  m._cle = cle;
  document.body.append(m);
  const r = bouton.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(r.left - 8, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = (r.bottom + 6 + m.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - m.offsetHeight - 6) : r.bottom + 6) + 'px';
  MENU_TYPE = m;
  (m.querySelector('[aria-checked="true"]') || m.querySelector('[data-rc-choix]')).focus();
}
function choisirType(T) {
  const cle = MENU_TYPE && MENU_TYPE._cle, it = cle && RECAP_LIGNES.get(cle), fleche = MENU_TYPE && MENU_TYPE._fleche;
  fermerMenuType();
  // La flèche d'une page choisit aussi la période (location par mois ou par an) ; la pastille garde celle de la ligne, sauf pour l'achat.
  const an = fleche ? T === 'location-an' : T !== 'achat' && parAn(it);
  if (T === 'location-an') T = 'location';
  if (!it || !TYPES_RECAP.includes(T)) return;
  const avant = it.type + parAn(it);
  if (T === it.defaut) delete S.recap.types[cle]; else S.recap.types[cle] = T;
  if (an) S.recap.an[cle] = true; else delete S.recap.an[cle];
  changer();
  if (T + an !== avant) message(`« ${it.nom} » passe en ${T === 'achat' ? 'achat' : TYPE_RECAP[T].nom.toLowerCase() + (T === 'abonnement' ? ' payé ' : ' payée ') + (an ? 'par an' : 'par mois')}.`);
}

function rendreUnite(u) {
  if (u.classList.contains('cb')) {
    const c = coche(u);
    u.classList.toggle('coche', c);
    u.setAttribute('aria-checked', String(c));
    const ligne = u.closest('.sit-l');               // (01) : le prestataire et le prix n'apparaissent que si la case est cochée
    if (ligne) ligne.classList.toggle('actif', c);
    return;
  }
  if (u.hasAttribute('data-image')) {
    const src = S.images[u._cle] || '';
    if (u._img !== src) {
      u._img = src;
      if (src) {
        u.innerHTML = `<img class="img-ajoutee" alt="${esc(u.dataset.image)}" src="${esc(src)}"><button type="button" class="retirer-image" aria-label="Retirer l’image">×</button>`;
        u.classList.add('a-image');
      } else { u.innerHTML = u._ph; u.classList.remove('a-image'); }
    }
    return;
  }
  if (document.activeElement === u) {
    const t = u.textContent.trim();
    u.classList.toggle('rempli', !!t && t !== u._phTexte);
    return;
  }
  const v = brut(u);
  if (v) {
    if (u.textContent !== v.t || !u.classList.contains('rempli')) u.textContent = v.t;
    u.classList.add('rempli');
    u.classList.toggle('auto', v.src === 'auto');
  } else {
    if (u.innerHTML !== u._ph) u.innerHTML = u._ph;
    u.classList.remove('rempli', 'auto');
  }
}

// Pour le commercial, pas de « (3.1) » : le nom de la page, la solution et la partie, et des numéros de page.
const sansNumero = t => t.replace(/^\(\d+(?:\.\d+)?\)\s*/, '');
function partieDe(P) {
  if (P.src === FICHES) return P.produit ? 'Fiche produit › ' + P.s.data.famille : '';
  if (P.src.type !== 'module') return '';
  const pt = P.src.parties.find(p => p.id === P.partie);
  return P.src.court + (pt ? ' › ' + pt.titre : '');
}
function plages(nos) {
  if (!nos.length) return '';
  const r = [];
  for (const n of nos) { const d = r[r.length - 1]; if (d && n === d[1] + 1) d[1] = n; else r.push([n, n]); }
  const txt = r.map(([a, b]) => a === b ? String(a) : b === a + 1 ? `${a} et ${b}` : `${a} à ${b}`);
  return (nos.length > 1 ? 'pages ' : 'page ') + (txt.length > 1 ? txt.slice(0, -1).join(', ') + ' et ' + txt[txt.length - 1] : txt[0]);
}
const numerosDe = ps => ps.filter(P => P.visible && P.no).map(P => P.no).sort((a, b) => a - b);
// Un lien « pages 4 à 7 » vers la première de ces pages.
function lienPages(ps) {
  const nos = numerosDe(ps);
  if (!nos.length) return '';
  const P = ps.find(x => x.visible && x.no === nos[0]);
  return `<button type="button" class="aller-pages" data-aller-cle="${esc(P.cle)}">${plages(nos)}</button>`;
}
function afficher() {
  const L = ordre();
  for (const P of PAGES) P.visible = pageVisible(P);
  const N = numeros(L), vis = L.filter(P => P.visible);
  rangerPages(L);
  let no = 0, derniere = null;
  for (const P of L) {
    const ret = !!S.retirees[P.cle];
    P.page.classList.toggle('hors', !P.visible);
    P.page.classList.toggle('retiree', ret);
    P.page.classList.remove('derniere');
    if (!P.visible) continue;
    if (P.src === BUNDLE) rendreBundle(P, N);
    if (P.src === RECAP) rendreRecap(P, N);
    if (P.option) P.page.querySelector('[data-recap-option]').checked = !!S.options[P.cle];
    for (const t of P.textes) { const v = renum(P.src, t.orig, N, t.lab); if (t.n.nodeValue !== v) t.n.nodeValue = v; }
    P.nomAffiche = renum(P.src, P.nom, N, false);
    P.no = ret ? null : ++no;
    if (!ret) derniere = P;
    P.page.querySelector('.page-garder input').checked = !ret;
    P.page.querySelector('.page-no').textContent = ret ? '–' : P.no;
    P.page.querySelector('.page-nom').textContent = sansNumero(P.nomAffiche);
    P.page.querySelector('.page-partie').textContent = partieDe(P);
    const bloc = blocDe(P, vis);
    P.page.querySelector('[data-deplacer="-1"]').disabled = vis.indexOf(bloc[0]) === 0;
    P.page.querySelector('[data-deplacer="1"]').disabled = vis.indexOf(bloc[bloc.length - 1]) === vis.length - 1;
    const nf = P.snFiche && N.no['fiche:' + P.produit];
    if (P.snFiche) P.snFiche.nodeValue = nf ? pad(nf) : '';             // le numéro en contour de la fiche
    const num = P.el.querySelector('.num');
    if (num) num.textContent = ret ? '' : P.no;
    if (P.liste) majListe(P);
    if (P.src.type === 'module') majSousParties(P);
    P.unites.forEach(rendreUnite);
  }
  if (derniere) derniere.page.classList.add('derniere');
  agencer(document.documentElement.classList.contains('export-pdf'));
  majCompRetirees();
  for (const a of AJOUTS) {
    const vis = partieVisible(a.m, a.pt), v = S.ajouts[a.cle] || {};
    a.el.classList.toggle('hors', !vis);
    a.el.classList.toggle('actif', !!v.on);
    a.el.querySelector('[data-ajout-on]').checked = !!v.on;
    for (const [sel, k] of [['[data-ajout-nom]', 'nom'], ['[data-ajout-prix]', 'prix']]) {
      const i = a.el.querySelector(sel);
      if (document.activeElement !== i) i.value = v[k] || '';
    }
  }
  return N;
}
// Les solutions cochées « Ajouter au comparatif », dans l'ordre de la propal.
const solutionsAjoutees = () => AJOUTS.filter(a => partieVisible(a.m, a.pt) && S.ajouts[a.cle] && S.ajouts[a.cle].on).map(a => {
  const v = S.ajouts[a.cle], prix = nombre(v.prix), k = 'aj|' + a.cle, T = S.recap.types[k] || 'abonnement';
  const an = T !== 'achat' && !!S.recap.an[k];                       // payé par an : le comparatif garde le prix par an et le dit
  return {m: a.m, nom: (v.nom || '').trim() || a.pt.titre, prix: prix == null ? 0 : prix, aff: prix == null ? 'Inclus' : null, achat: T === 'achat', an};
});
/* ---------- cases qui retirent un bloc du PDF (01/12/2026, notes d'Ilian) ----------
   Dans le site, ce qui n'est pas coché reste visible mais grisé, pour pouvoir le cocher. Pour le PDF (et l'impression), agencer(true)
   cache ces blocs (classe « hors-pdf », display:none sous html.export-pdf) et répartit la place entre ceux qui restent. */
function agencerBesoins(pdf) {
  const P = page('(01) Votre situation'), grille = P && $('.besoins', P.el);
  if (!grille) return;
  const items = $$('.besoin', grille), cochee = b => coche(b.querySelector('.cb'));
  const vis = pdf ? items.filter(cochee) : items;
  $('.besoins-bloc', P.el).classList.toggle('hors-pdf', pdf && !vis.length);
  let no = 0;
  for (const b of items) {
    const on = cochee(b);
    b.classList.toggle('off', !on);
    b.classList.toggle('hors-pdf', pdf && !on);
    b.querySelector('.besoin-no').textContent = on ? String(++no) : '';
  }
  // 1 à 3 besoins : une rangée ; 4 : deux rangées de deux ; 5 : trois puis deux, chaque rangée sur toute la largeur.
  const n = vis.length;
  grille.style.gridTemplateColumns = `repeat(${n <= 3 ? Math.max(n, 1) : n === 4 ? 2 : 6}, minmax(0, 1fr))`;
  items.forEach(b => { b.style.gridColumn = 'span 1'; });
  if (n === 5) vis.forEach((b, i) => { b.style.gridColumn = i < 3 ? 'span 2' : 'span 3'; });
}
function agencerOffre(pdf) {
  const P = page(NOM_OFFRE), cols = P ? $$('.offre-col', P.el) : [];
  if (!cols.length) return;
  const retenue = c => coche(c.querySelector('.cb'));
  const aucune = !cols.some(retenue);                  // rien de retenu : les quatre formules sortent, comme avant
  for (const c of cols) { c.classList.toggle('off', !retenue(c)); c.classList.toggle('hors-pdf', pdf && !aucune && !retenue(c)); }
  let premier = true;
  for (const g of $$('.offre-g', P.el)) {
    const n = $$('.offre-col', g).filter(c => !c.classList.contains('hors-pdf')).length;
    g.classList.toggle('hors-pdf', !n);
    g.style.flexGrow = String(n);
    g.classList.toggle('sans-fil', !!n && premier);     // pas de filet devant le premier groupe affiché
    if (n) premier = false;
    const etq = $(`[data-groupe-etq="${g.dataset.groupe}"]`, P.el);
    if (etq) etq.classList.toggle('hors-pdf', !n);
  }
}
// Le comparatif : une ligne sans montant (vide ou à 0) ne sort pas dans le PDF ; « Inclus » compte comme un montant.
function agencerComparatif(pdf) {
  const P = page(NOM_COMPARATIF);
  if (!P || !P.unites.size) return;
  for (const u of [...COMP.gc, ...COMP.auj]) {
    const a = P.unites.get(u), b = P.unites.get(u + 1), tr = a && a.closest('tr');
    if (!tr) continue;
    const nom = texte(a).trim(), px = texte(b).trim(), n = nombre(px);
    const montant = !!px && n !== 0, contenu = !!(nom || px);
    tr.classList.toggle('a-contenu', contenu);
    tr.classList.toggle('sans-montant', contenu && !montant);
    tr.classList.toggle('hors-pdf', pdf && !montant);
    const s = tr.querySelector('.type-comp');
    if (s && COMP.gc.includes(u)) {
      // Par mois (écran seulement, l'en-tête le dit déjà), par an ou achat (tous deux imprimés). Un clic passe au suivant.
      const ach = contenu && enAchat(u), an = contenu && !ach && enAn(u);
      s.textContent = ach ? 'achat' : an ? 'par an' : 'par mois';
      s.classList.toggle('achat', ach);
      s.classList.toggle('an', an);
      s.classList.toggle('ecran-seul', !ach && !an);
      s.setAttribute('aria-pressed', String(ach || an));
      s.title = ach ? 'Payé une fois, à l’achat. Cliquer pour revenir à un prix par mois.'
        : an ? 'Prix par an (un douzième dans le total par mois). Cliquer pour passer en achat.' : 'Prix par mois. Cliquer pour passer à un prix par an.';
    }
  }
  // L'encadré « Vous économisez … » ne sort pas sans économie (pas encore calculée, ou Green Cube plus cher) : il aurait des trous.
  const eco = P.unites.get(COMP.eco), boite = eco && eco.closest('.ap-cit');
  if (boite) boite.classList.toggle('hors-pdf', pdf && !(nombre(texte(eco)) > 0));
}
function agencer(pdf) { agencerBesoins(pdf); agencerOffre(pdf); agencerComparatif(pdf); agencerCartesChoix(); agencerDurees(); }
/* ---------- cartes au choix : une carte cochée cache les autres (04/12/2026) ----------
   Ilian : « dans la partie vos téléphones et casques, je veux faire en sorte que quand l'un est coché, on ne voit plus l'autre ».
   Dans le site comme dans le PDF : dès qu'une carte .carte.ph est cochée, les cartes non cochées de la page disparaissent
   (classe « choix-cache ») et la carte restante se centre (classe « choix-seul » sur la slide). Rien de coché : tout se voit. */
function agencerCartesChoix() {
  for (const sl of $$('.slide')) {
    const cartes = [...sl.children].filter(c => c.matches('.carte.ph') && c.querySelector('.cb'));
    if (!cartes.length) continue;
    const choisies = cartes.filter(c => [...c.querySelectorAll('.cb')].some(cb => cb.classList.contains('coche')));
    cartes.forEach(c => c.classList.toggle('choix-cache', !!choisies.length && !choisies.includes(c)));
    sl.classList.toggle('choix-seul', choisies.length === 1);
  }
}
/* ---------- les durées du contrat : une barre par durée, longueur proportionnelle (04/12/2026) ----------
   Ilian : « Les barres doivent aussi s'adapter a la longueur des autres barres, barre plus grande = numéro plus grand ».
   Chaque durée tapée est ramenée en mois (« 21 trimestres » = 63, « 3 ans » = 36) ; la plus longue va jusqu'au bord (774 px depuis l'axe),
   les autres à proportion, sans jamais descendre sous la place de « Durée » et du chiffre. Une durée plus grande a toujours une barre
   plus longue. Aucune durée lisible : les longueurs de la page source. */
const enMois = t => {
  const m = /(\d+(?:[.,]\d+)?)\s*([a-zéèû]*)/i.exec(t || '');
  if (!m) return null;
  const n = parseFloat(m[1].replace(',', '.')), u = m[2].toLowerCase();
  if (!(n > 0)) return null;
  return /^trim/.test(u) ? n * 3 : /^(an|ann)/.test(u) ? n * 12 : /^sem/.test(u) ? n / 4.345 : /^jour/.test(u) ? n / 30 : n;
};
function agencerDurees(seule) {
  for (const sl of seule ? [seule] : $$('.slide')) {
    const barres = [...sl.querySelectorAll('.barre-d')].filter(b => b.getClientRects().length);
    if (!barres.length) continue;
    // Pendant la frappe, les barres ne bougent pas : la limite de place du site (exces) annulerait la lettre tapée. Elles s'ajustent en sortant de la zone.
    const f = document.activeElement;
    if (f && f.closest && f.closest('.barre-d') && sl.contains(f)) continue;
    const MAX = 774, ECART = 24;
    const L = barres.map(b => {
      if (!b.dataset.l0) b.dataset.l0 = b.style.width;
      const z = b.querySelector('.champ[data-u]'), lab = b.querySelector('.lab'), v = b.querySelector('.v');
      const t = z && z.classList.contains('rempli') ? z.textContent.trim() : '';
      const min = (lab ? lab.offsetLeft + lab.offsetWidth : 0) + 32 + (v ? v.offsetWidth : 0) + 24;
      return {b, mois: enMois(t), min: Math.ceil(min)};
    });
    const max = Math.max(0, ...L.map(x => x.mois || 0));
    if (!max) { L.forEach(x => { x.b.style.width = x.b.dataset.l0; }); continue; }
    L.forEach(x => { x.w = Math.min(MAX, Math.max(x.min, x.mois ? Math.round(MAX * x.mois / max) : x.min)); });
    // plus grande durée = barre plus longue, même quand la place du chiffre impose un minimum
    const tri = L.filter(x => x.mois).sort((a, c) => a.mois - c.mois);
    for (let k = 1; k < tri.length; k++) {
      const a = tri[k - 1], c = tri[k];
      if (c.mois > a.mois && c.w < a.w + ECART) c.w = Math.min(MAX, a.w + ECART);
      else if (c.mois === a.mois) c.w = a.w;
    }
    L.forEach(x => { x.b.style.width = x.w + 'px'; });
  }
}function modeExport(on) {
  document.documentElement.classList.toggle('export-pdf', on);
  agencer(on);
}
// Par mois ou à l'achat (03/12/2026) : le choix suit la ligne calculée qu'une ligne montre, sinon la ligne elle-même.
function cleType(d) { const a = page(NOM_COMPARATIF).unites.get(d); return S.comp.remplace[a._cle] || LIGNE_AUTO.get(a._cle) || a._cle; }
const enAchat = d => { const k = cleType(d); return Object.prototype.hasOwnProperty.call(S.comp.achats, k) ? !!S.comp.achats[k] : LIGNE_ACHAT.has(k); };
const enAn = d => { if (enAchat(d)) return false; const k = cleType(d); return Object.prototype.hasOwnProperty.call(S.comp.ans, k) ? !!S.comp.ans[k] : LIGNE_AN.has(k); };
// Un clic : par mois → par an → achat → par mois.
function basculerTypeComp(d) {
  const k = cleType(d), nom = texte(page(NOM_COMPARATIF).unites.get(d)) || 'La ligne';
  const apres = {mois: 'an', an: 'achat', achat: 'mois'}[enAchat(d) ? 'achat' : enAn(d) ? 'an' : 'mois'];
  const ach = apres === 'achat', an = apres === 'an';
  if (ach === LIGNE_ACHAT.has(k)) delete S.comp.achats[k]; else S.comp.achats[k] = ach;
  if (!ach) { if (an === LIGNE_AN.has(k)) delete S.comp.ans[k]; else S.comp.ans[k] = an; }
  changer();
  message(ach ? `« ${nom} » passe en achat : payé une fois, hors du total par mois, déduit de l’économie sur plusieurs années.`
    : an ? `« ${nom} » passe en prix par an : il compte pour un douzième dans le total par mois.` : `« ${nom} » repasse en prix par mois.`, false, 5000);
}
document.addEventListener('click', e => { const s = e.target.closest && e.target.closest('[data-type-comp]'); if (s) basculerTypeComp(+s.dataset.typeComp); });
document.addEventListener('keydown', e => { const s = e.target.closest && e.target.closest('[data-type-comp]'); if (s && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); basculerTypeComp(+s.dataset.typeComp); } });
// Modifier une ligne calculée du comparatif la rend au commercial : ses deux cases gardent ce qu'elles montrent, la case touchée prend
// la saisie, et la ligne calculée ne revient pas plus bas.
const debutLigne = u => { const n = +u.dataset.u; return [...COMP.gc, ...COMP.auj].find(x => x === n || x + 1 === n); };
function figerLigne(u) {
  const P = u._page;
  if (P.src !== GEN || P.nom !== NOM_COMPARATIF) return;
  const d = debutLigne(u);
  if (d == null) return;
  const a = P.unites.get(d), b = P.unites.get(d + 1), cle = LIGNE_AUTO.get(a._cle);
  if (!cle || [a, b].some(z => Object.prototype.hasOwnProperty.call(S.valeurs, z._cle))) return;
  for (const z of [a, b]) if (z !== u && AUTO.has(z._cle)) S.valeurs[z._cle] = AUTO.get(z._cle);
  S.comp.remplace[a._cle] = cle;
}
function retirerLigne(d) {
  const P = page(NOM_COMPARATIF), a = P.unites.get(d), b = P.unites.get(d + 1);
  const cle = S.comp.remplace[a._cle] || LIGNE_AUTO.get(a._cle);
  if (cle && !S.comp.retires.includes(cle)) S.comp.retires.push(cle);
  delete S.valeurs[a._cle]; delete S.valeurs[b._cle]; delete S.comp.remplace[a._cle];
  changer();
}
function majCompRetirees() {
  if (!COMP_RETIREES) return;
  const P = page(NOM_COMPARATIF), L = S.comp.retires;
  COMP_RETIREES.classList.toggle('hors', !L.length || !P.visible);
  const nom = k => k.replace(/^(gc|auj):/, ''), cote = k => k.startsWith('gc:') ? 'Green Cube' : 'aujourd’hui';
  const html = L.length ? `<b>Lignes retirées du comparatif</b><span class="cr-note">Elles ne sortent pas dans le PDF.</span><ul>`
    + L.map((k, i) => `<li><span>${esc(nom(k))} <i>(${cote(k)})</i></span><button type="button" data-retablir="${i}">Rétablir</button></li>`).join('') + '</ul>' : '';
  if (COMP_RETIREES.innerHTML !== html) COMP_RETIREES.innerHTML = html;
}
const partieGardee = (m, pt) => partieVisible(m, pt) && PAGES.some(Q => Q.src === m && Q.partie === pt.id && Q.visible && !S.retirees[Q.cle]);
// Une liste des sous-parties écrite dans une page (« Une solution complète » du module Réseaux, data-sous-partie dans la source) :
// leurs numéros suivent la renumérotation, et une sous-partie retirée du PDF quitte la liste (01/12/2026).
function majSousParties(P) {
  for (const e of $$('[data-sous-partie]', P.el)) {
    const pt = P.src.parties.find(p => p.id === e.dataset.sousPartie);
    e.style.display = !pt || partieGardee(P.src, pt) ? '' : 'none';
  }
}
function majListe(P) {
  const m = P.src, {lignes, cols} = P.liste, gardees = [];
  for (const L of lignes) {
    let id = L.id;
    if (!id) for (const [re, x] of LIENS_MATERIEL[m.cle] || []) if (re.test(L.txt)) { id = x; break; }
    const pt = id && m.parties.find(p => p.id === id);
    // Une partie dont toutes les pages sont retirées du PDF (case « Dans le PDF ») quitte aussi la liste.
    const garder = !pt || partieGardee(m, pt);
    L.e.style.display = garder ? '' : 'none';
    if (garder) gardees.push(L);
  }
  if (cols < 2) return;
  // Deux colonnes lues de haut en bas, comme dans la page source : la première colonne prend la moitié des lignes, arrondie au-dessus.
  // Les lignes numérotées suivent l'ordre des parties (3.1, 3.2…), quel que soit leur ordre dans la page source.
  if (gardees.every(L => L.id)) gardees.sort((a, b) => a.id.localeCompare(b.id));
  const rangs = Math.ceil(gardees.length / cols);
  gardees.forEach((L, i) => { L.e.style.gridColumn = String(Math.floor(i / rangs) + 1); L.e.style.gridRow = String(i % rangs + 2); });
}

/* ---------- panneau ---------- */
function construirePanneau() {
  const champ = (k, lib, type = 'text', extra = '') => `<label class="champ-form"><span>${lib}</span><input type="${type}" data-info="${k}" autocomplete="off" ${extra}></label>`;
  $('#panneau').innerHTML = `
  <div class="panneau-tete"><button type="button" class="btn-lien panneau-bascule" data-panneau-bascule aria-controls="panneau">Masquer</button></div>
  <section class="bloc"><h2><span class="no">1</span>Le client</h2>
    ${champ('client', 'Client')}${champ('projet', 'Projet')}
    <div class="deux">${champ('date', 'Date', 'date')}${champ('validite', 'Valable jusqu’au', 'date')}</div>
  </section>
  <section class="bloc"><h2><span class="no">2</span>Le commercial</h2>
    ${champ('commercial', 'Prénom et nom')}
    <div class="deux">${champ('tel', 'Téléphone', 'tel')}${champ('email', 'E-mail', 'email')}</div>
  </section>
  <section class="bloc"><h2><span class="no">3</span>Les solutions</h2>
    <p class="aide">Rien de coché : la propal fait 5 pages. Une solution cochée arrive après « Votre situation », à la place de la page « Notre solution » si celle-ci est vide. Une partie décochée retire ses pages et son matériel.</p>
    <div id="p-solutions"></div>
  </section>
  <section class="bloc"><h2><span class="no">4</span>Les fiches produits</h2>
    <p class="aide">Cochez un produit : sa fiche arrive après « Votre situation », une page par produit, à la place de la page « Notre solution » si celle-ci est vide.</p>
    <div id="p-fiches"></div>
  </section>
  <section class="bloc"><h2><span class="no">5</span>Le matériel proposé</h2>
    <p class="aide">Une page qui liste le matériel choisi pour le client : photo, nom, à quoi il sert et quantité. Elle s’adapte au nombre de produits et passe sur plusieurs pages au-delà de 12. Les fiches produits du bloc 4 restent à part.</p>
    <label class="choix"><input type="checkbox" data-bundle-on><span><b>Ajouter la page « Matériel proposé »</b> (bundle)</span></label>
    <div id="p-bundle"></div>
  </section>
  <section class="bloc"><h2><span class="no">6</span>La maintenance</h2>
    <label class="choix"><input type="radio" name="maintenance" value="oui"><span><b>Avec contrat de maintenance</b></span></label>
    <label class="choix"><input type="radio" name="maintenance" value="non"><span><b>Sans contrat</b> : la partie Maintenance des solutions est retirée, et le tableau des prix l’indique.</span></label>
  </section>
  <section class="bloc"><h2><span class="no">7</span>Les prix</h2>
    <p class="aide" id="p-prix-aide"></p>
    <dl class="chiffres" id="p-chiffres"></dl>
    <div id="p-chiffres-note"></div>
    <button type="button" class="btn-lien" data-aller="${NOM_COMPARATIF}">Voir le comparatif</button>
  </section>
  <section class="bloc"><h2><span class="no">8</span>Les pages</h2>
    <details><summary>Retirer, déplacer ou retrouver une page</summary>
      <p class="aide" style="margin-top:8px">Décochez une page pour la sortir du PDF sans la perdre. Pour changer l’ordre, faites glisser une ligne ou utilisez les flèches. Les boutons « Monter » et « Descendre », au-dessus de chaque page, font la même chose. Les numéros des parties suivent le nouvel ordre.</p>
      <button type="button" class="btn btn-petit" id="p-ordre" data-action="ordre-origine" hidden>Remettre l’ordre d’origine</button>
      <div id="p-pages"></div></details>
  </section>
  <section class="bloc"><h2><span class="no">9</span>Avant le PDF</h2>
    <ul class="verif" id="p-verif"></ul>
    <button type="button" class="btn btn-noir" data-action="pdf">Télécharger le PDF</button>
  </section>`;
}
function remplirInfos() {
  $$('#panneau [data-info]').forEach(i => { if (document.activeElement !== i) i.value = S.infos[i.dataset.info] || ''; });
  $$('#panneau input[name="maintenance"]').forEach(r => { r.checked = r.value === S.maintenance; });
}
// Avant le 01/12/2026, (01) avait trois lignes de besoins libres (zones 1 à 3), remplacées par cinq besoins à cocher.
// Une propal d'avant garde ces textes : « Avant le PDF » les montre pour qu'on les recopie, puis « C'est fait » les efface.
function anciensBesoins() {
  const P = page('(01) Votre situation');
  return P ? [1, 2, 3].map(n => P.cle + '|' + n).filter(k => typeof S.valeurs[k] === 'string' && S.valeurs[k].trim()) : [];
}
function verifications() {
  const anciens = anciensBesoins();
  const imprimees = ordre().filter(P => P.visible && !S.retirees[P.cle]);
  const vides = [], images = [];
  for (const P of imprimees) {
    if (estMateriel(P) || /Avant et après$/.test(P.nom)) continue;
    P.unites.forEach(u => {
      // Les cases des tableaux sont facultatives ; un texte modifiable a toujours son texte d'origine ; un besoin non coché ne sort pas.
      if (u.classList.contains('champ') && !u.classList.contains('modif') && !u.closest('td, .besoin.off, .choix-cache') && !u.classList.contains('rempli')) vides.push(u);
      if (u.hasAttribute('data-image') && !S.images[u._cle]) images.push(u);
    });
  }
  const depasse = [];
  for (const P of imprimees) {
    const vus = new Set();
    P.unites.forEach(u => {
      if (!u.classList.contains('champ') || !u.classList.contains('rempli')) return;
      const c = conteneur(u);
      if (vus.has(c)) return;
      vus.add(c);
      if (exces(u) > 1) depasse.push(u);
    });
  }
  const sol = MODULES.filter(m => etatModule(m).on).map(m => m.court);
  const nbFiches = fichesCochees().length;
  if (nbFiches) sol.push(`${nbFiches} fiche${nbFiches > 1 ? 's' : ''} produit`);
  const nbBundle = S.bundle.on ? elementsBundle().length : 0;
  if (nbBundle) sol.push(`matériel proposé (${nbBundle} produit${nbBundle > 1 ? 's' : ''})`);
  const pageSol = page(NOM_SOLUTION);
  if (pageSol.visible && [...pageSol.unites.values()].some(u => u.classList.contains('rempli') || S.images[u._cle])) sol.unshift('page « Notre solution »');
  return [
    ...(anciens.length ? [{ok: false, fait: 'anciens-besoins', aller: page('(01) Votre situation').unites.get(BESOINS[0].cb),
      texte: `Besoins tapés avant la mise à jour du site, à recopier dans la bonne case de « Votre situation » : ${anciens.map(k => '« ' + S.valeurs[k].trim() + ' »').join(', ')}`}] : []),
    {ok: !depasse.length, texte: depasse.length ? `${depasse.length} texte${depasse.length > 1 ? 's' : ''} trop long${depasse.length > 1 ? 's' : ''} pour leur place (page ${depasse[0]._page.no})` : 'Tous les textes tiennent dans leur place', aller: depasse[0]},
    {ok: !!S.infos.client, texte: S.infos.client ? 'Client : ' + S.infos.client : 'Le nom du client manque'},
    {ok: !!S.infos.commercial, texte: S.infos.commercial ? 'Commercial : ' + S.infos.commercial : 'Le nom du commercial manque'},
    {ok: sol.length > 0, texte: sol.length ? 'Solutions : ' + sol.join(', ') : 'Aucune solution : cochez-en une ou remplissez « Notre solution »'},
    ...(S.bundle.on && !nbBundle ? [{ok: false, texte: 'La page « Matériel proposé » est vide : choisissez le matériel dans le bloc 5', aller: PAGES.find(P => P.src === BUNDLE).el}] : []),
    {ok: RECAP_NB > 0, texte: RECAP_NB ? `Récapitulatif : ${RECAP_NB} élément${RECAP_NB > 1 ? 's' : ''}` : 'Le récapitulatif est vide : rien n’est coché dans la propal (il ne sortira pas)', aller: PAGES.find(P => P.src === RECAP).el},
    ...(RECAP_MANQUE.prix || RECAP_MANQUE.qte ? [{ok: false, aller: PAGES.find(P => P.src === RECAP).el,
      texte: 'Récapitulatif à compléter (' + [RECAP_MANQUE.prix && `${RECAP_MANQUE.prix} ${RECAP_MANQUE.prix > 1 ? 'sous-totaux' : 'sous-total'} sans prix`, RECAP_MANQUE.qte && `${RECAP_MANQUE.qte} ligne${RECAP_MANQUE.qte > 1 ? 's' : ''} sans quantité`].filter(Boolean).join(', ') + ')'}] : []),
    {ok: !!S.maintenance, texte: S.maintenance ? (S.maintenance === 'oui' ? 'Avec contrat de maintenance' : 'Sans contrat de maintenance') : 'Maintenance : avec ou sans contrat ?'},
    {ok: !vides.length, texte: vides.length ? `${vides.length} zone${vides.length > 1 ? 's' : ''} de texte encore vide${vides.length > 1 ? 's' : ''}` : 'Toutes les zones de texte sont remplies', aller: vides[0]},
    {ok: !images.length, texte: images.length ? `${images.length} image${images.length > 1 ? 's' : ''} à ajouter (${[...new Set(images.map(u => u.dataset.image.toLowerCase()))].join(', ')})` : 'Toutes les images sont en place', aller: images[0]},
    ...(imprimees.includes(page('(01) Votre situation')) && BESOINS.every(b => !coche(page('(01) Votre situation').unites.get(b.cb)))
      ? [{ok: false, texte: 'Aucun besoin coché dans « Votre situation » : la rubrique ne sortira pas', aller: page('(01) Votre situation').unites.get(BESOINS[0].cb)}] : []),
    ...(imprimees.includes(page(NOM_OFFRE)) && Object.values(OFFRE.retenue).every(u => !coche(page(NOM_OFFRE).unites.get(u)))
      ? [{ok: false, texte: 'Aucune formule retenue dans « Notre offre » : les quatre sortiront', aller: page(NOM_OFFRE).unites.get(OFFRE.retenue.achat)}] : []),
    {ok: CHIFFRES.eco != null, texte: CHIFFRES.eco != null ? 'Comparatif calculé' : 'Le comparatif n’est pas encore calculé'},
    // Le montant noté en (01) et le total « aujourd’hui » du comparatif doivent raconter la même chose.
    ...(CHIFFRES.actuel != null && CHIFFRES.L != null && Math.abs(CHIFFRES.actuel - CHIFFRES.L) > 0.5
      ? [{ok: false, texte: `Montant payé aujourd’hui : ${fmt(CHIFFRES.actuel)}${NB}€ dans « Votre situation », ${fmt(CHIFFRES.L)}${NB}€ dans le comparatif`}] : []),
  ];
}
// Le groupe d'une page dans les listes de pages (bloc des pages du panneau, miniatures).
const groupePage = (P, court) => P.src === GEN ? (PAGES.indexOf(P) < COUPURE ? 'Début de la propal' : 'Fin de la propal') : P.src === FICHES ? 'Fiches produits' : court ? P.src.court : P.src.titre;
function majPanneau() {
  const lien = lienPages;
  $('#p-solutions').innerHTML = MODULES.map(m => {
    const st = etatModule(m);
    return `<div class="module${st.on ? '' : ' off'}"><div class="ligne-choix"><label class="choix"><input type="checkbox" data-module="${m.cle}"${st.on ? ' checked' : ''}><span><b>${esc(m.titre)}</b></span></label>${lien(PAGES.filter(P => P.src === m))}</div>`
      + `<div class="sous">${m.parties.map(pt => {
        const sans = pt.maintenance && S.maintenance === 'non';
        const on = st.parties[pt.id] !== false && !sans;
        return `<div class="ligne-choix"><label class="choix"><input type="checkbox" data-module="${m.cle}" data-partie="${pt.id}"${on ? ' checked' : ''}${sans ? ' disabled' : ''}><span>${esc(pt.titre)}${sans ? ' (sans contrat)' : ''}</span></label>${lien(PAGES.filter(P => P.src === m && P.partie === pt.id))}</div>`;
      }).join('')}</div></div>`;
  }).join('');
  // Les familles déjà ouvertes restent ouvertes après chaque case cochée.
  const ouvertes = new Set($$('#p-fiches details[open]').map(d => d.dataset.famille));
  $('#p-fiches').innerHTML = FAMILLES.map(f => {
    const ps = PAGES.filter(P => P.produit && P.s.data.famille === f), nb = ps.filter(P => S.fiches[P.produit]).length;
    return `<details class="famille" data-famille="${esc(f)}"${ouvertes.has(f) || nb ? ' open' : ''}><summary>${esc(f)}${nb ? `<span class="famille-nb">${nb}</span>` : ''}</summary>`
      + ps.map(P => `<div class="ligne-choix"><label class="choix"><input type="checkbox" data-fiche="${esc(P.produit)}"${S.fiches[P.produit] ? ' checked' : ''}><span>${esc(P.nom)}</span></label>${lien([P])}</div>`).join('') + '</details>';
  }).join('');
  const pg = nom => { const P = page(nom); return P && P.no ? ` (page ${P.no})` : ''; };
  $('#p-prix-aide').textContent = `Tapez les prix dans « Notre offre »${pg(NOM_OFFRE)} : achat, location, abonnements, maintenance. La location, les abonnements et la maintenance retenus partent dans « Le comparatif »${pg(NOM_COMPARATIF)}, face à ce que le client paie aujourd’hui : dans « Votre situation »${pg('(01) Votre situation')}, cochez ce qui est en place, puis tapez à côté le prestataire et le prix par mois ; chaque ligne arrive dans le comparatif avec son prix. Sous la location, les abonnements et la maintenance de « Notre offre », « / mois » ou « / an » choisit la période du prix. L’achat retenu entre aussi dans le comparatif : il sort du total par mois et se déduit de l’économie sur plusieurs années. Dans la colonne Green Cube du comparatif, la pastille devant un prix passe de « par mois » à « par an » (un douzième dans le total par mois), puis à « achat ». À la fin de chaque partie d’une solution, « Ajouter cette solution au comparatif » y envoie la solution et son prix. Les totaux et l’économie se calculent seuls. Un montant calculé est souligné en pointillé : tapez par-dessus pour le remplacer, videz la zone pour revenir au calcul.`;
  const c = CHIFFRES, e = v => v == null ? '–' : fmt(Math.round(v * 100) / 100) + NB + '€';
  $('#p-chiffres').innerHTML = `<dt>Aujourd’hui, par mois</dt><dd>${e(c.L)}</dd><dt>Avec Green Cube, par mois</dt><dd>${e(c.R)}</dd>`
    + `<dt>Économie par an</dt><dd class="eco">${c.eco != null ? e(Math.round(c.eco)) : '–'}</dd>`
    + (c.achat > 0 ? `<dt>Avec Green Cube, à l’achat</dt><dd>${e(c.achat)}</dd>` : '')
    + (c.eco != null ? `<dt>Sur ${c.ans} ans${c.achat > 0 ? ', achat déduit' : ''}</dt><dd>${e(Math.round(c.net))}</dd>` : '');
  const aj = solutionsAjoutees();
  $('#p-chiffres-note').innerHTML = (aj.length ? `<p class="aide">Dans le comparatif : ${aj.map(l => esc(l.nom) + ' (' + (l.aff ? 'inclus' : fmt(l.prix) + NB + '€') + ')').join(', ')}.</p>` : '')
    + (c.L != null && c.R != null && c.L <= c.R
    ? '<p class="note-alerte">Avec Green Cube, le total mensuel n’est pas plus bas : l’économie n’est pas calculée. Remplissez-la à la main ou retirez la page.</p>' : '');
  majBundle();
  // Les pages dans l'ordre de la propal, un intertitre à chaque changement de partie. Chaque ligne se fait glisser.
  const groupe = groupePage;
  const vis = ordre().filter(P => P.visible);
  let avant = null;
  $('#p-pages').innerHTML = vis.map(P => {
    const g = groupe(P), tete = g !== avant ? `<h3>${esc(g)}</h3>` : '';
    avant = g;
    const nom = esc(sansNumero(P.nomAffiche)), cle = esc(P.cle), ret = !!S.retirees[P.cle], bloc = blocDe(P, vis);
    const haut = vis.indexOf(bloc[0]) > 0, bas = vis.indexOf(bloc[bloc.length - 1]) < vis.length - 1;
    return tete + `<div class="ligne-page${ret ? ' retiree' : ''}" draggable="true" data-cle="${cle}"><input type="checkbox" data-retirer="${cle}"${ret ? '' : ' checked'} aria-label="Garder ${nom} dans le PDF"><span class="n">${P.no || '–'}</span><button type="button" class="aller" data-aller-cle="${cle}">${nom}</button>`
      + `<span class="deplacer"><button type="button" data-deplacer-cle="${cle}" data-sens="-1" title="Monter" aria-label="Monter ${nom}"${haut ? '' : ' disabled'}>↑</button><button type="button" data-deplacer-cle="${cle}" data-sens="1" title="Descendre" aria-label="Descendre ${nom}"${bas ? '' : ' disabled'}>↓</button></span></div>`;
  }).join('');
  $('#p-ordre').hidden = !S.ordre;
  majMinis();
  VERIFS = verifications();
  $('#p-verif').innerHTML = VERIFS.map((v, i) => `<li class="${v.ok ? '' : 'ko'}">${esc(v.texte)}${v.aller ? ` <button type="button" class="btn-lien" data-verif="${i}">voir</button>` : ''}${v.fait ? ` <button type="button" class="btn-lien" data-action="${v.fait}">C’est fait</button>` : ''}</li>`).join('');
}
let VERIFS = [];
// Bloc 5 : le choix du matériel. Il ne se reconstruit que si la liste change (pas pour une quantité tapée),
// en gardant les familles ouvertes, ce qui est en cours de saisie et l'élément actif.
let sigBundle = '';
const ATTRS_BUNDLE = ['data-bundle-produit', 'data-bundle-qte', 'data-autre-qte', 'data-autre-retirer', 'data-autre-champ', 'data-bundle-nom', 'data-bundle-choix', 'data-action'];
const selecteur = e => { const a = e && e.getAttribute && ATTRS_BUNDLE.find(x => e.hasAttribute(x)); return a ? `[${a}="${CSS.escape(e.getAttribute(a))}"]` : null; };
function majBundle() {
  const b = S.bundle, zone = $('#p-bundle'), enregistres = lireBundles();
  $('#panneau [data-bundle-on]').checked = b.on;
  const sig = JSON.stringify([b.on, Object.keys(b.items), b.autres.map(a => a.id), enregistres.map(x => x.id + x.modifie), bundleVersion]);
  if (sig !== sigBundle) {
    sigBundle = sig;
    const actif = zone.contains(document.activeElement) ? selecteur(document.activeElement) : null;
    const brouillons = $$('[data-autre-champ], [data-bundle-nom]', zone).map(i => [selecteur(i), i.value]);
    const ouvertes = new Set($$('details[open]', zone).map(d => d.dataset.famille));
    const qte = (attr, k, q, nom) => `<label class="qte-champ"><span>Qté</span><input type="number" class="qte" min="1" max="999" step="1" inputmode="numeric" ${attr}="${esc(k)}" value="${q}" aria-label="Quantité : ${esc(nom)}"></label>`;
    zone.innerHTML = !b.on ? '' : (enregistres.length ? `<label class="champ-form bundle-choix"><span>Partir d’un bundle enregistré</span><select data-bundle-choix><option value="">Choisir un bundle…</option>${enregistres.map(x => `<option value="${esc(x.id)}">${esc(x.nom)}</option>`).join('')}</select></label>` : '')
      + '<p class="bundle-resume" id="p-bundle-resume"></p>'
      + FAMILLES.map(f => {
        const ps = PAGES.filter(P => P.produit && P.s.data.famille === f), nb = ps.filter(P => b.items[P.produit]).length;
        return `<details class="famille" data-famille="${esc(f)}"${ouvertes.has(f) || nb ? ' open' : ''}><summary>${esc(f)}${nb ? `<span class="famille-nb">${nb}</span>` : ''}</summary>`
          + ps.map(P => {
            const q = b.items[P.produit], nom = nomProduit(P.produit);
            return `<div class="ligne-bundle"><label class="choix"><input type="checkbox" data-bundle-produit="${esc(P.produit)}"${q ? ' checked' : ''}><span>${esc(nom)}</span></label>${q ? qte('data-bundle-qte', P.produit, q, nom) : ''}</div>`;
          }).join('') + '</details>';
      }).join('')
      + `<details class="famille" data-famille="autres"${ouvertes.has('autres') || b.autres.length ? ' open' : ''}><summary>Autre matériel, sans fiche${b.autres.length ? `<span class="famille-nb">${b.autres.length}</span>` : ''}</summary>`
      + b.autres.map(a => `<div class="ligne-bundle"><span class="autre-nom">${esc(a.nom)}${a.sert ? `<small>${esc(a.sert)}</small>` : ''}</span>${qte('data-autre-qte', a.id, a.qte, a.nom)}<button type="button" class="btn-lien" data-autre-retirer="${esc(a.id)}" aria-label="Retirer ${esc(a.nom)}">Retirer</button></div>`).join('')
      + `<div class="autre-form"><p class="aide">Pour du matériel qui n’a pas de fiche (câbles, coffret…). Il apparaît sur la page avec un picto de colis sur un aplat vert, à la place de la photo.</p>`
      + `<label class="champ-form"><span>Nom du matériel</span><input type="text" data-autre-champ="nom" maxlength="32" autocomplete="off"></label>`
      + `<label class="champ-form"><span>À quoi il sert</span><input type="text" data-autre-champ="sert" maxlength="130" autocomplete="off"></label>`
      + `<div class="autre-bas"><label class="champ-form"><span>Quantité</span><input type="number" data-autre-champ="qte" min="1" max="999" step="1" value="1"></label><button type="button" class="btn btn-petit" data-action="autre-ajouter">Ajouter</button></div></div></details>`
      + `<div class="bundle-sauver"><label class="champ-form"><span>Enregistrer ce matériel comme bundle</span><input type="text" data-bundle-nom="" maxlength="40" placeholder="Ex. : Bureau de 10 postes" autocomplete="off"></label><button type="button" class="btn btn-petit" data-action="bundle-enregistrer">Enregistrer</button></div>`
      + '<p class="aide">Le bundle reste dans ce navigateur et se choisit en haut de ce bloc dans vos prochaines propals. Pour le passer à un collègue : Bibliothèque, « Vos bundles », « Enregistrer le fichier ».</p>';
    for (const [s, v] of brouillons) { const i = s && $(s, zone); if (i) i.value = v; }
    const f = actif && $(actif, zone);
    if (f) f.focus({preventScroll: true});
  }
  const res = $('#p-bundle-resume');
  if (res) {
    const tous = elementsBundle(), total = tous.reduce((s, x) => s + x.qte, 0);
    res.innerHTML = tous.length ? `${tous.length} produit${tous.length > 1 ? 's' : ''}, ${total} équipement${total > 1 ? 's' : ''} au total. ${lienPages(PAGES.filter(P => P.src === BUNDLE))}`
      : 'Aucun matériel choisi : ouvrez une famille et cochez les produits.';
  }
}

/* ---------- cycle de mise à jour ---------- */
function changer() {
  calculer();
  const N = afficher();
  majPanneau(N);
  planifierSauvegarde();
}
let minuteur = null;
function planifierSauvegarde() {
  S.modifie = new Date().toISOString();
  clearTimeout(minuteur);
  minuteur = setTimeout(sauver, 500);
  if (LIEN && !DISTANT) changementDirect();       // propal en ligne : le changement part chez les autres et s'enregistre en ligne
}
function sauver() {
  if (!S) return;
  const ok = STOCK.ecrire(kPropal(S.id), S);
  const idx = (STOCK.lire(K_INDEX) || []).filter(x => x.id !== S.id);
  idx.unshift({id: S.id, client: S.infos.client, projet: S.infos.projet, modifie: S.modifie, solutions: [...MODULES.filter(m => etatModule(m).on).map(m => m.court), ...(S.bundle.on ? [BUNDLE.court] : [])]});
  STOCK.ecrire(K_INDEX, idx);
  STOCK.ecrire(K_DERNIERE, S.id);
  const h = new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
  $('#etat').textContent = ok ? `Gardée dans ce navigateur à ${h}` : 'Non gardée : enregistrez le fichier';
  if (!ok && !alerteStockage) {
    alerteStockage = true;
    message('Le navigateur n’a plus de place, sans doute à cause des images. Utilisez « Enregistrer le fichier » pour ne rien perdre.', true);
  }
}
// Après un changement de solution : les pages arrivées sont surlignées en vert et le site va à la première.
function signaler(avant, quoi) {
  $$('.page.ajoutee').forEach(e => e.classList.remove('ajoutee'));
  const pageSol = page(NOM_SOLUTION);
  const nouvelles = ordre().filter(P => P.visible && !avant.has(P.cle) && P !== pageSol);
  const perdues = PAGES.filter(P => !P.visible && avant.has(P.cle) && P !== pageSol).length;
  if (nouvelles.length) {
    const n = nouvelles.length, nos = numerosDe(nouvelles);
    nouvelles.forEach(P => P.page.classList.add('ajoutee'));
    message(`${quoi} : ${n} page${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''}${nos.length ? ', ' + plages(nos) : ''}. ${n > 1 ? 'Elles sont surlignées' : 'Elle est surlignée'} en vert.`, false, 6500);
    nouvelles[0].page.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start'});
  } else if (perdues) message(`${quoi} : ${perdues} page${perdues > 1 ? 's' : ''} en moins.${pageSol.visible && !avant.has(pageSol.cle) ? ' La page « Notre solution » revient.' : ''}`, false, 4000);
}
function ouvrir(p) {
  $$('.page.ajoutee').forEach(e => e.classList.remove('ajoutee'));
  avantOuverture();
  S = normaliser(p);
  migrerLocation01();
  // Pages retirées par défaut (data-defaut="retiree" dans la source ; depuis le 02/12/2026, les pages Sécurité « Pour les communes ») :
  // retirées une seule fois par propal. Si le commercial les remet avec « Dans le PDF », son choix est gardé.
  for (const P of PAGES) if (P.s.data && P.s.data.defaut === 'retiree' && !S.defauts[P.cle]) { S.retirees[P.cle] = true; S.defauts[P.cle] = 1; }
  bundleVersion++;
  alerteStockage = false;
  STOCK.ecrire(K_DERNIERE, S.id);
  montrer('propal');
  calculer();
  const N = afficher();
  remplirInfos();
  majPanneau(N);
  $('#planches').scrollTop = 0;
  $('#etat').textContent = '';
  const nb = anciensBesoins().length;
  if (nb) message(`Le site a changé : les besoins de « Votre situation » se cochent maintenant. ${nb > 1 ? `Les ${nb} besoins tapés` : 'Le besoin tapé'} avant sont dans « Avant le PDF », à recopier dans la bonne case.`, false, 10000);
  apresOuverture();
}

/* ---------- saisie dans les slides ---------- */
function enregistrerValeur(u, brutTexte, fin) {
  // Les retours à la ligne (un produit par ligne) restent ; les autres blancs se resserrent.
  const t = brutTexte.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  const vide = !t || t === u._phTexte;
  // Une zone du récapitulatif écrit dans sa ligne, ou dans la page d'où viennent sa quantité et son prix (03/12/2026).
  if (u._ecrire) { u._ecrire(vide ? '' : t); changer(); return; }
  const k = infoDe(u);
  if (k) {
    if (!DATES.has(k)) S.infos[k] = vide ? '' : t;
    else if (vide) S.infos[k] = '';
    else { const iso = isoDepuisFR(t); if (iso) S.infos[k] = iso; else if (fin) message('Date attendue au format JJ/MM/AAAA.', true); }
    remplirInfos();
  } else {
    figerLigne(u);
    if (vide) delete S.valeurs[u._cle];
    else S.valeurs[u._cle] = t;
    // Un prix tapé dans « Maintenance » (Notre offre) coche « Avec contrat de maintenance » dans le panneau (03/12/2026).
    if (!vide && u._page.nom === NOM_OFFRE && +u.dataset.u === OFFRE.prix.maintenance && nombre(t) > 0 && S.maintenance !== 'oui') {
      S.maintenance = 'oui'; delete S.cases[page(NOM_OFFRE).unites.get(OFFRE.retenue.maintenance)._cle]; remplirInfos();
    }
  }
  changer();
}
// La boîte d'un élément en pixels de la slide (1280 × 720), sans l'échelle d'affichage.
function boite(e, sl) {
  const r = e.getBoundingClientRect(), s = sl.getBoundingClientRect(), k = s.width / 1280 || 1;
  return {x1: (r.left - s.left) / k, y1: (r.top - s.top) / k, x2: (r.right - s.left) / k, y2: (r.bottom - s.top) / k};
}
// Le bloc qu'une zone remplit : le tableau, le bloc prévu pour elle (data-champ), sinon le texte qui la contient.
const conteneur = u => u.closest('table') || u.closest('[data-champ]') || u.closest('.t') || u.closest('.ab');
// Limites d'un bloc : le cadre qui le contient (un aplat de hauteur fixe ou une ligne de liste), le premier élément placé
// en dessous ou à droite, sinon les bords de la slide.
function limites(c) {
  if (c._lim) return c._lim;
  const sl = c.closest('.slide'), b = boite(c, sl);
  let bas = 712, droite = 1256;
  for (let o = c.parentElement; o && o !== sl; o = o.parentElement) {
    const rang = o.matches('.rg');
    if (!rang && !(o.matches('.s, .ab') && o.style.height)) continue;
    const ob = boite(o, sl), marge = rang ? 0 : 8;
    bas = Math.min(bas, ob.y2 - marge); droite = Math.min(droite, ob.x2 - marge);
    break;
  }
  for (const o of $$('.t, .s, table, img', sl)) {
    if (o === c || c.contains(o) || o.contains(c) || o.offsetParent === null || o.closest('.dos')) continue;
    const ob = boite(o, sl);
    if (ob.x2 - ob.x1 < 1 || ob.y2 - ob.y1 < 1) continue;
    if (ob.x1 >= b.x2 - 2 && Math.min(b.y2, ob.y2) - Math.max(b.y1, ob.y1) > 4) { droite = Math.min(droite, ob.x1 - 4); continue; }
    if (Math.min(b.x2, ob.x2) - Math.max(b.x1, ob.x1) <= 4) continue;
    if (ob.y1 > b.y1 + 2) bas = Math.min(bas, ob.y1 - 4);
  }
  return (c._lim = {bas, droite: Math.max(droite, b.x2)});
}
// De combien une zone dépasse son emplacement (0 si elle tient).
function exces(u) {
  const c = conteneur(u);
  if (!c || !c.getClientRects().length) return 0;
  const l = limites(c), b = boite(c, c.closest('.slide'));
  return Math.max(0, b.y2 - l.bas, b.x2 - l.droite, c.scrollWidth - c.clientWidth - 2);
}
function caretFin(el) {
  const r = document.createRange(), sel = getSelection();
  r.selectNodeContents(el); r.collapse(false);
  sel.removeAllRanges(); sel.addRange(r);
}
function basculer(cb) {
  const P = cb._page, u = +cb.dataset.u;
  if (P.nom === NOM_OFFRE && u === 12) {                                  // la case « Retenue » de la maintenance suit le choix du panneau
    S.maintenance = coche(cb) ? 'non' : 'oui';
    delete S.cases[cb._cle];
    remplirInfos();
  } else S.cases[cb._cle] = !coche(cb);
  changer();
  // Ce qui vient d'être coché part dans le récapitulatif : on le dit, avec le numéro de sa page (02/12/2026).
  const R = PAGES.find(x => x.src === RECAP);
  const compte = !S.retirees[P.cle] && cb.dataset.recap !== '-' && (P.nom === NOM_OFFRE || (P.src.type === 'module' && P.s.data.grille !== 'parc' && !/Avant et après$/.test(P.nom)));
  if (compte && R.no) message(coche(cb) ? `Ajouté au récapitulatif, page ${R.no}.` : 'Retiré du récapitulatif.');
}
let zoneImage = null;
async function reduireImage(f) {
  const bmp = await createImageBitmap(f);
  const r = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * r); c.height = Math.round(bmp.height * r);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return f.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
}

/* ---------- PDF ---------- */
function nomFichier() {
  const d = S.infos.date ? ' - ' + dateFR(S.infos.date).replace(/\//g, '-') : '';
  return `Propal - ${S.infos.client || 'sans client'}${d}`.replace(/[\\/:*?"<>|]/g, '-');
}
function masquerVides() {
  $$('.slide .vide-impr').forEach(e => e.classList.remove('vide-impr'));
  // Les textes modifiables (« champ modif », 01/12/2026) sortent toujours : leur texte d'origine compte comme du texte écrit.
  $$('.slide [data-champ]').forEach(c => {
    const us = $$('.champ[data-u]:not(.modif)', c);
    c.classList.toggle('vide-impr', us.length > 0 && us.every(u => !u.classList.contains('rempli')));
  });
  // Une phrase dont un trou n'est pas rempli (« Sous [10] jours… ») sortirait avec un blanc au milieu : on la retire du PDF.
  $$('.slide .champ[data-u]:not(.rempli):not(.modif)').forEach(u => {
    const b = u.parentElement;
    if (!b || u.closest('td') || b.matches('td, th, [data-champ]') || b.textContent.length > 300) return;
    if ([...b.children].some(e => !e.matches('.champ, br, b, strong, em, i'))) return;
    const reste = [...b.childNodes].filter(n => n !== u && !(n.classList && n.classList.contains('champ') && !n.classList.contains('modif'))).map(n => n.textContent).join('');
    if (!/[A-Za-zÀ-ÿ]/.test(reste)) return;
    b.classList.add('vide-impr');
    // La case posée juste devant la phrase part avec elle.
    const cb = b.previousElementSibling;
    if (cb && cb.classList.contains('cb') && (b.parentElement.matches('.coche') || Math.abs(cb.getBoundingClientRect().top - b.getBoundingClientRect().top) < 16)) cb.classList.add('vide-impr');
  });
  // Un montant vide (« [000] € ») ne laisse pas son « € » ou son « % » seul dans le PDF.
  $$('.slide .champ[data-u]:not(.rempli):not(.modif)').forEach(u => {
    for (const n of [u.previousSibling, u.nextSibling]) {
      if (!n) continue;
      if (n.nodeType === 3 && /^\s*(€|%|M€)\s*$/.test(n.textContent)) {
        const s = document.createElement('span'); s.className = 'unite-vide';
        n.replaceWith(s); s.append(n); s.classList.add('vide-impr');
      } else if (n.nodeType === 1 && n.classList.contains('unite-vide')) n.classList.add('vide-impr');
    }
  });
}
// Le bouton télécharge le fichier directement (assets/pdf.js), toujours en 1280 × 720, sans passer par la fenêtre d'impression.
let pdfEnCours = false;
async function telechargerPDF() {
  if (!S) { message('Ouvrez ou créez d’abord une propal.', true); return; }
  if (pdfEnCours) return;
  montrer('propal');
  const pb = verifications().filter(v => !v.ok);
  if (pb.length && !confirm('Avant de télécharger le PDF :\n\n' + pb.map(v => '• ' + v.texte).join('\n') + '\n\nLes zones vides et les phrases incomplètes n’apparaîtront pas dans le PDF. Télécharger quand même ?')) return;
  pdfEnCours = true;
  try {
    // Un récapitulatif vide (rien de coché) ne sort pas.
    const pages = ordre().filter(P => P.visible && !S.retirees[P.cle] && !(P.src === RECAP && !RECAP_NB)).map(P => P.el);
    const imgs = pages.flatMap(el => $$('img', el));
    imgs.forEach(i => { i.loading = 'eager'; });
    message('Préparation du PDF…', false, 120000);
    await Promise.all(imgs.map(i => i.complete ? null : new Promise(r => { i.addEventListener('load', r, {once: true}); i.addEventListener('error', r, {once: true}); })));
    modeExport(true);                   // les besoins, formules et lignes non retenus quittent la page, le reste se resserre
    masquerVides();
    const blob = await window.PropalPDF.creer(pages, {
      titre: nomFichier(),
      progression: (i, nb) => message(i ? `Préparation du PDF : page ${i} sur ${nb}…` : 'Préparation des photos du PDF…', false, 120000),
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomFichier() + '.pdf';
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 30000);
    // Un caractère absent des polices (un emoji, par exemple) ne peut pas entrer dans le fichier : on le dit.
    const manque = [...new Set(blob.manquants.map(m => m.startsWith('fond : ') ? 'un fond de couleur' : m))];
    if (manque.length) message(`PDF téléchargé, mais il manque dans le fichier : ${manque.join(' ')}. Remplacez-le dans la zone, puis téléchargez de nouveau.`, true, 15000);
    else message(`PDF téléchargé : ${a.download}`, false, 6000);
  } catch (e) {
    message('Le PDF n’a pas pu être créé : ' + e.message, true, 12000);
  } finally {
    modeExport(false);
    pdfEnCours = false;
  }
}
// Si quelqu'un imprime quand même avec Cmd + P, la page garde le même rendu.
let titreAvant = document.title;
window.addEventListener('beforeprint', () => {
  if (!S) return;
  modeExport(true);
  masquerVides();
  titreAvant = document.title;
  document.title = nomFichier();
});
window.addEventListener('afterprint', () => { document.title = titreAvant; if (S) modeExport(false); });

function exporter(p) {
  const prec = S; S = p;
  const nom = nomFichier() + '.json';
  S = prec;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(p)], {type: 'application/json'}));
  a.download = nom;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/* ---------- bibliothèque, en « La table » (15/12/2026) ----------
   Ilian a choisi la maquette « La table » (« La table, c'est très bien. »), puis « Oui, au site local » pour l'appliquer. Le menu du haut
   a trois rubriques, Accueil, Mes propals et Les modèles, où l'on retrouve toutes les parties d'avant. Les propals et les modèles sont des
   cartes posées sur la table, avec leur première page en petit. Les boutons et leurs actions sont les mêmes qu'avant ; « Commencer avec
   ce modèle » est nouveau. Les pages des propals ne changent pas : « tu ne modifies jamais les propals, tu modifies que le site ». */
const RUBRIQUES = ['accueil', 'mes', 'modeles'];
let RUBRIQUE = 'accueil', CHERCHE = '';
const attrsSlide = s => Object.entries(s.data || {}).map(([k, v]) => ` data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${esc(v)}"`).join('');
// La première page d'une source, en petit : une copie comme dans les miniatures, où rien n'est cliquable (inert).
function vignette(src) {
  if (!src || !src.slides || !src.slides[0]) return '';
  const s = src.slides[0];
  return `<span class="vignette" data-src="${esc(src.cle)}" inert><section class="${esc(s.classes)}"${attrsSlide(s)}>${s.html.replace(/<img\b/g, '<img loading="lazy" decoding="async"')}</section></span>`;
}
// La page qui représente une propal : celle de sa première solution, sinon la couverture de la propal courte.
const sourceDe = sols => (sols || []).map(c => MODULES.find(m => m.court === c)).find(Boolean) || GEN;
const aChercher = (...t) => esc(t.flat().filter(Boolean).join(' ').toLowerCase());
const ICONE = {   // pictos Lucide (licence ISC) : plus, folder-open, search
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
  dossier: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/></svg>',
  loupe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
};
// Une propal en carte : sa première page (un clic l'ouvre), le client, le projet et les solutions, la date, puis les mêmes boutons qu'avant.
function carteProp(x, attrOuvrir, actions, o) {
  return `<article class="carte-p" data-cherche="${aChercher(x.client, x.projet, x.solutions, o.qui)}"><div class="carte-plan">
    <div class="carte-vue">${vignette(sourceDe(x.solutions))}<button type="button" class="carte-clic" tabindex="-1" aria-hidden="true" ${attrOuvrir}></button></div>
    ${o.qui ? `<p class="carte-qui">${esc(o.qui)}</p>` : ''}<h3>${esc(x.client || 'Sans nom de client')}</h3>
    <p class="carte-sous">${esc([x.projet, (x.solutions || []).join(', ') || 'aucune solution'].filter(Boolean).join(' · '))}</p>
    <p class="carte-quand">${o.quand}</p>
    <div class="carte-actions"><button type="button" class="btn-lien fort" ${attrOuvrir}>Ouvrir</button>${actions}</div></div></article>`;
}
function filtrerBiblio() {
  const q = CHERCHE.trim().toLowerCase();
  $$('#vue-bibliotheque .carte-p').forEach(c => { c.hidden = !!q && !(c.dataset.cherche || '').includes(q); });
}
function rendreBibliotheque() {
  const r = RUBRIQUE;
  const idx = STOCK.lire(K_INDEX) || [], bundles = lireBundles();
  const resumeBundle = b => {
    const L = [...Object.entries(b.items).map(([k, q]) => `${nomProduit(k)} × ${q}`), ...b.autres.map(a => `${a.nom} × ${a.qte}`)];
    return L.slice(0, 6).join(', ') + (L.length > 6 ? ` et ${L.length - 6} autre${L.length > 7 ? 's' : ''}` : '');
  };
  const quand = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}); };
  const parDossier = {};
  (D.documents || []).forEach(d => { (parDossier[d.dossier] = parDossier[d.dossier] || []).push(d); });
  const groupes = {};
  ANC.fiches.forEach(f => { (groupes[f.groupe] = groupes[f.groupe] || []).push(f); });
  const ouLigne = CPT() && CPT().enLigne ? 'Tout reste sur cet ordinateur, sauf les propals que vous mettez dans « Ma bibliothèque » : elles sont gardées en ligne, sur votre profil.' : 'Tout reste sur cet ordinateur : rien n’est envoyé en ligne.';
  const tete = {
    accueil: `<div class="biblio-tete centre"><h1>Toutes les propals,<em>sur une seule table.</em></h1><p>Ouvrez la vôtre, reprenez celle d’un collègue ou partez d’un modèle.</p></div>`,
    mes: `<div class="biblio-tete"><h1>Mes propals</h1><p>Les vôtres, celles que vos collègues partagent avec vous, et vos bundles de matériel. ${ouLigne}</p></div>`,
    modeles: `<div class="biblio-tete"><h1>Les modèles</h1><p>Partez d’un modèle : ses pages arrivent dans une nouvelle propal, déjà mises en page. Vous pourrez cocher d’autres solutions ensuite. Plus bas, les PDF déjà produits et les anciennes propals.</p></div>`,
  }[r];
  const vos = `<section class="rubrique" id="vos-propals"><div class="rubrique-tete"><h2>Vos propals</h2><p>Gardées dans ce navigateur. Enregistrez le fichier pour les garder ailleurs.</p></div>
      <div class="biblio-tout" hidden></div>
      ${idx.length ? `<div class="cartes">${idx.map(x => carteProp(x, `data-ouvrir="${esc(x.id)}"`,
        (connecte() ? `<button type="button" class="btn-lien" data-biblio-ajouter="${esc(x.id)}">Mettre dans ma bibliothèque</button>` : '')
        + `<button type="button" class="btn-lien" data-dupliquer="${esc(x.id)}">Dupliquer</button><button type="button" class="btn-lien" data-exporter="${esc(x.id)}">Enregistrer le fichier</button><button type="button" class="btn-lien" data-supprimer="${esc(x.id)}">Supprimer</button>`,
        {quand: 'Modifiée le ' + esc(quand(x.modifie))})).join('')}</div>`
        : '<p class="vide">Aucune propal pour l’instant. Commencez par « Nouvelle propal ».</p>'}
    </section>`;
  const commencer = s => s.type === 'module' ? `data-modele="${esc(s.cle)}"` : s.type === 'commun' ? 'data-action="nouvelle"' : '';
  const modeles = `<section class="rubrique" id="les-modeles"><div class="rubrique-tete"><h2>Les modèles</h2><p>Les pages que le site assemble, avec leur PDF de relecture</p></div>
      <div class="cartes">${D.sources.map(s => `<article class="carte-p carte-modele" data-cherche="${aChercher(s.titre, s.court)}"><div class="carte-plan">
        <div class="carte-vue">${vignette(s)}${commencer(s) ? `<button type="button" class="carte-clic" tabindex="-1" aria-hidden="true" ${commencer(s)}></button>` : ''}</div>
        <h3>${esc(s.titre)}</h3>
        <p class="carte-sous">${s.type === 'fiches' ? `${s.slides.length - 1} fiches : une page par produit, à cocher dans la propal` : `${s.slides.length} pages${s.parties ? ', ' + s.parties.length + ' parties : ' + esc(s.parties.map(p => p.titre).join(', ').toLowerCase()) : ' : Green Cube et le client, sa situation, la solution, l’offre et le comparatif'}`}</p>
        <div class="carte-actions">${s.type === 'module' ? `<button type="button" class="btn-lien fort" ${commencer(s)}>Commencer avec ce modèle</button>` : s.type === 'commun' ? `<button type="button" class="btn-lien fort" data-action="nouvelle">Commencer une propal</button>` : ''}${s.pdf ? `<a href="${esc(s.pdf)}" target="_blank" rel="noopener">Voir le PDF de relecture</a>` : ''}</div></div></article>`).join('')}</div>
    </section>`;
  const dock = `<div class="dock">
      <button type="button" class="btn btn-cit" data-action="nouvelle">${ICONE.plus}Nouvelle propal</button>
      <button type="button" class="btn" data-action="ouvrir-fichier">${ICONE.dossier}Ouvrir un fichier</button>
      <label class="dock-cherche">${ICONE.loupe}<input type="search" id="biblio-cherche" placeholder="${r === 'modeles' ? 'Chercher un modèle' : 'Chercher une propal ou un client'}" aria-label="${r === 'modeles' ? 'Chercher un modèle' : 'Chercher une propal ou un client'}" value="${esc(CHERCHE)}"></label>
    </div>`;
  const parties = {
    accueil: [sectionMaBiblio(), vos, modeles],
    mes: [sectionMaBiblio(), vos, `<section class="rubrique"><div class="rubrique-tete"><h2>Vos bundles</h2><p>Le matériel enregistré pour le reprendre dans une autre propal, bloc 5 « Le matériel proposé ». Gardés dans ce navigateur.</p></div>
      ${bundles.length ? `<table class="liste"><thead><tr><th>Bundle</th><th>Matériel</th><th>Modifié le</th><th></th></tr></thead><tbody>${bundles.map(b => `<tr>
        <td><b>${esc(b.nom)}</b></td><td class="discret">${esc(resumeBundle(b))}</td><td class="discret">${esc(quand(b.modifie))}</td>
        <td class="actions"><button type="button" class="btn-lien" data-bundle-exporter="${esc(b.id)}">Enregistrer le fichier</button><button type="button" class="btn-lien" data-bundle-supprimer="${esc(b.id)}">Supprimer</button></td></tr>`).join('')}</tbody></table>`
        : '<p class="vide">Aucun bundle pour l’instant. Dans une propal, choisissez le matériel (bloc 5), puis « Enregistrer comme bundle ». Un fichier de bundle reçu d’un collègue s’ouvre avec « Ouvrir un fichier ».</p>'}
    </section>`],
    modeles: [modeles, `<section class="rubrique"><div class="rubrique-tete"><h2>Les PDF déjà produits</h2><p>Dossiers export de chaque partie</p></div>
      <table class="liste"><thead><tr><th>Dossier</th><th>Fichier</th></tr></thead><tbody>${Object.entries(parDossier).map(([d, fs]) => fs.map((f, i) => `<tr><td class="discret">${i ? '' : esc(d)}</td><td><a href="${esc(f.lien)}" target="_blank" rel="noopener">${esc(f.nom)}</a></td></tr>`).join('')).join('')}</tbody></table>
    </section>
    <section class="rubrique"><div class="rubrique-tete"><h2>Anciennes propals</h2><span class="confidentiel">Interne, à ne pas publier</span><input class="filtre droite" id="filtre-anciennes" type="search" placeholder="Filtrer : client, marque, solution" aria-label="Filtrer les anciennes propals"></div>
      <p class="aide">Relevé du 29/10/2026. Les fichiers restent sur SharePoint (${esc(ANC.source)}), en lecture seule. Ils servent de source pour écrire, pas de modèle à recopier.</p>
      ${ANC.fiches.length ? `<table class="liste" id="anciennes"><thead><tr><th>Fichier</th><th>Marque</th><th>Client</th><th>Ce qui est vendu</th><th>Prix</th></tr></thead><tbody>${Object.entries(groupes).map(([g, fs]) => `<tr class="groupe"><td colspan="5"><b>${esc(g)}</b></td></tr>` + fs.map(f => `<tr><td><b>${esc(f.Fichier)}</b>${f.Slides && f.Slides !== '–' ? `<br><span class="discret">${esc(f.Slides)} slides</span>` : ''}</td><td>${esc(f.Marque)}</td><td>${esc(f.Client || '–')}</td><td>${esc(f['Ce qui est vendu'])}</td><td class="discret">${esc(f.Prix)}</td></tr>`).join('')).join('')}</tbody></table>` : '<p class="vide">La note d’analyse des anciennes propals est introuvable.</p>'}
    </section>`],
  }[r];
  $('#vue-bibliotheque').innerHTML = `<div class="biblio" data-rubrique="${r}">
    ${tete}
    ${parties.join('\n')}
  </div>${dock}`;
  filtrerBiblio();
  remplirMaBiblio();
}

/* ---------- ma bibliothèque : les propals du profil connecté (04/12/2026) ----------
   Ilian : « Il faut qu'on puisse l'enregistrer dans bibliothèque et qu'on puisse la récupérer. » Les profils, les mots de passe et
   le stockage sont dans assets/comptes.js (window.COMPTES), branché sur Supabase le 04/12/2026, en ligne le même jour ; sans ce
   fichier, rien de cela n'apparaît. */
const CPT = () => window.COMPTES || null;
const connecte = () => !!(CPT() && CPT().actuel());
const quandFr = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}); };
function sectionMaBiblio() {
  if (!CPT()) return '';
  const moi = CPT().actuel();
  return `<section class="rubrique" id="ma-biblio"><div class="rubrique-tete"><h2>Ma bibliothèque</h2>
    <p>${moi ? `Les propals enregistrées avec votre profil, ${esc(moi.nom)}. ${CPT().enLigne ? 'Elles sont gardées en ligne : vous les retrouvez depuis n’importe quel ordinateur, en vous connectant.' : 'Pour l’instant, elles restent dans ce navigateur.'}` : 'Connectez-vous pour enregistrer vos propals et les retrouver.'}</p></div>
    ${moi ? '<div class="ma-biblio-liste"><p class="vide">Chargement…</p></div>' : '<button type="button" class="btn btn-noir" data-compte="connexion">Se connecter</button>'}</section>`;
}
async function remplirMaBiblio() {
  const zone = $('#ma-biblio .ma-biblio-liste');
  if (!zone || !connecte()) return;
  let L, P = [], C = {};
  try { L = await CPT().biblio.liste(); } catch (e) { zone.innerHTML = `<p class="vide">${esc(e.message)}</p>`; return; }
  // Les propals que des collègues partagent avec moi, et leurs noms (15/12/2026). Sans le SQL des partages : rien, comme avant.
  try { [P, C] = await Promise.all([CPT().biblio.partagees(), CPT().biblio.collegues()]); } catch (e) { P = []; C = {}; }
  majToutMettre(L);
  const moi = CPT().uid();
  const par = x => x.modifie_par && x.modifie_par !== moi && C[x.modifie_par] ? ` <span class="par">par ${esc(C[x.modifie_par].nom)}</span>` : '';
  const quand = x => esc(quandFr(x.modifie || x.enregistre));
  // En cartes depuis le 15/12/2026 (« La table ») : mêmes boutons qu'avant.
  zone.innerHTML = (L.length ? `<div class="cartes">${L.map(x => carteProp(x, `data-biblio-ouvrir="${esc(x.id)}"`,
      `<button type="button" class="btn-lien" data-biblio-supprimer="${esc(x.id)}">Retirer</button>`, {quand: 'Modifiée le ' + quand(x) + par(x)})).join('')}</div>`
    : '<p class="vide">Aucune propal enregistrée pour l’instant. Ouvrez une propal, puis « Enregistrer dans ma bibliothèque » en haut.</p>')
    + (P.length ? `<div class="biblio-partagees"><h3>Les propals de vos collègues</h3>
      <p>Partagées avec vous : vous pouvez les ouvrir et les modifier, en direct avec eux. Elles restent dans leur bibliothèque.</p>
      <div class="cartes">${P.map(x => carteProp(x, `data-partagee-ouvrir="${esc(x.id)}" data-proprietaire="${esc(x.proprietaire)}"`, '',
        {qui: 'de ' + ((C[x.proprietaire] && C[x.proprietaire].nom) || 'un collègue'), quand: 'Modifiée le ' + quand(x) + par(x)})).join('')}</div></div>` : '');
  filtrerBiblio();
}
async function envoyerEnBiblio(p) {
  const r = (STOCK.lire(K_INDEX) || []).find(x => x.id === p.id) || {}, moi = CPT().uid();
  await CPT().biblio.enregistrer(p, {client: p.infos.client, projet: p.infos.projet, solutions: r.solutions || []});
  // Désormais en ligne : elle s'enregistre seule, et on peut y travailler à plusieurs (15/12/2026).
  lierIci(p.id, moi);
}

/* « Tout mettre dans ma bibliothèque » (17/12/2026, Ilian : « Oui, ajoute-le ») : les propals faites avant la bibliothèque sont
   restées dans le navigateur de chacun, donc personne d'autre ne les voit. Le bandeau, en haut de « Vos propals », les compte et les
   envoie d'un coup. Il laisse de côté celles qui sont déjà en ligne (un collègue a pu les modifier depuis : on n'écrase rien) et
   celles qui sont dans la bibliothèque d'un autre. */
let ENVOI = null;             // pendant l'envoi : {n, total}
const compter = (n, un, plusieurs) => n > 1 ? `${n} ${plusieurs}` : `1 ${un}`;
function pasEnLigne(L) {
  const la = new Set(L.map(x => String(x.id))), l = liens(), moi = CPT().uid();
  return (STOCK.lire(K_INDEX) || []).filter(x => !la.has(String(x.id)) && (!l[x.id] || l[x.id] === moi));
}
function majToutMettre(L) {
  const z = $('#vos-propals .biblio-tout');
  if (!z) return;
  const reste = L ? pasEnLigne(L) : [];
  // « Mettre dans ma bibliothèque » ne reste que sous les propals qui n'y sont pas.
  if (L) {
    const ids = new Set(reste.map(x => String(x.id)));
    $$('#vos-propals [data-biblio-ajouter]').forEach(b => { b.hidden = !ids.has(b.dataset.biblioAjouter); });
  }
  z.hidden = !ENVOI && !reste.length;
  if (z.hidden) { z.innerHTML = ''; return; }
  const plusieurs = reste.length > 1;
  z.innerHTML = ENVOI && ENVOI.total
    ? `<p role="status">Envoi de la propal ${ENVOI.n} sur ${ENVOI.total}… Gardez cette page ouverte.</p>`
    : `<p><b>${compter(reste.length, 'propal', 'propals')}</b> de ce navigateur ${plusieurs ? 'ne sont' : 'n’est'} pas encore dans votre bibliothèque : vos collègues ne ${plusieurs ? 'les' : 'la'} voient pas.</p>
      <button type="button" class="btn" data-action="biblio-tout"${ENVOI ? ' disabled' : ''}>${plusieurs ? 'Tout mettre dans ma bibliothèque' : 'La mettre dans ma bibliothèque'}</button>`;
}
async function toutMettre() {
  if (ENVOI || !connecte()) return;
  const uid = CPT().uid(), nom = x => x.client || 'Sans nom de client';
  ENVOI = {n: 0, total: 0};
  let faites = 0, L = [], erreur = '';
  const ratees = [];
  try {
    L = pasEnLigne(await CPT().biblio.liste());      // relu maintenant : un autre onglet a pu en envoyer entre-temps
    if (L.length) {
      const pl = L.length > 1;
      const noms = L.slice(0, 10).map(x => '• ' + [nom(x), x.projet].filter(Boolean).join(', ')).join('\n')
        + (L.length > 10 ? `\n• et ${compter(L.length - 10, 'autre', 'autres')}` : '');
      if (!confirm(`Mettre ${pl ? 'ces ' + L.length + ' propals' : 'cette propal'} dans votre bibliothèque ?\n\n${noms}\n\n${pl ? 'Elles seront gardées' : 'Elle sera gardée'} en ligne, sur votre profil. La direction et les collègues qui ont accès à votre bibliothèque pourront ${pl ? 'les ouvrir et les' : 'l’ouvrir et la'} modifier.`)) return;
      if (S && L.some(x => x.id === S.id)) sauver();
      ENVOI.total = L.length;
      let suite = 0;                                 // deux échecs d'affilée (plus d'internet…) : on s'arrête
      for (const x of L) {
        if (CPT().uid() !== uid) { erreur = 'Vous n’êtes plus connecté.'; break; }
        ENVOI.n++; majToutMettre();
        try {
          const p = STOCK.lire(kPropal(x.id));
          if (!p || !p.infos) throw new Error('Une propal est illisible dans ce navigateur.');
          await envoyerEnBiblio(p);
          faites++; suite = 0;
        } catch (e) { ratees.push(x); erreur = e.message; if (++suite === 2) break; }
      }
    }
  } catch (e) { erreur = e.message; }
  finally {
    ENVOI = null;
    if (faites && S) apresOuverture();
    if ($('#vue-bibliotheque').classList.contains('active')) rendreBibliotheque();
  }
  if (erreur) {
    const quoi = L.length ? `${faites} sur ${L.length} dans votre bibliothèque.${ratees.length ? ' Pas envoyée : ' + ratees.map(x => '« ' + nom(x) + ' »').join(', ') + '.' : ''} ` : '';
    message(quoi + erreur, true, 10000);
  } else if (faites) {
    message(`${faites > 1 ? faites + ' propals sont' : 'La propal est'} maintenant dans votre bibliothèque. ${faites > 1 ? 'Leurs' : 'Ses'} prochains changements s’y enregistreront seuls.`, false, 6000);
  }
}
// Sans propal donnée : la propal ouverte. Le résumé (solutions) vient de la liste de ce navigateur.
async function enregistrerBiblio(p) {
  if (!connecte()) { message('Connectez-vous d’abord, en haut à droite.', true); return; }
  if (!p) { if (!S) { message('Ouvrez ou créez d’abord une propal.', true); return; } sauver(); p = S; }
  try {
    await envoyerEnBiblio(p);
    if (S && p.id === S.id) apresOuverture();
    message(`« ${p.infos.client || 'Sans nom de client'} » est enregistrée dans votre bibliothèque. Ses prochains changements s’y enregistreront seuls.`);
    if ($('#vue-bibliotheque').classList.contains('active')) rendreBibliotheque();
  } catch (e) { message(e.message, true); }
}
async function ouvrirBiblio(id) {
  try {
    const p = await CPT().biblio.lire(id);
    if (!p) { message('Cette propal n’est plus dans votre bibliothèque.', true); return; }
    const ici = STOCK.lire(kPropal(id));
    if (ici && ici.modifie > p.modifie && !confirm('Ce navigateur a une version plus récente de cette propal, pas encore enregistrée dans votre bibliothèque.\nOuvrir quand même la version de la bibliothèque ? Elle remplacera celle de ce navigateur.')) return;
    lierIci(id, CPT().uid()); DEJA_LU = id;
    ouvrir(p); sauver();
    message('Propal récupérée de votre bibliothèque.');
  } catch (e) { message(e.message, true); }
}
async function supprimerBiblio(id) {
  try {
    const x = (await CPT().biblio.liste()).find(i => i.id === id);
    if (!confirm(`Retirer la propal « ${(x && x.client) || 'sans nom'} » de votre bibliothèque ?\nLa copie de ce navigateur (« Vos propals ») ne change pas.`)) return;
    await CPT().biblio.supprimer(id);
    delierIci(id);
    if (LIEN && LIEN.id === id) quitterDirect();
    rendreBibliotheque();
  } catch (e) { message(e.message, true); }
}
// Une propal déjà en ligne s'y enregistre seule : le bouton disparaît (et chez un collègue, rien ne se copie chez soi).
function majCompte() { const b = $('[data-action="biblio-enregistrer"]'); if (b) b.hidden = !connecte() || !!LIEN; }

/* ---------- à plusieurs en direct (15/12/2026) ----------
   Ilian : « j'aimerais faire en sorte que Grégory, le commercial, puisse voir les propositions commerciales de Jean-Paul et les
   modifier si nécessaire. Mais il faut qu'il voit qu'il n'est pas dans sa proposition commerciale. Et je veux un système où, quand
   il y a 2 personnes qui travaillent en même temps sur une proposition commerciale, on voit la souris bouger un peu comme sur Figma. »
   Choix d'Ilian du 15/12/2026 : une liste de partages (dans Supabase, outils/supabase-partages.sql), enregistrement automatique,
   seul le propriétaire retire sa propal.
   - Une propal ouverte depuis une bibliothèque (la sienne ou celle d'un collègue), ou enregistrée dans la sienne, est « liée » à sa
     ligne en ligne (clé gc-propals-v1:liens de ce navigateur : identifiant → propriétaire). Chaque changement s'y enregistre seul
     2,5 s après, et part tout de suite chez ceux qui l'ont ouverte (curseurs, présence et canal dans assets/direct.js).
   - Ce qui part : seulement ce qui a changé (chemin dans la propal → nouvelle valeur). Ce qui arrive s'applique tel quel : dans une
     même zone, le dernier qui écrit l'emporte. Une image trop lourde pour le direct passe par l'enregistrement en ligne (« relire »).
   - Chez un collègue, un bandeau citron le dit en haut des pages et un cadre citron entoure les pages. */
const K_LIENS = 'gc-propals-v1:liens';
const liens = () => STOCK.lire(K_LIENS) || {};
function lierIci(id, proprietaire) { if (!id || !proprietaire) return; const l = liens(); l[id] = proprietaire; STOCK.ecrire(K_LIENS, l); }
function delierIci(id) { const l = liens(); if (id in l) { delete l[id]; STOCK.ecrire(K_LIENS, l); } }
const cloner = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
const estObjet = v => !!v && typeof v === 'object' && !Array.isArray(v);
// Ce qui a changé de a à b : {c: chemin, v: valeur} ou {c: chemin, x: 1} (retiré). Les listes changent d'un bloc.
function differences(a, b, c = [], L = []) {
  if (estObjet(a) && estObjet(b)) {
    for (const k of Object.keys(a)) if (a[k] !== undefined && b[k] === undefined) L.push({c: [...c, k], x: 1});
    for (const k of Object.keys(b)) if (b[k] !== undefined) differences(a[k], b[k], [...c, k], L);
  } else if (a !== b && (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || JSON.stringify(a) !== JSON.stringify(b))) L.push({c, v: cloner(b)});
  return L;
}
const INTERDITS_CHEMIN = new Set(['__proto__', 'prototype', 'constructor']);
function appliquer(o, d) {
  if (!d || !Array.isArray(d.c) || !d.c.length || d.c.some(k => typeof k !== 'string' || INTERDITS_CHEMIN.has(k))) return;
  let x = o;
  for (const k of d.c.slice(0, -1)) { if (!estObjet(x[k])) x[k] = {}; x = x[k]; }
  const k = d.c[d.c.length - 1];
  if (d.x) delete x[k]; else x[k] = cloner(d.v);
}
const resumeIci = () => ({client: S.infos.client, projet: S.infos.projet, solutions: [...MODULES.filter(m => etatModule(m).on).map(m => m.court), ...(S.bundle.on ? [BUNDLE.court] : [])]});
const chezCollegue = (l = LIEN) => !!(l && CPT() && l.proprietaire !== CPT().uid());
const de = nom => (/^[aeiouyhàâéèêëîïôûAEIOUYHÀÂÉÈÊËÎÏÔÛ]/.test(nom) ? 'd’' : 'de ') + nom;
const heure = () => new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
let DEJA_LU = null, PRESENTS_ICI = [], minuteurDirect = null, minuteurEnLigne = null, fileEnLigne = Promise.resolve(), attenteEnLigne = null, alerteEnLigne = false;

// Ouvrir la propal d'un collègue depuis « Les propals de vos collègues ».
async function ouvrirPartagee(id, proprietaire) {
  try {
    const p = await CPT().biblio.lire(id, proprietaire);
    if (!p) { message('Cette propal n’est plus partagée avec vous.', true); rendreBibliotheque(); return; }
    lierIci(id, proprietaire); DEJA_LU = id;
    ouvrir(p); sauver();
  } catch (e) { message(e.message, true); }
}
// Avant d'ouvrir une autre propal : ce qui n'est pas encore parti en ligne part maintenant (avec la propal qu'on quitte), puis on sort.
function avantOuverture() {
  if (LIEN && S) envoyerDifferences();
  if (LIEN && S && minuteurEnLigne) enregistrerEnLigne(LIEN, S, resumeIci());
  quitterDirect();
}
function quitterDirect() {
  clearTimeout(minuteurDirect); minuteurDirect = null;
  clearTimeout(minuteurEnLigne); minuteurEnLigne = null;
  LIEN = null; BASE = null; PRESENTS_ICI = [];
  if (window.DIRECT) DIRECT.fermer();
  majBandeau(); majCompte();
}
// Après l'ouverture (ou une connexion) : si la propal est en ligne et qu'on y a accès, on la lie et on rejoint son canal.
async function apresOuverture() {
  const id = S && S.id, proprio = S ? liens()[S.id] : null;
  const dejaLu = DEJA_LU === id; DEJA_LU = null;
  if (!S || !proprio || !connecte() || !CPT().uid()) { if (LIEN) quitterDirect(); else { majBandeau(); majCompte(); } return; }
  if (LIEN && LIEN.id === id && LIEN.proprietaire === proprio) return;
  if (LIEN) quitterDirect();
  const lien = LIEN = {id, proprietaire: proprio, nom: ''};
  BASE = cloner(S);
  majBandeau(); majCompte();
  if (chezCollegue(lien)) {
    try { const c = await CPT().biblio.collegues(); lien.nom = (c[proprio] && c[proprio].nom) || ''; } catch (e) { /* le bandeau dit « un collègue » */ }
    if (LIEN === lien) majBandeau();
  }
  if (!dejaLu) {
    // Ouverte depuis « Vos propals » : la version en ligne a peut-être bougé depuis (un collègue y a travaillé).
    let p;
    try { p = await CPT().biblio.lire(id, proprio); } catch (e) { p = undefined; }   // hors ligne : on garde ce navigateur
    if (LIEN !== lien) return;
    if (p === null) {
      delierIci(id); quitterDirect();
      if (chezCollegue(lien)) message(`Cette propal n’est plus partagée avec vous${lien.nom ? ', ou ' + lien.nom + ' l’a retirée' : ''} : vos changements restent dans ce navigateur.`, true, 8000);
      return;
    }
    if (p && String(p.modifie || '') > String(S.modifie || '')) appliquerDistant(differences(S, p));
    else if (p && String(p.modifie || '') < String(S.modifie || '')) planifierEnLigne();
  }
  if (!window.DIRECT || LIEN !== lien) return;
  const moi = CPT().actuel(), rang = CPT().PROFILS.indexOf(moi);
  DIRECT.ouvrir({
    sujet: `propal:${proprio}:${id}`, url: CPT().direct.url, cle: CPT().direct.cle, jeton: CPT().direct.jeton,
    moi: {nom: moi.nom, prenom: CPT().prenom(moi), initiales: CPT().initiales(moi), couleur: DIRECT.couleurDe(rang)},
    surMessage: recevoirDirect,
    surPresents: L => { PRESENTS_ICI = L; majBandeau(); },
  });
}
function planifierEnLigne() { clearTimeout(minuteurEnLigne); minuteurEnLigne = setTimeout(() => enregistrerEnLigne(), 2500); }
function changementDirect() {
  planifierEnLigne();
  if (!minuteurDirect) minuteurDirect = setTimeout(envoyerDifferences, 100);    // 10 envois par seconde au plus, pendant la frappe
}
// Ce qui a changé depuis le dernier envoi part chez les autres, par paquets de 60 ko au plus.
function envoyerDifferences() {
  clearTimeout(minuteurDirect); minuteurDirect = null;
  if (!LIEN || !S || !BASE) return;
  const L = differences(BASE, S);
  if (!L.length) return;
  for (const d of L) appliquer(BASE, d);
  if (!window.DIRECT || !DIRECT.actif() || !DIRECT.presents().length) return;   // seul : l'enregistrement en ligne suffit
  const MAX = 60000, gros = [];
  let paquet = [], taille = 0;
  for (const d of L) {
    const t = JSON.stringify(d).length;
    if (t > MAX) { gros.push(d); continue; }
    if (taille + t > MAX && paquet.length) { DIRECT.envoyer('patch', {p: paquet}); paquet = []; taille = 0; }
    paquet.push(d); taille += t;
  }
  if (paquet.length) DIRECT.envoyer('patch', {p: paquet});
  if (gros.length) { const lien = LIEN; enregistrerEnLigne().then(ok => { if (ok && LIEN === lien) DIRECT.envoyer('relire', {}); }); }
}
// Un changement reçu : il s'applique à la propal et à ce que les autres en ont ; rien ne repart.
function appliquerDistant(L) {
  if (!S || !L || !L.length) return;
  envoyerDifferences();                         // mes changements pas encore partis d'abord : ils ne seront ni perdus ni renvoyés
  DISTANT = true;
  try {
    for (const d of L) { appliquer(S, d); if (BASE) appliquer(BASE, d); }
    remplirInfos();
    calculer();
    majPanneau(afficher());
    sauver();
  } finally { DISTANT = false; }
}
async function relireEnLigne() {
  const lien = LIEN;
  if (!lien || !BASE) return;
  let p;
  try { p = await CPT().biblio.lire(lien.id, lien.proprietaire); } catch (e) { return; }
  if (p && LIEN === lien) appliquerDistant(differences(BASE, p));
}
function recevoirDirect(evt, d) {
  if (!LIEN || !S) return;
  if (evt === 'patch' && Array.isArray(d.p)) appliquerDistant(d.p);
  else if (evt === 'bonjour') {
    // Quelqu'un arrive : il a ouvert la version en ligne. Ce qui n'y est pas encore y part, puis on le prévient.
    envoyerDifferences();
    const lien = LIEN;
    enregistrerEnLigne().then(ok => { if (ok && LIEN === lien) DIRECT.envoyer('a-jour', {modifie: S.modifie}); });
  } else if (evt === 'relire' || (evt === 'a-jour' && String(d.modifie || '') > String((BASE && BASE.modifie) || ''))) relireEnLigne();
}
// L'enregistrement en ligne, l'un après l'autre. Un enregistrement prévu et pas encore parti emporte les changements suivants.
function enregistrerEnLigne(lien = LIEN, p = S, resume) {
  clearTimeout(minuteurEnLigne); minuteurEnLigne = null;
  if (!lien || !p || !connecte()) return Promise.resolve(false);
  if (attenteEnLigne && attenteEnLigne.lien === lien && attenteEnLigne.p === p) return attenteEnLigne.promesse;
  const tache = {lien, p, resume};
  tache.promesse = fileEnLigne = fileEnLigne.then(async () => {
    if (attenteEnLigne === tache) attenteEnLigne = null;
    const r = p === S ? resumeIci() : (tache.resume || {client: p.infos.client, projet: p.infos.projet, solutions: []});
    try {
      let ok = await CPT().biblio.maj(lien.proprietaire, p, r);
      if (!ok && !chezCollegue(lien)) { await CPT().biblio.enregistrer(p, r); ok = true; }   // la mienne, retirée entre-temps : on la remet
      if (!ok) {
        delierIci(lien.id);
        if (LIEN === lien) quitterDirect();
        message(`Cette propal n’est plus partagée avec vous${lien.nom ? ', ou ' + lien.nom + ' l’a retirée' : ''} : vos derniers changements restent dans ce navigateur.`, true, 8000);
        return false;
      }
      alerteEnLigne = false;
      if (LIEN === lien) $('#etat').textContent = `Enregistrée en ligne à ${heure()}`;
      return true;
    } catch (e) {
      if (LIEN === lien) {
        $('#etat').textContent = 'Pas encore enregistrée en ligne';
        if (!alerteEnLigne) { alerteEnLigne = true; message(`${e.message} La propal reste dans ce navigateur ; le site réessaie tout seul.`, true, 8000); }
        clearTimeout(minuteurEnLigne); minuteurEnLigne = setTimeout(() => enregistrerEnLigne(), 15000);
      }
      return false;
    }
  });
  attenteEnLigne = tache;
  return tache.promesse;
}
// Le bandeau au-dessus des pages : chez un collègue (citron), ou seul avec d'autres dans sa propal (papier).
function majBandeau() {
  const vue = $('#vue-propal');
  if (!vue) return;
  const chez = chezCollegue(), autres = LIEN ? PRESENTS_ICI : [];
  const voir = !!LIEN && (chez || autres.length > 0);
  vue.classList.toggle('chez-collegue', chez);
  vue.classList.toggle('avec-bandeau', voir);
  let b = $('#direct-bandeau');
  if (!voir) { if (b) b.hidden = true; return; }
  if (!b) { b = document.createElement('div'); b.id = 'direct-bandeau'; b.className = 'direct-bandeau'; b.setAttribute('role', 'status'); vue.append(b); }
  b.hidden = false;
  const noms = autres.map(a => a.prenom || a.nom);
  const ensemble = noms.length ? `${noms.length > 1 ? noms.slice(0, -1).join(', ') + ' et ' + noms[noms.length - 1] + ' sont' : noms[0] + ' est'} aussi dans cette propal : chacun voit les changements ${noms.length > 1 ? 'des autres' : 'de l’autre'} en direct.` : '';
  const pastilles = autres.map(a => `<span class="direct-pastille" style="--c:${esc(a.couleur)}" title="${esc(a.nom)}">${esc(a.initiales)}</span>`).join('');
  const nom = LIEN.nom || '';
  b.innerHTML = chez
    ? `<span class="direct-titre">Propal ${esc(nom ? de(nom) : 'd’un collègue')}</span><span class="direct-texte">Ce n’est pas votre propal : tout ce que vous changez s’enregistre dans la bibliothèque ${esc(nom ? de(nom) : 'de votre collègue')}.${ensemble ? ' ' + esc(ensemble) : ''}</span><span class="direct-pastilles">${pastilles}</span>`
    : `<span class="direct-titre">En direct</span><span class="direct-texte">${esc(ensemble)}</span><span class="direct-pastilles">${pastilles}</span>`;
}

/* ---------- vues et messages ---------- */
function montrer(v, rub) {
  if (v === 'propal' && !S) { ouvrir(nouvelle()); return; }
  if (v === 'bibliotheque') {                     // Accueil, Mes propals ou Les modèles (15/12/2026) ; sans précision : l'accueil
    if (rub !== RUBRIQUE) CHERCHE = '';
    RUBRIQUE = RUBRIQUES.includes(rub) ? rub : 'accueil';
  }
  document.body.dataset.vue = v;
  $$('.vue').forEach(x => x.classList.toggle('active', x.id === 'vue-' + v));
  $$('.onglets [data-vue]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.vue === v && (v !== 'bibliotheque' || b.dataset.rubrique === RUBRIQUE))));
  if (v === 'bibliotheque') { rendreBibliotheque(); window.scrollTo(0, 0); }
  else echelle();
}
let minuteurMsg = null;
function message(t, erreur, duree) {
  const el = $('#toast');
  el.textContent = t;
  el.classList.toggle('erreur', !!erreur);
  el.classList.add('visible');
  clearTimeout(minuteurMsg);
  minuteurMsg = setTimeout(() => el.classList.remove('visible'), duree || (erreur ? 5200 : 2600));
}
function echelle() {
  const p = $('#planches');
  if (!p.clientWidth) return;
  const k = Math.min(1, (p.clientWidth - 64) / 1280);
  p.style.setProperty('--k', Math.max(0.2, k).toFixed(4));
}
function allerA(P, el) {
  P.page.scrollIntoView({behavior: 'smooth', block: 'start'});
  if (el && el.classList.contains('champ')) setTimeout(() => el.focus({preventScroll: true}), 400);
}

/* ---------- événements ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('button, [data-u]');
  if (!t) return;
  const a = t.dataset;
  if (a.vue) montrer(a.vue, a.rubrique);
  else if (a.rcLigne) ouvrirMenuType(t);
  else if (a.rcChoix) choisirType(a.rcChoix);
  else if (a.offrePer) choisirPeriodeOffre(a.offrePer, a.per === 'an');
  else if (a.action === 'pdf') telechargerPDF();
  else if (a.action === 'fichier') { if (S) exporter(S); else message('Ouvrez ou créez d’abord une propal.', true); }
  else if (a.action === 'nouvelle') ouvrir(nouvelle());
  else if (a.modele) {                            // « Commencer avec ce modèle » (15/12/2026) : une nouvelle propal, la solution déjà cochée
    const m = MODULES.find(x => x.cle === a.modele);
    if (!m) return;
    const n = nouvelle();
    n.modules[m.cle].on = true;
    ouvrir(n); sauver();
    message(`Nouvelle propal avec le modèle « ${m.titre} » : ses pages sont ajoutées.`, false, 4000);
  }
  else if (a.action === 'accueil') montrer('bibliotheque');                 // le logo en haut à gauche : la page d'accueil (04/12/2026)
  else if (a.action === 'biblio-enregistrer') enregistrerBiblio();
  else if (a.action === 'biblio-tout') toutMettre();
  else if (a.biblioOuvrir) ouvrirBiblio(a.biblioOuvrir);
  else if (a.partageeOuvrir) ouvrirPartagee(a.partageeOuvrir, a.proprietaire);
  else if (a.biblioSupprimer) supprimerBiblio(a.biblioSupprimer);
  else if (a.biblioAjouter) { const p = STOCK.lire(kPropal(a.biblioAjouter)); if (p) enregistrerBiblio(p); }
  else if (a.action === 'ouvrir-fichier') { $('#choix-fichier').value = ''; $('#choix-fichier').click(); }
  else if (a.action === 'anciens-besoins') {
    if (!confirm('Les anciens besoins sont recopiés dans les bonnes cases ? Ils seront effacés de cette propal.')) return;
    for (const k of anciensBesoins()) delete S.valeurs[k];
    changer();
    message('Les anciens besoins sont effacés.');
  }
  else if (a.action === 'ordre-origine') {
    if (!confirm('Remettre toutes les pages dans l’ordre d’origine ?')) return;
    S.ordre = null;
    changer();
    message('Les pages sont revenues dans l’ordre d’origine.');
  }
  else if (a.action === 'bundle-enregistrer') enregistrerBundle();
  else if (a.action === 'autre-ajouter') ajouterAutre();
  else if (a.deplacer) decaler(t.closest('.page')._P, +a.deplacer, false);
  else if (a.deplacerCle) decaler(PAGES.find(p => p.cle === a.deplacerCle), +a.sens, true);
  else if (a.autreRetirer) { S.bundle.autres = S.bundle.autres.filter(x => x.id !== a.autreRetirer); changer(); }
  else if (a.supprLigne) { retirerLigne(+a.supprLigne); e.stopPropagation(); }
  else if (a.retablir) { S.comp.retires.splice(+a.retablir, 1); changer(); }
  else if (a.bundleExporter) { const b = lireBundles().find(x => x.id === a.bundleExporter); if (b) exporterBundle(b); }
  else if (a.bundleSupprimer) {
    const b = lireBundles().find(x => x.id === a.bundleSupprimer);
    if (!b || !confirm(`Supprimer le bundle « ${b.nom} » de ce navigateur ?\nLes propals faites avec gardent leur matériel. Si vous voulez le garder, enregistrez d’abord le fichier.`)) return;
    ecrireBundles(lireBundles().filter(x => x.id !== b.id));
    rendreBibliotheque();
  }
  else if (a.ouvrir) { const p = STOCK.lire(kPropal(a.ouvrir)); if (p) ouvrir(p); else message('Cette propal n’est plus dans le navigateur.', true); }
  else if (a.dupliquer) {
    const p = STOCK.lire(kPropal(a.dupliquer));
    if (!p) return;
    const n = normaliser(p), now = new Date().toISOString();
    Object.assign(n, {id: nouvelle().id, cree: now, modifie: now});
    n.infos.projet = (n.infos.projet ? n.infos.projet + ' ' : '') + '(copie)';
    ouvrir(n); sauver(); message('Copie créée : modifiez-la sans toucher à l’originale.');
  }
  else if (a.exporter) { const p = STOCK.lire(kPropal(a.exporter)); if (p) exporter(normaliser(p)); }
  else if (a.supprimer) {
    const x = (STOCK.lire(K_INDEX) || []).find(i => i.id === a.supprimer);
    if (!confirm(`Supprimer la propal « ${(x && x.client) || 'sans nom'} » de ce navigateur ?\nSi vous voulez la garder, enregistrez d’abord le fichier.`)) return;
    STOCK.retirer(kPropal(a.supprimer));
    STOCK.ecrire(K_INDEX, (STOCK.lire(K_INDEX) || []).filter(i => i.id !== a.supprimer));
    if (S && S.id === a.supprimer) { S = null; STOCK.retirer(K_DERNIERE); }
    rendreBibliotheque();
  }
  else if (a.aller) { const P = PAGES.find(p => p.src === GEN && p.nom === a.aller); if (P) allerA(P); }
  else if (a.allerCle) { const P = PAGES.find(p => p.cle === a.allerCle); if (P) allerA(P); }
  else if (a.verif) { const v = VERIFS[+a.verif]; if (v && v.aller) allerA(v.aller._page, v.aller); }
  else if (t.classList.contains('retirer-image')) { const z = t.closest('[data-image]'); delete S.images[z._cle]; changer(); e.stopPropagation(); }
  else if (t.matches('.slide .cb[data-u]')) basculer(t);
  else if (t.matches('.slide [data-image]')) { zoneImage = t; $('#choix-image').value = ''; $('#choix-image').click(); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.matches('#panneau [data-module]')) {
    const st = etatModule(MODULES.find(m => m.cle === t.dataset.module));
    const m = MODULES.find(x => x.cle === t.dataset.module), pt = t.dataset.partie && m.parties.find(p => p.id === t.dataset.partie);
    const avant = new Set(PAGES.filter(P => P.visible).map(P => P.cle));
    if (t.dataset.partie) st.parties[t.dataset.partie] = t.checked; else st.on = t.checked;
    const f = t.dataset.partie ? `[data-module="${t.dataset.module}"][data-partie="${t.dataset.partie}"]` : `[data-module="${t.dataset.module}"]:not([data-partie])`;
    changer();
    const r = $('#p-solutions ' + f); if (r) r.focus({preventScroll: true});
    signaler(avant, pt ? pt.titre : m.court);
  } else if (t.matches('#panneau [data-fiche]')) {
    const avant = new Set(PAGES.filter(P => P.visible).map(P => P.cle));
    const P = PAGES.find(p => p.produit === t.dataset.fiche);
    if (t.checked) S.fiches[t.dataset.fiche] = true; else delete S.fiches[t.dataset.fiche];
    changer();
    const r = $(`#p-fiches [data-fiche="${t.dataset.fiche}"]`); if (r) r.focus({preventScroll: true});
    signaler(avant, P.nom);
  } else if (t.matches('#panneau input[name="maintenance"]')) {
    const avant = new Set(PAGES.filter(P => P.visible).map(P => P.cle));
    S.maintenance = t.value;
    delete S.cases[page(NOM_OFFRE).unites.get(12)._cle];
    changer();
    signaler(avant, t.value === 'oui' ? 'Avec contrat de maintenance' : 'Sans contrat de maintenance');
  } else if (t.matches('#panneau [data-bundle-on]')) {
    const avant = new Set(PAGES.filter(P => P.visible).map(P => P.cle));
    S.bundle.on = t.checked;
    changer();
    signaler(avant, 'Matériel proposé');
  } else if (t.matches('#p-bundle [data-bundle-produit]')) {
    const k = t.dataset.bundleProduit;
    if (t.checked) S.bundle.items[k] = S.bundle.items[k] || 1; else delete S.bundle.items[k];
    changer();
  } else if (t.matches('#p-bundle [data-bundle-qte], #p-bundle [data-autre-qte]')) {
    // En quittant la case, elle montre la quantité retenue (une case vidée revient à la dernière quantité valable).
    t.value = t.dataset.bundleQte ? S.bundle.items[t.dataset.bundleQte] : ((S.bundle.autres.find(x => x.id === t.dataset.autreQte) || {}).qte || 1);
  } else if (t.matches('#p-bundle [data-bundle-choix]')) {
    const b = lireBundles().find(x => x.id === t.value);
    t.value = '';
    if (b) chargerBundle(b);
  } else if (t.matches('[data-ajout-on]')) {
    const cle = t.closest('.ajout').dataset.ajout;
    S.ajouts[cle] = Object.assign(S.ajouts[cle] || {}, {on: t.checked});
    changer();
  } else if (t.matches('[data-retirer]')) {
    const k = t.dataset.retirer;
    if (t.checked) delete S.retirees[k]; else S.retirees[k] = true;
    changer();
    const r = $(`#p-pages [data-retirer="${CSS.escape(k)}"]`); if (r) r.focus({preventScroll: true});
  } else if (t.matches('.page-garder input')) {
    const P = t.closest('.page')._P;
    if (t.checked) delete S.retirees[P.cle]; else S.retirees[P.cle] = true;
    changer();
  } else if (t.matches('[data-recap-option]')) {
    const P = t.closest('.page')._P, R = PAGES.find(x => x.src === RECAP);
    if (t.checked) S.options[P.cle] = true; else delete S.options[P.cle];
    changer();
    message(t.checked ? `« ${P.option} » ajouté au récapitulatif${R.no ? ', page ' + R.no : ''}.` : `« ${P.option} » retiré du récapitulatif.`);
  } else if (t.id === 'choix-image') {
    const f = t.files[0];
    if (!f || !zoneImage || !S) return;
    try { S.images[zoneImage._cle] = await reduireImage(f); changer(); }
    catch (err) { message('Cette image ne peut pas être lue. Essayez un fichier JPEG ou PNG.', true); }
  } else if (t.id === 'choix-fichier') {
    const f = t.files[0];
    if (!f) return;
    try {
      const p = JSON.parse(await f.text());
      if (p && p.format === 'bundle-green-cube') { importerBundle(p); return; }
      if (!p || p.format !== 'propal-green-cube') throw new Error('format');
      ouvrir(p); sauver(); message('Propal ouverte depuis le fichier.');
    } catch (err) { message('Ce fichier n’est ni une propal ni un bundle enregistrés depuis ce site.', true); }
  }
});
// Le menu des types du récapitulatif se ferme en cliquant ailleurs, avec Échap, ou quand la page défile.
document.addEventListener('pointerdown', e => { if (MENU_TYPE && !MENU_TYPE.contains(e.target) && !(e.target.closest && e.target.closest('[data-rc-ligne]'))) fermerMenuType(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && MENU_TYPE) { e.preventDefault(); e.stopPropagation(); fermerMenuType(); } }, true);
addEventListener('scroll', () => fermerMenuType(), true);
addEventListener('resize', () => fermerMenuType());
document.addEventListener('beforeinput', e => {
  const u = e.target;
  // (un texte modifiable se corrige comme un texte normal : sa première frappe n'efface pas tout)
  if (!u.matches || !u.matches('.slide .champ[data-u]:not(.modif)') || u.textContent.trim() !== u._phTexte) return;
  let t = null;
  if (/^insert(Text|FromPaste|ReplacementText|FromDrop)$/.test(e.inputType)) t = e.data != null ? e.data : (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
  else if (e.inputType.startsWith('delete')) t = '';
  if (t == null) return;
  e.preventDefault();
  u.textContent = t;
  caretFin(u);
  u.dispatchEvent(new Event('input', {bubbles: true}));
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches('#panneau [data-info]')) { S.infos[t.dataset.info] = t.value.trim(); changer(); return; }
  if (t.matches('#p-bundle [data-bundle-qte], #p-bundle [data-autre-qte]')) {
    const v = parseInt(t.value, 10);
    if (!(v >= 1)) return;                              // case vide le temps de taper : rien ne change
    if (t.dataset.bundleQte) S.bundle.items[t.dataset.bundleQte] = Math.min(999, v);
    else { const a = S.bundle.autres.find(x => x.id === t.dataset.autreQte); if (a) a.qte = Math.min(999, v); }
    changer();
    return;
  }
  if (t.matches('[data-ajout-nom], [data-ajout-prix]')) {
    // Taper un nom ou un prix coche la case : la solution part dans le comparatif.
    const cle = t.closest('.ajout').dataset.ajout, v = S.ajouts[cle] || (S.ajouts[cle] = {});
    v[t.matches('[data-ajout-nom]') ? 'nom' : 'prix'] = t.value;
    if (t.value.trim()) v.on = true;
    changer();
    return;
  }
  if (t.id === 'biblio-cherche') { CHERCHE = t.value; filtrerBiblio(); return; }
  if (t.id === 'filtre-anciennes') {
    const q = t.value.trim().toLowerCase();
    $$('#anciennes tbody tr').forEach(tr => { tr.hidden = !!q && (tr.classList.contains('groupe') || !tr.textContent.toLowerCase().includes(q)); });
    return;
  }
  if (!t.matches('.slide .champ[data-u]')) return;
  const x = exces(t);
  if (x > 0.5 && x > (t._exces || 0) + 0.5) {
    t.textContent = t._bon;
    caretFin(t);
    message('Le texte est trop long pour cet emplacement : raccourcissez-le.', true);
    return;
  }
  t._exces = x;
  t._bon = t.textContent;
  t._modifie = true;
  enregistrerValeur(t, t.textContent, false);
});
document.addEventListener('focusin', e => {
  const u = e.target;
  // Une quantité se remplace en tapant par-dessus.
  if (u.matches && u.matches('#p-bundle .qte, #p-bundle [data-autre-champ="qte"]')) { requestAnimationFrame(() => { if (document.activeElement === u) u.select(); }); return; }
  if (!u.matches || !u.matches('.slide .champ[data-u]')) return;
  u._modifie = false;
  u._avant = u.textContent;
  u._bon = u.classList.contains('rempli') ? u.textContent : '';
  u._exces = exces(u);
  if (!u.classList.contains('modif') && (!u.classList.contains('rempli') || u.classList.contains('auto'))) requestAnimationFrame(() => {   // un montant calculé se remplace en tapant par-dessus
    if (document.activeElement !== u || u.textContent !== u._avant) return;   // déjà tapé avant l'image suivante : on ne sélectionne pas
    const r = document.createRange(), sel = getSelection();
    r.selectNodeContents(u); sel.removeAllRanges(); sel.addRange(r);
  });
});
document.addEventListener('focusout', e => {
  const u = e.target;
  if (!u.matches || !u.matches('.slide .champ[data-u]')) return;
  if (u._modifie) enregistrerValeur(u, u.textContent, true); else rendreUnite(u);
  u._modifie = false;
  setTimeout(() => { if (document.activeElement !== u) rendreUnite(u); });
});
document.addEventListener('keydown', e => {
  const t = e.target;
  if (!t.matches) return;
  if (e.key === 'Enter' && t.matches('#p-bundle [data-autre-champ]')) { e.preventDefault(); ajouterAutre(); return; }
  if (e.key === 'Enter' && t.matches('#p-bundle [data-bundle-nom]')) { e.preventDefault(); enregistrerBundle(); return; }
  if (t.matches('.slide .champ[data-u]')) {
    if (e.key === 'Enter') {
      e.preventDefault();
      // Entrée juste après un produit choisi dans la liste : une ligne en dessous pour un autre produit (03/12/2026).
      // Entrée une deuxième fois, sur la ligne vide, valide.
      if (proposable(t) && t._choisi && t.textContent === t._choisi) {
        if (tient(t, t.textContent + '\nX')) { t._choisi = null; caretFin(t); document.execCommand('insertText', false, '\n'); return; }
        message('Plus de place pour un autre produit dans cet emplacement.', true, 4000);
      }
      t.blur();
    }
    else if (e.key === 'Escape') { t.textContent = t._avant; t._modifie = false; t.blur(); }
  } else if (t.matches('.slide .cb[data-u], .slide [data-image]') && (e.key === ' ' || e.key === 'Enter')) {
    e.preventDefault();
    t.click();
  }
});
// Glisser une ligne de la liste des pages (bloc 8) au-dessus ou au-dessous d'une autre.
let glisse = null;
const ligneSous = e => glisse && e.target.closest && e.target.closest('#p-pages .ligne-page');
const effacerCibles = () => $$('#p-pages .glisse, #p-pages .cible-avant, #p-pages .cible-apres').forEach(x => x.classList.remove('glisse', 'cible-avant', 'cible-apres'));
document.addEventListener('dragstart', e => {
  const l = e.target.closest && e.target.closest('#p-pages .ligne-page');
  if (!l) return;
  glisse = l.dataset.cle;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', glisse);
  l.classList.add('glisse');
});
document.addEventListener('dragover', e => {
  const l = ligneSous(e);
  $$('#p-pages .cible-avant, #p-pages .cible-apres').forEach(x => { if (x !== l) x.classList.remove('cible-avant', 'cible-apres'); });
  if (!l || l.dataset.cle === glisse) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  const r = l.getBoundingClientRect(), apres = e.clientY > r.top + r.height / 2;
  l.classList.toggle('cible-apres', apres);
  l.classList.toggle('cible-avant', !apres);
});
document.addEventListener('drop', e => {
  const l = ligneSous(e);
  if (!l) return;
  e.preventDefault();
  const P = PAGES.find(p => p.cle === glisse), C = PAGES.find(p => p.cle === l.dataset.cle), apres = l.classList.contains('cible-apres');
  glisse = null;
  effacerCibles();
  if (!P || !C || P === C) return;
  deplacer(P, C, apres);
  changer();
  annoncerPlace(P);
  P.page.scrollIntoView({block: 'start'});
});
document.addEventListener('dragend', () => { glisse = null; effacerCibles(); });

// Glisser une page de la vue (demande d'Ilian du 02/12/2026 : « prendre une page et la faire glisser en dessous / au dessus
// d'une autre sans devoir cliquer sur monter / descendre »). On attrape la page par son bandeau (numéro, nom) ; un trait
// montre où elle se posera ; près du haut ou du bas de la zone des pages, la vue défile seule ; Échap annule.
// Pointeur plutôt que glisser-déposer du navigateur : pas d'image fantôme de la taille d'une slide, et le défilement reste à nous.
let GP = null;
function cibleGlisse(y) {
  const vis = ordre().filter(P => P.visible && P.page.offsetParent), bloc = blocDe(GP.P, vis);
  let c = null;
  for (const P of vis) { const r = P.page.getBoundingClientRect(); c = {P, apres: y >= r.top + r.height / 2}; if (!c.apres) break; }
  if (!c) return null;
  // Le « Matériel proposé » et ses suites forment un bloc : on se pose avant sa première page ou après sa dernière.
  if (enBloc(c.P)) { const b = vis.filter(x => x.src === c.P.src); c.P = c.apres ? b[b.length - 1] : b[0]; }
  const autres = vis.filter(x => !bloc.includes(x));
  if (bloc.includes(c.P)) return null;                                                        // sur elle-même : rien ne change
  const k = autres.indexOf(c.P) + (c.apres ? 1 : 0), k0 = autres.filter(x => vis.indexOf(x) < vis.indexOf(bloc[0])).length;
  if (k === k0) return null;                                                                  // même place qu'avant
  const r = c.P.page.getBoundingClientRect();
  c.y = c.apres ? r.bottom + 17 : r.top - 17;                                                 // au milieu de l'écart entre deux pages
  c.x = r.left; c.w = r.width;
  return c;
}
function commencerGlisse() {
  GP.actif = true;
  const vis = ordre().filter(P => P.visible);
  GP.bloc = blocDe(GP.P, vis);
  GP.bloc.forEach(P => P.page.classList.add('en-glisse'));
  document.body.classList.add('glisse-page');
  try { GP.tete.setPointerCapture(GP.id); } catch (e) { /* le pointeur est déjà relâché */ }
  GP.repere = document.createElement('div'); GP.repere.id = 'glisse-repere'; GP.repere.hidden = true;
  GP.etiq = document.createElement('div'); GP.etiq.id = 'glisse-etiquette';
  GP.etiq.textContent = (GP.P.no ? GP.P.no + '. ' : '') + sansNumero(GP.P.nomAffiche || GP.P.nom);
  document.body.append(GP.repere, GP.etiq);
  const boucle = () => { if (!GP || !GP.actif) return; suivreGlisse(); GP.raf = requestAnimationFrame(boucle); };
  GP.raf = requestAnimationFrame(boucle);
}
function suivreGlisse() {
  const pl = $('#planches'), R = pl.getBoundingClientRect(), zone = 110;
  // Défilement seul près des bords : plus on s'approche du bord, plus il va vite.
  const v = GP.y < R.top + zone ? -((R.top + zone - GP.y) / zone) : GP.y > R.bottom - zone ? (GP.y - (R.bottom - zone)) / zone : 0;
  if (v) pl.scrollTop += Math.sign(v) * Math.ceil(Math.min(1, Math.abs(v)) ** 2 * 34);
  GP.etiq.style.transform = `translate(${GP.x + 16}px, ${GP.y + 14}px)`;
  GP.cible = cibleGlisse(GP.y);
  GP.repere.hidden = !GP.cible;
  if (GP.cible) { GP.repere.style.width = GP.cible.w + 'px'; GP.repere.style.transform = `translate(${GP.cible.x}px, ${GP.cible.y - 2}px)`; }
}
function finirGlisse() {
  if (!GP) return;
  cancelAnimationFrame(GP.raf);
  if (GP.actif) {
    (GP.bloc || []).forEach(P => P.page.classList.remove('en-glisse'));
    document.body.classList.remove('glisse-page');
    GP.repere.remove(); GP.etiq.remove();
  }
  GP = null;
}
function poserGlisse() {
  const {P, cible: c} = GP;
  finirGlisse();
  if (!c) return;
  const pl = $('#planches'), voulu = c.y + 17;                         // la page posée commence juste sous le trait
  const avant = positions(ordre().filter(x => x.visible && x.page.offsetParent).map(x => x.page));
  deplacer(P, c.P, c.apres);
  changer();
  pl.scrollTop += P.page.getBoundingClientRect().top - voulu;          // la vue ne saute pas : la page reste sous le pointeur
  // Les pages à l'écran glissent vers leur nouvelle place (03/12/2026) ; une page venue de loin part du bord de la vue.
  const R = pl.getBoundingClientRect();
  glisserVers(avant, 280, R.height * .6, r => r.bottom > R.top - 200 && r.top < R.bottom + 200);
  annoncerPlace(P);
  P.page.classList.remove('posee'); void P.page.offsetWidth; P.page.classList.add('posee');
  setTimeout(() => P.page.classList.remove('posee'), 900);
}
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !S || GP) return;
  const tete = e.target.closest && e.target.closest('#planches .page-tete');
  if (!tete || e.target.closest('button, input, label, a, select')) return;
  const P = PAGES.find(p => p.page === tete.parentElement);
  if (!P) return;
  e.preventDefault();                                                  // pas de sélection de texte en tirant
  GP = {P, tete, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, actif: false};
});
document.addEventListener('pointermove', e => {
  if (!GP || e.pointerId !== GP.id) return;
  GP.x = e.clientX; GP.y = e.clientY;
  if (!GP.actif && Math.hypot(GP.x - GP.x0, GP.y - GP.y0) > 5) commencerGlisse();   // un simple clic ne déplace rien
});
document.addEventListener('pointerup', e => { if (!GP || e.pointerId !== GP.id) return; if (GP.actif) poserGlisse(); else finirGlisse(); });
document.addEventListener('pointercancel', e => { if (GP && e.pointerId === GP.id) finirGlisse(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && GP && GP.actif) { e.preventDefault(); finirGlisse(); message('Déplacement annulé.', false, 1800); } });

// (01) « Ce dont vous avez besoin » (demande d'Ilian du 02/12/2026 : « cocher d'abord si c'est tarifaire, technique etc,
// et ensuite on note ») : un besoin non coché ne montre que son nom ; un clic sur le besoin le coche, puis sa zone de texte
// s'ouvre, prête à écrire (pour « Autre », d'abord son nom). Décocher garde le texte, qui revient si on recoche.
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#planches .slide .besoin');
  if (!b || !b.classList.contains('off')) return;
  const cb = b.querySelector('.cb[data-u]');
  if (!cb) return;
  e.stopPropagation();                                                 // la case n'est pas basculée une deuxième fois plus loin
  e.preventDefault();
  basculer(cb);
  const titre = b.querySelector('.besoin-t .champ:not(.rempli)'), z = titre || b.querySelector('.besoin-txt .champ');
  if (z) requestAnimationFrame(() => z.focus());
}, true);
new ResizeObserver(echelle).observe($('#planches'));

/* ---------- les pages en miniature (03/12/2026) ---------- */
// Demande d'Ilian : « à côté des propales, je veux pouvoir voir en miniature les pages de la propale pour pouvoir me rendre
// dessus facilement, et je veux pouvoir les bouger comme ca aussi, les faire glisser les unes en dessous des autres. »
// Une colonne à droite des pages : une miniature par page affichée, dans l'ordre de la propal, la page à l'écran repérée en
// citron. Un clic (ou Entrée) amène à la page ; on la fait glisser pour la déplacer (mêmes règles que le glisser des bandeaux :
// les suites du matériel et du récapitulatif bougent en bloc) ; Alt + flèche la monte ou la descend d'un cran ; Échap annule.
// Chaque miniature est une copie inerte de la page (rien ne s'y clique ni ne s'y tape), refaite quand la page change et
// seulement quand elle est à l'écran dans la colonne. « Masquer » referme la colonne (choix gardé dans le navigateur).
const K_MINIS = 'gc-propals-v1:minis-fermees';
const MINI = {vers: null, liste: null, items: new Map(), sig: '', sales: new Set(), vues: new Set(), minuteur: 0, raf: 0, io: null, courante: null, cles: new WeakMap()};
function construireMinis() {
  const el = $('#minis');
  if (!el) return;
  el.innerHTML = '<div class="minis-tete"><div class="minis-titre">Les pages<span id="minis-n"></span></div>'
    + '<button type="button" class="btn-lien minis-bascule" data-minis-bascule aria-controls="minis-liste">Masquer</button></div>'
    + '<div class="minis-liste" id="minis-liste"></div>';
  MINI.liste = $('#minis-liste');
  MINI.io = new IntersectionObserver(es => {
    for (const e of es) {
      const c = e.target.dataset.cle;
      if (e.isIntersecting) { MINI.vues.add(c); if (MINI.sales.has(c)) copierMini(c); } else MINI.vues.delete(c);
    }
  }, {root: MINI.liste, rootMargin: '400px 0px'});
  // Une page qui change (texte tapé, total recalculé, case cochée, numéro) : sa miniature est à refaire.
  new MutationObserver(ms => {
    for (const m of ms) {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      const cadre = t && t.closest('.cadre-slide');
      if (!cadre) continue;                                             // bandeau, classes de la page : la copie ne change pas
      const c = MINI.cles.get(cadre.parentElement);
      if (c) MINI.sales.add(c);
    }
    planifierMinis();
  }).observe($('#planches'), {subtree: true, childList: true, characterData: true, attributes: true});
  $('#planches').addEventListener('scroll', () => { if (!MINI.raf) MINI.raf = requestAnimationFrame(() => { MINI.raf = 0; suivrePageCourante(); }); }, {passive: true});
  fermerMinis(!!STOCK.lire(K_MINIS), false);
}
function planifierMinis() {
  clearTimeout(MINI.minuteur);
  MINI.minuteur = setTimeout(() => { for (const c of [...MINI.sales]) if (MINI.vues.has(c)) copierMini(c); }, 350);
}
function copierMini(c) {
  const it = MINI.items.get(c), sl = it && it.P.page.querySelector('.cadre-slide > .slide');
  if (!sl) return;
  const copie = sl.cloneNode(true);
  copie.removeAttribute('id');
  copie.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
  copie.querySelectorAll('[contenteditable]').forEach(e => e.removeAttribute('contenteditable'));
  copie.querySelectorAll('[tabindex]').forEach(e => e.removeAttribute('tabindex'));
  it.slide.replaceChildren(copie);
  MINI.sales.delete(c);
}
function creerMini(P) {
  const el = document.createElement('div');
  el.className = 'mini';
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.dataset.cle = P.cle;
  el.innerHTML = '<div class="mini-cadre"><div class="mini-slide" inert></div></div><div class="mini-leg"><span class="mini-no"></span><span class="mini-nom"></span></div>';
  const it = {el, P, slide: el.querySelector('.mini-slide'), no: el.querySelector('.mini-no'), nom: el.querySelector('.mini-nom')};
  it.slide.dataset.src = P.src.cle;                                  // les styles propres à la source valent aussi pour la copie
  MINI.io.observe(el);
  return it;
}
// Seulement les pages qui sortent dans le PDF (demande d'Ilian du 03/12/2026) : ni les pages décochées, ni le récapitulatif vide.
const pageDuPdf = P => P.visible && !S.retirees[P.cle] && !(P.src === RECAP && !RECAP_NB);
function majMinis() {
  if (!MINI.liste || !S) return;
  const vis = ordre().filter(pageDuPdf);
  const sig = vis.map(P => [P.cle, P.no || '', P.nomAffiche || P.nom].join('|')).join('§');
  if (sig === MINI.sig) return;
  MINI.sig = sig;
  const avant = MINI.items, frag = document.createDocumentFragment();
  MINI.items = new Map();
  let g0 = null;
  for (const P of vis) {
    const g = groupePage(P, true);                                   // nom court : « Sécurité » tient sur une ligne
    if (g !== g0) { const h = document.createElement('div'); h.className = 'mini-groupe'; h.textContent = g; frag.append(h); g0 = g; }
    const it = avant.get(P.cle) || creerMini(P);
    avant.delete(P.cle);
    it.P = P;
    const nom = sansNumero(P.nomAffiche || P.nom);
    it.no.textContent = P.no || '–';
    it.nom.textContent = nom;
    it.el.title = nom;
    it.el.setAttribute('aria-label', `Page ${P.no || ''} : ${nom}. Entrée pour y aller, Alt et flèches pour la déplacer.`);
    MINI.cles.set(P.page, P.cle);
    MINI.sales.add(P.cle);
    MINI.items.set(P.cle, it);
    frag.append(it.el);
  }
  for (const it of avant.values()) { MINI.io.unobserve(it.el); MINI.vues.delete(it.P.cle); MINI.sales.delete(it.P.cle); }
  MINI.liste.replaceChildren(frag);
  $('#minis-n').textContent = vis.length;
  MINI.courante = null;
  planifierMinis();
  suivrePageCourante();
}
// La page à l'écran : la dernière dont le haut a passé le premier tiers de la zone des pages. Sa miniature reste visible.
function suivrePageCourante() {
  if (!MINI.liste || !S || !MINI.items.size) return;
  const pl = $('#planches'), ligne = pl.getBoundingClientRect().top + pl.clientHeight / 3;
  let c = null;
  for (const [k, it] of MINI.items) { const r = it.P.page.getBoundingClientRect(); if (!r.height) continue; if (c && r.top > ligne) break; c = k; }
  if (MINI.vers) return;                                             // en route vers une page choisie : elle est déjà repérée
  if (!c || c === MINI.courante) return;
  marquerMini(c);
  const it = MINI.items.get(c);
  if (GM && GM.actif) return;                                        // pendant un glisser dans la colonne, elle ne bouge pas seule
  const L = MINI.liste, r = it.el.getBoundingClientRect(), R = L.getBoundingClientRect();
  if (r.top < R.top + 12) L.scrollTop -= R.top + 12 - r.top;
  else if (r.bottom > R.bottom - 12) L.scrollTop += r.bottom - (R.bottom - 12);
}
// Le panneau de gauche se replie aussi (03/12/2026, Ilian : « tu peux faire en sorte que je puisse masquer la fenêtre à
// gauche, là où il y a le client, le commercial etc. ») : les pages prennent la place. Le choix reste dans le navigateur.
const K_PANNEAU = 'gc-propals-v1:panneau-ferme';
function fermerPanneau(f, garder = true) {
  $('#vue-propal').classList.toggle('panneau-ferme', f);
  const b = $('[data-panneau-bascule]');
  if (b) { b.textContent = f ? 'Client et solutions' : 'Masquer'; b.title = f ? 'Afficher le panneau : client, commercial, solutions…' : 'Masquer le panneau de gauche'; b.setAttribute('aria-expanded', String(!f)); }
  if (garder) STOCK.ecrire(K_PANNEAU, f);
}
document.addEventListener('click', e => {
  if (!e.target.closest || !e.target.closest('[data-panneau-bascule]')) return;
  fermerPanneau(!$('#vue-propal').classList.contains('panneau-ferme'));
});
function fermerMinis(f, garder = true) {
  $('#vue-propal').classList.toggle('minis-fermees', f);
  const b = $('[data-minis-bascule]');
  if (b) { b.textContent = f ? 'Les pages' : 'Masquer'; b.title = f ? 'Afficher les pages en miniature' : 'Masquer les miniatures'; b.setAttribute('aria-expanded', String(!f)); }
  if (garder) STOCK.ecrire(K_MINIS, f);
  if (!f) { MINI.courante = null; requestAnimationFrame(suivrePageCourante); }
}
// Aller à une page depuis sa miniature : elle est repérée tout de suite, et la colonne ne suit pas les pages traversées
// pendant le défilement (elle bougerait sous le pointeur).
function allerMini(P) {
  const pl = $('#planches');
  marquerMini(P.cle);
  MINI.vers = P.cle;
  const fin = () => { if (MINI.vers !== P.cle) return; MINI.vers = null; suivrePageCourante(); };
  pl.addEventListener('scrollend', fin, {once: true});
  setTimeout(fin, 1600);                                             // pas de défilement (déjà là) ou navigateur sans scrollend
  allerA(P);
}
function marquerMini(c) {
  const a = MINI.items.get(MINI.courante), it = MINI.items.get(c);
  if (a) { a.el.classList.remove('en-cours'); a.el.removeAttribute('aria-current'); }
  MINI.courante = c;
  if (it) { it.el.classList.add('en-cours'); it.el.setAttribute('aria-current', 'page'); }
}
function poserMini(P) {
  allerMini(P);
  annoncerPlace(P);
  const it = MINI.items.get(P.cle);
  for (const e of [P.page, it && it.el]) if (e) { e.classList.remove('posee'); void e.offsetWidth; e.classList.add('posee'); setTimeout(() => e.classList.remove('posee'), 900); }
}
// Glisser une miniature. Depuis le 03/12/2026 (Ilian : « j'aimerais que l'on voie que les pages se déplacent quand je
// glisse une page sous / au-dessus d'une autre »), la miniature suit le pointeur et les autres s'écartent pour lui faire
// de la place. Les positions sont mesurées une fois au départ, en coordonnées de la colonne : les décalages affichés ne
// faussent jamais le calcul de la place. Au lâcher, chaque miniature glisse de là où elle était vers sa nouvelle place.
let GM = null;
function mesurerColonne() {
  const L = MINI.liste, R = L.getBoundingClientRect(), s = L.scrollTop;
  const bloc = new Set(GM.bloc.map(P => MINI.items.get(P.cle)).filter(Boolean).map(it => it.el));
  const enfants = [...L.children].map(el => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return {el, top: r.top - R.top + s, h: r.height, mt: parseFloat(cs.marginTop) || 0, mb: parseFloat(cs.marginBottom) || 0, bloc: bloc.has(el), mini: el.classList.contains('mini')};
  });
  const B = enfants.filter(e => e.bloc), b0 = B[0], b1 = B[B.length - 1];
  const autres = [];
  for (const e of enfants) if (!e.bloc && e.mini) { e.a = autres.length; e.P = MINI.items.get(e.el.dataset.cle).P; autres.push(e); }
  // Un intertitre bouge avec la miniature qui le suit.
  for (let i = enfants.length - 1, a = autres.length; i >= 0; i--) { const e = enfants[i]; if (e.bloc) continue; if (e.mini) a = e.a; else e.a = a; }
  Object.assign(GM, {
    enfants, blocEls: [...bloc], autres,
    blocE: {h: b1.top + b1.h - b0.top, mt: b0.mt, mb: b1.mb},          // le bloc vu comme une seule miniature
    centre0: (b0.top + b1.top + b1.h) / 2, py0: GM.y0 - R.top + s,
    k0: autres.filter(e => enfants.indexOf(e) < enfants.indexOf(b0)).length, k: null,
    groupe: groupePage(GM.P, true), base: enfants[0].top - enfants[0].mt,
  });
  // Milieu de chaque miniature restante quand le bloc est retiré : sert à choisir la place.
  const reste = enfants.filter(e => !e.bloc);
  empiler(reste).forEach((y, i) => { reste[i].v = y + reste[i].h / 2; });
}
// Les hauts successifs d'une suite d'éléments empilés (marges fusionnées, comme dans la colonne).
function empiler(seq) {
  const ys = [];
  let y = GM.base + (seq[0] ? seq[0].mt : 0);
  seq.forEach((e, i) => { if (i) y += seq[i - 1].h + Math.max(seq[i - 1].mb, e.mt); ys.push(y); });
  return ys;
}
// La place k (nombre de miniatures restantes au-dessus du bloc) d'après le centre du bloc qui suit le pointeur.
function placeMini(d) {
  const c = GM.centre0 + d, A = GM.autres;
  let k = A.findIndex(e => e.v > c); if (k < 0) k = A.length;
  // Le « Matériel proposé » et ses suites restent ensemble : on se pose avant ou après le bloc entier.
  const g = A[k - 1], h = A[k];
  if (g && h && g.P.src === h.P.src && enBloc(g.P) && enBloc(h.P)) { const b = A.filter(e => e.P.src === g.P.src); k = c < (b[0].v + b[b.length - 1].v) / 2 ? b[0].a : b[b.length - 1].a + 1; }
  return k;
}
// Écarte les miniatures pour la place k : chacune glisse vers la position qu'elle aura une fois le bloc posé.
function ecarterMinis(k) {
  const reste = GM.enfants.filter(e => !e.bloc);
  let j = reste.findIndex(e => e.a >= k); if (j < 0) j = reste.length;
  if (reste[j] && !reste[j].mini && reste[j].el.textContent === GM.groupe) j++;   // déjà dans sa partie : sous l'intertitre
  const seq = [...reste.slice(0, j), GM.blocE, ...reste.slice(j)], ys = empiler(seq);
  seq.forEach((e, i) => { if (e === GM.blocE) return; const s = Math.round(ys[i] - e.top); e.el.style.transform = s ? `translate3d(0,${s}px,0)` : ''; });
}
function commencerGlisseMini() {
  GM.actif = true;
  GM.bloc = blocDe(GM.P, ordre().filter(P => P.visible));
  GM.bloc.forEach(P => { const i = MINI.items.get(P.cle); if (i) i.el.classList.add('en-glisse'); });
  document.body.classList.add('glisse-page');
  try { GM.el.setPointerCapture(GM.id); } catch (e) { /* le pointeur est déjà relâché */ }
  mesurerColonne();
  MINI.liste.classList.add('tri');
  const boucle = () => { if (!GM || !GM.actif) return; suivreGlisseMini(); GM.raf = requestAnimationFrame(boucle); };
  GM.raf = requestAnimationFrame(boucle);
}
function suivreGlisseMini() {
  const L = MINI.liste, R = L.getBoundingClientRect(), zone = 70;
  const v = GM.y < R.top + zone ? -((R.top + zone - GM.y) / zone) : GM.y > R.bottom - zone ? (GM.y - (R.bottom - zone)) / zone : 0;
  if (v) L.scrollTop += Math.sign(v) * Math.ceil(Math.min(1, Math.abs(v)) ** 2 * 22);
  const d = GM.y - R.top + L.scrollTop - GM.py0;                       // le bloc reste sous le pointeur, défilement compris
  for (const el of GM.blocEls) el.style.transform = `translate3d(0,${Math.round(d)}px,0)`;
  const k = placeMini(d);
  if (k !== GM.k) { GM.k = k; ecarterMinis(k); }
  const A = GM.autres;
  GM.cible = k === GM.k0 || !A.length ? null : k < A.length ? {P: A[k].P, apres: false} : {P: A[A.length - 1].P, apres: true};
}
// Où chaque élément est affiché maintenant (avant un changement d'ordre).
function positions(els) { const m = new Map(); for (const el of els) m.set(el, el.getBoundingClientRect().top); return m; }
// Chaque élément glisse de son ancienne position vers la nouvelle (technique FLIP : transform seulement).
function glisserVers(avant, duree, max = Infinity, garder = () => true) {
  if (!avant || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const v = [];
  for (const [el, top] of avant) if (el.isConnected) { const r = el.getBoundingClientRect(); if (garder(r)) v.push([el, top - r.top]); }
  const els = [];
  for (const [el, dy0] of v) { if (Math.abs(dy0) < 1) continue; const dy = Math.max(-max, Math.min(max, dy0)); el.style.transition = 'none'; el.style.transform = `translate3d(0,${Math.round(dy)}px,0)`; els.push(el); }
  if (!els.length) return;
  void document.body.offsetWidth;
  for (const el of els) { el.style.transition = `transform ${duree}ms cubic-bezier(.23,1,.32,1)`; el.style.transform = ''; }
  setTimeout(() => els.forEach(el => { if (!el.style.transform) el.style.transition = ''; }), duree + 60);
}
// Fin du glisser. Avec anime, les miniatures repartent en douceur de là où elles sont affichées.
function finirGlisseMini(anime) {
  if (!GM) return;
  cancelAnimationFrame(GM.raf);
  if (GM.actif) {
    const avant = anime ? positions([...MINI.items.values()].map(it => it.el)) : null;
    MINI.liste.classList.remove('tri');
    (GM.enfants || []).forEach(e => { e.el.style.transform = ''; });
    (GM.bloc || []).forEach(P => { const i = MINI.items.get(P.cle); if (i) i.el.classList.remove('en-glisse'); });
    document.body.classList.remove('glisse-page');
    GM = null;
    return avant;
  }
  GM = null;
}
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !S || GM || GP) return;
  const el = e.target.closest && e.target.closest('#minis .mini');
  const it = el && MINI.items.get(el.dataset.cle);
  if (!it) return;
  e.preventDefault();                                                  // pas de sélection de texte en tirant
  GM = {P: it.P, el, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, actif: false};
});
document.addEventListener('pointermove', e => {
  if (!GM || e.pointerId !== GM.id) return;
  GM.x = e.clientX; GM.y = e.clientY;
  if (!GM.actif && Math.hypot(GM.x - GM.x0, GM.y - GM.y0) > 5) commencerGlisseMini();   // un simple clic ne déplace rien
});
document.addEventListener('pointerup', e => {
  if (!GM || e.pointerId !== GM.id) return;
  const {P, el, actif, cible: c} = GM;
  const avant = finirGlisseMini(true);
  if (!actif) { el.focus({preventScroll: true}); allerMini(P); return; }
  if (c) {
    MINI.vers = P.cle;                                                 // la colonne ne défile pas seule pendant la mise à jour
    deplacer(P, c.P, c.apres);
    changer();
  }
  glisserVers(avant, 240);                                             // sans place : la miniature revient à la sienne
  if (c) poserMini(P);
});
document.addEventListener('pointercancel', e => { if (GM && e.pointerId === GM.id) glisserVers(finirGlisseMini(true), 240); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && GM && GM.actif) { e.preventDefault(); glisserVers(finirGlisseMini(true), 240); message('Déplacement annulé.', false, 1800); return; }
  const el = e.target.closest && e.target.closest('#minis .mini');
  const it = el && MINI.items.get(el.dataset.cle);
  if (!it) return;
  if ((e.key === 'Enter' || e.key === ' ') && !e.altKey) { e.preventDefault(); allerMini(it.P); return; }
  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const vis = ordre().filter(P => P.visible && MINI.items.has(P.cle)), bloc = blocDe(it.P, vis);   // le voisin dans la colonne
  const voisin = e.key === 'ArrowUp' ? vis[vis.indexOf(bloc[0]) - 1] : vis[vis.indexOf(bloc[bloc.length - 1]) + 1];
  if (!voisin) return;
  deplacer(it.P, voisin, e.key === 'ArrowDown');
  changer();
  const n = MINI.items.get(it.P.cle);
  if (n) n.el.focus({preventScroll: false});
  poserMini(it.P);
});
document.addEventListener('click', e => {
  if (!e.target.closest || !e.target.closest('[data-minis-bascule]')) return;
  fermerMinis(!$('#vue-propal').classList.contains('minis-fermees'));
});

/* ---------- propositions tirées des fiches produits (03/12/2026) ---------- */
// Demande d'Ilian : « quand on note un service ou un truc qu'on vend, quand je commence à noter, ça me propose un produit
// issu d'une fiche produit (seulement dans les endroits style un seul partenaire, notre solution etc.), mais on peut
// valider sans sélectionner l'un des produits ». Zones concernées, dans la propal courte : le nom et les équipements de
// « Notre solution », les lignes de « Notre offre » et les services de la colonne Green Cube du comparatif (pas les
// prestataires actuels du client). Rien n'est choisi d'avance : Entrée garde le texte tapé.
const PROPOSE = new Set(['[Nom de la solution]', '[Équipement]', '[Service]', '[Matériel, installation, câblage, paramétrage]', '[Télésurveillance, licences, forfaits…]']);
const simple = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const motsDe = t => simple(t).split(/[^a-z0-9+]+/).filter(Boolean);
const PROD_FICHES = (() => {
  const vus = new Set(), L = [];
  for (const s of FICHES ? FICHES.slides : []) {
    const d = s.data || {};
    if (!d.produit || !d.nom || vus.has(d.nom)) continue;
    vus.add(d.nom);
    L.push({nom: d.nom, famille: (d.famille || '').replace(' : ', ', '), mots: motsDe(d.nom), motsF: motsDe(d.famille || '')});
  }
  return L;
})();
let SUGG = null;
const proposable = u => !!u && !!u._page && u._page.src.cle === 'courte' && PROPOSE.has(u._phTexte);
// Chaque mot tapé doit commencer un mot du nom ou de la famille ; le nom passe avant la famille.
function chercherProduits(q) {
  const mots = motsDe(q), res = [];
  if (!mots.length) return res;
  for (const p of PROD_FICHES) {
    let s = 0;
    for (const m of mots) {
      const i = p.mots.findIndex(w => w.startsWith(m));
      if (i >= 0) s += i === 0 ? 4 : 2;
      else if (p.motsF.some(w => w.startsWith(m))) s += 1;
      else { s = -1; break; }
    }
    if (s >= 0) res.push([s, p]);
  }
  return res.sort((a, b) => b[0] - a[0] || a[1].nom.localeCompare(b[1].nom, 'fr')).slice(0, 6).map(x => x[1]);
}
// Le morceau en cours : ce qui suit la dernière virgule (« Installation, caméra » propose des caméras).
function morceau(t) {
  t = t.replace(/\s+$/, '');                                            // le navigateur laisse un retour à la ligne en fin de zone
  const j = Math.max(t.lastIndexOf(','), t.lastIndexOf('\n'));           // une virgule ou un retour à la ligne commence un autre produit
  return {avant: j < 0 ? '' : t[j] === '\n' ? t.slice(0, j + 1) : t.slice(0, j + 1).trimEnd() + ' ', q: t.slice(j + 1).trim()};
}
// Un produit tient-il dans l'emplacement ? On l'essaie le temps d'une mesure, puis on remet le texte et le curseur.
function tient(u, texte) {
  const t0 = u.textContent, sel = getSelection();
  let off = null;                                                        // position du curseur dans tout le texte (plusieurs nœuds possibles)
  if (sel.anchorNode && u.contains(sel.anchorNode)) { const r0 = document.createRange(); r0.setStart(u, 0); r0.setEnd(sel.anchorNode, sel.anchorOffset); off = r0.toString().length; }
  u.textContent = texte;
  const x = exces(u);
  u.textContent = t0;
  if (off != null && u.firstChild) { const r = document.createRange(); r.setStart(u.firstChild, Math.min(off, u.firstChild.length)); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); }
  else if (off != null) caretFin(u);
  return !(x > 0.5 && x > (u._exces || 0) + 0.5);
}
function proposer(u) {
  const t = u.textContent, {avant, q} = morceau(t);
  const items = q && t.trim() !== u._phTexte && t !== u._choisi ? chercherProduits(q) : [];
  // Rien à proposer, ou le texte est déjà ce produit : la liste se ferme.
  if (!items.length || (items.length === 1 && simple(items[0].nom) === simple(q))) { fermerSugg(); return; }
  const ok = items.map(p => tient(u, avant + p.nom));
  if (!SUGG || SUGG.u !== u) {
    fermerSugg();
    const el = document.createElement('div');
    el.className = 'sugg'; el.id = 'sugg-produits'; el.setAttribute('role', 'listbox'); el.setAttribute('aria-label', 'Produits des fiches');
    document.body.append(el);
    SUGG = {u, el};
    u.setAttribute('aria-autocomplete', 'list'); u.setAttribute('aria-controls', 'sugg-produits'); u.setAttribute('aria-expanded', 'true');
  }
  Object.assign(SUGG, {items, ok, avant, i: -1});
  SUGG.el.innerHTML = '<div class="sugg-t">Produits des fiches</div>'
    + items.map((p, i) => `<div class="sugg-o" role="option" id="sugg-o${i}" data-sugg="${i}" aria-selected="false"${ok[i] ? '' : ' aria-disabled="true"'}><b>${esc(p.nom)}</b><i>${esc(p.famille)}${ok[i] ? '' : ' · trop long pour cet emplacement'}</i></div>`).join('')
    + '<div class="sugg-pied">Choisissez un produit, ou continuez à écrire votre propre texte.</div>';
  u.removeAttribute('aria-activedescendant');
  placerSugg();
}
function placerSugg() {
  if (!SUGG) return;
  const r = SUGG.u.getBoundingClientRect(), m = SUGG.el;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = (r.bottom + 6 + m.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - m.offsetHeight - 6) : r.bottom + 6) + 'px';
}
function marquerSugg(i) {
  SUGG.i = i;
  SUGG.el.querySelectorAll('.sugg-o').forEach((o, j) => o.setAttribute('aria-selected', String(j === i)));
  if (i >= 0) SUGG.u.setAttribute('aria-activedescendant', 'sugg-o' + i); else SUGG.u.removeAttribute('aria-activedescendant');
}
function choisirSugg(i) {
  if (!SUGG || !SUGG.ok[i]) return;
  const {u, avant, items} = SUGG;
  fermerSugg();
  u.textContent = avant + items[i].nom;
  u._choisi = u.textContent;                                           // la liste ne se rouvre pas sur le produit choisi
  caretFin(u);
  u.dispatchEvent(new Event('input', {bubbles: true}));               // enregistré comme une saisie
}
function fermerSugg() {
  if (!SUGG) return;
  SUGG.el.remove();
  ['aria-expanded', 'aria-controls', 'aria-activedescendant'].forEach(a => SUGG.u.removeAttribute(a));
  SUGG = null;
}
document.addEventListener('input', e => { const u = e.target; if (u.matches && u.matches('.slide .champ[data-u]') && proposable(u) && document.activeElement === u) proposer(u); });
document.addEventListener('focusout', e => { if (SUGG && e.target === SUGG.u) fermerSugg(); });
addEventListener('scroll', e => { if (SUGG && !SUGG.el.contains(e.target)) placerSugg(); }, true);
addEventListener('resize', () => placerSugg());
// Clavier, avant le traitement habituel des zones (Entrée valide, Échap annule) : flèches pour choisir, Entrée sur un
// produit le prend, Entrée sans produit choisi valide le texte tapé, Échap ferme seulement la liste.
document.addEventListener('keydown', e => {
  if (!SUGG || e.target !== SUGG.u) return;
  const n = SUGG.items.length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); e.stopPropagation();
    let i = SUGG.i;
    for (let k = 0; k <= n; k++) { i = e.key === 'ArrowDown' ? (i + 1 > n - 1 ? -1 : i + 1) : (i - 1 < -1 ? n - 1 : i - 1); if (i < 0 || SUGG.ok[i]) break; }
    marquerSugg(i);
  } else if (e.key === 'Enter' && SUGG.i >= 0) { e.preventDefault(); e.stopPropagation(); choisirSugg(SUGG.i); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermerSugg(); }
  else if (e.key === 'Tab' || e.key === 'Enter') fermerSugg();
}, true);
document.addEventListener('pointerdown', e => {
  const o = SUGG && e.target.closest && e.target.closest('.sugg-o');
  if (SUGG && e.target.closest && e.target.closest('.sugg')) e.preventDefault();   // la zone garde le curseur
  if (o) choisirSugg(+o.dataset.sugg);
});
document.addEventListener('pointerover', e => { const o = SUGG && e.target.closest && e.target.closest('.sugg-o'); if (o && SUGG.ok[+o.dataset.sugg]) marquerSugg(+o.dataset.sugg); });

/* ---------- démarrage ---------- */
construire();
construirePanneau();
fermerPanneau(!!STOCK.lire(K_PANNEAU), false);
construireMinis();
const derniere = STOCK.lire(K_DERNIERE);
const p = derniere && STOCK.lire(kPropal(derniere));
if (p) ouvrir(p); else montrer('bibliotheque');
// Profils (04/12/2026) : assets/comptes.js affiche les messages du site et prévient quand on se connecte ou se déconnecte.
window.gcMessage = message;
majCompte();
window.addEventListener('compte-change', () => { majCompte(); if (S) apresOuverture(); if ($('#vue-bibliotheque').classList.contains('active')) rendreBibliotheque(); });
// En quittant le site : ce qui n'est pas encore en ligne part tout de suite.
addEventListener('pagehide', () => { if (LIEN && S && minuteurEnLigne) { envoyerDifferences(); enregistrerEnLigne(); } });
})();
