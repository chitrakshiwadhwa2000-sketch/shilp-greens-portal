/* Rendering helpers shared by every view. */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2)
  .map((w) => w[0]).join('').toUpperCase();

const pillClass = (s) => 'p-' + String(s || '').toLowerCase().replace(/[^a-z]/g, '');
const pill = (s) => `<span class="pill ${pillClass(s)}">${esc(s)}</span>`;

const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

function fmtDate(v) {
  if (!v) return '—';
  const d = new Date(v.length === 10 ? v + 'T00:00:00' : v);
  return isNaN(d) ? '—' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtDay(v) {
  if (!v) return '—';
  const d = new Date(v.length === 10 ? v + 'T00:00:00' : v);
  return isNaN(d) ? '—' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
function fmtDateTime(v) {
  if (!v) return '—';
  const d = new Date(v);
  return isNaN(d) ? '—' : d.toLocaleString(undefined,
    { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function ago(v) {
  if (!v) return '';
  const d = Math.floor((Date.now() - new Date(v).getTime()) / 86400000);
  return d <= 0 ? 'today' : d === 1 ? '1 day ago' : d + ' days ago';
}
const todayStr = () => new Date().toISOString().slice(0, 10);

let toastTimer;
function toast(msg) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = msg;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 2800);
}

/** Bottom sheet on a phone, centred dialog on a laptop. */
function sheet(title, html, onMount) {
  closeSheet();
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-h"><h3>${esc(title)}</h3>
        <button class="iconbtn" data-close aria-label="Close">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      </div>${html}</div>`;
  bg.addEventListener('click', (e) => {
    if (e.target === bg || e.target.closest('[data-close]')) closeSheet();
  });
  document.body.appendChild(bg);
  document.body.style.overflow = 'hidden';
  if (onMount) onMount(bg.querySelector('.sheet'));
  const first = bg.querySelector('input,select,textarea,button:not([data-close])');
  if (first) first.focus();
  return bg;
}
function closeSheet() {
  document.querySelectorAll('.sheet-bg').forEach((e) => e.remove());
  document.body.style.overflow = '';
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

function emptyState(icon, title, text, action) {
  return `<div class="card"><div class="empty">
    <div class="ill">${icon}</div>
    <b>${esc(title)}</b><p>${esc(text)}</p>
    ${action || ''}
  </div></div>`;
}

function errBox(msg) { return `<div class="err">${esc(msg)}</div>`; }

/** Read a form into a plain object. */
function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'file') out[el.name] = el.files && el.files[0] ? el.files[0].name : '';
    else out[el.name] = el.value;
  }
  return out;
}

/** Submit handler that shows the server's message in the form instead of an alert. */
function onSubmit(form, handler) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    const old = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Working…'; }
    form.querySelectorAll('.err').forEach((x) => x.remove());
    try {
      await handler(formData(form), form);
    } catch (err) {
      form.insertAdjacentHTML('afterbegin', errBox(err.message));
      form.scrollIntoView({ block: 'nearest' });
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = old; }
    }
  });
}
