// Onglet Scan : cadrer un négatif photographié, redresser, inverser, retoucher, exporter.
// Tout se passe dans le téléphone, aucune image n'est envoyée.
{
  const $ = i => document.getElementById(i), box = $('v-scan');
  const inClaude = !!window.claude;
  const col = () => document.body.classList.contains('col');
  let src = null;            // {w, h, c: [rouge, vert, bleu], y: luminance, cv: canvas}
  let P = [];                // coins du cadre dans la photo, de 0 à 1 : hg, hd, bd, bg
  let kept = null;           // cadre gardé pour la vue suivante
  let turn = 0, flip = false, stream = null, saver = null, blob = null, count = 0, raf = 0;
  if (inClaude) claude.use('downloads').then(d => { saver = d; }, () => {});
  const say = t => { $('sMsg').textContent = $('sMsg2').textContent = t; };
  const stage = s => { $('sEdit').hidden = s !== 'edit'; $('sLive').hidden = s !== 'live'; $('sHome').hidden = s === 'live'; };

  const val = i => +$(i).value;
  let tab = 'lum', raw = false, spots = [], look = 0;

  // --- arrivée d'une image
  const take = (el, w, h, quad) => {
    const k = Math.min(1, 4096 / Math.max(w, h), Math.sqrt(12.5e6 / (w * h))), W = Math.round(w * k), H = Math.round(h * k);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(el, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, c = [0, 1, 2].map(() => new Uint8Array(W * H));
    for (let i = 0, j = 0; i < c[0].length; i++, j += 4) { c[0][i] = d[j]; c[1][i] = d[j + 1]; c[2][i] = d[j + 2]; }
    src = { w: W, h: H, c, y: null };
    const v = $('sPic'), s = Math.min(1, 1400 / Math.max(W, H)); v.width = W * s; v.height = H * s; v.getContext('2d').drawImage(cv, 0, 0, v.width, v.height);
    src.cv = v; cv.width = 0; spots = []; count2(); const f = window.celInfo?.(); if (f) { lien = f.lien; $('xW').textContent = lien ? 'Le code et ces textes viennent de la recette réglée dans Prépa. Si la photo vient d’un autre film, change-la d’abord.' : ''; $('xA').value = f.film; $('xC').value = [f.bain, f.temps, f.temp].filter(Boolean).join(' · '); }
    if (quad) P = quad;
    else if (kept && Math.abs(kept.a - W / H) < .02) P = kept.P.map(p => [...p]);
    else { let a = .84, b = a * W / H / 1.5; if (b > .84) { b = .84; a = b * H / W * 1.5; } P = [[.5 - a / 2, .5 - b / 2], [.5 + a / 2, .5 - b / 2], [.5 + a / 2, .5 + b / 2], [.5 - a / 2, .5 + b / 2]]; }
    stage('edit'); say(''); lay(); render(); $('sEdit').scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const file = async f => {
    if (!f) return; say('Ouverture de la photo…');
    const im = new Image(), u = URL.createObjectURL(f);
    try { im.src = u; await im.decode(); take(im, im.naturalWidth, im.naturalHeight); }
    catch { say('Impossible de lire cette image. Essaie avec une photo JPEG.'); }
    URL.revokeObjectURL(u);
  };
  for (const i of ['sCam', 'sLib']) $(i).onchange = e => { file(e.target.files[0]); e.target.value = ''; };

  // --- viseur en direct, image inversée
  const stop = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; $('sVid').srcObject = null; };
  $('sView').hidden = inClaude || !navigator.mediaDevices?.getUserMedia;
  $('sView').onclick = async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
      $('sVid').srcObject = stream; stage('live'); await $('sVid').play();
    } catch { stop(); stage('home'); say('Appareil photo indisponible. Autorise-le dans les réglages de Safari, ou utilise « Prendre une photo ».'); }
  };
  $('sQuit').onclick = () => { stop(); stage(src ? 'edit' : 'home'); };
  $('sShot').onclick = () => {
    const v = $('sVid'), w = v.videoWidth, h = v.videoHeight; if (!w) return;
    const a = v.getBoundingClientRect(), b = $('sMask').getBoundingClientRect(), k = Math.max(a.width / w, a.height / h);
    const X = x => ((x - a.left - a.width / 2) / k + w / 2) / w, Y = y => ((y - a.top - a.height / 2) / k + h / 2) / h;
    const q = [[X(b.left), Y(b.top)], [X(b.right), Y(b.top)], [X(b.right), Y(b.bottom)], [X(b.left), Y(b.bottom)]];
    take(v, w, h, q); stop();
  };
  addEventListener('hashchange', () => { if (location.hash !== '#scan' && stream) { stop(); stage(src ? 'edit' : 'home'); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden && stream) { stop(); stage(src ? 'edit' : 'home'); } });

  // --- poignées
  const lay = () => {
    P.forEach(([x, y], k) => { const b = $('sH' + k); b.style.left = x * 100 + '%'; b.style.top = y * 100 + '%'; });
    $('sPoly').setAttribute('points', P.map(p => p[0] * 100 + ',' + p[1] * 100).join(' '));
  };
  const clamp = v => Math.max(0, Math.min(1, v));
  const loupe = k => {
    const c = $('sLoupe'), g = c.getContext('2d'), [x, y] = P[k], v = $('sPic'), r = v.width * .06;
    c.hidden = false; c.style.left = x < .5 ? 'auto' : '8px'; c.style.right = x < .5 ? '8px' : 'auto'; c.style.top = y < .5 ? 'auto' : '8px'; c.style.bottom = y < .5 ? '8px' : 'auto';
    g.fillStyle = '#111'; g.fillRect(0, 0, 240, 240); g.drawImage(v, x * v.width - r, y * v.height - r, 2 * r, 2 * r, 0, 0, 240, 240);
    g.strokeStyle = '#ff5436'; g.lineWidth = 3; g.beginPath(); g.moveTo(120, 80); g.lineTo(120, 160); g.moveTo(80, 120); g.lineTo(160, 120); g.stroke();
  };
  for (let k = 0; k < 4; k++) {
    const b = $('sH' + k); let o = null;
    b.onpointerdown = e => { b.setPointerCapture(e.pointerId); const r = $('sStage').getBoundingClientRect(); o = { r, dx: e.clientX - r.left - P[k][0] * r.width, dy: e.clientY - r.top - P[k][1] * r.height }; loupe(k); };
    b.onpointermove = e => { if (!o) return; P[k] = [clamp((e.clientX - o.r.left - o.dx) / o.r.width), clamp((e.clientY - o.r.top - o.dy) / o.r.height)]; lay(); loupe(k); render(); };
    b.onpointerup = b.onpointercancel = () => { o = null; $('sLoupe').hidden = true; };
    b.onkeydown = e => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (m) { e.preventDefault(); P[k] = [clamp(P[k][0] + m[0] * .003), clamp(P[k][1] + m[1] * .003)]; lay(); render(); } };
  }

  // --- traitement
  const quad = () => { let q = P.map(p => [p[0] * src.w, p[1] * src.h]); for (let i = 0; i < turn; i++) q = [q[3], q[0], q[1], q[2]]; return flip ? [q[1], q[0], q[3], q[2]] : q; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const planes = () => { // trois couches en couleur, une seule en noir et blanc
    if (col()) return src.c;
    if (!src.y) { const [r, g, b] = src.c, y = src.y = new Uint8Array(r.length); for (let i = 0; i < y.length; i++) y[i] = (r[i] * 77 + g[i] * 150 + b[i] * 29) >> 8; }
    return [src.y];
  };
  const warp = max => { // image redressée à la taille voulue
    const q = quad(), w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2, f = +$('sFmt').value;
    const ratio = f ? (w >= h ? f : 1 / f) : w / h; let W = Math.max(w, h * ratio), H = W / ratio; const k = Math.min(1, max / Math.max(W, H)); W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, a = x1 - x2, b = x3 - x2, c = y1 - y2, d = y3 - y2, D = a * d - b * c || 1e-9;
    const g = (sx * d - b * sy) / D, m = (a * sy - sx * c) / D, A = x1 - x0 + g * x1, B = x3 - x0 + m * x3, E = y1 - y0 + g * y1, F = y3 - y0 + m * y3;
    const L = planes(), nc = L.length, out = L.map(() => new Uint8Array(W * H)), s = [0, 0, 0], { w: sw, h: sh } = src, ss = Math.max(1, Math.min(3, Math.round(w / W)));
    for (let j = 0, i = 0; j < H; j++) for (let t = 0; t < W; t++, i++) {
      s[0] = s[1] = s[2] = 0;
      for (let n = 0; n < ss; n++) for (let o = 0; o < ss; o++) {
        const u = (t + (o + .5) / ss) / W, v = (j + (n + .5) / ss) / H, z = 1 / (g * u + m * v + 1);
        const X = Math.max(0, Math.min(sw - 1.001, (A * u + B * v + x0) * z - .5)), Z = Math.max(0, Math.min(sh - 1.001, (E * u + F * v + y0) * z - .5));
        const xi = X | 0, yi = Z | 0, fx = X - xi, fy = Z - yi, p = yi * sw + xi;
        for (let q = 0; q < nc; q++) { const Y = L[q]; s[q] += (Y[p] * (1 - fx) + Y[p + 1] * fx) * (1 - fy) + (Y[p + sw] * (1 - fx) + Y[p + sw + 1] * fx) * fy; }
      }
      for (let q = 0; q < nc; q++) out[q][i] = s[q] / (ss * ss) + .5;
    }
    return { W, H, out };
  };
  let lut = [], flat = false; // chaque couche est calée sur son propre noir et son propre blanc : le voile orange disparaît
  const levels = ({ W, H, out }) => { flat = false; const w = raw ? 0 : val('sWarm') * .45, t = raw ? 0 : val('sTint') * .45; lut = out.map((o, q) => level(W, H, o, out.length < 2 ? 0 : [w, t, -w][q], q)); };
  const level = (W, H, out, shift, ch) => {
    const n = new Uint32Array(256), mx = W * .04 | 0, my = H * .04 | 0; let tot = 0;
    for (let j = my; j < H - my; j++) for (let i = mx; i < W - mx; i++) { n[out[j * W + i]]++; tot++; }
    let lo = 0, hi = 255, s = 0; while (lo < 255 && (s += n[lo]) < tot * .003) lo++; s = 0; while (hi > 0 && (s += n[hi]) < tot * .003) hi--;
    if (ch < 2) flat = flat || hi - lo < 25; if (hi - lo < 4) hi = lo + 4;
    const gam = 2 ** -((raw ? 0 : val('sLum')) + shift), c = raw ? .3 : val('sCon'), H1 = raw ? 0 : val('sHi'), S1 = raw ? 0 : val('sSh'), pos = $('sKind').value === 'pos', lt = new Uint8Array(256);
    for (let v = 0; v < 256; v++) { let x = clamp((pos ? v - lo : hi - v) / (hi - lo)) ** gam; const e = x * x * (3 - 2 * x); x = clamp(c >= 0 ? x + (e - x) * c * 1.6 : .5 + (x - .5) * (1 + c * .6)); x = clamp(x + S1 * (S1 > 0 ? 2.2 : .9) * x * (1 - x) ** 3 + H1 * (H1 > 0 ? .9 : 2.2) * x ** 3 * (1 - x)); lt[v] = Math.round(x * 255); }
    return lt;
  };
  // --- taches : chaque point est recouvert par le morceau voisin qui lui ressemble le plus
  // Les points sont notés dans le repère du cadre, sans rotation ni miroir.
  const toView = ([x, y]) => { for (let i = 0; i < turn; i++) [x, y] = [1 - y, x]; return [flip ? 1 - x : x, y]; };
  const toFrame = ([x, y]) => { if (flip) x = 1 - x; for (let i = 0; i < turn; i++) [x, y] = [y, 1 - x]; return [x, y]; };
  const heal = ({ W, H, out }) => {
    for (const sp of spots) {
      const [u, v] = toView(sp), cx = u * W, cy = v * H, R = Math.max(1.5, sp[2] * Math.max(W, H)), R2 = R * 1.35, ring = Array.from({ length: 20 }, (_, k) => [Math.cos(k * .314159) * R2, Math.sin(k * .314159) * R2]);
      const at = (o, x, y) => o[Math.max(0, Math.min(H - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)))];
      let best = 1e9, bx = 0, by = 0;
      for (let k = 0; k < 16; k++) for (const m of [2.8, 4]) {
        const dx = Math.cos(k * .3927) * R * m, dy = Math.sin(k * .3927) * R * m;
        if (cx + dx - R2 < 0 || cy + dy - R2 < 0 || cx + dx + R2 >= W || cy + dy + R2 >= H) continue;
        let e = 0; for (const [a, b] of ring) for (const o of out) e += Math.abs(at(o, cx + a, cy + b) - at(o, cx + a + dx, cy + b + dy)); if (e < best) { best = e; bx = dx; by = dy; }
      }
      if (best === 1e9) continue;
      for (const o of out) {
        let d = 0; for (const [a, b] of ring) d += at(o, cx + a, cy + b) - at(o, cx + a + bx, cy + b + by); d /= ring.length;
        const r = Math.ceil(R2), patch = [];
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const l = Math.hypot(x, y), X = Math.round(cx + x), Y = Math.round(cy + y); if (l > R2 || X < 0 || Y < 0 || X >= W || Y >= H) continue; const f = l < R ? 1 : (R2 - l) / (R2 - R), i = Y * W + X; patch.push(i, o[i] * (1 - f) + (at(o, X + bx, Y + by) + d) * f); }
        for (let i = 0; i < patch.length; i += 2) o[patch[i]] = Math.max(0, Math.min(255, patch[i + 1]));
      }
    }
  };
  // --- rendu : courbe, couleurs, netteté, bords, grain
  const NOISE = new Float32Array(65536); { let n = 7; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 65536; i++) NOISE[i] = rnd() + rnd() + rnd() - 1.5; }
  const blur = (y, W, H, r) => { // moyenne glissante, deux passes
    const t = new Float32Array(y.length), o = new Float32Array(y.length), n = 2 * r + 1;
    for (let j = 0; j < H; j++) { let a = 0; const l = j * W; for (let i = -r; i <= r; i++) a += y[l + Math.max(0, Math.min(W - 1, i))]; for (let i = 0; i < W; i++) { t[l + i] = a / n; a += y[l + Math.min(W - 1, i + r + 1)] - y[l + Math.max(0, i - r)]; } }
    for (let i = 0; i < W; i++) { let a = 0; for (let j = -r; j <= r; j++) a += t[Math.max(0, Math.min(H - 1, j)) * W + i]; for (let j = 0; j < H; j++) { o[j * W + i] = a / n; a += t[Math.min(H - 1, j + r + 1) * W + i] - t[Math.max(0, j - r) * W + i]; } }
    return o;
  };
  const paint = (cv, r) => {
    const { W, H, out } = r, C = out.length > 1, g = (cv.width = W, cv.height = H, cv.getContext('2d')), im = g.createImageData(W, H), d = im.data, z = i => raw ? 0 : val(i);
    const sat = C ? 1 + z('sSat') : 1, tone = C ? 0 : z('sTone'), sh = z('sSharp') * 1.6, gr = z('sGrain') * 38, vg = z('sVig') * .75, M = Math.max(W, H);
    let Y = null, B = null;
    if (sh) { Y = new Uint8Array(W * H); for (let i = 0; i < Y.length; i++) Y[i] = C ? (lut[0][out[0][i]] * 77 + lut[1][out[1][i]] * 150 + lut[2][out[2][i]] * 29) >> 8 : lut[0][out[0][i]]; B = blur(Y, W, H, Math.max(1, Math.round(M / 1100))); }
    const cell = 1700 / M;
    for (let j = 0, i = 0; j < H; j++) { const ny = (j * cell | 0) & 255, vy = (2 * j / H - 1) ** 2; for (let x = 0; x < W; x++, i++) {
      let R = lut[0][out[0][i]], G = R, L = R; if (C) { G = lut[1][out[1][i]]; L = lut[2][out[2][i]]; if (sat !== 1) { const m = R * .3 + G * .59 + L * .11; R = m + (R - m) * sat; G = m + (G - m) * sat; L = m + (L - m) * sat; } }
      else if (tone) { const m = R / 255, k = 4 * m * (1 - m) * tone; R += k * 26; G += k * 5; L -= k * 30; }
      let add = 0; if (sh) add = (Y[i] - B[i]) * sh; if (gr) { const m = (R + G + L) / 765; add += NOISE[ny << 8 | (x * cell | 0) & 255] * gr * (.35 + 2.6 * m * (1 - m)); }
      const f = vg ? 1 - vg * Math.min(1, ((2 * x / W - 1) ** 2 + vy) / 2) ** 1.5 : 1, q = i * 4;
      d[q] = R * f + add; d[q + 1] = G * f + add; d[q + 2] = L * f + add; d[q + 3] = 255; // valeurs bornées par le tableau
    } }
    g.putImageData(im, 0, 0); return cv;
  };
  const logo = g => { g.lineWidth = 11; g.strokeStyle = '#111'; g.stroke(new Path2D('M52.5 17.2A25 25 0 1 0 52.5 46.8')); g.fillStyle = '#ff5436'; const dp = new Path2D('M32 18c5.5 7 9 11.5 9 16a9 9 0 0 1-18 0c0-4.5 3.500-9 9-16z');
      if (col()) { g.save(); g.clip(dp); [['#54c4ff', 16, 13], ['#ff5fa2', 29, 7], ['#ffd21f', 36, 9]].forEach(([c, y, h]) => { g.fillStyle = c; g.fillRect(20, y, 24, h); }); g.restore(); } else g.fill(dp);
      g.fillStyle = '#111'; g.beginPath(); g.arc(57, 32, 4.5, 0, 7); g.fill(); };
  let lien = '';
  const xLink = () => $('xQ').value === '1' && window.celQr && lien;
  // --- mise en page de l'export
  const BD = { 0: [0, 0, 0], blanc: [.055, .055, .055], film: [.03, .15, .15], carte: [.06, .06, .24] };
  const size = (w, h) => { const k = $('xB').value, m = Math.min(w, h), [a, t, b] = BD[k], v = k === 'film' && h > w; let W = w + 2 * (v ? t : a) * m, H = h + (v ? 2 * a : t + b) * m; const W0 = W, H0 = H, r = val('xR'); if (r) { if (W / H > r) H = W / r; else W = H * r; } return { W, H, W0, H0, m, v, k, x: (W - W0) / 2 + (v ? t : a) * m, y: (H - H0) / 2 + (v ? a : t) * m }; };
  const compose = c => {
    const w = c.width, h = c.height, s = size(w, h); if (s.k === '0' && Math.abs(s.W - w) < 1 && Math.abs(s.H - h) < 1) return c;
    const o = document.createElement('canvas'); o.width = Math.round(s.W); o.height = Math.round(s.H); const g = o.getContext('2d'), film = s.k === 'film';
    g.fillStyle = film ? '#111' : '#fff'; g.fillRect(0, 0, o.width, o.height); g.drawImage(c, Math.round(s.x), Math.round(s.y));
    if (film) { const L = s.v ? o.height : o.width, n = Math.round(L / (s.m * .125)), p = L / n, a = p * .56, b = s.m * .062; g.fillStyle = '#fff'; for (let i = 0; i < n; i++) for (const e of [(s.v ? s.x : s.y) - s.m * .118, (s.v ? s.x + w : s.y + h) + s.m * .056]) { const q = i * p + (p - a) / 2; g.beginPath(); const R = s.v ? [e, q, b, a] : [q, e, a, b]; if (g.roundRect) g.roundRect(...R, s.m * .012); else g.rect(...R); g.fill(); }
    }
    if (s.k === 'carte') {
      const y = s.y + h, m = s.m, qr = xLink(), lg = m * .1, qs = qr ? m * .19 : 0, room = w - (qr ? qs : lg) - m * .05, fit = (t, f, z) => { do { g.font = f.replace('#', z); z *= .94; } while (g.measureText(t).width > room && z > m * .012); g.fillText(t, s.x, 0); };
      g.fillStyle = '#111'; g.textBaseline = 'alphabetic'; g.save(); g.translate(0, y + m * .105); fit($('xA').value, '700 #px Unbounded, sans-serif', m * .052); g.translate(0, m * .058); g.fillStyle = '#555'; fit($('xC').value, '500 #px Figtree, sans-serif', m * .036); g.restore();
      if (qr) { const c = window.celQr(document.createElement('canvas'), qr, qs), n = c.width; g.imageSmoothingEnabled = false; g.drawImage(c, Math.round(s.x + w - n), Math.round(y + m * .025), Math.round(n), Math.round(n)); g.imageSmoothingEnabled = true; }
      else { g.save(); g.translate(s.x + w - lg, y + m * .06); g.scale(lg / 62, lg / 62); logo(g); g.restore(); }
    }
    return o;
  };
  const make = max => { const r = warp(max); heal(r); levels(r); return paint(document.createElement('canvas'), r); };
  const render = () => { blob = null; $('sSave').textContent = 'Enregistrer la photo'; if (!raf) raf = requestAnimationFrame(() => {
    raf = 0; if (!src) return; let c = make(tab === 'tac' ? 1700 : 900); if (tab === 'exp') c = compose(c);
    const o = $('sOut'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); $('sFlat').hidden = !flat;
  }); };
  // --- commandes
  const SL = { sLum: 0, sCon: .3, sHi: 0, sSh: 0, sSat: 0, sWarm: 0, sTint: 0, sTone: 0, sSharp: 0, sGrain: 0, sVig: 0 };
  const LOOKS = [['Naturel', 'CN', {}], ['Doux', 'CN', { sCon: 0, sHi: -.4, sSh: .5, sSat: -.15 }], ['Vif', 'C', { sCon: .55, sSat: .35, sSharp: .3 }], ['Doré', 'C', { sWarm: .5, sSh: .25, sHi: -.2, sSat: .05 }], ['Fané', 'C', { sCon: -.25, sSat: -.4, sWarm: .25, sGrain: .3 }], ['Nuit', 'C', { sWarm: -.45, sCon: .5, sVig: .5 }],
    ['Dur', 'N', { sCon: .9, sSharp: .35 }], ['Dramatique', 'N', { sCon: .8, sSh: -.4, sVig: .7, sGrain: .25 }], ['Sépia', 'N', { sTone: .8, sCon: .1, sVig: .25 }], ['Froid', 'N', { sTone: -.6, sCon: .4 }]];
  for (const m of 'CN') $('lk' + m).innerHTML = LOOKS.map((l, k) => l[1].includes(m) ? `<button data-k="${k}">${l[0]}</button>` : '').join('');
  const mark = k => { look = k; for (const b of document.querySelectorAll('.looks button')) b.setAttribute('aria-pressed', +b.dataset.k === k); };
  const setLook = k => { for (const i in SL) $(i).value = LOOKS[k][2][i] ?? SL[i]; mark(k); showRaw(false); };
  const showRaw = v => { raw = v; $('sBA').setAttribute('aria-pressed', v); render(); };
  for (const m of 'CN') $('lk' + m).onclick = e => { const b = e.target.closest('button'); if (b) setLook(+b.dataset.k); };
  for (const i in SL) $(i).oninput = () => { mark(-1); showRaw(false); };
  for (const i of ['sFmt', 'sKind', 'xR', 'xS', 'xF', 'xA', 'xC', 'xQ']) $(i).oninput = render;
  $('xB').oninput = () => { $('xTxt').hidden = $('xB').value !== 'carte'; render(); };
  const count2 = () => { $('sUndo').disabled = $('sClear').disabled = !spots.length; };
  $('sTabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; for (const x of $('sTabs').children) { x.setAttribute('aria-pressed', x === b); $('p-' + x.dataset.t).hidden = x !== b; } $('sBox').classList.toggle('zoom', tab === 'tac'); render(); $('sView2').parentElement.scrollIntoView({ block: 'start' }); if (tab === 'tac') $('sBox').scrollTo($('sBox').clientWidth * .8, 0); };
  $('sOut').onclick = e => { if (tab !== 'tac') return; const r = $('sOut').getBoundingClientRect(); spots.push([...toFrame([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]), val('sBrush')]); count2(); render(); };
  $('sUndo').onclick = () => { spots.pop(); count2(); render(); };
  $('sClear').onclick = () => { spots = []; count2(); render(); };
  $('sBA').onclick = () => showRaw(!raw);
  $('sTurn').onclick = () => { if (flip) turn = (turn + 3) % 4; else turn = (turn + 1) % 4; render(); };
  $('sFlip').onclick = () => { flip = !flip; $('sFlip').setAttribute('aria-pressed', flip); render(); };
  $('sZero').onclick = () => setLook(0);
  mark(0);

  // --- enregistrement
  const day = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
  $('sSave').onclick = async () => {
    if (!src) return; const b = $('sSave');
    if (!blob) {
      b.disabled = true; b.textContent = 'Développement…'; await new Promise(r => setTimeout(r, 40));
      const was = raw; raw = false;
      try {
        const t = warp(300), z = size(t.W, t.H), M = Math.max(t.W, t.H), lim = val('xS'); // Safari refuse les images de plus de 16 millions de pixels
        let max = Math.min(4096, Math.sqrt(16e6 / (z.W * z.H)) * M); if (lim) max = Math.min(max, lim * M / Math.max(z.W, z.H));
        const cv = compose(make(Math.floor(max))); blob = await new Promise(r => cv.toBlob(r, 'image/' + $('xF').value, .95)); if (blob) { blob.size_ = cv.width + ' × ' + cv.height; count++; } cv.width = 0;
      } catch { blob = null; }
      raw = was; b.disabled = false; b.textContent = 'Enregistrer la photo';
      if (!blob) { say('Image trop lourde pour ce téléphone.'); return; }
    }
    const r = await give(blob, `cel-${day()}-${String(count).padStart(2, '0')}.${blob.type === 'image/png' ? 'png' : 'jpg'}`);
    if (r === 'geste') { b.textContent = 'Prête, touche pour enregistrer'; return; }
    if (r !== 'ok') { say(r); return; }
    kept = { P: P.map(p => [...p]), a: src.w / src.h }; say(`Photo de ${blob.size_} pixels prête. Pour la vue suivante, ton cadre et tes réglages sont gardés.`);
    if (!blob.kept_) { blob.kept_ = true; const c = make(900); c.toBlob(v => v && addView(v), 'image/jpeg', .85); }
  };
  const give = async (blob, name) => { // feuille de partage sur téléphone, téléchargement ailleurs
    const f = new File([blob], name, { type: blob.type });
    try {
      if (inClaude) { if (!saver) throw 0; await saver.save({ filename: name, data: blob }); }
      else if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }
      return 'ok';
    } catch (e) {
      if (e?.name === 'AbortError') return 'Enregistrement annulé.';
      if (e?.name === 'NotAllowedError' && !inClaude) return 'geste';
      return 'Enregistrement impossible ici. Fais une capture d’écran, ou utilise la version GitHub.';
    }
  };

  // --- planche-contact, gardée dans l'appareil
  const DB = new Promise((ok, no) => { try { const r = indexedDB.open('cel', 1); r.onupgradeneeded = () => r.result.createObjectStore('vues', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = no; } catch (e) { no(e); } });
  const tx = async (mode, f) => { const d = await DB; return new Promise((ok, no) => { const t = d.transaction('vues', mode), r = f(t.objectStore('vues')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
  let views = [], urls = [], sel = new Set(), sheetBlob = null;
  const drawViews = () => {
    urls.forEach(u => URL.revokeObjectURL(u)); urls = []; sheetBlob = null; $('album').hidden = !views.length;
    $('aG').replaceChildren(...views.map((v, k) => { const b = document.createElement('button'), i = document.createElement('img'), u = URL.createObjectURL(new Blob([v.data], { type: 'image/jpeg' })); urls.push(u); i.src = u; i.alt = ''; b.append(i); b.setAttribute('aria-label', 'Vue ' + (k + 1)); b.setAttribute('aria-pressed', sel.has(v.id)); b.onclick = () => { sel.has(v.id) ? sel.delete(v.id) : sel.add(v.id); b.setAttribute('aria-pressed', sel.has(v.id)); label(); }; return b; })); label();
  };
  const label = () => { sheetBlob = null; $('aDel').disabled = !sel.size; $('aGo').textContent = sel.size ? `Créer la planche (${Math.min(36, sel.size)})` : 'Créer la planche'; };
  const loadViews = async () => { try { views = await tx('readonly', o => o.getAll()); views.sort((a, b) => a.id - b.id); drawViews(); } catch { } };
  const addView = async v => { try { const data = await v.arrayBuffer(); await tx('readwrite', o => o.put({ id: Date.now(), data })); if (views.length >= 72) await tx('readwrite', o => o.delete(views[0].id)); await loadViews(); } catch { } };
  $('aT').oninput = () => { sheetBlob = null; };
  let ask = 0;
  $('aDel').onclick = async () => { if (Date.now() > ask) { ask = Date.now() + 3000; $('aDel').textContent = 'Confirmer ?'; setTimeout(() => $('aDel').textContent = 'Retirer la sélection', 3000); return; } ask = 0; const ids = [...sel]; try { await tx('readwrite', o => { ids.forEach(i => o.delete(i)); }); sel.clear(); await loadViews(); $('aM').textContent = 'Retirées de la planche.'; } catch { $('aM').textContent = 'Échec, réessaie.'; } };
  $('aGo').onclick = async () => {
    const b = $('aGo'); if (!sheetBlob) {
      b.disabled = true; $('aM').textContent = 'Tirage de la planche…';
      try {
        const L = (sel.size ? views.filter(v => sel.has(v.id)) : views).slice(-36), n = L.length, k = n < 3 ? n : n < 5 ? 2 : n < 10 ? 3 : n < 21 ? 4 : 6, rows = Math.ceil(n / k), W = 2400, pad = 90, cw = (W - 2 * pad) / k, gap = cw * .045, iw = cw - 2 * gap, ih = iw / 1.5, hb = cw * .1, rh = ih + 2 * hb, sp = cw * .06, top = 300;
        const c = document.createElement('canvas'); c.width = W; c.height = Math.round(top + rows * (rh + sp) + pad * .6); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, c.height);
        g.fillStyle = '#111'; let z = 92; do g.font = `700 ${z}px Unbounded, sans-serif`; while (g.measureText($('aT').value || 'Planche-contact').width > W - 2 * pad - 200 && (z -= 4) > 30); g.fillText($('aT').value || 'Planche-contact', pad, 165); g.font = '500 44px Figtree, sans-serif'; g.fillStyle = '#555'; g.fillText(`${n} vue${n > 1 ? 's' : ''}, ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`, pad, 235);
        g.save(); g.translate(W - pad - 140, 70); g.scale(2.2, 2.2); logo(g); g.restore();
        for (let i = 0; i < n; i++) {
          const r = Math.floor(i / k), x = pad + (i % k) * cw, y = top + r * (rh + sp); g.fillStyle = '#111'; g.fillRect(x - 1, y, cw + 2, rh);
          g.fillStyle = '#fff'; for (let q = 0; q < 8; q++) for (const e of [y + hb * .2, y + rh - hb * .62]) g.fillRect(x + (q + .28) * cw / 8, e, cw / 8 * .44, hb * .42);
          const im = new Image(), u = URL.createObjectURL(new Blob([L[i].data], { type: 'image/jpeg' })); im.src = u; await im.decode(); URL.revokeObjectURL(u);
          const f = Math.min(iw / im.naturalWidth, ih / im.naturalHeight), w = im.naturalWidth * f, h = im.naturalHeight * f; g.drawImage(im, x + (cw - w) / 2, y + hb + (ih - h) / 2, w, h);
          g.fillStyle = '#ffb45e'; g.font = `700 ${Math.round(hb * .2)}px Figtree, sans-serif`; g.fillText(String(i + 1), x + gap, y + hb * .9);
        }
        sheetBlob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)); c.width = 0; if (!sheetBlob) throw 0;
      } catch { sheetBlob = null; $('aM').textContent = 'La planche n’a pas pu être créée.'; b.disabled = false; return; }
      b.disabled = false;
    }
    const r = await give(sheetBlob, `cel-planche-${day()}.jpg`); $('aM').textContent = r === 'ok' ? 'Planche prête à envoyer.' : r === 'geste' ? 'Planche prête, touche encore pour l’envoyer.' : r;
  };
  loadViews();

  // --- table lumineuse
  $('sWhite').onclick = () => { $('sTable').hidden = false; $('sTable').focus(); $('sTable').requestFullscreen?.().catch(() => {}); try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { } };
  $('sTable').onclick = () => { $('sTable').hidden = true; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  addEventListener('cel-proc', () => { if (src) render(); });
  box.dataset.ready = 1;
}
