# Contacts CRM Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a Contacts tab (all Zeepo contacts + hand-added ones) with status, notes and follow-up dates stored in the Google Sheet, and drive the Priority list from those follow-ups instead of Zeepo tasks.

**Architecture:** Zeepo becomes a read-only lead source (`fetchContacts`, paged, chunk-cached). A new pure module `Contacts.js` merges Zeepo contacts with Sheet `Contacts` rows. `Priority.js` reads merged contacts. `Main.js` exposes `getContacts`, `saveContact`, `addContact`; `Index.html` gains a Today/Contacts tab switch.

**Tech Stack:** Google Apps Script (V8), Sheets, Calendar, GoHighLevel API v2, Node `node:test`, Playwright smoke.

**Spec:** `docs/superpowers/specs/2026-12-16-contacts-crm-design.md`

## Global Constraints
- Statuses, exact strings and order: `New`, `Appointment Scheduled`, `Follow up`, `Sold`, `Old`, `Blocked`. Filter chip labels: `All · New · Appt · Follow up · Sold · Old · Blocked`.
- No saved status → `New`. Follow-up date kept only while status is `Follow up` (cleared otherwise).
- Zeepo stays **read-only** (GET only). Token only in Script Properties.
- Sheet tab `Contacts` headers exactly: `id, source, name, phone, email, dateAdded, status, notes, followUp, updated`. Manual ids: `m-<Date.now()>`. `source` is `zeepo` or `manual`.
- Apps Script shared global scope: private top-level names prefixed per file (`ZEEPO_`, `SHEET_`, `CONTACTS_`, `PRIORITY_`, `MAIN_`) with trailing `_`; only `var`/`function` at top level; each file ends with the `typeof module` export guard.
- Everything returned through `google.script.run` is plain JSON (no Date objects). Dates to the browser: `YYYY-MM-DD` strings plus a display label like `Dec 3`.
- UI: same clean style as Today; user has ADHD — one-liners, minimal text. User-provided strings via `textContent` only.

## Review Focus
1. Status `Follow up` with no date → treated as due today (shows in Priority). Test in Task 3.
2. Zeepo down/unconfigured → Contacts tab still lists manual contacts, with warning `Leads unavailable`. Test in Task 4.
3. Thousands of contacts → CacheService 100KB-per-key limit: cache in chunks; UI renders first 100 matches + "Show more". Tests in Task 1 and Task 5.
4. Search by phone ignores formatting (`602555` matches `(602) 555-0142`). Test in Task 5.
5. Changing status away from `Follow up` clears the follow-up date (no stale reminders). Test in Task 2.

---

### Task 1: Zeepo — all contacts, paged, chunk-cached; drop tasks

**Files:** Modify `src/Zeepo.js`, `tests/zeepo.test.js`

**Interfaces:**
- Produces: `fetchContacts() -> { contacts: ZContact[] }` where `ZContact = {id, name, phone, email, address, dob, leadSource, dateAdded: Date|null}`; `mapContact(raw) -> ZContact`.
- Removes: `fetchLeads`, `mapTask`, tasks fetching, `ZEEPO_TASK_WINDOW_DAYS`, `lastContact`.

