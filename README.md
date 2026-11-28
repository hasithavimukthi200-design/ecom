# LUMIERE SOFT Ecom

Full E-Commerce, Inventory, Procurement & Invoicing System with two parallel targets sharing a synced UI:

## Projects

1. **[exe-app/](exe-app/README.md)** — **Windows 10/11 Desktop Application (Go + Embedded Web UI)**
   - Builds to `LumiereSoftEcom.exe` via `exe-app/build.bat`
   - Automatic `.xlsx` Excel workbook saving (`LumiereSoftEcom.xlsx`)
   - Cloud backup folder integration (**Google Drive**, **Box Drive**, **OneDrive**, **Dropbox**, or custom folder)

2. **[web-app/](web-app/README.md)** — **InfinityFree Web Application (PHP 8 + MySQL / Folder Storage)**
   - Upload contents of `web-app/htdocs/` to InfinityFree `/htdocs/`
   - Supports InfinityFree MySQL (`config.php` + auto-created `schema.sql`) and protected `htdocs/data/` storage

## Core Flow

- **Procurement**: Low Stock Alerts → Purchase Orders (`PO-`) → Goods Received Notes (`GRN-`) → Supplier Payables
- **Inventory**: Multi-location Warehouses & Shops, Transfers, Adjustments, Movement Audit Log, Bundles
- **POS & Orders**: Visual POS Order Terminal, Barcode/SKU scan, Customer Lookup & Blacklist, Promo Codes, Loyalty Points
- **Fulfillment & Invoicing**: Order Pipeline (`New` → `Confirmed` → `Packed` + Shipping Label → `Shipped` + Tracking → `Delivered` → `INV-` Invoice), COD Settlement, Returns & Disputes, WhatsApp Status Updates (EN / සිංහල), 15-Sheet Excel Export
