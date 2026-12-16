// Google Sheet adapter. Tabs: Policies, Recruits, Settings.

var SHEET_TABS = {
  Policies: ['date', 'client', 'ap', 'raw'],
  Recruits: ['name', 'committedDate', 'licensed'],
  Settings: ['key', 'value'],
  Contacts: ['id', 'source', 'name', 'phone', 'email', 'dateAdded', 'status', 'notes', 'followUp', 'updated']
};

function SHEET_open_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  var ss;
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('Life Insurance Dashboard');
    ss.setSpreadsheetTimeZone(Session.getScriptTimeZone());
    props.setProperty('SHEET_ID', ss.getId());
  }
  return ss;
}

// Run this from the editor: creates the spreadsheet/tabs and logs where it is.
function setupSheet() {
  var ss = SHEET_ensure_();
  Logger.log('Script time zone: ' + Session.getScriptTimeZone());
  Logger.log('Spreadsheet URL: ' + ss.getUrl());
  return ss;
}

function SHEET_ensure_() {
  var ss = SHEET_open_();
  Object.keys(SHEET_TABS).forEach(function (name) {
    if (!ss.getSheetByName(name)) {
      var sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, SHEET_TABS[name].length).setValues([SHEET_TABS[name]]);
      if (name === 'Contacts') { // keep ids, phones and notes as text (Sheets would turn '+1602...' into a number)
        [1, 4, 8].forEach(function (c) { sh.getRange(1, c, sh.getMaxRows(), 1).setNumberFormat('@'); });
      }
      if (name === 'Settings') {
        sh.appendRow(['apGoal', 0]);
        sh.appendRow(['recruitGoal', 0]);
      }
    }
  });
  var def = ss.getSheetByName('Sheet1'); // default empty tab of a new spreadsheet
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  return ss;
}

function SHEET_rows_(name) {
  var sh = SHEET_ensure_().getSheetByName(name);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, SHEET_TABS[name].length).getValues();
  return vals.map(function (v, i) { return { row: i + 2, v: v }; });
}

function SHEET_toDate_(v) {
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (v === '' || v === null || v === undefined) return null;
  var d = new Date(v);
  return isNaN(d) ? null : d;
}

function readPolicies() {
  return SHEET_rows_('Policies').map(function (r) {
    return { date: SHEET_toDate_(r.v[0]), client: String(r.v[1]), ap: Number(r.v[2]) || 0 };
  });
}

function readRecruits() {
  return SHEET_rows_('Recruits').map(function (r) {
    var l = r.v[2];
    return { row: r.row, name: String(r.v[0]), committedDate: SHEET_toDate_(r.v[1]),
      licensed: l === true || String(l).toLowerCase() === 'true' };
  });
}

// "AP Goal ", "apgoal" -> "apGoal"; other keys are just trimmed.
function SHEET_settingKey_(v) {
  var raw = String(v).trim();
  var norm = raw.toLowerCase().replace(/\s+/g, '');
  return norm === 'apgoal' ? 'apGoal' : norm === 'recruitgoal' ? 'recruitGoal' : raw;
}

function readSettings() {
  var s = {};
  SHEET_rows_('Settings').forEach(function (r) { s[SHEET_settingKey_(r.v[0])] = r.v[1]; });
  return s;
}

// Updates each key's existing row (matched like readSettings), or appends one.
function writeSettings(values) {
  var sh = SHEET_ensure_().getSheetByName('Settings');
  var rows = SHEET_rows_('Settings');
  Object.keys(values).forEach(function (key) {
    var hit = rows.filter(function (r) { return SHEET_settingKey_(r.v[0]) === key; })[0];
    if (hit) sh.getRange(hit.row, 2).setValue(values[key]);
    else sh.appendRow([key, values[key]]);
  });
}

function appendPolicy(p) {
  SHEET_ensure_().getSheetByName('Policies').appendRow([new Date(), p.client || '', Number(p.ap), p.raw || '']);
}

function appendRecruit(name) {
  SHEET_ensure_().getSheetByName('Recruits').appendRow([name, new Date(), false]);
}

function setRecruitLicensedRow(row, licensed) {
  var sh = SHEET_ensure_().getSheetByName('Recruits');
  if (row < 2 || row > sh.getLastRow()) throw new Error('Invalid recruit row');
  sh.getRange(row, 3).setValue(!!licensed);
}

function SHEET_recFromRow_(r) {
  var v = r.v;
  return { row: r.row, id: String(v[0]), source: String(v[1]), name: String(v[2]), phone: String(v[3]),
    email: String(v[4]), dateAdded: SHEET_toDate_(v[5]), status: String(v[6]), notes: String(v[7]),
    followUp: SHEET_toDate_(v[8]), updated: SHEET_toDate_(v[9]) };
}

function readContactRecords() {
  return SHEET_rows_('Contacts').map(SHEET_recFromRow_).filter(function (r) { return r.id !== ''; });
}

// Writes all 10 columns by id (row found by a fresh read); appends if new.
function upsertContactRecord(rec) {
  var sh = SHEET_ensure_().getSheetByName('Contacts');
  var hit = SHEET_rows_('Contacts').filter(function (r) { return String(r.v[0]) === String(rec.id); })[0];
  var row = hit ? hit.row : Math.max(sh.getLastRow(), 1) + 1;
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), Math.max(100, row - sh.getMaxRows()));
  var updated = new Date();
  [1, 4, 8].forEach(function (c) { sh.getRange(row, c).setNumberFormat('@'); }); // text: id, phone, notes
  sh.getRange(row, 1, 1, SHEET_TABS.Contacts.length).setValues([[
    rec.id, rec.source, rec.name || '', rec.phone || '', rec.email || '', rec.dateAdded || '',
    rec.status || 'New', rec.notes || '', rec.followUp || '', updated]]);
  return Object.assign({}, rec, { row: row, updated: updated });
}

function appendManualContact(c) {
  c = c || {};
  return upsertContactRecord({ id: 'm-' + Date.now(), source: 'manual', name: c.name || '', phone: c.phone || '',
    email: c.email || '', dateAdded: new Date(), status: 'New', notes: c.notes || '', followUp: null });
}

if (typeof module !== 'undefined') module.exports = { setupSheet, readPolicies, readRecruits,
  readSettings, writeSettings, appendPolicy, appendRecruit, setRecruitLicensedRow,
  readContactRecords, upsertContactRecord, appendManualContact };