- [ ] **Step 1: Failing tests** in `tests/zeepo.test.js` (replace task-related tests):
  - `mapContact` maps `address1, city, state, postalCode` → `address` `"12 Main St, Mesa, AZ 85201"` (skip blanks); `dateOfBirth` → `dob` string `YYYY-MM-DD` (or `''`); `source` → `leadSource` (or `''`). (Named `leadSource` so it never clashes with the Sheet's `source` column = `zeepo|manual`.)
  - Paging: stub returns 100 contacts with `meta: {startAfterId: 'x', startAfter: 123}` then 37 contacts → 137 contacts; 2nd URL contains `startAfterId=x&startAfter=123`. Stops after 50 pages max.
  - Only GET requests made; no `/tasks` URL requested.
  - Cache: result whose JSON is > 100KB is stored across keys `zeepo_v2_<loc>_0..n` plus `zeepo_v2_<loc>_n` count key; second call makes 0 fetches and revives `dateAdded` as Date.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement. Base query `/contacts/?locationId=…&limit=100`, then add `&startAfterId=…&startAfter=…` from `body.meta`; stop when a page has < 100 contacts or no `meta.startAfterId`. Sort newest first locally. Chunk JSON at 90,000 chars, `cache.putAll`, 300 s. Comment "verify against live API" on `meta`, `dateOfBirth`, `source`, address fields.
- [ ] **Step 4:** `npm test` → zeepo tests PASS (Main/Priority tests may fail until Tasks 3–4; note it).
- [ ] **Step 5:** Commit `"zeepo: page all contacts, chunked cache, drop tasks"`.

### Task 2: Sheet Contacts tab + merge module

**Files:** Modify `src/Sheet.js`, `tests/sheet.test.js`, `tests/stubs.js` (if needed); Create `src/Contacts.js`, `tests/contacts.test.js`

**Interfaces:**
- Produces (Sheet): `readContactRecords() -> Rec[]` where `Rec = {row, id, source, name, phone, email, dateAdded: Date|null, status, notes, followUp: Date|null, updated: Date|null}`; `upsertContactRecord(rec)` (by `id`; writes all columns, `updated = new Date()`); `appendManualContact({name, phone, email, notes}) -> Rec`.
- Produces (Contacts.js): `CONTACT_STATUSES` (array, exact order from Global Constraints); `mergeContacts(zContacts: ZContact[], recs: Rec[]) -> Contact[]` where `Contact = ZContact + {origin: 'zeepo'|'manual', status, notes, followUp: Date|null}` (manual contacts: `leadSource ''`, `address ''`, `dob ''`); `applyEdit(rec|null, contact, edit{status, notes, followUp: Date|null}) -> Rec` (pure: builds the row to upsert).

- [ ] **Step 1: Failing tests:**
  - `setupSheet` also creates `Contacts` tab with the exact headers.
  - `mergeContacts`: Zeepo contact without record → status `New`, notes `''`, followUp null; with record → its status/notes/followUp; manual records (source `manual`) appear as contacts using their own name/phone/email/dateAdded; result sorted by dateAdded desc (null last); a record whose status isn't in `CONTACT_STATUSES` → `New`.
  - `applyEdit`: status `Sold` with followUp given → followUp null (Review Focus 5); status `Follow up` keeps followUp; rejects unknown status (throws).
  - `upsertContactRecord` twice with same id → one row, updated values.
  - `appendManualContact({name:'Ann'})` → id matches `/^m-\d+$/`, source `manual`, status `New`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement (add `Contacts` to `SHEET_TABS`). Store `followUp` as a Date at local midnight.
- [ ] **Step 4:** `npm test` → new tests PASS.
- [ ] **Step 5:** Commit `"add Contacts sheet tab and merge module"`.

### Task 3: Priority from contacts + follow-ups

**Files:** Modify `src/Priority.js`, `tests/priority.test.js`

**Interfaces:**
- Consumes: `Contact` from Task 2.
- Produces: `buildPriorities(contacts: Contact[], events, now) -> {text, kind: 'appt'|'overdue'|'new'|'followup'}[]` (max 5). The `tasks` parameter is removed.

- [ ] **Step 1: Rewrite tests:**
  - appt rule unchanged (`Prep for John Smith (10:00)`, kind `appt`).
  - status `Follow up`, followUp yesterday → `{kind:'overdue', text:'Overdue: follow up with Jane Doe'}`.
  - followUp today → `{kind:'followup', text:'Follow up with Jane Doe'}`; followUp tomorrow → excluded.
  - `Follow up` with followUp null → due today (Review Focus 1).
  - new lead: added 30h ago, status `New` → `Call back Dave R. — new lead, 30h untouched`; same with status `Appointment Scheduled` → excluded.
  - order appt → overdue (oldest first) → new (oldest first) → followup; cap 5.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → priority tests PASS.
- [ ] **Step 5:** Commit `"priority: follow-ups and status-based new leads"`.

### Task 4: Server entry points

**Files:** Modify `src/Main.js`, `tests/main.test.js`

**Interfaces:**
- Consumes: `fetchContacts`, `readContactRecords`, `upsertContactRecord`, `appendManualContact`, `mergeContacts`, `applyEdit`, `CONTACT_STATUSES`, `buildPriorities(contacts, events, now)`.
- Produces (google.script.run):
  - `getContacts() -> { contacts: CJ[], statuses: string[], warnings: string[] }`, `CJ = {id, origin: 'zeepo'|'manual', name, phone, email, address, dob, leadSource, dateAdded: 'YYYY-MM-DD'|'', addedLabel: 'Dec 3'|'', status, notes, followUp: 'YYYY-MM-DD'|'', followUpLabel: 'Dec 18'|''}`.
  - `saveContact({id, status, notes, followUp: 'YYYY-MM-DD'|''}) -> CJ` (throws on unknown id or bad status/date).
  - `addContact({name, phone, email, notes}) -> CJ` (throws if name blank).
  - `getDashboardData()` unchanged shape; priorities now from merged contacts; Zeepo failure → merge with `[]` (manual contacts still count) + warning `Leads unavailable`; no `Tasks unavailable`.
- Helper: `MAIN_contacts_()` returns `{contacts, warnings}` used by both getters.

- [ ] **Step 1: Failing tests:**
  - `getContacts` with Zeepo throwing + one manual contact → 1 contact, warnings `['Leads unavailable']`, JSON round-trip equal (Review Focus 2).
  - `saveContact` on a Zeepo contact (stub fetch returns 1) → status persists in next `getContacts`; `followUp:'2026-12-18'` → `followUpLabel:'Dec 18'`; status `Sold` clears followUp.
  - `saveContact({id:'nope'})` throws; bad status throws; `followUp:'12/18'` throws.
  - `addContact({name:' '})` throws; `addContact({name:'Ann', phone:'602'})` → CJ with status `New`, appears in `getContacts`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement; parse `YYYY-MM-DD` as local date `new Date(y, m-1, d)`.
- [ ] **Step 4:** `npm test` → all PASS (whole suite green again).
- [ ] **Step 5:** Commit `"server: contacts endpoints; priorities from contacts"`.

### Task 5: Contacts UI + setup notes

**Files:** Modify `src/Index.html`, `tests/ui-smoke.js`, `SETUP.md`

**Interfaces:**
- Consumes: Task 4 functions.

- [ ] **Step 1:** UI per spec mockup: top tab switch `Today | Contacts` (Today = existing view). Contacts view: `+ Add` button, search input, filter chips with counts (`All · New · Appt · Follow up · Sold · Old · Blocked`), list rows `name · phone · status` (status shows `Follow up · Dec 18` when set). Tap row → expands in place: `tel:` phone link, `mailto:` email, address, DOB, source, `Added Dec 3`, status buttons, follow-up date input (only visible when `Follow up` selected), notes textarea, Save (disabled until something changes). Save → `saveContact` → update that row in place. Load contacts lazily on first open of the tab; render first 100 matches + `Show more`. Search matches name (case-insensitive) or phone digits. Warnings line as on Today.
- [ ] **Step 2:** Smoke test additions (stub 150 contacts): switching tabs; 100 rows then `Show more` → 150; search `602555` finds `(602) 555-0142` (Review Focus 4); filter `Sold` count; expand a row, set `Follow up` + date, Save → `saveContact` called with `{id, status:'Follow up', followUp:'YYYY-MM-DD', notes}`; Add form saves via `addContact`. Screenshots `mobile-contacts.png`, `mobile-contact-open.png`.
- [ ] **Step 3:** `npm run smoke` → `UI smoke OK`; `npm test` green; view screenshots at 390px for clutter.
- [ ] **Step 4:** `SETUP.md`: re-paste list now includes new `Contacts.js`; Priority now uses follow-ups; statuses/notes live in the sheet's `Contacts` tab; run `setupSheet` once more to create the tab.
- [ ] **Step 5:** Commit `"contacts tab UI"`.
