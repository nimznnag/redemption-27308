// The mouse stirs an invisible fluid. Background dots drift along with it, and the
// home page title and logo turn into beads that get dragged away and spring back.
// The logo can also be grabbed and pulled anywhere in the top section.
// The graphics card draws every bead in one go. Everything stops when nothing is
// moving, and none of it runs for people who ask their device for reduced motion.
{
  const CELL = 40;        // size of one fluid cell, in pixels
  const GAP = 30;         // space between background dots
  const REACH = 95;       // how wide the mouse stirs
  const BLUE = [107, 158, 255], INK = [18, 12, 19], PAPER = [244, 237, 233];

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.querySelector('.hero');
  const title = hero.querySelector('h1');
  const horizon = hero.querySelector('.sun');
  const mark = horizon.querySelector('i');
  const show = (name, on) => hero.classList.toggle(name, on);

  /* ---------- Painter: draws round dots and short dashes on a canvas ---------- */
  const SIZE = 9;         // numbers per dot: x, y, tail x, tail y, radius, red, green, blue, opacity
  const painter = canvas => {
    let gl = null, c2 = null, room = 0, buffer = null, spots = null, screen = null, scale = null, w = 0, h = 0, k = 1;
    const me = { data: new Float32Array(0), n: 0 };
    const start = () => {
      const make = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); return s; };
      const program = gl.createProgram();
      gl.attachShader(program, make(gl.VERTEX_SHADER, `
        attribute vec2 place, tail; attribute float radius; attribute vec4 colour;
        uniform vec2 screen; uniform float scale;
        varying vec2 half_; varying float r, edge; varying vec4 ink;
        void main() {
          float size = length(tail) + 2. * radius + 2. / scale;
          gl_PointSize = size * scale;
          vec2 at = (place - tail * .5) / screen * 2. - 1.;
          gl_Position = vec4(at.x, -at.y, 0., 1.);
          half_ = tail * .5 / size; r = radius / size; edge = 1. / (size * scale); ink = colour;
        }`));
      gl.attachShader(program, make(gl.FRAGMENT_SHADER, `
        precision mediump float;
        varying vec2 half_; varying float r, edge; varying vec4 ink;
        void main() {
          vec2 q = gl_PointCoord - .5;
          float len = dot(half_, half_), t = len > 0. ? clamp(dot(q, half_) / len, -1., 1.) : 0.;
          float cover = clamp(.5 - (length(q - half_ * t) - r) / edge, 0., 1.) * ink.a;
          gl_FragColor = vec4(ink.rgb * cover, cover);
        }`));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
      gl.useProgram(program);
      buffer = gl.createBuffer(); room = 0;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      spots = 0;
      for (const [name, count] of [['place', 2], ['tail', 2], ['radius', 1], ['colour', 4]]) {
        const a = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, count, gl.FLOAT, false, SIZE * 4, spots * 4);
        spots += count;
      }
      screen = gl.getUniformLocation(program, 'screen'); scale = gl.getUniformLocation(program, 'scale');
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    };
    me.fit = (width, height, ratio) => {
      w = width; h = height; k = ratio;
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    };
    me.room = n => { if (me.data.length < n * SIZE) me.data = new Float32Array(n * SIZE); };
    me.draw = () => {
      if (gl) {
        if (gl.isContextLost()) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        if (!me.n) return;
        gl.uniform2f(screen, w, h); gl.uniform1f(scale, k);
        if (me.data.length > room) { room = me.data.length; gl.bufferData(gl.ARRAY_BUFFER, me.data, gl.DYNAMIC_DRAW); }
        else gl.bufferSubData(gl.ARRAY_BUFFER, 0, me.data.subarray(0, me.n * SIZE));
        gl.drawArrays(gl.POINTS, 0, me.n);
        return;
      }
      // No graphics card available: small squares, which are the cheapest thing to draw
      c2.setTransform(k, 0, 0, k, 0, 0);
      c2.clearRect(0, 0, w, h);
      let was = '';
      for (let i = 0, d = me.data; i < me.n * SIZE; i += SIZE) {
        const ink = `rgba(${d[i + 5] * 255 | 0},${d[i + 6] * 255 | 0},${d[i + 7] * 255 | 0},${d[i + 8].toFixed(2)})`;
        if (ink !== was) c2.fillStyle = was = ink;
        c2.fillRect(d[i] - d[i + 4], d[i + 1] - d[i + 4], d[i + 4] * 2, d[i + 4] * 2);
      }
    };
    gl = canvas.getContext('webgl', { antialias: false, depth: false, stencil: false });
    if (gl) {
      start();
      canvas.addEventListener('webglcontextlost', e => e.preventDefault());
      canvas.addEventListener('webglcontextrestored', () => { start(); paint(); });
    } else c2 = canvas.getContext('2d');
    return me;
  };
  const back = painter(document.getElementById('flow'));
  const front = painter(document.getElementById('beads'));
  const over = painter(document.getElementById('logo-beads'));

  /* ---------- Light and dark ---------- */
  let night = false, base = INK, plain = [0, 0, 0];
  const readTheme = () => {
    night = document.documentElement.dataset.theme === 'dark';
    base = night ? PAPER : INK;
    plain = night ? [255, 255, 255] : [0, 0, 0];
  };
  readTheme();

  /* ---------- State ---------- */
  let W = 0, H = 0, dpr = 1, nx = 0, ny = 0;
  let u, v, u2, v2, p, div;
  let dots = null, beads = null, logo = null, held = null;   // logo: [dark part, blue dot]
  let raf = 0, last = 0, quiet = 0, mouse = null, touched = false, risen = false;
  let titleOut = false, logoOut = false;                     // are the beads showing?

  /* ---------- Fluid ---------- */
  const push = (x, y, dx, dy, force) => {
    const r = Math.ceil(REACH * 2 / CELL), ci = Math.round(x / CELL), cj = Math.round(y / CELL);
    for (let j = Math.max(0, cj - r); j <= Math.min(ny - 1, cj + r); j++) {
      for (let i = Math.max(0, ci - r); i <= Math.min(nx - 1, ci + r); i++) {
        const w = force * Math.exp(-((i * CELL - x) ** 2 + (j * CELL - y) ** 2) / (REACH * REACH)), k = i + j * nx;
        u[k] = Math.max(-26, Math.min(26, u[k] + dx * w));
        v[k] = Math.max(-26, Math.min(26, v[k] + dy * w));
      }
    }
  };

  const step = dt => {
    let most = 0;
    const fade = Math.pow(.965, dt), ax = nx - 1.001, ay = ny - 1.001;
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
      const gx = Math.max(0, Math.min(ax, i - u[k] * dt / CELL)), gy = Math.max(0, Math.min(ay, j - v[k] * dt / CELL));
      const a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b, q = a + b * nx;
      u2[k] = ((u[q] * (1 - fx) + u[q + 1] * fx) * (1 - fy) + (u[q + nx] * (1 - fx) + u[q + nx + 1] * fx) * fy) * fade;
      v2[k] = ((v[q] * (1 - fx) + v[q + 1] * fx) * (1 - fy) + (v[q + nx] * (1 - fx) + v[q + nx + 1] * fx) * fy) * fade;
    }
    [u, u2] = [u2, u]; [v, v2] = [v2, v];
    // Keep the flow swirling instead of piling up
    for (let j = 1; j < ny - 1; j++) for (let i = 1, k = 1 + j * nx; i < nx - 1; i++, k++) div[k] = (u[k + 1] - u[k - 1] + v[k + nx] - v[k - nx]) / 2;
    p.fill(0);
    for (let n = 0; n < 10; n++) for (let j = 1; j < ny - 1; j++) for (let i = 1, k = 1 + j * nx; i < nx - 1; i++, k++) p[k] = (p[k - 1] + p[k + 1] + p[k - nx] + p[k + nx] - div[k]) / 4;
    for (let j = 1; j < ny - 1; j++) for (let i = 1, k = 1 + j * nx; i < nx - 1; i++, k++) {
      u[k] -= (p[k + 1] - p[k - 1]) / 2;
      v[k] -= (p[k + nx] - p[k - nx]) / 2;
      most = Math.max(most, Math.abs(u[k]), Math.abs(v[k]));
    }
    return most;
  };

  /* ---------- Things that move: home position, offset, speed ---------- */
  const group = pts => ({ n: pts.length / 2, home: Float32Array.from(pts), off: new Float32Array(pts.length), vel: new Float32Array(pts.length) });
  const settle = g => { g.off.fill(0); g.vel.fill(0); };

  // tx, ty: where the group is being pulled to. hold: how tightly each bead follows.
  const move = (g, dt, ox, oy, grip, spring, damp, tx = 0, ty = 0, hold = null) => {
    let most = 0;
    const d = Math.pow(damp, dt), ax = nx - 1.001, ay = ny - 1.001, { home, off, vel } = g;
    for (let i = 0; i < g.n * 2; i += 2) {
      const gx = Math.max(0, Math.min(ax, (home[i] + off[i] + ox) / CELL)), gy = Math.max(0, Math.min(ay, (home[i + 1] + off[i + 1] + oy) / CELL));
      const a = gx | 0, b = gy | 0, fx = gx - a, fy = gy - b, q = a + b * nx;
      const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy, k = hold ? hold[i / 2] : spring;
      vel[i] = (vel[i] + ((u[q] * w0 + u[q + 1] * w1 + u[q + nx] * w2 + u[q + nx + 1] * w3) * grip - (off[i] - tx) * k) * dt) * d;
      vel[i + 1] = (vel[i + 1] + ((v[q] * w0 + v[q + 1] * w1 + v[q + nx] * w2 + v[q + nx + 1] * w3) * grip - (off[i + 1] - ty) * k) * dt) * d;
      off[i] += vel[i] * dt;
      off[i + 1] += vel[i + 1] * dt;
      const far = Math.max(Math.abs(off[i]), Math.abs(off[i + 1]));
      if (far > most) most = far;
    }
    return most;
  };

  /* ---------- Drawing ---------- */
  const skyEnds = () => {
    const el = hero.offsetParent ? horizon : document.querySelector('.view:not([hidden]) .strip');
    return el ? el.getBoundingClientRect().bottom : 0;
  };

  const paintDots = () => {
    const line = skyEnds(), { home, off, vel, n } = dots;
    back.room(n);
    const d = back.data;
    for (let i = 0, o = 0; i < n * 2; i += 2, o += SIZE) {
      const y = home[i + 1] + off[i + 1], sky = y < line, s = Math.min(1, Math.hypot(vel[i], vel[i + 1]) / 5);
      const ink = s > .04 && (night || !sky) ? BLUE : base;
      d[o] = home[i] + off[i]; d[o + 1] = y;
      d[o + 2] = vel[i] * 2.4; d[o + 3] = vel[i + 1] * 2.4;
      d[o + 4] = 1.2 + s;
      d[o + 5] = ink[0] / 255; d[o + 6] = ink[1] / 255; d[o + 7] = ink[2] / 255;
      d[o + 8] = sky ? .15 + s * .14 : .14 + s * .3;
    }
    back.n = n;
    back.draw();
  };

  // Beads further from where they belong are closer to blue
  const addBeads = (to, g, far, from, tx = 0, ty = 0) => {
    const d = to.data, r = g.size * .8, { home, off } = g;
    let o = to.n * SIZE;
    for (let i = 0; i < g.n * 2; i += 2, o += SIZE) {
      const t = Math.min(1, Math.hypot(off[i] - tx, off[i + 1] - ty) / far), k = t * t * (3 - 2 * t);
      d[o] = home[i] + off[i]; d[o + 1] = home[i + 1] + off[i + 1];
      d[o + 2] = d[o + 3] = 0; d[o + 4] = r;
      d[o + 5] = (from[0] + (BLUE[0] - from[0]) * k) / 255;
      d[o + 6] = (from[1] + (BLUE[1] - from[1]) * k) / 255;
      d[o + 7] = (from[2] + (BLUE[2] - from[2]) * k) / 255;
      d[o + 8] = 1;
    }
    to.n += g.n;
  };

  function paint() {
    if (!dots) return;
    if (titleOut) { front.n = 0; front.room(beads.n); addBeads(front, beads, beads.size * 26, base); front.draw(); }
    if (logoOut) {
      const { x = 0, y = 0 } = held || {};
      over.n = 0; over.room(logo[0].n + logo[1].n);
      addBeads(over, logo[0], logo[0].size * 22, plain, x, y);
      addBeads(over, logo[1], 1, BLUE, x, y);
      over.draw();
    }
    paintDots();
  }

  /* ---------- Loop: runs only while something moves ---------- */
  const tick = now => {
    // Keep real speed on slow computers by taking several small steps per picture
    const frames = Math.max(.3, Math.min(5, (now - last) / 16.7)), parts = Math.ceil(frames / 1.6), dt = frames / parts;
    last = now;
    const box = hero.getBoundingClientRect(), seen = box.width > 0 && box.bottom > 0;
    let most = 0, farTitle = 0, farLogo = 0;
    for (let i = 0; i < parts; i++) {
      most = step(dt) * 4;
      most = Math.max(most, move(dots, dt, 0, 0, .3, .02, .84));
      if (!seen || !beads) continue;
      farTitle = move(beads, dt, box.left, box.top, .3, .032, .85);
      if (!risen) continue;
      farLogo = 0;
      for (const g of logo) farLogo = Math.max(farLogo, held
        ? move(g, dt, box.left, box.top, .2, 0, .7, held.x, held.y, g.hold)
        : move(g, dt, box.left, box.top, .3, .032, .86));
    }
    if (!seen && beads) { settle(beads); logo.forEach(settle); }
    titleOut = farTitle > .5;
    logoOut = farLogo > .5 || (!!held && seen);
    show('beaded', titleOut);
    show('logo-beaded', logoOut);
    if (!held && farLogo < 30) show('dragging', false);
    paint();
    most = Math.max(most, farTitle, farLogo, held ? 1 : 0);
    quiet = most < .4 ? quiet + 1 : 0;
    raf = quiet < 20 && !document.hidden ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    quiet = 0;
    if (raf || calm.matches || !dots) return;
    last = performance.now() - 16;
    raf = requestAnimationFrame(tick);
  };

  /* ---------- Setup ---------- */
  const rest = () => {
    held = null; titleOut = logoOut = false;
    for (const name of ['beaded', 'logo-beaded', 'dragging']) show(name, false);
  };

  const fit = () => {
    W = innerWidth; H = innerHeight; dpr = Math.min(1.5, devicePixelRatio || 1);
    back.fit(W, H, dpr);
    nx = Math.ceil(W / CELL) + 2; ny = Math.ceil(H / CELL) + 2;
    [u, v, u2, v2, p, div] = Array.from({ length: 6 }, () => new Float32Array(nx * ny));
    const pts = [];
    for (let j = 0, y = GAP / 2; y < H + GAP; y += GAP, j++) for (let x = j % 2 ? 0 : GAP / 2; x < W + GAP; x += GAP) pts.push(x, y);
    dots = group(pts);
  };

  // Fill a drawn shape, row by row, with evenly spaced beads that touch both edges
  const grains = (pen, size, ox, oy) => {
    const px = pen.getImageData(0, 0, pen.canvas.width, pen.canvas.height), pts = [], r = size * .8;
    for (let y = r; y < px.height; y += size * .866) for (let x = 0, from = -1, row = (y | 0) * px.width; x <= px.width; x++) {
      const on = x < px.width && px.data[(row + x) * 4 + 3] > 128;
      if (on && from < 0) from = x;
      if (on || from < 0) continue;
      const a = from + r, b = x - r, n = Math.max(0, Math.ceil((b - a) / size));
      for (let k = 0; k <= n; k++) pts.push(ox + (n ? a + (b - a) * k / n : (from + x) / 2), oy + y);
      from = -1;
    }
    return Object.assign(group(pts), { size });
  };
  const sketch = (width, height) => {
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    pen.canvas.width = Math.ceil(width); pen.canvas.height = Math.ceil(height);
    return pen;
  };

  // Turn the real heading into beads, letter by letter, exactly where it sits
  const build = () => {
    const box = hero.getBoundingClientRect();
    if (!box.width) return;
    const css = getComputedStyle(title), fs = parseFloat(css.fontSize), text = title.firstChild;
    const pen = sketch(box.width, fs * 1.6 + 40);
    pen.font = `${css.fontWeight} ${fs}px ${css.fontFamily}`;
    const m = pen.measureText('d'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
    const base = title.getBoundingClientRect().top - box.top + parseFloat(css.paddingTop) + (fs - up - down) / 2 + up;
    const range = document.createRange();
    for (let i = 0; i < text.length; i++) {
      range.setStart(text, i); range.setEnd(text, i + 1);
      pen.fillText(text.data[i], range.getBoundingClientRect().left - box.left, base);
    }
    beads = grains(pen, Math.max(1.7, fs / 60), 0, 0);
    front.fit(box.width, box.height, dpr);
    over.fit(box.width, box.height, dpr);

    // The logo: its dark part and its blue dot, drawn at the size it has on the page
    const w = mark.offsetWidth, shape = new Path2D(mark.querySelector('path').getAttribute('d')), dot = new Path2D();
    dot.arc(501.5, 854.75, 132, 0, 7);
    logo = [shape, dot].map(part => {
      const ink = sketch(w, w);
      ink.scale(w / 1000, w / 1000);
      ink.fill(part);
      return grains(ink, Math.max(1.7, w / 54), mark.offsetLeft, mark.offsetTop);
    });
  };

  const setup = () => {
    rest();
    if (calm.matches) {
      cancelAnimationFrame(raf); raf = 0;
      if (dots) { back.n = 0; back.draw(); }
      return;
    }
    fit(); build(); paint();
  };

  /* ---------- Input ---------- */
  const stir = (x, y, force) => {
    if (calm.matches || !dots) return;
    if (mouse) {
      const dx = x - mouse.x, dy = y - mouse.y, n = Math.min(12, Math.ceil(Math.hypot(dx, dy) / 40));
      for (let i = 1; i <= n; i++) push(mouse.x + dx * i / n, mouse.y + dy * i / n, dx / n, dy / n, force);
    }
    mouse = { x, y };
    wake();
  };
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    touched = true;
    stir(e.clientX, e.clientY, e.buttons ? .7 : .34);   // holding the button grips harder
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse = null; });
  addEventListener('touchstart', () => { mouse = null; touched = true; }, { passive: true });
  addEventListener('touchmove', e => stir(e.touches[0].clientX, e.touches[0].clientY, .5), { passive: true });
  addEventListener('touchend', () => { mouse = null; }, { passive: true });

  // The logo rises when the home page opens. Its beads wait until it has arrived.
  mark.addEventListener('animationstart', () => { risen = false; });
  mark.addEventListener('animationend', () => { risen = true; });
  setTimeout(() => { risen = true; }, 2500);

  // Grab the logo and pull it around. Beads near the finger follow closely, the
  // rest trail behind. Letting go sends them home.
  mark.addEventListener('pointerdown', e => {
    if (e.button || calm.matches || !logo) return;
    mark.getAnimations().forEach(a => a.finish());
    mark.setPointerCapture(e.pointerId);
    const box = hero.getBoundingClientRect(), px = e.clientX - box.left, py = e.clientY - box.top;
    const l = mark.offsetLeft, t = mark.offsetTop, w = mark.offsetWidth;
    for (const g of logo) g.hold = Float32Array.from({ length: g.n }, (_, i) => .045 + .38 * Math.exp(-Math.hypot(g.home[i * 2] - px, g.home[i * 2 + 1] - py) / (w * .35)));
    // Keep it inside the top section
    held = { sx: e.clientX, sy: e.clientY, x: 0, y: 0, left: -l, right: hero.clientWidth - l - w, top: -t, bottom: hero.clientHeight - t - w };
    risen = touched = true;
    show('dragging', true);
    wake();
  });
  mark.addEventListener('pointermove', e => {
    if (!held) return;
    held.x = Math.max(held.left, Math.min(held.right, e.clientX - held.sx));
    held.y = Math.max(held.top, Math.min(held.bottom, e.clientY - held.sy));
    wake();
  });
  for (const end of ['pointerup', 'pointercancel']) mark.addEventListener(end, () => { held = null; wake(); });
  mark.addEventListener('mousedown', e => e.preventDefault());   // no text selection while dragging

  let queued = 0;
  addEventListener('scroll', () => {
    if (raf || queued || calm.matches || !dots) return;
    queued = requestAnimationFrame(() => { queued = 0; paintDots(); });
  }, { passive: true });
  addEventListener('hashchange', () => { if (dots && !calm.matches) paintDots(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  calm.addEventListener('change', setup);
  // Repaint at once, so the beads change colour together with the page
  addEventListener('themechange', () => { readTheme(); if (!calm.matches) paint(); });

  document.fonts.load('800 100px "Ubuntu Sans"').catch(() => {}).then(() => {
    let seen = '', later = 0;
    const watch = new ResizeObserver(() => {
      // A phone's address bar changes only the height; ignore that
      const now = innerWidth + 'x' + hero.offsetWidth;
      if (now === seen) return;
      const first = !seen;
      seen = now;
      // While a window is being resized, show the plain title and rebuild once it stops
      clearTimeout(later);
      if (first || !hero.offsetWidth) setup();
      else { cancelAnimationFrame(raf); raf = 0; rest(); later = setTimeout(setup, 140); }
    });
    watch.observe(hero);
    watch.observe(document.documentElement);

    // One sweep across the title and down through the logo, to show that they move
    if (!calm.matches && hero.offsetParent) setTimeout(() => {
      if (touched || scrollY > 60) return;
      const a = title.getBoundingClientRect(), b = mark.getBoundingClientRect(), t0 = performance.now();
      let part = 0;
      const sweep = t => {
        const k = (t - t0) / 1000;
        if (k > 1.7 || touched) { mouse = null; return; }
        if (k > 1 && !part) { part = 1; mouse = null; }
        if (k <= 1) stir(a.left + a.width * (.06 + k * .9), a.top + a.height * (.62 + Math.sin(k * 9) * .22), .3);
        else stir(b.left + b.width * (k - 1) / .7, b.top + b.height * (.35 + Math.sin((k - 1) * 8) * .25), .5);
        requestAnimationFrame(sweep);
      };
      requestAnimationFrame(sweep);
    }, 1700);
  });
}
