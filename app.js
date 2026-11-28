/* Claquette : éditeur. Les règles de durée viennent de core.js, identiques à celles du serveur. */
(function () {
'use strict';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const Core = window.Core;
const API = String((window.CLAQUETTE && window.CLAQUETTE.api) || '').replace(/\/+$/, '');
const MAX_CLIPS = Core.MAX_CLIPS, MIN = Core.MIN_CLIP;
const el = (tag, attrs, ...kids) => {
  const n = document.createElement(tag);
  for (const k in (attrs || {})) {
    if (k === 'class') n.className = attrs[k]; else if (k === 'text') n.textContent = attrs[k];
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]); else n.setAttribute(k, attrs[k]);
  }
  kids.flat().forEach(c => c != null && n.append(c));
  return n;
};
const fmt = t => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + String(s).padStart(2, '0'); };
const sec = t => (Math.round(t * 10) / 10).toString().replace('.', ',') + ' s';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const safe = (fn, d) => { try { return fn(); } catch (e) { return d; } };

/* ------------------------------------------------------------ état */
const S = {
  title: '', author: '', credits: '', style: 'souvenir', format: '9:16', quality: '720p', framing: 'flou', bars: false,
  music: 'douce', duck: true, files: new Map(), clips: [], sel: null, seq: 0, cid: 0
};
const MUSICS = [['aucune', 'Aucune', ''], ['douce', 'Douce', 'calme'], ['rythmee', 'Rythmée', 'dynamique'], ['suspense', 'Suspense', 'tension']];
const FRAME_HINT = { flou: 'La vidéo est entière, le fond est une version floutée.', recadrer: 'La vidéo remplit l’écran, les bords sont coupés.', bandes: 'La vidéo est entière, avec des bandes noires.' };
const CSS_FILTER = { comedie: 'saturate(1.25) contrast(1.05)', drame: 'saturate(.8) contrast(1.1) hue-rotate(8deg)', souvenir: 'sepia(.22) saturate(1.05)', clip: 'saturate(1.3) contrast(1.1)' };
const hex = h => '#' + String(h).replace(/^0x/i, '');

function coreState() {
  return {
    title: S.title, author: S.author, credits: S.credits, style: S.style, format: S.format, quality: S.quality,
    framing: S.framing, bars: S.bars, music: S.music, duck: S.duck,
    clips: S.clips.map(c => { const f = S.files.get(c.fid); return { cid: c.id, name: f.nom, start: c.start, end: c.end, duration: f.duration }; })
  };
}
const calc = () => Core.compute(coreState());
const clipById = id => S.clips.find(c => c.id === id);
const fileOf = c => S.files.get(c.fid);

/* ------------------------------------------------------------ messages */
function toast(msg) {
  const t = el('div', { class: 'toast', text: msg }); $('#toasts').append(t);
  setTimeout(() => t.remove(), 4200);
}

/* ------------------------------------------------------------ thème */
(function theme() {
  const root = document.documentElement;
  const saved = safe(() => localStorage.getItem('claquette-theme'));
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  $('#themeBtn').onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : !matchMedia('(prefers-color-scheme: light)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    safe(() => localStorage.setItem('claquette-theme', root.dataset.theme));
  };
})();

