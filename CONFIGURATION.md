# ⚙️ Configuration Guide — Railway Ticket Manager

All configuration is stored in the **Settings sheet** in Google Sheets.
**Never hardcode values** — always read them via `getConfig(key)`.

---

## Settings Sheet Reference

### 🗂️ Drive Configuration

| Key | Default | Description |
|-----|---------|-------------|
| `DRIVE_FOLDER_ID` | *(empty)* | **Required.** Google Drive folder ID containing ticket PDFs. Get from folder URL. |
| `OCR_ENABLED` | `ON` | `ON` to enable OCR fallback when text extraction fails. `OFF` to disable. |
| `MAX_FILES_PER_SCAN` | `50` | Maximum PDFs to process in a single scan run. |

### ⏰ Scanning Schedule

| Key | Default | Description |
|-----|---------|-------------|
| `TATKAL_START` | `08:45` | Start of Tatkal peak window (HH:MM, 24-hour). Scans run every `SCAN_INTERVAL_MORNING` minutes. |
| `TATKAL_END` | `11:30` | End of Tatkal peak window (HH:MM, 24-hour). |
| `SCAN_INTERVAL_MORNING` | `5` | Scan interval in minutes during peak window. |
| `SCAN_INTERVAL_AFTERNOON` | `30` | Scan interval in minutes outside peak window. |

### 🌐 Sharing

| Key | Default | Description |
|-----|---------|-------------|
| `PUBLIC_SHARING` | `OFF` | `ON` = all PDFs in the folder are "Anyone with link" viewer. `OFF` = restricted/private. |
| `PASSENGER_SEPARATOR` | `\n` | Character(s) separating multiple passengers in the sheet cell. |

### 🔐 Authentication

| Key | Default | Description |
|-----|---------|-------------|
| `USERNAME` | `admin` | Username for password-based login. |
| `PASSWORD` | `admin123` | Plain text password for login. |
| `ALLOWED_ACCOUNTS` | *(empty)* | Comma-separated list of allowed Google email addresses. Leave empty to allow all Google accounts. |

### 🌍 Web App

| Key | Default | Description |
|-----|---------|-------------|
| `WEB_APP_URL` | *(empty)* | The full URL of the deployed Apps Script web app. Set after deploying. |
| `DEPLOYMENT_ID` | *(empty)* | The Apps Script deployment ID (optional, for reference). |

### 📦 System

| Key | Default | Description |
|-----|---------|-------------|
| `CURRENT_VERSION` | `1.0.0` | Current app version (for display and version check). |
| `LAST_UPDATED` | *(auto)* | Date of last scan/update (auto-updated by scanner). |
| `LAST_SCAN_TIME` | *(auto)* | ISO timestamp of the last scan (auto-updated). |
| `LOG_RETENTION_DAYS` | `30` | How many days to keep log entries (not yet auto-cleaned — manual). |

---

## File Naming Convention

The scanner understands this filename pattern:

```
FROM_TO_PNR - NAME1_NAME2_NAME3.pdf
```

**Examples from your folder:**
```
MMCT_ST_8251100109 - HRITI KOTHARI_PRATIMA KOLEKAR_RIKESH SHAH.pdf
ST_MMCT_8151060499 - SALONI KETAN.pdf
VG_SC_8831849655 - AMIN HAMID_NEVINA HAMID.pdf
8939333300.pdf
```

| Part | Extracted Field |
|------|----------------|
| `MMCT` | From station code |
| `ST` | To station code |
| `8251100109` | PNR |
| `HRITI KOTHARI_PRATIMA KOLEKAR` | Passenger names (fallback) |

---

## Tickets Sheet Columns

| # | Column Header | Description |
|---|---------------|-------------|
| 1 | ☑ | Checkbox for selection |
| 2 | PNR | 10-digit PNR number |
| 3 | Boarding Date | DD-MM-YYYY |
| 4 | Boarding Time | HH:MM:SS |
| 5 | From | Full source station name |
| 6 | From Code | Station code (e.g. MMCT) |
| 7 | To | Full destination station name |
| 8 | To Code | Station code |
| 9 | Train Number | 5-digit train number |
| 10 | Train Name | Train name |
| 11 | Class | SL / 3A / 2A / 1A / CC / EC |
| 12 | Booking Status | CNF / WL / RAC / CAN |
| 13 | Current Status | Current booking status |
| 14 | Passengers | Multi-line passenger details |
| 15 | Coach | Coach code (e.g. C10L) |
| 16 | Seat | Seat number |
| 17 | Berth | Berth type (WINDOW / AS / NO) |
| 18 | File Name | Original PDF filename |
| 19 | File ID | Google Drive file ID |
| 20 | Drive Link | Public sharing URL |
| 21 | Import Date | Date ticket was added |
| 22 | Row ID | Unique internal row ID |

---

## Supported Ticket Classes

| Code | Class |
|------|-------|
| `SL` | Sleeper Class |
| `3A` | Third AC |
| `2A` | Second AC |
| `1A` | First AC |
| `CC` | AC Chair Car |
| `EC` | Executive Chair Car |
| `2S` | Second Sitting |
| `FC` | First Class |
| `3E` | Third AC Economy |
| `GN` | General |

---

## Advanced: Using `clasp` for Deployment

Instead of manually copy-pasting, use [clasp](https://github.com/google/clasp):

```bash
# Install clasp globally
npm install -g @google/clasp

# Login
clasp login

# Clone your existing Apps Script project
clasp clone <SCRIPT_ID>

# Push all .gs files
clasp push

# Open in browser
clasp open
```

> ⚠️ Make sure to add `.claspignore` to exclude non-`.gs` files.
