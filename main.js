// Each <section class="view"> in index.html is one page. The part after # in the
// address picks which one shows. With JavaScript off, they all show in order.
{
  const version = new URL(document.currentScript.src || location).search;   // the ?v= after main.js in index.html
  const views = [...document.querySelectorAll('.view')];
  const nav = document.getElementById('nav');
  const menu = document.getElementById('menu');
  const robots = document.getElementById('robots-btn');
  const sub = document.getElementById('robots-list');

  const setOpen = (btn, open) => btn.setAttribute('aria-expanded', open);
  const closeSub = () => { setOpen(robots, false); sub.hidden = true; };
  const closeMenu = () => { setOpen(menu, false); nav.classList.remove('open'); };

  const show = first => {
    const id = location.hash.slice(1) || 'home';
    const view = views.find(v => v.id === id) || (first && views[0]);
    if (!view) return;
    views.forEach(v => { v.hidden = v !== view; });
    document.title = view.dataset.title;
    nav.querySelectorAll('a').forEach(a => {
      if (a.hash === '#' + view.id) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    robots.parentElement.classList.toggle('on', !!sub.querySelector('[aria-current]'));
    document.getElementById('cta').hidden = view.id === 'contact';
    closeSub();
    closeMenu();
    if (first !== true) view.querySelector('h1').focus({ preventScroll: true });
    scrollTo(0, history.state?.y || 0);   // 0 for a new visit, the old place after Back or Forward
  };

  // Remember how far down each visited page was
  history.scrollRestoration = 'manual';
  let later = 0;
  const remember = () => {
    clearTimeout(later);
    try { history.replaceState({ y: Math.round(scrollY) }, ''); } catch {}
  };
  addEventListener('scroll', () => { clearTimeout(later); later = setTimeout(remember, 200); }, { passive: true });
  addEventListener('popstate', () => clearTimeout(later));
  document.addEventListener('click', e => {
    if (!e.target.closest('a')) return;
    remember();
    closeSub(); closeMenu();              // also when the link is the page you are already on
  });

  robots.addEventListener('click', () => {
    sub.hidden = !sub.hidden;
    setOpen(robots, !sub.hidden);
  });
  menu.addEventListener('click', () => setOpen(menu, nav.classList.toggle('open')));
  document.addEventListener('click', e => { if (!e.target.closest('.top')) { closeSub(); closeMenu(); } });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!sub.hidden) { closeSub(); robots.focus(); }
    else if (nav.classList.contains('open')) { closeMenu(); menu.focus(); }
  });
  const leaves = (box, close) => box.addEventListener('focusout', e => { if (e.relatedTarget && !box.contains(e.relatedTarget)) close(); });
  leaves(robots.parentElement, closeSub);
  leaves(document.querySelector('.top'), closeMenu);
  document.querySelector('.skip').addEventListener('click', e => {
    e.preventDefault();
    views.find(v => !v.hidden).querySelector('h1').focus();
  });
  addEventListener('hashchange', () => show(false));

  // Copy the email address, for people without an email app
  const copied = document.getElementById('copied');
  document.getElementById('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('redemption.ftc@gmail.com'); copied.textContent = 'Copied'; }
    catch { copied.textContent = 'Press and hold the address to copy it'; }
    setTimeout(() => { copied.textContent = ''; }, 3000);
  });

  // The robot as a picture or as a 3D model. The 3D files load only when asked for.
  const picture = document.getElementById('robot-picture');
  const model = document.getElementById('robot-model');
  const wait = model.querySelector('.wait');
  const buttons = { false: document.getElementById('as-picture'), true: document.getElementById('as-model') };
  const load = src => new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = done; s.onerror = fail;
    document.head.append(s);
  });
  let robot3D = null, starting = false;
  const start3D = async () => {
    if (starting) return;
    starting = true;
    wait.textContent = 'Loading the 3D model...';
    try {
      await Promise.all([window.showRobot3D || load('robot-3d/viewer.js' + version), window.ROBOT_3D || load('robot-3d/model.js' + version)]);
      robot3D = await window.showRobot3D(model.querySelector('canvas'), window.ROBOT_3D);
      wait.textContent = 'Drag to turn the robot';
      model.addEventListener('pointerdown', () => { wait.textContent = ''; }, { once: true });
    } catch {
      robot3D = null;
      wait.textContent = 'The 3D model could not start here. Try another browser, or use the picture.';
    }
    starting = false;
  };
  const show3D = on => {
    picture.hidden = on;
    model.hidden = !on;
    for (const k in buttons) buttons[k].setAttribute('aria-pressed', String(on) === k);
    if (on && !robot3D) start3D();
  };
  buttons.false.addEventListener('click', () => show3D(false));
  buttons.true.addEventListener('click', () => show3D(true));
  model.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && robot3D) b.dataset.view ? robot3D.view(b.dataset.view) : robot3D.zoom(+b.dataset.zoom);
  });
  model.querySelector('canvas').addEventListener('keydown', e => {
    const turn = { ArrowLeft: [-.3, 0], ArrowRight: [.3, 0], ArrowUp: [0, -.2], ArrowDown: [0, .2] }[e.key];
    if (!robot3D || !(turn || '+=-'.includes(e.key))) return;
    e.preventDefault();
    turn ? robot3D.turn(...turn) : robot3D.zoom(e.key === '-' ? 1.25 : .8);
  });

  // Side plate slider
  const range = document.getElementById('plate');
  const slide = document.querySelector('.slide');
  range.addEventListener('input', () => slide.style.setProperty('--x', range.value + '%'));

  // Numbered robot parts: pointing at a number or its line lights up both
  document.querySelectorAll('.parts').forEach(box => {
    const pins = [...box.querySelectorAll('.pins button')];
    const rows = [...box.querySelectorAll('.key li')];
    const light = i => [pins, rows].forEach(set => set.forEach((el, n) => el.classList.toggle('on', n === i)));
    [pins, rows].forEach(set => set.forEach((el, i) => el.addEventListener('pointerenter', () => light(i))));
    pins.forEach((el, i) => ['focus', 'click'].forEach(ev => el.addEventListener(ev, () => light(i))));
  });

  // Light and dark mode. The choice is remembered on this device.
  const root = document.documentElement;
  const themeBtn = document.getElementById('theme');
  const deviceDark = matchMedia('(prefers-color-scheme: dark)');
  const showTheme = () => {
    // With no choice made yet, follow the device
    if (!root.dataset.theme) { root.dataset.theme = deviceDark.matches ? 'dark' : 'light'; return; }
    const label = `Switch to ${root.dataset.theme === 'dark' ? 'light' : 'dark'} mode`;
    themeBtn.setAttribute('aria-label', label);
    themeBtn.title = label;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--sky-high').trim();
    dispatchEvent(new Event('themechange'));
  };
  const themeWatch = new MutationObserver(showTheme);
  themeWatch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  themeBtn.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  });
  deviceDark.addEventListener('change', () => {
    let chosen = null;
    try { chosen = localStorage.getItem('theme'); } catch {}
    if (!chosen) root.dataset.theme = deviceDark.matches ? 'dark' : 'light';
  });
  showTheme();

  // The logo rises when the footer comes into view
  const rise = document.querySelector('.rise');
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const sunrise = new IntersectionObserver(([e]) => rise.classList.toggle('low', !e.isIntersecting), { threshold: .35 });
    sunrise.observe(rise);
  }

  // A tab left open keeps running the old version of the site. When someone comes back
  // to it, look for a newer one and load it. Their place on the page is kept.
  const opened = Date.parse(document.lastModified);
  let looked = Date.now();
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !location.protocol.startsWith('http') || Date.now() - looked < 60000) return;
    looked = Date.now();
    try {
      const date = (await fetch(location.pathname, { method: 'HEAD', cache: 'no-cache' })).headers.get('last-modified');
      if (!date || Date.parse(date) - opened < 2000 || sessionStorage.getItem('updated') === date) return;
      sessionStorage.setItem('updated', date);     // never more than once for each version
      remember();
      location.reload();
    } catch {}                                     // offline: stay on this version
  });

  show(true);
}