/* ------------------------------------------------------------ onglets */
const app = $('#app');
function go(tab) {
  app.dataset.tab = tab;
  if (tab !== 'media') app.dataset.rtab = tab;
  $$('.tabbar [data-go]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.go === tab)));
  $$('.itabs [data-go]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.go === app.dataset.rtab)));
}
$$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
go('media');

/* ------------------------------------------------------------ import des vidéos */
const dropEl = $('#drop'), fileIn = $('#file');
dropEl.addEventListener('click', () => fileIn.click());
dropEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileIn.click(); } });
fileIn.addEventListener('change', () => { addFiles([...fileIn.files]); fileIn.value = ''; });
['dragenter', 'dragover'].forEach(ev => document.addEventListener(ev, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); dropEl.classList.add('over'); } }));
['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => { if (ev === 'drop') { e.preventDefault(); addFiles([...e.dataTransfer.files]); } dropEl.classList.remove('over'); }));

function probe(url) {
  return new Promise(res => {
    const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.playsInline = true;
    const done = r => { v.removeAttribute('src'); v.load(); res(r); };
    const to = setTimeout(() => done(null), 15000);
    v.onloadedmetadata = () => { clearTimeout(to); done(isFinite(v.duration) && v.duration > 0 ? { duration: v.duration, w: v.videoWidth, h: v.videoHeight } : null); };
    v.onerror = () => { clearTimeout(to); done(null); };
    v.src = url;
  });
}
function thumbs(url, duration, n) {
  return new Promise(res => {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
    const out = []; let i = 0;
    const c = document.createElement('canvas');
    const stop = () => { v.removeAttribute('src'); v.load(); res(out); };
    const to = setTimeout(stop, 20000);
    const next = () => {
      if (i >= n) { clearTimeout(to); return stop(); }
      v.currentTime = Math.min(duration - 0.05, duration * (i + 0.5) / n);
    };
    v.onloadeddata = next;
    v.onseeked = () => {
      try {
        const h = 96, w = Math.max(16, Math.round(h * (v.videoWidth / v.videoHeight || 1.78)));
        c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h);
        out.push(c.toDataURL('image/jpeg', .6));
      } catch (e) { clearTimeout(to); return stop(); }
      i++; next();
    };
    v.onerror = () => { clearTimeout(to); stop(); };
    v.src = url;
  });
}
const VIDEO_RE = /\.(mp4|mov|m4v|webm|mkv|3gp|avi)$/i;
async function addFiles(list) {
  const vids = list.filter(f => (f.type || '').startsWith('video/') || VIDEO_RE.test(f.name));
  if (list.length > vids.length) toast('Seules les vidéos sont acceptées.');
  for (const f of vids) {
    if (S.clips.length >= MAX_CLIPS) { toast('Maximum ' + MAX_CLIPS + ' clips dans un film.'); break; }
    const url = URL.createObjectURL(f);
    const m = await probe(url);
    if (!m) { URL.revokeObjectURL(url); toast('« ' + f.name + ' » ne peut pas être lue par ce navigateur. Essayez une vidéo MP4 (H.264).'); continue; }
    const fid = 'f' + (++S.seq);
    const rec = { id: fid, file: f, url, label: f.name.replace(/\.[^.]+$/, ''), duration: m.duration, w: m.w, h: m.h, nom: 'clip' + S.seq, thumbs: [] };
    S.files.set(fid, rec);
    const c = { id: 'c' + (++S.cid), fid, start: 0, end: m.duration };
    S.clips.push(c); S.sel = c.id;
    renderAll(); seekToClip(c.id, 0);
    thumbs(url, m.duration, 8).then(t => { rec.thumbs = t; renderMedia(); renderTimeline(); renderClipUI(); if (!P.playing) showAt(P.t); });
  }
  if (S.clips.length && app.dataset.tab === 'media' && matchMedia('(max-width:1000px)').matches) go('clip');
}

/* ------------------------------------------------------------ lecteur */
const P = { playing: false, t: 0, raf: 0, last: 0, segs: [], total: 0, cur: null, muted: false };
const vid = $('#vid'), screen = $('#screen'), card = $('#card');

function buildSegs() {
  const c = calc(); let acc = 0;
  P.segs = c.tl.segs.map(s => {
    const o = Object.assign({}, s, { at: acc });
    if (s.kind === 'clip') { const u = c.util[s.idx]; o.cid = u.src.cid; o.start = u.start; }
    acc += s.len; return o;
  });
  P.total = acc; P.calc = c;
  return c;
}
function segAt(t) { for (let i = P.segs.length - 1; i >= 0; i--) if (t >= P.segs[i].at - 1e-6) return P.segs[i]; return null; }

