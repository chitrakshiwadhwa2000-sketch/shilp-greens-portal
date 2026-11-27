/* Visitor passes, carpool, cab booking, events. */
window.Views = window.Views || {};

/* -------------------------------------------------------- visitor pass */
Views.visitors = async (root) => {
  const isGate = ['manager', 'admin'].includes(App.user.role);
  const { passes } = await API.get('/visitors');
  const upcoming = passes.filter((p) => p.status === 'Expected');
  const past = passes.filter((p) => p.status !== 'Expected');

  root.innerHTML = `
    <div class="head">
      <div><h1>Visitor passes</h1>
        <div class="sub">${isGate
          ? 'Every pass for the society. Look a code up at the gate.'
          : 'Pre-approve a guest and the gate lets them in without calling you'}</div></div>
      <div class="sp"></div>
      <button class="btn yellow" id="new-pass">${ICON.plus} New pass</button>
    </div>

    ${isGate ? `
      <div class="card pad" style="margin-bottom:16px">
        <div class="sect">Gate lookup</div>
        <form id="f-gate" class="row" style="gap:10px">
          <input type="text" name="code" placeholder="6-character code" required
            style="flex:1;min-width:160px;text-transform:uppercase" maxlength="6">
          <button class="btn" type="submit">Look up</button>
        </form>
        <div id="gate-result"></div>
      </div>` : ''}

    ${upcoming.length ? `<div class="sect">Expected · ${upcoming.length}</div>
      <div class="card" style="margin-bottom:18px">${upcoming.map(passRow).join('')}</div>` : ''}
    ${past.length ? `<div class="sect">Earlier</div>
      <div class="card">${past.slice(0, 25).map(passRow).join('')}</div>` : ''}
    ${!passes.length ? emptyState(ICON.visitor, 'No passes yet',
      'Issue a pass before your guest arrives and the guard will have their name, your flat and a code to check.',
      `<button class="btn yellow" id="new-pass-2">Create a pass</button>`) : ''}`;

  function passRow(p) {
    return `<div class="item" style="cursor:default">
      <div class="thumb">${ICON.visitor}</div>
      <div class="body">
        <div class="t">${esc(p.visitorName)} ${pill(p.status)}</div>
        <div class="m">${esc(p.purpose)} · ${esc(fmtDay(p.validOn))} · ${esc(p.flat)}
          · code <span class="mono">${esc(p.code)}</span>${p.vehicleNo ? ' · ' + esc(p.vehicleNo) : ''}</div>
      </div>
      ${p.status === 'Expected' ? `<button class="btn ghost sm" data-cancel="${p._id}">Cancel</button>` : ''}
    </div>`;
  }

  root.querySelectorAll('#new-pass, #new-pass-2').forEach((b) =>
    b.addEventListener('click', () => newPassSheet(root)));

  root.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', async () => {
    try { await API.del('/visitors/' + b.dataset.cancel); toast('Pass cancelled'); Views.visitors(root); }
    catch (e) { toast(e.message); }
  }));

  const gate = root.querySelector('#f-gate');
  if (gate) onSubmit(gate, async (d) => {
    const box = root.querySelector('#gate-result');
    try {
      const { pass } = await API.get('/visitors/code/' + d.code.toUpperCase());
      box.innerHTML = `
        <div class="card pad" style="margin-top:12px;background:var(--surface-2)">
          <div class="row"><b style="font-size:16px">${esc(pass.visitorName)}</b>${pill(pass.status)}
            ${pass.expired ? pill('Expired') : ''}</div>
          <dl class="kv" style="margin-top:10px">
            <dt>Visiting</dt><dd>${esc(pass.flat)} · ${esc(pass.hostName)}</dd>
            <dt>Purpose</dt><dd>${esc(pass.purpose)}${pass.guests > 1 ? ` · ${pass.guests} people` : ''}</dd>
            <dt>Valid</dt><dd>${esc(fmtDate(pass.validOn))}</dd>
            ${pass.vehicleNo ? `<dt>Vehicle</dt><dd class="mono">${esc(pass.vehicleNo)}</dd>` : ''}
            ${pass.phone ? `<dt>Phone</dt><dd>${esc(pass.phone)}</dd>` : ''}
          </dl>
          <div class="row" style="margin-top:12px">
            <button class="btn sm" data-mark="Entered" data-id="${pass._id}">Allow entry</button>
            <button class="btn ghost sm" data-mark="Exited" data-id="${pass._id}">Record exit</button>
            <button class="btn danger sm" data-mark="Denied" data-id="${pass._id}">Deny</button>
          </div>
        </div>`;
      box.querySelectorAll('[data-mark]').forEach((btn) => btn.addEventListener('click', async () => {
        const status = btn.dataset.mark;
        let note = '';
        if (status === 'Denied') {
          note = prompt('Reason for denying entry');
          if (!note) return;
        }
        await API.patch('/visitors/' + btn.dataset.id, { status, gateNote: note });
        toast('Recorded: ' + status);
        Views.visitors(root);
      }));
    } catch (e) {
      box.innerHTML = `<div class="err" style="margin-top:12px">${esc(e.message)}</div>`;
    }
  });
};

