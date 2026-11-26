# 🚂 Railway Ticket Manager

**A complete Google Sheets + Google Apps Script + Mobile PWA system for managing IRCTC railway tickets.**

[![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Google%20Apps%20Script-orange.svg)](https://script.google.com)

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🔄 **Auto Scan** | Scans Google Drive every 5 min during Tatkal window (08:45–11:30), every 30 min off-peak |
| 📄 **Smart Parser** | Extracts 19 fields from IRCTC PDF tickets — multi-layout support |
| 🔍 **Universal Search** | Search by PNR, name, train, station, date, class, coach |
| 💬 **WhatsApp Share** | One-tap formatted message sharing for single or multiple tickets |
| 📱 **Mobile PWA** | Install on Android homescreen — works offline |
| 🌐 **Sharing Toggle** | Make all PDFs public/private with one click |
| 🔧 **Admin Panel** | Repair, reparse, validate, backup/restore |
| 🔒 **Dual Auth** | Google Login or Username/Password |

---

## 📦 Project Structure

```
src/
├── backend/                    ← Google Apps Script (.gs files)
│   ├── Code.gs                 ← Main entry (menu, doGet, doPost API)
│   ├── Scanner.gs              ← Drive folder scanner
│   ├── Parser.gs               ← PDF text parser (multi-layout)
│   ├── OCR.gs                  ← OCR fallback
│   ├── Drive.gs                ← Drive utilities & sharing
│   ├── Sheet.gs                ← Sheets CRUD
│   ├── Sharing.gs              ← Public/private sharing toggle
│   ├── Login.gs                ← Authentication
│   ├── Search.gs               ← Search & filter engine
│   ├── Message.gs              ← WhatsApp message generator
│   ├── Dashboard.gs            ← Dashboard data provider
│   ├── Repair.gs               ← Admin repair tools
│   ├── Validation.gs           ← Data validation
│   ├── Backup.gs               ← Settings backup/restore
│   ├── Utilities.gs            ← Shared helpers & constants
│   └── Triggers.gs             ← Time-based trigger management
└── frontend/                   ← PWA web app
    ├── index.html              ← Main app page
    ├── login.html              ← Login page
    ├── manifest.json           ← PWA manifest
    ├── service-worker.js       ← Offline caching
    ├── css/
    │   ├── main.css            ← Design system (dark mode)
    │   ├── login.css           ← Login page styles
    │   └── components.css      ← Admin & dashboard components
    ├── js/
    │   ├── app.js              ← App bootstrap & navigation
    │   ├── api.js              ← API client (fetch wrapper)
    │   ├── auth.js             ← Auth session management
    │   ├── search.js           ← Search & ticket renderer
    │   ├── share.js            ← Share/copy/download actions
    │   └── sw-register.js      ← Service worker registration
    └── icons/                  ← PWA icons
```

---

## 🚀 Quick Setup

**See [INSTALLATION.md](INSTALLATION.md) for the full step-by-step guide.**

1. Create a Google Sheet
2. Paste all `.gs` files into Apps Script
3. Enable Drive API v2 Advanced Service
4. Configure Settings sheet (Drive Folder ID, etc.)
5. Deploy as Web App
6. Set up triggers via menu → ⚙️ Setup → Setup Triggers
7. Open the web app on mobile and install as PWA

---

## 💬 WhatsApp Message Format

```
📌 TICKET DETAILS

PNR: 8939333300
12931 -ADI DOUBLE DECKR C
MUMBAI CENTRAL (MMCT) → VALSAD (-)
24-07-2026 14:30:00 | CC

👥 Passengers:
1. SANDEEP SHISHODI (52/Male) - CNF/C10L/21/WINDOW
2. SUSHMA SHISHODIA (49/Female) - CNF/C10L/22/AS

click below to download full ticket
https://drive.google.com/file/d/.../view?usp=sharing
```

---

## 📋 Google Sheet Structure

| Sheet | Purpose |
|-------|---------|
| **Tickets** | Main data — 22 columns, 1 row per ticket |
| **Settings** | Key-value configuration (no hardcoded values) |
| **Activity Log** | All scan/action history |
| **Error Log** | Parser failures and errors |

---

## 🛠️ Admin Menu

Access via `🚂 Railway Manager` menu in Google Sheets:

- **🔄 Scan Now** — Manual Drive scan
- **⚙️ Setup** — Init sheets, triggers, status
- **🌐 Sharing** — Enable/disable public PDF links
- **🔧 Admin** — Repair DB, reparse, parser test, duplicates, delete by date
- **💾 Backup** — Export/restore Settings, version check

---

## 📱 PWA Features

- **Installable** on Android Chrome (Add to Home Screen)
- **Offline** — Previously loaded tickets available without internet
- **Dark mode** — Default Material-inspired dark theme
- **Touch-friendly** — Large buttons, swipe-ready bottom sheet

---

## 📄 License

MIT License — See [LICENSE](LICENSE)

---

## 📝 Changelog

See [CHANGELOG.md](CHANGELOG.md)
