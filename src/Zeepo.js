// Zeepo (GoHighLevel API v2) adapter. Read-only.
// Field names below are "verify against live API" (contacts paging meta, dateOfBirth, source, address).

var ZEEPO_BASE = 'https://services.leadconnectorhq.com';
var ZEEPO_VERSION = '2021-07-28';
var ZEEPO_CACHE_PREFIX = 'zeepo_v2_';
var ZEEPO_CACHE_SECONDS = 300;
var ZEEPO_PAGE_LIMIT = 100;
var ZEEPO_MAX_PAGES = 50;
var ZEEPO_CHUNK_CHARS = 25000; // CacheService limit is 100KB in bytes; worst case 4 bytes/char

function ZEEPO_date_(v) {
  if (v === undefined || v === null || v === '') return null;
  var d = (typeof v === 'number' || /^\d+$/.test(String(v))) ? new Date(Number(v)) : new Date(v);
  return isNaN(d) ? null : d;
}

// verify against live API: contactName, firstName, lastName, dateAdded, dateOfBirth, source, address1/city/state/postalCode
function mapContact(raw) {
  var name = String(raw.contactName ||
    ((raw.firstName || '') + ' ' + (raw.lastName || ''))).trim();
  var cityState = [raw.city, raw.state].filter(Boolean).join(', ');
  var tail = [cityState, raw.postalCode].filter(Boolean).join(' ');
  var address = [raw.address1, tail].filter(Boolean).join(', ');
  var m = /^(\d{4}-\d{2}-\d{2})/.exec(String(raw.dateOfBirth || ''));
  return {
    id: raw.id,
    name: name,
    phone: raw.phone || '',
    email: raw.email || '',
    address: address,
    dob: m ? m[1] : '',
    leadSource: raw.source || '',
    dateAdded: ZEEPO_date_(raw.dateAdded)
  };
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

function ZEEPO_cacheRead_(cache, prefix) {
  var n = Number(cache.get(prefix + 'n'));
  if (!n) return null;
  var keys = [];
  for (var i = 0; i < n; i++) keys.push(prefix + i);
  var got = cache.getAll(keys);
  var json = '';
  for (var j = 0; j < n; j++) {
    if (got[keys[j]] === undefined || got[keys[j]] === null) return null;
    json += got[keys[j]];
  }
  var list = JSON.parse(json);
  list.forEach(function (c) { c.dateAdded = ZEEPO_date_(c.dateAdded); });
  return list;
}

function ZEEPO_cacheWrite_(cache, prefix, list) {
  var json = JSON.stringify(list); // Dates become ISO strings
  var put = {};
  var n = 0;
  for (var i = 0; i < json.length; i += ZEEPO_CHUNK_CHARS) put[prefix + (n++)] = json.substr(i, ZEEPO_CHUNK_CHARS);
  put[prefix + 'n'] = String(n);
  cache.putAll(put, ZEEPO_CACHE_SECONDS);
}

// Returns {contacts: ZContact[], truncated: boolean} newest first; throws Error if not configured or API fails.
function fetchContacts() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('ZEEPO_TOKEN');
  var loc = props.getProperty('ZEEPO_LOCATION_ID');
  if (!token) throw new Error('ZEEPO_TOKEN is not set in Script Properties');
  if (!loc) throw new Error('ZEEPO_LOCATION_ID is not set in Script Properties');

  var cache = CacheService.getScriptCache();
  var prefix = ZEEPO_CACHE_PREFIX + loc + '_';
  try {
    var hit = ZEEPO_cacheRead_(cache, prefix);
    if (hit) return { contacts: hit, truncated: cache.get(prefix + 't') === '1' };
  } catch (e) { /* fall through to refetch */ }

  // No sortBy/sortOrder params (GHL v2 may 422); sort locally after paging all contacts.
  var base = '/contacts/?locationId=' + encodeURIComponent(loc) + '&limit=' + ZEEPO_PAGE_LIMIT;
  var contacts = [];
  var path = base;
  var truncated = false;
  var total = null;
  for (var page = 0; page < ZEEPO_MAX_PAGES; page++) {
    var body = ZEEPO_get_(path, token);
    var batch = body.contacts || [];
    batch.forEach(function (raw) { contacts.push(mapContact(raw)); });
    var meta = body.meta || {}; // verify against live API: meta.startAfterId / meta.startAfter
    if (typeof meta.total === 'number') total = meta.total;
    if (batch.length < ZEEPO_PAGE_LIMIT || !meta.startAfterId) break;
    if (page === ZEEPO_MAX_PAGES - 1) { truncated = true; break; } // cap hit with more pages available
    path = base + '&startAfterId=' + encodeURIComponent(meta.startAfterId);
    if (meta.startAfter !== undefined && meta.startAfter !== null) path += '&startAfter=' + encodeURIComponent(meta.startAfter);
  }
  if (total !== null && total > contacts.length) truncated = true;
  contacts.sort(function (a, b) {
    return (b.dateAdded ? b.dateAdded.getTime() : 0) - (a.dateAdded ? a.dateAdded.getTime() : 0);
  });

  try { ZEEPO_cacheWrite_(cache, prefix, contacts); cache.put(prefix + 't', truncated ? '1' : '0', ZEEPO_CACHE_SECONDS); } catch (e) { console.error('Zeepo cache write failed', e); }
  return { contacts: contacts, truncated: truncated };
}

if (typeof module !== 'undefined') module.exports = { mapContact, fetchContacts };
