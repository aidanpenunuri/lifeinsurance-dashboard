// Pure contact logic: merges Zeepo leads with Sheet records. No Apps Script services.

var CONTACT_STATUSES = ['New', 'Appointment Scheduled', 'Follow up', 'Sold', 'Old', 'Blocked'];

function CONTACTS_time_(c) { return c.dateAdded ? c.dateAdded.getTime() : null; }

function CONTACTS_status_(s) { return CONTACT_STATUSES.indexOf(s) >= 0 ? s : 'New'; }

function mergeContacts(zContacts, recs) {
  var byId = {};
  recs.forEach(function (r) { byId[r.id] = r; });
  var out = (zContacts || []).map(function (z) {
    var r = byId[z.id];
    return Object.assign({}, z, { origin: 'zeepo', status: r ? CONTACTS_status_(r.status) : 'New',
      notes: r ? r.notes || '' : '', followUp: r ? r.followUp || null : null });
  });
  var zIds = {};
  (zContacts || []).forEach(function (z) { zIds[z.id] = true; });
  recs.forEach(function (r) {
    if (zIds[r.id]) return; // already merged above; sheet-only records (manual, or Zeepo outage/deletion) stand alone
    out.push({ id: r.id, name: r.name, phone: r.phone, email: r.email, address: '', dob: '', leadSource: '',
      dateAdded: r.dateAdded || null, origin: r.source || 'manual', status: CONTACTS_status_(r.status),
      notes: r.notes || '', followUp: r.followUp || null });
  });
  return out.sort(function (a, b) {
    var ta = CONTACTS_time_(a), tb = CONTACTS_time_(b);
    if (ta === null && tb === null) return 0;
    if (ta === null) return 1;
    if (tb === null) return -1;
    return tb - ta;
  });
}

function applyEdit(rec, contact, edit) {
  if (CONTACT_STATUSES.indexOf(edit.status) < 0) throw new Error('Invalid status: ' + edit.status);
  var out = { id: contact.id, source: contact.origin, name: contact.name, phone: contact.phone,
    email: contact.email, dateAdded: contact.dateAdded || null, status: edit.status,
    notes: edit.notes || '', followUp: edit.status === 'Follow up' ? edit.followUp || null : null };
  if (rec && rec.row) out.row = rec.row;
  return out;
}

if (typeof module !== 'undefined') module.exports = { CONTACT_STATUSES, mergeContacts, applyEdit };
