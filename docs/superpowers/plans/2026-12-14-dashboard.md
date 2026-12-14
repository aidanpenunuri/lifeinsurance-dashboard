# Life Insurance Daily Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A one-screen Google Apps Script web app showing monthly AP + recruit goals, today's calendar, and up to 5 priority lead actions, with quick manual entry for policies and recruits.

**Architecture:** Pure logic (parsing, goal math, priority rules, Zeepo response mapping) lives in plain JS files that run both in Apps Script and in Node for tests (`if (typeof module !== 'undefined') module.exports = {...}`). Thin adapters wrap Apps Script services (SpreadsheetApp, CalendarApp, UrlFetchApp). `Index.html` calls server functions via `google.script.run`.

**Tech Stack:** Google Apps Script (V8), Google Sheets, Google Calendar, Zeepo/GoHighLevel API v2, Node 18+ `node:test` for tests, Playwright for a UI smoke check.

**Spec:** `docs/superpowers/specs/2026-12-14-dashboard-design.md`

## Global Constraints
- One screen, mobile-friendly, no clutter. Priority list capped at **5**.
- Sales = **AP written**, per calendar month. Recruits = **committed** (big) + **licensed** (small).
- Zeepo token lives only in Script Properties (`ZEEPO_TOKEN`, `ZEEPO_LOCATION_ID`); never in HTML or the Sheet.
- Zeepo access is read-only. No Discord login/scraping.
- Web app: execute as user, access "Only myself". Time zone from `Session.getScriptTimeZone()`.
- Sheet tabs: `Policies` (date, client, ap, raw), `Recruits` (name, committedDate, licensed), `Settings` (key, value: `apGoal`, `recruitGoal`).

## Review Focus
1. Discord post with monthly premium (`$150/mo`) → AP must be ×12 (1800), not 150. Test in Task 1.
2. Paste with no recognizable amount → returns `ap: null`, UI forces manual entry instead of saving $0. Test in Task 1.
3. Entries from last month must not count toward this month (month boundary, time zone). Test in Task 2.
4. Zeepo unreachable / token missing → dashboard still renders goals + calendar with a small "Leads unavailable" note. Test in Task 4.
5. Goal of 0 or missing in Settings → no divide-by-zero; percent shows `—`. Test in Task 2.

---

### Task 1: Scaffold + Discord post parser

**Files:**
- Create: `package.json` (`"test": "node --test tests/"`), `.gitignore`, `src/appsscript.json`, `src/Parser.js`
- Test: `tests/parser.test.js`

**Interfaces:**
- Produces: `parsePolicyPost(text: string) -> { ap: number|null, client: string|null }`

