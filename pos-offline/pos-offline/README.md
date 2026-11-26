# 🏪 Wazeer El-Helw - POS Offline System
## Hafez ERP · Wazeer El-Helw Confectionery

Comprehensive, standalone Offline-First Point of Sale system. Designed to run seamlessly in branch terminals without active internet connectivity, with local IndexedDB storage, high-speed local HTTP serving, automated cashier Excel shift reports, and one-click desktop configuration.

---

## 📁 Clean Structure of `pos-offline/`

```text
pos-offline/
├── SETUP-POS.bat               # 1-Click setup: creates desktop icon & cashier shift folder
├── START-POS-OFFLINE.bat       # Production launcher: runs local HTTP server & kiosk browser
├── server.ps1                  # High-speed, zero-dependency background HTTP server
├── create-desktop-shortcut.ps1 # Bulletproof desktop shortcut and folder creator
├── index.html                  # Official POS cashier terminal application
├── real-products.json          # Master 2026 confectionery catalog (244 items)
├── wazeer-brand-pos.ico        # Official Wazeer El-Helw desktop icon
├── wazeer-logo.png             # Official brand logo
│
├── index.ts                    # Central entry point for ERP integration
├── data/                       # Initial data structures
├── db/                         # IndexedDB native storage layer & seeds
├── engine/                     # Business logic, hardware ESC/POS bridge & network monitor
├── products/                   # Local product image assets
├── sw/                         # Service Worker for offline asset caching
└── ui/                         # React UI components (OfflinePosView, Banner, Modal)
```

---

## 🚀 1-Click Branch Setup

To configure any cashier machine:
1. Double-click `SETUP-POS.bat`.
2. It automatically creates:
   - **`Wazeer-POS-Offline`**: Desktop shortcut for the POS terminal.
   - **`Wazeer-Cashier-Shift-Invoices`**: Dedicated folder on Desktop for shift Excel exports.
   - **`C:\Hafez_POS_Profile`**: Isolated user data profile ensuring cashier session data is never wiped.
3. Launch the POS anytime by double-clicking the `Wazeer-POS-Offline` desktop icon.

---

**Lead Architect:** Eng. Hafez Rahim  
**Wazeer El-Helw Confectionery**
