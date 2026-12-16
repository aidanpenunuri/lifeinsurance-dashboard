// Pure logic: runs in Apps Script (globals) and Node (module.exports).

var GOALS_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function GOALS_sameMonth_(d, now) {
  return d instanceof Date && !isNaN(d) &&
    d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

function GOALS_pct_(value, goal) {
  var g = Number(goal);
  if (!g || g <= 0) return null;
  return Math.round(value / g * 100);
}

function monthProgress(policies, recruits, settings, now) {
  settings = settings || {};
  var apWritten = 0;
  (policies || []).forEach(function (p) {
    if (GOALS_sameMonth_(p.date, now)) apWritten += Number(p.ap) || 0;
  });
  var committed = 0, licensed = 0;
  (recruits || []).forEach(function (r) {
    if (GOALS_sameMonth_(r.committedDate, now)) {
      committed++;
      if (r.licensed) licensed++;
    }
  });
  var apGoal = Number(settings.apGoal) || 0;
  var recruitGoal = Number(settings.recruitGoal) || 0;
  return {
    apWritten: apWritten,
    apGoal: apGoal,
    apPct: GOALS_pct_(apWritten, apGoal),
    committed: committed,
    licensed: licensed,
    recruitGoal: recruitGoal,
    recruitPct: GOALS_pct_(committed, recruitGoal),
    // Where you'd be by the end of today if progress were spread evenly over the month.
    pacePct: Math.round(now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() * 100),
    monthLabel: GOALS_MONTHS[now.getMonth()]
  };
}

if (typeof module !== 'undefined') module.exports = { monthProgress };
