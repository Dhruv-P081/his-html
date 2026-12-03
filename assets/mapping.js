/* Shared access-mapping UI (Section 10, 11): assignment editor, revoke, effective permissions,
 * organizational scope (ADM-07), grant authority (ROL-03), maker-checker for privileged grants (11-AP). */
(function () {
  const { db, save, $, $$, icon, esc, drawer, field, showErrors, badge, L, toast, audit, me, nowStamp, uid, confirm, assignmentUsable, ctxKey, permsFor, tupleText, fmtDate, can } = UI;
  const OPT = 'admin.security.mapping';

  /* MAP-03: "today" in the branch timezone (inclusive dates). */
  function tzOf(branchId) { const b = L.branch(branchId); return (b && b.timezone) || 'Asia/Kuwait'; }
  function todayIn(branchId) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tzOf(branchId), year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return UI.today(); } }
  function addDays(d, n) { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); const p = v => String(v).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; }
  function overlaps(a, b) { return (!a.to || !b.from || b.from <= a.to) && (!b.to || !a.from || a.from <= b.to); }

  /* ---------- Scope (FIX-A, MAP-01, USR-01) ---------- */
  const scope = (act) => UI.scopeFor(OPT, act || 'view');
  function inScope(a, act) { const s = scope(act); return !!a && s.company(a.companyId) && s.branch(a.branchId); }
  /* A user is visible to an access administrator when one of their assignments, or (with no assignments) their HR home branch, is in scope. */
  function userInScope(u, act) {
    if (!u) return false; const s = scope(act); if (s.all) return true;
    const mine = db.assignments.filter(a => a.userId === u.id);
    if (mine.some(a => s.branch(a.branchId))) return true;
    const e = u.empId && L.emp(u.empId);
    return !mine.length && (!!(e && e.branchId && s.branch(e.branchId)) || !!(u.branchId && s.branch(u.branchId)));
  }
  function myLevel(a) { const s = scope('add'); if (s.all) return 'System'; if (a && a.companyId && s.wholeCompany(a.companyId)) return 'Company'; return 'Branch'; }
  const RANK = { Branch: 1, Company: 2, System: 3 };
  /* ROL-03, 10-F5: grant authority. Returns '' when the current user may grant the role in this tuple. */
  function roleAuthority(r, a) {
    if (!r) return 'Select the role.';
    const lvl = UI.adminLevel(r), mine = myLevel(a);
    if (RANK[lvl] > RANK[mine]) return `${r.code} is a ${lvl}-level role. Only a ${lvl}-level administrator can grant or change it.`;
    if (r.privileged) { const ps = UI.scopeFor('admin.security.users', 'admin'); if (!(ps.company(a.companyId) && (!a.branchId || ps.branch(a.branchId)))) return `${r.code} is privileged. Granting it needs privileged grant authority in this company.`; }
    return '';
  }
  const isPriv = r => !!(r && r.privileged);
  const pendingAdds = () => UI.pendingFor(c => c.opt === OPT).flatMap(c => c.ops.filter(o => o.add).map(o => ({ req: c, a: o.add })));
  const pendingTouches = id => UI.pendingFor(c => c.opt === OPT && c.ops.some(o => o.id === id && o.list === 'assignments' && !(o.patch && Object.keys(o.patch).length === 1 && 'isDefault' in o.patch)))[0];

  /* ---------- Full revalidation (MAP-02, MAP-03, 10-F2, 10-F5, 9-F7) ----------
   * Used on save, on copy and again when an approver applies a request. */
  function validate(a, o) {
    o = o || {}; const errs = {}; const act = o.act || 'add';
    const u = L.user(a.userId), c = L.company(a.companyId), b = L.branch(a.branchId), d = L.dept(a.deptId), r = L.role(a.roleId);
    const w = a.warehouseId ? L.wh(a.warehouseId) : null, cl = a.clinicId ? L.clinic(a.clinicId) : null;
    const s = scope(act);
    if (!u) errs.mUser = 'Select the user.';
    else if (!o.existing && u.status === 'Inactive') errs.mUser = 'This user account is inactive. Reactivate the account first.';
    else if (!o.existing && !o.skipUserScope && !userInScope(u, act)) errs.mUser = 'This user is outside your administrative scope.';
    if (!c) errs.mCo = 'Select the company.'; else if (c.status !== 'Active') errs.mCo = 'The company is inactive.'; else if (!s.company(c.id)) errs.mCo = 'This company is outside your administrative scope.';
    if (!b) errs.mBr = 'Select the branch.'; else if (b.companyId !== a.companyId) errs.mBr = 'Branch does not belong to the company.'; else if (b.status !== 'Active') errs.mBr = 'The branch is inactive.'; else if (!s.branch(b.id)) errs.mBr = 'This branch is outside your administrative scope.';
    if (!d) errs.mDp = 'Select the department.'; else if (d.branchId !== a.branchId) errs.mDp = 'Department does not belong to the branch.'; else if (d.status !== 'Active') errs.mDp = 'The department is inactive.';
    if (a.clinicId) { if (!cl || (d && !d.clinicIds.includes(a.clinicId))) errs.mCl = 'Clinic is not linked to this department.'; else if (cl.status !== 'Active') errs.mCl = 'The clinic is inactive.'; }
    if (a.warehouseId) { if (!w || w.branchId !== a.branchId) errs.mWh = 'Warehouse must belong to the same branch.'; else if (w.status !== 'Active') errs.mWh = 'The warehouse is inactive.'; }
    if (!r) errs.mRole = 'Select the role.';
    else if (r.status !== 'Active') errs.mRole = 'The role is inactive and cannot be assigned.';
    else if (r.scope === 'Company' && r.companyId !== a.companyId) errs.mRole = 'This company role cannot be used in another company.';
    else { const why = roleAuthority(r, a); if (why) errs.mRole = why; }
    if (!a.from) errs.mFrom = 'Effective from is required.';
    if (a.to && a.from && a.to < a.from) errs.mTo = 'Effective to must be on or after effective from.';
    if (!errs.mRole && a.roleId && a.from) {
      const dup = db.assignments.find(x => x.id !== a.id && x.userId === a.userId && x.roleId === a.roleId && x.status === 'Active' && ctxKey(x) === ctxKey(a) && overlaps(x, a));
      if (dup) errs.mRole = `Duplicate: the same role already exists for this exact context from ${fmtDate(dup.from)}${dup.to ? ' to ' + fmtDate(dup.to) : ''}.`;
      const pd = pendingAdds().find(p => p.req.id !== o.requestId && p.a.id !== a.id && p.a.userId === a.userId && p.a.roleId === a.roleId && ctxKey(p.a) === ctxKey(a) && overlaps(p.a, a));
      if (pd) errs.mRole = `A request for this grant is already pending approval (${pd.req.no}).`;
    }
    // 9-F7, MAP-10: a default context must resolve to a valid assignment.
    if (a.isDefault && !Object.keys(errs).length) {
      // MAP-10: the default is about the context tuple, so the account's own state (for example a new account that is
      // still pending activation) does not stop it; the account check runs at sign-in.
      let st = assignmentUsable(Object.assign({}, a, { status: 'Active' }));
      if (!st.ok && /^User:/.test(st.why)) { const t = todayIn(a.branchId); st = a.from > t ? { ok: false, why: 'Starts ' + fmtDate(a.from) } : a.to && a.to < t ? { ok: false, why: 'Expired ' + fmtDate(a.to) } : { ok: true, why: 'Active' }; }
      const future = a.from > todayIn(a.branchId) && /^Starts/.test(st.why);
      const otherUsable = db.assignments.some(x => x.userId === a.userId && x.id !== a.id && assignmentUsable(x).ok);
      if (!st.ok && !(future && !otherUsable)) errs.mDef = future ? 'A future assignment can be the default only when the user has no usable assignment today.' : 'The default must be a valid assignment: ' + st.why + '.';
    }
    return errs;
  }

  function denied(a, why) {
    audit('Privileged action denied', 'Access mapping', { id: a.id || 'new', label: `${(L.user(a.userId) || {}).login || '?'} / ${(L.role(a.roleId) || {}).code || '?'}` }, [], { outcome: 'Denied', reason: why });
  }


  /* ---------- Shared presentation (Design v2). The glue CSS ships with this file because user.html uses it too. ---------- */
  if (!document.getElementById('mx-css')) {
    const st = document.createElement('style'); st.id = 'mx-css';
    st.textContent = `
.mx-ctx { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 2px 3px; min-width: 0; }
.mx-c { display: inline-flex; align-items: center; height: 22px; padding: 0 7px; border-radius: 6px; background: var(--soft); border: 1px solid var(--line); font-size: 11.5px; font-weight: 700; color: var(--ink); white-space: nowrap; max-width: 170px; overflow: hidden; text-overflow: ellipsis; }
.mx-c.lead { background: var(--sel); color: var(--sel-ink); border-color: transparent; }
.mx-c.none { color: var(--mute); font-weight: 600; background: none; border-style: dashed; }
.mx-seg { display: inline-flex; align-items: center; gap: 3px; min-width: 0; }
.mx-sep { display: inline-grid; color: var(--mute); } .mx-sep .ico { width: 12px; height: 12px; }
.mx-ctx.lg .mx-c { height: 28px; padding: 0 10px; font-size: 12.5px; max-width: 260px; }
.mx-role { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border-radius: 999px; background: var(--soft); border: 1px solid var(--line); font-size: 12px; font-weight: 700; color: var(--ink); white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.mx-role .ico { width: 13px; height: 13px; flex: none; }
.mx-role.priv { background: var(--violet-bg); color: var(--violet); border-color: transparent; }
.mx-val { font-size: 12.5px; font-weight: 600; }
.mx-val > span { white-space: nowrap; }
.mx-val .ico { width: 12px; height: 12px; color: var(--mute); vertical-align: -1px; }
.mx-left { font-size: 11.5px; color: var(--sub); font-weight: 600; }
.mx-left.warn { color: var(--warning); } .mx-left.err { color: var(--error); } .mx-left.info { color: var(--info); }
.mx-star { display: inline-grid; color: #F59E0B; } .mx-star svg { fill: #F59E0B; width: 15px; height: 15px; }
.mx-wiz .steps { margin-bottom: 18px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--raised); }
.mx-wiz .steps .st { border: 0; background: none; font: inherit; font-size: 12.5px; font-weight: 700; color: var(--mute); cursor: default; padding: 2px 0; }
.mx-wiz .steps .st.done, .mx-wiz .steps .st.now { cursor: pointer; }
.mx-wiz .steps .st .n { width: 22px; height: 22px; border-radius: 50%; display: inline-grid; place-items: center; font-size: 11px; font-weight: 800; background: var(--soft); border: 1px solid var(--line-strong); }
.mx-wiz .steps .st.now .n { background: var(--primary); border-color: var(--primary); color: var(--on-primary, #fff); }
.mx-wiz .steps .st.done .n { background: var(--success-bg); border-color: transparent; color: var(--success); }
.mx-wiz .steps .st .n .ico { width: 12px; height: 12px; }
.mx-grid { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 20px; align-items: start; }
.mx-aside { position: sticky; top: 0; display: grid; gap: 10px; }
.mx-sum { border: 1px solid var(--line); border-radius: 12px; padding: 14px; background: var(--raised); }
.mx-sum .psec-h { margin-bottom: 8px; }
.mx-sum dl { margin: 0; display: grid; gap: 10px; }
.mx-sum dt { font-size: 11px; font-weight: 700; color: var(--mute); margin-bottom: 3px; }
.mx-sum dd { margin: 0; font-weight: 600; font-size: 13px; min-width: 0; overflow-wrap: anywhere; }
.mx-sum .unset { color: var(--mute); font-weight: 600; font-style: italic; }
.mx-h { font-size: 15px; font-weight: 800; margin: 0 0 4px; }
.mx-p { color: var(--sub); font-size: 12.5px; margin: 0 0 14px; }
.mx-list { display: grid; gap: 6px; max-height: 420px; overflow-y: auto; padding: 2px; }
.mx-list.c2 { grid-template-columns: 1fr 1fr; }
.mx-pick { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); font: inherit; color: var(--ink); text-align: start; cursor: pointer; transition: border-color .12s, box-shadow .12s; min-width: 0; }
.mx-pick:hover:not(:disabled) { border-color: var(--line-strong); }
.mx-pick.on { border-color: var(--primary-light); box-shadow: var(--ring); }
.mx-pick:disabled { opacity: .55; cursor: not-allowed; }
.mx-pick .grow b { display: block; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mx-pick .grow span { display: block; font-size: 11.5px; color: var(--sub); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mx-pick .mx-radio { width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--line-strong); flex: none; }
.mx-pick.on .mx-radio { border: 5px solid var(--primary-light); }
.mx-pick .tile { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; flex: none; }
.mx-pick .tile .ico { width: 16px; height: 16px; }
.mx-quick { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.mx-warns { display: grid; gap: 8px; }
.mx-warns .callout { font-size: 12.5px; }
.mx-warns .callout .ico { width: 16px; height: 16px; flex: none; margin-top: 1px; }
.mx-warns ul { margin: 6px 0 0; padding-inline-start: 18px; }
.mx-warns li { margin-bottom: 6px; }
.mx-acards { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 12px; padding: 0 16px 16px; }
.mx-acard { border: 1px solid var(--line); border-radius: 12px; padding: 14px; background: var(--card); display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.mx-acard .diff { grid-template-columns: 110px 1fr 1fr; font-size: 12px; }
.mx-acard .who b { display: block; font-size: 13px; } .mx-acard .who span { font-size: 11.5px; color: var(--sub); }
.mx-acard .acts { display: flex; gap: 8px; justify-content: flex-end; margin-top: auto; align-items: center; }
.mx-recent { padding: 0 16px 14px; }
.mx-recent summary { cursor: pointer; font-size: 12.5px; font-weight: 700; color: var(--sub); padding: 6px 0; }
.mx-recent .rd { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font-size: 12.5px; padding: 6px 0; border-top: 1px solid var(--line); }
.mx-head { display: flex; gap: 14px; align-items: center; margin-bottom: 6px; }
.mx-head .avatar { width: 46px; height: 46px; font-size: 15px; }
.mx-head .grow b { font-size: 16px; display: block; }
.mx-acts { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0 4px; }
@media (max-width: 900px) { .mx-grid { grid-template-columns: 1fr; } .mx-aside { position: static; } .mx-list.c2 { grid-template-columns: 1fr; } }
`;
    document.head.appendChild(st);
  }
  const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
  /* Compact breadcrumb of the access tuple: Company › Branch › Department › Clinic › Warehouse. */
  function ctxChips(a, o) {
    o = o || {}; const full = !!o.full;
    if (!a || !a.companyId) return '<span class="mx-c none">Not selected</span>';
    const co = L.company(a.companyId) || {}, br = L.branch(a.branchId) || {};
    const parts = [[full ? co.name : co.code, co.name, 'lead']];
    if (a.branchId) parts.push([full ? br.name : br.code, br.name]);
    if (a.deptId) parts.push([L.dName(a.deptId), 'Department: ' + L.dName(a.deptId)]);
    if (a.clinicId) parts.push([L.clName(a.clinicId), 'Clinic: ' + L.clName(a.clinicId)]);
    if (a.warehouseId) parts.push([L.wName(a.warehouseId), 'Warehouse: ' + L.wName(a.warehouseId)]);
    else if (full && a.deptId) parts.push(['No warehouse', 'No warehouse access', 'none']);
    const sep = `<span class="mx-sep" aria-hidden="true">${icon('chevron-right', 'flip-rtl')}</span>`;
    return `<span class="mx-ctx${full ? ' lg' : ''}">${parts.map((p, i) => `<span class="mx-seg">${i ? sep : ''}<span class="mx-c ${p[2] || ''}" title="${esc(p[1] || p[0])}">${esc(p[0] || '?')}</span></span>`).join('')}</span>`;
  }
  function rolePill(r) {
    if (!r) return '<span class="mx-c none">Not selected</span>';
    return `<span class="mx-role${r.privileged ? ' priv' : ''}" title="${esc(r.code + (r.privileged ? ' · privileged role' : ''))}">${icon(r.privileged ? 'shield' : 'key-round')}${esc(r.name)}</span>`;
  }
  /* "from → to" and the days left, in the branch timezone. */
  function validity(a) {
    const t = todayIn(a.branchId);
    let left = '';
    if (a.status !== 'Active') left = `<span class="mx-left">${a.revokedAt ? 'Revoked' : 'Inactive'}</span>`;
    else if (a.from && a.from > t) { const n = daysBetween(t, a.from); left = `<span class="mx-left info">Starts in ${n} day${n === 1 ? '' : 's'}</span>`; }
    else if (a.to && a.to < t) left = '<span class="mx-left err">Ended</span>';
    else if (a.to) { const n = daysBetween(t, a.to); left = `<span class="mx-left ${n <= 30 ? 'warn' : ''}">${n === 0 ? 'Last day today' : n + ' day' + (n === 1 ? '' : 's') + ' left'}</span>`; }
    else left = '<span class="mx-left">Open-ended</span>';
    return `<div class="mx-val"><span>${fmtDate(a.from)}</span> ${icon('arrow-right', 'flip-rtl')} <span>${a.to ? fmtDate(a.to) : 'Open'}</span></div>${left}`;
  }
  const daysLeft = a => (a.to ? daysBetween(todayIn(a.branchId), a.to) : null);

  /* MAP-07: role preview before saving. Warnings and the screen list are shown in different places of the panel. */
  function previewWarnings(a) {
    const r = L.role(a.roleId); if (!r) return [];
    const rows = Object.entries(r.perms || {}).map(([o, acts]) => [UI.optionById(o), acts]).filter(x => x[0] && (!x[0].warehouse || a.warehouseId));
    const dep = L.dept(a.deptId), cl = a.clinicId && L.clinic(a.clinicId);
    const warn = [];
    if (!rows.length) warn.push('This role grants no permissions in this context.');
    if (dep && dep.status !== 'Active') warn.push('The department is inactive, so the assignment will not authorize.');
    if (cl && cl.status !== 'Active') warn.push('The clinic is inactive, so the assignment will not authorize.');
    if (r.status !== 'Active') warn.push('The role is inactive and cannot be assigned.');
    return warn;
  }
  function rolePreview(a) {
    const r = L.role(a.roleId); if (!r) return '';
    const rows = Object.entries(r.perms || {}).map(([o, acts]) => [UI.optionById(o), acts]).filter(x => x[0] && (!x[0].warehouse || a.warehouseId));
    const dropped = Object.keys(r.perms || {}).map(UI.optionById).filter(o => o && o.warehouse && !a.warehouseId).length;
    const mods = {};
    rows.forEach(([o, acts]) => { const m = (db.modules.find(x => x.id === o.moduleId) || {}).name || 'Other'; (mods[m] = mods[m] || []).push(`${o.name} (${acts.map(k => db.ACTIONS[k]).join(', ')})`); });
    return rows.length ? `<details class="mx-sum" style="margin-top:12px"><summary class="small" style="cursor:pointer"><b>What ${esc(r.name)} allows here</b> · ${rows.length} screen${rows.length > 1 ? 's' : ''}${dropped ? ` · ${dropped} warehouse screen${dropped > 1 ? 's need' : ' needs'} a warehouse` : ''}</summary><div class="small" style="margin-top:10px">${Object.entries(mods).map(([m, l]) => `<div style="margin-bottom:6px"><b>${esc(m)}</b>: <span class="muted">${esc(l.join('; '))}</span></div>`).join('')}</div></details>` : '';
  }

  const labelOf = a => `${(L.user(a.userId) || {}).login} / ${tupleText(a, true)} / ${(L.role(a.roleId) || {}).code}`;
  /* Apply a change directly, or as a maker-checker request when approval is required for privileged roles (11-AP). */
  function commit(o) {
    const needApproval = isPriv(o.r) && UI.approvalRequired();
    if (needApproval) {
      const ops = (o.kind === 'add' ? [{ list: 'assignments', add: o.rec }] : [{ list: 'assignments', id: o.rec.id, patch: o.patch }]).concat(o.extraOps || []);
      const req = UI.requestChange({ type: o.kind === 'add' ? 'Privileged grant' : 'Privileged assignment change', opt: OPT, entity: 'Access mapping', label: o.label, summary: o.summary, reason: o.reason, ops });
      audit('Assignment change requested', 'Access mapping', { id: o.rec.id, label: o.label }, o.summary, { reason: o.reason + ' (' + req.no + ', pending approval)' });
      return { pending: req };
    }
    if (o.kind === 'add') db.assignments.push(o.rec); else Object.assign(o.rec, o.patch);
    (o.extraOps || []).forEach(op => { const x = db.assignments.find(y => y.id === op.id); if (x) Object.assign(x, op.patch); });
    save();
    audit(o.kind === 'add' ? 'Assignment granted' : 'Assignment edited', 'Access mapping', { id: o.rec.id, label: o.label }, o.summary, { reason: o.reason });
    audit(o.kind === 'add' ? 'Assignment granted' : 'Assignment edited', 'User', { id: o.rec.userId, label: L.user(o.rec.userId).login }, [['Assignment', '', o.label]], { reason: o.reason });
    return { applied: true };
  }

  /* MAP-01..04, MAP-07, MAP-10..11, MAP-13..14, MAP-16, 11-W2.
   * New grants use a stepped panel (User, Context, Role and dates, Review) with a live summary and warnings.
   * Editing an existing assignment only changes validity and the default flag; the tuple and role are fixed. */
  const STEPS = ['User', 'Context', 'Role and dates', 'Review'];
  const STEP_OF = { mUser: 0, mCo: 1, mBr: 1, mDp: 1, mCl: 1, mWh: 1, mRole: 2, mFrom: 2, mTo: 2, mDef: 2, mReason: 3 };
  function assignmentDrawer(existing, userId, onDone, preset) {
    const act = existing ? 'edit' : 'add';
    if (existing && !inScope(existing, 'edit')) { toast('This assignment is outside your administrative scope.', 'err'); return; }
    if (existing && pendingTouches(existing.id)) { toast(`A change to this assignment is already pending approval (${pendingTouches(existing.id).no}).`, 'err'); return; }
    const sc = scope(act);
    const a = existing ? Object.assign({}, existing) : Object.assign({ userId: userId || '', companyId: '', branchId: '', deptId: '', clinicId: null, warehouseId: null, roleId: '', from: UI.today(), to: '', isDefault: false }, preset || {});
    const v0 = existing ? existing.version : null;
    const userLocked = !!(existing || userId);
    const users = db.users.filter(u => (u.status !== 'Inactive' && userInScope(u, act)) || u.id === a.userId);
    let step = existing ? 2 : preset && preset.roleId ? 2 : userLocked ? 1 : 0, reached = step;
    const userCard = u => `<span class="avatar" translate="no">${esc(UI.initials(u.displayName))}</span><span class="grow"><b>${esc(u.displayName)}</b><span>${esc(u.login)} · ${esc(u.type || 'User')}${u.status !== 'Active' ? ' · ' + esc(u.status) : ''}${u.blocked ? ' · Blocked' : ''}</span></span>`;
    const lockedUser = () => { const u = L.user(a.userId); return u ? `<div class="mx-pick on" style="cursor:default">${userCard(u)}</div>` : ''; };
    drawer({ title: existing ? 'Edit assignment' : 'Grant access', sub: existing ? 'Change the validity or the default context. The user, context and role stay as granted.' : 'Give one user one role in one exact context.' + (sc.all ? '' : ` Your scope: ${esc(sc.label)}.`), wide: true,
      body: `<div class="mx-wiz"><div class="err-summary hidden" style="margin-bottom:14px"></div>
        ${existing ? '' : `<div class="steps" role="list">${STEPS.map((t, i) => `<button type="button" class="st" data-go="${i}" role="listitem"><span class="n">${i + 1}</span>${esc(t)}</button>`).join('')}</div>`}
        <div class="mx-grid"><div class="mx-main">
          <section data-step="0" ${existing ? 'hidden' : ''}>
            <h3 class="mx-h">Who needs access?</h3><p class="mx-p">Active accounts in your scope. Inactive accounts must be reactivated first.</p>
            ${userLocked ? lockedUser() : `<div class="search" style="margin-bottom:10px">${icon('search')}<input class="input" id="mUserQ" placeholder="Search name or login" aria-label="Search users"></div><div class="mx-list" id="mUser" role="listbox" aria-label="User"></div>`}
            <div class="err hidden" data-err="mUser"></div>
          </section>
          <section data-step="1" hidden>
            <h3 class="mx-h">Where will they work?</h3><p class="mx-p">Pick the exact context. A blank clinic means no clinic, never all clinics; a blank warehouse means no warehouse access.</p>
            <div class="form-grid c2">
              <div class="field"><label for="mCo">Company<span class="req">*</span></label><select class="input" id="mCo"></select><div class="err hidden" data-err="mCo"></div></div>
              <div class="field"><label for="mBr">Branch<span class="req">*</span></label><select class="input" id="mBr"></select><div class="err hidden" data-err="mBr"></div></div>
              <div class="field"><label for="mDp">Department<span class="req">*</span></label><select class="input" id="mDp"></select><div class="err hidden" data-err="mDp"></div></div>
              <div class="field"><label for="mCl">Clinic or specialty</label><select class="input" id="mCl"></select><div class="err hidden" data-err="mCl"></div></div>
              <div class="field"><label for="mWh">Warehouse</label><select class="input" id="mWh"></select><div class="err hidden" data-err="mWh"></div></div>
            </div>
          </section>
          <section data-step="2" hidden>
            ${existing ? `<div class="psec" style="padding-top:0"><div class="psec-h">Granted access</div><div class="kv2"><div><div class="k">User</div><div class="v">${esc(L.uName(a.userId))}</div></div><div><div class="k">Role</div><div class="v">${rolePill(L.role(a.roleId))}</div></div><div style="grid-column:1/-1"><div class="k">Context</div><div class="v">${ctxChips(a, { full: true })}</div></div></div><div class="xs muted" style="margin-top:10px">${UI.createdLine(existing)}${existing.approvedBy ? ` · Approved by ${esc(existing.approvedBy)} on ${UI.fmtWhen(existing.approvedAt)}` : ''}</div></div>`
              : `<h3 class="mx-h">Which role, and for how long?</h3><p class="mx-p">Roles beyond your grant authority are shown but cannot be picked.</p>
              <div class="search" style="margin-bottom:10px">${icon('search')}<input class="input" id="mRoleQ" placeholder="Search roles" aria-label="Search roles"></div>
              <div class="mx-list c2" id="mRole" role="listbox" aria-label="Role" style="max-height:300px"></div><div class="err hidden" data-err="mRole"></div>`}
            <div class="form-grid c2" style="margin-top:16px">
              ${field({ id: 'mFrom', label: 'Effective from', type: 'date', req: true, value: a.from, hint: 'Dates are inclusive, in the branch timezone.' })}
              ${field({ id: 'mTo', label: 'Effective to', type: 'date', value: a.to, hint: 'Leave blank for open-ended access.' })}
            </div>
            <div class="mx-quick" aria-label="Quick end dates"><span class="xs muted" style="align-self:center">Ends:</span>${[['', 'Open-ended'], [30, '30 days'], [90, '90 days'], [365, '1 year']].map(q => `<button type="button" class="fchip" data-q="${q[0]}">${q[1]}</button>`).join('')}</div>
            <div style="margin-top:14px"><label class="check"><input type="checkbox" id="mDef" ${a.isDefault ? 'checked' : ''}> Make this the user's default context</label><div class="hint">Each user has one default. Setting this one clears the others.</div><div class="err hidden" data-err="mDef"></div></div>
            ${existing ? `<div style="margin-top:16px">${field({ id: 'mReason', label: 'Reason for change', type: 'textarea', req: true, full: true })}</div>` : ''}
          </section>
          ${existing ? '' : `<section data-step="3" hidden>
            <h3 class="mx-h">Review and confirm</h3><p class="mx-p">Check the grant below. Every row is revalidated when you confirm.</p>
            <div class="mx-sum" id="mReview"></div>
            <div id="mPreview"></div>
            <div style="margin-top:16px">${field({ id: 'mReason', label: 'Reason for this grant', type: 'textarea', req: true, full: true, hint: 'Recorded in the audit log and shown to the approver.' })}</div>
          </section>`}
        </div>
        <aside class="mx-aside"><div class="mx-sum" id="mSum"></div><div class="mx-warns" id="mCheck"></div></aside></div></div>`,
      foot: `<span class="grow small muted" id="mStepTxt"></span><button class="btn" data-close>Cancel</button>${existing ? '' : `<button class="btn" id="mBack">${icon('arrow-left', 'flip-rtl')} Back</button><button class="btn primary" id="mNext">Next ${icon('arrow-right', 'flip-rtl')}</button>`}<button class="btn primary" id="mSave" disabled>${existing ? 'Save changes' : 'Grant access'}</button>`,
      onMount: (el, close) => {
        const s = id => $('#' + id, el);
        const opt = (list, val, ph) => `<option value="">${ph}</option>` + list.map(x => `<option value="${x[0]}" ${val === x[0] ? 'selected' : ''} ${x[2] ? 'disabled' : ''}>${esc(x[1])}</option>`).join('');
        const needsApproval = () => isPriv(L.role(a.roleId)) && UI.approvalRequired();
        /* ---- user picker ---- */
        function drawUsers() {
          const host = s('mUser'); if (!host || userLocked) return;
          const q = (s('mUserQ').value || '').trim().toLowerCase();
          const list = users.filter(u => !q || (u.displayName + ' ' + u.login).toLowerCase().includes(q)).slice(0, 60);
          host.innerHTML = list.length ? list.map(u => `<button type="button" class="mx-pick ${a.userId === u.id ? 'on' : ''}" data-u="${u.id}" role="option" aria-selected="${a.userId === u.id}">${userCard(u)}<span class="xs muted">${db.assignments.filter(x => x.userId === u.id && x.status === 'Active').length} active</span></button>`).join('') : `<div class="empty" style="padding:20px">${icon('user-search')}<b>No users found</b><span>Try another name or login.</span></div>`;
          $$('[data-u]', host).forEach(b => b.addEventListener('click', () => { a.userId = b.dataset.u; UI.markDirty && UI.markDirty(); drawUsers(); check(); }));
        }
        /* ---- role picker ---- */
        function drawRoles() {
          const host = s('mRole'); if (!host || existing) return;
          const q = (s('mRoleQ').value || '').trim().toLowerCase();
          const list = db.roles.filter(r => (r.scope === 'System' ? (scope('view').all || !r.protected) : r.companyId === a.companyId) && (!q || (r.name + ' ' + r.code).toLowerCase().includes(q)))
            .map(r => { const why = r.status !== 'Active' ? 'Inactive role' : a.companyId ? roleAuthority(r, a) : ''; return { r, why }; })
            .sort((x, y) => (!!x.why - !!y.why) || x.r.name.localeCompare(y.r.name));
          host.innerHTML = list.length ? list.map(({ r, why }) => `<button type="button" class="mx-pick ${a.roleId === r.id ? 'on' : ''}" data-r="${r.id}" ${why ? 'disabled' : ''} title="${esc(why || r.description || '')}" role="option" aria-selected="${a.roleId === r.id}"><span class="tile ${r.privileged ? 't-lilac' : 't-sky'}">${icon(r.privileged ? 'shield' : 'key-round')}</span><span class="grow"><b>${esc(r.name)}</b><span>${why ? esc(why.length > 60 ? 'Beyond your grant authority' : why) : esc(UI.adminLevel(r) + ' level' + (r.privileged ? ' · privileged' : ''))}</span></span></button>`).join('')
            : `<div class="empty" style="padding:20px;grid-column:1/-1">${icon('key-round')}<b>No roles</b><span>${a.companyId ? 'No role matches this search.' : 'Pick the context first.'}</span></div>`;
          $$('[data-r]', host).forEach(b => b.addEventListener('click', () => { a.roleId = b.dataset.r; drawRoles(); check(); }));
        }
        function cascade() {
          // FIX-A: only companies and branches inside the administrator's scope.
          s('mCo').innerHTML = opt(db.companies.filter(c => sc.company(c.id) || c.id === a.companyId).map(c => [c.id, c.code + ' · ' + c.name + (c.status !== 'Active' ? ' (inactive)' : ''), c.status !== 'Active']), a.companyId, 'Select company');
          s('mBr').innerHTML = opt(db.branches.filter(b => b.companyId === a.companyId && (sc.branch(b.id) || b.id === a.branchId)).map(b => [b.id, b.name + (b.status !== 'Active' ? ' (inactive)' : ''), b.status !== 'Active']), a.branchId, a.companyId ? 'Select branch' : 'Select company first');
          s('mDp').innerHTML = opt(db.departments.filter(d => d.branchId === a.branchId).map(d => [d.id, d.code + ' · ' + d.name + (d.status !== 'Active' ? ' (inactive)' : ''), d.status !== 'Active']), a.deptId, a.branchId ? 'Select department' : 'Select branch first');
          const dep = L.dept(a.deptId);
          s('mCl').innerHTML = opt((dep ? dep.clinicIds : []).map(id => [id, L.clName(id) + (L.clinic(id).status !== 'Active' ? ' (inactive)' : ''), L.clinic(id).status !== 'Active']), a.clinicId || '', dep && dep.clinicIds.length ? 'No clinic' : 'Department has no clinic links');
          s('mWh').innerHTML = opt(db.warehouses.filter(w => w.branchId === a.branchId).map(w => [w.id, w.code + ' · ' + w.name + (w.status !== 'Active' ? ' (inactive)' : ''), w.status !== 'Active']), a.warehouseId || '', 'No warehouse');
          ['mCo', 'mBr', 'mDp', 'mCl', 'mWh'].forEach(id => { s(id).disabled = !!existing; });
          s('mBr').disabled = s('mBr').disabled || !a.companyId; s('mDp').disabled = s('mDp').disabled || !a.branchId;
          // A role picked for another company is no longer valid.
          const r = L.role(a.roleId); if (r && r.scope === 'Company' && r.companyId !== a.companyId && !existing) a.roleId = '';
          drawRoles(); check();
        }
        const stepReady = i => i === 0 ? !!a.userId : i === 1 ? !!(a.companyId && a.branchId && a.deptId) : i === 2 ? !!(a.roleId && s('mFrom').value && !(s('mTo').value && s('mTo').value < s('mFrom').value)) : !!s('mReason').value.trim();
        function summary() {
          const u = L.user(a.userId), r = L.role(a.roleId);
          const val = a.from ? `${fmtDate(a.from)} ${icon('arrow-right', 'flip-rtl')} ${a.to ? fmtDate(a.to) : 'Open-ended'}` : '<span class="unset">Not set</span>';
          return `<div class="psec-h">${icon('clipboard-list')} Summary</div><dl>
            <div><dt>User</dt><dd>${u ? `<span class="row" style="gap:8px"><span class="avatar sm" translate="no">${esc(UI.initials(u.displayName))}</span><span class="grow"><b style="display:block">${esc(u.displayName)}</b><span class="xs muted">${esc(u.login)}</span></span></span>` : '<span class="unset">Not selected</span>'}</dd></div>
            <div><dt>Context</dt><dd>${a.companyId ? ctxChips(a) : '<span class="unset">Not selected</span>'}</dd></div>
            <div><dt>Role</dt><dd>${r ? rolePill(r) : '<span class="unset">Not selected</span>'}</dd></div>
            <div><dt>Validity</dt><dd class="mx-val" style="white-space:normal">${val}</dd></div>
            <div><dt>Default context</dt><dd>${s('mDef').checked ? `<span class="mx-star">${icon('star')}</span> Yes` : 'No'}</dd></div>
            <div><dt>Takes effect</dt><dd>${r ? (needsApproval() ? '<span class="badge b-warn">After approval</span>' : '<span class="badge b-ok">Immediately on save</span>') : '<span class="unset">Pick a role</span>'}</dd></div></dl>`;
        }
        function check() {
          const u = L.user(a.userId), r = L.role(a.roleId);
          a.from = s('mFrom').value; a.to = s('mTo').value;
          const same = u ? db.assignments.filter(x => x.id !== a.id && x.userId === u.id && x.status === 'Active' && ctxKey(x) === ctxKey(a)) : [];
          // 11-W2: transfer overlap between different contexts.
          const other = u && a.deptId && !existing ? db.assignments.filter(x => x.userId === u.id && x.status === 'Active' && ctxKey(x) !== ctxKey(a) && overlaps(x, a) && (!x.to || x.to >= UI.today())) : [];
          const w = [];
          if (r && needsApproval()) w.push(['warn', 'shield-alert', `<b>Needs approval.</b> ${esc(r.name)} is privileged. Saving creates a request with no effect until another administrator approves it.`]);
          else if (r && isPriv(r)) w.push(['info', 'shield', `<b>Privileged role.</b> ${esc(r.name)} includes administrative rights. Grant it only when needed.`]);
          if (u && a.deptId && same.length) w.push(['info', 'layers', `${esc(u.displayName)} already has ${same.length === 1 ? 'one role' : same.length + ' roles'} here: ${esc(same.map(x => L.rName(x.roleId)).join(', '))}. Their actions combine in this exact context only.`]);
          if (other.length) w.push(['warn', 'triangle-alert', `<div class="grow"><b>Overlaps other access.</b> These assignments run in the same period in other contexts:<ul>${other.map(x => `<li>${esc(tupleText(x, true))} · ${esc(L.rName(x.roleId))} · ${fmtDate(x.from)} to ${x.to ? fmtDate(x.to) : 'open'}${a.from && a.from > x.from && can(OPT, 'edit') && inScope(x, 'edit') ? `<br><button type="button" class="btn sm" style="margin-top:6px" data-enddate="${x.id}">End it on ${fmtDate(addDays(a.from, -1))}</button>` : ''}</li>`).join('')}</ul></div>`]);
          if (r) previewWarnings(a).forEach(t => w.push(['warn', 'triangle-alert', esc(t)]));
          s('mCheck').innerHTML = w.map(x => `<div class="callout ${x[0]}">${icon(x[1])}${/^<div/.test(x[2]) ? x[2] : `<span>${x[2]}</span>`}</div>`).join('');
          $$('[data-enddate]', el).forEach(btn => btn.addEventListener('click', () => endDate(db.assignments.find(x => x.id === btn.dataset.enddate), addDays(a.from, -1), check)));
          s('mSum').innerHTML = summary();
          const rv = s('mReview'); if (rv) rv.innerHTML = `<div class="kv2"><div><div class="k">User</div><div class="v">${u ? esc(u.displayName) + ` <span class="xs muted">${esc(u.login)}</span>` : '—'}</div></div><div><div class="k">Role</div><div class="v">${rolePill(r)}</div></div><div style="grid-column:1/-1"><div class="k">Context</div><div class="v">${ctxChips(a, { full: true })}</div></div><div><div class="k">Effective from</div><div class="v">${fmtDate(a.from) || '—'}</div></div><div><div class="k">Effective to</div><div class="v">${a.to ? fmtDate(a.to) : 'Open-ended'}</div></div><div><div class="k">Default context</div><div class="v">${s('mDef').checked ? 'Yes' : 'No'}</div></div><div><div class="k">Takes effect</div><div class="v">${needsApproval() ? 'After independent approval' : 'Immediately on save'}</div></div></div>`;
          const pv = s('mPreview'); if (pv) pv.innerHTML = r ? rolePreview(a) : '';
          if (existing) { const pv2 = rolePreview(a); s('mCheck').insertAdjacentHTML('beforeend', pv2); }
          nav();
        }
        function nav() {
          $$('section[data-step]', el).forEach(x => { x.hidden = existing ? !(+x.dataset.step === 2) : +x.dataset.step !== step; });
          $$('.steps .st', el).forEach(b => { const i = +b.dataset.go; b.classList.toggle('now', i === step); b.classList.toggle('done', i < step || (i <= reached && i !== step && stepReady(i))); b.querySelector('.n').innerHTML = i < step ? icon('check') : String(i + 1); b.disabled = i > reached; b.setAttribute('aria-current', i === step ? 'step' : 'false'); });
          const save = s('mSave');
          if (existing) { save.disabled = !(stepReady(2) && s('mReason').value.trim()); s('mStepTxt').textContent = ''; save.textContent = needsApproval() ? 'Submit for approval' : 'Save changes'; return; }
          s('mStepTxt').textContent = `Step ${step + 1} of ${STEPS.length}`;
          const show = (b, on) => { b.style.display = on ? '' : 'none'; };
          show(s('mBack'), !(step === 0 || (userLocked && step === 1)));
          show(s('mNext'), step !== 3); show(save, step === 3);
          s('mNext').disabled = !stepReady(step);
          save.disabled = !(stepReady(0) && stepReady(1) && stepReady(2) && stepReady(3));
          save.textContent = needsApproval() ? 'Submit for approval' : 'Grant access';
        }
        /* Validate the fields of one step before moving on (full revalidation happens again on save). */
        function stepErrors(i) {
          const errs = validate(Object.assign({}, a, { isDefault: s('mDef').checked }), { act, existing: !!existing });
          Object.keys(errs).forEach(k => { if ((STEP_OF[k] == null ? 2 : STEP_OF[k]) > i) delete errs[k]; });
          return errs;
        }
        function goto(i) {
          if (i > step) { const errs = stepErrors(step); if (!showErrors(el, errs)) { const first = Math.min.apply(null, Object.keys(errs).map(k => STEP_OF[k] == null ? 2 : STEP_OF[k])); step = Math.min(first, step); nav(); return; } }
          else showErrors(el, {});
          step = i; reached = Math.max(reached, i); nav();
          const f = $(`section[data-step="${i}"] input:not([type=checkbox]), section[data-step="${i}"] select:not(:disabled), section[data-step="${i}"] textarea`, el); f && f.focus();
        }
        if (!existing) {
          $$('.steps .st', el).forEach(b => b.addEventListener('click', () => { const i = +b.dataset.go; if (i <= reached && !(userLocked && i === 0)) goto(i); }));
          s('mNext').addEventListener('click', () => goto(step + 1));
          s('mBack').addEventListener('click', () => goto(step - 1));
          if (!userLocked) s('mUserQ').addEventListener('input', drawUsers);
          s('mRoleQ').addEventListener('input', drawRoles);
        }
        s('mCo').addEventListener('change', () => { a.companyId = s('mCo').value; a.branchId = a.deptId = ''; a.clinicId = a.warehouseId = null; cascade(); });
        s('mBr').addEventListener('change', () => { a.branchId = s('mBr').value; a.deptId = ''; a.clinicId = a.warehouseId = null; if (!existing && a.branchId && s('mFrom').value === UI.today()) s('mFrom').value = todayIn(a.branchId); cascade(); });
        s('mDp').addEventListener('change', () => { a.deptId = s('mDp').value; a.clinicId = null; cascade(); });
        s('mCl').addEventListener('change', () => { a.clinicId = s('mCl').value || null; check(); });
        s('mWh').addEventListener('change', () => { a.warehouseId = s('mWh').value || null; check(); });
        s('mDef').addEventListener('change', check);
        ['mFrom', 'mTo', 'mReason'].forEach(id => s(id).addEventListener('input', check));
        ['mFrom', 'mTo'].forEach(id => s(id).addEventListener('change', check));
        $$('[data-q]', el).forEach(b => b.addEventListener('click', () => { const n = b.dataset.q; s('mTo').value = n === '' ? '' : addDays(s('mFrom').value || UI.today(), +n - 1); check(); }));
        drawUsers(); cascade();
        function doSave() {
          if (!UI.guard(OPT, act, existing ? 'editing an assignment' : 'granting access')) return;
          const btn = s('mSave'); btn.disabled = true;
          a.from = s('mFrom').value; a.to = s('mTo').value; a.isDefault = s('mDef').checked;
          const reason = s('mReason').value.trim();
          const errs = validate(a, { act, existing: !!existing });
          if (!reason) errs.mReason = 'A reason is required.';
          if (existing) { const stale = UI.staleCheck('assignments', existing.id, v0); if (stale) errs.mReason = stale; }
          if (errs.mRole && /authority|level role/.test(errs.mRole)) denied(a, errs.mRole);
          if ((errs.mCo || errs.mBr || '').includes('scope')) denied(a, errs.mCo || errs.mBr);
          if (!showErrors(el, errs)) {
            if (!existing) { step = Math.min.apply(null, Object.keys(errs).map(k => STEP_OF[k] == null ? 2 : STEP_OF[k])); nav(); }
            btn.disabled = false; return;
          }
          const r = L.role(a.roleId);
          // ADM-11: end-dating a privileged assignment must keep one usable privileged administrator.
          if (existing && a.to && a.to < UI.today() && !UI.keepsAdmin(d => { const x = d.assignments.find(y => y.id === existing.id); if (x) x.to = a.to; })) { toast(UI.LAST_ADMIN_MSG, 'err'); btn.disabled = false; return; }
          if (existing) existing = db.assignments.find(x => x.id === existing.id) || existing;
          if (UI.simulatedFailure()) { btn.disabled = false; UI.failure('The assignment was not saved.', doSave); return; }
          const otherDefaults = a.isDefault ? db.assignments.filter(x => x.userId === a.userId && x.id !== a.id && x.isDefault).map(x => ({ list: 'assignments', id: x.id, patch: { isDefault: false } })) : [];
          let res;
          if (existing) {
            const summary = [['Effective from', existing.from, a.from], ['Effective to', existing.to || 'open', a.to || 'open'], ['Default', existing.isDefault ? 'Yes' : 'No', a.isDefault ? 'Yes' : 'No']].filter(c => c[1] !== c[2]);
            if (!summary.length) { toast('Nothing changed.'); btn.disabled = false; return; }
            const patch = UI.stampEdit({ from: a.from, to: a.to, isDefault: a.isDefault, reason, version: existing.version });
            res = commit({ kind: 'edit', rec: existing, patch, extraOps: otherDefaults, r, reason, label: labelOf(existing), summary });
          } else {
            const rec = UI.stampNew(Object.assign({ id: uid('as'), status: 'Active' }, a, { grantor: me().displayName, reason, at: nowStamp() }));
            res = commit({ kind: 'add', rec, extraOps: otherDefaults, r, reason, label: labelOf(rec), summary: [['Role', '', r.name], ['Context', '', tupleText(rec, true)], ['Effective from', '', rec.from], ['Effective to', '', rec.to || 'open']] });
          }
          UI.clearDirty(); close();
          if (res.pending) toast(`Submitted for approval as ${res.pending.no}. Nothing changes until another administrator approves it.`);
          else toast(existing ? 'Assignment saved' : `Access granted. It authorizes from ${fmtDate(a.from)}.`);
          onDone && onDone();
        }
        s('mSave').addEventListener('click', doSave);
      } });
  }

  /* 11-W2: end-date an earlier assignment (staff transfer). */
  function endDate(x, to, onDone) {
    confirm({ title: 'End-date this assignment?', tone: 'warn', body: `${esc(L.uName(x.userId))} keeps <b>${esc(L.rName(x.roleId))}</b> in ${esc(tupleText(x))} until <b>${fmtDate(to)}</b> (inclusive), then it stops authorizing. History is kept.`, reason: true, confirm: 'Set end date',
      onConfirm: (reason) => {
        if (!UI.guard(OPT, 'edit', 'end-dating an assignment')) return;
        if (!inScope(x, 'edit')) { toast('This assignment is outside your administrative scope.', 'err'); return; }
        if (roleAuthority(L.role(x.roleId), x)) { toast(roleAuthority(L.role(x.roleId), x), 'err'); return; }
        if (to < x.from) { toast('The end date would be before the start date.', 'err'); return; }
        if (to < UI.today() && !UI.keepsAdmin(d => { const y = d.assignments.find(z => z.id === x.id); if (y) y.to = to; })) { toast(UI.LAST_ADMIN_MSG, 'err'); return; }
        x = db.assignments.find(y => y.id === x.id) || x;
        const res = commit({ kind: 'edit', rec: x, patch: UI.stampEdit({ to, version: x.version }), r: L.role(x.roleId), reason, label: labelOf(x), summary: [['Effective to', x.to || 'open', to]] });
        toast(res.pending ? `Submitted for approval as ${res.pending.no}.` : 'End date set'); onDone && onDone();
      } });
  }

  /* MAP-08, ADM-11. Revocation is immediate (urgent removal, 11-W3) and never needs approval. */
  function revoke(a, onDone) {
    if (!inScope(a, 'cancel')) { toast('This assignment is outside your administrative scope.', 'err'); return; }
    confirm({ title: 'Revoke this assignment?', body: `${esc(L.uName(a.userId))} loses <b>${esc(L.rName(a.roleId))}</b> in ${esc(tupleText(a))}.`,
      impact: ['Stops authorizing on the next protected request', 'A context switch cannot restore it', 'Grant and revocation history is kept', a.isDefault ? 'This is the default context: the user will be asked to choose another one' : null].filter(Boolean),
      reason: true, confirm: 'Revoke',
      onConfirm: (reason) => {
        if (!UI.guard(OPT, 'cancel', 'revoking an assignment')) return;
        if (!inScope(a, 'cancel')) { toast('This assignment is outside your administrative scope.', 'err'); return; }
        if (a.status !== 'Active') { toast('This assignment is no longer active.', 'err'); return; }
        if (!UI.keepsAdmin(d => { const x = d.assignments.find(y => y.id === a.id); if (x) x.status = 'Inactive'; })) { toast(UI.LAST_ADMIN_MSG, 'err'); audit('Privileged action denied', 'Access mapping', { id: a.id, label: labelOf(a) }, [], { outcome: 'Denied', reason: 'Revocation would remove the last usable privileged administrator' }); return; }
        a = db.assignments.find(x => x.id === a.id) || a;   // always change the live record
        if (UI.simulatedFailure()) { UI.failure('The assignment was not revoked.', () => revoke(a, onDone)); return; }
        a.status = 'Inactive'; a.revokedAt = nowStamp(); a.revokedBy = me().displayName; a.revokeReason = reason; UI.stampEdit(a); save();
        audit('Assignment revoked', 'Access mapping', { id: a.id, label: labelOf(a) }, [['Status', 'Active', 'Revoked']], { reason });
        audit('Assignment revoked', 'User', { id: a.userId, label: L.user(a.userId).login }, [['Assignment', `${tupleText(a, true)} / ${L.role(a.roleId).code}`, 'Revoked']], { reason });
        toast('Assignment revoked'); onDone && onDone(); } });
  }

  /* MAP-08, ADM-05: an assignment that has authorized access is kept for history; it can only be revoked or end-dated.
   * One that never started (effective from is still in the future) never authorized anything, so it may be removed. */
  const neverStarted = a => !!a && !!a.from && a.from > todayIn(a.branchId);
  const canRemove = a => !!a && can(OPT, 'cancel') && inScope(a, 'cancel');
  function remove(a, onDone) {
    a = db.assignments.find(x => x.id === a.id) || a;
    if (!canRemove(a)) { toast('You do not have permission to delete this assignment.', 'err'); return; }
    if (pendingTouches(a.id)) { toast(`A change to this assignment is waiting for approval (${pendingTouches(a.id).no}). Decide it first.`, 'err'); return; }
    if (!neverStarted(a)) {
      confirm({ title: 'Cannot delete this assignment', tone: 'warn', icon: 'triangle-alert', body: `${esc(L.uName(a.userId))} · <b>${esc(L.rName(a.roleId))}</b> in ${esc(tupleText(a))} started on ${fmtDate(a.from)}, so it is kept as grant history (MAP-08).`,
        impact: ['Only an assignment that has not started yet can be deleted', a.status === 'Active' ? 'Revoke it to stop access now, or edit its validity to end it on a date' : 'It is already revoked and stays in the history'],
        confirm: a.status === 'Active' ? 'Revoke instead' : 'OK', cancel: 'Close', onConfirm: () => { if (a.status === 'Active') revoke(a, onDone); } });
      return;
    }
    confirm({ title: 'Delete this assignment?', icon: 'trash-2', body: `${esc(L.uName(a.userId))} · <b>${esc(L.rName(a.roleId))}</b> in ${esc(tupleText(a))}. It would start on ${fmtDate(a.from)} and has never authorized access.`,
      impact: ['The assignment is removed; nothing it granted was ever used', a.isDefault ? 'It is the default context: the user chooses another one at the next sign-in' : null, 'The audit log keeps the deletion'].filter(Boolean),
      reason: true, confirm: 'Delete',
      onConfirm: (reason) => {
        if (!UI.guard(OPT, 'cancel', 'deleting an assignment')) return;
        const live = db.assignments.find(x => x.id === a.id);
        if (!live || !neverStarted(live)) { toast('This assignment has started and can no longer be deleted.', 'err'); return; }
        if (UI.simulatedFailure()) { UI.failure('The assignment was not deleted.', () => remove(a, onDone)); return; }
        const label = labelOf(live);
        db.assignments.splice(db.assignments.indexOf(live), 1); save();
        audit('Assignment deleted (never started)', 'Access mapping', { id: live.id, label }, [['Assignment', label, ''], ['Effective from', live.from, '']], { reason });
        audit('Assignment deleted (never started)', 'User', { id: live.userId, label: (L.user(live.userId) || {}).login || '' }, [['Assignment', label, '']], { reason });
        toast('Assignment deleted'); onDone && onDone();
      } });
  }

  /* MAP-07 */
  function effective(userId, ctx) {
    const asg = db.assignments.filter(a => a.userId === userId && ctxKey(a) === ctxKey(ctx));
    const perms = permsFor(userId, ctx);
    const src = {};
    asg.filter(a => assignmentUsable(a).ok).forEach(a => Object.entries(L.role(a.roleId).perms).forEach(([o, acts]) => acts.forEach(k => { (src[o + '|' + k] = src[o + '|' + k] || []).push(L.role(a.roleId).code); })));
    const rows = Object.entries(perms).map(([o, acts]) => [UI.optionById(o), acts]).filter(x => x[0]);
    const blocked = asg.filter(a => !assignmentUsable(a).ok);
    drawer({ title: 'Effective permissions', sub: `${esc(L.uName(userId))} · ${esc(tupleText(ctx))}`, wide: true,
      body: `${blocked.length ? `<div class="callout warn" style="margin-bottom:12px">${icon('triangle-alert')}<span>${blocked.length} assignment(s) in this context do not authorize now: ${blocked.map(a => esc(L.rName(a.roleId) + ' (' + assignmentUsable(a).why + ')')).join(', ')}.</span></div>` : ''}
        ${rows.length ? `<table class="tbl"><thead><tr><th>Module</th><th>Screen</th><th>Allowed actions and source role</th></tr></thead><tbody>${rows.map(([o, acts]) => `<tr><td>${esc((db.modules.find(m => m.id === o.moduleId) || {}).name)}</td><td><b>${esc(o.name)}</b></td><td><div class="chips">${acts.map(k => `<span class="chip" title="${esc((src[o.id + '|' + k] || []).join(', '))}">${esc(db.ACTIONS[k])} <span class="small muted">${esc((src[o.id + '|' + k] || []).join(', '))}</span></span>`).join('')}</div></td></tr>`).join('')}</tbody></table>`
        : `<div class="empty">${icon('lock')}<b>No permissions in this context</b><span>The user would see the "no authorized modules" message here.</span></div>`}
        <div class="small muted" style="margin-top:10px">Only roles from assignments with exactly this tuple are combined. Warehouse screens need an assignment with a warehouse.</div>` });
  }

  /* Assignment detail side panel: facts, validity, grant trail and the main actions. */
  function stateOf(a) {
    if (a.status !== 'Active') return ['Revoked', a.revokedAt ? 'Revoked' : 'Inactive'];
    const s = assignmentUsable(a);
    if (s.ok) { const n = daysLeft(a); return ['Active', n != null && n <= 30 ? 'Ends soon' : 'Active']; }
    if (a.from > todayIn(a.branchId)) return ['Future', 'Not started'];
    return ['Inactive', 'Not usable'];
  }
  function statusBadge(a) {
    const s = stateOf(a), why = s[0] === 'Inactive' || s[0] === 'Future' ? assignmentUsable(a).why : s[0] === 'Revoked' && a.revokeReason ? a.revokeReason : '';
    const tone = s[1] === 'Ends soon' ? 'warn' : { Active: 'ok', Future: 'info', Inactive: 'warn', Revoked: 'neutral' }[s[0]];
    return `<span class="badge b-${tone}" ${why ? `title="${esc(why)}"` : ''}>${esc(s[1])}</span>`;
  }
  function detail(a, onDone) {
    a = db.assignments.find(x => x.id === a.id) || a;
    const u = L.user(a.userId) || {}, r = L.role(a.roleId), st = assignmentUsable(a), p = pendingTouches(a.id);
    const canE = a.status === 'Active' && can(OPT, 'edit') && inScope(a, 'edit'), canR = a.status === 'Active' && can(OPT, 'cancel') && inScope(a, 'cancel'), canG = a.status !== 'Active' && can(OPT, 'add') && inScope(a, 'add');
    const kv = (k, v) => `<div><div class="k">${k}</div><div class="v">${v}</div></div>`;
    drawer({ title: 'Assignment', sub: esc(u.displayName || '') + ' · ' + esc(r ? r.name : ''), wide: true,
      body: `<div class="mx-head"><span class="avatar" translate="no">${esc(UI.initials(u.displayName))}</span><div class="grow"><b>${esc(u.displayName || '')}</b><span class="small muted">${esc(u.login || '')}</span></div>${statusBadge(a)}${a.isDefault ? `<span class="tag"><span class="mx-star">${icon('star')}</span> Default</span>` : ''}</div>
        <div class="mx-acts">${canE ? `<button class="btn" data-x="edit">${icon('pencil')} Edit validity</button>` : ''}<button class="btn" data-x="eff">${icon('eye')} Effective permissions</button>${can('admin.reports.audit', 'view') ? `<button class="btn" data-x="hist">${icon('history')} History</button>` : ''}<a class="btn" href="user.html?id=${esc(a.userId)}&tab=access">${icon('user')} Open user</a><span class="grow"></span>${canR ? `<button class="btn danger" data-x="rv">${icon('ban')} Revoke</button>` : ''}${canRemove(a) && (a.status === 'Active' || neverStarted(a)) ? `<button class="btn danger" data-x="del">${icon('trash-2')} Delete</button>` : ''}${canG ? `<button class="btn primary" data-x="rg">${icon('rotate-ccw')} Grant again</button>` : ''}</div>
        ${p ? `<div class="callout warn" style="margin:10px 0">${icon('clock')}<span>A change to this assignment is waiting for approval (${esc(p.no)}). It cannot be edited until it is decided.</span></div>` : ''}
        ${!st.ok && a.status === 'Active' ? `<div class="callout warn" style="margin:10px 0">${icon('triangle-alert')}<span>This assignment does not authorize now: ${esc(st.why)}.</span></div>` : ''}
        <div class="psec"><div class="psec-h">${icon('building-2')} Context</div><div style="margin-bottom:12px">${ctxChips(a, { full: true })}</div>
          <div class="kv2">${kv('Company', esc(L.cName(a.companyId)))}${kv('Branch', esc(L.bName(a.branchId)) + ` <span class="xs muted">${esc((L.branch(a.branchId) || {}).timezone || '')}</span>`)}${kv('Department', esc(L.dName(a.deptId)))}${kv('Clinic', a.clinicId ? esc(L.clName(a.clinicId)) : '<span class="muted">None</span>')}${kv('Warehouse', a.warehouseId ? esc(L.wName(a.warehouseId)) : '<span class="muted">None</span>')}</div></div>
        <div class="psec"><div class="psec-h">${icon('key-round')} Role</div><div class="kv2">${kv('Role', rolePill(r))}${kv('Code', `<span class="mono">${esc(r ? r.code : '')}</span>`)}${kv('Administration level', esc(r ? UI.adminLevel(r) : ''))}${kv('Privileged', r && r.privileged ? 'Yes' : 'No')}</div></div>
        <div class="psec"><div class="psec-h">${icon('calendar-days')} Validity</div><div class="kv2">${kv('Effective from', fmtDate(a.from))}${kv('Effective to', a.to ? fmtDate(a.to) : 'Open-ended')}${kv('Status', validity(a))}${kv('Default context', a.isDefault ? 'Yes' : 'No')}</div><div class="xs muted" style="margin-top:8px">Dates are inclusive, in the branch timezone.</div></div>
        <div class="psec"><div class="psec-h">${icon('shield-check')} Grant trail</div><div class="kv2">${kv('Granted by', esc(a.grantor || ''))}${kv('Granted at', UI.fmtWhen(a.at || a.createdAt))}${a.approvedBy ? kv('Approved by', esc(a.approvedBy) + (a.approvalRef ? ` <span class="xs muted">${esc(a.approvalRef)}</span>` : '')) + kv('Approved at', UI.fmtWhen(a.approvedAt)) : ''}${a.revokedAt ? kv('Revoked by', esc(a.revokedBy || '')) + kv('Revoked at', UI.fmtWhen(a.revokedAt)) : ''}</div>
          ${a.reason ? `<div class="callout" style="margin-top:12px">${icon('message-square')}<span><b>Reason:</b> ${esc(a.reason)}</span></div>` : ''}${a.revokeReason ? `<div class="callout" style="margin-top:8px">${icon('ban')}<span><b>Revocation reason:</b> ${esc(a.revokeReason)}</span></div>` : ''}
          <div class="xs muted" style="margin-top:10px">${UI.createdLine(a)}</div></div>`,
      onMount: (el, close) => {
        const on = (k, f) => { const b = $(`[data-x="${k}"]`, el); if (b) b.addEventListener('click', () => { close(); f(); }); };
        on('edit', () => assignmentDrawer(a, null, onDone));
        on('eff', () => effective(a.userId, a));
        on('hist', () => UI.historyDrawer(a.id, labelOf(a)));
        on('rv', () => revoke(a, onDone));
        on('del', () => remove(a, onDone));
        on('rg', () => assignmentDrawer(null, null, onDone, { userId: a.userId, companyId: a.companyId, branchId: a.branchId, deptId: a.deptId, clinicId: a.clinicId, warehouseId: a.warehouseId, roleId: a.roleId, from: todayIn(a.branchId), to: '', isDefault: false }));
      } });
  }

  /* ---------- Maker-checker panel (11-AP, FIX-D) ---------- */
  function reqTarget(c) { const op = c.ops.find(o => o.list === 'assignments' && (o.add || o.id)); return op ? (op.add || db.assignments.find(x => x.id === op.id)) : null; }
  function reqVisible(c) { const t = reqTarget(c); return !!t && inScope(t, 'view'); }
  const visibleRequests = () => (db.pendingChanges || []).filter(c => c.opt === OPT && reqVisible(c));
  function approvalsPanel(host, onChange) {
    const all = visibleRequests();
    const pend = all.filter(c => c.status === 'Pending approval'), done = all.filter(c => c.status !== 'Pending approval').slice(0, 5);
    if (!all.length) { host.innerHTML = ''; return; }
    const diff = c => c.summary.length && c.summary.every(x => !x[1]) ? `<div class="kv2" style="grid-template-columns:1fr 1fr;gap:8px 14px">${c.summary.filter(x => x[0] !== 'Role' && x[0] !== 'Context').map(x => `<div><div class="k">${esc(x[0])}</div><div class="v">${esc(/^\d{4}-\d\d-\d\d$/.test(x[2]) ? fmtDate(x[2]) : x[2] === 'open' ? 'Open-ended' : x[2])}</div></div>`).join('')}</div>`
      : c.summary.length ? `<div class="diff"><div class="h">Field</div><div class="h">Before</div><div class="h">After</div>${c.summary.map(x => `<div>${esc(x[0])}</div><div class="old">${esc(x[1] || '(empty)')}</div><div class="new">${esc(x[2])}</div>`).join('')}</div>` : '';
    const card = c => {
      const own = c.requestedById === (me() || {}).id, ok = UI.canDecide(c), t = reqTarget(c) || {};
      return `<div class="mx-acard"><div class="row who"><span class="avatar sm" translate="no">${esc(UI.initials(c.requestedBy))}</span><div class="grow"><b>${esc(c.requestedBy)}</b><span>${UI.fmtWhen(c.requestedAt)}</span></div><span class="badge b-warn">${esc(c.type)}</span></div>
        <div class="row" style="gap:8px;flex-wrap:wrap"><b>${esc(L.uName(t.userId))}</b>${rolePill(L.role(t.roleId))}</div><div>${ctxChips(t)}</div>
        ${diff(c)}${c.reason ? `<div class="small"><span class="muted">Reason:</span> ${esc(c.reason)}</div>` : ''}
        <div class="acts"><span class="xs muted grow mono">${esc(c.no)}</span>${ok ? `<button class="btn sm danger" data-rj="${c.id}">${icon('x')} Reject</button><button class="btn sm primary" data-ap="${c.id}">${icon('check')} Approve</button>` : `<span class="small muted">${own ? 'Your request. Another administrator decides.' : 'Needs Approve permission'}</span>`}</div></div>`;
    };
    host.innerHTML = `<div class="card" style="margin-bottom:16px" id="approvals"><div class="card-head"><h3>${icon('shield-check')} Pending approvals <span class="tag">${pend.length}</span></h3></div>
      <div class="small muted" style="padding:12px 16px">Privileged grants take effect only after an independent administrator approves them. Requests are revalidated when applied.</div>
      ${pend.length ? `<div class="mx-acards">${pend.map(card).join('')}</div>` : `<div class="small muted" style="padding:0 16px 14px">No requests are waiting.</div>`}
      ${done.length ? `<details class="mx-recent"><summary>Recent decisions (${done.length})</summary>${done.map(c => `<div class="rd">${badge(c.status === 'Approved' ? 'Active' : 'Failure', c.status)}<b>${esc(c.label)}</b><span class="muted">${esc(c.decidedBy || '')} · ${c.decidedAt ? UI.fmtWhen(c.decidedAt) : ''}</span>${c.decisionReason ? `<span class="muted">· ${esc(c.decisionReason)}</span>` : ''}<span class="grow"></span><span class="xs muted mono">${esc(c.no)}</span></div>`).join('')}</details>` : ''}</div>`;
    $$('[data-ap]', host).forEach(b => b.addEventListener('click', () => decide(b.dataset.ap, true, onChange)));
    $$('[data-rj]', host).forEach(b => b.addEventListener('click', () => decide(b.dataset.rj, false, onChange)));
  }
  function decide(id, approve, onChange) {
    const c = (db.pendingChanges || []).find(x => x.id === id); if (!c) return;
    confirm({ title: (approve ? 'Approve ' : 'Reject ') + c.no + '?', tone: approve ? 'primary' : 'danger', wide: true, body: esc(c.label),
      impact: approve ? ['The change is revalidated now and applied immediately', 'Your decision is recorded in the audit log'] : ['Nothing is changed', 'The requester sees your reason'],
      reason: !approve, confirm: approve ? 'Approve and apply' : 'Reject',
      onConfirm: (reason) => {
        if (!UI.guard(OPT, 'approve', 'deciding ' + c.no)) return;
        if (!UI.canDecide(c)) { toast('You cannot decide this request. The requester cannot approve their own change.', 'err'); return; }
        const t = reqTarget(c);
        if (!t || !inScope(t, 'approve')) { toast('This request is outside your administrative scope.', 'err'); return; }
        const op = c.ops.find(o => o.list === 'assignments');
        if (approve) {
          const cand = op.add ? Object.assign({}, op.add) : Object.assign({}, t, op.patch);
          const errs = validate(cand, { act: 'approve', existing: !op.add, requestId: c.id, skipUserScope: true });
          if (!op.add && t.status !== 'Active') errs.x = 'The assignment is no longer active.';
          if (Object.keys(errs).length) { toast('Cannot approve: ' + Object.values(errs)[0] + ' Reject the request instead.', 'err'); audit('Change approval failed', 'Approval', { id: c.id, label: c.no + ' · ' + c.label }, [], { outcome: 'Failure', reason: Object.values(errs).join(' ') }); return; }
        }
        if (!UI.decideChange(c.id, approve, reason)) return;
        const live = (db.pendingChanges || []).find(x => x.id === c.id);
        if (live && live.status === 'Pending approval') { Object.assign(live, { status: approve ? 'Approved' : 'Rejected', decidedBy: me().displayName, decidedAt: nowStamp(), decisionReason: reason || '' }); save(); }
        const rec = db.assignments.find(x => x.id === (op.add ? op.add.id : op.id));
        if (approve && rec) {
          rec.approvedBy = me().displayName; rec.approvedAt = nowStamp(); rec.approvalRef = c.no; save();
          audit(op.add ? 'Assignment granted' : 'Assignment edited', 'Access mapping', { id: rec.id, label: labelOf(rec) }, c.summary.concat([['Approved by', '', me().displayName + ' (' + c.no + ')']]), { reason: c.reason });
          audit(op.add ? 'Assignment granted' : 'Assignment edited', 'User', { id: rec.userId, label: L.user(rec.userId).login }, [['Assignment', '', labelOf(rec)]], { reason: c.reason });
        } else if (!approve) audit('Assignment request rejected', 'Access mapping', { id: (op.add || t).id, label: c.label }, c.summary, { reason });
        toast(approve ? `${c.no} approved and applied` : `${c.no} rejected`); onChange && onChange();
      } });
  }

  /* Filter chip with a dropdown menu: chipMenu(button, [[value, label, count]], current, onPick(value)). */
  function chipMenu(btn, options, current, onPick, o) {
    o = o || {};
    const old = document.querySelector('.menu.mx-menu'); if (old) { old.remove(); if (old.dataset.for === btn.id) return; }
    const m = document.createElement('div'); m.className = 'menu mx-menu'; m.dataset.for = btn.id || ''; m.setAttribute('role', 'listbox');
    m.style.cssText = 'position:fixed;max-height:340px;overflow-y:auto;min-width:220px';
    const draw = (q) => {
      const list = options.filter(x => !q || String(x[1]).toLowerCase().includes(q.toLowerCase()));
      $('.mx-mlist', m).innerHTML = `<button type="button" data-v="" class="${!current ? 'on' : ''}">${icon(!current ? 'check' : 'circle-dashed')}<span class="grow">${esc(o.allLabel || 'All')}</span></button>` + list.map(x => `<button type="button" data-v="${esc(x[0])}">${icon(current === x[0] ? 'check' : 'circle', current === x[0] ? '' : 'mute')}<span class="grow">${esc(x[1])}</span>${x[2] != null ? `<span class="xs muted">${x[2]}</span>` : ''}</button>`).join('');
      $$('[data-v]', m).forEach(b => b.addEventListener('click', () => { m.remove(); cleanup(); onPick(b.dataset.v); btn.focus(); }));
    };
    m.innerHTML = `${options.length > 7 ? `<div class="search" style="margin:2px 2px 6px">${icon('search')}<input class="input" placeholder="Search" aria-label="Search options" style="height:32px"></div>` : ''}<div class="mx-mlist"></div>`;
    document.body.appendChild(m); draw('');
    const r = btn.getBoundingClientRect(), rtl = document.documentElement.dir === 'rtl';
    m.style.top = Math.min(r.bottom + 6, window.innerHeight - 360) + 'px';
    if (rtl) m.style.right = Math.max(8, window.innerWidth - r.right) + 'px'; else m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8)) + 'px';
    const q = $('input', m); if (q) { q.addEventListener('input', () => draw(q.value)); q.focus(); } else { const f = $('button', m); f && f.focus(); }
    const outside = e => { if (!m.contains(e.target) && e.target !== btn && !btn.contains(e.target)) { m.remove(); cleanup(); } };
    const key = e => { if (e.key === 'Escape') { m.remove(); cleanup(); btn.focus(); } };
    const cleanup = () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', key, true); window.removeEventListener('scroll', gone, true); };
    const gone = e => { if (!m.contains(e.target)) { m.remove(); cleanup(); } };
    setTimeout(() => { document.addEventListener('mousedown', outside); document.addEventListener('keydown', key, true); window.addEventListener('scroll', gone, true); }, 0);
  }

  window.Mapping = { assignmentDrawer, revoke, remove, canRemove, neverStarted, effective, endDate, validate, roleAuthority, inScope, userInScope, scope, todayIn, overlaps, approvalsPanel, pendingTouches, labelOf, isPriv,
    detail, ctxChips, rolePill, validity, daysLeft, stateOf, statusBadge, chipMenu, visibleRequests, addDays };
})();