function showCard(kind, p, c) {
  const st = c.st; card.hidden = false;
  card.style.background = hex(st.fond); card.style.setProperty('--ac', hex(st.accent));
  card.replaceChildren();
  if (kind === 'intro') {
    card.append(el('div', {}, el('div', { class: 't', text: Core.nettoyer(S.title) }), el('div', { class: 'r' }),
      Core.nettoyer(S.author) ? el('div', { class: 'a', text: 'Un film de ' + Core.nettoyer(S.author) }) : null));
  } else {
    const roll = el('div', { class: 'roll' });
    c.lines.forEach(l => roll.append(el('div', { class: l.role === 'label' ? 'lab' : l.role === 'auteur' ? 'au' : 'nm', text: l.text })));
    card.append(roll);
    const H = screen.clientHeight, rh = roll.offsetHeight || 1;
    roll.style.transform = 'translateY(' + Math.round(H - p * (H + rh)) + 'px)';
  }
}
function showAt(t, opts) {
  opts = opts || {};
  if (!P.calc) buildSegs();
  const c = P.calc, seg = segAt(t);
  $('#empty').hidden = S.clips.length > 0;
  screen.dataset.frame = S.framing; screen.dataset.bars = (S.bars && S.format === '16:9') ? '1' : '0';
  vid.style.filter = CSS_FILTER[S.style] || '';
  if (!seg) { vid.removeAttribute('src'); card.hidden = true; $('#bgblur').style.backgroundImage = ''; return; }
  if (seg.kind !== 'clip') {
    vid.pause(); vid.style.visibility = 'hidden'; $('#bgblur').style.backgroundImage = '';
    P.cur = null; showCard(seg.kind, (t - seg.at) / seg.len, c);
  } else {
    card.hidden = true; vid.style.visibility = 'visible';
    const clip = clipById(seg.cid); if (!clip) return;
    const f = fileOf(clip), want = seg.start + (t - seg.at);
    $('#bgblur').style.backgroundImage = f.thumbs.length ? 'url(' + f.thumbs[Math.min(f.thumbs.length - 1, Math.floor(want / f.duration * f.thumbs.length))] + ')' : '';
    if (P.cur !== f.id) {
      P.cur = f.id; vid.src = f.url; vid.dataset.want = want;
      vid.onloadedmetadata = () => { vid.currentTime = parseFloat(vid.dataset.want) || 0; if (P.playing) vid.play().catch(() => {}); };
    } else if (!P.playing || Math.abs(vid.currentTime - want) > 0.4) {
      if (vid.readyState >= 1) vid.currentTime = want; else vid.dataset.want = want;
    }
    if (P.playing && vid.paused && vid.readyState >= 2) vid.play().catch(() => {});
  }
  if (!opts.playing) vid.pause();
}
function tick(now) {
  if (!P.playing) return;
  P.t = Math.min(P.total, P.t + (now - P.last) / 1000); P.last = now;
  if (P.t >= P.total - 0.02) { P.t = P.total; setPlaying(false); }
  showAt(P.t, { playing: P.playing }); updatePlayhead();
  if (P.playing) P.raf = requestAnimationFrame(tick);
}
function setPlaying(on) {
  if (on && !S.clips.length) return;
  if (on && P.t >= P.total - 0.05) P.t = 0;
  P.playing = on; vid.muted = P.muted;
  $('#playBtn').innerHTML = '<svg class="ic"><use href="#i-' + (on ? 'pause' : 'play') + '"/></svg>';
  $('#playBtn').setAttribute('aria-label', on ? 'Pause' : 'Lecture');
  cancelAnimationFrame(P.raf);
  if (on) { P.last = performance.now(); P.raf = requestAnimationFrame(tick); showAt(P.t, { playing: true }); }
  else vid.pause();
}
function seek(t) {
  P.t = clamp(t, 0, Math.max(0, P.total - 0.001));
  showAt(P.t, { playing: P.playing }); updatePlayhead();
}
function seekToClip(cid, off) {
  const seg = P.segs.find(s => s.cid === cid) || (buildSegs(), P.segs.find(s => s.cid === cid));
  if (seg) seek(seg.at + (off || 0));
}
$('#playBtn').onclick = () => setPlaying(!P.playing);
$('#toStart').onclick = () => { setPlaying(false); seek(0); };
$('#muteBtn').onclick = () => {
  P.muted = !P.muted; vid.muted = P.muted;
  $('#muteBtn').setAttribute('aria-pressed', String(P.muted));
  $('#muteBtn').setAttribute('aria-label', P.muted ? 'Remettre le son' : 'Couper le son');
  $('#muteBtn svg use').setAttribute('href', P.muted ? '#i-mute' : '#i-vol');
};
function fitScreen() {
  const box = $('#fit'), [W, H] = Core.dims(S.format, S.quality), r = W / H;
  const bw = box.clientWidth, bh = box.clientHeight; if (!bw || !bh) return;
  let w = bw, h = bw / r; if (h > bh) { h = bh; w = bh * r; }
  screen.style.width = Math.floor(w) + 'px'; screen.style.height = Math.floor(h) + 'px';
}
new ResizeObserver(fitScreen).observe($('#fit'));

/* ------------------------------------------------------------ liste des médias */
function renderMedia() {
  $('#count').textContent = S.clips.length + ' / ' + MAX_CLIPS;
  const ul = $('#medialist'); ul.replaceChildren();
  S.clips.forEach((c, i) => {
    const f = fileOf(c);
    ul.append(el('li', {}, el('button', { class: 'mitem', type: 'button', onclick: () => { select(c.id); go(matchMedia('(max-width:1000px)').matches ? 'clip' : app.dataset.rtab); } },
      el('span', { class: 'th', style: f.thumbs[0] ? 'background-image:url(' + f.thumbs[0] + ')' : '' }),
      el('span', {}, el('b', { text: f.label }), el('small', { text: (i + 1) + ' · ' + sec(c.end - c.start) })),
      null)));
  });
}

