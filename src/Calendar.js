// Calendar adapter: today's timed events from the default calendar.

// Returns [{title, start: Date, guests: string[]}], sorted by start; all-day skipped.
function getTodayEvents() {
  var evs = CalendarApp.getDefaultCalendar().getEventsForDay(new Date());
  return evs.filter(function (e) { return !e.isAllDayEvent(); })
    .map(function (e) {
      return { title: e.getTitle(), start: e.getStartTime(),
        guests: e.getGuestList().map(function (g) { return g.getEmail(); }) };
    })
    .sort(function (a, b) { return a.start - b.start; });
}

if (typeof module !== 'undefined') module.exports = { getTodayEvents };
