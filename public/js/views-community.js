/* The community exchange — what makes this portal more than a complaint box.
   Neighbours offer services, lend equipment, pass on things they no longer
   need, and ask for help. One listing shape, four uses. */
window.Views = window.Views || {};

const KIND = {
  service:  { label: 'Services',  one: 'service',  icon: () => ICON.tools,
              blurb: 'Tutoring, repairs and professional help offered by residents' },
  lend:     { label: 'Borrow',    one: 'item',     icon: () => ICON.box,
              blurb: 'Equipment neighbours are happy to lend' },
  exchange: { label: 'Exchange',  one: 'item',     icon: () => ICON.handshake,
              blurb: 'Things to pass on, sell or give away inside the society' },
  request:  { label: 'Wanted',    one: 'request',  icon: () => ICON.search,
              blurb: 'Residents asking for something rather than offering it' },
};

Views.community = async (root, { kind = 'service', q = '', mine = false } = {}) => {
  const { listings } = await API.get('/community', { kind, q, mine: mine ? 1 : '' });

  root.innerHTML = `
    <div class="head">
      <div><h1>Community exchange</h1>
        <div class="sub">312 flats is a lot of skills, tools and goodwill. This is where they meet.</div></div>
      <div class="sp"></div>
      <button class="btn yellow" id="post">${ICON.plus} Post something</button>
    </div>

    <div class="qa picker" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:20px"
      role="tablist">
      ${Object.entries(KIND).map(([k, v]) => `
        <button data-kind="${k}" role="tab" aria-pressed="${k === kind}">
          <span class="tile">${v.icon()}</span>
          <span class="lbl">${esc(v.label)}</span>
        </button>`).join('')}
    </div>

    <div class="row" style="margin-bottom:14px;gap:10px">
      <input type="search" id="q" value="${esc(q)}" placeholder="Search ${KIND[kind].label.toLowerCase()}…"
        style="flex:1;min-width:180px">
      <button class="chip" id="mine-toggle" aria-pressed="${mine}">Mine</button>
      <button class="chip" id="skills-btn">Find a skill</button>
    </div>

    <p class="small muted" style="margin:-4px 0 14px">${esc(KIND[kind].blurb)}</p>

    ${listings.length ? `<div class="cards">${listings.map(card).join('')}</div>`
      : emptyState(KIND[kind].icon(), 'Nothing posted yet',
          `Be the first to post ${kind === 'request' ? 'what you are looking for' : 'a ' + KIND[kind].one} here.`,
          `<button class="btn yellow" id="post-2">Post something</button>`)}`;

  function priceLine(l) {
    if (l.kind === 'service') return l.rateInr ? `${money(l.rateInr)} an ${esc(l.rateUnit || 'hour')}` : 'At no charge';
    if (l.kind === 'lend') return `${l.depositInr ? money(l.depositInr) + ' deposit' : 'No deposit'} · up to ${l.lendTermDays} days`;
    if (l.kind === 'exchange') return l.priceInr ? money(l.priceInr) : 'Free to take';
    return '';
  }

  function card(l) {
    return `<div class="card pad">
      <div class="row" style="align-items:flex-start">
        <div class="thumb">${KIND[l.kind].icon()}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:650;font-size:15px">${esc(l.title)}</div>
          <div class="small muted" style="margin-top:3px">
            ${esc(l.ownerName)} · ${esc(l.ownerFlat)}${l.category ? ' · ' + esc(l.category) : ''}
            ${l.rating ? ` · ★ ${l.rating}` : ''}</div>
        </div>
        ${l.status !== 'Available' ? pill(l.status) : ''}
      </div>
      ${l.description ? `<p class="small" style="margin-top:10px">${esc(l.description)}</p>` : ''}
      <div class="row" style="margin-top:10px;gap:8px">
        ${[priceLine(l), l.condition, l.availability]
          .filter(Boolean)
          .filter((v, i, a) => a.indexOf(v) === i)     // a free item said it twice
          .map((v) => `<span class="tag">${esc(v)}</span>`).join('')}
      </div>
      <div class="row" style="margin-top:12px">
        ${l.mine
          ? `<button class="btn sm" data-open="${l._id}">
               ${l.interestCount} response${l.interestCount === 1 ? '' : 's'}</button>
             <button class="btn ghost sm" data-close-listing="${l._id}">Close listing</button>`
          : l.interested
            ? `<button class="btn ghost sm" data-open="${l._id}">You responded</button>`
            : `<button class="btn sm" data-respond="${l._id}" ${l.status === 'Closed' ? 'disabled' : ''}>
                 ${l.kind === 'request' ? 'I can help' : "I'm interested"}</button>`}
      </div>
    </div>`;
  }

  /* ------------------------------------------------------------ wiring */
  root.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click',
    () => Views.community(root, { kind: b.dataset.kind, q: '', mine })));

  const search = root.querySelector('#q');
  let t;
  search.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => Views.community(root, { kind, q: search.value, mine }), 300);
  });
  root.querySelector('#mine-toggle').addEventListener('click',
    () => Views.community(root, { kind, q, mine: !mine }));
  root.querySelector('#skills-btn').addEventListener('click', skillsSheet);

  root.querySelectorAll('#post, #post-2').forEach((b) =>
    b.addEventListener('click', () => postSheet(root, kind)));

  root.querySelectorAll('[data-respond]').forEach((b) => b.addEventListener('click', () => {
    const l = listings.find((x) => x._id === b.dataset.respond);
    sheet(l.kind === 'request' ? 'Offer to help' : 'Express interest', `
      <p class="small muted" style="margin-bottom:12px">
        ${esc(l.ownerName)} in ${esc(l.ownerFlat)} will see your name, flat and message.
        Your phone number is shared only if they accept.</p>
      <form id="f-interest">
        <label class="f"><span>Message</span>
          <textarea name="message" required style="min-height:72px"
            placeholder="${l.kind === 'lend' ? 'Need it for two shelves this weekend. Can collect any evening.'
              : l.kind === 'service' ? 'Looking for two sessions a week for my daughter in class 9.'
              : 'Interested — when can I come and see it?'}"></textarea></label>
        <button class="btn wide" type="submit">Send</button>
      </form>`, (el) => onSubmit(el.querySelector('#f-interest'), async (d) => {
        await API.post(`/community/${l._id}/interest`, d);
        closeSheet(); toast('Sent to ' + l.ownerName.split(' ')[0]);
        Views.community(root, { kind, q, mine });
      }));
  }));

  root.querySelectorAll('[data-open]').forEach((b) =>
    b.addEventListener('click', () => listingSheet(root, b.dataset.open, { kind, q, mine })));

  root.querySelectorAll('[data-close-listing]').forEach((b) => b.addEventListener('click', async () => {
    await API.patch('/community/' + b.dataset.closeListing, { status: 'Closed' });
    toast('Listing closed');
    Views.community(root, { kind, q, mine });
  }));
};

