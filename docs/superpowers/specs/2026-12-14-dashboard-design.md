# Life Insurance Daily Dashboard — Design

## Why
Zeepo's built-in dashboard is too cluttered. Goal: one screen to glance at each morning
showing goal progress and what to do today. Simple beats feature-rich.

**Anti-goals:** clutter; daily data-entry chores that make it easy to abandon; anything
that risks the user's Discord or Zeepo account.

## What it shows (one screen, top to bottom)

```
┌──────────────────────────────────────────────┐
│ DECEMBER GOALS                               │
│ AP Written   $18,400 / $30,000  ████████░░ 61%│
│ Recruits     4 committed / 6 goal            │
│              ↳ 2 licensed                     │
├──────────────────────────────────────────────┤
│ TODAY                                        │
│ 10:00  John Smith — needs analysis           │
│  1:30  Maria Lopez — app review              │
├──────────────────────────────────────────────┤
│ PRIORITY (max 5)                             │
│ • Call back Dave R. — new lead, 30h untouched│
│ • Prep for John Smith (10:00)                │
├──────────────────────────────────────────────┤
│ [+ Policy (paste Discord msg)] [+ Recruit]   │
└──────────────────────────────────────────────┘
```

## Data sources
| Data | Source |
|---|---|
| Leads | Zeepo API (GoHighLevel-based), read-only via Private Integration token |
| Schedule | Google Calendar (user's primary calendar), today only |
| Policies / AP | Manual: paste Discord post → parsed AP + client name, editable before saving |
| Recruits | Manual: name, date committed, licensed checkbox |
| Goals | Monthly AP goal + recruit goal, set in a Settings tab |

## Priority rules (v1, tunable later)
1. Leads with an appointment today (match calendar event to lead name/email).
2. New leads added in the last 48h with no recorded contact.
3. Zeepo tasks due today or overdue, if Zeepo exposes them.
Capped at 5 items; most urgent first.

## Approaches considered
- **A. Google Apps Script web app + Google Sheet (chosen).** Native Calendar access,
  Zeepo token kept in Script Properties (never in page code), Sheet stores manual entries.
  Free, works on phone, no server.
- B. Claude artifact page: quick, but can't hold the Zeepo key safely → no auto leads.
- C. Custom hosted app: most flexible, too much setup/upkeep for now.

**Rejected:** reading Discord via the user's personal login (against Discord rules,
risks a ban). A team bot is possible later with admin approval.

## Decided
- Sales = AP written, monthly. Recruits = committed (big) + licensed (small).
- Appointments come from Google Calendar (no double entry). *Assumed — confirm.*
- Access: only the user (web app runs as user, restricted to their account).

## Builder's calls
- Visual style (clean, large numbers, mobile-friendly).
- Sheet layout: tabs `Policies`, `Recruits`, `Settings`.
- Month resets automatically based on entry dates; user's time zone.
- Zeepo endpoints/fields verified once the token exists; rules 2–3 adapt to what's available.

## Open
- Exact format of the Discord policy post (needed for the paste parser).
