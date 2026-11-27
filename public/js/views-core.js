/* Sign in, register, home, helpdesk, notices, profile. */
window.Views = window.Views || {};

/* ------------------------------------------------------------- sign in */
Views.login = (root) => {
  root.innerHTML = `
    <div class="auth">
      <div class="crest">SG</div>
      <div>
        <h1 style="font-size:25px">Shilp Greens</h1>
        <p class="small muted" style="margin-top:4px">
          312 flats · 4 towers · Baner, Pune
        </p>
      </div>
      <form class="card pad" id="f-login">
        <label class="f"><span>Email</span>
          <input type="email" name="email" required autocomplete="email" placeholder="you@example.com"></label>
        <label class="f"><span>Password</span>
          <input type="password" name="password" required autocomplete="current-password"></label>
        <button class="btn wide" type="submit">Sign in</button>
      </form>
      <button class="btn ghost wide" data-nav="/register">Register as a new resident</button>
      <div class="demo">
        <b>Demo accounts · password Society@2026</b>
        <button data-fill="anjali@shilpgreens.test">anjali@shilpgreens.test — resident, A-1204</button>
        <button data-fill="manager@shilpgreens.test">manager@shilpgreens.test — society manager</button>
        <button data-fill="meera@shilpgreens.test">meera@shilpgreens.test — committee</button>
        <button data-fill="admin@shilpgreens.test">admin@shilpgreens.test — administrator</button>
      </div>
      <p class="footnote">Every resident, flat and request in this portal is synthetic.
        No real resident data is held, under India's DPDP Act 2023.</p>
    </div>`;

  root.querySelectorAll('[data-fill]').forEach((b) => b.addEventListener('click', () => {
    root.querySelector('[name=email]').value = b.dataset.fill;
    root.querySelector('[name=password]').value = 'Society@2026';
    root.querySelector('[name=password]').focus();
  }));

  onSubmit(root.querySelector('#f-login'), async (d) => {
    const { user } = await API.post('/auth/login', d);
    App.setUser(user);
    App.go('/home');
    toast('Welcome back, ' + user.name.split(' ')[0]);
  });
};

/* ------------------------------------------------------------ register */
Views.register = (root) => {
  root.innerHTML = `
    <div class="auth">
      <div>
        <h1 style="font-size:23px">Create your account</h1>
        <p class="small muted" style="margin-top:5px">
          An administrator verifies your proof of residence before the account opens.
        </p>
      </div>
      <form class="card pad" id="f-reg">
        <label class="f"><span>Full name</span>
          <input type="text" name="name" required placeholder="Anjali Rao"></label>
        <div class="two">
          <label class="f"><span>Tower</span>
            <select name="tower" required>${['A','B','C','D']
              .map((t) => `<option value="${t}">Tower ${t}</option>`).join('')}</select></label>
          <label class="f"><span>Flat number</span>
            <input type="text" name="flatNumber" required placeholder="1204"></label>
        </div>
        <label class="f"><span>I am a</span>
          <select name="residentType">${['Owner','Tenant','Family member']
            .map((t) => `<option>${t}</option>`).join('')}</select></label>
        <div class="two">
          <label class="f"><span>Mobile</span>
            <input type="tel" name="phone" required placeholder="+91 98765 43210"></label>
          <label class="f"><span>Email</span>
            <input type="email" name="email" required placeholder="you@example.com"></label>
        </div>
        <label class="f"><span>Password — at least 8 characters</span>
          <input type="password" name="password" required minlength="8" autocomplete="new-password"></label>
        <label class="f"><span>Proof of residence</span>
          <input type="file" name="proofName" accept="image/*,.pdf"></label>
        <label class="check"><input type="checkbox" name="consent" required>
          <span>I consent to Shilp Greens holding my name, flat, contact details and role
          for society administration, under India's DPDP Act 2023.</span></label>
        <button class="btn wide" type="submit">Submit for approval</button>
      </form>
      <button class="btn ghost wide" data-nav="/login">Back to sign in</button>
    </div>`;

  onSubmit(root.querySelector('#f-reg'), async (d) => {
    await API.post('/auth/register', d);
    root.innerHTML = `<div class="auth">
      <div class="card pad" style="text-align:center">
        <div class="ill" style="margin:0 auto 12px;width:64px;height:64px;border-radius:50%;
          background:var(--ok-soft);color:var(--ok);display:grid;place-items:center">${ICON.approve}</div>
        <h1 style="font-size:20px">Registration submitted</h1>
        <p class="small muted" style="margin-top:8px">
          An administrator will review your proof of residence. You will be able to sign in
          once the account is approved, and told if it is not.</p>
      </div>
      <button class="btn ghost wide" data-nav="/login">Back to sign in</button></div>`;
  });
};