/* ------------------------------------------------- one listing, in full */
async function listingSheet(root, id, state) {
  const { listing: l } = await API.get('/community/' + id);
  const mineRow = (l.interests || []).find((i) => i.userId === App.user._id);

  sheet(l.title, `
    <p class="small muted" style="margin-bottom:12px">
      ${esc(l.ownerName)} · ${esc(l.ownerFlat)}${l.category ? ' · ' + esc(l.category) : ''}</p>
    ${l.description ? `<p class="small" style="margin-bottom:14px">${esc(l.description)}</p>` : ''}

    ${l.mine ? `
      <div class="sect">Responses · ${(l.interests || []).length}</div>
      ${(l.interests || []).length ? (l.interests || []).map((i) => `
        <div class="card pad" style="margin-bottom:10px;background:var(--surface-2);box-shadow:none">
          <div class="row"><b>${esc(i.name)}</b><span class="muted small">${esc(i.flat)}</span>
            <div style="flex:1"></div>${i.state !== 'Open' ? pill(i.state) : ''}</div>
          ${i.message ? `<p class="small" style="margin-top:7px">${esc(i.message)}</p>` : ''}
          <p class="tiny muted" style="margin-top:6px">${esc(fmtDateTime(i.at))}</p>
          ${i.state === 'Open' ? `<div class="row" style="margin-top:10px">
            <button class="btn sm" data-accept="${esc(i.userId)}">Accept</button>
            <button class="btn ghost sm" data-decline="${esc(i.userId)}">Decline</button></div>` : ''}
        </div>`).join('')
        : `<p class="small muted">No responses yet. Neighbours will see this in the exchange.</p>`}`
      : mineRow ? `
        <div class="card pad" style="background:var(--surface-2);box-shadow:none">
          <div class="row"><b>Your response</b>${mineRow.state !== 'Open' ? pill(mineRow.state) : pill('Pending')}</div>
          <p class="small" style="margin-top:7px">${esc(mineRow.message || '')}</p>
          ${mineRow.state === 'Accepted' ? `
            <p class="small" style="margin-top:10px">
              ${esc(l.ownerName)} accepted. Knock on ${esc(l.ownerFlat)} or message them through the directory.</p>
            ${!mineRow.rated ? `<div class="row" style="margin-top:12px" id="rate-row">
              <span class="small muted">Rate this:</span>
              ${[1,2,3,4,5].map((n) => `<button class="chip" data-rate="${n}"
                style="width:34px;height:34px;border-radius:50%;padding:0">${n}</button>`).join('')}
            </div>` : '<p class="tiny muted" style="margin-top:10px">You rated this already.</p>'}`
            : `<p class="tiny muted" style="margin-top:8px">
                 Waiting for ${esc(l.ownerName.split(' ')[0])} to respond.</p>`}
        </div>` : ''}`,
  (el) => {
    el.querySelectorAll('[data-accept],[data-decline]').forEach((b) => b.addEventListener('click', async () => {
      const userId = b.dataset.accept || b.dataset.decline;
      const st = b.dataset.accept ? 'Accepted' : 'Declined';
      await API.post(`/community/${id}/respond`, { userId, state: st });
      closeSheet(); toast(st);
      Views.community(root, state);
    }));
    el.querySelectorAll('[data-rate]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await API.post(`/community/${id}/rate`, { rating: Number(b.dataset.rate) });
        closeSheet(); toast('Thank you — rating saved');
        Views.community(root, state);
      } catch (e) { toast(e.message); }
    }));
  });
}

