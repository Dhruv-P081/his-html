/* Shared UI for the Tibbi Orbit staff web prototype.
 * Pure HTML/CSS/JS, no build step. Data lives in localStorage (seeded from data.js). */
(function () {
  /* Pages live in docs/html/ and in one folder per module (docs/html/<module>/).
   * ROOT is the docs/html/ URL, worked out from this script's own address. */
  const ROOT = ((document.currentScript && document.currentScript.src) || '').replace(/assets\/ui\.js(\?.*)?$/, '');
  const R = (p) => ROOT + p;
  const relPath = () => location.href.split('#')[0].split('?')[0].replace(ROOT, '');
  const STORE_KEY = 'orbit.frd13.db.v1';
  const SESSION_KEY = 'orbit.frd13.session.v1';
  const PREF_KEY = 'orbit.frd13.prefs.v1';

  /* ---------- Data store ---------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  /* Explicit, idempotent migrations for databases saved before a seed change. Each runs once (saved.seedMigrations)
   * and only adds records whose ids are missing, so later edits and deletions by the user are kept. */
  function migrateSeed(saved) {
    let changed = false;
    saved.seedMigrations = Array.isArray(saved.seedMigrations) ? saved.seedMigrations : [];
    // aayush-v1: the handed-over Aayush hospital (company, main branch, Administration, standard accounts and
    // clinics, Hospital Super Admin role, user aayush and the assignment). No approval rule, so changes apply at once.
    const AY = window.SEED_AAYUSH;
    if (AY && !saved.seedMigrations.includes('aayush-v1')) {
      Object.keys(AY).forEach(list => {
        saved[list] = saved[list] || [];
        AY[list].forEach(rec => {
          if (saved[list].some(x => x.id === rec.id)) return;
          if (list === 'users' && saved.users.some(x => x.login === rec.login)) return;
          if (list === 'audit') { const i = saved.audit.findIndex(e => String(e.at) < rec.at); saved.audit.splice(i < 0 ? saved.audit.length : i, 0, clone(rec)); }
          else saved[list].push(clone(rec));
        });
      });
      saved.seedMigrations.push('aayush-v1');
      changed = true;
    }
    // Shared system roles show a neutral owner (no other hospital's name in a handed-over system).
    (saved.roles || []).forEach(r => { if (r.owner === 'Tibbi IT Governance') { r.owner = 'IT Governance'; changed = true; } });
    if (saved.support && saved.support.email === 'it.helpdesk@tibbihealth.example') { saved.support.email = 'it.helpdesk@tibbiorbit.example'; changed = true; }   // product helpdesk, not one hospital's domain
    return changed;
  }
  function loadDb() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        // New seed keys (for example a module added later) are added; saved keys are kept.
        let added = false;
        // Seed migrations run first: the key loop below would otherwise copy the seed's migration list as already done.
        if (migrateSeed(saved)) added = true;
        Object.keys(window.SEED).forEach(k => { if (!(k in saved)) { saved[k] = clone(window.SEED[k]); added = true; } });
        saved.modules = clone(window.SEED.modules);   // the screen catalogue always follows the code
        // Protected roles (system administrator, demo) cannot be edited, so they always follow the code.
        (window.SEED.roles || []).filter(sr => sr.protected).forEach(sr => {
          const i = saved.roles.findIndex(x => x.id === sr.id);
          if (i < 0) { saved.roles.push(clone(sr)); added = true; }
          else if (JSON.stringify(saved.roles[i].perms) !== JSON.stringify(sr.perms)) { saved.roles[i].perms = clone(sr.perms); added = true; }
        });
        // New catalogue screens are never granted automatically (ROL): only protected roles follow the code above.
        // App Settings changed shape: take the new seed but keep the saved appearance.
        if (window.SEED.appSettings && (saved.appSettings || {}).schema !== window.SEED.appSettings.schema) {
          const theme = (saved.appSettings || {}).theme;
          saved.appSettings = clone(window.SEED.appSettings);
          if (theme) saved.appSettings.theme = theme;
          added = true;
        }
        // Language settings were added later: add them without touching the rest.
        if (window.SEED.appSettings && saved.appSettings && !saved.appSettings.language) {
          saved.appSettings.language = clone(window.SEED.appSettings.language);
          added = true;
        }
        if (added) localStorage.setItem(STORE_KEY, JSON.stringify(saved));
        return saved;
      }
    } catch (e) { /* ignore */ }
    const db = clone(window.SEED);
    localStorage.setItem(STORE_KEY, JSON.stringify(db));
    return db;
  }
  const db = loadDb();
  setTimeout(() => { try { applyAutoExpiry(); } catch (e) { /* ignore */ } }, 0);
  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(db)); }
  /* Another tab saved (for example Master Data opened from a department form): take its data so open forms and
   * later saves see the new records and do not overwrite them. Pages may listen for 'orbit:dbsync' to redraw. */
  window.addEventListener('storage', (e) => {
    if (e.key !== STORE_KEY || !e.newValue) return;
    try { const n = JSON.parse(e.newValue); Object.keys(n).forEach(k => { db[k] = n[k]; }); document.dispatchEvent(new CustomEvent('orbit:dbsync')); } catch (x) { /* ignore */ }
  });
  /* Name catalogues (spoken languages, profile services, classifications): seed entries are plain names, edited ones { name, status }. */
  function catalog(key) { return (db[key] || []).map(x => typeof x === 'string' ? { name: x, status: 'Active' } : x); }

  /* ---------- Branding: colours, corners, logo (Administration > App Settings) ---------- */
  const THEMES = {
    navy: { name: 'Tibbi Navy', primary: '#1A4071', light: '#14709C', hover: '#153560', rail: '#0B2240', rail2: '#10305A', railInk: '#A6C4DC', sel: '#E5F3F8' },
    teal: { name: 'Clinical Teal', primary: '#0F5E63', light: '#17828A', hover: '#0C4F53', rail: '#0A3B3F', rail2: '#0E4A4F', railInk: '#9FCFD2', sel: '#E3F4F4' },
    indigo: { name: 'Royal Indigo', primary: '#3730A3', light: '#4F46E5', hover: '#312E81', rail: '#1E1B4B', rail2: '#272465', railInk: '#B4B2E6', sel: '#EEF0FF' },
    emerald: { name: 'Care Green', primary: '#116149', light: '#16805F', hover: '#0D4F3B', rail: '#0B3B2D', rail2: '#0F4A39', railInk: '#A3D3C1', sel: '#E4F5EE' },
    maroon: { name: 'Desert Maroon', primary: '#7A1F3D', light: '#9E2A52', hover: '#651933', rail: '#3D0F1F', rail2: '#4D1428', railInk: '#DDB0BF', sel: '#FBEAF0' },
    graphite: { name: 'Graphite', primary: '#1F2937', light: '#374151', hover: '#111827', rail: '#111827', rail2: '#1F2937', railInk: '#A5AFBE', sel: '#EEF1F5' },
  };
  const RADII = { sharp: ['8px', '6px', '6px'], default: ['14px', '9px', '9px'], rounded: ['20px', '12px', '12px'] };
  const hexMix = (a, b, t) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  /* Colours for a theme setting: a preset, or a custom primary and sidebar colour. */
  function themeColours(t) {
    t = t || {};
    if (t.preset === 'custom' && /^#[0-9a-f]{6}$/i.test(t.primary || '') && /^#[0-9a-f]{6}$/i.test(t.rail || '')) {
      return { primary: t.primary, light: hexMix(t.primary, '#ffffff', 0.22), hover: hexMix(t.primary, '#000000', 0.15), rail: t.rail, rail2: hexMix(t.rail, '#ffffff', 0.07), railInk: hexMix(t.rail, '#ffffff', 0.62), sel: hexMix(t.primary, '#ffffff', 0.9) };
    }
    return THEMES[t.preset] || THEMES.navy;
  }
  function applyBrand(t) {
    t = t || (db.appSettings || {}).theme || {};
    const st = document.documentElement.style, c = themeColours(t), r = RADII[t.radius] || RADII.default;
    st.setProperty('--r-card', r[0]); st.setProperty('--r-ctl', r[1]); st.setProperty('--r-btn', r[2]);
    const vars = { '--primary': c.primary, '--primary-light': c.light, '--primary-hover': c.hover, '--btn-start': c.primary, '--btn-end': c.primary, '--sel': c.sel, '--sel-ink': c.primary, '--rail': c.rail, '--rail-2': c.rail2, '--rail-ink': c.railInk, '--focus': c.light + '38' };
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    Object.entries(vars).forEach(([k, v]) => {
      if (!dark) st.setProperty(k, v);
      else if (/rail/.test(k)) st.setProperty(k, k === '--rail-ink' ? v : hexMix(v, '#000000', 0.45));   // dark mode keeps its own palette, only the sidebar follows the brand
      else st.removeProperty(k);
    });
  }
  /* Logo and product name shown in the sidebar, login and print headers. */
  const brandLogo = () => ((db.appSettings || {}).theme || {}).logo || R('assets/brand/logo-mark.png');
  const brandLogoFull = () => ((db.appSettings || {}).theme || {}).logo || R('assets/brand/logo-full.png');
  const brandName = () => ((db.appSettings || {}).theme || {}).name || 'Tibbi Orbit';

  /* ---------- Maintenance mode ---------- */
  const localStamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  /* { status: 'off' | 'scheduled' | 'active' | 'ended', m } for the web portal channel. */
  function maintState(channel) {
    const m = (db.appSettings || {}).maintenance;
    if (!m || !m.on || !(m.scope || []).includes(channel || 'web')) return { status: 'off', m };
    const now = localStamp();
    if (m.from && now < m.from) return { status: 'scheduled', m };
    if (m.to && now > m.to) return { status: 'ended', m };
    return { status: 'active', m };
  }
  const fmtLocal = (v) => v ? fmtDate(v.replace('T', ' ')) : 'further notice';
  function resetDb() { localStorage.removeItem(STORE_KEY); localStorage.removeItem(SESSION_KEY); location.href = R('login.html'); }
  const by = (list, id) => (db[list] || []).find(x => x.id === id);
  /* ADM-10: "now" and "today" are taken in the branch timezone of the active context, so validity dates,
   * overlaps and event times follow the branch, not the browser. */
  const nowStamp = () => {
    let tz = 'Asia/Kuwait'; try { tz = ctxTimezone(); } catch (e) { /* data not ready yet */ }
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
      const g = t => (parts.find(x => x.type === t) || {}).value;
      return `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')}`;
    } catch (e) { const d = new Date(); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; }
  };
  const today = () => nowStamp().slice(0, 10);
  const uid = (p) => p + '_' + Math.random().toString(36).slice(2, 8);

  /* ---------- Prefs (theme, favourites, recents) ---------- */
  /* Theme and language belong to the browser; favourites, recents and notification state belong to the signed-in user. */
  const allPrefs = (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch (e) { return {}; } })();
  const prefUser = (() => { try { const x = JSON.parse(localStorage.getItem(SESSION_KEY)); return x && x.userId; } catch (e) { return null; } })();
  allPrefs.byUser = allPrefs.byUser || {};
  const userPrefs = prefUser ? (allPrefs.byUser[prefUser] = allPrefs.byUser[prefUser] || {}) : {};
  const prefs = new Proxy(allPrefs, {
    get: (t, k) => (k === 'theme' ? t.theme : userPrefs[k]),
    set: (t, k, v) => { if (k === 'theme') t.theme = v; else userPrefs[k] = v; return true; },
  });
  function savePrefs() { localStorage.setItem(PREF_KEY, JSON.stringify(allPrefs)); }
  document.documentElement.setAttribute('data-theme', prefs.theme || 'light');
  applyBrand();
  new MutationObserver(() => applyBrand()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- Helpers ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ALIAS = { filter: 'funnel', help: 'circle-question-mark' };
  function icon(name, cls) {
    const I = window.ICONS || {}, A = window.ICON_ALIAS || {};
    const inner = I[ALIAS[name] || name] || I[A[name]] || I['circle'] || '';
    const flip = /^(chevrons?|arrow|arrow-big|move|corner-down|corner-up|step)-(left|right)$/.test(name) || /^(undo|redo|undo-2|redo-2|log-in|log-out|reply|forward)$/.test(name) ? ' flip-rtl' : '';
    return `<span class="ico ${cls || ''}${flip}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg></span>`;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }
  /* Soft, stable colour per person so avatars are easy to tell apart. */
  function avatarTone(name) { let h = 0; String(name || '').split('').forEach(c => { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return 'av-t' + (h % 8); }
  function initials(name) { return String(name || '?').replace(/^Dr\.?\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(); }
  function param(name) { return new URLSearchParams(location.search).get(name); }
  /* ADM-10: event times are recorded in the branch timezone of the active context and shown with its zone. */
  const TZ_ABBR = { 'Asia/Kuwait': 'AST', 'Asia/Riyadh': 'AST', 'Asia/Dubai': 'GST', 'Asia/Bahrain': 'AST', 'Asia/Qatar': 'AST', 'Asia/Muscat': 'GST' };
  function ctxTimezone() {
    try { const x = JSON.parse(localStorage.getItem(SESSION_KEY)); const b = x && x.ctx && (db.branches || []).find(y => y.id === x.ctx.branchId); return (b && b.timezone) || 'Asia/Kuwait'; } catch (e) { return 'Asia/Kuwait'; }
  }
  const tzLabel = (tz) => { tz = tz || ctxTimezone(); return (TZ_ABBR[tz] || tz) + ' (' + tz + ')'; };
  /* fmtWhen: a timestamp with its timezone abbreviation, for history, audit and reports. */
  function fmtWhen(s, tz) { if (!s) return ''; const f = fmtDate(s); return s.length > 10 ? f + ' ' + (TZ_ABBR[tz || ctxTimezone()] || '') : f; }
  function fmtDate(s) {
    if (!s) return '';
    const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s.replace(' ', 'T'));
    if (isNaN(d)) return s;
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const out = String(d.getDate()).padStart(2, '0') + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear();
    return s.length > 10 ? out + ', ' + s.slice(11, 16) : out;
  }

  const STATUS_TONE = {
    'Active': 'ok', 'Success': 'ok', 'Completed': 'ok', 'Logout': 'neutral',
    'Inactive': 'neutral', 'Superseded': 'neutral', 'Draft': 'neutral',
    'Pending activation': 'info', 'Scheduled': 'info', 'Pending separation': 'warn',
    'Locked': 'warn', 'Expiring': 'warn', 'Future': 'info', 'No access': 'warn',
    'Blocked': 'err', 'Failure': 'err', 'Denied': 'err', 'Expired': 'err', 'Separated': 'err', 'Revoked': 'neutral',
  };
  function badge(status, label) {
    const tone = STATUS_TONE[status] || 'neutral';
    return `<span class="badge b-${tone}">${esc(label || status)}</span>`;
  }

  /* ---------- Lookups ---------- */
  const L = {
    company: id => by('companies', id),
    branch: id => by('branches', id),
    dept: id => by('departments', id),
    wh: id => by('warehouses', id),
    clinic: id => by('clinics', id),
    role: id => by('roles', id),
    user: id => by('users', id),
    emp: id => by('employees', id),
    account: id => by('accounts', id),
    cName: id => (by('companies', id) || {}).name || '',
    bName: id => (by('branches', id) || {}).name || '',
    dName: id => (by('departments', id) || {}).name || '',
    wName: id => (by('warehouses', id) || {}).name || '',
    clName: id => (by('clinics', id) || {}).name || '',
    rName: id => (by('roles', id) || {}).name || '',
    uName: id => (by('users', id) || {}).displayName || '',
  };
  function tupleText(a, short) {
    const parts = [short ? (L.company(a.companyId) || {}).code : L.cName(a.companyId), short ? (L.branch(a.branchId) || {}).code : L.bName(a.branchId), L.dName(a.deptId)];
    if (a.clinicId) parts.push(L.clName(a.clinicId));
    parts.push(a.warehouseId ? L.wName(a.warehouseId) : 'No warehouse');
    return parts.join(' / ');
  }

  /* ---------- Authorization (Section 11) ---------- */
  function isActiveOn(a, day) {
    day = day || today();
    return a.status === 'Active' && a.from <= day && (!a.to || a.to >= day);
  }
  /* USR-11..USR-14: effective access end = earliest of Active To, account expiry and the HR separation cutoff.
   * HR separation ends access at the end of the last working day (next local midnight) unless HR gave an
   * explicit earlier separation time. Checked on every request, not only at sign-in. */
  function userUsable(u, day) {
    day = day || today();
    if (!u) return { ok: false, why: 'Unknown user' };
    if (u.blocked) return { ok: false, why: 'Blocked' };
    if (u.status !== 'Active') return { ok: false, why: u.status === 'Pending activation' ? 'Pending activation' : 'Inactive' };
    if (u.activeFrom && u.activeFrom > day) return { ok: false, why: 'Starts ' + fmtDate(u.activeFrom) };
    const emp = u.type === 'Employee' && u.empId ? L.emp(u.empId) : null;
    const hrCut = emp && !u.hrExempt ? (emp.separationAt ? emp.separationAt.slice(0, 10) : emp.lastWorkingDate) : null;
    const ends = [[u.activeTo, 'Active To'], [u.expiry, 'Account expiry'], [hrCut, 'HR separation']].filter(x => x[0]);
    ends.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const first = ends[0];
    if (first) {
      // separationAt is an exact time; other dates end at the end of that day.
      const sep = emp && emp.separationAt && first[1] === 'HR separation';
      if (sep ? emp.separationAt <= nowStamp() : first[0] < day) return { ok: false, why: first[1] + ' ' + fmtDate(first[0]), cutoff: first[0], source: first[1] };
    }
    return { ok: true, why: 'Active', cutoff: first ? first[0] : null, source: first ? first[1] : null };
  }
  /* First time a user is found past their cutoff, record it once (actor System) and mark the account inactive. */
  function applyAutoExpiry() {
    let changed = false;
    (db.users || []).forEach(u => {
      if (u.status !== 'Active' || u.blocked) return;
      const v = userUsable(u);
      if (v.ok || !v.source) return;
      u.status = 'Inactive'; u.inactiveReason = v.source === 'HR separation' ? 'Deactivated by HR separation' : 'Account expired';
      u.sessionsRevokedAt = Date.now(); u.updatedBy = 'System'; u.updatedAt = nowStamp(); u.version = (u.version || 1) + 1;
      db.audit.unshift({ id: 'ev_' + Date.now().toString(36) + u.id, at: nowStamp() + ':00', actor: 'System', action: v.source === 'HR separation' ? 'Deactivated by HR separation' : 'Account expired (automatic)', entity: 'User', recordId: u.id, record: u.login, scope: 'System', outcome: 'Success', reason: v.why, source: 'Scheduler', changes: [['Status', 'Active', 'Inactive']] });
      changed = true;
    });
    if (changed) save();
  }
  function assignmentUsable(a) {
    const u = L.user(a.userId), c = L.company(a.companyId), b = L.branch(a.branchId), d = L.dept(a.deptId), r = L.role(a.roleId);
    const w = a.warehouseId ? L.wh(a.warehouseId) : null, cl = a.clinicId ? L.clinic(a.clinicId) : null;
    const uv = userUsable(u);
    if (!uv.ok) return { ok: false, why: 'User: ' + uv.why };
    if (!c || c.status !== 'Active') return { ok: false, why: 'Company inactive' };
    if (!b || b.status !== 'Active') return { ok: false, why: 'Branch inactive' };
    if (!d || d.status !== 'Active') return { ok: false, why: 'Department inactive' };
    if (a.warehouseId && (!w || w.status !== 'Active')) return { ok: false, why: 'Warehouse inactive' };
    if (a.clinicId && (!cl || cl.status !== 'Active')) return { ok: false, why: 'Clinic inactive' };
    if (!r || r.status !== 'Active') return { ok: false, why: 'Role inactive' };
    if (a.status !== 'Active') return { ok: false, why: 'Assignment revoked' };
    if (a.from > today()) return { ok: false, why: 'Starts ' + fmtDate(a.from) };
    if (a.to && a.to < today()) return { ok: false, why: 'Expired ' + fmtDate(a.to) };
    return { ok: true, why: 'Active' };
  }
  const ctxKey = c => [c.companyId, c.branchId, c.deptId, c.clinicId || '', c.warehouseId || ''].join('|');
  function contextsFor(userId) {
    const seen = {};
    db.assignments.filter(a => a.userId === userId && assignmentUsable(a).ok).forEach(a => {
      const k = ctxKey(a);
      if (!seen[k]) seen[k] = { companyId: a.companyId, branchId: a.branchId, deptId: a.deptId, clinicId: a.clinicId, warehouseId: a.warehouseId, isDefault: false, roles: [] };
      seen[k].roles.push(a.roleId);
      if (a.isDefault) seen[k].isDefault = true;
    });
    return Object.values(seen);
  }
  /* MAP-05: combine permissions only for assignments with the exact same context tuple. */
  function permsFor(userId, ctx) {
    const out = {};
    if (!ctx) return out;
    db.assignments.filter(a => a.userId === userId && ctxKey(a) === ctxKey(ctx) && assignmentUsable(a).ok).forEach(a => {
      const r = L.role(a.roleId);
      Object.entries(r.perms || {}).forEach(([opt, acts]) => {
        const o = optionById(opt);
        if (o && o.warehouse && !a.warehouseId) return; // MAP-06
        out[opt] = Array.from(new Set((out[opt] || []).concat(acts)));
      });
    });
    return out;
  }
  function optionById(id) {
    for (const m of db.modules) for (const s of m.subs) for (const o of s.opts) if (o.id === id) return Object.assign({ moduleId: m.id, subId: s.id }, o);
    return null;
  }
  function can(optId, action) {
    const s = session();
    if (!s || !s.ctx) return false;
    const p = permsFor(s.userId, s.ctx)[optId] || [];
    return p.includes(action || 'view');
  }

  /* ---------- Session ---------- */
  function session() { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY)); } catch (e) { return null; } }
  function setSession(s) {
    if (s && !s.issuedAt) s.issuedAt = Date.now();
    if (s) s.lastActive = Date.now();
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  }
  /* LOG-07/LOG-08: a session ends when it was revoked (password reset, block, "Sign out other sessions")
   * or when it has been idle longer than the Entity Rule. Returns the reason, or null when still valid. */
  function sessionProblem(s) {
    const u = s && L.user(s.userId);
    if (!u) return 'ended';
    if (u.sessionsRevokedAt && (s.issuedAt || 0) < u.sessionsRevokedAt) return 'revoked';
    const mins = Number(effectiveRule('idle_timeout', s.ctx && s.ctx.branchId).value) || 15;
    if (s.lastActive && Date.now() - s.lastActive > mins * 60000) return 'idle';
    return null;
  }
  function endSession(why) {
    const s = session(), u = s && L.user(s.userId);
    if (u) audit(why === 'idle' ? 'Session expired (idle)' : why === 'revoked' ? 'Session ended (revoked)' : 'Session ended', 'Session', { id: u.id, label: u.login }, []);
    clearSession();
    location.replace(R('login.html?' + (why === 'idle' ? 'idle=1' : 'ended=1')));
  }
  function touchSession() { try { const s = JSON.parse(localStorage.getItem(SESSION_KEY)); if (s) { s.lastActive = Date.now(); localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } } catch (e) { /* ignore */ } }
  function clearSession() { localStorage.removeItem(SESSION_KEY); }
  function me() { const s = session(); return s ? L.user(s.userId) : null; }

  function audit(action, entity, rec, changes, extra) {
    const s = session();
    const u = me();
    const ev = Object.assign({
      id: 'ev_' + (1049 + db.audit.length + Math.floor(Math.random() * 10)),
      at: nowStamp() + ':' + String(new Date().getSeconds()).padStart(2, '0'),
      actor: u ? u.displayName : 'Anonymous', action, entity, recordId: rec.id, record: rec.label,
      scope: s && s.ctx ? [(L.company(s.ctx.companyId) || {}).code, (L.branch(s.ctx.branchId) || {}).code].join(' / ') : '',
      outcome: 'Success', reason: '', source: 'Web 10.20.4.18', changes: changes || [], tz: ctxTimezone(), correlationId: 'COR-' + Date.now().toString(36).toUpperCase(),
    }, extra || {});
    db.audit.unshift(ev); save();
    return ev;
  }

  /* ---------- Toasts ---------- */
  function toast(msg, kind) {
    let host = $('.toasts');
    if (!host) { host = document.createElement('div'); host.className = 'toasts'; document.body.appendChild(host); }
    const t = document.createElement('div');
    t.className = 'toast' + (kind === 'err' ? ' err' : '');
    t.innerHTML = icon(kind === 'err' ? 'circle-alert' : 'circle-check') + `<span>${esc(msg)}</span>`;
    host.appendChild(t);
    setTimeout(() => t.remove(), 3600);
  }

  /* ---------- Overlays ---------- */
  function overlay(el, onClose) {
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    document.body.appendChild(scrim); document.body.appendChild(el);
    const close = () => { scrim.remove(); el.remove(); document.removeEventListener('keydown', key); onClose && onClose(); };
    // Escape closes only the panel on top; panels underneath stay open.
    const key = (e) => { if (e.key !== 'Escape') return; const tops = Array.from(document.querySelectorAll('.drawer, .modal, .palette, .menu')); if (tops.length && tops[tops.length - 1] !== el) return; e.stopImmediatePropagation(); close(); };
    scrim.addEventListener('click', close);
    document.addEventListener('keydown', key);
    setTimeout(() => { const f = el.querySelector('input:not([type=hidden]):not([readonly]), select, textarea, button.primary'); f && f.focus(); }, 30);
    return close;
  }
  /* drawer({title, sub, body (html), foot (html), wide, onMount(el, close)}) */
  function drawer(o) {
    const el = document.createElement('aside');
    el.className = 'drawer' + (o.wide ? ' wide' : '') + (o.narrow ? ' narrow' : '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="drawer-head"><div><h2>${esc(o.title)}</h2>${o.sub ? `<div class="muted small">${o.sub}</div>` : ''}</div>
      <button class="icon-btn x" data-close aria-label="Close">${icon('x')}</button></div>
      <div class="drawer-body">${o.body || ''}</div>${o.foot ? `<div class="drawer-foot">${o.foot}</div>` : ''}`;
    const close = overlay(el, o.onClose);
    $$('[data-close]', el).forEach(b => b.addEventListener('click', close));
    o.onMount && o.onMount(el, close);
    requestAnimationFrame(() => sectionTabs(el));
    return { el, close };
  }
  /* confirm({title, body, impact:[...], tone:'danger'|'primary', confirm, reason:true, onConfirm(reason)}) */
  function confirm(o) {
    const el = document.createElement('div');
    el.className = 'modal' + (o.wide ? ' wide' : '');
    el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true');
    const tone = o.tone || 'danger';
    const tileCls = tone === 'danger' ? 'b-err' : tone === 'warn' ? 'b-warn' : 'b-info';
    el.innerHTML = `<div class="m-ico ${tileCls}">${icon(o.icon || (tone === 'danger' ? 'triangle-alert' : 'info'))}</div>
      <h2>${esc(o.title)}</h2><div class="muted">${o.body || ''}</div>
      ${o.impact && o.impact.length ? `<div class="impact"><b>Impact</b><ul>${o.impact.map(i => `<li>${i}</li>`).join('')}</ul></div>` : ''}
      ${o.extra || ''}
      ${o.reason ? `<div class="field" style="margin-top:14px"><label>Reason<span class="req">*</span></label><textarea class="input" data-reason maxlength="500" placeholder="Why is this change needed?"></textarea></div>` : ''}
      <div class="m-foot"><button class="btn" data-cancel>${esc(o.cancel || 'Cancel')}</button>
      <button class="btn ${tone === 'danger' ? 'destructive' : 'primary'}" data-ok ${o.reason ? 'disabled' : ''}>${esc(o.confirm || 'Confirm')}</button></div>`;
    const close = overlay(el);
    const ok = $('[data-ok]', el), r = $('[data-reason]', el);
    if (r) r.addEventListener('input', () => { ok.disabled = r.value.trim().length < 3; });
    $('[data-cancel]', el).addEventListener('click', close);
    ok.addEventListener('click', () => { const reason = r ? r.value.trim() : ''; close(); o.onConfirm && o.onConfirm(reason); });
    o.onMount && o.onMount(el, close);
    return close;
  }

  /* ---------- Shell ---------- */
  const ADMIN_OPTS = ['admin.org.company', 'admin.org.rules', 'admin.masters.dept', 'admin.masters.wh', 'admin.security.roles', 'admin.security.users', 'admin.users.hrfeed', 'admin.masters.feed', 'admin.security.mapping', 'admin.reports.view', 'admin.reports.audit', 'admin.system.settings'];
  function hasAnyAdmin() { return ADMIN_OPTS.some(o => can(o, 'view')); }
  /* Screens of a module the user may open (HOM-01: built from permissions, default deny). */
  function moduleScreens(m) {
    return m.subs.map(sb => ({ sub: sb, opts: sb.opts.filter(o => o.page && can(o.id, 'view')) })).filter(g => g.opts.length);
  }
  /* Modules with at least one permitted screen. Modules outside FRD v1.3 have no pages; they open the module overview. */
  /* Client demo of FRD v1.3: only modules whose screens are built (frdScope not false) appear on Home, the rail and
   * search. Other SOW modules stay in the role and access catalogue (FRD 8A) until their own FRD is delivered;
   * to add one, build its pages and remove frdScope:false for it in data.js. */
  function visibleModules() { return db.modules.filter(m => (m.status || 'Active') === 'Active' && m.frdScope !== false && moduleScreens(m).length); }
  function moduleOf(o) {
    if (o.module) return db.modules.find(m => m.id === o.module) || null;
    if (o.opt) { const x = optionById(o.opt); if (x) return db.modules.find(m => m.id === x.moduleId) || null; }
    if (o.active) return db.modules.find(m => m.home === o.active || m.subs.some(sb => sb.opts.some(x => x.page === o.active))) || null;
    return null;
  }

  function maintenanceScreen(m) {
    document.body.innerHTML = `<div class="maint-screen"><div class="maint-card">
      <img src="${esc(brandLogo())}" alt="" class="maint-logo">
      <div class="m-ico b-warn">${icon('construction')}</div>
      <h1>Under maintenance</h1>
      <p>${esc(m.msgEn || 'The system is under maintenance.')}</p>
      ${m.msgAr ? `<p dir="rtl" lang="ar" class="maint-ar">${esc(m.msgAr)}</p>` : ''}
      <div class="maint-when">${icon('clock')}<span>Expected back: <b>${esc(fmtLocal(m.to))}</b></span></div>
      <div><button class="btn" id="maintOut">${icon('log-out')} Sign out</button></div>
      <div class="xs muted" style="margin-top:14px">${esc(brandName())} · Contact the IT helpdesk if this is urgent.</div>
    </div></div>`;
    document.title = 'Under maintenance · ' + brandName();
    $('#maintOut').addEventListener('click', () => { clearSession(); location.href = R('login.html'); });
  }

  /* page({ title, subtitle, opt (required option id), module, active, crumbs, actions (html), body (html), wide, noSide }) */
  function page(o) {
    const s = session();
    const here = relPath();
    if (!s) { location.replace(R('login.html?next=' + encodeURIComponent(here + location.search))); return false; }
    const why = sessionProblem(s);
    if (why) { endSession(why); return false; }
    touchSession();
    if (!s.ctx) { location.replace(R('context.html')); return false; }
    const u = me();
    if (!u || u.status !== 'Active' || u.blocked) { clearSession(); location.replace(R('login.html?ended=1')); return false; }
    // HOM-06: context may have become invalid during the session.
    const valid = contextsFor(u.id).some(c => ctxKey(c) === ctxKey(s.ctx));
    if (!valid) { s.ctx = null; setSession(s); location.replace(R('context.html?invalid=1')); return false; }
    // Maintenance mode: only exempt roles keep working; everybody else sees the maintenance screen.
    const ms = maintState('web');
    const myRoles = (contextsFor(u.id).find(c => ctxKey(c) === ctxKey(s.ctx)) || {}).roles || [];
    const exempt = myRoles.some(r => (ms.m && ms.m.exemptRoles || []).includes(r));
    if (ms.status === 'active' && !exempt) { maintenanceScreen(ms.m); return false; }
    const maintBanner = ms.status === 'active'
      ? `<div class="banner warn" style="margin-bottom:14px">${icon('construction')}<span><b>Maintenance mode is on</b> until ${esc(fmtLocal(ms.m.to))}. Other users see the maintenance screen; your role is exempt.</span>${can('admin.system.settings', 'view') ? `<a class="btn sm" href="${R('settings.html?tab=maint')}">Manage</a>` : ''}</div>`
      : ms.status === 'scheduled' ? `<div class="banner info" style="margin-bottom:14px">${icon('calendar-clock')}<span><b>Planned maintenance</b> from ${esc(fmtLocal(ms.m.from))} to ${esc(fmtLocal(ms.m.to))}. Save your work before it starts.</span></div>` : '';
    const mod = moduleOf(o);
    // HOM-05: never rely on a hidden menu; check the option on the page itself.
    if (o.opt && !can(o.opt, 'view')) { location.replace(R('access-denied.html?from=' + encodeURIComponent(o.title))); return false; }
    if (!o.opt && mod && !moduleScreens(mod).length) { location.replace(R('access-denied.html?from=' + encodeURIComponent(o.title))); return false; }
    if (o.opt) trackRecent(o.title, here + location.search);

    const ctx = s.ctx;
    const mods = visibleModules();
    const activeKey = o.active || here;
    const co = L.company(ctx.companyId) || {}, br = L.branch(ctx.branchId) || {};
    const isOn = (x) => x.page === activeKey || x.id === o.opt;
    /* One sidebar: brand, context, search, then each module with its screen groups, then preferences and the user. */
    const navMods = mods.map(m => {
      const groups = moduleScreens(m).map(g => ({ sub: g.sub, opts: g.opts.filter(x => x.nav !== false) })).filter(g => g.opts.length);
      const ov = m.home ? `<a href="${R(m.home)}" class="sb-link ${m.home === activeKey || (m.home === here && !o.opt) ? 'on' : ''}">${icon('layout-dashboard')}<span>${mods.length > 1 ? esc(m.name) : 'Overview'}</span></a>` : '';
      return `${mods.length > 1 ? `<div class="sb-mod">${icon(m.icon)}<span>${esc(m.name)}</span></div>` : ''}${ov}
        ${groups.map(g => `<div class="sb-label">${esc(g.sub.name)}</div>${g.opts.map(x => `<a href="${R(x.page)}" class="sb-link ${isOn(x) ? 'on' : ''}">${icon(x.icon || 'circle')}<span>${esc(x.name)}</span></a>`).join('')}`).join('')}`;
    }).join('');
    const side = `<aside class="sb" aria-label="Navigation">
        <a class="sb-brand" href="${R('home.html')}"><img src="${esc(brandLogo())}" alt=""><span><b>${esc(brandName())}</b><small>Hospital administration</small></span></a><button class="icon-btn sb-close" id="sbClose" type="button" aria-label="Close menu" title="Close menu">${icon('x')}</button>
        <button class="sb-ctx" id="ctxBtn" title="Switch context" aria-haspopup="dialog">
          <span class="sb-ctx-ico">${icon('building-2')}</span>
          <span class="sb-ctx-t"><b title="${esc(co.code)}">${esc(br.name || co.name)}</b><small>${esc(co.code || '')} · ${esc(L.dName(ctx.deptId))}${ctx.warehouseId ? ' · ' + esc(L.wName(ctx.warehouseId)) : ''}</small></span>
          ${icon('chevrons-up-down', 'mute')}
        </button>
        <button class="sb-search" id="gsearch" aria-label="Search screens">${icon('search')}<span>Search</span><kbd class="kbd">⌘K</kbd></button>
        <nav class="sb-nav">
          <a href="${R('home.html')}" class="sb-link ${/home\.html$/.test(here) ? 'on' : ''}">${icon('house')}<span>Home</span></a>
          ${navMods}
        </nav>
        <div class="sb-foot">
          <div class="sb-tools">
            ${window.I18N ? I18N.switchHtml('sb-tool') : ''}
            <button class="sb-tool" id="themeBtn" aria-label="Switch light or dark" title="Light or dark">${icon(prefs.theme === 'dark' ? 'sun' : 'moon')}</button>
            <a class="sb-tool" href="${R('index.html')}" title="Screen map" aria-label="Screen map">${icon('map')}</a>
            <button class="sb-tool" id="resetDb" title="Reset demo data" aria-label="Reset demo data">${icon('rotate-ccw')}</button>
          </div>
          <button class="sb-me" id="meBtn" aria-haspopup="menu"><span class="avatar ${avatarTone(u.displayName)}" translate="no">${initials(u.displayName)}</span><span class="sb-me-t"><b>${esc(u.displayName)}</b><small>${esc(rolesLabel(u.id, ctx))}</small></span>${icon('chevrons-up-down', 'mute')}</button>
        </div>
      </aside>`;
    const crumbs = o.crumbs ? o.crumbs.map(([t, h]) => [t, h ? (/^(https?:|\.\.|\/)/.test(h) ? h : R(h)) : null])
      : [['Home', R('home.html')]].concat(mod ? [[mod.name, mod.home && mod.home !== here ? R(mod.home) : null]] : []).concat(mod && mod.home === here ? [] : [[o.title, null]]);
    document.body.innerHTML = `
    <div class="shell v3">
      ${side}
      <div class="main">
        <header class="top">
          <button class="icon-btn menu-toggle" id="menuToggle" aria-label="Menu">${icon('menu')}</button>
          <div class="crumbs">${crumbs.map(([t, h]) => h ? `<a href="${h}">${esc(t)}</a>` : `<span>${esc(t)}</span>`).join(icon('chevron-right', 'mute'))}</div>
          <div class="grow"></div>
          <span class="top-ctx small muted">${icon('clock')} ${esc(tzLabel())}</span>
          <button class="icon-btn" aria-label="Notifications" id="bellBtn">${icon('bell')}${prefs.notifSeen ? '' : '<span class="dot"></span>'}</button>
        </header>
        <main class="content ${o.wide ? 'full' : ''}" id="content">
          <div class="page-head"><div class="grow">
            <h1>${esc(o.title)}</h1>${o.subtitle ? `<div class="ph-sub">${o.subtitle}</div>` : ''}</div>
            <div class="actions">${o.actions || ''}</div></div>
          ${maintBanner}<div id="page">${o.body || ''}</div>
        </main>
      </div>
    </div>`;
    const rs = $('#resetDb'); if (rs) rs.addEventListener('click', () => confirm({ title: 'Reset demo data?', body: 'All changes you made in this prototype are removed and you are signed out.', confirm: 'Reset', onConfirm: resetDb }));
    $('#ctxBtn').addEventListener('click', openContextSwitcher);
    const flip = () => { prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark'; savePrefs(); document.documentElement.setAttribute('data-theme', prefs.theme); $('#themeBtn').innerHTML = icon(prefs.theme === 'dark' ? 'sun' : 'moon'); };
    $('#themeBtn').addEventListener('click', flip);
    /* Small screens: the sidebar opens over the page. It closes with its X button, a tap on the dimmed page, or Escape. */
    const sbScrim = document.createElement('div'); sbScrim.className = 'sb-scrim'; document.body.appendChild(sbScrim);
    const setNav = (open) => { document.body.classList.toggle('nav-open', open); $('#menuToggle').setAttribute('aria-expanded', open ? 'true' : 'false'); if (!open && document.activeElement && $('.sb') && $('.sb').contains(document.activeElement)) $('#menuToggle').focus(); };
    $('#menuToggle').setAttribute('aria-expanded', 'false');
    $('#menuToggle').addEventListener('click', () => setNav(!document.body.classList.contains('nav-open')));
    $('#sbClose').addEventListener('click', () => setNav(false));
    sbScrim.addEventListener('click', () => setNav(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && document.body.classList.contains('nav-open') && !document.querySelector('.drawer, .modal, .palette, .menu')) setNav(false); }, true);   // capture: runs before a menu or panel on top removes itself, so Escape closes only the top layer
    /* Small screens: the breadcrumb is one swipeable line, opened at its end so the current page shows. */
    const crumbBar = $('.top .crumbs');
    const crumbFit = () => { if (!crumbBar) return; const over = crumbBar.scrollWidth > crumbBar.clientWidth + 1; crumbBar.classList.toggle('ovf', over); if (over) crumbBar.scrollLeft = document.documentElement.dir === 'rtl' ? -crumbBar.scrollWidth : crumbBar.scrollWidth; };
    requestAnimationFrame(crumbFit); window.addEventListener('resize', crumbFit);
    $('#bellBtn').addEventListener('click', openNotifications);
    $('#meBtn').addEventListener('click', (e) => openUserMenu(e.currentTarget));
    $('#gsearch').addEventListener('click', openPalette);
    document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); } });
    startIdleTimer();
    return true;
  }

  /* Global search: patients (by name, MRN, Civil ID, mobile) and permitted screens. */
  /* FRD v1.3 scope: patient lists are outside this document, so search covers permitted screens only. */
  function patientHref() { return null; }
  function openPalette() {
    if ($('.palette')) return;
    const el = document.createElement('div');
    el.className = 'palette'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="p-in">${icon('search')}<input placeholder="Search screens" aria-label="Search"><span class="kbd">Esc</span></div><div class="p-list"></div>
      <div class="p-foot"><span><span class="kbd">↑</span> <span class="kbd">↓</span> to move</span><span><span class="kbd">Enter</span> to open</span><span class="grow"></span><span>Results are limited to your permissions</span></div>`;
    const close = overlay(el);
    const input = $('input', el), list = $('.p-list', el);
    let items = [], cur = 0;
    const screens = visibleModules().reduce((acc, m) => acc.concat(moduleScreens(m).reduce((a, g) => a.concat(g.opts.filter(x => x.nav !== false).map(x => ({ t: x.name, s: m.name, href: R(x.page), ic: x.icon || m.icon }))), [])), [{ t: 'Home', s: 'Tibbi Orbit', href: R('home.html'), ic: 'house' }]);
    function draw() {
      const q = input.value.trim().toLowerCase();
      const pts = (db.patients && patientHref({ id: '' }) !== null) ? db.patients.filter(p => !q || [p.name, p.mrn, p.civilId, p.mobile, p.nameAr].join(' ').toLowerCase().includes(q)).slice(0, q ? 7 : 4) : [];
      const recent = (prefs.recent || []).slice(0, 4).map(r => ({ t: r.title, s: 'Recent', href: R(r.href), ic: 'history' }));
      const scr = q ? screens.filter(x => (x.t + ' ' + x.s).toLowerCase().includes(q)).slice(0, 8) : recent.concat(screens.filter(x => !recent.some(r => r.t === x.t))).slice(0, 6);
      items = pts.map(p => ({ href: patientHref(p), html: `<span class="avatar sm ${p.gender === 'Female' ? 'av-f' : 'av-m'}">${initials(p.name)}</span><div class="grow"><b>${esc(p.name)}</b><small>${esc(p.mrn)} · ${esc(p.gender || '')}${p.dob ? ' · ' + ageOf(p.dob) : ''} · ${esc(p.mobile || 'no mobile')}</small></div>${p.allergies && p.allergies.length ? '<span class="badge b-err">Allergy</span>' : ''}` }))
        .concat(scr.map(x => ({ href: x.href, html: `${icon(x.ic)}<div class="grow"><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div>${icon('arrow-right', 'mute')}` })));
      cur = Math.min(cur, Math.max(0, items.length - 1));
      list.innerHTML = (pts.length ? `<div class="p-group">Patients</div>` + items.slice(0, pts.length).map((it, i) => `<div class="p-item ${i === cur ? 'on' : ''}" data-i="${i}">${it.html}</div>`).join('') : '')
        + (scr.length ? `<div class="p-group">Screens</div>` + items.slice(pts.length).map((it, i) => `<div class="p-item ${i + pts.length === cur ? 'on' : ''}" data-i="${i + pts.length}">${it.html}</div>`).join('') : '')
        + (!items.length ? `<div class="empty">${icon('search')}<b>Nothing found</b><span>Try a screen name, for example User Master.</span></div>` : '');
      $$('.p-item', list).forEach(n => n.addEventListener('click', () => { location.href = items[+n.dataset.i].href; }));
    }
    input.addEventListener('input', () => { cur = 0; draw(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { cur = Math.min(items.length - 1, cur + 1); draw(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { cur = Math.max(0, cur - 1); draw(); e.preventDefault(); }
      if (e.key === 'Enter' && items[cur]) { location.href = items[cur].href; close(); }
    });
    draw(); setTimeout(() => input.focus(), 20);
  }
  function ageOf(dob) {
    if (!dob) return '';
    const d = new Date(dob + 'T00:00:00'), t = new Date(today() + 'T00:00:00');
    let y = t.getFullYear() - d.getFullYear(); if (t < new Date(t.getFullYear(), d.getMonth(), d.getDate())) y--;
    if (y < 2) { const mths = (t.getFullYear() - d.getFullYear()) * 12 + t.getMonth() - d.getMonth(); return mths + ' mo'; }
    return y + ' y';
  }
  function openNotifications() {
    /* Work items for this user in this context. FRD v1.3: only administrative items; no patient data on Home. */
    const u = me();
    const pend = pendingFor(c => canDecide(c) || c.requestedById === u.id);
    const mineDone = (db.pendingChanges || []).filter(c => c.requestedById === u.id && c.status !== 'Pending approval').slice(0, 3);
    const items = pend.map(c => ({ icon: 'inbox', title: (canDecide(c) ? 'Approval needed: ' : 'Waiting for approval: ') + c.no, text: c.label + ' · ' + c.requestedBy, at: fmtWhen(c.requestedAt), href: hasAnyAdmin() ? 'admin.html#approvals' : null }))
      .concat(mineDone.map(c => ({ icon: c.status === 'Approved' ? 'circle-check' : 'circle-x', title: c.no + ' ' + c.status.toLowerCase(), text: c.label + (c.decisionReason ? ' · ' + c.decisionReason : ''), at: fmtWhen(c.decidedAt), href: null })));
    prefs.notifSeen = true; savePrefs();
    const dot = $('#bellBtn .dot'); if (dot) dot.remove();
    drawer({ title: 'Notifications', sub: 'Approvals and decisions for you in this context.', narrow: true,
      body: items.length ? `<div class="list-rows">${items.map(n => `<${n.href ? `a href="${R(n.href)}"` : 'div'} class="row" style="color:var(--ink);padding:10px 4px;gap:12px;align-items:flex-start;border-radius:8px">${icon(n.icon)}<div class="grow"><b>${esc(n.title)}</b><div class="small muted">${esc(n.text)}</div></div><span class="small mute" style="white-space:nowrap">${esc(n.at)}</span></${n.href ? 'a' : 'div'}>`).join('')}</div>`
        : `<div class="empty">${icon('bell')}<b>No new notifications</b><span>Approvals waiting for you and decisions on your requests appear here.</span></div>` });
  }
  function rolesLabel(userId, ctx) {
    const r = db.assignments.filter(a => a.userId === userId && ctxKey(a) === ctxKey(ctx) && assignmentUsable(a).ok).map(a => L.rName(a.roleId));
    return r.length ? r.join(' + ') : 'No role';
  }

  function openUserMenu(anchor) {
    const old = $('.menu'); if (old) { old.remove(); anchor.setAttribute('aria-expanded', 'false'); return; }
    const r = anchor.getBoundingClientRect();
    const m = document.createElement('div');
    m.className = 'menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Account');
    m.style.top = (r.bottom + 8 + window.scrollY) + 'px';
    m.style.right = Math.max(12, window.innerWidth - r.right) + 'px';
    const u = me();
    m.innerHTML = `<div style="padding:10px 12px"><b>${esc(u.displayName)}</b><div class="muted small">${esc(u.login)} · ${esc(u.email || '')}</div></div><hr>
      <button role="menuitem" data-a="profile">${icon('user')} My profile and preferences</button>
      ${contextsFor(u.id).length > 1 ? `<button role="menuitem" data-a="ctx">${icon('arrow-right-left')} Switch context</button>` : ''}
      <button role="menuitem" data-a="pwd">${icon('key-round')} Change password</button><hr>
      <button role="menuitem" data-a="logout" class="danger">${icon('log-out')} Log out</button>`;
    document.body.appendChild(m);
    // Open upwards when there is no room below the button (the profile button sits at the bottom of the sidebar).
    const mh = m.offsetHeight;
    if (r.bottom + 8 + mh > window.innerHeight - 8 && r.top - 8 - mh >= 8) { m.style.top = (r.top - 8 - mh + window.scrollY) + 'px'; m.classList.add('up'); }
    anchor.setAttribute('aria-expanded', 'true');
    const items = $$('button', m);
    const close = (focusBack) => { m.remove(); anchor.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', off); if (focusBack) anchor.focus(); };
    function off(e) { if (!m.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) close(); }
    setTimeout(() => { document.addEventListener('click', off); items[0] && items[0].focus(); }, 0);
    // HOM-08: keyboard operable menu.
    m.addEventListener('keydown', (e) => {
      const i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Tab') close();
    });
    m.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; close();
      if (b.dataset.a === 'logout') confirmLogout();
      if (b.dataset.a === 'pwd') openChangePassword();
      if (b.dataset.a === 'ctx') openContextSwitcher();
      if (b.dataset.a === 'profile') openMyProfile();
    });
  }
  function confirmLogout() { confirmLeave(doLogoutConfirm, 'log out'); }
  function doLogoutConfirm() {
    confirm({ title: 'Log out?', body: 'Your session ends on this device. Unsaved changes are lost.', confirm: 'Log out', icon: 'log-out', onConfirm: () => {
      const u = me();
      if (u) audit('Logout', 'Session', { id: u.id, label: u.login }, [], { reason: 'User logged out' });   // LOG-09
      clearSession(); try { sessionStorage.clear(); } catch (e) { /* ignore */ }
      location.href = R('login.html?out=1');
    } });
  }

  /* USR-07: self-service display preferences and permitted contact fields only. */
  function openMyProfile() {
    const u = me();
    drawer({ title: 'My profile', sub: 'You can change your display preferences and contact details. Roles, status and access are managed by an administrator.',
      body: `<div class="row" style="margin-bottom:18px"><span class="avatar lg">${initials(u.displayName)}</span><div><b style="font-size:16px">${esc(u.displayName)}</b><div class="muted">${esc(u.login)}</div></div></div>
      <div class="form-grid">
        <div class="field"><label for="pMobile">Mobile</label><input class="input" id="pMobile" value="${esc(u.mobile)}" autocomplete="tel"><div class="err hidden" data-err="pMobile"></div></div>
        <div class="field"><label for="pEmail">Email</label><input class="input" id="pEmail" value="${esc(u.email)}" autocomplete="email"><div class="err hidden" data-err="pEmail"></div></div>
        <div class="field"><label for="pTheme">Theme</label><select class="input" id="pTheme"><option value="light">Light</option><option value="dark" ${prefs.theme === 'dark' ? 'selected' : ''}>Dark</option></select></div>
        <div class="field"><label for="pLayout">Home layout</label><select class="input" id="pLayout"><option value="tiles">Tiles</option><option value="list" ${prefs.layout === 'list' ? 'selected' : ''}>List</option></select></div>
        <div class="full banner info">${icon('info')}<span>A new email address is used for password recovery only after it has been verified.</span></div>
      </div>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="pSave" disabled>Save</button>`,
      onMount: (el, close) => {
        const mob = $('#pMobile', el), em = $('#pEmail', el), th = $('#pTheme', el), ly = $('#pLayout', el), btn = $('#pSave', el);
        const err = (id, msg) => { const e = $(`[data-err=${id}]`, el); e.textContent = msg || ''; e.classList.toggle('hidden', !msg); };
        const upd = () => {
          const mv = mob.value.trim(), ev = em.value.trim();
          const mOk = !mv || PHONE_RE.test(mv), eOk = !!ev && EMAIL_RE.test(ev);
          err('pMobile', mOk ? '' : 'Enter a valid phone number.'); err('pEmail', eOk ? '' : 'Enter a valid email address.');
          const changed = mv !== (u.mobile || '') || ev !== (u.email || '') || th.value !== (prefs.theme || 'light') || ly.value !== (prefs.layout || 'tiles');
          btn.disabled = !(mOk && eOk && changed);
        };
        [mob, em].forEach(i => i.addEventListener('input', upd)); [th, ly].forEach(i => i.addEventListener('change', upd)); upd();
        btn.addEventListener('click', () => {
          if (btn.disabled) return;
          const s = session(); const why = s ? sessionProblem(s) : 'ended'; if (why) { endSession(why); return; }
          if (simulatedFailure()) { failure('Your profile was not saved.', () => btn.click()); return; }
          btn.disabled = true;
          const ch = [];
          if (mob.value.trim() !== (u.mobile || '')) ch.push(['Mobile', u.mobile || '', mob.value.trim()]);
          if (em.value.trim() !== (u.email || '')) ch.push(['Email', u.email || '', em.value.trim()]);
          u.mobile = mob.value.trim(); u.email = em.value.trim();
          if (ch.length) { u.updatedBy = u.displayName; u.updatedAt = nowStamp(); u.version = (u.version || 1) + 1; }
          save();
          prefs.theme = th.value; prefs.layout = ly.value; savePrefs();
          document.documentElement.setAttribute('data-theme', prefs.theme);
          if (ch.length) audit('Profile self-service update', 'User', { id: u.id, label: u.login }, ch);
          clearDirty(); close(); toast('Profile saved'); setTimeout(() => location.reload(), 400);
        });
      } });
  }

  /* HOM-09 */
  function passwordRules(pw, u) {
    return [
      { ok: pw.length >= 12, t: 'At least 12 characters' },
      { ok: !/^(password|orbit|tibbi|12345|qwerty)/i.test(pw) && !/(.)\1{3,}/.test(pw), t: 'Not a common or easily guessed password' },
      { ok: !u || !pw.toLowerCase().includes(String(u.login).split('.')[0].toLowerCase()), t: 'Does not contain your name or login' },
    ];
  }
  function pwField(id, label, auto) {
    return `<div class="field"><label for="${id}">${label}<span class="req">*</span></label><div class="input-wrap"><input class="input" type="password" id="${id}" autocomplete="${auto}"><button type="button" class="in-btn" data-eye="${id}" aria-label="Show password">${icon('eye')}</button></div><div class="err hidden" data-err="${id}"></div></div>`;
  }
  function bindEyes(root) {
    $$('[data-eye]', root).forEach(b => b.addEventListener('click', () => { const i = $('#' + b.dataset.eye, root); i.type = i.type === 'password' ? 'text' : 'password'; b.innerHTML = icon(i.type === 'password' ? 'eye' : 'eye-off'); }));
  }
  function openChangePassword() {
    const u = me();
    if (u.authSource !== 'Local') { confirm({ title: 'Change password with your provider', body: 'Your account uses an external identity provider. Change your password there.', tone: 'primary', confirm: 'OK' }); return; }
    drawer({ title: 'Change password', sub: 'After the change, your other sessions are signed out. This session stays open.',
      body: `<div class="stack">${pwField('cpCur', 'Current password', 'current-password')}${pwField('cpNew', 'New password', 'new-password')}
        <ul class="rules" id="cpRules"></ul>${pwField('cpConf', 'Confirm new password', 'new-password')}</div>`,
      foot: `<span class="grow"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="cpSave" disabled>Change password</button>`,
      onMount: (el, close) => {
        bindEyes(el);
        const cur = $('#cpCur', el), nw = $('#cpNew', el), cf = $('#cpConf', el), btn = $('#cpSave', el);
        const upd = () => {
          const rules = passwordRules(nw.value, u).concat([{ ok: !!nw.value && nw.value !== cur.value, t: 'Different from your current password' }]);
          $('#cpRules', el).innerHTML = rules.map(r => `<li class="${r.ok ? 'ok' : ''}">${icon(r.ok ? 'circle-check' : 'minus')}${r.t}</li>`).join('');
          const match = cf.value && cf.value === nw.value;
          const e = $('[data-err=cpConf]', el); e.textContent = cf.value && !match ? 'Passwords do not match.' : ''; e.classList.toggle('hidden', !(cf.value && !match));
          btn.disabled = !(cur.value && rules.every(r => r.ok) && match);
        };
        [cur, nw, cf].forEach(i => i.addEventListener('input', () => { cur.classList.remove('bad'); const e = $('[data-err=cpCur]', el); e.classList.add('hidden'); upd(); })); upd();
        const doSave = () => {
          const s = session(); const why = s ? sessionProblem(s) : 'ended';
          if (why) { endSession(why); return; }
          const e = $('[data-err=cpCur]', el);
          if (cur.value !== u.demoPassword) { e.textContent = 'The current password is not correct.'; e.classList.remove('hidden'); cur.classList.add('bad'); audit('Password change failed', 'User', { id: u.id, label: u.login }, [], { outcome: 'Failure', reason: 'Wrong current password' }); return; }
          if (nw.value === u.demoPassword) { const n = $('[data-err=cpNew]', el); n.textContent = 'The new password must be different from the current one.'; n.classList.remove('hidden'); audit('Password change failed', 'User', { id: u.id, label: u.login }, [], { outcome: 'Failure', reason: 'New password same as current' }); return; }
          if (simulatedFailure()) { failure('Your password was not changed.', () => { btn.disabled = false; btn.click(); }); return; }
          btn.disabled = true;
          // LOG-07/HOM-09: every other session ends; this one is re-issued so it survives.
          const now = Date.now();
          u.demoPassword = nw.value; u.sessionsRevokedAt = now; u.firstLogin = false; save();
          setSession(Object.assign(session(), { issuedAt: now }));
          (db.resetTokens || []).filter(t => t.userId === u.id && !t.used).forEach(t => { t.used = true; t.usedAt = now; t.closedBy = 'Password changed'; });
          save();
          audit('Password changed', 'User', { id: u.id, label: u.login }, [['Password', '', 'Changed'], ['Other sessions', '', 'Signed out']]);   // no password values
          clearDirty(); close(); toast('Password changed. Your other sessions were signed out.');
        };
        btn.addEventListener('click', () => { if (!btn.disabled) doSave(); });
      } });
  }

  /* LOG-03, HOM-04: context switcher */
  function contextPicker(userId, initial, onPick, opts) {
    opts = opts || {};
    const ctxs = contextsFor(userId);
    const uniq = (arr, f) => Array.from(new Set(arr.map(f))).filter(Boolean);
    const state = Object.assign({ companyId: '', branchId: '', deptId: '', clinicId: '', warehouseId: '' }, initial || {});
    const root = document.createElement('div');
    root.className = 'stack';
    function render() {
      const cos = uniq(ctxs, c => c.companyId);
      if (cos.length === 1) state.companyId = cos[0];
      const brs = uniq(ctxs.filter(c => c.companyId === state.companyId), c => c.branchId);
      if (brs.length === 1) state.branchId = brs[0];
      if (!brs.includes(state.branchId)) state.branchId = '';
      const dps = uniq(ctxs.filter(c => c.companyId === state.companyId && c.branchId === state.branchId), c => c.deptId);
      if (dps.length === 1) state.deptId = dps[0];
      if (!dps.includes(state.deptId)) state.deptId = '';
      const base = ctxs.filter(c => c.companyId === state.companyId && c.branchId === state.branchId && c.deptId === state.deptId);
      const cls = Array.from(new Set(base.map(c => c.clinicId || '')));
      if (cls.length === 1) state.clinicId = cls[0];
      if (!cls.includes(state.clinicId || '')) state.clinicId = cls.length === 1 ? cls[0] : null;
      const base2 = base.filter(c => (c.clinicId || '') === (state.clinicId || ''));
      const whs = Array.from(new Set(base2.map(c => c.warehouseId || '')));
      if (whs.length === 1) state.warehouseId = whs[0];
      if (!whs.includes(state.warehouseId || '')) state.warehouseId = whs.length === 1 ? whs[0] : null;
      const sel = (id, label, list, val, name, opt) => `<div class="field"><label for="${id}">${label}${opt ? '' : '<span class="req">*</span>'}</label><select class="input" id="${id}" ${list.length <= 1 ? 'disabled' : ''}>
        ${list.length > 1 ? `<option value="__">Select ${label.toLowerCase()}</option>` : ''}${list.map(v => `<option value="${v}" ${(val || '') === v ? 'selected' : ''}>${v ? esc(name(v)) : 'None'}</option>`).join('')}</select></div>`;
      root.innerHTML = `
        ${sel('cxCo', 'Company', cos, state.companyId, L.cName)}
        ${state.companyId ? sel('cxBr', 'Branch', brs, state.branchId, L.bName) : ''}
        ${state.branchId ? sel('cxDp', 'Department', dps, state.deptId, L.dName) : ''}
        ${state.deptId && (cls.length > 1 || cls[0]) ? sel('cxCl', 'Clinic or specialty', cls, state.clinicId, v => L.clName(v), true) : ''}
        ${state.deptId && state.clinicId !== null ? sel('cxWh', 'Warehouse', whs, state.warehouseId, v => L.wName(v), true) : ''}
        ${state.deptId && state.clinicId !== null && state.warehouseId !== null ? `<div class="banner ok">${icon('shield-check')}<span>Roles in this context: ${esc(base2.find(c => (c.warehouseId || '') === (state.warehouseId || '')).roles.map(L.rName).join(', '))}</span></div>` : ''}`;
      const on = (id, key, resets) => { const s = $('#' + id, root); if (s) s.addEventListener('change', () => { state[key] = s.value === '__' ? '' : s.value; resets.forEach(r => state[r] = ''); render(); }); };
      on('cxCo', 'companyId', ['branchId', 'deptId', 'clinicId', 'warehouseId']);
      on('cxBr', 'branchId', ['deptId', 'clinicId', 'warehouseId']);
      on('cxDp', 'deptId', ['clinicId', 'warehouseId']);
      on('cxCl', 'clinicId', ['warehouseId']);
      on('cxWh', 'warehouseId', []);
      const ready = !!(state.companyId && state.branchId && state.deptId && state.clinicId !== null && state.warehouseId !== null);
      onPick(ready ? { companyId: state.companyId, branchId: state.branchId, deptId: state.deptId, clinicId: state.clinicId || null, warehouseId: state.warehouseId || null } : null);
    }
    render();
    return root;
  }
  function openContextSwitcher() { confirmLeave(doContextSwitcher, 'switch context'); }
  function doContextSwitcher() {
    const s = session(); let picked = null;
    drawer({ title: 'Switch context', narrow: true, sub: 'Only the companies, branches and departments you are authorized for are listed.',
      body: `<div id="cxHost"></div><div class="banner info" style="margin-top:16px">${icon('info')}<span>Switching reloads your modules and permissions and clears filters and cached data.</span></div>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="cxGo" disabled>Switch</button>`,
      onMount: (el, close) => {
        $('#cxHost', el).appendChild(contextPicker(s.userId, s.ctx, c => { picked = c; $('#cxGo', el).disabled = !c || ctxKey(c) === ctxKey(s.ctx); }));
        /* Only one valid assignment: explain why nothing can be changed and where access is added (HOM-04, MAP-01). */
        if (contextsFor(s.userId).length <= 1) {
          const canMap = can('admin.security.mapping', 'add');
          $('#cxHost', el).insertAdjacentHTML('afterend', `<div class="callout warn" style="margin-top:16px">${icon('info')}<span><b>You have access to this context only.</b> The list shows only the companies, branches and departments where your user has an active assignment. To work in another company or branch, for example one you just created, an access administrator must first add an assignment for your user in Access Mapping. Where change approval is on, a second administrator approves it in Administration, Approvals.${canMap ? `<br><a class="btn sm" style="margin-top:10px" href="${R('access-mapping.html?new=1&user=' + encodeURIComponent(s.userId))}">${icon('key-round')} Open Access Mapping</a>` : ''}</span></div>`);
        }
        $('#cxGo', el).addEventListener('click', () => {
          const cur = session(); const why = cur ? sessionProblem(cur) : 'ended';
          if (why) { endSession(why); return; }
          // HOM-04/HOM-06: the chosen context must still be valid at the moment of switching.
          if (!picked || !contextsFor(cur.userId).some(c => ctxKey(c) === ctxKey(picked))) { toast('That context is no longer available. Choose another one.', 'err'); close(); setTimeout(doContextSwitcher, 300); return; }
          const old = cur.ctx; cur.ctx = picked; setSession(cur);
          try { Object.keys(sessionStorage).filter(k => k !== SESSION_KEY).forEach(k => sessionStorage.removeItem(k)); } catch (e) { /* ignore */ }
          audit('Context switched', 'Session', { id: cur.userId, label: me().login }, [['Context', tupleText(old, true), tupleText(picked, true)]]);
          clearDirty(); close(); location.href = R('home.html');
        });
      } });
  }

  /* LOG-07: idle expiry with a warning one minute before. Prototype uses the effective rule value. */
  function effectiveRule(key, branchId) {
    const rule = db.rules.find(r => r.key === key);
    const br = L.branch(branchId) || {};
    // RUL-03: a Scheduled version is in force from its start date; an Active one until its end date.
    const act = v => (v.status === 'Active' || v.status === 'Scheduled') && v.from <= today() && (!v.to || v.to >= today());
    const b = db.ruleVersions.find(v => v.key === key && v.scope === 'branch' && v.scopeId === branchId && act(v));
    if (b) return { value: b.value, source: 'Branch', version: b };
    const c = db.ruleVersions.find(v => v.key === key && v.scope === 'company' && v.scopeId === br.companyId && act(v));
    if (c) return { value: c.value, source: 'Company', version: c };
    const sv = db.ruleVersions.find(v => v.key === key && v.scope === 'system' && act(v));
    if (sv) return { value: sv.value, source: 'System', version: sv };
    return { value: rule ? rule.sysDefault : null, source: 'System', version: null };
  }
  let idleT, warnT, warnClose = null, warnEl = null;
  function startIdleTimer() {
    const s = session(); if (!s || !s.ctx) return;
    const mins = Number(effectiveRule('idle_timeout', s.ctx.branchId).value) || 15;
    const reset = () => {
      clearTimeout(idleT); clearTimeout(warnT);
      warnT = setTimeout(() => {
        if (warnClose && warnEl && document.body.contains(warnEl)) return;
        warnClose = confirm({ title: 'Are you still there?', body: `For your security, you will be signed out in 1 minute because of inactivity (${mins} minutes, Entity Rule).`, tone: 'warn', icon: 'clock', confirm: 'Stay signed in', cancel: 'Log out',
          onConfirm: () => { warnClose = null; touchSession(); reset(); },
          onMount: (el) => { warnEl = el; $('[data-cancel]', el).addEventListener('click', () => { warnClose = null; const u = me(); if (u) audit('Logout', 'Session', { id: u.id, label: u.login }, [], { reason: 'Chose log out at the idle warning' }); clearSession(); location.href = R('login.html?out=1'); }); } });
      }, Math.max(0, mins - 1) * 60000);
      idleT = setTimeout(() => endSession('idle'), mins * 60000);   // endSession audits "Session expired (idle)"
    };
    // Activity resets the timer while no warning is open; once the warning shows, the user must answer it.
    ['click', 'keydown', 'mousemove'].forEach(e => document.addEventListener(e, debounce(() => { if (warnClose && warnEl && document.body.contains(warnEl)) return; warnClose = null; touchSession(); reset(); }, 1500)));
    // Another tab may have ended, revoked or idled out the session.
    setInterval(() => { const x = session(); if (!x) location.replace(R('login.html?ended=1')); else { const w = sessionProblem(x); if (w) endSession(w); } }, 30000);
    reset();
  }
  function debounce(fn, ms) { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; }

  function trackRecent(title, href) {
    prefs.recent = (prefs.recent || []).filter(r => r.href !== href);
    prefs.recent.unshift({ title, href, at: nowStamp() });
    prefs.recent = prefs.recent.slice(0, 6); savePrefs();
  }

  /* ---------- Data table ---------- */
  /* table(host, {columns:[{key,label,render,sort}], rows, pageSize, empty, onRow, filters:[...], search:fn, toolbar}) */
  function table(host, o) {
    const st = { q: '', page: 1, sort: o.sort || null, dir: 1, filters: {} };
    const size = o.pageSize || 10;
    host.innerHTML = `<div class="card">
      <div class="filters">
        <div class="search grow" style="max-width:340px">${icon('search')}<input class="input" placeholder="${esc(o.searchPlaceholder || 'Search')}" aria-label="Search"></div>
        ${(o.filters || []).map((f, i) => `<select class="input" data-f="${i}" aria-label="${esc(f.label)}"><option value="">${esc(f.label)}: All</option>${f.options.map(op => `<option value="${esc(op[0])}">${esc(op[1])}</option>`).join('')}</select>`).join('')}
        <div class="grow"></div>${o.toolbar || ''}
      </div>
      <div class="table-wrap"><table class="tbl"><thead><tr>${o.columns.map((c, i) => `<th class="${c.sort ? 'sortable' : ''} ${/\bnum\b/.test(c.cls || '') ? 'num' : ''}" data-c="${i}">${esc(c.label)}${c.sort ? ' ' + icon('chevron-down', 'mute') : ''}</th>`).join('')}</tr></thead><tbody></tbody></table></div>
      <div class="pager"><span class="cnt"></span><div class="grow"></div><button class="btn sm" data-p="-1">${icon('chevron-left')} Previous</button><span class="pg"></span><button class="btn sm" data-p="1">Next ${icon('chevron-right')}</button></div>
    </div>`;
    const tb = $('tbody', host);
    function rows() {
      let r = (typeof o.rows === 'function' ? o.rows() : o.rows).slice();
      if (st.q) r = r.filter(x => o.search(x).toLowerCase().includes(st.q.toLowerCase()));
      (o.filters || []).forEach((f, i) => { const v = st.filters[i]; if (v) r = r.filter(x => f.test(x, v)); });
      if (st.sort != null) { const c = o.columns[st.sort]; r.sort((a, b) => String(c.sort(a)).localeCompare(String(c.sort(b)), undefined, { numeric: true }) * st.dir); }
      return r;
    }
    function draw() {
      const all = rows(); const pages = Math.max(1, Math.ceil(all.length / size));
      st.page = Math.min(st.page, pages);
      const slice = all.slice((st.page - 1) * size, st.page * size);
      tb.innerHTML = slice.length ? slice.map((x, i) => `<tr class="${o.onRow ? 'click' : ''}" data-i="${i}" ${o.onRow ? 'tabindex="0" aria-label="Open record"' : ''}>${o.columns.map(c => `<td class="${c.cls || ''}">${c.render(x)}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${o.columns.length}"><div class="empty">${icon(o.emptyIcon || 'search')}<b>${esc(o.empty || 'No records found')}</b>${st.q || Object.values(st.filters).some(Boolean) ? '<span>Try a different search or clear the filters.</span> <button class="link-btn" data-clear>Clear search and filters</button>' : ''}</div></td></tr>`;
      $('.cnt', host).textContent = `${all.length} record${all.length === 1 ? '' : 's'}`;
      $('.pg', host).textContent = `Page ${st.page} of ${pages}`;
      $('[data-p="-1"]', host).disabled = st.page <= 1; $('[data-p="1"]', host).disabled = st.page >= pages;
      if (o.onRow) $$('tr.click', tb).forEach(tr => {
        tr.addEventListener('click', (e) => { if (e.target.closest('button,a,input,select')) return; o.onRow(slice[+tr.dataset.i]); });
        tr.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === tr) { e.preventDefault(); o.onRow(slice[+tr.dataset.i]); } });
      });
      const clr = $('[data-clear]', tb); if (clr) clr.addEventListener('click', () => { st.q = ''; st.filters = {}; $('.search input', host).value = ''; $$('[data-f]', host).forEach(s => s.value = ''); draw(); });
      o.afterDraw && o.afterDraw(tb, slice);
    }
    $('.search input', host).addEventListener('input', debounce(() => { st.q = $('.search input', host).value.trim(); st.page = 1; draw(); }, 150));
    $$('[data-f]', host).forEach(s => s.addEventListener('change', () => { st.filters[s.dataset.f] = s.value; st.page = 1; draw(); }));
    $$('th.sortable', host).forEach(th => th.addEventListener('click', () => { const c = +th.dataset.c; st.dir = st.sort === c ? -st.dir : 1; st.sort = c; draw(); }));
    $$('[data-p]', host).forEach(b => b.addEventListener('click', () => { st.page += +b.dataset.p; draw(); }));
    draw();
    /* reveal(test): go to the page that holds the first matching row (clearing the search if it hides it) and highlight it. */
    function reveal(test) {
      let all = rows(), i = all.findIndex(test);
      if (i < 0 && (st.q || Object.values(st.filters).some(Boolean))) { st.q = ''; st.filters = {}; $('.search input', host).value = ''; $$('[data-f]', host).forEach(s => s.value = ''); all = rows(); i = all.findIndex(test); }
      if (i >= 0) st.page = Math.floor(i / size) + 1;
      draw();
      const tr = i >= 0 ? $(`tr[data-i="${i % size}"]`, tb) : null;
      if (tr) { tr.classList.add('sel'); tr.scrollIntoView({ block: 'nearest' }); setTimeout(() => tr.classList.remove('sel'), 2500); }
      return i >= 0;
    }
    return { redraw: draw, state: st, reveal };
  }

  /* ---------- Form helpers ---------- */
  function field(o) {
    const req = o.req ? '<span class="req">*</span>' : '';
    const hint = o.hint ? `<div class="hint">${o.hint}</div>` : '';
    const err = `<div class="err hidden" data-err="${o.id}"></div>`;
    const cls = o.full ? 'field full' : 'field';
    const dis = o.disabled ? 'disabled' : '';
    const ro = o.readonly ? 'readonly' : '';
    /* A short fixed choice (2-4 options, always a value) shows as segmented buttons instead of a dropdown.
     * The real <select> keeps its id and stays in the form, so every read, write and change listener works as before. */
    if (o.type === 'select' && o.placeholder === false && o.seg !== false && o.options.length >= 2 && o.options.length <= 4 && o.options.every(op => String(op[1]).length <= 24)) {
      const opts = o.options.map(op => `<option value="${esc(op[0])}" ${String(o.value) === String(op[0]) ? 'selected' : ''} ${op[2] ? 'disabled' : ''}>${esc(op[1])}</option>`).join('');
      return `<div class="${cls}"><label id="${o.id}-lbl" for="${o.id}">${o.label}${req}</label><div class="seg seg-field" role="radiogroup" aria-labelledby="${o.id}-lbl" data-seg-for="${o.id}"></div><select class="input seg-src" id="${o.id}" tabindex="-1" aria-hidden="true" ${dis}>${opts}</select>${hint}${err}</div>`;
    }
    if (o.type === 'select') return `<div class="${cls}"><label for="${o.id}">${o.label}${req}</label><select class="input" id="${o.id}" ${dis}>${o.placeholder !== false ? `<option value="">${esc(o.placeholder || 'Select')}</option>` : ''}${o.options.map(op => `<option value="${esc(op[0])}" ${String(o.value) === String(op[0]) ? 'selected' : ''} ${op[2] ? 'disabled' : ''}>${esc(op[1])}</option>`).join('')}</select>${hint}${err}</div>`;
    if (o.type === 'textarea') return `<div class="${cls}"><label for="${o.id}">${o.label}${req}</label><textarea class="input" id="${o.id}" maxlength="${o.max || 500}" ${dis} ${ro}>${esc(o.value || '')}</textarea>${hint}${err}</div>`;
    return `<div class="${cls}"><label for="${o.id}">${o.label}${req}</label><input class="input" id="${o.id}" type="${o.type || 'text'}" value="${esc(o.value == null ? '' : o.value)}" ${o.max ? `maxlength="${o.max}"` : ''} ${o.placeholder ? `placeholder="${esc(o.placeholder)}"` : ''} ${dis} ${ro} ${o.attrs || ''}>${hint}${err}</div>`;
  }
  function showErrors(root, errs) {
    $$('[data-err]', root).forEach(e => { e.classList.add('hidden'); e.textContent = ''; });
    $$('.input.bad', root).forEach(i => i.classList.remove('bad'));
    Object.entries(errs).forEach(([id, msg]) => { const e = $(`[data-err="${id}"]`, root); if (e) { e.textContent = msg; e.classList.remove('hidden'); } const i = $('#' + id, root); if (i) i.classList.add('bad'); });
    const sum = $('.err-summary', root);
    const list = Object.values(errs);
    if (sum) { sum.classList.toggle('hidden', !list.length); sum.innerHTML = list.length ? `Please fix ${list.length} field${list.length > 1 ? 's' : ''}:<ul>${list.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''; }
    const tabsOf = root && (root.__secTabs || (root.closest && root.closest('.drawer') && root.closest('.drawer').__secTabs));
    if (tabsOf) tabsOf.errors(Object.keys(errs));
    return !list.length;
  }

  /* ---------- Segmented choice fields (see field()) ---------- */
  function segDraw(sel) {
    const host = sel.parentElement && sel.parentElement.querySelector(`[data-seg-for="${sel.id}"]`);
    if (!host) return;
    host.innerHTML = Array.from(sel.options).map(op => `<button type="button" role="radio" data-v="${esc(op.value)}" aria-checked="${op.selected}" class="${op.selected ? 'on' : ''}" ${sel.disabled || op.disabled ? 'disabled' : ''}>${esc(op.textContent)}</button>`).join('');
    host.classList.toggle('dis', sel.disabled);
    host.classList.toggle('bad', sel.classList.contains('bad'));
  }
  const VALUE_DESC = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  function segWire(sel) {
    if (sel.__seg) return; sel.__seg = true;
    /* Code that sets .value directly still updates the buttons. */
    Object.defineProperty(sel, 'value', { configurable: true, get() { return VALUE_DESC.get.call(this); }, set(v) { VALUE_DESC.set.call(this, v); segDraw(this); } });
    new MutationObserver(() => segDraw(sel)).observe(sel, { attributes: true, attributeFilter: ['disabled', 'class'], childList: true, subtree: true });
    sel.addEventListener('change', () => segDraw(sel));
    segDraw(sel);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.seg-field button[data-v]');
    if (!b || b.disabled) return;
    const sel = document.getElementById(b.parentElement.dataset.segFor);
    if (!sel || sel.disabled || sel.value === b.dataset.v) return;
    sel.value = b.dataset.v;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  document.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('.seg-field button[data-v]');
    if (!b || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const all = Array.from(b.parentElement.querySelectorAll('button:not([disabled])')); let i = all.indexOf(b);
    let d = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
    if (document.documentElement.dir === 'rtl' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) d = -d;
    i = (i + d + all.length) % all.length; e.preventDefault(); all[i].click(); const n = b.parentElement.querySelector(`[data-v="${CSS.escape(all[i].dataset.v)}"]`); n && n.focus();
  });
  function segScan(root) { (root.querySelectorAll ? Array.from(root.querySelectorAll('select.seg-src')) : []).forEach(segWire); }
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches('select.seg-src')) segWire(n); else segScan(n); } }))).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- Section tabs for long drawer forms ----------
   * A form with section headings (.section-t) that does not fit the drawer is split into tabs, one per section,
   * so the user switches sections instead of scrolling. Nothing is removed: hidden sections stay in the form and
   * are saved as before. A tab shows a dot while one of its required fields is empty, and validation errors open
   * the first tab that has one. */
  function sectionTabs(dr) {
    const body = $('.drawer-body', dr); if (!body) return;
    const grid = Array.from(body.querySelectorAll('.form-grid')).find(g => Array.from(g.children).filter(c => c.classList.contains('section-t')).length >= 3);
    if (!grid || body.scrollHeight < body.clientHeight + 80) return;
    const kids = () => Array.from(grid.children);
    const heads = () => kids().filter(c => c.classList.contains('section-t'));
    function secIndex() { let i = -1; kids().forEach(c => { if (c.classList.contains('section-t')) i++; c.dataset.sec = i; }); }
    /* Pack neighbouring sections into one tab while they fit the drawer, so a tab is never a near-empty page. */
    secIndex();
    const top = (n) => n.getBoundingClientRect().top;
    const hs0 = heads();
    const bottomOf = (i) => Math.max(...kids().filter(c => +c.dataset.sec === i).map(c => c.getBoundingClientRect().bottom));
    const pre = kids().filter(c => +c.dataset.sec < 0);
    const budget = body.clientHeight - 64 - (pre.length ? Math.max(...pre.map(c => c.getBoundingClientRect().bottom)) - top(grid) : 0);
    const pageOf = []; let page = 0, used = 0;
    hs0.forEach((h, i) => { const hgt = bottomOf(i) - top(h) + 14; if (used && used + hgt > budget) { page++; used = 0; } pageOf[i] = page; used += hgt; });
    const pages = page + 1;
    if (pages < 2) return;
    let cur = 0;
    const bar = document.createElement('div');
    bar.className = 'sec-tabs'; bar.setAttribute('role', 'tablist');
    grid.parentNode.insertBefore(bar, grid);
    grid.classList.add('sec-tabbed');
    const pg = (c) => { const s = +c.dataset.sec; return s < 0 ? -1 : pageOf[s] != null ? pageOf[s] : pages - 1; };
    function tag() {
      secIndex();
      kids().forEach(c => { const p = pg(c); c.classList.toggle('sec-off', p >= 0 && p !== cur); });
      /* A heading is shown when its tab holds more than one section. */
      const multi = heads().filter(h => pg(h) === cur).length > 1;
      grid.classList.toggle('sec-multi', multi);
    }
    const emptyReq = (p) => kids().filter(c => pg(c) === p).some(c => Array.from(c.querySelectorAll('.field')).concat(c.classList.contains('field') ? [c] : []).some(f => {
      if (!Array.from(f.querySelectorAll(':scope > label .req')).some(r => r.textContent.trim() && !r.classList.contains('hidden'))) return false;
      const inp = f.querySelector('input.input, select.input, textarea.input');
      return inp && !inp.disabled && !inp.readOnly && !String(inp.value || '').trim();
    }));
    let errPages = [];
    function draw() {
      if (cur >= pages) cur = 0;
      tag();
      const hs = heads();
      const label = (p) => { const n = hs.filter(h => pg(h) === p).map(h => h.textContent.trim()); return n.length > 2 ? n[0] + ' +' + (n.length - 1) : n.join(' · '); };
      const full = (p) => hs.filter(h => pg(h) === p).map(h => h.textContent.trim()).join(', ');
      bar.innerHTML = Array.from({ length: pages }, (_, p) => `<button type="button" role="tab" data-t="${p}" aria-selected="${p === cur}" title="${esc(full(p))}" class="${p === cur ? 'on' : ''}${errPages.includes(p) ? ' err' : ''}"><span class="n">${p + 1}</span><span>${esc(label(p))}</span>${emptyReq(p) ? '<i class="dot" title="Required fields to fill"></i>' : ''}</button>`).join('');
    }
    function go(p) { cur = p; draw(); body.scrollTop = 0; }
    bar.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) go(+b.dataset.t); });
    grid.addEventListener('input', debounce(draw, 120)); grid.addEventListener('change', debounce(draw, 60));
    new MutationObserver(ms => { if (ms.some(m => Array.from(m.addedNodes).some(n => n.nodeType === 1 && n.parentNode === grid))) tag(); }).observe(grid, { childList: true });
    dr.__secTabs = {
      errors(ids) {
        errPages = [];
        ids.forEach(id => { const n = dr.querySelector('#' + CSS.escape(id)) || dr.querySelector(`[data-err="${id}"]`); const c = n && kids().find(ch => ch.contains(n)); const p = c ? pg(c) : -1; if (p >= 0 && !errPages.includes(p)) errPages.push(p); });
        errPages.sort((a, b) => a - b);
        if (errPages.length && !errPages.includes(cur)) cur = errPages[0];
        draw();
      },
      go
    };
    draw();
  }
  const CODE_RE = /^[A-Za-z0-9_-]{1,30}$/;
  const normCode = c => String(c || '').trim().toUpperCase();
  function validUrl(u) { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:'; } catch (e) { return false; } }
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PHONE_RE = /^\+?[0-9 ()-]{6,20}$/;

  /* ---------- Audit drawer (AUD-05) ---------- */
  /* AUD-05: record history is visible only with View Audit (Audit Log view). Admin Access alone is not enough. */
  function canViewAudit() { return can('admin.reports.audit', 'view'); }
  /* AUD-06: an audit event is visible through its "COMPANY / BRANCH" scope; company-level events need company-wide
   * scope; events without a scope follow the user they are about (same rule as the Audit Log screen). */
  function eventVisible(e, sc) {
    sc = sc || scopeFor('admin.reports.audit', 'view');
    if (sc.all) return true;
    const [cc, bc] = String(e.scope || '').split('/').map(x => x.trim());
    const co = cc && db.companies.find(c => c.code === cc);
    if (co && bc) return db.branches.some(b => b.companyId === co.id && b.code === bc && sc.branch(b.id));
    if (co) return sc.wholeCompany(co.id);
    const u = L.user(e.recordId) || db.users.find(x => x.login === e.record);
    return !!u && userInScope(u, sc);
  }
  function historyDrawer(recordId, title) {
    const hs = scopeFor('admin.reports.audit', 'view');
    const ev = db.audit.filter(e => e.recordId === recordId && eventVisible(e, hs));
    if (!canViewAudit()) {
      toast('You do not have View Audit permission for this record.', 'err'); return;
    }
    drawer({ title: 'History', sub: esc(title) + ' · read-only audit trail',
      body: ev.length ? `<div class="timeline">${ev.map(e => `<div class="tl-item"><b>${esc(e.action)}</b> ${badge(e.outcome)}<div class="meta">${fmtWhen(e.at)} · ${esc(e.actor)} · ${esc(e.source)} · ${esc(e.id)}</div>${e.reason ? `<div class="small" style="margin-top:4px">Reason: ${esc(e.reason)}</div>` : ''}${e.changes.length ? `<div class="diff" style="margin-top:8px"><div class="h">Field</div><div class="h">Before</div><div class="h">After</div>${e.changes.map(c => `<div>${esc(c[0])}</div><div class="old">${esc(c[1] || '(empty)')}</div><div class="new">${esc(c[2])}</div>`).join('')}</div>` : ''}</div>`).join('')}</div>`
        : `<div class="empty">${icon('history')}<b>No history yet</b><span>Changes to this record will appear here.</span></div>` });
  }

  /* Shared: deactivate / activate with impact (ADM-05, ADM-11) */
  function statusToggle(o) {
    const deact = o.record.status === 'Active';
    confirm({ title: (deact ? 'Deactivate ' : 'Activate ') + o.label + '?',
      body: deact ? 'The record stays in history but cannot be used for new assignments. Existing contexts that depend on it stop authorizing on the next request.' : 'The record becomes available for new selections. Children that were disabled on their own stay disabled.',
      impact: deact ? o.impact : null, reason: true, tone: deact ? 'danger' : 'primary', confirm: deact ? 'Deactivate' : 'Activate',
      onConfirm: (reason) => {
        const before = o.record.status;
        o.record.status = deact ? 'Inactive' : 'Active';
        if (deact) { o.record.deactivationReason = reason; o.record.deactivatedAt = today(); } else { delete o.record.deactivationReason; delete o.record.deactivatedAt; }
        o.record.updatedBy = me().displayName; o.record.updatedAt = nowStamp(); o.record.version = (o.record.version || 1) + 1;
        save();
        audit((deact ? 'Deactivated' : 'Reactivated') + ' ' + o.entity.toLowerCase(), o.entity, { id: o.record.id, label: o.label }, [['Status', before, o.record.status]], { reason });
        toast(`${o.label} ${deact ? 'deactivated' : 'activated'}`);
        o.done && o.done();
      } });
  }

  function lastUpdated(r) { return `<span class="small muted">${esc(r.updatedBy || '')}<br>${fmtWhen(r.updatedAt)}</span>`; }
  function codeName(code, name, sub) { return `<div class="cell-main"><b>${esc(name)}</b><span class="mono">${esc(code)}</span>${sub ? ` · <span>${sub}</span>` : ''}</div>`; }

  /* ---------- Operation guard (HOM-05, HOM-06) ----------
   * Revalidate before every protected operation: session, user status, context and permission.
   * Hidden buttons are never the only control. Returns true when allowed. */
  function guard(opt, action, what) {
    const s = session();
    const why = s ? sessionProblem(s) : 'ended';
    if (why) { endSession(why); return false; }
    const u = me();
    if (!u || u.status !== 'Active' || u.blocked) { endSession('ended'); return false; }
    if (!s.ctx || !contextsFor(u.id).some(c => ctxKey(c) === ctxKey(s.ctx))) {
      toast('Your current context is no longer valid. Choose another context.', 'err');
      setTimeout(() => { s.ctx = null; setSession(s); location.replace(R('context.html?invalid=1')); }, 1200);
      return false;
    }
    if (!can(opt, action || 'view')) {
      const ref = 'DEN-' + String(Date.now()).slice(-6);
      audit('Access denied', 'Authorization', { id: opt, label: (optionById(opt) || {}).name || opt }, [], { outcome: 'Denied', reason: 'Missing ' + (action || 'view') + ' permission' + (what ? ' for ' + what : '') + '. Reference ' + ref });
      toast('You do not have permission to do this. Reference ' + ref + '.', 'err');
      return false;
    }
    return true;
  }

  /* ---------- Organizational scope (ADM-07, ADM-08) ----------
   * Which companies and branches the user may see or change through an option and action.
   * System-scope privileged roles: everything. Company-scope privileged roles: every branch of the
   * assignment's company. Anything else: the assignment's own branch only. */
  function scopeFor(opt, action) {
    const s = session(), out = { all: false, companies: new Set(), branches: new Set() };
    if (!s) return mkScope(out);
    db.assignments.filter(a => a.userId === s.userId && assignmentUsable(a).ok).forEach(a => {
      const r = L.role(a.roleId); if (!r) return;
      const acts = (r.perms || {})[opt] || [];
      if (!acts.includes(action || 'view')) return;
      const lvl = adminLevel(r);
      if (lvl === 'System') out.all = true;
      else if (lvl === 'Company') { out.companies.add(a.companyId); db.branches.filter(b => b.companyId === a.companyId).forEach(b => out.branches.add(b.id)); }
      else { out.companies.add(a.companyId); out.branches.add(a.branchId); }
    });
    return mkScope(out);
  }
  /* Role field adminLevel: System (every company), Company (the assignment's company) or Branch (the assignment's branch).
   * Company-wide and system-wide reach is an explicit grant on the role (ADM-07). */
  /* Roles a viewer may see (ADM-07, ROL-09): own-company roles in scope and the shared System roles. Protected
   * platform roles (System Administrator, Demo) are visible only to System-level administrators, so a hospital
   * handed over with its own super admin never sees the developer's roles. */
  /* USR-01: a user is in an administrator's scope through an assignment branch, the HR home branch or the branch the
   * user was created in. */
  function userInScope(u, sc) {
    if (!u) return false; if (sc.all) return true;
    const e = u.empId ? L.emp(u.empId) : null;
    return db.assignments.some(a => a.userId === u.id && sc.branch(a.branchId)) || !!(e && sc.branch(e.branchId)) || !!(u.branchId && sc.branch(u.branchId));
  }
  function roleVisible(r, sc) { if (!r) return false; if (sc.all) return true; return r.scope === 'System' ? !r.protected : sc.company(r.companyId); }
  function adminLevel(r) { return r.adminLevel || (r.scope === 'System' && r.privileged ? 'System' : 'Branch'); }
  function mkScope(o) {
    o.company = (id) => o.all || o.companies.has(id);
    o.branch = (id) => o.all || o.branches.has(id);
    /* Company-level records (company master, company rules) need company-wide rights, not one branch. */
    o.wholeCompany = (id) => o.all || (o.companies.has(id) && db.branches.filter(b => b.companyId === id).every(b => o.branches.has(b.id)));
    o.label = o.all ? 'All companies' : Array.from(o.companies).map(id => (L.company(id) || {}).code).join(', ') + ' · ' + o.branches.size + ' branch' + (o.branches.size === 1 ? '' : 'es');
    return o;
  }

  /* ---------- Last usable privileged administrator (ADM-11) ----------
   * Counts users who could still administer users and access if a change were applied.
   * The demo role is a walkthrough account and does not count. */
  const PRIV_OPTS = ['admin.security.users', 'admin.security.mapping', 'admin.security.roles'];
  function privilegedAdmins() {
    const ids = new Set();
    db.assignments.forEach(a => {
      if (!assignmentUsable(a).ok) return;
      const r = L.role(a.roleId);
      if (!r || !r.privileged || r.id === 'ro_demo') return;
      if (PRIV_OPTS.every(o => ((r.perms || {})[o] || []).includes('edit') || ((r.perms || {})[o] || []).includes('add'))) ids.add(a.userId);
    });
    return Array.from(ids);
  }
  /* Simulate a change on a copy of the data; true when at least one privileged administrator remains. */
  function keepsAdmin(change) {
    // Simulate on copies of every list, then put the original lists back, so records the page
    // already holds stay the live ones.
    const orig = {}; Object.keys(db).forEach(k => { orig[k] = db[k]; db[k] = JSON.parse(JSON.stringify(db[k])); });
    let left = 0;
    try { change(db); left = privilegedAdmins().length; } finally { Object.keys(db).forEach(k => { if (k in orig) db[k] = orig[k]; else delete db[k]; }); }
    return left > 0;
  }
  const LAST_ADMIN_MSG = 'This change would leave no usable privileged administrator. Grant the role to another administrator first.';

  /* ---------- Concurrent edits (ADM-04) ----------
   * Remember the version when a form opens; before saving, reload the stored record and compare. */
  function staleCheck(list, id, v0) {
    if (!id) return null;
    try {
      const stored = JSON.parse(localStorage.getItem(STORE_KEY));
      const r = ((stored && stored[list]) || []).find(x => x.id === id);
      if (r && (r.version || 1) !== (v0 || 1)) return `This record was changed by ${r.updatedBy || 'another user'} at ${fmtWhen(r.updatedAt)}. Close the form and open it again to see the changes.`;
    } catch (e) { /* ignore */ }
    return null;
  }

  /* ---------- Created and changed stamps (standard fields) ---------- */
  function stampNew(rec) { const n = (me() || {}).displayName || 'System'; rec.createdBy = n; rec.createdAt = nowStamp(); rec.updatedBy = n; rec.updatedAt = rec.createdAt; rec.version = 1; return rec; }
  function stampEdit(rec) { rec.updatedBy = (me() || {}).displayName || 'System'; rec.updatedAt = nowStamp(); rec.version = (rec.version || 1) + 1; return rec; }
  /* Shared System roles are maintained by the platform: a hospital administrator outside System scope sees the
   * platform as the maker, not the names of another hospital's staff (ADM-07). */
  function roleStamp(r) {
    if (!r || r.scope !== 'System') return r;
    try { if (scopeFor('admin.security.roles', 'view').all) return r; } catch (e) { return r; }
    return Object.assign({}, r, { createdBy: 'System Setup', updatedBy: 'System Setup' });
  }
  function createdLine(r) { return r.createdAt ? `Created by ${esc(r.createdBy || '-')} on ${fmtWhen(r.createdAt)} · Last changed by ${esc(r.updatedBy || '-')} on ${fmtWhen(r.updatedAt)} · Version ${esc(r.version || 1)}` : `Last changed by ${esc(r.updatedBy || '-')} on ${fmtWhen(r.updatedAt)} · Version ${esc(r.version || 1)}`; }

  /* ---------- Recoverable errors (OPS-01, HOM-07) ----------
   * Shows a message with a reference number and no internal details. Add ?fail=save to any admin URL
   * to see the first save fail once. */
  function failure(msg, retry) {
    const ref = 'ERR-' + String(Date.now()).slice(-6);
    confirm({ title: 'Something went wrong', icon: 'triangle-alert', tone: 'warn', body: `${esc(msg || 'The change was not saved.')} Nothing was changed, so you can try again safely.<div class="small muted" style="margin-top:8px">Reference ${ref}</div>`, confirm: retry ? 'Try again' : 'Close', onConfirm: () => { retry && retry(); } });
    return ref;
  }
  let failOnce = param('fail') === 'save';
  function simulatedFailure() { if (failOnce) { failOnce = false; return true; } return false; }

  /* ---------- Unsaved changes (HOM-04) ---------- */
  const dirtyForms = new Set();
  document.addEventListener('input', (e) => { const d = e.target.closest && e.target.closest('.drawer'); if (d && !e.target.closest('.filters')) dirtyForms.add(d); });
  function isDirty() { Array.from(dirtyForms).forEach(d => { if (!document.body.contains(d)) dirtyForms.delete(d); }); return dirtyForms.size > 0; }
  function clearDirty() { dirtyForms.clear(); }
  function confirmLeave(go, what) {
    if (!isDirty()) { go(); return; }
    confirm({ title: 'Discard unsaved changes?', body: `You have unsaved changes in an open form. If you ${what || 'continue'}, they are lost.`, tone: 'warn', icon: 'triangle-alert', confirm: 'Discard changes', onConfirm: () => { clearDirty(); go(); } });
  }
  window.addEventListener('beforeunload', (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- Maker-checker approval (FRD 11, ROL, MAP) ----------
   * When the Entity Rule "Administrative change approval" is on, privileged role grants and role permission
   * changes are saved as a request with no effect. Another user with Approve on the same option applies or
   * rejects it. Payload ops are generic: { list, add } adds a record, { list, id, patch } changes fields. */
  function approvalRequired() { const s = session(); return !!(s && s.ctx && effectiveRule('admin_approval', s.ctx.branchId).value); }
  function requestChange(o) {
    db.pendingChanges = db.pendingChanges || [];
    const u = me() || {};
    const req = { id: uid('chg'), no: 'CHG-' + String(1000 + db.pendingChanges.length + 1), type: o.type, opt: o.opt, label: o.label, summary: o.summary || [], ops: o.ops, reason: o.reason || '', requestedBy: u.displayName, requestedById: u.id, requestedAt: nowStamp(), status: 'Pending approval' };
    db.pendingChanges.unshift(req); save();
    audit('Change submitted for approval', o.entity || 'Approval', { id: req.id, label: req.no + ' · ' + o.label }, req.summary, { reason: o.reason || '' });
    return req;
  }
  function pendingFor(pred) { return (db.pendingChanges || []).filter(c => c.status === 'Pending approval' && (!pred || pred(c))); }
  function canDecide(c) { const u = me(); return !!u && c.status === 'Pending approval' && c.requestedById !== u.id && can(c.opt, 'approve'); }
  function applyOps(ops) {
    ops.forEach(op => {
      const list = db[op.list] = db[op.list] || [];
      if (op.add) list.push(op.add);
      else { const r = list.find(x => x.id === op.id); if (r) Object.assign(r, op.patch); }
    });
  }
  function decideChange(id, approve, reason) {
    const c = (db.pendingChanges || []).find(x => x.id === id);
    if (!c || !canDecide(c)) { toast('You cannot decide this request. The requester cannot approve their own change.', 'err'); return false; }
    if (approve && !keepsAdmin(d => { applyOpsOn(d, c.ops); })) { toast(LAST_ADMIN_MSG, 'err'); return false; }
    if (approve) applyOps(c.ops);
    c.status = approve ? 'Approved' : 'Rejected'; c.decidedBy = me().displayName; c.decidedAt = nowStamp(); c.decisionReason = reason || '';
    save();
    audit(approve ? 'Change approved and applied' : 'Change rejected', 'Approval', { id: c.id, label: c.no + ' · ' + c.label }, c.summary, { reason: reason || '' });
    return true;
  }
  function applyOpsOn(d, ops) { ops.forEach(op => { const list = d[op.list] = d[op.list] || []; if (op.add) list.push(JSON.parse(JSON.stringify(op.add))); else { const r = list.find(x => x.id === op.id); if (r) Object.assign(r, JSON.parse(JSON.stringify(op.patch))); } }); }

  /* Instant tooltips for icon buttons: reuse their title text, keep it for screen readers via aria-label. */
  (function tooltips() {
    let tip = null, cur = null;
    const show = (el) => {
      const t = el.getAttribute('data-tt') || el.getAttribute('title');
      if (!t) return;
      if (el.hasAttribute('title')) { el.setAttribute('data-tt', t); el.removeAttribute('title'); }
      if (!tip) { tip = document.createElement('div'); tip.className = 'tip-pop'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
      tip.textContent = t; cur = el;
      tip.classList.toggle('in-layer', !!el.closest('.drawer, .modal, .palette, .menu'));   // buttons behind an open panel keep their tooltip hidden
      const r = el.getBoundingClientRect(), w = tip.offsetWidth;
      tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
      tip.style.top = (r.top - 34 < 8 ? r.bottom + 8 : r.top - 34) + 'px';
      requestAnimationFrame(() => tip && tip.classList.add('show'));
    };
    const hide = () => { cur = null; if (tip) tip.classList.remove('show'); };
    document.addEventListener('mouseover', (e) => { const el = e.target.closest && e.target.closest('.icon-btn, .sb-tool, .tpill[title], [data-tt], :is(.row-acts, .mx-acts, td.actions, .acts) .btn.ghost'); if (el && el !== cur) show(el); else if (!el && cur) hide(); });
    document.addEventListener('focusin', (e) => { const el = e.target.closest && e.target.closest('.icon-btn, .sb-tool, :is(.row-acts, .mx-acts, td.actions, .acts) .btn.ghost'); if (el) show(el); });
    ['focusout', 'scroll', 'click'].forEach(ev => document.addEventListener(ev, hide, true));
  })();

  window.UI = { THEMES, themeColours, applyBrand, brandLogo, brandLogoFull, brandName, maintState, fmtLocal, ROOT, R, relPath, ageOf, moduleScreens, visibleModules, openPalette, db, save, resetDb, by, L, uid, today, nowStamp, esc, icon, $, $$, initials, param, fmtDate, badge, tupleText, ctxKey, contextsFor, permsFor, optionById, can, assignmentUsable, isActiveOn,
    session, setSession, clearSession, me, audit, toast, drawer, confirm, page, table, field, showErrors, CODE_RE, normCode, validUrl, EMAIL_RE, PHONE_RE,
    historyDrawer, catalog, statusToggle, lastUpdated, codeName, prefs, savePrefs, contextPicker, effectiveRule, passwordRules, pwField, bindEyes, hasAnyAdmin, ADMIN_OPTS, rolesLabel,
    guard, scopeFor, privilegedAdmins, keepsAdmin, LAST_ADMIN_MSG, staleCheck, stampNew, stampEdit, createdLine, failure, simulatedFailure, isDirty, clearDirty, confirmLeave,
    fmtWhen, tzLabel, ctxTimezone, sessionProblem, endSession, userUsable, adminLevel, roleVisible, userInScope, roleStamp, eventVisible,
    approvalRequired, requestChange, pendingFor, canDecide, decideChange, openChangePassword, openMyProfile, openContextSwitcher, canViewAudit, avatarTone };
})();
