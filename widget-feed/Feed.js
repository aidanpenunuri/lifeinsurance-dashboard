// Widget feed: a SEPARATE, tiny Apps Script project for the iPhone widget.
// Deploy as a web app with "Execute as: Me" and "Who has access: Anyone".
// It returns only this month's goal numbers: no names, no contacts, nothing else.
// Script Properties: SHEET_ID (the same value as in the dashboard project).

function FEED_date_(v) {
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (v === '' || v === null || v === undefined) return null;
  var d = new Date(v);
  return isNaN(d) ? null : d;
}

function FEED_rows_(ss, name, cols) {
  var sh = ss.getSheetByName(name);
  var last = sh ? sh.getLastRow() : 0;
  return last < 2 ? [] : sh.getRange(2, 1, last - 1, cols).getValues();
}

function FEED_numbers_(policies, recruits, settings, now) {
  var same = function (d) { return d && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); };
  var out = { apWritten: 0, apGoal: Number(settings.apGoal) || 0, committed: 0, licensed: 0,
    recruitGoal: Number(settings.recruitGoal) || 0 };
  policies.forEach(function (v) { if (same(FEED_date_(v[0]))) out.apWritten += Number(v[2]) || 0; });
  recruits.forEach(function (v) {
    if (same(FEED_date_(v[1]))) {
      out.committed++;
      if (v[2] === true || String(v[2]).toLowerCase() === 'true') out.licensed++;
    }
  });
  return out;
}

function FEED_settings_(rows) {
  var s = {};
  rows.forEach(function (v) {
    var k = String(v[0]).toLowerCase().replace(/\s+/g, '');
    if (k === 'apgoal') s.apGoal = v[1];
    if (k === 'recruitgoal') s.recruitGoal = v[1];
  });
  return s;
}

function doGet() {
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  var now = new Date();
  var out = FEED_numbers_(FEED_rows_(ss, 'Policies', 3), FEED_rows_(ss, 'Recruits', 3),
    FEED_settings_(FEED_rows_(ss, 'Settings', 2)), now);
  out.month = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy-MM');
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

if (typeof module !== 'undefined') module.exports = { FEED_numbers_, FEED_settings_ };