function newPassSheet(root) {
  sheet('Pre-approve a visitor', `
    <form id="f-pass">
      <label class="f"><span>Visitor name</span>
        <input type="text" name="visitorName" required placeholder="Deepak Sharma"></label>
      <label class="f"><span>Purpose</span>
        <select name="purpose">${['Guest','Delivery','Cab','Daily help','Service','Other']
          .map((p) => `<option>${p}</option>`).join('')}</select></label>
      <div class="two">
        <label class="f"><span>Valid on</span>
          <input type="date" name="validOn" required value="${todayStr()}" min="${todayStr()}"></label>
        <label class="f"><span>How many people</span>
          <input type="number" name="guests" value="1" min="1" max="20"></label>
      </div>
      <div class="two">
        <label class="f"><span>Mobile (optional)</span><input type="tel" name="phone"></label>
        <label class="f"><span>Vehicle number (optional)</span>
          <input type="text" name="vehicleNo" placeholder="MH-12-AB-1234" style="text-transform:uppercase"></label>
      </div>
      <button class="btn wide" type="submit">Create pass</button>
    </form>`, (el) => onSubmit(el.querySelector('#f-pass'), async (d) => {
      const { pass } = await API.post('/visitors', d);
      closeSheet();
      sheet('Pass created', `
        <div class="pass">
          <div class="tiny" style="opacity:.8;text-transform:uppercase;letter-spacing:.1em">Gate code</div>
          <div class="code">${esc(pass.code)}</div>
          <div class="who">${esc(pass.visitorName)}</div>
          <div class="when">${esc(pass.purpose)} · ${esc(fmtDate(pass.validOn))} · ${esc(pass.flat)}</div>
        </div>
        <p class="small muted" style="margin-top:14px;text-align:center">
          Send this code to your visitor. The guard checks it at the gate — no phone call to you.</p>
        <button class="btn wide" style="margin-top:14px" data-close>Done</button>`);
      Views.visitors(root);
    }));
}

