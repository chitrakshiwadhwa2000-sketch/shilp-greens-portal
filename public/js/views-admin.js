/* Committee dashboard, admin approvals, people and the audit trail. */
window.Views = window.Views || {};

Views.dashboard = async (root) => {
  const { dashboard: d } = await API.get('/dashboard');
  const cats = Object.entries(d.requests.byCategory).sort((a, b) => b[1] - a[1]);
  const max = cats.length ? cats[0][1] : 1;

  root.innerHTML = `
    <div class="head"><div><h1>Dashboard</h1>
      <div class="sub">The backlog, without scrolling three WhatsApp groups</div></div></div>

    <div class="sect">Requests</div>
    <div class="stats" style="margin-bottom:18px">
      <div class="stat"><b>${d.requests.open}</b><span>Open</span></div>
      <div class="stat"><b>${d.requests.ageing}</b><span>Past target</span></div>
      <div class="stat"><b>${d.requests.closed}</b><span>Closed</span></div>
      <div class="stat"><b>${d.requests.avgDaysToClose ?? '—'}</b><span>Avg days to close</span></div>
      <div class="stat"><b>${d.requests.avgRating ?? '—'}</b><span>Avg rating</span></div>
    </div>

    <div class="sect">Today</div>
    <div class="stats" style="margin-bottom:18px">
      <div class="stat"><b>${d.today.expectedVisitors}</b><span>Visitors expected</span></div>
      <div class="stat"><b>${d.today.insideNow}</b><span>Inside now</span></div>
      <div class="stat"><b>${d.today.ridesOffered}</b><span>Rides offered</span></div>
      <div class="stat"><b>${d.today.cabsPending}</b><span>Cabs pending</span></div>
      <div class="stat"><b>${d.events.awaitingApproval}</b><span>Events to approve</span></div>
    </div>

    <div class="sect">Community exchange</div>
    <div class="stats" style="margin-bottom:18px">
      <div class="stat"><b>${d.community.listings}</b><span>Live listings</span></div>
      <div class="stat"><b>${d.community.services}</b><span>Services offered</span></div>
      <div class="stat"><b>${d.community.lend}</b><span>Items to borrow</span></div>
      <div class="stat"><b>${d.community.exchange}</b><span>Items to pass on</span></div>
      <div class="stat"><b>${d.community.matchesMade}</b><span>Neighbours matched</span></div>
    </div>

    <div class="card pad" style="margin-bottom:18px">
      <div class="sect">Open requests by category</div>
      ${cats.length ? `<div class="bars">${cats.map(([c, n]) => `
        <div class="bar"><span>${esc(c)}</span>
          <span class="tr"><span class="fl" style="width:${Math.round(n / max * 100)}%"></span></span>
          <span class="n">${n}</span></div>`).join('')}</div>`
        : '<p class="small muted">Nothing open.</p>'}
    </div>

    <div class="sect">Oldest open</div>
    ${d.requests.oldestOpen.length
      ? `<div class="card">${d.requests.oldestOpen.map((r) => `
          <button class="item" data-nav="/request/${r._id}">
            <div class="thumb">${ICON.helpdesk}</div>
            <div class="body">
              <div class="t"><span class="mono">${esc(r.ref)}</span> ${pill(r.status)}</div>
              <div class="m">${esc(r.category)} · ${esc(r.flat)} · raised ${esc(ago(r.raisedAt))}</div>
            </div><span class="chev">${ICON.chev}</span></button>`).join('')}</div>`
      : emptyState(ICON.approve, 'Backlog is clear', 'No open requests.')}`;
};

