// Server entry points (callable from Index.html via google.script.run).
// Dependencies: in Apps Script they are globals from other files; in Node they are
// required lazily (looked up at call time). Nothing here shadows Apps Script globals.

var MAIN_node_ = (typeof require !== 'undefined') ? {
  Parser: require('./Parser.js'), Goals: require('./Goals.js'), Priority: require('./Priority.js'),
  Zeepo: require('./Zeepo.js'), Sheet: require('./Sheet.js'), Calendar: require('./Calendar.js'),
  Contacts: require('./Contacts.js')
} : null;

function MAIN_dep_(mod, name) {
  if (MAIN_node_) return MAIN_node_[mod][name];
  return globalThis[name];
}

function MAIN_time_(d) {
  var h = d.getHours() % 12 || 12;
  var m = d.getMinutes();
  return h + ':' + (m < 10 ? '0' : '') + m;
}

var MAIN_MONTHS_ = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function MAIN_pad_(n) { return (n < 10 ? '0' : '') + n; }

function MAIN_dayStr_(d) {
  return d instanceof Date && !isNaN(d) ? d.getFullYear() + '-' + MAIN_pad_(d.getMonth() + 1) + '-' + MAIN_pad_(d.getDate()) : '';
}

function MAIN_label_(d) {
  return d instanceof Date && !isNaN(d) ? MAIN_MONTHS_[d.getMonth()] + ' ' + d.getDate() : '';
}

function MAIN_cj_(c) {
  return { id: c.id, origin: c.origin, name: c.name || '', phone: c.phone || '', email: c.email || '',
    address: c.address || '', dob: c.dob || '', leadSource: c.leadSource || '',
    dateAdded: MAIN_dayStr_(c.dateAdded), addedLabel: MAIN_label_(c.dateAdded),
    status: c.status, notes: c.notes || '',
    followUp: MAIN_dayStr_(c.followUp), followUpLabel: MAIN_label_(c.followUp) };
}

// Merged Zeepo + Sheet contacts (Date objects) and warnings.
function MAIN_contacts_() {
  var warnings = [];
  var z = [];
  try {
    var fetched = MAIN_dep_('Zeepo', 'fetchContacts')();
    z = fetched.contacts;
    if (fetched.truncated) warnings.push('Showing first 5,000 Zeepo contacts');
  }
  catch (e) { console.error('Zeepo contacts failed', e); warnings.push('Leads unavailable'); }
  var recs = MAIN_dep_('Sheet', 'readContactRecords')();
  return { contacts: MAIN_dep_('Contacts', 'mergeContacts')(z, recs), recs: recs, warnings: warnings };
}

function MAIN_locked_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function MAIN_parseDay_(s) {
  if (s === '' || s === null || s === undefined) return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if (!m) throw new Error('Invalid follow-up date');
  var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  var dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) throw new Error('Invalid follow-up date');
  return dt;
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Dashboard')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getDashboardData() {
  var now = new Date();
  var warnings = [];
  var recruits = MAIN_dep_('Sheet', 'readRecruits')();
  var progress = MAIN_dep_('Goals', 'monthProgress')(
    MAIN_dep_('Sheet', 'readPolicies')(), recruits, MAIN_dep_('Sheet', 'readSettings')(), now);

  var calEvents = [];
  try { calEvents = MAIN_dep_('Calendar', 'getTodayEvents')(); }
  catch (e) { console.error('Calendar failed', e); warnings.push('Calendar unavailable'); }

  var priorities = [];
  try {
    var c = MAIN_contacts_();
    c.warnings.forEach(function (w) { warnings.push(w); });
    priorities = MAIN_dep_('Priority', 'buildPriorities')(c.contacts, calEvents, now);
  } catch (e) { console.error('Priorities failed', e); warnings.push('Leads unavailable'); }

  var monthRecruits = recruits.filter(function (r) {
    return r.committedDate && r.committedDate.getFullYear() === now.getFullYear() &&
      r.committedDate.getMonth() === now.getMonth();
  }).map(function (r) { return { row: r.row, name: r.name, licensed: r.licensed }; });

  return {
    progress: progress,
    events: calEvents.map(function (e) { return { time: MAIN_time_(e.start), title: e.title }; }),
    priorities: priorities,
    recruits: monthRecruits,
    warnings: warnings
  };
}

function getContacts() {
  var c = MAIN_contacts_();
  return { contacts: c.contacts.map(MAIN_cj_), statuses: MAIN_dep_('Contacts', 'CONTACT_STATUSES').slice(),
    warnings: c.warnings };
}

function saveContact(e) {
  e = e || {};
  var followUp = MAIN_parseDay_(e.followUp);
  var c = MAIN_contacts_(); // slow Zeepo fetch happens before taking the lock
  var contact = c.contacts.filter(function (x) { return x.id === e.id; })[0];
  if (!contact) throw new Error('Unknown contact');
  return MAIN_locked_(function () {
    var rec = MAIN_dep_('Sheet', 'readContactRecords')().filter(function (r) { return r.id === e.id; })[0] || null;
    var out = MAIN_dep_('Contacts', 'applyEdit')(rec, contact,
      { status: e.status, notes: e.notes, followUp: followUp });
    MAIN_dep_('Sheet', 'upsertContactRecord')(out);
    return MAIN_cj_(Object.assign({}, contact, { status: out.status, notes: out.notes, followUp: out.followUp }));
  });
}

function addContact(c) {
  c = c || {};
  var name = c.name ? String(c.name).trim() : '';
  if (!name) throw new Error('Name is required');
  var t = function (v) { return v ? String(v).trim() : ''; };
  return MAIN_locked_(function () {
    var rec = MAIN_dep_('Sheet', 'appendManualContact')({ name: name, phone: t(c.phone), email: t(c.email), notes: t(c.notes) });
    return MAIN_cj_({ id: rec.id, origin: 'manual', name: rec.name, phone: rec.phone, email: rec.email,
      dateAdded: rec.dateAdded, status: rec.status, notes: rec.notes, followUp: rec.followUp });
  });
}

function previewPolicy(text) {
  return MAIN_dep_('Parser', 'parsePolicyPost')(text);
}

function savePolicy(p) {
  var ap = p && typeof p.ap === 'number' ? p.ap : NaN;
  if (!isFinite(ap) || ap <= 0) throw new Error('AP must be a positive number');
  MAIN_dep_('Sheet', 'appendPolicy')({ client: p.client, ap: ap, raw: p.raw });
}

function saveRecruit(r) {
  var name = r && r.name ? String(r.name).trim() : '';
  if (!name) throw new Error('Recruit name is required');
  MAIN_dep_('Sheet', 'appendRecruit')(name);
}

function saveGoals(g) {
  var ok = function (v) { return typeof v === 'number' && isFinite(v) && v >= 0; };
  if (!g || !ok(g.apGoal) || !ok(g.recruitGoal)) throw new Error('Goals must be numbers, 0 or more');
  MAIN_dep_('Sheet', 'writeSettings')({ apGoal: g.apGoal, recruitGoal: g.recruitGoal });
}

function setRecruitLicensed(row, licensed) {
  MAIN_dep_('Sheet', 'setRecruitLicensedRow')(Number(row), !!licensed);
}

if (typeof module !== 'undefined') module.exports = { doGet, getDashboardData, getContacts, saveContact, addContact, previewPolicy,
  savePolicy, saveRecruit, saveGoals, setRecruitLicensed };
