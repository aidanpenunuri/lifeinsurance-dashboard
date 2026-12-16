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

function buildPriorities(contacts, events, now) {
  contacts = contacts || []; events = events || [];
  var today = PRIORITY_dayKey_(now);

  var appts = [];
  var apptContacts = {};
  events.forEach(function (ev) {
    if (!(ev.start instanceof Date) || PRIORITY_dayKey_(ev.start) !== today) return;
    for (var i = 0; i < contacts.length; i++) {
      if (PRIORITY_matches_(contacts[i], ev)) {
        apptContacts[i] = true;
        appts.push({ start: ev.start.getTime(),
          text: 'Prep for ' + contacts[i].name + ' (' + PRIORITY_time_(ev.start) + ')' });
        return;
      }
    }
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
