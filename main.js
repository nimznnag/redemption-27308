// Each <section class="view"> in index.html is one page. The part after # in the
// address picks which one shows. With JavaScript off, they all show in order.
{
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
    scrollTo(0, 0);
  };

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

  show(true);
}