/* ------------------------------------------------------------ timeline */
const track = $('#track'), tlinner = $('#tlinner'), tlscroll = $('#tlscroll'), ruler = $('#ruler');
let geo = []; // { seg, left, width }
function zoomFactor() { return 1 + (+$('#zoom').value) / 100 * 7; }
function renderTimeline() {
  const c = buildSegs();
  track.replaceChildren(); ruler.replaceChildren(); geo = [];
  const avail = Math.max(280, tlscroll.clientWidth - 32 - 70);
  const pps = Math.max(8, avail / Math.max(10, P.total)) * zoomFactor();
  let x = 0;
  P.segs.forEach(seg => {
    const w = Math.max(seg.kind === 'clip' ? 56 : 64, Math.round(seg.len * pps));
    let node;
    if (seg.kind === 'clip') {
      const clip = clipById(seg.cid), f = fileOf(clip);
      node = el('button', { class: 'blk', type: 'button', 'aria-label': f.label + ', ' + sec(seg.len), 'aria-selected': String(S.sel === clip.id), style: 'width:' + w + 'px' },
        el('span', { class: 'frames' }, thumbSlice(f, clip, w).map(u => el('img', { src: u, alt: '' }))),
        el('span', { class: 'cap', text: f.label + ' · ' + sec(seg.len) }));
      node.dataset.cid = clip.id;
      node.addEventListener('click', e => { if (node._dragged) { node._dragged = false; return; } select(clip.id); seekToClip(clip.id, 0); });
      node.addEventListener('pointerdown', e => startDrag(e, node, clip));
    } else {
      node = el('div', { class: 'blk card', style: 'width:' + w + 'px', text: seg.kind === 'intro' ? 'Titre' : 'Générique' });
    }
    track.append(node);
    geo.push({ seg, left: x, width: w });
    ruler.append(el('span', { text: fmt(seg.at), style: 'left:' + x + 'px' }));
    x += w + 4;
  });
  if (S.clips.length < MAX_CLIPS) {
    track.append(el('button', { class: 'blk add', type: 'button', 'aria-label': 'Ajouter des vidéos', onclick: () => fileIn.click() }, svg('plus')));
    x += 68;
  }
  tlinner.style.width = Math.max(tlscroll.clientWidth, x + 32) + 'px';
  ruler.style.width = track.style.width = (x) + 'px';
  const mr = $('#musicRow'); mr.hidden = !(S.music !== 'aucune' && S.clips.length); mr.style.width = Math.max(0, x - 68) + 'px'; $('#musicLabel').textContent = 'Musique ' + String((MUSICS.find(m => m[0] === S.music) || [0, ''])[1]).toLowerCase() + (S.duck ? ' · baisse sous les voix' : '');
  updateTotals(c); updatePlayhead();
}
function svg(id) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'ic'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-' + id); s.append(u); return s; }
function thumbSlice(f, clip, w) {
  if (!f.thumbs.length) return [];
  const n = Math.max(1, Math.min(f.thumbs.length, Math.round(w / 56)));
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = clip.start + (clip.end - clip.start) * (i + .5) / n;
    out.push(f.thumbs[Math.min(f.thumbs.length - 1, Math.floor(t / f.duration * f.thumbs.length))]);
  }
  return out;
}
function xOfTime(t) {
  for (const g of geo) { if (t <= g.seg.at + g.seg.len + 1e-6 || g === geo[geo.length - 1]) return 16 + g.left + clamp((t - g.seg.at) / g.seg.len, 0, 1) * g.width; }
  return 16;
}
function timeOfX(px) {
  const x = px - 16; if (!geo.length) return 0;
  for (const g of geo) if (x <= g.left + g.width + 2) return g.seg.at + clamp((x - g.left) / g.width, 0, 1) * g.seg.len;
  return P.total;
}
function updatePlayhead() {
  const x = xOfTime(P.t);
  $('#playhead').style.transform = 'translateX(' + x + 'px)';
  $('#tNow').textContent = fmt(P.t);
  if (P.playing) { const l = tlscroll.scrollLeft, w = tlscroll.clientWidth; if (x > l + w - 40 || x < l) tlscroll.scrollLeft = Math.max(0, x - 80); }
}
function updateTotals(c) {
  c = c || calc();
  $('#total').textContent = fmt(c.total); $('#tAll').textContent = fmt(P.total);
  $('#exportBtn').disabled = !c.n; $('#exportBtn').title = c.n ? '' : 'Ajoutez une vidéo pour exporter';
  $('#tlSplit').disabled = !(S.sel && canSplit()); $('#tlDel').disabled = !S.sel;
}
ruler.addEventListener('pointerdown', e => {
  ruler.setPointerCapture(e.pointerId);
  const at = ev => { const r = tlinner.getBoundingClientRect(); setPlaying(false); seek(timeOfX(ev.clientX - r.left)); };
  at(e);
  const mv = ev => at(ev), up = () => { ruler.removeEventListener('pointermove', mv); ruler.removeEventListener('pointerup', up); };
  ruler.addEventListener('pointermove', mv); ruler.addEventListener('pointerup', up);
});
$('#zoom').addEventListener('input', renderTimeline);
new ResizeObserver(() => { if (S.clips.length) renderTimeline(); }).observe(tlscroll);

/* glisser pour réorganiser (souris) ; sur téléphone, boutons Reculer / Avancer */
function startDrag(e, node, clip) {
  if (e.pointerType !== 'mouse' || e.button !== 0) return;
  const x0 = e.clientX; let moving = false;
  const mv = ev => {
    if (!moving && Math.abs(ev.clientX - x0) > 6) { moving = true; node.classList.add('drag'); }
    if (moving) node.style.transform = 'translateX(' + (ev.clientX - x0) + 'px)';
  };
  const up = ev => {
    document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
    node.classList.remove('drag'); node.style.transform = '';
    if (!moving) return;
    node._dragged = true;
    const r = tlinner.getBoundingClientRect(), px = ev.clientX - r.left - 16;
    const order = geo.filter(g => g.seg.kind === 'clip');
    let to = order.findIndex(g => px < g.left + g.width / 2); if (to < 0) to = order.length;
    const from = S.clips.indexOf(clip); if (to > from) to--;
    moveClip(clip, to - from);
  };
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
}
function moveClip(clip, delta) {
  const i = S.clips.indexOf(clip), j = clamp(i + delta, 0, S.clips.length - 1);
  if (i === j) return;
  S.clips.splice(i, 1); S.clips.splice(j, 0, clip);
  renderAll(); seekToClip(clip.id, 0);
}

