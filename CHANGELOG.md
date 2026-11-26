# 📝 Changelog — Railway Ticket Manager

All notable changes to this project will be documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [1.0.0] — 2026-07-19

### 🎉 Initial Release

#### Backend (Google Apps Script)
- **Code.gs** — Main entry point with `doGet()`, `doPost()` API router, and full custom Sheets menu
- **Utilities.gs** — Shared constants (column map, headers, default settings), `getConfig()` / `setConfig()`, logging, date/string helpers
- **Triggers.gs** — Time-based trigger management; Tatkal peak (08:45–11:30) every 5 min, off-peak every 30 min
- **Sheet.gs** — Full CRUD on Tickets sheet — append, update, delete by date range, stats, deduplication helpers
- **Drive.gs** — Drive folder scanning, PDF URL builders, `setFolderPublic()` / `setFolderPrivate()` sharing toggle
- **OCR.gs** — PDF → Google Doc OCR fallback with temp file cleanup
- **Parser.gs** — Multi-layout IRCTC PDF text parser (PNR, date, time, stations, train, class, passengers); filename convention parser
- **Scanner.gs** — Full folder scan with deduplication by File ID, duplicate PNR dialog (Skip/Replace/Keep Both), manual reparse
- **Login.gs** — Dual auth: Google OAuth + username/password; script-property session tokens
- **Search.gs** — Multi-field search engine with 9 filter types; `getDistinctValues()` for dropdown population; duplicate finder
- **Message.gs** — Exact WhatsApp message format generator — single and batch mode
- **Sharing.gs** — Menu-friendly sharing toggle UI wrappers
- **Dashboard.gs** — Stats, recent tickets, activity feed for the PWA dashboard
- **Repair.gs** — Database repair, reparse single/bulk, parser test, duplicate report, date-range delete menu
- **Validation.gs** — Per-ticket field validation, settings validation, bulk validation runner
- **Backup.gs** — Drive JSON backup/restore for Settings, version check

#### Frontend (PWA)
- **index.html** — Full-featured ticket list with universal search, 9-field filter panel, quick chips, multi-select banner, bottom nav, FAB, bottom sheet detail view
- **login.html** — Animated glassmorphism login card with Google button + username/password form
- **css/main.css** — Complete dark-mode design system: CSS variables, ticket cards, search bar, filter chips, stats grid, toast, bottom sheet, loading spinner, animations
- **css/login.css** — Login page styles with animated background orbs
- **css/components.css** — Admin grid, activity feed, filter panel, progress bar, sharing toggle, passenger list
- **js/api.js** — Fetch-based API client wrapping all `doPost` actions with token management
- **js/auth.js** — Auth session management with localStorage persistence
- **js/search.js** — Debounced search, server-side filter dispatch, ticket card renderer with XSS escaping
- **js/share.js** — Clipboard copy, WhatsApp deep link, PDF download, multi-select batch operations
- **js/app.js** — Tab navigation, dashboard renderer, admin action bindings, bottom sheet manager, toast system
- **service-worker.js** — Cache-first for static assets, network-first for HTML, offline fallback
- **manifest.json** — PWA manifest for Android homescreen installation

#### WhatsApp Message Format
Matches exact format specified:
```
📌 TICKET DETAILS
PNR: {PNR}
{TRAIN} -{TRAIN_NAME}
{FROM} ({FROM_CODE}) → {TO} ({TO_CODE})
{DATE} {TIME} | {CLASS}

👥 Passengers:
N. NAME (AGE/Gender) - STATUS/COACH/SEAT/BERTH

click below to download full ticket
{DRIVE_LINK}
```

---

## Roadmap

### [1.1.0] — Planned
- [ ] Dark/light mode toggle
- [ ] Export to Excel/CSV
- [ ] Push notifications for upcoming journeys
- [ ] QR code for ticket sharing
- [ ] Bulk delete from UI
- [ ] Offline ticket detail caching
- [ ] Multi-language support (Hindi)

### [1.2.0] — Planned
- [ ] clasp auto-deploy workflow
- [ ] GitHub Actions CI
- [ ] Automatic log pruning (based on `LOG_RETENTION_DAYS`)
- [ ] PDF preview inline in PWA