/* ---------------------------------------------------------------- home */
Views.home = async (root) => {
  const me = App.user;
  const [{ notices }, { requests }, { passes }, { rides }, { events }] = await Promise.all([
    API.get('/notices'), API.get('/requests'), API.get('/visitors'),
    API.get('/carpool'), API.get('/events'),
  ]);
  const myOpen = requests.filter((r) => r.status !== 'Closed');
  const todayPasses = passes.filter((p) => p.validOn === todayStr());
  const upcoming = events.filter((e) => e.status === 'Approved').slice(0, 3);

  const actions = [
    ['visitors', 'Visitor pass', ICON.visitor, todayPasses.length],
    ['helpdesk', 'Helpdesk', ICON.helpdesk, myOpen.length],
    ['carpool', 'Carpool', ICON.carpool, 0],
    ['cab', 'Book a cab', ICON.cab, 0],
    ['events', 'Events', ICON.event, 0],
    ['community', 'Community', ICON.handshake, 0],
    ['directory', 'Directory', ICON.directory, 0],
    ['notices', 'Notices', ICON.notice, 0],
  ];

  root.innerHTML = `
    <div class="head">
      <div>
        <h1>Hello, ${esc(me.name.split(' ')[0])}</h1>
        <div class="sub">${esc(me.flat || 'Society staff')} · ${esc(App.roleLabel(me.role))}</div>
      </div>
    </div>

    <div class="qa">
      ${actions.map(([r, label, icon, n]) => `
        <button data-nav="/${r}" aria-label="${esc(label)}">
          <span class="tile">${icon}${n ? `<span class="badge">${n}</span>` : ''}</span>
          <span class="lbl">${esc(label)}</span>
        </button>`).join('')}
    </div>

    ${notices.length ? `
      <div class="sectrow"><h2>Announcements</h2><div class="sp"></div>
        <button class="link" data-nav="/notices">See all</button></div>
      <div class="scroller">
        ${notices.slice(0, 5).map((n) => `
          <div class="card pad">
            <div class="row" style="gap:7px;margin-bottom:6px">
              <span class="tag">${esc(n.category || 'General')}</span>
              <span class="tiny muted">${esc(fmtDate(n.publishedAt))}</span>
            </div>
            <div style="font-weight:650;font-size:14.5px">${esc(n.title)}</div>
            <p class="small muted" style="margin-top:6px">${esc(n.body.slice(0, 130))}${n.body.length > 130 ? '…' : ''}</p>
          </div>`).join('')}
      </div>` : ''}

    ${todayPasses.length ? `
      <div class="sectrow"><h2>Expected today</h2><div class="sp"></div>
        <button class="link" data-nav="/visitors">All passes</button></div>
      <div class="card">${todayPasses.slice(0, 4).map((p) => `
        <div class="item" style="cursor:default">
          <div class="thumb">${ICON.visitor}</div>
          <div class="body">
            <div class="t">${esc(p.visitorName)} ${pill(p.status)}</div>
            <div class="m">${esc(p.purpose)} · code <span class="mono">${esc(p.code)}</span>${
              p.vehicleNo ? ' · ' + esc(p.vehicleNo) : ''}</div>
          </div>
        </div>`).join('')}</div>` : ''}

    ${myOpen.length ? `
      <div class="sectrow"><h2>Open requests</h2><div class="sp"></div>
        <button class="link" data-nav="/helpdesk">Helpdesk</button></div>
      <div class="card">${myOpen.slice(0, 4).map(requestRow).join('')}</div>` : ''}

    ${rides.length ? `
      <div class="sectrow"><h2>Rides from the gate</h2><div class="sp"></div>
        <button class="link" data-nav="/carpool">Carpool</button></div>
      <div class="card">${rides.slice(0, 3).map((r) => `
        <button class="item" data-nav="/carpool">
          <div class="thumb">${ICON.carpool}</div>
          <div class="body">
            <div class="t">${esc(r.destination)} ${r.seatsLeft ? `<span class="tag">${r.seatsLeft} seat${r.seatsLeft > 1 ? 's' : ''}</span>` : pill('Full')}</div>
            <div class="m">${esc(fmtDay(r.departOn))} at ${esc(r.departAt)} · ${esc(r.driverName)}</div>
          </div>
          <span class="chev">${ICON.chev}</span>
        </button>`).join('')}</div>` : ''}

    ${upcoming.length ? `
      <div class="sectrow"><h2>Coming up</h2><div class="sp"></div>
        <button class="link" data-nav="/events">All events</button></div>
      <div class="card">${upcoming.map((e) => `
        <button class="item" data-nav="/events">
          <div class="thumb">${ICON.event}</div>
          <div class="body">
            <div class="t">${esc(e.title)}</div>
            <div class="m">${esc(fmtDay(e.onDate))} ${esc(e.startAt)} · ${esc(e.venue)}</div>
          </div>
          <span class="chev">${ICON.chev}</span>
        </button>`).join('')}</div>` : ''}`;
};

