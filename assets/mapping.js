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
    return !mine.length && !!(e && e.branchId && s.branch(e.branchId));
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
      const st = assignmentUsable(Object.assign({}, a, { status: 'Active' }));
      const future = a.from > todayIn(a.branchId) && /^Starts/.test(st.why);
      const otherUsable = db.assignments.some(x => x.userId === a.userId && x.id !== a.id && assignmentUsable(x).ok);
      if (!st.ok && !(future && !otherUsable)) errs.mDef = future ? 'A future assignment can be the default only when the user has no usable assignment today.' : 'The default must be a valid assignment: ' + st.why + '.';
    }
    return errs;
  }

  function denied(a, why) {
    audit('Privileged action denied', 'Access mapping', { id: a.id || 'new', label: `${(L.user(a.userId) || {}).login || '?'} / ${(L.role(a.roleId) || {}).code || '?'}` }, [], { outcome: 'Denied', reason: why });
  }

  /* MAP-07: role preview before saving. */
  function rolePreview(a) {
    const r = L.role(a.roleId); if (!r) return '';
    const rows = Object.entries(r.perms || {}).map(([o, acts]) => [UI.optionById(o), acts]).filter(x => x[0] && (!x[0].warehouse || a.warehouseId));
    const dep = L.dept(a.deptId), cl = a.clinicId && L.clinic(a.clinicId);
    const warn = [];
    if (!rows.length) warn.push('This role grants no permissions in this context.');
    if (dep && dep.status !== 'Active') warn.push('Department inactive: the assignment will not authorize.');
    if (cl && cl.status !== 'Active') warn.push('Clinic inactive: the assignment will not authorize.');
    if (r.status !== 'Active') warn.push('Role inactive: it cannot be assigned.');
    const dropped = Object.keys(r.perms || {}).map(UI.optionById).filter(o => o && o.warehouse && !a.warehouseId).length;
    const mods = {};
    rows.forEach(([o, acts]) => { const m = (db.modules.find(x => x.id === o.moduleId) || {}).name || 'Other'; (mods[m] = mods[m] || []).push(`${o.name} (${acts.map(k => db.ACTIONS[k]).join(', ')})`); });
    return `${warn.map(w => `<div class="banner warn" style="margin-top:10px">${icon('triangle-alert')}<span>${esc(w)}</span></div>`).join('')}
      ${rows.length ? `<details class="card card-pad" style="margin-top:10px"><summary class="small"><b>What ${esc(r.code)} allows here</b> · ${rows.length} screen${rows.length > 1 ? 's' : ''}${dropped ? ` · ${dropped} warehouse screen(s) need a warehouse` : ''}</summary><div class="small" style="margin-top:8px">${Object.entries(mods).map(([m, l]) => `<div style="margin-bottom:6px"><b>${esc(m)}</b>: <span class="muted">${esc(l.join('; '))}</span></div>`).join('')}</div></details>` : ''}`;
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

  /* MAP-01..04, MAP-07, MAP-10..11, MAP-13..14, MAP-16, 11-W2 */
  function assignmentDrawer(existing, userId, onDone, preset) {
    const act = existing ? 'edit' : 'add';
    if (existing && !inScope(existing, 'edit')) { toast('This assignment is outside your administrative scope.', 'err'); return; }
    if (existing && pendingTouches(existing.id)) { toast(`A change to this assignment is already pending approval (${pendingTouches(existing.id).no}).`, 'err'); return; }
    const sc = scope(act);
    const a = existing ? Object.assign({}, existing) : Object.assign({ userId: userId || '', companyId: '', branchId: '', deptId: '', clinicId: null, warehouseId: null, roleId: '', from: UI.today(), to: '', isDefault: false }, preset || {});
    const v0 = existing ? existing.version : null;
    const users = db.users.filter(u => (u.status !== 'Inactive' && userInScope(u, act)) || u.id === a.userId);
    drawer({ title: existing ? 'Edit assignment' : 'New access assignment', sub: 'Each assignment is one explicit tuple: user, company, branch, department, optional clinic, optional warehouse and role.' + (sc.all ? '' : ` Your scope: ${esc(sc.label)}.`), wide: true,
      body: `<div class="err-summary hidden" style="margin-bottom:14px"></div>${existing ? `<div class="small muted" style="margin-bottom:12px">${UI.createdLine(existing)}${existing.approvedBy ? ` · Approved by ${esc(existing.approvedBy)} on ${UI.fmtWhen(existing.approvedAt)}` : ''}</div>` : ''}<div class="form-grid">
        <div class="field full"><label for="mUser">User<span class="req">*</span></label><select class="input" id="mUser" ${existing || userId ? 'disabled' : ''}><option value="">Select user</option>${users.map(u => `<option value="${u.id}" ${a.userId === u.id ? 'selected' : ''}>${esc(u.displayName)} · ${esc(u.login)}${u.status !== 'Active' ? ' (' + u.status + ')' : ''}</option>`).join('')}</select><div class="err hidden" data-err="mUser"></div></div>
        <div class="field"><label for="mCo">Company<span class="req">*</span></label><select class="input" id="mCo" ${existing ? 'disabled' : ''}></select><div class="err hidden" data-err="mCo"></div></div>
        <div class="field"><label for="mBr">Branch<span class="req">*</span></label><select class="input" id="mBr" ${existing ? 'disabled' : ''}></select><div class="err hidden" data-err="mBr"></div></div>
        <div class="field"><label for="mDp">Department<span class="req">*</span></label><select class="input" id="mDp" ${existing ? 'disabled' : ''}></select><div class="err hidden" data-err="mDp"></div></div>
        <div class="field"><label for="mCl">Clinic or specialty</label><select class="input" id="mCl" ${existing ? 'disabled' : ''}></select><div class="hint">Blank means no clinic, never all clinics.</div><div class="err hidden" data-err="mCl"></div></div>
        <div class="field"><label for="mWh">Warehouse</label><select class="input" id="mWh" ${existing ? 'disabled' : ''}></select><div class="hint">Blank means no warehouse access.</div><div class="err hidden" data-err="mWh"></div></div>
        <div class="field"><label for="mRole">Role<span class="req">*</span></label><select class="input" id="mRole" ${existing ? 'disabled' : ''}></select><div class="err hidden" data-err="mRole"></div></div>
        ${field({ id: 'mFrom', label: 'Effective from', type: 'date', req: true, value: a.from, hint: 'Dates are inclusive, in the branch timezone.' })}
        ${field({ id: 'mTo', label: 'Effective to', type: 'date', value: a.to, hint: 'Blank = open-ended.' })}
        <div class="field full"><label class="check"><input type="checkbox" id="mDef" ${a.isDefault ? 'checked' : ''}> Make this the user's default context (each user has one default)</label><div class="err hidden" data-err="mDef"></div></div>
        ${field({ id: 'mReason', label: 'Reason for change', type: 'textarea', req: true, full: true })}
        <div class="full" id="mCheck"></div></div>`,
      foot: `<span class="grow req-ref">MAP-02 · MAP-03 · MAP-07 · 11-AP</span><button class="btn" data-close>Cancel</button><button class="btn primary" id="mSave" disabled>${existing ? 'Save assignment' : 'Grant access'}</button>`,
      onMount: (el, close) => {
        const s = id => $('#' + id, el);
        const opt = (list, val, ph) => `<option value="">${ph}</option>` + list.map(x => `<option value="${x[0]}" ${val === x[0] ? 'selected' : ''} ${x[2] ? 'disabled' : ''}>${esc(x[1])}</option>`).join('');
        function cascade() {
          // FIX-A: only companies and branches inside the administrator's scope.
          s('mCo').innerHTML = opt(db.companies.filter(c => sc.company(c.id) || c.id === a.companyId).map(c => [c.id, c.code + ' · ' + c.name + (c.status !== 'Active' ? ' (inactive)' : ''), c.status !== 'Active']), a.companyId, 'Select company');
          s('mBr').innerHTML = opt(db.branches.filter(b => b.companyId === a.companyId && (sc.branch(b.id) || b.id === a.branchId)).map(b => [b.id, b.name + (b.status !== 'Active' ? ' (inactive)' : ''), b.status !== 'Active']), a.branchId, a.companyId ? 'Select branch' : 'Select company first');
          s('mDp').innerHTML = opt(db.departments.filter(d => d.branchId === a.branchId).map(d => [d.id, d.code + ' · ' + d.name + (d.status !== 'Active' ? ' (inactive)' : ''), d.status !== 'Active']), a.deptId, a.branchId ? 'Select department' : 'Select branch first');
          const dep = L.dept(a.deptId);
          s('mCl').innerHTML = opt((dep ? dep.clinicIds : []).map(id => [id, L.clName(id) + (L.clinic(id).status !== 'Active' ? ' (inactive)' : ''), L.clinic(id).status !== 'Active']), a.clinicId || '', dep && dep.clinicIds.length ? 'No clinic' : 'Department has no clinic links');
          s('mWh').innerHTML = opt(db.warehouses.filter(w => w.branchId === a.branchId).map(w => [w.id, w.code + ' · ' + w.name + (w.status !== 'Active' ? ' (inactive)' : ''), w.status !== 'Active']), a.warehouseId || '', 'No warehouse');
          s('mRole').innerHTML = opt(db.roles.filter(r => r.scope === 'System' || r.companyId === a.companyId).map(r => { const why = a.companyId ? roleAuthority(r, a) : ''; return [r.id, r.code + ' · ' + r.name + (r.status !== 'Active' ? ' (inactive)' : why ? ' (beyond your grant authority)' : r.privileged ? ' · privileged' : ''), (r.status !== 'Active' || !!why) && r.id !== (existing || {}).roleId]; }), a.roleId, 'Select role');
          check();
        }
        function check() {
          const u = L.user(s('mUser').value || a.userId), r = L.role(a.roleId);
          const same = u ? db.assignments.filter(x => x.id !== a.id && x.userId === u.id && x.status === 'Active' && ctxKey(x) === ctxKey(a)) : [];
          a.from = s('mFrom').value; a.to = s('mTo').value;
          // 11-W2: transfer overlap between different contexts.
          const other = u && a.deptId && !existing ? db.assignments.filter(x => x.userId === u.id && x.status === 'Active' && ctxKey(x) !== ctxKey(a) && overlaps(x, a) && (!x.to || x.to >= UI.today())) : [];
          let h = u && a.deptId ? `<div class="banner info">${icon('info')}<span>Context: <b>${esc(tupleText(a))}</b>. ${same.length ? `${esc(u.displayName)} already has ${same.length} role(s) here: ${esc(same.map(x => L.rName(x.roleId)).join(', '))}. Their actions combine only within this exact context.` : 'No other role in this exact context.'}</span></div>` : '';
          if (other.length) h += `<div class="banner warn" style="margin-top:10px">${icon('triangle-alert')}<div class="grow"><b>Possible transfer overlap.</b> These assignments overlap the new period in other contexts:<ul style="margin:6px 0 0 18px">${other.map(x => `<li style="margin-bottom:4px">${esc(tupleText(x, true))} · ${esc(L.rName(x.roleId))} · ${fmtDate(x.from)} to ${x.to ? fmtDate(x.to) : 'open'} ${a.from && a.from > x.from && can(OPT, 'edit') && inScope(x, 'edit') ? `<button type="button" class="btn sm" data-enddate="${x.id}">End-date on ${fmtDate(addDays(a.from, -1))}</button>` : ''}</li>`).join('')}</ul></div></div>`;
          if (r && isPriv(r) && UI.approvalRequired()) h += `<div class="banner info" style="margin-top:10px">${icon('shield')}<span><b>Approval required.</b> ${esc(r.code)} is privileged. Saving creates a request with no effect until another administrator with Approve permission accepts it.</span></div>`;
          if (r) h += rolePreview(a);
          s('mCheck').innerHTML = h;
          $$('[data-enddate]', el).forEach(btn => btn.addEventListener('click', () => endDate(db.assignments.find(x => x.id === btn.dataset.enddate), addDays(a.from, -1), check)));
          s('mSave').disabled = !((s('mUser').value || a.userId) && a.companyId && a.branchId && a.deptId && a.roleId && s('mFrom').value && s('mReason').value.trim());
        }
        s('mUser').addEventListener('change', () => { a.userId = s('mUser').value; check(); });
        s('mCo').addEventListener('change', () => { a.companyId = s('mCo').value; a.branchId = a.deptId = a.roleId = ''; a.clinicId = a.warehouseId = null; cascade(); });
        s('mBr').addEventListener('change', () => { a.branchId = s('mBr').value; a.deptId = ''; a.clinicId = a.warehouseId = null; if (!existing && a.branchId && s('mFrom').value === UI.today()) s('mFrom').value = todayIn(a.branchId); cascade(); });
        s('mDp').addEventListener('change', () => { a.deptId = s('mDp').value; a.clinicId = null; cascade(); });
        s('mCl').addEventListener('change', () => { a.clinicId = s('mCl').value || null; check(); });
        s('mWh').addEventListener('change', () => { a.warehouseId = s('mWh').value || null; check(); });
        s('mRole').addEventListener('change', () => { a.roleId = s('mRole').value; check(); });
        ['mFrom', 'mTo', 'mReason'].forEach(id => s(id).addEventListener('input', check));
        ['mFrom', 'mTo'].forEach(id => s(id).addEventListener('change', check));
        cascade();
        function doSave() {
          if (!UI.guard(OPT, act, existing ? 'editing an assignment' : 'granting access')) return;
          const btn = s('mSave'); btn.disabled = true;
          a.userId = s('mUser').value || a.userId; a.from = s('mFrom').value; a.to = s('mTo').value; a.isDefault = s('mDef').checked;
          const reason = s('mReason').value.trim();
          const errs = validate(a, { act, existing: !!existing });
          if (!reason) errs.mReason = 'A reason is required.';
          if (existing) { const stale = UI.staleCheck('assignments', existing.id, v0); if (stale) errs.mReason = stale; }
          if (errs.mRole && /authority|level role/.test(errs.mRole)) denied(a, errs.mRole);
          if ((errs.mCo || errs.mBr || '').includes('scope')) denied(a, errs.mCo || errs.mBr);
          if (!showErrors(el, errs)) { btn.disabled = false; return; }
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

  /* MAP-07 */
  function effective(userId, ctx) {
    const asg = db.assignments.filter(a => a.userId === userId && ctxKey(a) === ctxKey(ctx));
    const perms = permsFor(userId, ctx);
    const src = {};
    asg.filter(a => assignmentUsable(a).ok).forEach(a => Object.entries(L.role(a.roleId).perms).forEach(([o, acts]) => acts.forEach(k => { (src[o + '|' + k] = src[o + '|' + k] || []).push(L.role(a.roleId).code); })));
    const rows = Object.entries(perms).map(([o, acts]) => [UI.optionById(o), acts]).filter(x => x[0]);
    const blocked = asg.filter(a => !assignmentUsable(a).ok);
    drawer({ title: 'Effective permissions', sub: `${esc(L.uName(userId))} · ${esc(tupleText(ctx))}`, wide: true,
      body: `${blocked.length ? `<div class="banner warn" style="margin-bottom:12px">${icon('triangle-alert')}<span>${blocked.length} assignment(s) in this context do not authorize now: ${blocked.map(a => esc(L.rName(a.roleId) + ' (' + assignmentUsable(a).why + ')')).join(', ')}.</span></div>` : ''}
        ${rows.length ? `<table class="tbl"><thead><tr><th>Module</th><th>Screen</th><th>Allowed actions and source role</th></tr></thead><tbody>${rows.map(([o, acts]) => `<tr><td>${esc((db.modules.find(m => m.id === o.moduleId) || {}).name)}</td><td><b>${esc(o.name)}</b></td><td><div class="chips">${acts.map(k => `<span class="chip" title="${esc((src[o.id + '|' + k] || []).join(', '))}">${esc(db.ACTIONS[k])} <span class="small muted">${esc((src[o.id + '|' + k] || []).join(', '))}</span></span>`).join('')}</div></td></tr>`).join('')}</tbody></table>`
        : `<div class="empty">${icon('lock')}<b>No permissions in this context</b><span>The user would see the "no authorized modules" message here.</span></div>`}
        <div class="small muted" style="margin-top:10px">Only roles from assignments with exactly this tuple are combined. Warehouse screens need an assignment with a warehouse.</div>` });
  }

  /* ---------- Maker-checker panel (11-AP, FIX-D) ---------- */
  function reqTarget(c) { const op = c.ops.find(o => o.list === 'assignments' && (o.add || o.id)); return op ? (op.add || db.assignments.find(x => x.id === op.id)) : null; }
  function reqVisible(c) { const t = reqTarget(c); return !!t && inScope(t, 'view'); }
  function approvalsPanel(host, onChange) {
    const all = (db.pendingChanges || []).filter(c => c.opt === OPT && reqVisible(c));
    const pend = all.filter(c => c.status === 'Pending approval'), done = all.filter(c => c.status !== 'Pending approval').slice(0, 5);
    if (!all.length) { host.innerHTML = ''; return; }
    const diff = c => c.summary.length ? `<div class="diff" style="margin-top:6px"><div class="h">Field</div><div class="h">Before</div><div class="h">After</div>${c.summary.map(x => `<div>${esc(x[0])}</div><div class="old">${esc(x[1] || '(empty)')}</div><div class="new">${esc(x[2])}</div>`).join('')}</div>` : '';
    host.innerHTML = `<div class="card" style="margin-bottom:16px" id="approvals"><div class="card-head"><h3>${icon('shield-check')} Pending approvals</h3><div class="actions"><span class="tag">${pend.length} pending</span><span class="req-ref">11-AP</span></div></div>
      <div class="card-pad small muted" style="padding-top:0">Privileged grants and changes have no effect until an independent administrator with Approve permission accepts them. The requester can never approve their own request, and every request is revalidated when it is applied.</div>
      ${pend.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Request</th><th>Change</th><th>Reason</th><th class="actions"></th></tr></thead><tbody>${pend.map(c => { const own = c.requestedById === (me() || {}).id; const ok = UI.canDecide(c); return `<tr><td style="white-space:nowrap"><b class="mono">${esc(c.no)}</b><br><span class="small muted">${esc(c.type)}</span><br><span class="small">${esc(c.requestedBy)}</span><br><span class="small muted">${UI.fmtWhen(c.requestedAt)}</span></td><td><b>${esc(c.label)}</b>${diff(c)}</td><td class="small">${esc(c.reason)}</td><td class="actions" style="white-space:nowrap">${ok ? `<button class="btn sm primary" data-ap="${c.id}">${icon('check')} Approve</button> <button class="btn sm danger" data-rj="${c.id}">${icon('x')} Reject</button>` : `<span class="small muted">${own ? 'Your request: another administrator decides' : 'Needs Approve permission'}</span>`}</td></tr>`; }).join('')}</tbody></table></div>` : `<div class="card-pad muted small">No requests are waiting.</div>`}
      ${done.length ? `<div class="card-pad" style="border-top:1px solid var(--line)"><div class="small muted" style="margin-bottom:6px">Recent decisions</div>${done.map(c => `<div class="small" style="margin-bottom:4px"><span class="mono">${esc(c.no)}</span> ${badge(c.status === 'Approved' ? 'Active' : 'Failure', c.status)} ${esc(c.label)} · ${esc(c.decidedBy || '')} ${c.decidedAt ? UI.fmtWhen(c.decidedAt) : ''}${c.decisionReason ? ' · ' + esc(c.decisionReason) : ''}</div>`).join('')}</div>` : ''}</div>`;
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

  window.Mapping = { assignmentDrawer, revoke, effective, endDate, validate, roleAuthority, inScope, userInScope, scope, todayIn, overlaps, approvalsPanel, pendingTouches, labelOf, isPriv };
})();