/* ------------------------------------------------- post a new listing */
function postSheet(root, kind) {
  const f = (k) => `<option value="${k}" ${k === kind ? 'selected' : ''}>${KIND[k].label}</option>`;
  sheet('Post to the exchange', `
    <form id="f-listing">
      <label class="f"><span>What kind of post?</span>
        <select name="kind" id="kindsel">${Object.keys(KIND).map(f).join('')}</select></label>
      <label class="f"><span>Title</span>
        <input type="text" name="title" required placeholder="Maths tuition, CBSE class 9 to 12"></label>
      <label class="f"><span>Details</span>
        <textarea name="description"
          placeholder="Small groups of three at most, at my flat, weekday evenings."></textarea></label>
      <label class="f"><span>Category</span>
        <input type="text" name="category" list="cats" placeholder="Tutoring">
        <datalist id="cats">${['Tutoring','Repairs','Professional','Wellness','Tools','Electronics',
          'Outdoors','Baby and kids','Fitness','Books','Furniture','Other']
          .map((c) => `<option value="${c}">`).join('')}</datalist></label>

      <div id="kindfields"></div>

      <label class="f"><span>When you are available</span>
        <input type="text" name="availability" placeholder="Weekday evenings, 6-8pm"></label>
      <button class="btn wide" type="submit">Post it</button>
    </form>`, (el) => {
    const fields = el.querySelector('#kindfields');
    const sel = el.querySelector('#kindsel');
    const paint = () => {
      const k = sel.value;
      fields.innerHTML =
        k === 'service' ? `<div class="two">
            <label class="f"><span>Rate (₹) — 0 if free</span><input type="number" name="rateInr" value="0" min="0"></label>
            <label class="f"><span>Per</span><select name="rateUnit">
              ${['hour','session','month','job'].map((u) => `<option>${u}</option>`).join('')}</select></label></div>`
        : k === 'lend' ? `<div class="two">
            <label class="f"><span>Deposit (₹)</span><input type="number" name="depositInr" value="0" min="0"></label>
            <label class="f"><span>Lend for up to (days)</span><input type="number" name="lendTermDays" value="3" min="1"></label></div>`
        : k === 'exchange' ? `<div class="two">
            <label class="f"><span>Price (₹) — 0 to give away</span><input type="number" name="priceInr" value="0" min="0"></label>
            <label class="f"><span>Condition</span><select name="condition">
              ${['New','Like new','Good','Used','Free to take'].map((c) => `<option>${c}</option>`).join('')}</select></label></div>`
        : '';
    };
    sel.addEventListener('change', paint);
    paint();
    onSubmit(el.querySelector('#f-listing'), async (d) => {
      await API.post('/community', d);
      closeSheet(); toast('Posted to the exchange');
      Views.community(root, { kind: d.kind });
    });
  });
}