/* ------------------------------------------------------------ helpdesk */
function requestRow(r) {
  return `<button class="item" data-nav="/request/${r._id}">
    <div class="thumb">${ICON.helpdesk}</div>
    <div class="body">
      <div class="t"><span class="mono">${esc(r.ref)}</span> ${pill(r.status)}
        ${r.ageing ? pill('Ageing') : ''}</div>
      <div class="m">${esc(r.category)} · ${esc(r.flat)} · raised ${esc(ago(r.raisedAt))}${
        r.assignee ? ' · ' + esc(r.assignee) : ''}</div>
    </div>
    <span class="chev">${ICON.chev}</span>
  </button>`;
}

Views.helpdesk = async (root, { filter = 'all' } = {}) => {
  const canSeeAll = ['manager', 'committee', 'admin'].includes(App.user.role);
  const { requests } = await API.get('/requests');
  let rows = requests;
  if (filter === 'open') rows = rows.filter((r) => r.status !== 'Closed');
  else if (filter === 'ageing') rows = rows.filter((r) => r.ageing);
  else if (filter === 'closed') rows = rows.filter((r) => r.status === 'Closed');
  else if (filter !== 'all') rows = rows.filter((r) => r.category === filter);
  if (canSeeAll) rows.sort((a, b) => (a.raisedAt || '').localeCompare(b.raisedAt || ''));

  const chips = [['all', 'All'], ['open', 'Open'], ['ageing', 'Ageing'], ['closed', 'Closed'],
    ...['Plumbing', 'Electrical', 'Lift', 'Common area', 'Security', 'Housekeeping'].map((c) => [c, c])];

  root.innerHTML = `
    <div class="head">
      <div><h1>${canSeeAll ? 'Request queue' : 'Helpdesk'}</h1>
        <div class="sub">${canSeeAll
          ? 'Oldest first, so nothing quietly ages at the bottom'
          : 'Everything you have raised for ' + esc(App.user.flat)}</div></div>
      <div class="sp"></div>
      <button class="btn yellow" id="new-req">${ICON.plus} Raise a request</button>
    </div>
    <div class="chips" style="margin-bottom:14px">
      ${chips.map(([id, label]) => `<button class="chip" data-filter="${esc(id)}"
        aria-pressed="${filter === id}">${esc(label)}</button>`).join('')}
    </div>
    ${rows.length
      ? `<div class="card">${rows.map(requestRow).join('')}</div>`
      : emptyState(ICON.helpdesk, 'Nothing here',
          canSeeAll ? 'No requests match this filter.'
            : 'When you raise a request you get a reference number straight away, and can follow it here without asking anyone.',
          `<button class="btn yellow" id="new-req-2">Raise a request</button>`)}`;

  root.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click',
    () => Views.helpdesk(root, { filter: b.dataset.filter })));
  root.querySelectorAll('#new-req, #new-req-2').forEach((b) => b.addEventListener('click', newRequestSheet));
};