/* ------------------------------------------------------------ clip sélectionné */
function select(id) { S.sel = id; renderTimeline(); renderClipUI(); }
function canSplit() {
  const c = clipById(S.sel); if (!c || S.clips.length >= MAX_CLIPS) return false;
  const seg = P.segs.find(s => s.cid === c.id); if (!seg) return false;
  const p = c.start + (P.t - seg.at);
  return P.t >= seg.at && P.t <= seg.at + seg.len && p - c.start >= MIN && c.end - p >= MIN;
}
function renderClipUI() {
  const c = clipById(S.sel);
  $('#noclip').hidden = !!c; $('#clipui').hidden = !c;
  if (!c) return;
  const f = fileOf(c), i = S.clips.indexOf(c);
  $('#clipName').textContent = f.label; $('#clipLen').textContent = sec(c.end - c.start) + ' sur ' + sec(f.duration);
  const strip = $('#trimStrip'); strip.replaceChildren(...f.thumbs.map(u => el('img', { src: u, alt: '' })));
  const a = c.start / f.duration * 100, b = c.end / f.duration * 100;
  $('#shadeL').style.width = a + '%'; $('#shadeR').style.width = (100 - b) + '%';
  $('#hStart').style.left = a + '%'; $('#hEnd').style.left = b + '%';
  $('#hStart').setAttribute('aria-valuenow', c.start.toFixed(1)); $('#hEnd').setAttribute('aria-valuenow', c.end.toFixed(1));
  const ns = $('#nStart'), ne = $('#nEnd');
  if (document.activeElement !== ns) ns.value = (Math.round(c.start * 10) / 10);
  if (document.activeElement !== ne) ne.value = (Math.round(c.end * 10) / 10);
  ns.max = ne.max = f.duration.toFixed(1);
  $('#leftBtn').disabled = i === 0; $('#rightBtn').disabled = i === S.clips.length - 1;
  $('#splitBtn').disabled = !canSplit(); $('#dupBtn').disabled = S.clips.length >= MAX_CLIPS;
}
function setTrim(c, start, end, which) {
  const f = fileOf(c);
  if (which === 'start') start = clamp(start, 0, end - MIN); else end = clamp(end, start + MIN, f.duration);
  c.start = start; c.end = end;
  renderTimeline(); renderClipUI();
  const seg = P.segs.find(s => s.cid === c.id);
  if (seg) { setPlaying(false); seek(which === 'start' ? seg.at : seg.at + seg.len - 0.05); }
}
(function trimHandles() {
  const trim = $('#trim');
  const bind = (h, which) => h.addEventListener('pointerdown', e => {
    e.preventDefault(); h.setPointerCapture(e.pointerId);
    const c = clipById(S.sel); if (!c) return; const f = fileOf(c);
    const mv = ev => {
      const r = trim.getBoundingClientRect(), t = clamp((ev.clientX - r.left) / r.width, 0, 1) * f.duration;
      setTrim(c, which === 'start' ? t : c.start, which === 'end' ? t : c.end, which);
    };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
  });
  bind($('#hStart'), 'start'); bind($('#hEnd'), 'end');
  const key = (h, which) => h.addEventListener('keydown', e => {
    const d = e.key === 'ArrowLeft' ? -0.1 : e.key === 'ArrowRight' ? 0.1 : 0; if (!d) return;
    e.preventDefault(); const c = clipById(S.sel); if (!c) return;
    setTrim(c, c.start + (which === 'start' ? d : 0), c.end + (which === 'end' ? d : 0), which);
  });
  key($('#hStart'), 'start'); key($('#hEnd'), 'end');
  $('#nStart').addEventListener('change', e => { const c = clipById(S.sel); if (c && e.target.value !== '') setTrim(c, parseFloat(e.target.value) || 0, c.end, 'start'); });
  $('#nEnd').addEventListener('change', e => { const c = clipById(S.sel); if (c && e.target.value !== '') setTrim(c, c.start, parseFloat(e.target.value) || 0, 'end'); });
})();
function splitSel() {
  const c = clipById(S.sel); if (!c || !canSplit()) { toast('Placez la tête de lecture à l’intérieur du clip pour le diviser.'); return; }
  const seg = P.segs.find(s => s.cid === c.id), p = c.start + (P.t - seg.at);
  const n = { id: 'c' + (++S.cid), fid: c.fid, start: p, end: c.end }; c.end = p;
  S.clips.splice(S.clips.indexOf(c) + 1, 0, n); S.sel = n.id; renderAll(); seekToClip(n.id, 0);
}
function removeSel() {
  const c = clipById(S.sel); if (!c) return;
  const i = S.clips.indexOf(c); S.clips.splice(i, 1);
  if (!S.clips.some(x => x.fid === c.fid)) { const f = fileOf(c); URL.revokeObjectURL(f.url); S.files.delete(c.fid); if (P.cur === c.fid) { P.cur = null; vid.removeAttribute('src'); } }
  S.sel = S.clips.length ? S.clips[Math.min(i, S.clips.length - 1)].id : null;
  renderAll(); if (S.sel) seekToClip(S.sel, 0); else { setPlaying(false); seek(0); }
}
$('#splitBtn').onclick = $('#tlSplit').onclick = splitSel;
$('#delBtn').onclick = $('#tlDel').onclick = removeSel;
$('#dupBtn').onclick = () => { const c = clipById(S.sel); if (!c || S.clips.length >= MAX_CLIPS) return; const n = Object.assign({}, c, { id: 'c' + (++S.cid) }); S.clips.splice(S.clips.indexOf(c) + 1, 0, n); S.sel = n.id; renderAll(); seekToClip(n.id, 0); };
$('#leftBtn').onclick = () => { const c = clipById(S.sel); if (c) moveClip(c, -1); };
$('#rightBtn').onclick = () => { const c = clipById(S.sel); if (c) moveClip(c, 1); };
document.addEventListener('keydown', e => {
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.closest('dialog') || e.ctrlKey || e.metaKey) return;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPlaying(!P.playing); }
  else if (e.key === 's' || e.key === 'S') splitSel();
  else if (e.key === 'Delete' || e.key === 'Backspace') { if (S.sel) { e.preventDefault(); removeSel(); } }
});

