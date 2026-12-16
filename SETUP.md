# Setup (about 15 minutes)

You need a Google account and your Zeepo login. You do not need to know how to code.

## 1. Create the Apps Script project
1. Go to https://script.google.com and click **New project**. Name it "Dashboard".
2. For each file in the `src` folder of this project (`Main.js`, `Parser.js`, `Goals.js`, `Priority.js`, `Zeepo.js`, `Sheet.js`, `Calendar.js`, `Contacts.js`):
   click **+** next to Files, choose **Script**, name it the same (without `.js`), and paste in the contents.
   The default `Code.gs` can be deleted.
3. Click **+** → **HTML**, name it `Index`, and paste in `src/Index.html`.
4. Click the gear (**Project Settings**), tick **Show "appsscript.json" manifest file**, go back to Editor, open `appsscript.json`, and paste in `src/appsscript.json`. **Keep your project's existing `"timeZone": "..."` line:** copy that line from the file before replacing it, then paste it back in after.

## 2. Get your Zeepo token (read-only)
1. In Zeepo go to **Settings → Private Integrations** and click **Create new integration**.
2. Name it "Dashboard". Give it **read-only** access only: view contacts only. Nothing else.
3. Copy the token. **Never share this token or paste it anywhere except step 3.**

## 3. Save it in Script Properties
1. In Apps Script open **Project Settings** (gear) → **Script Properties** → **Add script property**.
2. Add `ZEEPO_TOKEN` = the token you copied.
3. Add `ZEEPO_LOCATION_ID` = your Zeepo Location ID. Find it in Zeepo under **Settings → Business Profile**, or in the browser address bar after `/location/`.
4. Click **Save script properties**.

## 4. Create the spreadsheet tabs
1. In the editor, pick the function `setupSheet` from the dropdown and click **Run**.
2. Approve the permissions when asked (Sheets and Calendar; the "unverified app" warning is normal for your own script: Advanced → Go to Dashboard).
3. Open **Execution log** and check it shows `Script time zone:` with your own time zone. If it is wrong, fix it under **Project Settings → Time zone**, then run `setupSheet` again.
4. The spreadsheet is called "Life Insurance Dashboard" in your Google Drive; its URL is also in the log (`Spreadsheet URL:`). You don't need to edit it by hand: set your monthly goals on the dashboard with **Edit goals** (they're saved to the sheet's **Settings** tab).

## Updating an existing install
Use this when you already have the dashboard running and are pasting in a newer version.

1. In your Apps Script project, for each of these existing files, open it, select all (Ctrl/Cmd+A), delete, and paste in the new contents from the `src` folder: `Main`, `Priority`, `Zeepo`, `Sheet`, `Goals`, and `Index` (the HTML file).
2. Add one NEW script file: click **+** → **Script**, name it `Contacts`, and paste in `src/Contacts.js`.
3. Always select all and delete before pasting, and never paste inside `myFunction` or any other existing function.
4. Pick `setupSheet` from the function dropdown and **Run** it once (creates the **Contacts** tab if missing).
5. Update the live link: **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**.

## 5. Publish it
1. Click **Deploy → New deployment → Web app**.
2. Execute as: **Me**. Who has access: **Only myself**.
3. Click **Deploy** and copy the web app link.
4. Open the link on your phone and bookmark it or **Add to Home Screen**.

## Using it
- **+ Policy**: paste the Discord message, check the AP number it finds (fix it if wrong), Save.
- **+ Recruit**: type a name, Save. The recruit is stamped with today's date; to backdate one, edit the date in the **Recruits** tab of the spreadsheet. Tick "licensed" later under "This month's recruits".

- **Contacts tab**: all your Zeepo contacts plus any you add by hand. Tap a row to open it, set a status (New, Appointment Scheduled, Follow up, Sold, Old, Blocked), a follow-up date and notes, then Save. Statuses, notes and follow-up dates are saved in the spreadsheet's **Contacts** tab, not in Zeepo (Zeepo stays read-only).
- **Priority** on Today now comes from your follow-ups (status Follow up, date today or earlier), plus brand-new leads from the last 48 hours.

## If something looks wrong
- **"Leads unavailable"**: the Zeepo token or Location ID is missing or wrong. In Apps Script open **Executions** (left sidebar) and look at the latest error. Re-check the two Script Properties.
- **"Calendar unavailable"**: re-run any function once and approve Calendar access.
- **Page errors on a phone or in a browser signed into several Google accounts**: open the link in a browser or profile where the dashboard's Google account is the default account (or a private window signed into only that account).
- After changing code, use **Deploy → Manage deployments → Edit → New version** so the link updates.

## iPhone widget feed (optional)

The Home Screen widget can't log into Google, so it reads a tiny **separate** Apps Script project that returns only this month's goal numbers (no names, no contacts).

1. Go to script.google.com → **New project** → name it "Widget feed".
2. Paste `widget-feed/Feed.js` into `Code.gs` (select all → delete first).
3. Project Settings → tick "Show appsscript.json" → set `"timeZone": "America/Denver"` (same as the dashboard).
4. Project Settings → Script Properties → add `SHEET_ID` (copy the value from the dashboard project).
5. Deploy → New deployment → Web app → Execute as **Me**, Who has access **Anyone** → Deploy → authorize.
6. Copy the `/exec` URL and give it to Claude to plug into the widget.

Don't change the main dashboard's access to "Anyone": that would expose your contacts.
