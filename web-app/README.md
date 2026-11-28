# LUMIERE SOFT Ecom — InfinityFree Web Application

PHP + MySQL (with built-in `htdocs/data/` fallback) web application designed specifically for **InfinityFree** hosting, sharing the exact same UI and features as `D:\ecom\exe-app`.

## Folder Structure

Upload **everything inside** `D:\ecom\web-app\htdocs\` directly into your InfinityFree `/htdocs/` folder (using File Manager or FileZilla FTP):

- `htdocs/index.html`, `style.css`, `*.js` — Frontend UI (identical to `exe-app/web/`)
- `htdocs/api.php` — PHP REST API (`/api/*`)
- `htdocs/lib/store.php` — Business logic (orders, stock, bundles, COD, returns, users, settings)
- `htdocs/lib/storage.php` — MySQL + `data/` JSON storage adapter
- `htdocs/lib/xlsx.php` — Pure PHP `.xlsx` Excel generator (`ZipArchive`)
- `htdocs/config.php` — InfinityFree MySQL & storage settings
- `htdocs/schema.sql` — MySQL tables (also auto-created on first run)
- `htdocs/.htaccess` — Routes `/api/*` to `api.php` and protects `config.php`, `lib/`, `data/`

## Setup on InfinityFree

1. **Upload files**: Upload the contents of `D:\ecom\web-app\htdocs\` into InfinityFree `/htdocs/`.
2. **Recommended — Connect MySQL**:
   - In InfinityFree VistaPanel / Client Area, create a MySQL database.
   - Edit `htdocs/config.php` and fill in `db_host` (e.g. `sqlXXX.infinityfree.com`), `db_name`, `db_user`, `db_pass`.
   - Tables (`lse_store`, `lse_backups`, `lse_sessions`, `lse_login_fails`) are created automatically on first load.
3. **Or Folder Storage (`file` mode)**:
   - If `db_host`/`db_name` are left empty in `config.php`, it stores `data.json`, `LumiereSoftEcom.xlsx`, and `backups/` inside `htdocs/data/` (blocked from public web access via `.htaccess`).
   - Note: For production on InfinityFree, MySQL (`db_host` filled) is recommended for reliability.
4. Open your InfinityFree URL in the browser and create your Owner/Admin account.

## Keeping Both Apps in Sync (Future Development)

- Frontend files (`index.html`, `style.css`, `boot.js`, `core.js`, `orders.js`, `catalog.js`, `ops.js`, `print.js`, `settings.js`, `i18n.js`) are identical between `exe-app/web/` and `web-app/htdocs/`.
- Backend endpoints and JSON models match 1-to-1 between `exe-app/*.go` and `web-app/htdocs/api.php` + `lib/*.php`.