/* ------------------------------------------------------------ réglages */
function radio(box, items, get, set, cls, build) {
  box.replaceChildren();
  items.forEach(([key, label, extra]) => {
    const b = el('button', { type: 'button', role: 'radio', class: cls || '', 'aria-checked': String(get() === key), onclick: () => { set(key); renderSettings(); renderAll(); } }, ...(build ? build(key, label, extra) : [label]));
    box.append(b);
  });
}
function renderSettings() {
  radio($('#styleCards'), Object.entries(Core.STYLES).map(([k, s]) => [k, s.nom, s]), () => S.style, v => S.style = v, 'scard', (k, label, s) => [
    el('span', { class: 'sw', style: 'background:' + hex(s.fond) }, el('i', { style: 'background:' + hex(s.accent) })),
    el('span', {}, el('b', { text: label }), el('small', { text: s.desc + ' Transition : ' + s.transLabel + '.' }))]);
  radio($('#formatSeg'), Object.entries(Core.FORMATS).map(([k, f]) => [k, f.nom]), () => S.format, v => S.format = v);
  radio($('#qualSeg'), Object.entries(Core.QUALITES).map(([k, n]) => [k, n]), () => S.quality, v => S.quality = v);
  radio($('#frameSeg'), Object.entries(Core.CADRAGES), () => S.framing, v => S.framing = v);
  $('#frameHint').textContent = FRAME_HINT[S.framing];
  $('#barsRow').style.display = S.format === '16:9' ? '' : 'none'; $('#barsIn').checked = S.bars;
  radio($('#musicList'), MUSICS, () => S.music, v => S.music = v, 'opt', (k, label, extra) => [label, extra ? el('small', { text: extra }) : null]);
  $('#duckIn').checked = S.duck;
}
function bindText(ids, key) {
  ids.forEach(id => $(id).addEventListener('input', e => { S[key] = e.target.value; ids.forEach(o => { if (o !== id && $(o) !== document.activeElement) $(o).value = S[key]; }); renderAll(); }));
}
bindText(['#titleTop', '#titleIn'], 'title'); bindText(['#authorIn'], 'author'); bindText(['#creditsIn'], 'credits');
$('#barsIn').onchange = e => { S.bars = e.target.checked; renderAll(); };
$('#duckIn').onchange = e => { S.duck = e.target.checked; renderTimeline(); };

function renderAll() {
  renderMedia(); renderTimeline(); renderClipUI(); fitScreen(); showAt(P.t, { playing: P.playing });
}

/* ------------------------------------------------------------ serveur : disponibilité */
const srv = $('#srv');
function setSrv(state, label) { srv.dataset.s = state; $('b', srv).textContent = label; srv.title = label; }
async function ping(timeout) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), timeout || 8000);
  try { const r = await fetch(API + '/sante', { signal: ctl.signal, cache: 'no-store' }); return r.ok; } catch (e) { return false; } finally { clearTimeout(to); }
}
let wakeLoop = 0;
async function watchServer() {
  const my = ++wakeLoop; setSrv('wait', 'Réveil du serveur…');
  for (let i = 0; i < 40 && my === wakeLoop; i++) {
    if (await ping(9000)) { setSrv('ok', 'Serveur prêt'); return true; }
    await new Promise(r => setTimeout(r, 2500));
  }
  if (my === wakeLoop) setSrv('off', 'Serveur injoignable');
  return false;
}
srv.addEventListener('click', () => { if (srv.dataset.s === 'off') watchServer(); });