/* -------------------------------------------------------------- carpool */
Views.carpool = async (root, { mine = false } = {}) => {
  const { rides } = await API.get('/carpool', mine ? { mine: 1 } : {});
  root.innerHTML = `
    <div class="head">
      <div><h1>Carpool</h1>
        <div class="sub">Share a ride with a neighbour going the same way</div></div>
      <div class="sp"></div>
      <button class="btn yellow" id="offer">${ICON.plus} Offer a ride</button>
    </div>
    <div class="banner info" style="margin-bottom:14px">
      Rides are arranged between residents. The society records the offer but does not
      operate the vehicle or insure the journey.
    </div>
    <div class="chips" style="margin-bottom:14px">
      <button class="chip" data-mine="0" aria-pressed="${!mine}">All upcoming</button>
      <button class="chip" data-mine="1" aria-pressed="${mine}">My rides</button>
    </div>
    ${rides.length ? `<div class="cards">${rides.map(rideCard).join('')}</div>`
      : emptyState(ICON.carpool, 'No rides offered',
          'Browse rides offered by your neighbours, or offer one and travel together.',
          `<button class="btn yellow" id="offer-2">Offer a ride</button>`)}`;

  function rideCard(r) {
    const full = r.seatsLeft < 1;
    return `<div class="card pad">
      <div class="row" style="align-items:flex-start">
        <div class="thumb">${ICON.carpool}</div>
        <div style="flex:1;min-width:0">
          <div class="t" style="font-size:15px;font-weight:650">
            ${esc(r.origin)} → ${esc(r.destination)}</div>
          <div class="m small muted" style="margin-top:3px">
            ${esc(fmtDay(r.departOn))} at ${esc(r.departAt)} · ${esc(r.driverName)} (${esc(r.driverFlat)})</div>
        </div>
        ${r.status === 'Open' ? `<span class="tag">${r.seatsLeft} seat${r.seatsLeft === 1 ? '' : 's'}</span>` : pill(r.status)}
      </div>
      ${r.vehicle || r.notes || r.costShare ? `<p class="small muted" style="margin-top:10px">
        ${[r.vehicle, r.costShare ? money(r.costShare) + ' a head' : '', r.notes]
          .filter(Boolean).map(esc).join(' · ')}</p>` : ''}
      ${(r.riders || []).length ? `<p class="tiny muted" style="margin-top:8px">
        Riding: ${r.riders.map((x) => esc(x.name)).join(', ')}</p>` : ''}
      <div class="row" style="margin-top:12px">
        ${r.isDriver
          ? `<button class="btn ghost sm" data-cancel="${r._id}">Cancel ride</button>`
          : r.joined
            ? `<button class="btn ghost sm" data-leave="${r._id}">Leave this ride</button>`
            : `<button class="btn sm" data-join="${r._id}" ${full || r.status !== 'Open' ? 'disabled' : ''}>
                 ${full ? 'Full' : 'Request a seat'}</button>`}
      </div>
    </div>`;
  }

  root.querySelectorAll('[data-mine]').forEach((b) => b.addEventListener('click',
    () => Views.carpool(root, { mine: b.dataset.mine === '1' })));
  root.querySelectorAll('#offer, #offer-2').forEach((b) =>
    b.addEventListener('click', () => offerRideSheet(root)));

  const act = async (el, fn, msg) => { try { await fn(); toast(msg); Views.carpool(root, { mine }); }
    catch (e) { toast(e.message); } };
  root.querySelectorAll('[data-join]').forEach((b) => b.addEventListener('click',
    () => act(b, () => API.post(`/carpool/${b.dataset.join}/join`), 'Seat requested')));
  root.querySelectorAll('[data-leave]').forEach((b) => b.addEventListener('click',
    () => act(b, () => API.post(`/carpool/${b.dataset.leave}/leave`), 'You left the ride')));
  root.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click',
    () => act(b, () => API.patch(`/carpool/${b.dataset.cancel}`, { status: 'Cancelled' }), 'Ride cancelled')));
};

function offerRideSheet(root) {
  sheet('Offer a ride', `
    <form id="f-ride">
      <div class="two">
        <label class="f"><span>From</span>
          <input type="text" name="origin" required value="Shilp Greens main gate"></label>
        <label class="f"><span>To</span>
          <input type="text" name="destination" required placeholder="Hinjewadi Phase 2"></label>
      </div>
      <div class="two">
        <label class="f"><span>Date</span>
          <input type="date" name="departOn" required value="${todayStr()}" min="${todayStr()}"></label>
        <label class="f"><span>Leaving at</span>
          <input type="time" name="departAt" required value="08:45"></label>
      </div>
      <div class="two">
        <label class="f"><span>Seats available</span>
          <input type="number" name="seatsTotal" value="3" min="1" max="7"></label>
        <label class="f"><span>Cost share a head (₹)</span>
          <input type="number" name="costShare" value="0" min="0"></label>
      </div>
      <label class="f"><span>Vehicle</span>
        <input type="text" name="vehicle" placeholder="Honda City, white"></label>
      <label class="f"><span>Anything riders should know</span>
        <textarea name="notes" style="min-height:62px" placeholder="Leaving sharp. Drop at the circle."></textarea></label>
      <button class="btn wide" type="submit">Offer this ride</button>
    </form>`, (el) => onSubmit(el.querySelector('#f-ride'), async (d) => {
      await API.post('/carpool', d);
      closeSheet(); toast('Ride offered'); Views.carpool(root);
    }));
}

