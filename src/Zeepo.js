// Zeepo (GoHighLevel API v2) adapter. Read-only.
// Field names below are "verify against live API" (contacts, lastActivity, tasks).

var ZEEPO_BASE = 'https://services.leadconnectorhq.com';
var ZEEPO_VERSION = '2021-07-28';
var ZEEPO_CACHE_PREFIX = 'zeepo_v1_';
var ZEEPO_CACHE_SECONDS = 300;
var ZEEPO_TASK_WINDOW_DAYS = 14;

function ZEEPO_date_(v) {
  if (v === undefined || v === null || v === '') return null;
  var d = (typeof v === 'number' || /^\d+$/.test(String(v))) ? new Date(Number(v)) : new Date(v);
  return isNaN(d) ? null : d;
}

// verify against live API: contactName, firstName, lastName, dateAdded, lastActivity
function mapContact(raw) {
  var name = String(raw.contactName ||
    ((raw.firstName || '') + ' ' + (raw.lastName || ''))).trim();
  return {
    id: raw.id,
    name: name,
    email: raw.email || '',
    phone: raw.phone || '',
    dateAdded: ZEEPO_date_(raw.dateAdded),
    lastContact: ZEEPO_date_(raw.lastActivity)
  };
}

// verify against live API: tasks[].title, dueDate
function mapTask(raw, contactName) {
  return { title: raw.title, dueDate: ZEEPO_date_(raw.dueDate), contactName: contactName };
}

function ZEEPO_get_(path, token) {
  var res = UrlFetchApp.fetch(ZEEPO_BASE + path, {
    method: 'get',
    headers: { Authorization: 'Bearer ' + token, Version: ZEEPO_VERSION },
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code !== 200) throw new Error('Zeepo request failed (' + code + ') ' + path.split('?')[0]);
  return JSON.parse(res.getContentText());
}

function ZEEPO_serialize_(data) {
  return JSON.stringify(data); // Dates become ISO strings
}

function ZEEPO_revive_(json) {
  var o = JSON.parse(json);
  o.leads.forEach(function (l) {
    l.dateAdded = ZEEPO_date_(l.dateAdded);
    l.lastContact = ZEEPO_date_(l.lastContact);
  });
  o.tasks.forEach(function (t) { t.dueDate = ZEEPO_date_(t.dueDate); });
  o.tasksFailed = !!o.tasksFailed;
  return o;
}

// Returns {leads: Lead[], tasks: Task[], tasksFailed: boolean}; throws Error if not configured or API fails.
function fetchLeads() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('ZEEPO_TOKEN');
  var loc = props.getProperty('ZEEPO_LOCATION_ID');
  if (!token) throw new Error('ZEEPO_TOKEN is not set in Script Properties');
  if (!loc) throw new Error('ZEEPO_LOCATION_ID is not set in Script Properties');

  var cache = CacheService.getScriptCache();
  var cacheKey = ZEEPO_CACHE_PREFIX + loc;
  var hit = cache.get(cacheKey);
  if (hit) { try { return ZEEPO_revive_(hit); } catch (e) { /* fall through */ } }

  // No sortBy/sortOrder params: GHL v2 may reject unknown params (422). We sort locally,
  // but limit=100 returns the API's default order, so check on first live use that the
  // newest contacts are included (otherwise add the correct sort param).
  var body = ZEEPO_get_('/contacts/?locationId=' + encodeURIComponent(loc) + '&limit=100', token);
  var leads = (body.contacts || []).map(mapContact);
  leads.sort(function (a, b) {
    return (b.dateAdded ? b.dateAdded.getTime() : 0) - (a.dateAdded ? a.dateAdded.getTime() : 0);
  });

  var cutoff = Date.now() - ZEEPO_TASK_WINDOW_DAYS * 86400000;
  var tasks = [];
  var tasksFailed = false;
  leads.forEach(function (l) {
    if (!l.dateAdded || l.dateAdded.getTime() < cutoff) return;
    var tb;
    try { tb = ZEEPO_get_('/contacts/' + encodeURIComponent(l.id) + '/tasks', token); }
    catch (e) { console.error('Zeepo tasks failed for contact', l.id, e); tasksFailed = true; return; }
    (tb.tasks || []).forEach(function (t) {
      if (t.completed) return;
      var task = mapTask(t, l.name);
      if (task.dueDate) tasks.push(task);
    });
  });

  var result = { leads: leads, tasks: tasks, tasksFailed: tasksFailed };
  try { cache.put(cacheKey, ZEEPO_serialize_(result), ZEEPO_CACHE_SECONDS); } catch (e) { /* too big: skip */ }
  return result;
}

if (typeof module !== 'undefined') module.exports = { mapContact, mapTask, fetchLeads };
