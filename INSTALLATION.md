# 📦 Installation Guide — Railway Ticket Manager

## Prerequisites

- A **Google Account** with access to Google Sheets, Google Drive, and Google Apps Script
- A **Google Drive folder** containing your IRCTC railway ticket PDFs
- Chrome or any modern browser

---

## Step 1 — Create the Google Sheet

1. Go to [sheets.google.com](https://sheets.google.com) and create a **new spreadsheet**
2. Name it: `Railway Ticket Manager`
3. Note the **Spreadsheet ID** from the URL:
   `https://docs.google.com/spreadsheets/d/**SPREADSHEET_ID**/edit`

---

## Step 2 — Open Apps Script

1. In your spreadsheet, go to **Extensions → Apps Script**
2. Delete any existing code in the default `Code.gs` file

---

## Step 3 — Add All Backend Files

Create the following files in Apps Script (**+ → Script** for each):

| File | Action |
|------|--------|
| `Code.gs` | Paste content (replace existing) |
| `Utilities.gs` | Create new, paste content |
| `Triggers.gs` | Create new, paste content |
| `Sheet.gs` | Create new, paste content |
| `Drive.gs` | Create new, paste content |
| `OCR.gs` | Create new, paste content |
| `Parser.gs` | Create new, paste content |
| `Scanner.gs` | Create new, paste content |
| `Login.gs` | Create new, paste content |
| `Search.gs` | Create new, paste content |
| `Message.gs` | Create new, paste content |
| `Sharing.gs` | Create new, paste content |
| `Dashboard.gs` | Create new, paste content |
| `Repair.gs` | Create new, paste content |
| `Validation.gs` | Create new, paste content |
| `Backup.gs` | Create new, paste content |

> 💡 **Tip**: Use `clasp` (Google Apps Script CLI) to push all files at once instead of manual copy-paste.

---

## Step 4 — Enable Drive API v2 Advanced Service

> ⚠️ **Required for OCR** — the PDF text extraction uses Drive API v2.

1. In Apps Script editor, click **Services** (⊕ icon in left sidebar)
2. Search for **Drive API**
3. Select version **v2**
4. Click **Add**

---

## Step 5 — Add HTML Frontend Files

In Apps Script, create **HTML files** (not `.gs` files) for the frontend:

1. Click **+ → HTML file**
2. Name it exactly: `index` (no extension — Apps Script adds `.html`)
3. Paste the content of `src/frontend/index.html`
4. Repeat for `login` (paste `login.html`)

> ⚠️ The `doGet()` function serves these HTML files by name.

---

## Step 6 — Deploy as Web App

1. In Apps Script, click **Deploy → New Deployment**
2. Click ⚙️ gear → **Web App**
3. Set:
   - **Description**: `Railway Ticket Manager v1.0.0`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone` *(or Anyone with Google account if you want auth)*
4. Click **Deploy**
5. **Copy the Web App URL** — you'll need this

---

## Step 7 — Initialise the Spreadsheet

1. Open your Google Sheet
2. You should see the `🚂 Railway Manager` menu (if not, refresh)
3. Go to **🚂 Railway Manager → ⚙️ Setup → Initialise All Sheets**
4. This creates:
   - `Tickets` sheet with 22-column header
   - `Settings` sheet with all default config keys
   - `Activity Log` sheet
   - `Error Log` sheet

---

## Step 8 — Configure Settings

Open the `Settings` sheet and fill in these values:

| Key | Value | Notes |
|-----|-------|-------|
| `DRIVE_FOLDER_ID` | `1abc...xyz` | **Required** — get from Drive folder URL |
| `USERNAME` | `admin` | For password login |
| `PASSWORD` | `yourpassword` | Plain text (as per design) |
| `WEB_APP_URL` | `https://script.google.com/...` | The URL from Step 6 |
| `PUBLIC_SHARING` | `ON` or `OFF` | PDF visibility |

See [CONFIGURATION.md](CONFIGURATION.md) for all settings.

---

## Step 9 — Get Your Drive Folder ID

1. Open the Google Drive folder containing your PDFs
2. Copy the ID from the URL:
   `https://drive.google.com/drive/folders/**FOLDER_ID**`
3. Paste into `DRIVE_FOLDER_ID` in the Settings sheet

---

## Step 10 — Set Up Triggers

1. Go to **🚂 Railway Manager → ⚙️ Setup → Setup Triggers**
2. Approve the permissions dialog (first time only)
3. Triggers are now active:
   - **08:45–11:30**: scan every 5 minutes (Tatkal window)
   - **After 11:30**: scan every 30 minutes

---

## Step 11 — Test the Scanner

1. Go to **🚂 Railway Manager → 🔄 Scan Now (Manual Refresh)**
2. Check the `Tickets` sheet — your PDFs should appear as rows
3. Check `Activity Log` for scan details
4. If a ticket shows `PARSE_FAILED`, the PDF may need OCR — check `Error Log`

---

## Step 12 — Open the PWA on Mobile

1. Open the Web App URL in **Chrome on Android**
2. Log in with username/password or Google
3. Tap the **⋮ menu → Add to Home Screen**
4. The app installs as a native-like PWA 🎉

---

## ✅ Verification Checklist

- [ ] Settings sheet has DRIVE_FOLDER_ID filled
- [ ] At least one PDF ticket appears in the Tickets sheet after manual scan
- [ ] WhatsApp message generates correctly for a ticket
- [ ] Login works (Google or password)
- [ ] Triggers are active (check **📡 Trigger Status** menu)
- [ ] PWA installed on mobile

---

## 🛠️ Troubleshooting

| Problem | Solution |
|---------|----------|
| `DRIVE_FOLDER_ID not configured` | Fill in Settings sheet → `DRIVE_FOLDER_ID` |
| Parser returns empty fields | Enable Drive API v2 (Step 4), or the PDF may need OCR |
| `Cannot access Drive folder` | Make sure the Apps Script runs as the folder owner |
| Login fails | Check `USERNAME` and `PASSWORD` in Settings sheet |
| Triggers not running | Re-run **Setup Triggers** from the menu |
| OCR not working | Enable Drive API v2 Advanced Service (Step 4) |