/* ------------------------------------------------------------ export */
const dlg = $('#dlg'), dbody = $('#dbody');
let job = null;
const accessKey = 'claquette-acces';
function xhr(method, url, { body, headers, onprogress } = {}) {
  return new Promise((ok, ko) => {
    const x = new XMLHttpRequest(); x.open(method, url);
    Object.entries(headers || {}).forEach(([k, v]) => x.setRequestHeader(k, v));
    if (onprogress) x.upload.onprogress = onprogress;
    x.onload = () => { let j = null; try { j = JSON.parse(x.responseText); } catch (e) {} ok({ status: x.status, json: j }); };
    x.onerror = () => ko(new Error('RESEAU')); x.ontimeout = () => ko(new Error('RESEAU'));
    if (job) job.xhr = x;
    x.send(body);
  });
}
function openExport() {
  const c = calc(); if (!c.n) return;
  const needPw = safe(() => sessionStorage.getItem('claquette-needpw')) === '1';
  const pw = safe(() => sessionStorage.getItem(accessKey)) || '';
  const used = new Set(c.util.map(u => u.src.name)).size;
  const bytes = [...new Set(c.util.map(u => u.src.cid))].reduce((s, cid) => s + (fileOf(clipById(cid)).file.size || 0), 0);
  dbody.replaceChildren(
    el('dl', { class: 'facts' },
      el('dt', { text: 'Durée' }), el('dd', { text: fmt(c.total) + ' environ' }),
      el('dt', { text: 'Format' }), el('dd', { text: Core.FORMATS[S.format].nom + ' · ' + c.W + '×' + c.H }),
      el('dt', { text: 'Style' }), el('dd', { text: c.st.nom }),
      el('dt', { text: 'Vidéos' }), el('dd', { text: c.n + ' clip' + (c.n > 1 ? 's' : '') + ' · ' + used + ' fichier' + (used > 1 ? 's' : '') + ' à envoyer (' + Math.round(bytes / 1048576) + ' Mo)' })),
    el('label', { class: 'field', id: 'pwRow', style: needPw ? '' : 'display:none' }, 'Mot de passe d’accès', el('input', { type: 'password', id: 'pwIn', autocomplete: 'current-password', value: pw })),
    el('p', { class: 'hint', text: 'Le montage se fait sur le serveur et peut prendre quelques minutes. Gardez cette page ouverte.' }),
    el('button', { class: 'btn primary', id: 'goBtn', type: 'button', text: 'Lancer le montage', onclick: runExport }));
  dlg.showModal();
}
function stepUI(title, pct, left, right) {
  let box = $('#prog');
  if (!box) {
    dbody.replaceChildren(el('div', { class: 'stepline', id: 'prog' }, el('b', { id: 'pTitle' }), el('span', { id: 'pRight' })),
      el('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, el('i', { id: 'pBar' })),
      el('p', { class: 'hint', id: 'pHint' }),
      el('button', { class: 'btn', id: 'cancelBtn', type: 'button', text: 'Annuler', onclick: cancelExport }));
  }
  $('#pTitle').textContent = title; $('#pRight').textContent = right || ''; $('#pBar').style.width = Math.round(pct) + '%';
  $('#pBar').parentNode.setAttribute('aria-valuenow', Math.round(pct)); $('#pHint').textContent = left || '';
}
function showErr(msg, again) {
  dbody.replaceChildren(el('div', { class: 'err' }, el('b', { text: 'Le montage n’a pas abouti. ' }), msg),
    el('div', { class: 'drow' }, el('button', { class: 'btn', type: 'button', text: 'Fermer', onclick: () => dlg.close() }),
      el('button', { class: 'btn primary', type: 'button', text: 'Réessayer', onclick: openExport })));
}
async function cancelExport() {
  if (!job) { dlg.close(); return; }
  job.cancel = true; try { job.xhr && job.xhr.abort(); } catch (e) {}
  if (job.id) { try { await fetch(API + '/api/films/' + job.id + '/annuler', { method: 'POST', headers: { 'x-cle': job.key } }); } catch (e) {} }
  job = null; dlg.close();
}
dlg.addEventListener('cancel', e => { if (job) { e.preventDefault(); cancelExport(); } });
$('#dlgX').onclick = () => { if (job) cancelExport(); else dlg.close(); };
$('#exportBtn').onclick = openExport;

async function runExport() {
  const c = calc(), plan = Core.makePlan(coreState());
  const pw = ($('#pwIn') && $('#pwIn').value) || '';
  job = { cancel: false, id: null, key: null, xhr: null };
  const J = job, t0 = Date.now();
  const gone = () => J.cancel || job !== J;
  try {
    stepUI('Connexion au serveur', 3, 'Le serveur gratuit peut mettre une minute à se réveiller.');
    if (!(await ping(9000))) { if (!(await watchServer())) return showErr('Le serveur ne répond pas. Vérifiez votre connexion puis réessayez dans une minute.'); }
    setSrv('ok', 'Serveur prêt'); if (gone()) return;
    let r = await xhr('POST', API + '/api/films', { headers: { 'x-acces': pw } });
    if (r.status === 401) {
      safe(() => sessionStorage.setItem('claquette-needpw', '1')); job = null; openExport();
      const row = $('#pwRow'); row.style.display = ''; row.append(el('small', { class: 'hint', style: 'color:var(--rec)', text: pw ? 'Mot de passe incorrect.' : 'Un mot de passe est demandé.' }));
      return;
    }
    if (r.status === 429) return showErr('Trop d’essais. Réessayez dans quelques minutes.');
    if (r.status >= 400 || !r.json) return showErr((r.json && r.json.erreur) || 'Le serveur a refusé la demande.');
    safe(() => sessionStorage.setItem(accessKey, pw));
    J.id = r.json.id; J.key = r.json.cle;

    const names = [...new Set(plan.clips.map(x => x.fichier))];
    const byNom = new Map([...S.files.values()].map(f => [f.nom, f]));
    const total = names.reduce((s, n) => s + byNom.get(n).file.size, 0) || 1; let done = 0;
    for (let i = 0; i < names.length; i++) {
      const f = byNom.get(names[i]);
      stepUI('Envoi des vidéos', 5 + 40 * done / total, 'Vidéo ' + (i + 1) + ' sur ' + names.length + ' : ' + f.label, '');
      const rr = await xhr('PUT', API + '/api/films/' + J.id + '/videos?nom=' + encodeURIComponent(f.nom), {
        body: f.file, headers: { 'x-cle': J.key },
        onprogress: e => { if (e.lengthComputable) stepUI('Envoi des vidéos', 5 + 40 * (done + e.loaded) / total, 'Vidéo ' + (i + 1) + ' sur ' + names.length + ' : ' + f.label, Math.round(e.loaded / e.total * 100) + ' %'); }
      });
      if (gone()) return;
      if (rr.status !== 201) return showErr((rr.json && rr.json.erreur) || 'L’envoi d’une vidéo a échoué.');
      done += f.file.size;
    }
    stepUI('Démarrage du montage', 46, '');
    const m = await xhr('POST', API + '/api/films/' + J.id + '/montage', { body: JSON.stringify(plan), headers: { 'x-cle': J.key, 'content-type': 'application/json' } });
    if (gone()) return;
    if (m.status >= 400) return showErr((m.json && m.json.erreur) || 'Le plan de montage a été refusé.');
    for (;;) {
      await new Promise(r => setTimeout(r, 1500)); if (gone()) return;
      let s; try { const rs = await fetch(API + '/api/films/' + J.id, { headers: { 'x-cle': J.key }, cache: 'no-store' }); if (rs.status === 404) return showErr('Le serveur a redémarré pendant le montage. Réessayez avec des vidéos plus courtes.'); s = await rs.json(); } catch (e) { continue; }
      const el_ = Math.round((Date.now() - t0) / 1000);
      if (s.etat === 'attente') stepUI('En attente de montage', 48, 'Position dans la file : ' + s.position, fmt(el_));
      else if (s.etat === 'montage') stepUI('Montage en cours', 48 + s.pct * 0.52, s.etape, s.pct + ' % · ' + fmt(el_));
      else if (s.etat === 'termine') { job = null; return showDone(J, s); }
      else return showErr((s.erreur && s.erreur.message) || 'Le serveur a rencontré un problème.');
    }
  } catch (e) {
    if (gone()) return;
    showErr(e && e.message === 'RESEAU' ? 'La connexion a été interrompue. Vérifiez votre réseau puis réessayez.' : 'Une erreur inattendue est survenue.');
  }
}
function showDone(J, s) {
  const url = API + '/api/films/' + J.id + '/film?cle=' + encodeURIComponent(J.key);
  const r = s.resultat || {};
  dbody.replaceChildren(
    el('div', { class: 'result' }, el('video', { src: url, controls: '', playsinline: '' })),
    el('p', { class: 'hint', text: fmt(r.duree_s) + ' · ' + r.largeur + '×' + r.hauteur + ' · ' + Math.round((r.taille_octets || 0) / 1048576 * 10) / 10 + ' Mo. Le film reste sur le serveur 24 h : téléchargez-le maintenant.' }),
    ...((r.avertissements || []).map(a => el('p', { class: 'hint', text: a }))),
    el('div', { class: 'drow' },
      el('a', { class: 'btn primary', href: url + '&telecharger=1', text: 'Télécharger le film' }),
      el('button', { class: 'btn', type: 'button', text: 'Modifier le film', onclick: () => dlg.close() })));
}

/* ------------------------------------------------------------ démarrage */
renderSettings(); renderAll(); watchServer();
window.addEventListener('beforeunload', e => { if (S.clips.length) { e.preventDefault(); e.returnValue = ''; } });
window.__claquette = { S, P, addFiles, calc };
})();
