/* Delete for organisation masters (company, branch, department, warehouse).
 * FRD v1.3 ADM-05: referenced records are never hard deleted; deactivation keeps their history.
 * A record that nothing points to may be deleted with a reason; the audit trail keeps the event.
 * Loaded after ui.js by companies.html, departments.html and warehouses.html. Exposes window.OrgDel. */
(function () {
  const { db, save, esc, icon, audit, toast } = UI;
  /* Lists that are history or catalogues, not references. */
  const SKIP = new Set(['audit', 'modules', 'loginEvents', 'resetTrail', 'reports', 'notifications', 'rules', 'ACTIONS', 'ACTION_KEYS', 'TODAY', 'languages', 'profileServices', 'classifications', 'icd10', 'allergiesMaster', 'labParams']);
  const NAMES = {
    companies: ['company', 'companies'], branches: ['branch', 'branches'], departments: ['department', 'departments'], warehouses: ['warehouse', 'warehouses'],
    assignments: ['access assignment', 'access assignments'], ruleVersions: ['entity rule version', 'entity rule versions'], employees: ['employee', 'employees'],
    clinics: ['clinic', 'clinics'], accounts: ['finance account', 'finance accounts'], roles: ['role', 'roles'], users: ['user', 'users'],
    associations: ['user association', 'user associations'], pendingChanges: ['pending approval', 'pending approvals'], resetTokens: ['reset link', 'reset links'],
    doctors: ['doctor', 'doctors'], nurses: ['nurse', 'nurses'], patients: ['patient record', 'patient records'], wards: ['ward', 'wards'], beds: ['bed', 'beds'],
    encounters: ['visit', 'visits'], orders: ['order', 'orders'], invoices: ['invoice', 'invoices'], stock: ['stock record', 'stock records'], vitals: ['vital sign record', 'vital sign records'],
  };
  function hit(v, id, depth) {
    if (v === id) return true;
    if (!v || typeof v !== 'object' || depth > 6) return false;
    if (Array.isArray(v)) return v.some(x => hit(x, id, depth + 1));
    return Object.keys(v).some(k => k !== 'id' && hit(v[k], id, depth + 1));
  }
  /* Every place that points to the record: [{ key, n, text }]. Generic, so new data lists are covered too. */
  function refsOf(id) {
    const out = [];
    Object.keys(db).forEach(k => {
      if (SKIP.has(k)) return;
      const v = db[k];
      let n = 0;
      if (Array.isArray(v)) n = v.filter(r => r && typeof r === 'object' && r.id !== id && hit(r, id, 0)).length;
      else if (v && typeof v === 'object') n = hit(v, id, 0) ? 1 : 0;
      if (!n) return;
      const nm = NAMES[k] || [k.replace(/([A-Z])/g, ' $1').toLowerCase(), k.replace(/([A-Z])/g, ' $1').toLowerCase()];
      out.push({ key: k, n, text: `${n} ${n === 1 ? nm[0] : nm[1]}` });
    });
    return out;
  }
  const refsList = refs => `<div class="impact"><b>Used by</b><ul>${refs.map(r => `<li>${esc(r.text)}</li>`).join('')}</ul></div>`;

  /* remove({ list, id, entity, label, opt, action, inScope(), deactivate() | null, done() }) */
  function remove(o) {
    const r0 = (db[o.list] || []).find(x => x.id === o.id); if (!r0) return;
    if (!UI.guard(o.opt, o.action, o.label)) return;
    if (!o.inScope()) { toast('This record is outside your organizational scope. Nothing was changed.', 'err'); return; }
    if (blockedIfUsed()) return;
    const v0 = r0.version;
    UI.confirm({ title: `Delete ${o.label}?`, tone: 'danger', icon: 'trash-2', reason: true, confirm: 'Delete',
      body: 'Nothing uses this record, so it can be deleted. It is removed from all lists and cannot be restored. The audit history is kept.',
      onConfirm: function apply(reason) {
        if (!UI.guard(o.opt, o.action, o.label)) return;
        if (!o.inScope()) { toast('This record is outside your organizational scope. Nothing was changed.', 'err'); return; }
        const m = UI.staleCheck(o.list, o.id, v0);
        if (m) { UI.confirm({ title: 'This record has changed', body: esc(m), tone: 'warn', icon: 'triangle-alert', confirm: 'OK' }); return; }
        if (blockedIfUsed()) return;
        if (UI.simulatedFailure()) { UI.failure('The record was not deleted.', () => apply(reason)); return; }
        const i = db[o.list].findIndex(x => x.id === o.id); if (i < 0) return;
        const rec = db[o.list][i];
        db[o.list].splice(i, 1); save();
        audit('Deleted ' + o.entity.toLowerCase(), o.entity, { id: rec.id, label: o.label }, [['Record', o.label + ' (' + rec.status + ')', 'Deleted']], { reason });
        toast(`${o.label} deleted`);
        o.done && o.done();
      } });
    /* A referenced record is never deleted (ADM-05): explain what uses it and offer Deactivate. */
    function blockedIfUsed() {
      const refs = refsOf(o.id);
      if (!refs.length) return false;
      const rec = db[o.list].find(x => x.id === o.id);
      const offer = o.deactivate && rec && rec.status === 'Active';
      audit('Deletion blocked', o.entity, { id: o.id, label: o.label }, [], { outcome: 'Denied', reason: 'Record in use: ' + refs.map(r => r.text).join(', ') });
      UI.confirm({ title: 'Cannot delete', tone: 'warn', icon: 'link',
        body: `<b>${esc(o.label)}</b> is in use, so it cannot be deleted. Its history must be kept.${offer ? ' Deactivate it to stop new use.' : ''}`,
        extra: refsList(refs), confirm: offer ? 'Deactivate instead' : 'OK', onConfirm: () => { if (offer) o.deactivate(); } });
      return true;
    }
  }
  const delBtn = (id, attr) => `<button class="icon-btn" ${attr || 'data-del'}="${id}" aria-label="Delete" title="Delete" style="color:var(--error)">${icon('trash-2')}</button>`;
  window.OrgDel = { refsOf, remove, delBtn };
})();
