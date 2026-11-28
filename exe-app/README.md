# LUMIERE SOFT Ecom — Windows 10/11 Desktop EXE Application

Ready-to-run Windows desktop application (`LumiereSoftEcom.exe`) with embedded frontend (`//go:embed web`).

## Run on Windows 10 / 11

Double-click `LumiereSoftEcom.exe`. It starts a local server (`127.0.0.1:8766`) and opens your browser automatically.

## Excel & Cloud Backup Features

- **Automatic Excel Saving**: Every change automatically updates `LumiereSoftEcom.xlsx` (alongside `data.json`) in your data folder (default: `Documents\LumiereSoftEcom`).
- **Cloud Backup Location**: Go to **Settings -> Data & backup** to select **Box Drive**, **Google Drive**, **OneDrive**, **Dropbox**, or any custom folder via the Windows folder browser.
  - Both `LumiereSoftEcom.xlsx` and daily/manual `.json` backups are automatically copied to `<SelectedFolder>\LumiereSoftEcom-Backups\`.
  - Restoring from **Restore a backup** supports both local and cloud-synced backups.

## Rebuild EXE After Edits

```cmd
cd D:\ecom\exe-app
build.bat
```
