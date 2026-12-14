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

function PRIORITY_matches_(lead, ev) {
  var name = String(lead.name || '').trim().toLowerCase();
  if (name && String(ev.title || '').toLowerCase().indexOf(name) !== -1) return true;
  var email = String(lead.email || '').trim().toLowerCase();
  if (!email) return false;
  return (ev.guests || []).some(function (g) {
    return String(g || '').trim().toLowerCase() === email;
  });
}

function buildPriorities(leads, events, tasks, now) {
  leads = leads || []; events = events || []; tasks = tasks || [];
  var today = PRIORITY_dayKey_(now);

  var appts = [];
  var apptLeads = {};
  events.forEach(function (ev) {
    if (!(ev.start instanceof Date) || PRIORITY_dayKey_(ev.start) !== today) return;
    for (var i = 0; i < leads.length; i++) {
      if (PRIORITY_matches_(leads[i], ev)) {
        apptLeads[i] = true;
        appts.push({ start: ev.start.getTime(),
          text: 'Prep for ' + leads[i].name + ' (' + PRIORITY_time_(ev.start) + ')' });
        return;
      }
    }
  });
  appts.sort(function (a, b) { return a.start - b.start; });

  var overdue = [], dueToday = [];
  tasks.forEach(function (t) {
    if (!(t.dueDate instanceof Date)) return;
    var k = PRIORITY_dayKey_(t.dueDate);
    if (k < today) overdue.push(t);
    else if (k === today) dueToday.push(t);
  });
  overdue.sort(function (a, b) { return a.dueDate - b.dueDate; });
  dueToday.sort(function (a, b) { return a.dueDate - b.dueDate; });

  var fresh = [];
  leads.forEach(function (l, i) {
    if (apptLeads[i] || l.lastContact || !(l.dateAdded instanceof Date)) return;
    var ms = now.getTime() - l.dateAdded.getTime();
    if (ms > PRIORITY_NEW_WINDOW_HOURS * 3600000) return;
    fresh.push({ added: l.dateAdded.getTime(), hours: Math.max(0, Math.floor(ms / 3600000)), name: l.name });
  });
  fresh.sort(function (a, b) { return a.added - b.added; });

  var out = [];
  appts.forEach(function (a) { out.push({ kind: 'appt', text: a.text }); });
  overdue.forEach(function (t) {
    out.push({ kind: 'task', text: 'Overdue: ' + t.title + ' — ' + t.contactName });
  });
  fresh.forEach(function (f) {
    out.push({ kind: 'new', text: 'Call back ' + f.name + ' — new lead, ' + f.hours + 'h untouched' });
  });
  dueToday.forEach(function (t) {
    out.push({ kind: 'task', text: t.title + ' — ' + t.contactName });
  });
  return out.slice(0, PRIORITY_MAX);
}

if (typeof module !== 'undefined') module.exports = { buildPriorities };