/* ----------------------------------------------------------- approvals */
Views.approvals = async (root) => {
  const { pending } = await API.get('/registrations');
  root.innerHTML = `
    <div class="head"><div><h1>Pending approvals</h1>
      <div class="sub">Verify the registrant before granting access</div></div></div>
    ${pending.length ? `<div class="cards">${pending.map((p) => `
      <div class="card pad">
        <div class="row" style="align-items:flex-start">
          <div class="thumb">${esc(initials(p.name))}</div>
          <div class="body" style="flex:1">
            <div class="t" style="font-weight:650">${esc(p.name)} ${pill('Pending')}</div>
            <div class="m small muted">${esc(p.flat)} · ${esc(p.residentType)} ·
              submitted ${esc(ago(p.createdAt))}</div>
          </div>
        </div>
        <dl class="kv" style="margin:12px 0">
          <dt>Mobile</dt><dd>${esc(p.phone || '—')}</dd>
          <dt>Email</dt><dd>${esc(p.email)}</dd>
          <dt>Proof</dt><dd>${esc(p.proofName || 'Not attached')}</dd>
          <dt>Consent</dt><dd>${p.consent ? 'Recorded · ' + esc(p.consentVersion || '') : 'Not recorded'}</dd>
        </dl>
        <form class="f-decide" data-id="${p._id}">
          <label class="f"><span>Reason — required to reject</span>
            <input type="text" name="reason" placeholder="Could not verify the tenancy agreement."></label>
          <div class="row">
            <button class="btn" type="submit" data-decision="Active">Approve</button>
            <button class="btn danger" type="submit" data-decision="Rejected">Reject</button>
          </div>
        </form>
      </div>`).join('')}</div>`
      : emptyState(ICON.approve, 'Nothing to review',
          'New registrations appear here, oldest first.')}`;

  // Remember which button submitted, so one form can do both decisions.
  root.querySelectorAll('[data-decision]').forEach((b) => b.addEventListener('click', () => {
    b.closest('form').dataset.decision = b.dataset.decision;
  }));
  root.querySelectorAll('.f-decide').forEach((form) => onSubmit(form, async (d) => {
    const decision = form.dataset.decision || 'Active';
    if (decision === 'Rejected' && !d.reason.trim()) throw new Error('Give a reason before rejecting');
    await API.post('/registrations/' + form.dataset.id, { decision, reason: d.reason });
    toast(decision === 'Active' ? 'Approved' : 'Rejected');
    Views.approvals(root);
  }));
};

/* --------------------------------------------------------------- people */
Views.people = async (root) => {
  const { users } = await API.get('/users');
  const isAdmin = App.user.role === 'admin';
  root.innerHTML = `
    <div class="head"><div><h1>Residents and staff</h1>
      <div class="sub">${users.length} records · ${users.filter((u) => u.status === 'Active').length} active</div></div></div>
    <div class="card tablewrap"><table>
      <thead><tr><th>Name</th><th>Flat</th><th>Type</th><th>Role</th><th>Status</th>
        ${isAdmin ? '<th></th>' : ''}</tr></thead>
      <tbody>${users.map((u) => `
        <tr>
          <td><b>${esc(u.name)}</b><div class="tiny muted">${esc(u.email)}</div></td>
          <td class="mono">${esc(u.flat || '—')}</td>
          <td>${esc(u.residentType || '—')}</td>
          <td>${esc(App.roleLabel(u.role))}</td>
          <td>${pill(u.status)}</td>
          ${isAdmin ? `<td>${u.status === 'Pending' ? ''
            : `<button class="link" data-edit="${u._id}">Change</button>`}</td>` : ''}
        </tr>`).join('')}</tbody>
    </table></div>`;

  root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
    const u = users.find((x) => x._id === b.dataset.edit);
    sheet('Change ' + u.name, `
      <form id="f-user">
        <label class="f"><span>Role</span>
          <select name="role">${['resident','manager','committee','admin']
            .map((r) => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${App.roleLabel(r)}</option>`).join('')}</select></label>
        <label class="f"><span>Status</span>
          <select name="status">${['Active','Suspended']
            .map((s) => `<option ${s === u.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <button class="btn wide" type="submit">Save</button>
      </form>`, (el) => onSubmit(el.querySelector('#f-user'), async (d) => {
        await API.patch('/users/' + u._id, d);
        closeSheet(); toast('Account updated'); Views.people(root);
      }));
  }));
};

/* ----------------------------------------------------------- audit trail */
Views.audit = async (root) => {
  const { audit } = await API.get('/audit');
  root.innerHTML = `
    <div class="head"><div><h1>Audit trail</h1>
      <div class="sub">Who did what, and when. Append only.</div></div></div>
    ${audit.length ? `<div class="card tablewrap"><table>
      <thead><tr><th>When</th><th>Who</th><th>Action</th><th>On</th></tr></thead>
      <tbody>${audit.map((a) => `
        <tr>
          <td class="mono" style="white-space:nowrap">${esc(fmtDateTime(a.at))}</td>
          <td>${esc(a.actor)}<div class="tiny muted">${esc(App.roleLabel(a.actorRole))}</div></td>
          <td>${esc(a.action)}</td>
          <td>${esc(a.target || '')}${a.detail ? `<div class="tiny muted">${esc(a.detail)}</div>` : ''}</td>
        </tr>`).join('')}</tbody></table></div>`
      : emptyState(ICON.shield, 'Nothing recorded yet',
          'Approvals, assignments, status changes and closures are written here as they happen.')}`;
};
