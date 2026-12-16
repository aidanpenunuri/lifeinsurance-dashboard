// Pure logic: runs in Apps Script (globals) and Node (module.exports).

var PRIORITY_MAX = 5;
var PRIORITY_NEW_WINDOW_HOURS = 48;

function PRIORITY_dayKey_(d) {
  return d.getFullYear() * 10000 + d.getMonth() * 100 + d.getDate();
}

function PRIORITY_time_(d) {
  var h = d.getHours() % 12 || 12;
  var m = d.getMinutes();
  return h + ':' + (m < 10 ? '0' : '') + m;
}

function PRIORITY_escape_(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function PRIORITY_active_(lead) { return lead.status !== 'Blocked' && lead.status !== 'Old'; }

function PRIORITY_emailMatch_(lead, ev) {
  var email = String(lead.email || '').trim().toLowerCase();
  return !!email && (ev.guests || []).some(function (g) { return String(g || '').trim().toLowerCase() === email; });
}

// Full name (2+ words) must appear as whole words in the title.
function PRIORITY_nameMatch_(lead, ev) {
  var name = String(lead.name || '').trim().replace(/\s+/g, ' ');
  if (name.split(' ').length < 2) return false;
  var re = new RegExp('(^|[^a-z0-9])' + PRIORITY_escape_(name.toLowerCase()).replace(/ /g, '\\s+') + '($|[^a-z0-9])');
  return re.test(String(ev.title || '').toLowerCase());
}

// Guest-email match wins over a title match; Blocked/Old contacts never match.
function PRIORITY_find_(contacts, ev) {
  var tests = [PRIORITY_emailMatch_, PRIORITY_nameMatch_];
  for (var t = 0; t < tests.length; t++) {
    for (var i = 0; i < contacts.length; i++) {
      if (PRIORITY_active_(contacts[i]) && tests[t](contacts[i], ev)) return i;
    }
  }
  return -1;
}

function buildPriorities(contacts, events, now) {
  contacts = contacts || []; events = events || [];
  var today = PRIORITY_dayKey_(now);

  var appts = [];
  var apptContacts = {};
  events.forEach(function (ev) {
    if (!(ev.start instanceof Date) || PRIORITY_dayKey_(ev.start) !== today) return;
    var i = PRIORITY_find_(contacts, ev);
    if (i < 0) return;
    apptContacts[i] = true;
    appts.push({ start: ev.start.getTime(),
      text: 'Prep for ' + contacts[i].name + ' (' + PRIORITY_time_(ev.start) + ')' });
  });
  appts.sort(function (a, b) { return a.start - b.start; });

  var overdue = [], dueToday = [], fresh = [];
  contacts.forEach(function (c, i) {
    if (apptContacts[i]) return;
    if (c.status === 'Follow up') {
      var f = c.followUp instanceof Date ? c.followUp : null;
      var k = f ? PRIORITY_dayKey_(f) : today;
      if (k < today) overdue.push({ at: f.getTime(), name: c.name });
      else if (k === today) dueToday.push({ name: c.name });
    } else if (c.status === 'New' && c.dateAdded instanceof Date) {
      var ms = now.getTime() - c.dateAdded.getTime();
      if (ms > PRIORITY_NEW_WINDOW_HOURS * 3600000) return;
      fresh.push({ added: c.dateAdded.getTime(), hours: Math.max(0, Math.floor(ms / 3600000)), name: c.name });
    }
  });
  overdue.sort(function (a, b) { return a.at - b.at; });
  fresh.sort(function (a, b) { return a.added - b.added; });

  var out = [];
  appts.forEach(function (a) { out.push({ kind: 'appt', text: a.text }); });
  overdue.forEach(function (o) { out.push({ kind: 'overdue', text: 'Overdue: follow up with ' + o.name }); });
  fresh.forEach(function (f) {
    out.push({ kind: 'new', text: 'Call back ' + f.name + ' — new lead, ' + f.hours + 'h untouched' });
  });
  dueToday.forEach(function (d) { out.push({ kind: 'followup', text: 'Follow up with ' + d.name }); });
  return out.slice(0, PRIORITY_MAX);
}

if (typeof module !== 'undefined') module.exports = { buildPriorities };
