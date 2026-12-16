# Contacts CRM — Design

## Why
The user wants the CRM side off Zeepo (too cluttered). Zeepo stays as the **lead source** (ads);
the dashboard + Google Sheet become the CRM. Same principles: clean, simple, glanceable.

## What it adds
A **Contacts** tab next to **Today** (same web app link, in-page switch — no reload).

```
[ Today ]  [ Contacts ]                         [+ Add]
[Search name or number…]
All · New · Appt · Follow up · Sold · Old · Blocked
────────────────────────────────────────────────────
Jane Doe        (602) 555-0142            New
John Smith      (480) 555-0199            Follow up · Dec 18
  ↳ tap row:  📞 (480) 555-0199   ✉️ john@x.com
              address · DOB · source · added Dec 3
              Status:  [New][Appt][Follow up][Sold][Old][Blocked]
              Follow-up date: [ 12/18 ]   (shown when status = Follow up)
              Notes: [ textarea ]          [Save]
```

## Data
- **Zeepo (read-only):** all contacts, paged 100 at a time (newest first, sorted locally), cached 5 min.
  Standard fields only: name, phone, email, address, DOB, source, dateAdded.
- **Sheet tab `Contacts`** (one row per contact the user has touched or added):
  `id, source (zeepo|manual), name, phone, email, dateAdded, status, notes, followUp, updated`.
  Zeepo contacts store only id + status/notes/followUp/updated (name etc. come from Zeepo).
  Manual contacts store everything; id = `m-<timestamp>`.
- Merge: Zeepo contacts + manual contacts, overlaid with Sheet rows by id.
- No status saved → shows **New**.

## Statuses
New · Appointment Scheduled · Follow up · Sold · Old · Blocked (one per contact).
Follow-up date is optional, kept only with status Follow up.

## Priority list changes
- Replace Zeepo tasks with **follow-ups**: contacts with status Follow up and followUp ≤ today
  (overdue first, labelled "Overdue").
- "New lead" rule: added in last 48h **and status still New** (replaces Zeepo lastActivity).
- Stop fetching Zeepo tasks (fewer API calls; "Tasks unavailable" warning goes away).

## Add contact (manual)
`+ Add` → name (required), phone, email, notes → saved as status New.

## Approaches
- **In-page tab in Index.html (chosen):** one link, instant switching, shares data loading.
- Separate page via `?page=contacts`: cleaner split but reloads and a second bookmark.
- Status as Zeepo tags: rejected — user is leaving Zeepo's CRM; key stays read-only.

## Builder's calls
- Search matches name or digits of phone. Filter chips show counts.
- Phone renders as `tel:` link; email as `mailto:`.
- Large lists: render first 100 matches, "Show more" for the rest.
- Saving a contact refreshes the list row in place (no full reload).
- Server returns plain JSON (dates as ISO strings / formatted text).