/* ------------------------------------------------------------ book a cab */
Views.cab = async (root) => {
  const isDesk = ['manager', 'admin'].includes(App.user.role);
  const { bookings } = await API.get('/cabs');
  root.innerHTML = `
    <div class="head">
      <div><h1>Book a cab</h1>
        <div class="sub">${isDesk
          ? 'Requests from residents, to place with the empanelled vendor'
          : 'The society office books with an empanelled vendor and sends you the driver details'}</div></div>
      <div class="sp"></div>
      <button class="btn yellow" id="new-cab">${ICON.plus} Request a cab</button>
    </div>
    ${bookings.length ? `<div class="cards">${bookings.map(cabCard).join('')}</div>`
      : emptyState(ICON.cab, 'No cab bookings',
          'Request a cab from the gate and the society office arranges it with a vendor they already use.',
          `<button class="btn yellow" id="new-cab-2">Request a cab</button>`)}`;

  function cabCard(b) {
    return `<div class="card pad">
      <div class="row" style="align-items:flex-start">
        <div class="thumb">${ICON.cab}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:650;font-size:15px">${esc(b.dropAt)}</div>
          <div class="small muted" style="margin-top:3px">
            <span class="mono">${esc(b.ref)}</span> · ${esc(fmtDateTime(b.pickupAt))}
            · from ${esc(b.pickupPoint)} · ${b.passengers} passenger${b.passengers > 1 ? 's' : ''} · ${esc(b.cabType)}</div>
        </div>
        ${pill(b.status)}
      </div>
      ${b.notes ? `<p class="small muted" style="margin-top:9px">${esc(b.notes)}</p>` : ''}
      ${b.driverName ? `<dl class="kv" style="margin-top:11px">
        <dt>Vendor</dt><dd>${esc(b.vendor || '—')}</dd>
        <dt>Driver</dt><dd>${esc(b.driverName)}${b.driverPhone ? ' · ' + esc(b.driverPhone) : ''}</dd>
        <dt>Vehicle</dt><dd class="mono">${esc(b.vehicleNo || '—')}</dd>
        ${b.fareEstimateInr ? `<dt>Estimate</dt><dd>${money(b.fareEstimateInr)}</dd>` : ''}
      </dl>` : b.fareEstimateInr ? `<p class="small muted" style="margin-top:9px">
        Estimate ${money(b.fareEstimateInr)}${b.vendor ? ' · ' + esc(b.vendor) : ''}</p>` : ''}
      <div class="row" style="margin-top:12px">
        ${isDesk && !['Completed','Cancelled'].includes(b.status)
          ? `<button class="btn sm" data-manage="${b._id}">Update booking</button>` : ''}
        ${!['Completed','Cancelled'].includes(b.status)
          ? `<button class="btn ghost sm" data-cancelcab="${b._id}">Cancel</button>` : ''}
      </div>
    </div>`;
  }

  root.querySelectorAll('#new-cab, #new-cab-2').forEach((b) =>
    b.addEventListener('click', () => newCabSheet(root)));

  root.querySelectorAll('[data-cancelcab]').forEach((b) => b.addEventListener('click', async () => {
    try { await API.post(`/cabs/${b.dataset.cancelcab}/cancel`); toast('Booking cancelled'); Views.cab(root); }
    catch (e) { toast(e.message); }
  }));

  root.querySelectorAll('[data-manage]').forEach((b) => b.addEventListener('click', () => {
    const bk = bookings.find((x) => x._id === b.dataset.manage);
    sheet('Update ' + bk.ref, `
      <form id="f-cabmanage">
        <label class="f"><span>Status</span>
          <select name="status">${['Requested','Confirmed','Driver assigned','Completed','Cancelled']
            .map((s) => `<option ${s === bk.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="f"><span>Vendor</span>
          <input type="text" name="vendor" value="${esc(bk.vendor || '')}" placeholder="Sahyadri Cabs"></label>
        <div class="two">
          <label class="f"><span>Driver name</span>
            <input type="text" name="driverName" value="${esc(bk.driverName || '')}"></label>
          <label class="f"><span>Driver phone</span>
            <input type="tel" name="driverPhone" value="${esc(bk.driverPhone || '')}"></label>
        </div>
        <div class="two">
          <label class="f"><span>Vehicle number</span>
            <input type="text" name="vehicleNo" value="${esc(bk.vehicleNo || '')}" style="text-transform:uppercase"></label>
          <label class="f"><span>Fare estimate (₹)</span>
            <input type="number" name="fareEstimateInr" value="${bk.fareEstimateInr || ''}" min="0"></label>
        </div>
        <button class="btn wide" type="submit">Save</button>
      </form>`, (el) => onSubmit(el.querySelector('#f-cabmanage'), async (d) => {
        await API.patch('/cabs/' + bk._id, d);
        closeSheet(); toast('Booking updated'); Views.cab(root);
      }));
  }));
};

function newCabSheet(root) {
  const t = new Date(Date.now() + 2 * 3600000);
  const local = new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  sheet('Request a cab', `
    <form id="f-cab">
      <label class="f"><span>Going to</span>
        <input type="text" name="dropAt" required placeholder="Pune Junction railway station"></label>
      <label class="f"><span>Pick up at</span>
        <input type="datetime-local" name="pickupAt" required value="${local}"></label>
      <div class="two">
        <label class="f"><span>Pickup point</span>
          <select name="pickupPoint">${['Main gate','Tower A lobby','Tower B lobby','Tower C lobby','Tower D lobby']
            .map((p) => `<option>${p}</option>`).join('')}</select></label>
        <label class="f"><span>Passengers</span>
          <input type="number" name="passengers" value="1" min="1" max="12"></label>
      </div>
      <label class="f"><span>Vehicle</span>
        <select name="cabType">${['Hatchback','Sedan','SUV','Tempo traveller']
          .map((c) => `<option ${c === 'Sedan' ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label class="f"><span>Anything the driver should know</span>
        <textarea name="notes" style="min-height:62px" placeholder="Two large suitcases. Senior citizen travelling."></textarea></label>
      <button class="btn wide" type="submit">Send request</button>
    </form>`, (el) => onSubmit(el.querySelector('#f-cab'), async (d) => {
      // datetime-local is wall-clock in this browser's zone; send it absolute
      // so the server never has to guess which zone the resident meant.
      if (d.pickupAt) d.pickupAt = new Date(d.pickupAt).toISOString();
      const { booking } = await API.post('/cabs', d);
      closeSheet(); toast(booking.ref + ' requested'); Views.cab(root);
    }));
}

/* --------------------------------------------------------------- events */
Views.events = async (root) => {
  const canApprove = ['committee', 'admin'].includes(App.user.role);
  const { events } = await API.get('/events');
  const pending = events.filter((e) => e.status === 'Proposed');
  const live = events.filter((e) => e.status === 'Approved');

  root.innerHTML = `
    <div class="head">
      <div><h1>Events</h1>
        <div class="sub">Anyone may propose. The committee approves before it goes on the board.</div></div>
      <div class="sp"></div>
      <button class="btn yellow" id="host">${ICON.plus} Host an event</button>
    </div>

    ${pending.length ? `<div class="sect">${canApprove ? 'Awaiting your approval' : 'Your proposals'} · ${pending.length}</div>
      <div class="cards" style="margin-bottom:18px">${pending.map(eventCard).join('')}</div>` : ''}

    ${live.length ? `<div class="sect">Coming up</div>
      <div class="cards">${live.map(eventCard).join('')}</div>` : ''}

    ${!events.length ? emptyState(ICON.event, 'Nothing planned',
      'Propose a Diwali get-together, a Saturday cricket match or a workshop. The committee approves it and the whole society sees it.',
      `<button class="btn yellow" id="host-2">Host an event</button>`) : ''}`;

  function eventCard(e) {
    return `<div class="card pad">
      <div class="row" style="align-items:flex-start">
        <div class="thumb">${ICON.event}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:650;font-size:15px">${esc(e.title)}</div>
          <div class="small muted" style="margin-top:3px">
            ${esc(fmtDay(e.onDate))} · ${esc(e.startAt)}${e.endAt ? '–' + esc(e.endAt) : ''}
            · ${esc(e.venue)}</div>
        </div>
        ${pill(e.status)}
      </div>
      ${e.description ? `<p class="small" style="margin-top:10px">${esc(e.description)}</p>` : ''}
      <p class="tiny muted" style="margin-top:9px">
        Hosted by ${esc(e.hostName)} (${esc(e.hostFlat)})
        ${e.contributionInr ? ' · ' + money(e.contributionInr) + ' a family' : ' · free'}
        · ${e.seatsLeft} of ${e.capacity} places left
        ${e.decisionNote ? ' · ' + esc(e.decisionNote) : ''}</p>
      <div class="row" style="margin-top:12px">
        ${e.status === 'Approved' ? (e.joined
          ? `<button class="btn ghost sm" data-unrsvp="${e._id}">Cancel my place</button>`
          : `<button class="btn sm" data-rsvp="${e._id}" ${e.seatsLeft < 1 ? 'disabled' : ''}>
               ${e.seatsLeft < 1 ? 'Full' : "I'll be there"}</button>`) : ''}
        ${canApprove && e.status === 'Proposed' ? `
          <button class="btn sm" data-approve="${e._id}">Approve</button>
          <button class="btn danger sm" data-reject="${e._id}">Reject</button>` : ''}
      </div>
      ${(e.attendees || []).length ? `<p class="tiny muted" style="margin-top:9px">
        Going: ${e.attendees.map((a) => esc(a.name) + (a.guests ? ` +${a.guests}` : '')).join(', ')}</p>` : ''}
    </div>`;
  }

  root.querySelectorAll('#host, #host-2').forEach((b) =>
    b.addEventListener('click', () => hostEventSheet(root)));

  const act = async (fn, msg) => { try { await fn(); toast(msg); Views.events(root); }
    catch (e) { toast(e.message); } };
  root.querySelectorAll('[data-rsvp]').forEach((b) => b.addEventListener('click', () => {
    const guests = Number(prompt('How many guests are you bringing, besides yourself?', '0') || 0);
    act(() => API.post(`/events/${b.dataset.rsvp}/rsvp`, { guests }), 'See you there');
  }));
  root.querySelectorAll('[data-unrsvp]').forEach((b) => b.addEventListener('click',
    () => act(() => API.post(`/events/${b.dataset.unrsvp}/cancel-rsvp`), 'Place released')));
  root.querySelectorAll('[data-approve]').forEach((b) => b.addEventListener('click',
    () => act(() => API.post(`/events/${b.dataset.approve}/decision`, { decision: 'Approved' }), 'Approved')));
  root.querySelectorAll('[data-reject]').forEach((b) => b.addEventListener('click', () => {
    const note = prompt('Reason for rejecting — the host will see this');
    if (!note) return;
    act(() => API.post(`/events/${b.dataset.reject}/decision`, { decision: 'Rejected', note }), 'Rejected');
  }));
};

function hostEventSheet(root) {
  sheet('Host an event', `
    <form id="f-event">
      <label class="f"><span>What is it?</span>
        <input type="text" name="title" required placeholder="Society Diwali get-together"></label>
      <label class="f"><span>Tell people what to expect</span>
        <textarea name="description" placeholder="Potluck, rangoli and music on the lawn. Bring one dish per family."></textarea></label>
      <div class="two">
        <label class="f"><span>Kind</span>
          <select name="category">${['Social','Festival','Sports','Workshop','Kids','Meeting']
            .map((c) => `<option>${c}</option>`).join('')}</select></label>
        <label class="f"><span>Where</span>
          <select name="venue">${['Clubhouse','Clubhouse lawn','Terrace','Basement parking, D wing','Play area']
            .map((v) => `<option>${v}</option>`).join('')}</select></label>
      </div>
      <div class="two">
        <label class="f"><span>Date</span>
          <input type="date" name="onDate" required value="${todayStr()}" min="${todayStr()}"></label>
        <label class="f"><span>Starts</span><input type="time" name="startAt" required value="18:30"></label>
      </div>
      <div class="two">
        <label class="f"><span>Ends</span><input type="time" name="endAt" value="21:30"></label>
        <label class="f"><span>Places</span><input type="number" name="capacity" value="50" min="1"></label>
      </div>
      <label class="f"><span>Contribution a family (₹) — 0 for free</span>
        <input type="number" name="contributionInr" value="0" min="0"></label>
      <button class="btn wide" type="submit">Send to the committee</button>
    </form>`, (el) => onSubmit(el.querySelector('#f-event'), async (d) => {
      const r = await API.post('/events', d);
      closeSheet();
      toast(r.warning || 'Proposal sent to the committee');
      Views.events(root);
    }));
}
