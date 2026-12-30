// Onglet Scan : cadrer un négatif photographié, redresser, inverser, enregistrer.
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

  // --- arrivée d'une image
  const take = (el, w, h, quad) => {
    const k = Math.min(1, 4096 / Math.max(w, h), Math.sqrt(12.5e6 / (w * h))), W = Math.round(w * k), H = Math.round(h * k);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(el, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, c = [0, 1, 2].map(() => new Uint8Array(W * H));
    for (let i = 0, j = 0; i < c[0].length; i++, j += 4) { c[0][i] = d[j]; c[1][i] = d[j + 1]; c[2][i] = d[j + 2]; }
    src = { w: W, h: H, c, y: null };
    const v = $('sPic'), s = Math.min(1, 1400 / Math.max(W, H)); v.width = W * s; v.height = H * s; v.getContext('2d').drawImage(cv, 0, 0, v.width, v.height);
    src.cv = v; cv.width = 0;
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
  const levels = ({ W, H, out }) => { flat = false; const w = +$('sWarm').value * .45, t = +$('sTint').value * .45; lut = out.map((o, q) => level(W, H, o, out.length < 2 ? 0 : [w, t, -w][q], q)); };
  const level = (W, H, out, shift, ch) => {
    const n = new Uint32Array(256), mx = W * .04 | 0, my = H * .04 | 0; let tot = 0;
    for (let j = my; j < H - my; j++) for (let i = mx; i < W - mx; i++) { n[out[j * W + i]]++; tot++; }
    let lo = 0, hi = 255, s = 0; while (lo < 255 && (s += n[lo]) < tot * .003) lo++; s = 0; while (hi > 0 && (s += n[hi]) < tot * .003) hi--;
    if (ch < 2) flat = flat || hi - lo < 25; if (hi - lo < 4) hi = lo + 4;
    const gam = 2 ** -(+$('sLum').value + shift), c = +$('sCon').value, lt = new Uint8Array(256);
    for (let v = 0; v < 256; v++) { let x = clamp((hi - v) / (hi - lo)) ** gam; const e = x * x * (3 - 2 * x); x = clamp(c >= 0 ? x + (e - x) * c * 1.6 : .5 + (x - .5) * (1 + c * .6)); lt[v] = Math.round(x * 255); }
    return lt;
  };
  const paint = (cv, r) => { cv.width = r.W; cv.height = r.H; const g = cv.getContext('2d'), d = g.createImageData(r.W, r.H), a = new Uint32Array(d.data.buffer); for (let i = 0; i < a.length; i++) { const R = lut[0][r.out[0][i]]; a[i] = r.out[1] ? 0xff000000 | lut[2][r.out[2][i]] << 16 | lut[1][r.out[1][i]] << 8 | R : 0xff000000 | R << 16 | R << 8 | R; } g.putImageData(d, 0, 0); };
  const render = () => { blob = null; $('sSave').textContent = 'Enregistrer la photo'; if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!src) return; const r = warp(640); levels(r); paint($('sOut'), r); $('sFlat').hidden = !flat; }); };
  for (const i of ['sLum', 'sCon', 'sFmt', 'sWarm', 'sTint']) $(i).oninput = render;
  $('sTurn').onclick = () => { turn = (turn + 1) % 4; render(); };
  $('sFlip').onclick = () => { flip = !flip; $('sFlip').setAttribute('aria-pressed', flip); render(); };
  $('sZero').onclick = () => { $('sLum').value = $('sWarm').value = $('sTint').value = 0; $('sCon').value = .3; render(); };

  // --- enregistrement
  const day = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
  $('sSave').onclick = async () => {
    if (!src) return; const b = $('sSave');
    if (!blob) {
      b.disabled = true; b.textContent = 'Développement…'; await new Promise(r => setTimeout(r, 40));
      const cv = document.createElement('canvas'), small = warp(640); levels(small); const big = warp(4096); paint(cv, big);
      blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .95)); if (blob) { blob.size_ = big.W + ' × ' + big.H; count++; } cv.width = 0; b.disabled = false; b.textContent = 'Enregistrer la photo';
      if (!blob) { say('Image trop lourde pour ce téléphone.'); return; }
    }
    const name = `cel-${day()}-${String(count).padStart(2, '0')}.jpg`, f = new File([blob], name, { type: 'image/jpeg' }); let ok = false;
    try {
      if (inClaude) { if (!saver) throw 0; await saver.save({ filename: name, data: blob }); ok = true; }
      else if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f] }); ok = true; }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); ok = true; }
    } catch (e) {
      if (e?.name === 'AbortError') { say('Enregistrement annulé.'); return; }
      if (e?.name === 'NotAllowedError' && !inClaude) { b.textContent = 'Prête, touche pour enregistrer'; return; }
      say('Enregistrement impossible ici. Fais une capture d’écran, ou utilise la version GitHub.'); return;
    }
    if (ok) { kept = { P: P.map(p => [...p]), a: src.w / src.h }; say(`Photo de ${blob.size_} pixels prête. Pour la vue suivante, ton cadre est gardé.`); }
  };

  // --- table lumineuse
  $('sWhite').onclick = () => { $('sTable').hidden = false; $('sTable').focus(); $('sTable').requestFullscreen?.().catch(() => {}); try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { } };
  $('sTable').onclick = () => { $('sTable').hidden = true; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  addEventListener('cel-proc', () => { if (src) render(); });
  box.dataset.ready = 1;
}