/* ------------------------------------------ who in the society can…? */
function skillsSheet() {
  sheet('Find a neighbour who can help', `
    <input type="search" id="skq" placeholder="geyser, maths, tax, yoga…" style="margin-bottom:14px">
    <div id="skres"><p class="small muted">Start typing to search every resident who listed a skill.</p></div>`,
  (el) => {
    const input = el.querySelector('#skq');
    const out = el.querySelector('#skres');
    let t;
    const run = async () => {
      const { people } = await API.get('/community/skills', { q: input.value });
      out.innerHTML = people.length ? people.map((p) => `
        <div class="item" style="cursor:default;padding-left:0;padding-right:0">
          <div class="thumb">${esc(initials(p.name))}</div>
          <div class="body">
            <div class="t">${esc(p.name)} <span class="muted small">${esc(p.flat)}</span></div>
            <div class="m">${(p.skills || []).map(esc).join(' · ')}</div>
          </div>
        </div>`).join('')
        : `<p class="small muted">Nobody has listed that. Try another word, or post it under
           <b>Wanted</b> and let a neighbour find you.</p>`;
    };
    input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(run, 250); });
    run();
  });
}

/* -------------------------------------------------------- directory */
Views.directory = async (root, { q = '' } = {}) => {
  const { residents } = await API.get('/directory');
  const needle = q.trim().toLowerCase();
  const rows = residents.filter((r) => !needle ||
    [r.name, r.flat, (r.skills || []).join(' ')].join(' ').toLowerCase().includes(needle));

  root.innerHTML = `
    <div class="head"><div><h1>Directory</h1>
      <div class="sub">${residents.length} active residents and staff. Contact details stay private;
        skills are shown because residents chose to publish them.</div></div></div>
    <input type="search" id="dq" value="${esc(q)}" placeholder="Name, flat or skill…" style="margin-bottom:14px">
    ${rows.length ? `<div class="card">${rows.map((r) => `
      <div class="item" style="cursor:default">
        <div class="thumb">${esc(initials(r.name))}</div>
        <div class="body">
          <div class="t">${esc(r.name)} <span class="muted small">${esc(r.flat || 'staff')}</span>
            ${r.role !== 'resident' ? `<span class="tag">${esc(App.roleLabel(r.role))}</span>` : ''}</div>
          <div class="m">${(r.skills || []).length ? (r.skills || []).map(esc).join(' · ')
            : esc(r.residentType || '')}</div>
        </div>
      </div>`).join('')}</div>`
      : emptyState(ICON.directory, 'Nobody matches', 'Try a different name, flat or skill.')}`;

  const input = root.querySelector('#dq');
  let t;
  input.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => { Views.directory(root, { q: input.value });
      const n = document.querySelector('#dq'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 300);
  });
};