- [ ] **Step 1: Write failing tests** in `tests/parser.test.js`:
  - `"AP: $2,400 John Smith"` → `{ ap: 2400 }`
  - `"Jane Doe $150/mo"` → `{ ap: 1800 }`; `"$150 monthly"` → `1800`
  - `"$1,800 annual"` → `1800`
  - `"great day team!"` → `{ ap: null }`
  - Client name: line/segment labelled `Client:` or `Name:` → that value; otherwise `null`.
  - *(Replace/extend with the user's real Discord format once provided.)*
- [ ] **Step 2:** Run `npm test` → FAIL (`parsePolicyPost is not defined`).
- [ ] **Step 3:** Implement in `src/Parser.js`. Priority: amount after `AP`; else `$amount` followed by `/mo|monthly|MP` → ×12; else first `$amount`. Strip commas.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** `src/appsscript.json`: omit `timeZone` (the new project keeps the user's account time zone), `runtimeVersion` `V8`, `webapp: { executeAs: "USER_DEPLOYING", access: "MYSELF" }`, oauthScopes for spreadsheets, calendar.readonly, script.external_request.
- [ ] **Step 6:** Commit `"add policy post parser"`.

### Task 2: Monthly goal progress

**Files:**
- Create: `src/Goals.js`
- Test: `tests/goals.test.js`

**Interfaces:**
- Consumes: none
- Produces: `monthProgress(policies: {date: Date, ap: number}[], recruits: {committedDate: Date, licensed: boolean}[], settings: {apGoal: number, recruitGoal: number}, now: Date) -> { apWritten, apGoal, apPct: number|null, committed, licensed, recruitGoal, recruitPct: number|null, monthLabel: string }`

- [ ] **Step 1: Failing tests:**
  - Policies on Dec 1 ($1,000) and Dec 14 ($2,000) + Nov 30 ($5,000), now Dec 14 → `apWritten 3000`.
  - `apGoal 30000` → `apPct 10`. `apGoal 0` → `apPct null`.
  - Recruits: 3 committed in Dec, 1 licensed, 1 in Nov → `committed 3, licensed 1`.
  - `monthLabel "December"`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement; compare year+month of each date to `now`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `"add monthly goal progress"`.

### Task 3: Priority rules

**Files:**
- Create: `src/Priority.js`
- Test: `tests/priority.test.js`

**Interfaces:**
- Consumes: Lead shape from Task 4 (`{id, name, email, phone, dateAdded: Date, lastContact: Date|null}`), Event shape (`{title, start: Date, guests: string[]}`), Task shape (`{title, dueDate: Date, contactName}`)
- Produces: `buildPriorities(leads, events, tasks, now: Date) -> { text: string, kind: 'appt'|'new'|'task' }[]` (max 5)

- [ ] **Step 1: Failing tests:**
  - Event "Call w/ John Smith" today + lead John Smith → `{ kind: 'appt', text: 'Prep for John Smith (10:00)' }` first.
  - Lead added 30h ago, `lastContact null` → `{ kind: 'new', text: 'Call back Dave R. — new lead, 30h untouched' }`.
  - Lead added 72h ago → excluded. Lead with `lastContact` set → excluded.
  - Task due yesterday → included as `kind 'task'`, marked overdue.
  - 8 qualifying items → length 5; order appt → overdue task → new (oldest first) → due-today task.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement. Match event↔lead by case-insensitive full name in title or email in guests.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `"add priority rules"`.

### Task 4: Adapters + server entry points

**Files:**
- Create: `src/Zeepo.js`, `src/Sheet.js`, `src/Calendar.js`, `src/Main.js`
- Test: `tests/zeepo.test.js`, `tests/main.test.js` (Apps Script globals stubbed)

**Interfaces:**
- Consumes: `parsePolicyPost`, `monthProgress`, `buildPriorities`
- Produces (callable from HTML):
  - `getDashboardData() -> { progress, events: {time, title}[], priorities, warnings: string[] }`
  - `previewPolicy(text) -> { ap, client }`
  - `savePolicy({ client, ap, raw }) -> void` (throws if `ap` not a positive number)
  - `saveRecruit({ name }) -> void`, `setRecruitLicensed(rowIndex, licensed) -> void`
  - `mapContact(raw) -> Lead`, `mapTask(raw, contactName) -> Task` (pure, in `Zeepo.js`)

- [ ] **Step 1: Failing tests:**
  - `mapContact` on a sample GHL contact JSON (`firstName`, `lastName`, `dateAdded`, `lastActivity`) → Lead shape with Dates.
  - `getDashboardData` with `fetchLeads` throwing → still returns `progress` + `events`, `warnings` contains `"Leads unavailable"`.
  - `savePolicy({ap: 0})` throws.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement.
  - Zeepo: base `https://services.leadconnectorhq.com`, headers `Authorization: Bearer <ZEEPO_TOKEN>`, `Version: 2021-07-28`. `GET /contacts/?locationId=…&limit=100` sorted newest; tasks via `GET /contacts/{id}/tasks` only for leads added in the last 14 days (caps API calls). Cache results 5 min with `CacheService`.
  - Sheet: `setupSheet()` creates the three tabs + headers if missing; spreadsheet id stored in Script Property `SHEET_ID` (created on first run).
  - Calendar: `CalendarApp.getDefaultCalendar().getEventsForDay(new Date())`, skip all-day events.
  - `doGet()` serves `Index.html`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `"add adapters and server entry points"`.

### Task 5: UI + setup guide

**Files:**
- Create: `src/Index.html`, `SETUP.md`, `tests/ui-smoke.js`

**Interfaces:**
- Consumes: all Task 4 server functions via `google.script.run`.

- [ ] **Step 1:** Build `Index.html` matching the spec mockup: goals (big numbers + bar), Today list, Priority list, two buttons opening inline forms. Policy form: textarea → `previewPolicy` → editable AP/client fields → Save (disabled while AP empty). Recruit form: name → Save; recruit list with licensed checkboxes (collapsed by default). Show `warnings` as one small muted line.
- [ ] **Step 2:** `tests/ui-smoke.js`: Playwright loads `Index.html` with a stubbed `google.script.run` returning sample data; assert `$3,000 / $30,000`, 2 events, ≤5 priorities render; screenshot at 390px and 1280px width.
- [ ] **Step 3:** Run `node tests/ui-smoke.js` → passes; review screenshots for clutter.
- [ ] **Step 4:** `SETUP.md`, plain steps: create Apps Script project, paste files, set Script Properties (`ZEEPO_TOKEN` from Zeepo → Settings → Private Integrations with contacts read-only scope; `ZEEPO_LOCATION_ID`), run `setupSheet` once, enter goals in Settings tab, Deploy → Web app, bookmark on phone.
- [ ] **Step 5:** Commit `"add dashboard UI and setup guide"`.
