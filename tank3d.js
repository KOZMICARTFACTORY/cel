// Cuve de développement en 3D, partagée par l'appli et la page de présentation.
// Tank3D(canvas, {crank, idle}) -> {kind, pose, explode, turn} ou null si WebGL manque.
window.Tank3D = function (canvas, opt = {}) {
  const T = window.THREE;
  if (!T) return null;
  let gl;
  try { gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch { return null; }
  gl.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, .1, 60);
  scene.add(new T.HemisphereLight(0xffffff, 0x8a8178, 1.9));
  const key = new T.DirectionalLight(0xffffff, 2.6); key.position.set(-4, 6, 6); scene.add(key);
  const rim = new T.DirectionalLight(0xffffff, 1.6); rim.position.set(5, 2, -4); scene.add(rim);
  const mat = (c, r = .45) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: .04, side: T.DoubleSide });
  const M = { body: mat(0x17171a, .38), red: mat(0xff4325), white: mat(0xf7f3ea, .55), film: mat(0x4a3029, .25), steel: mat(0xc9ccd0, .3) };
  const root = new T.Group(), tilt = new T.Group(); tilt.add(root); scene.add(tilt);
  let parts = {}, height = 2;

  const mesh = (g, m, y = 0) => { const o = new T.Mesh(g, m); o.position.y = y; return o; };
  const lathe = (pts, m) => mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 72), m);
  const cyl = (r, h, m, y = 0, r2 = r) => mesh(new T.CylinderGeometry(r, r2, h, 48), m, y);

  const spiral = () => { // ruban de film enroulé
    const pos = [], idx = [], N = 420, turns = 5.5;
    for (let i = 0; i <= N; i++) {
      const a = i / N * turns * Math.PI * 2, r = .3 + .5 * i / N;
      for (const y of [-.25, .25]) pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return new T.Mesh(g, M.film);
  };
  const reel = () => {
    const g = new T.Group(); g.add(spiral(), cyl(.2, .72, M.white));
    for (const y of [-.31, .31]) {
      for (const r of [.3, .42, .54, .66, .78, .88]) { const t = mesh(new T.TorusGeometry(r, r > .8 ? .04 : .017, 10, 72), M.white, y); t.rotation.x = Math.PI / 2; g.add(t); }
      for (let k = 0; k < 6; k++) { const b = mesh(new T.BoxGeometry(.7, .04, .06), M.white, y), a = k * Math.PI / 3; b.position.x = Math.cos(a) * .53; b.position.z = Math.sin(a) * .53; b.rotation.y = -a; g.add(b); }
    }
    return g;
  };

  const kind = (n = 1, lomo = true) => {
    root.clear(); height = n * .72 + .55; const h = height;
    const body = new T.Group();
    body.add(lathe([[0, 0], [.9, 0], [.97, .06], [1.04, h], [1.1, h], [1.1, h + .05], [.99, h + .05], [.92, .1], [0, .1]], M.body));
    for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2, b = mesh(new T.BoxGeometry(.03, h * .55, .05), M.body, h * .42); b.position.x = Math.cos(a) * .985; b.position.z = Math.sin(a) * .985; b.rotation.y = -a; body.add(b); }
    const reels = new T.Group(); for (let k = 0; k < n; k++) { const r = reel(); r.position.y = .48 + k * .72; reels.add(r); }
    const lid = new T.Group();
    lid.add(lathe([[0, .3], [1.08, .3], [1.17, .22], [1.17, 0], [1.1, -.1], [1.06, -.1], [1.06, .05], [0, .05]], M.red));
    for (let k = 0; k < 44; k++) { const a = k / 44 * Math.PI * 2, b = mesh(new T.BoxGeometry(.04, .2, .05), M.red, .1); b.position.x = Math.cos(a) * 1.17; b.position.z = Math.sin(a) * 1.17; b.rotation.y = -a; lid.add(b); }
    const cap = new T.Group();
    if (lomo && opt.crank) { // module de chargement et manivelle
      const box = mesh(new T.BoxGeometry(.72, .62, .5), M.red, .31); cap.add(box, cyl(.17, .1, M.white, .67));
      const crank = new T.Group(); crank.add(cyl(.06, .34, M.steel, .12)); const arm = mesh(new T.BoxGeometry(.72, .06, .12), M.steel, .28); arm.position.x = .32; const knob = cyl(.11, .28, M.body, .44); knob.position.x = .62; crank.add(arm, knob); crank.position.y = .66; cap.add(crank); cap.userData.crank = crank;
    } else cap.add(lathe([[0, .2], [.5, .2], [.56, .14], [.56, 0], [0, 0]], M.white));
    root.add(body, reels, lid, cap); parts = { body, reels, lid, cap }; place(); kick();
  };

  let ex = 0, mode = 'rest', yaw = .5, ang = 0, clock = 0, raf = 0, before = 0, seen = true;
  const place = () => {
    const h = height, mid = h / 2 + .2; if (!parts.body) return;
    parts.body.position.y = -mid - ex * .95; parts.reels.position.y = -mid + ex * 1.05; parts.lid.position.y = h + .05 - mid + ex * 1.75; parts.cap.position.y = h + .35 - mid + ex * 2.35;
  };
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return false;
    gl.setSize(w, h, false); cam.aspect = w / h;
    const R = opt.crank ? 1.75 + (height - 1.27) * .3 : height / 2 + 1.0, V = R + ex * 2.15;
    const t = Math.tan(cam.fov * Math.PI / 360), d = Math.max(V / t, (R + .1) / t / cam.aspect);
    cam.position.set(0, d * .27, d * .98); cam.lookAt(0, (opt.crank ? .32 : 0) + ex * .55, 0); cam.updateProjectionMatrix(); return true;
  };
  const frame = now => {
    raf = 0; const dt = Math.min(.05, (now - before) / 1000 || .016); before = now;
    let move = false;
    if (mode === 'flip' && !calm) { clock = (clock + dt / 2.4) % 1; ang = (1 - Math.cos(clock * Math.PI * 2)) / 2 * Math.PI; move = true; }
    else { const goal = mode === 'pour' ? 2.05 : 0; ang += (goal - ang) * Math.min(1, dt * 6); clock = 0; move = Math.abs(goal - ang) > .002; if (!move) ang = goal; }
    if (opt.idle && !calm) { yaw += dt * .35; move = true; if (parts.cap?.userData.crank) parts.cap.userData.crank.rotation.y -= dt * 1.4; }
    tilt.rotation.z = -ang; root.rotation.y = yaw;
    if (size()) gl.render(scene, cam);
    if (move && seen) kick();
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const ro = new ResizeObserver(kick); ro.observe(canvas);
  const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen) kick(); }); io.observe(canvas);
  if (opt.drag) {
    let x = null; canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', e => { x = e.clientX; });
    addEventListener('pointermove', e => { if (x !== null) { yaw += (e.clientX - x) * .012; x = e.clientX; kick(); } });
    for (const v of ['pointerup', 'pointercancel']) addEventListener(v, () => { x = null; });
  }
  kind(opt.n || 1, opt.lomo !== false);
  return { kind, pose: p => { if (p !== mode) { mode = p; kick(); } }, explode: v => { ex = v; place(); kick(); }, turn: v => { yaw = v; kick(); } };
};
