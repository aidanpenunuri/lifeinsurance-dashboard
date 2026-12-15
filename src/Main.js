// Server entry points (callable from Index.html via google.script.run).
// Dependencies: in Apps Script they are globals from other files; in Node they are
// required lazily (looked up at call time). Nothing here shadows Apps Script globals.

var MAIN_node_ = (typeof require !== 'undefined') ? {
  Parser: require('./Parser.js'), Goals: require('./Goals.js'), Priority: require('./Priority.js'),
  Zeepo: require('./Zeepo.js'), Sheet: require('./Sheet.js'), Calendar: require('./Calendar.js')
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
    var z = MAIN_dep_('Zeepo', 'fetchLeads')();
    priorities = MAIN_dep_('Priority', 'buildPriorities')(z.leads, calEvents, z.tasks, now);
    if (z.tasksFailed) warnings.push('Tasks unavailable');
  } catch (e) { console.error('Zeepo/priorities failed', e); warnings.push('Leads unavailable'); }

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

if (typeof module !== 'undefined') module.exports = { doGet, getDashboardData, previewPolicy,
  savePolicy, saveRecruit, saveGoals, setRecruitLicensed };
