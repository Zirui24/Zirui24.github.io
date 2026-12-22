(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const root = document.documentElement;

  function setTheme(theme) {
    root.dataset.theme = theme;
    const label = theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
    $('#theme').setAttribute('aria-label', label);
    $('#theme').title = label;
  }
  setTheme(root.dataset.theme);
  $('#theme').onclick = () => {
    setTheme(root.dataset.theme === 'light' ? 'dark' : 'light');
    try { localStorage.setItem('zl-theme', root.dataset.theme); } catch {}
  };

  const menu = $('#hamburger');
  function showNav(open) {
    $('#navigation').classList.toggle('active', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  menu.onclick = () => showNav(menu.getAttribute('aria-expanded') !== 'true');
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) showNav(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      showNav(false);
      menu.focus();
    }
  });
  const navItems = all('nav a');
  const sections = navItems.map(link => $(link.hash));
  function highlightNav() {
    const last = sections.findLastIndex(s => s.getBoundingClientRect().top < 140);
    const atEnd = scrollY + innerHeight >= root.scrollHeight - 2;
    navItems.forEach((a, i) => {
      if (i === (atEnd ? sections.length - 1 : Math.max(0, last))) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', highlightNav, { passive:true });
  highlightNav();

  const gallery = $('.gallery');
  const pictures = all('.gallery img');
  let slide = 0;
  function advance(step) {
    slide = (slide + step + pictures.length) % pictures.length;
    pictures.forEach((img, i) => { img.hidden = i !== slide; });
    $('.gallery-controls span').textContent = (slide + 1) + ' / ' + pictures.length;
    $('.gallery-controls span').setAttribute('aria-label', pictures[slide].alt);
  }
  $('.gallery-controls button:first-child').onclick = () => advance(-1);
  $('.gallery-controls button:last-child').onclick = () => advance(1);
  let startX;
  gallery.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, {passive:true});
  gallery.addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) advance(dx < 0 ? 1 : -1);
  }, {passive:true});

  const field = $('.search-box input');
  const groups = all('.pub-group');
  const papers = all('.paper');
  const fold = $('#fold');
  const status = $('#result-count');
  const visibleGroups = () => groups.filter(g => !g.hidden);
  const collapseNext = () => visibleGroups().some(g => g.open);
  function syncFold() {
    fold.textContent = collapseNext() ? 'Collapse all' : 'Expand all';
    fold.hidden = !visibleGroups().length;
  }
  groups.forEach(g => g.addEventListener('toggle', syncFold));
  fold.onclick = () => {
    const next = !collapseNext();
    visibleGroups().forEach(g => { g.open = next; });
    syncFold();
  };
  let beforeSearch;
  const normalize = value => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const index = papers.map(p => normalize([p.querySelector('.journal').firstChild.textContent,
    p.querySelector('time').textContent, p.querySelector('h4').textContent,
    p.querySelector('p').textContent, p.querySelector('h4 a').href,
    p.querySelector('.links').textContent].join(' ')));
  function search() {
    const query = normalize(field.value);
    if (query && !beforeSearch) beforeSearch = groups.map(g => g.open);
    const terms = query.split(' ');
    papers.forEach((p, i) => { p.hidden = !terms.every(t => index[i].includes(t)); });
    let selectedCount = 0;
    groups.forEach((g,i) => {
      const count = g.querySelectorAll('.paper:not([hidden])').length;
      g.hidden = count === 0;
      g.querySelector('.count').textContent = count;
      if (query) g.open = count > 0;
      else if (beforeSearch) g.open = beforeSearch[i];
      if (i < groups.length - 1) selectedCount += count;
    });
    if (!query) beforeSearch = undefined;
    $('.byline').hidden = !selectedCount;
    $('.byline span').textContent = selectedCount;
    const count = papers.filter(p => !p.hidden).length;
    status.hidden = !query;
    status.textContent = !count ? 'No matches. Try a different author, year or keyword.' :
      count + (count === 1 ? ' matching publication' : ' matching publications');
    syncFold();
  }
  const narrow = matchMedia('(max-width:540px)');
  function searchHint() {
    field.placeholder = narrow.matches ? 'Search papers' : 'Search title, author, year or venue';
  }
  searchHint();
  narrow.addEventListener('change', searchHint);
  field.addEventListener('input',search);
  search();

  // The HTML is a complete dated snapshot. Only replace it with a newer, valid profile.
  const metrics = $('.metrics');
  const isCount = n => Number.isSafeInteger(n) && n >= 0;
  function applyStats(data) {
    const keys = ['citedby','hindex','i10index'];
    const date = Date.parse(data.updated);
    if (data.scholar_id !== 's6tTk9wAAAAJ' || !Number.isFinite(date) ||
        date <= Date.parse(metrics.dataset.updated) || date > Date.now() + 86400000 ||
        !keys.every(k => isCount(data[k])) || !data.citedby || !data.publications) return;
    const years = Object.entries(data.cites_per_year || {}).sort().slice(-7);
    if (!years.length || !years.every(([y,n]) => /^20\d\d$/.test(y) && isCount(n))) return;
    const counts = papers.map(p => data.publications[p.dataset.id]?.num_citations);
    if (!counts.every(isCount) || !counts.some(n => n > 0)) return;
    const peak = Math.max(1,...years.map(pair => pair[1]));
    const bars = years.map(([year,n]) => {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = n;
      const bar = document.createElement('i');
      bar.style.height = Math.max(2,Math.round(n / peak * 60)) + 'px';
      item.append(label, bar, year);
      return item;
    });
    $('#annual').replaceChildren(...bars);
    keys.forEach(k => { $('#' + k).textContent = data[k].toLocaleString('en-US'); });
    papers.forEach((p,i) => { p.querySelector('.cites span').textContent = counts[i]; });
    metrics.dataset.updated = data.updated;
    $('#as-of').textContent = 'Google Scholar · Updated ' + new Date(date).toLocaleDateString('en-US',
      { timeZone:'UTC', month:'short', year:'numeric', day:'numeric' });
  }
  async function refresh() {
    if (!navigator.onLine) return;
    const url = 'https://raw.githubusercontent.com/Zirui24/Zirui24.github.io/google-scholar-stats/gs_data.json';
    try {
      const response = await fetch(url, {cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout(8000)});
      if (response.ok) applyStats(await response.json());
    } catch { /* Offline or unavailable. Keep the visible date and citation counts. */ }
  }
  refresh();
  setInterval(refresh, 6 * 60 * 60 * 1000);
  window.addEventListener('online',refresh);
})();
