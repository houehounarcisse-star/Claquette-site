/*
 * Claquette : règles communes à la page et au moteur de montage.
 * Aucune dépendance. Le code est pur : mêmes entrées, mêmes durées, côté navigateur comme côté serveur.
 */
(function (root) {
  'use strict';

  const FPS = 30;
  const MIN_CLIP = 0.5;      // secondes : en dessous, le clip est ignoré
  const MAX_CLIPS = 12;
  const INTRO_DUR = 3;
  const MAX_TEXTE = 80;
  const MAX_LIGNES_GENERIQUE = 40;

  const fa = x => Math.round(x * FPS) / FPS;                // aligne une durée sur la grille d'images
  const faBas = x => Math.floor(x * FPS + 1e-6) / FPS;
  const r2 = n => Math.round(n * 100) / 100;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* Les filtres de couleur vivent ici, côté serveur : le plan envoyé par le site ne contient qu'une clé de style. */
  const STYLES = {
    comedie: {
      nom: 'Comédie', desc: 'Rythme vif, coupes nettes, couleurs éclatantes.',
      trans: 'slideleft', transLabel: 'glissement', dur: 0.3,
      filtre: 'eq=saturation=1.25:contrast=1.05', filtreLabel: 'couleurs vives',
      accent: '0xF2B705', fond: '0x14110A'
    },
    drame: {
      nom: 'Drame', desc: 'Fondus lents, tons froids, ambiance de cinéma.',
      trans: 'fade', transLabel: 'fondu', dur: 1,
      filtre: 'eq=saturation=0.8:contrast=1.1,colorbalance=rs=-0.05:bs=0.08,vignette=PI/5', filtreLabel: 'tons froids',
      accent: '0xB9C6D8', fond: '0x0B1220'
    },
    souvenir: {
      nom: 'Souvenir', desc: 'Fondus doux et tons chauds, comme un film de famille.',
      trans: 'dissolve', transLabel: 'fondu enchaîné', dur: 1.2,
      filtre: 'colorbalance=rs=0.08:bs=-0.08,eq=saturation=1.05,vignette=PI/6', filtreLabel: 'tons chauds',
      accent: '0xE3B07A', fond: '0x1A120B'
    },
    clip: {
      nom: 'Clip', desc: 'Enchaînements rapides avec zoom, pour la musique.',
      trans: 'zoomin', transLabel: 'zoom', dur: 0.25,
      filtre: 'eq=saturation=1.3:contrast=1.1', filtreLabel: 'contraste marqué',
      accent: '0xFF4D6D', fond: '0x0A0A0F'
    }
  };

  const FORMATS = {
    '16:9': { nom: 'Cinéma', d: { '720p': [1280, 720], '1080p': [1920, 1080] } },
    '9:16': { nom: 'Téléphone', d: { '720p': [720, 1280], '1080p': [1080, 1920] } },
    '1:1': { nom: 'Carré', d: { '720p': [720, 720], '1080p': [1080, 1080] } }
  };
  const QUALITES = { '720p': 'Standard · 720p', '1080p': 'Haute · 1080p' };
  const CADRAGES = { flou: 'Fond flouté', recadrer: 'Recadrer', bandes: 'Bandes noires' };
  const MUSIQUES = { aucune: 'Aucune', douce: 'Douce', rythmee: 'Rythmée', suspense: 'Suspense', perso: 'Ma propre musique' };

  const dims = (ratio, q) => (FORMATS[ratio] || FORMATS['16:9']).d[q] || (FORMATS[ratio] || FORMATS['16:9']).d['720p'];

  const nettoyer = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || MAX_TEXTE);

  /* Lignes du générique : réalisé par, puis les noms. */
  function creditsLines(author, credits) {
    const L = [];
    const a = nettoyer(author);
    const noms = (Array.isArray(credits) ? credits : String(credits || '').split('\n')).map(x => nettoyer(x)).filter(Boolean).slice(0, MAX_LIGNES_GENERIQUE);
    if (a) { L.push({ role: 'label', text: 'RÉALISÉ PAR' }); L.push({ role: 'auteur', text: a }); }
    if (noms.length) { L.push({ role: 'label', text: 'AVEC' }); noms.forEach(n => L.push({ role: 'nom', text: n })); }
    return L;
  }

  /* Mise en page du générique défilant, en pixels, pour une hauteur d'image donnée. */
  function creditsLayout(lines, H) {
    if (!lines.length) return { items: [], total: 0, speed: 0, dur: 0 };
    const fsOf = { auteur: Math.round(H * 0.062), label: Math.round(H * 0.03), nom: Math.round(H * 0.042) };
    let off = 0;
    const items = lines.map((l, i) => {
      if (l.role === 'label' && i > 0) off += H * 0.08;
      const it = { text: l.text, role: l.role, fs: fsOf[l.role], off: Math.round(off) };
      off += it.fs + H * (l.role === 'label' ? 0.025 : l.role === 'auteur' ? 0.02 : 0.018);
      return it;
    });
    const speed = r2(H * 0.115);
    const dur = fa(Math.max(6, (H + off) / speed + 1));
    return { items, total: Math.round(off), speed, dur };
  }

  /* Durée de chaque transition : jamais plus de la moitié du plus court des deux plans voisins. */
  function transitionEntre(a, b, style) {
    let T, type;
    if (a.kind === 'intro') { T = 0.8; type = 'fade'; }
    else if (b.kind === 'outro') { T = 1; type = 'fadeblack'; }
    else { T = style.dur; type = style.trans; }
    const t = faBas(Math.min(T, Math.min(a.len, b.len) / 2 - 0.05));
    return { t: Math.max(t, 0.1), type };
  }

  /*
   * Chronologie exacte du film.
   * spec : { lens: [durée de chaque clip], intro: bool, outroDur: nombre (0 = pas de générique), style: clé }
   */
  function timeline(spec) {
    const style = STYLES[spec.style] || STYLES.comedie;
    const segs = [];
    if (spec.intro) segs.push({ kind: 'intro', len: fa(INTRO_DUR) });
    spec.lens.forEach((len, i) => segs.push({ kind: 'clip', len: fa(len), idx: i }));
    if (spec.outroDur > 0) segs.push({ kind: 'outro', len: fa(spec.outroDur) });
    const trans = [];
    let cur = segs.length ? segs[0].len : 0;
    for (let k = 1; k < segs.length; k++) {
      const tr = transitionEntre(segs[k - 1], segs[k], style);
      tr.offset = Math.round((cur - tr.t) * 1e5) / 1e5;
      trans.push(tr);
      cur = cur + segs[k].len - tr.t;
    }
    return { segs, trans, total: fa(cur) };
  }

  /* Clips exploitables côté page : durée connue et au moins MIN_CLIP secondes conservées. */
  function clipsUtiles(clips) {
    return clips
      .filter(c => c.duration > 0)
      .map(c => {
        const start = clamp(c.start, 0, c.duration);
        const end = clamp(c.end, 0, c.duration);
        return { src: c, start, end, len: fa(end - start) };
      })
      .filter(c => c.end - c.start >= MIN_CLIP);
  }

  /* Calcul de la page : mêmes règles que le moteur, donc la même durée affichée et produite. */
  function compute(state) {
    const st = STYLES[state.style];
    const [W, H] = dims(state.format, state.quality);
    const util = clipsUtiles(state.clips);
    const lines = creditsLines(state.author, state.credits);
    const lay = creditsLayout(lines, H);
    const intro = nettoyer(state.title).length > 0;
    const tl = timeline({ lens: util.map(c => c.len), intro: intro && util.length > 0, outroDur: util.length ? lay.dur : 0, style: state.style });
    return { st, util, n: util.length, W, H, tl, lay, lines, intro, total: util.length ? tl.total : 0 };
  }

  function makePlan(state) {
    const c = compute(state);
    const m = state.music;
    return {
      titre: nettoyer(state.title) || null,
      realise_par: nettoyer(state.author) || null,
      generique: c.lines.filter(l => l.role === 'nom').map(l => l.text),
      format: { ratio: state.format, qualite: state.quality, largeur: c.W, hauteur: c.H },
      style: state.style,
      cadrage: state.framing,
      bandes_cinema: !!state.bars && state.format === '16:9',
      musique: { type: m, fichier: m === 'perso' ? (state.musicName || null) : null },
      baisse_sous_voix: !!state.duck,
      clips: c.util.map(x => ({ fichier: x.src.name, debut_s: r2(x.start), fin_s: r2(x.end) })),
      duree_estimee_s: r2(c.total)
    };
  }

  /* Étapes du moteur, en français, pour l'écran « Détails techniques ». */
  function describeSteps(state) {
    const c = compute(state);
    const f = FORMATS[state.format];
    const steps = [];
    steps.push('Lire chaque vidéo : durée, orientation, format HDR, présence du son.');
    steps.push('Préparer chaque clip en ' + c.W + '×' + c.H + ', ' + FPS + ' images par seconde, son stéréo 48 kHz. Cadrage : ' + CADRAGES[state.framing].toLowerCase() + '.');
    steps.push('Équilibrer le volume de chaque clip à environ −16 LUFS, avec un plafond de crête.');
    steps.push('Appliquer le style ' + c.st.nom + ' : ' + c.st.filtreLabel + (state.bars && state.format === '16:9' ? ', bandes de cinéma 2,39:1' : '') + '.');
    if (c.intro) steps.push('Créer la carte de titre (' + INTRO_DUR + ' s).');
    if (c.lines.length) steps.push('Créer le générique défilant (' + r2(c.lay.dur) + ' s).');
    steps.push('Assembler avec la transition « ' + c.st.transLabel + ' » (' + String(r2(c.st.dur)).replace('.', ',') + ' s) entre les plans.');
    if (state.music !== 'aucune') steps.push('Mixer la musique ' + (state.duck ? 'avec baisse automatique sous les voix' : 'à volume constant') + ', fondu d’entrée et de sortie.');
    steps.push('Normaliser le son final à −16 LUFS en deux passes (norme de diffusion en ligne).');
    steps.push('Exporter en MP4 H.264 + AAC, ' + QUALITES[state.quality].toLowerCase() + ', prêt pour WhatsApp, YouTube et TikTok.');
    return steps;
  }

  const Core = { FPS, MIN_CLIP, MAX_CLIPS, INTRO_DUR, MAX_TEXTE, MAX_LIGNES_GENERIQUE, STYLES, FORMATS, QUALITES, CADRAGES, MUSIQUES, fa, faBas, r2, clamp, dims, nettoyer, creditsLines, creditsLayout, transitionEntre, timeline, clipsUtiles, compute, makePlan, describeSteps };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
  else root.Core = Core;
})(typeof globalThis !== 'undefined' ? globalThis : this);
