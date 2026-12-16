// Minimal in-memory fakes of Apps Script globals for Node tests.
function installStubs(opts) {
  opts = opts || {};
  var props = Object.assign({}, opts.props || {});
  var cache = {};
  var sheets = {}; // name -> array of rows (row 0 = header)
  var created = 0;
  var logs = [];
  var tz = null;
  var formats = {};
  var lockCalls = [];
  var maxRows = {}; // name -> grid size (new tabs have 1000 rows, like Sheets)
  function mr(n) { return maxRows[n] === undefined ? 1000 : maxRows[n]; }

  function fakeSheet(name) {
    return {
      getName: function () { return name; },
      getMaxRows: function () { return mr(name); },
      insertRowsAfter: function (after, n) { if (after > mr(name)) throw new Error('Row out of range'); maxRows[name] = mr(name) + n; },
      getLastRow: function () { return sheets[name].length; },
      appendRow: function (row) { sheets[name].push(row.slice()); },
      getRange: function (r, c, nr, nc) {
        nr = nr || 1; nc = nc || 1;
        if (r < 1 || c < 1 || r + nr - 1 > mr(name)) throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
        return {
          setNumberFormat: function (f) { (formats[name] = formats[name] || []).push({ col: c, fmt: f }); },
          getValues: function () {
            var out = [];
            for (var i = 0; i < nr; i++) {
              var row = sheets[name][r - 1 + i] || [];
              var o = [];
              for (var j = 0; j < nc; j++) o.push(row[c - 1 + j] === undefined ? '' : row[c - 1 + j]);
              out.push(o);
            }
            return out;
          },
          setValue: function (v) {
            while (sheets[name].length < r) sheets[name].push([]);
            sheets[name][r - 1][c - 1] = v;
          },
          setValues: function (vals) {
            vals.forEach(function (vr, i) {
              while (sheets[name].length < r + i) sheets[name].push([]);
              vr.forEach(function (v, j) { sheets[name][r - 1 + i][c - 1 + j] = v; });
            });
          }
        };
      }
    };
  }
  var ss = {
    getId: function () { return 'fake-sheet-id'; },
    getSheetByName: function (n) { return sheets[n] ? fakeSheet(n) : null; },
    insertSheet: function (n) { sheets[n] = []; maxRows[n] = 1000; return fakeSheet(n); },
    getUrl: function () { return 'https://docs.google.com/spreadsheets/d/fake-sheet-id'; },
    setSpreadsheetTimeZone: function (z) { tz = z; },
    deleteSheet: function (sh) { delete sheets[sh.getName()]; delete maxRows[sh.getName()]; },
    getSheets: function () { return Object.keys(sheets).map(fakeSheet); }
  };

  global.PropertiesService = { getScriptProperties: function () { return {
    getProperty: function (k) { return props[k] === undefined ? null : props[k]; },
    setProperty: function (k, v) { props[k] = v; }
  }; } };
  global.CacheService = { getScriptCache: function () { return {
    get: function (k) { return cache[k] === undefined ? null : cache[k]; },
    put: function (k, v) { cache[k] = v; },
    putAll: function (o) { Object.keys(o).forEach(function (k) { cache[k] = o[k]; }); },
    getAll: function (ks) { var o = {}; ks.forEach(function (k) { if (cache[k] !== undefined) o[k] = cache[k]; }); return o; }
  }; } };
  global.SpreadsheetApp = {
    create: function () { created++; sheets.Sheet1 = []; maxRows.Sheet1 = 1000; return ss; },
    openById: function () { return ss; }
  };
  global.LockService = { getScriptLock: function () { return {
    waitLock: function (ms) { lockCalls.push('wait:' + ms); },
    releaseLock: function () { lockCalls.push('release'); }
  }; } };
  global.UrlFetchApp = { fetch: opts.fetch || function () { throw new Error('no network in tests'); } };
  global.CalendarApp = { getDefaultCalendar: function () { return {
    getEventsForDay: function () { return opts.calendarEvents || []; }
  }; } };
  global.Logger = { log: function (m) { logs.push(m); } };
  global.Session = { getScriptTimeZone: function () { return 'America/New_York'; } };
  global.HtmlService = { createHtmlOutputFromFile: function (f) {
    return { file: f, setTitle: function () { return this; }, addMetaTag: function () { return this; } };
  } };
  return { formats: formats, maxRows: mr, lockCalls: lockCalls, props: props, cache: cache, sheets: sheets, logs: logs, getTz: function () { return tz; }, getCreated: function () { return created; } };
}
function removeStubs() {
  ['PropertiesService', 'CacheService', 'SpreadsheetApp', 'UrlFetchApp', 'CalendarApp', 'Session', 'HtmlService', 'Logger', 'LockService']
    .forEach(function (k) { delete global[k]; });
}
module.exports = { installStubs, removeStubs };
