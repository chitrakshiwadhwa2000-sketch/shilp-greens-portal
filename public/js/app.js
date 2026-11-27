/* Router, navigation and session. Hash-based so the whole app is one page. */
const App = (() => {
  const ROLE_LABEL = { resident: 'Resident', manager: 'Society manager',
                       committee: 'Committee', admin: 'Administrator' };

  const ROUTES = {
    '/login':     { view: 'login',     open: true },
    '/register':  { view: 'register',  open: true },
    '/home':      { view: 'home' },
    '/helpdesk':  { view: 'helpdesk' },
    '/request':   { view: 'request' },
    '/notices':   { view: 'notices' },
    '/visitors':  { view: 'visitors' },
    '/carpool':   { view: 'carpool' },
    '/cab':       { view: 'cab' },
    '/events':    { view: 'events' },
    '/community': { view: 'community' },
    '/directory': { view: 'directory' },
    '/dashboard': { view: 'dashboard', roles: ['manager', 'committee', 'admin'] },
    '/approvals': { view: 'approvals', roles: ['admin'] },
    '/people':    { view: 'people',    roles: ['manager', 'committee', 'admin'] },
    '/audit':     { view: 'audit',     roles: ['committee', 'admin'] },
    '/profile':   { view: 'profile' },
  };

  const state = { user: null, route: '/home' };

  /* --------------------------------------------------------- navigation */
  function navFor(role) {
    const main = [
      ['/home',      'Home',       ICON.home],
      ['/helpdesk',  role === 'resident' ? 'Helpdesk' : 'Requests', ICON.helpdesk],
      ['/community', 'Community',  ICON.handshake],
      ['/events',    'Events',     ICON.event],
    ];
    const more = [
      ['/visitors',  'Visitor passes', ICON.visitor],
      ['/carpool',   'Carpool',        ICON.carpool],
      ['/cab',       'Book a cab',     ICON.cab],
      ['/notices',   'Notice board',   ICON.notice],
      ['/directory', 'Directory',      ICON.directory],
    ];
    const admin = [];
    if (['manager', 'committee', 'admin'].includes(role)) admin.push(['/dashboard', 'Dashboard', ICON.chart]);
    if (role === 'admin') admin.push(['/approvals', 'Approvals', ICON.approve]);
    if (['manager', 'committee', 'admin'].includes(role)) admin.push(['/people', 'Residents', ICON.directory]);
    if (['committee', 'admin'].includes(role)) admin.push(['/audit', 'Audit trail', ICON.shield]);
    return { main, more, admin };
  }

  function paintNav() {
    const rail = document.getElementById('rail');
    const tabs = document.getElementById('tabbar');
    if (!state.user) { rail.hidden = true; tabs.hidden = true; return; }
    rail.hidden = false; tabs.hidden = false;

    const { main, more, admin } = navFor(state.user.role);
    // '/request/123' should light up Helpdesk, but nothing else may match loosely.
    const current = state.route === '/request' ? '/helpdesk' : state.route;
    const btn = ([path, label, icon]) => `
      <button data-nav="${path}" ${current === path ? 'aria-current="page"' : ''}>
        ${icon}<span>${label}</span></button>`;

    rail.innerHTML = main.map(btn).join('')
      + '<hr>' + more.map(btn).join('')
      + (admin.length ? '<div class="grouphead">Society</div>' + admin.map(btn).join('') : '')
      + '<hr>' + btn(['/profile', 'Profile', ICON.user]);

    const tabList = [...main, ['/profile', 'More', ICON.more]];
    tabs.innerHTML = tabList.map(([path, label, icon]) => `
      <button data-nav="${path}" ${current === path ? 'aria-current="page"' : ''}>
        <span class="ring">${icon}</span><span>${label}</span></button>`).join('');
  }

  /* -------------------------------------------------------------- render */
  async function render() {
    const main = document.getElementById('main');
    const hash = (location.hash || '#/home').slice(1);
    const [path, arg] = (() => {
      const parts = hash.split('/').filter(Boolean);
      return ['/' + (parts[0] || 'home'), parts[1]];
    })();

    const route = ROUTES[path];
    if (!route) { location.hash = '#/home'; return; }

    if (!route.open && !state.user) { location.hash = '#/login'; return; }
    if (route.open && state.user) { location.hash = '#/home'; return; }
    if (route.roles && !route.roles.includes(state.user.role)) {
      main.innerHTML = emptyState(ICON.shield, 'Not available to your role',
        'This part of the portal is restricted. Access control is enforced on the server, not only hidden here.');
      return;
    }

    state.route = path;
    document.getElementById('topbar').hidden = !state.user;
    if (state.user) {
      document.getElementById('btn-profile').textContent = initials(state.user.name);
      document.getElementById('societyline').textContent =
        (state.user.flat ? state.user.flat + ' · ' : '') + ROLE_LABEL[state.user.role];
    }
    paintNav();

    main.innerHTML = `<div class="empty"><b>Loading</b><p>One moment.</p></div>`;
    try {
      await Views[route.view](main, { id: arg });
    } catch (err) {
      main.innerHTML = errBox(err.message) +
        `<button class="btn ghost" data-nav="/home">Back to home</button>`;
    }
    window.scrollTo(0, 0);
  }

  /* -------------------------------------------------------------- events */
  document.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) { e.preventDefault(); closeSheet(); location.hash = '#' + nav.dataset.nav; }
  });
  window.addEventListener('hashchange', render);

  // The top bar only grows a dividing line once the page is scrolled, so it
  // sits flush with the background at rest.
  const topbar = document.getElementById('topbar');
  const onScroll = () => topbar.classList.toggle('stuck', window.scrollY > 4);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  document.getElementById('btn-profile').addEventListener('click',
    () => { location.hash = '#/profile'; });
  document.getElementById('btn-search').addEventListener('click',
    () => { location.hash = '#/directory'; });

  /* ---------------------------------------------------------------- boot */
  async function boot() {
    try {
      const { user } = await API.get('/auth/me');
      state.user = user;
    } catch { state.user = null; }
    if (!location.hash) location.hash = state.user ? '#/home' : '#/login';
    else render();
    if (location.hash) render();
  }

  return {
    get user() { return state.user; },
    setUser(u) { state.user = u; paintNav(); },
    go(path) { location.hash = '#' + path; },
    roleLabel: (r) => ROLE_LABEL[r] || r || '',
    boot,
  };
})();

App.boot();