function newRequestSheet() {
  sheet('Raise a request', `
    <form id="f-req">
      <label class="f"><span>Category</span>
        <select name="category" required>${['Plumbing','Electrical','Lift','Common area','Security','Housekeeping','Other']
          .map((c) => `<option>${c}</option>`).join('')}</select></label>
      <label class="f"><span>Where</span>
        <input type="text" value="${esc(App.user.flat)} — my flat" disabled></label>
      <label class="f"><span>Describe the problem</span>
        <textarea name="description" required
          placeholder="Leak under the kitchen sink since Tuesday. Water collecting in the cabinet."></textarea></label>
      <label class="f"><span>Priority</span>
        <select name="priority">${['Normal','High','Low'].map((p) => `<option>${p}</option>`).join('')}</select></label>
      <label class="f"><span>Photo (optional)</span>
        <input type="file" name="photoName" accept="image/*"></label>
      <button class="btn wide" type="submit">Submit request</button>
    </form>`, (el) => {
    onSubmit(el.querySelector('#f-req'), async (d) => {
      const { request } = await API.post('/requests', d);
      closeSheet();
      toast(request.ref + ' raised');
      App.go('/request/' + request._id);
    });
  });
}

/* ------------------------------------------------------ request detail */
Views.request = async (root, { id }) => {
  const { request: r } = await API.get('/requests/' + id);
  const canManage = ['manager', 'admin'].includes(App.user.role);
  const mine = r.raisedById === App.user._id;
  const closedDays = r.closedAt ? Math.floor((Date.now() - new Date(r.closedAt)) / 86400000) : null;
  const canReopen = mine && r.status === 'Closed' && closedDays !== null && closedDays <= 7;
  const canRate = mine && r.status === 'Closed' && !r.rating;
  const hist = (r.history || []).slice().reverse();

  root.innerHTML = `
    <div class="head">
      <div><h1 class="mono" style="font-size:20px">${esc(r.ref)}</h1>
        <div class="sub">${esc(r.category)} · ${esc(r.flat)}</div></div>
      <div class="sp"></div>
      ${pill(r.status)}${r.ageing ? ' ' + pill('Ageing') : ''}
    </div>

    <div class="card pad" style="margin-bottom:14px">
      <p style="font-size:14.5px">${esc(r.description)}</p>
      <dl class="kv" style="margin-top:14px">
        <dt>Raised by</dt><dd>${esc(r.raisedByName)}</dd>
        <dt>Raised</dt><dd>${esc(fmtDateTime(r.raisedAt))}</dd>
        <dt>Target</dt><dd>${r.targetDays} days for ${esc(r.category.toLowerCase())}</dd>
        <dt>Assigned to</dt><dd>${esc(r.assignee || 'Not yet assigned')}</dd>
        ${r.photoName ? `<dt>Photo</dt><dd>${esc(r.photoName)}</dd>` : ''}
        ${r.closureNote ? `<dt>Closure note</dt><dd>${esc(r.closureNote)}</dd>` : ''}
        ${r.rating ? `<dt>Rating</dt><dd>${r.rating} of 5${r.ratingComment ? ' — ' + esc(r.ratingComment) : ''}</dd>` : ''}
      </dl>
    </div>

    ${canManage ? `
      <div class="card pad" style="margin-bottom:14px">
        <div class="sect">Manage this request</div>
        <form id="f-manage">
          <label class="f"><span>Assign to</span>
            <select name="assignee"><option value="">Not assigned</option>
              ${['Ravi Kadam (plumbing)','Firoz Shaikh (electrical)','OtisCare (lift AMC)',
                 'In-house housekeeping','In-house security']
                .map((a) => `<option ${a === r.assignee ? 'selected' : ''}>${a}</option>`).join('')}
            </select></label>
          <label class="f"><span>Status</span>
            <select name="status">${['Open','Assigned','In progress','Closed']
              .map((s) => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
          <label class="f"><span>Note — required when closing</span>
            <textarea name="note" style="min-height:64px"
              placeholder="Replaced the sink trap and tested for leaks."></textarea></label>
          <button class="btn" type="submit">Save and notify resident</button>
        </form>
      </div>` : ''}

    ${canRate ? `
      <div class="card pad" style="margin-bottom:14px">
        <div class="sect">How was the work?</div>
        <div class="row" id="stars" style="gap:8px;margin-bottom:12px">
          ${[1,2,3,4,5].map((n) => `<button class="chip" data-star="${n}" aria-pressed="false"
            style="width:40px;height:40px;border-radius:50%;padding:0">${n}</button>`).join('')}
        </div>
        <form id="f-rate">
          <label class="f"><span>Comment (optional)</span>
            <input type="text" name="comment" placeholder="Quick and tidy."></label>
          <button class="btn" type="submit" disabled>Submit rating</button>
        </form>
      </div>` : ''}

    ${canReopen ? `
      <div class="card pad" style="margin-bottom:14px">
        <div class="sect">Not actually fixed?</div>
        <form id="f-reopen">
          <label class="f"><span>Reason for reopening</span>
            <input type="text" name="reason" required placeholder="The leak came back the next morning."></label>
          <button class="btn ghost" type="submit">Reopen this request</button>
        </form>
        <p class="tiny muted" style="margin-top:8px">Closed ${esc(ago(r.closedAt))}.
          A request can be reopened within 7 days, against the same reference.</p>
      </div>` : ''}

    <div class="card pad">
      <div class="sect">Status history</div>
      ${hist.map((h) => `
        <div class="tl"><div class="mk"><i></i></div>
          <div class="bd"><b>${esc(h.status)}${h.note ? ' — ' + esc(h.note) : ''}</b>
            <span>${esc(h.by)} · ${esc(fmtDateTime(h.at))}</span></div></div>`).join('')}
    </div>
    <div style="margin-top:14px"><button class="btn ghost" data-nav="/helpdesk">Back</button></div>`;

  const manage = root.querySelector('#f-manage');
  if (manage) onSubmit(manage, async (d) => {
    await API.patch('/requests/' + id, d);
    toast('Saved. The resident has been notified.');
    Views.request(root, { id });
  });

  let star = 0;
  root.querySelectorAll('[data-star]').forEach((b) => b.addEventListener('click', () => {
    star = Number(b.dataset.star);
    root.querySelectorAll('[data-star]').forEach((x) =>
      x.setAttribute('aria-pressed', String(Number(x.dataset.star) === star)));
    root.querySelector('#f-rate button').disabled = false;
  }));
  const rate = root.querySelector('#f-rate');
  if (rate) onSubmit(rate, async (d) => {
    await API.post(`/requests/${id}/rating`, { rating: star, comment: d.comment });
    toast('Thank you — rating saved.');
    Views.request(root, { id });
  });

  const reopen = root.querySelector('#f-reopen');
  if (reopen) onSubmit(reopen, async (d) => {
    await API.post(`/requests/${id}/reopen`, d);
    toast('Reopened under the same reference.');
    Views.request(root, { id });
  });
};

/* -------------------------------------------------------------- notices */
Views.notices = async (root) => {
  const { notices } = await API.get('/notices');
  const canPublish = ['committee', 'admin'].includes(App.user.role);
  root.innerHTML = `
    <div class="head">
      <div><h1>Notice board</h1>
        <div class="sub">Reaches every approved resident, not only one WhatsApp group</div></div>
      <div class="sp"></div>
      ${canPublish ? `<button class="btn yellow" id="new-notice">${ICON.plus} Publish</button>` : ''}
    </div>
    ${notices.length ? `<div class="cards">${notices.map((n) => `
      <div class="card pad">
        <div class="row" style="gap:7px;margin-bottom:7px">
          <span class="tag">${esc(n.category || 'General')}</span>
          <span class="tiny muted">${esc(fmtDate(n.publishedAt))}</span>
          <div class="sp" style="flex:1"></div>
          ${canPublish ? `<button class="link" data-del="${n._id}" style="color:var(--bad)">Withdraw</button>` : ''}
        </div>
        <div style="font-weight:650;font-size:15px">${esc(n.title)}</div>
        <p class="small" style="margin-top:7px">${esc(n.body)}</p>
        <p class="tiny muted" style="margin-top:9px">${esc(n.publishedBy)}${
          n.expiresOn ? ' · expires ' + esc(fmtDate(n.expiresOn)) : ''}</p>
      </div>`).join('')}</div>`
      : emptyState(ICON.notice, 'No notices', 'Committee members can publish one here.')}`;

  const btn = root.querySelector('#new-notice');
  if (btn) btn.addEventListener('click', () => sheet('Publish a notice', `
    <form id="f-notice">
      <label class="f"><span>Title</span>
        <input type="text" name="title" required placeholder="Water tank cleaning — 8 December"></label>
      <label class="f"><span>Category</span>
        <select name="category">${['General','Maintenance','Billing','Event','Security']
          .map((c) => `<option>${c}</option>`).join('')}</select></label>
      <label class="f"><span>Body</span>
        <textarea name="body" required
          placeholder="Supply will be off between 10am and 2pm. Please store water."></textarea></label>
      <label class="f"><span>Expires on (optional)</span>
        <input type="date" name="expiresOn"></label>
      <button class="btn wide" type="submit">Publish to all residents</button>
    </form>`, (el) => onSubmit(el.querySelector('#f-notice'), async (d) => {
      await API.post('/notices', d);
      closeSheet(); toast('Notice published'); Views.notices(root);
    })));

  root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    await API.del('/notices/' + b.dataset.del);
    toast('Notice withdrawn'); Views.notices(root);
  }));
};

