/* Master data demo feed: starter sets for a new company (chart of accounts and clinic catalogue).
 * In production accounts come from Finance (SOW Module 11) and clinics from the clinic catalogue; these sets only
 * make a new company testable in the prototype. Loaded after ui.js by masterdata.html and companies.html.
 * Exposes window.Masters. */
(function () {
  const { db, save, audit, uid, L } = UI;
  /* The sets live in data.js (window.MASTER_SETS) so the seeded Aayush hospital uses the same lists. */
  const { ACCOUNTS, CLINICS } = window.MASTER_SETS;
  const norm = c => String(c || '').trim().toUpperCase();
  /* Adds the codes the company does not have yet. Returns the new records. */
  function addSet(list, coId, rows, make, label, entity) {
    const have = new Set((db[list] || []).filter(x => x.companyId === coId).map(x => norm(x.code)));
    const out = rows.filter(r => !have.has(norm(r[0]))).map(r => UI.stampNew(make(r)));
    if (!out.length) return out;
    db[list] = db[list] || [];
    out.forEach(r => db[list].push(r));
    save();
    const co = L.company(coId) || {};
    audit(label, entity, { id: coId, label: (co.code || '') + ' - ' + (co.name || '') }, out.map(r => [r.code + ' ' + r.name, '', r.status]), { source: 'Demo master data feed' });
    return out;
  }
  const standardAccounts = coId => addSet('accounts', coId, ACCOUNTS, r => ({ id: uid('ac'), companyId: coId, code: r[0], name: r[1], kind: r[2], posting: r[3], status: 'Active' }), 'Standard accounts added (demo feed)', 'Company');
  const standardClinics = coId => addSet('clinics', coId, CLINICS, r => ({ id: uid('cl'), companyId: coId, code: r[0], name: r[1], status: 'Active' }), 'Standard clinics added (demo feed)', 'Company');
  window.Masters = { ACCOUNTS, CLINICS, standardAccounts, standardClinics };
})();