/* -------------------------------------------------------------- profile */
Views.profile = async (root) => {
  const me = App.user;
  root.innerHTML = `
    <div class="head"><div><h1>Your profile</h1>
      <div class="sub">${esc(me.flat || 'Society staff')} · ${esc(App.roleLabel(me.role))}</div></div></div>

    <div class="card pad" style="margin-bottom:14px">
      <form id="f-profile">
        <label class="f"><span>Name</span><input type="text" name="name" value="${esc(me.name)}" required></label>
        <label class="f"><span>Mobile</span><input type="tel" name="phone" value="${esc(me.phone || '')}"></label>
        <label class="f"><span>About you — shown in the directory</span>
          <textarea name="bio" style="min-height:64px" placeholder="Happy to help neighbours.">${esc(me.bio || '')}</textarea></label>
        <label class="f"><span>Skills you are happy to be asked about, comma separated</span>
          <input type="text" name="skills" value="${esc((me.skills || []).join(', '))}"
            placeholder="Maths tutoring, Laptop repair, Tax filing"></label>
        <button class="btn" type="submit">Save</button>
      </form>
    </div>

    <div class="card pad" style="margin-bottom:14px">
      <div class="sect">Change password</div>
      <form id="f-pass">
        <label class="f"><span>Current password</span>
          <input type="password" name="current" required autocomplete="current-password"></label>
        <label class="f"><span>New password — at least 8 characters</span>
          <input type="password" name="next" required minlength="8" autocomplete="new-password"></label>
        <button class="btn ghost" type="submit">Update password</button>
      </form>
    </div>

    <button class="btn danger wide" id="signout">Sign out</button>`;

  onSubmit(root.querySelector('#f-profile'), async (d) => {
    const { user } = await API.put('/auth/me', {
      ...d, skills: d.skills.split(',').map((s) => s.trim()).filter(Boolean) });
    App.setUser(user); toast('Profile saved'); Views.profile(root);
  });
  onSubmit(root.querySelector('#f-pass'), async (d) => {
    await API.put('/auth/me/password', d);
    toast('Password updated'); Views.profile(root);
  });
  root.querySelector('#signout').addEventListener('click', async () => {
    await API.post('/auth/logout'); App.setUser(null); App.go('/login');
  });
};
