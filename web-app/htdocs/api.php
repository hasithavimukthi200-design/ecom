<?php
declare(strict_types=1);

$cfg = require __DIR__ . '/config.php';
date_default_timezone_set((string)($cfg['timezone'] ?? 'Asia/Colombo'));

require_once __DIR__ . '/lib/xlsx.php';
require_once __DIR__ . '/lib/store.php';
require_once __DIR__ . '/lib/social.php';
require_once __DIR__ . '/lib/storage.php';

function jsonOut(int $code, $data): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function readJsonBody(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $in = json_decode($raw, true);
    if (!is_array($in)) {
        throw bad('Invalid request JSON');
    }
    return $in;
}

function setSidCookie(string $tok): void {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || strcasecmp((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''), 'https') === 0;
    setcookie('sid', $tok, [
        'expires' => 0,
        'path' => '/',
        'httponly' => true,
        'secure' => $https,
        'samesite' => 'Lax',
    ]);
}

function resolveRoute(): string {
    $uri = (string)($_SERVER['REQUEST_URI'] ?? '/');
    $path = parse_url($uri, PHP_URL_PATH) ?: '/';
    $scriptDir = rtrim(str_replace('\\', '/', dirname((string)($_SERVER['SCRIPT_NAME'] ?? ''))), '/');
    if ($scriptDir !== '' && $scriptDir !== '/' && str_starts_with($path, $scriptDir)) {
        $path = substr($path, strlen($scriptDir));
    }
    if (str_starts_with($path, '/api.php')) {
        $path = substr($path, 8);
    }
    return '/' . ltrim($path, '/');
}

try {
    $storage = new Storage($cfg);
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    $path = resolveRoute();

    if ($method === 'GET' && $path === '/healthz') {
        jsonOut(200, ['ok' => true, 'app' => LSE_APP_NAME, 'version' => LSE_APP_VERSION, 'storage' => $storage->mode()]);
    }

    if ($method === 'GET' && $path === '/api/boot') {
        $res = $storage->runLocked(false, function (array $d): array {
            return [
                'needSetup' => count($d['users']) === 0,
                'name' => LSE_APP_NAME,
                'version' => LSE_APP_VERSION,
                'business' => $d['settings']['businessName'],
                'logo' => $d['settings']['logo'],
                'lang' => $d['settings']['defaultLang'],
            ];
        });
        jsonOut(200, $res);
    }

    if ($method === 'POST' && $path === '/api/setup') {
        $in = readJsonBody();
        $res = $storage->runLocked(true, function (array &$d) use ($in, $storage): array {
            if (count($d['users']) > 0) {
                throw bad('Already set up', 403);
            }
            $login = trim((string)($in['login'] ?? ''));
            $pw = (string)($in['password'] ?? '');
            if ($login === '' || strlen($pw) < 4) {
                throw bad('Enter a username and a password (4+ characters)');
            }
            $salt = lseRandHex(8);
            $u = [
                'id' => nextID($d, 'user'),
                'name' => lseFirstNonEmpty((string)($in['name'] ?? ''), $login),
                'login' => $login,
                'role' => 'admin',
                'salt' => $salt,
                'hash' => lseHashPw($pw, $salt),
                'active' => true,
                'lang' => $d['settings']['defaultLang'] ?? 'en',
                'created' => lseNowStr(),
            ];
            $d['users'][] = $u;
            $biz = trim((string)($in['business'] ?? ''));
            if ($biz !== '') {
                $d['settings']['businessName'] = $biz;
            }
            $tok = lseRandHex(24);
            $storage->saveSession($tok, (int)$u['id'], time() + 43200);
            setSidCookie($tok);
            return ['ok' => true];
        });
        jsonOut(200, $res);
    }

    if ($method === 'POST' && $path === '/api/login') {
        $in = readJsonBody();
        $login = trim((string)($in['login'] ?? ''));
        $pw = (string)($in['password'] ?? '');
        $key = strtolower($login);
        if ($storage->loginFailCount($key) >= 5) {
            sleep(2);
        }
        $uid = $storage->runLocked(false, function (array $d) use ($login, $pw): ?int {
            foreach ($d['users'] as $u) {
                if (strcasecmp((string)$u['login'], $login) === 0 && !empty($u['active'])) {
                    $calc = lseHashPw($pw, (string)$u['salt']);
                    if (hash_equals((string)$u['hash'], $calc)) {
                        return (int)$u['id'];
                    }
                    break;
                }
            }
            return null;
        });
        if ($uid === null) {
            $storage->recordLogin($key, false);
            jsonOut(401, ['error' => 'Wrong username or password']);
        }
        $storage->recordLogin($key, true);
        $tok = lseRandHex(24);
        $storage->saveSession($tok, $uid, time() + 43200);
        setSidCookie($tok);
        jsonOut(200, ['ok' => true]);
    }

    if ($method === 'POST' && $path === '/api/logout') {
        $tok = (string)($_COOKIE['sid'] ?? '');
        if ($tok !== '') {
            $storage->deleteSession($tok);
        }
        jsonOut(200, ['ok' => true]);
    }

    // Public social webhook & desktop bridge feed endpoints
    if ($path === '/api/webhook/social') {
        if ($method === 'GET') {
            $mode = (string)($_GET['hub_mode'] ?? $_GET['hub.mode'] ?? '');
            $tok = (string)($_GET['hub_verify_token'] ?? $_GET['hub.verify_token'] ?? '');
            $chal = (string)($_GET['hub_challenge'] ?? $_GET['hub.challenge'] ?? '');
            $verify = $storage->runLocked(false, fn(array $d) => (string)($d['settings']['social']['verifyToken'] ?? ''));
            if ($mode === 'subscribe' && $verify !== '' && hash_equals($verify, $tok)) {
                http_response_code(200);
                echo $chal;
                exit;
            }
            jsonOut(403, ['error' => 'Verification failed']);
        }
        if ($method === 'POST') {
            $tok = lseFirstNonEmpty((string)($_GET['token'] ?? ''), (string)($_SERVER['HTTP_X_WEBHOOK_SECRET'] ?? ''));
            $okTok = $storage->runLocked(false, function (array $d) use ($tok): bool {
                $s1 = (string)($d['settings']['social']['webhookSecret'] ?? '');
                $s2 = (string)($d['settings']['social']['verifyToken'] ?? '');
                return $tok !== '' && (($s1 !== '' && hash_equals($s1, $tok)) || ($s2 !== '' && hash_equals($s2, $tok)));
            });
            if (!$okTok) {
                jsonOut(401, ['error' => 'Invalid webhook token']);
            }
            $in = readJsonBody();
            $events = lseExtractWebhookEvents($in);
            if (count($events) === 0) {
                jsonOut(200, ['ok' => true, 'inbox' => 0, 'orders' => 0]);
            }
            $res = $storage->runLocked(true, fn(array &$d) => lseIngestSocialEvents($d, $events));
            jsonOut(200, ['ok' => true] + $res);
        }
    }

    if ($method === 'GET' && $path === '/api/social/feed') {
        $tok = lseFirstNonEmpty((string)($_GET['token'] ?? ''), (string)($_SERVER['HTTP_X_WEBHOOK_SECRET'] ?? ''));
        $afterId = (int)($_GET['afterId'] ?? 0);
        $items = $storage->runLocked(false, function (array $d) use ($tok, $afterId): array {
            $sec = (string)($d['settings']['social']['webhookSecret'] ?? '');
            if ($sec === '' || $tok === '' || !hash_equals($sec, $tok)) {
                throw bad('Invalid token', 401);
            }
            $out = [];
            foreach ($d['socialInbox'] ?? [] as $it) {
                if ((int)($it['id'] ?? 0) > $afterId) {
                    $out[] = $it;
                }
            }
            return $out;
        });
        jsonOut(200, ['items' => $items]);
    }

    // Authenticated endpoints
    $tok = (string)($_COOKIE['sid'] ?? '');
    $uid = $tok !== '' ? $storage->getSession($tok) : null;
    if ($uid === null) {
        jsonOut(401, ['error' => 'Please sign in']);
    }

    $withAuth = function (string $rolePerm, bool $mutate, callable $fn) use ($storage, $uid, $path) {
        return $storage->runLocked($mutate, function (array &$d) use ($rolePerm, $mutate, $uid, $fn, $path) {
            $userIdx = null;
            foreach ($d['users'] as $i => $x) {
                if ((int)$x['id'] === $uid) {
                    $userIdx = $i;
                    break;
                }
            }
            if ($userIdx === null || empty($d['users'][$userIdx]['active'])) {
                throw bad('Please sign in', 401);
            }
            $user = $d['users'][$userIdx];
            if (!lseUserCan($user, $rolePerm)) {
                throw bad('You do not have permission to do this', 403);
            }
            $res = $fn($d, $userIdx);
            if ($mutate) {
                if (!isset($d['audit']) || !is_array($d['audit'])) {
                    $d['audit'] = [];
                }
                $act = ltrim(preg_replace('#^/api/#', '', $path), '/');
                $d['audit'][] = [
                    'at' => lseNowStr(),
                    'user' => (string)($user['name'] ?? $user['login'] ?? 'user'),
                    'action' => $act,
                ];
                if (count($d['audit']) > 4000) {
                    $d['audit'] = array_slice($d['audit'], -3000);
                }
            }
            return $res;
        });
    };

    $routeKey = $method . ' ' . $path;
    switch ($routeKey) {
        case 'GET /api/state':
            $res = $withAuth('', false, fn(array &$d, int $ui) => buildAppState($d, $d['users'][$ui], $storage));
            jsonOut(200, $res);

        case 'POST /api/password':
            $in = readJsonBody();
            $withAuth('', true, function (array &$d, int $ui) use ($in): array {
                $u = &$d['users'][$ui];
                if (!hash_equals((string)$u['hash'], lseHashPw((string)($in['old'] ?? ''), (string)$u['salt']))) {
                    throw bad('Current password is wrong');
                }
                $newPw = (string)($in['new'] ?? '');
                if (strlen($newPw) < 4) {
                    throw bad('New password must be at least 4 characters');
                }
                $u['salt'] = lseRandHex(8);
                $u['hash'] = lseHashPw($newPw, $u['salt']);
                return ['ok' => true];
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/lang':
            $in = readJsonBody();
            $withAuth('', true, function (array &$d, int $ui) use ($in): array {
                $lang = (string)($in['lang'] ?? '');
                if (!in_array($lang, ['en', 'si', 'ta'], true)) {
                    throw bad('Unknown language');
                }
                $d['users'][$ui]['lang'] = $lang;
                return ['ok' => true];
            });
            jsonOut(200, ['ok' => true]);

        // Products & Stock
        case 'POST /api/products':
            $in = readJsonBody();
            jsonOut(200, $withAuth('stock', true, fn(array &$d) => handleSaveProduct($d, $in)));

        case 'POST /api/products/import':
            $in = readJsonBody();
            jsonOut(200, $withAuth('stock', true, fn(array &$d, int $ui) => handleImportProducts($d, $in, $d['users'][$ui])));

        case 'GET /api/products/template.xlsx':
            $bytes = $withAuth('stock', false, fn() => buildProductsTemplateXlsx());
            header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            header('Content-Disposition: attachment; filename="products-import-template.xlsx"');
            header('Content-Length: ' . strlen($bytes));
            echo $bytes;
            exit;

        case 'POST /api/xlsx/parse':
            $in = readJsonBody();
            $res = $withAuth('', false, function () use ($in): array {
                $b64 = trim((string)($in['data'] ?? ''));
                if (str_contains($b64, ',')) {
                    $b64 = substr($b64, strpos($b64, ',') + 1);
                }
                $raw = base64_decode($b64, true);
                if ($raw === false || $raw === '') {
                    throw bad('Invalid file data');
                }
                return parseXlsxSheets($raw);
            });
            jsonOut(200, $res);

        case 'POST /api/products/delete':
            $in = readJsonBody();
            jsonOut(200, $withAuth('stock', true, fn(array &$d) => handleDeleteProduct($d, $in)));

        case 'POST /api/stock/in':
            $in = readJsonBody();
            jsonOut(200, $withAuth('buy', true, fn(array &$d, int $ui) => handleStockIn($d, $in, $d['users'][$ui])));

        case 'POST /api/grn/void':
            $in = readJsonBody();
            jsonOut(200, $withAuth('buy', true, fn(array &$d, int $ui) => handleVoidGRN($d, $in, $d['users'][$ui])));

        case 'POST /api/stock/adjust':
            $in = readJsonBody();
            $withAuth('stock', true, function (array &$d, int $ui) use ($in): void {
                handleStockAdjust($d, $in, $d['users'][$ui]);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/stock/transfer':
            $in = readJsonBody();
            $withAuth('stock', true, function (array &$d, int $ui) use ($in): void {
                handleStockTransfer($d, $in, $d['users'][$ui]);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/locations':
            $in = readJsonBody();
            $withAuth('stock', true, function (array &$d) use ($in): void {
                handleSaveLocation($d, $in);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/suppliers':
            $in = readJsonBody();
            $res = $withAuth('buy', true, fn(array &$d) => handleSaveSupplier($d, $in));
            jsonOut(200, $res ?? ['ok' => true]);

        // Customers
        case 'POST /api/customers':
            $in = readJsonBody();
            jsonOut(200, $withAuth('customers', true, fn(array &$d, int $ui) => handleSaveCustomer($d, $in, $d['users'][$ui])));

        case 'POST /api/customers/delete':
            $in = readJsonBody();
            $withAuth('delete', true, function (array &$d) use ($in): void {
                handleDeleteCustomer($d, $in);
            });
            jsonOut(200, ['ok' => true]);

        // Orders
        case 'POST /api/orders':
            $in = readJsonBody();
            jsonOut(200, $withAuth('orders', true, fn(array &$d, int $ui) => handleSaveOrder($d, $in, $d['users'][$ui])));

        case 'POST /api/orders/status':
            $in = readJsonBody();
            $withAuth('orders', true, function (array &$d, int $ui) use ($in): void {
                handleOrderStatus($d, $in, $d['users'][$ui]);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/orders/payment':
            $in = readJsonBody();
            $withAuth('orders', true, function (array &$d, int $ui) use ($in): void {
                handleOrderPayment($d, $in, $d['users'][$ui]);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/orders/delete':
            $in = readJsonBody();
            $withAuth('delete', true, function (array &$d, int $ui) use ($in): void {
                handleDeleteOrder($d, $in, $d['users'][$ui]);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/orders/import':
            $in = readJsonBody();
            jsonOut(200, $withAuth('orders', true, fn(array &$d, int $ui) => handleImportOrders($d, $in, $d['users'][$ui])));

        case 'POST /api/returns':
            $in = readJsonBody();
            $withAuth('orders', true, function (array &$d, int $ui) use ($in): void {
                handleSaveReturn($d, $in, $d['users'][$ui]);
            });
            jsonOut(200, ['ok' => true]);

        // Purchasing & Accounts
        case 'POST /api/po':
            $in = readJsonBody();
            jsonOut(200, $withAuth('buy', true, fn(array &$d, int $ui) => handleSavePO($d, $in, $d['users'][$ui])));

        case 'POST /api/po/status':
            $in = readJsonBody();
            $withAuth('buy', true, function (array &$d) use ($in): void {
                handlePOStatus($d, $in);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/po/delete':
            $in = readJsonBody();
            $withAuth('buy', true, function (array &$d) use ($in): void {
                handleDeletePO($d, $in);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/preturns':
            $in = readJsonBody();
            jsonOut(200, $withAuth('buy', true, fn(array &$d, int $ui) => handleSavePurchaseReturn($d, $in, $d['users'][$ui])));

        case 'POST /api/suppay':
            $in = readJsonBody();
            jsonOut(200, $withAuth('money', true, fn(array &$d, int $ui) => handleSaveSupplierPayment($d, $in, $d['users'][$ui])));

        case 'POST /api/suppay/delete':
            $in = readJsonBody();
            jsonOut(200, $withAuth('money', true, fn(array &$d) => handleDeleteSupplierPayment($d, $in)));

        case 'POST /api/expenses':
            $in = readJsonBody();
            jsonOut(200, $withAuth('money', true, fn(array &$d, int $ui) => handleSaveExpense($d, $in, $d['users'][$ui])));

        case 'POST /api/expenses/delete':
            $in = readJsonBody();
            $withAuth('money', true, function (array &$d) use ($in): void {
                removeByID($d['expenses'], (int)($in['id'] ?? 0));
            });
            jsonOut(200, ['ok' => true]);

        // Stock Takes
        case 'POST /api/takes':
            $in = readJsonBody();
            jsonOut(200, $withAuth('stock', true, fn(array &$d, int $ui) => handleNewTake($d, $in, $d['users'][$ui])));

        case 'POST /api/takes/save':
            $in = readJsonBody();
            jsonOut(200, $withAuth('stock', true, fn(array &$d) => handleSaveTake($d, $in)));

        case 'POST /api/takes/post':
            $in = readJsonBody();
            jsonOut(200, $withAuth('stock', true, fn(array &$d, int $ui) => handlePostTake($d, $in, $d['users'][$ui])));

        case 'POST /api/takes/delete':
            $in = readJsonBody();
            jsonOut(200, $withAuth('stock', true, fn(array &$d) => handleDeleteTake($d, $in)));

        // Couriers & COD
        case 'POST /api/couriers':
            $in = readJsonBody();
            $res = $withAuth('stock', true, fn(array &$d) => handleSaveCourier($d, $in));
            jsonOut(200, $res ?? ['ok' => true]);

        case 'POST /api/remit':
            $in = readJsonBody();
            $withAuth('money', true, function (array &$d, int $ui) use ($in): void {
                handleSaveRemit($d, $in, $d['users'][$ui]);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/remit/delete':
            $in = readJsonBody();
            $withAuth('money', true, function (array &$d) use ($in): void {
                handleDeleteRemit($d, $in);
            });
            jsonOut(200, ['ok' => true]);

        // Marketing & Codes
        case 'POST /api/ads':
            $in = readJsonBody();
            $withAuth('money', true, function (array &$d) use ($in): void {
                handleSaveAd($d, $in);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/ads/delete':
            $in = readJsonBody();
            $withAuth('money', true, function (array &$d) use ($in): void {
                removeByID($d['ads'], (int)($in['id'] ?? 0));
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/codes':
            $in = readJsonBody();
            $withAuth('money', true, function (array &$d) use ($in): void {
                handleSaveCode($d, $in);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/codes/delete':
            $in = readJsonBody();
            $withAuth('money', true, function (array &$d) use ($in): void {
                removeByID($d['codes'], (int)($in['id'] ?? 0));
            });
            jsonOut(200, ['ok' => true]);

        // Promotions & Social Inbox
        case 'POST /api/promotions/toggle':
            $in = readJsonBody();
            jsonOut(200, $withAuth('money', true, fn(array &$d) => handleTogglePromotion($d, $in)));

        case 'POST /api/promotions':
            $in = readJsonBody();
            jsonOut(200, $withAuth('money', true, fn(array &$d) => handleSavePromotion($d, $in)));

        case 'POST /api/promotions/delete':
            $in = readJsonBody();
            $withAuth('money', true, function (array &$d) use ($in): void {
                removeByID($d['promotions'], (int)($in['id'] ?? 0));
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/social/test':
            $in = readJsonBody();
            if (trim((string)($in['message'] ?? '')) === '' && empty($in['items'])) {
                throw bad('Enter a sample message to test');
            }
            $in['externalId'] = 'test-' . uniqid();
            jsonOut(200, $withAuth('social', true, fn(array &$d) => lseIngestSocialEvents($d, [$in])));

        case 'POST /api/social/sync':
            $sc = $withAuth('social', false, fn(array $d) => $d['settings']['social'] ?? []);
            $events = [];
            $errs = [];
            if (!empty($sc['fbPageId']) && !empty($sc['fbToken'])) {
                try {
                    $events = array_merge($events, lseFetchMetaConversations('facebook', trim((string)$sc['fbPageId']), trim((string)$sc['fbToken'])));
                } catch (Throwable $e) {
                    $errs[] = 'Facebook: ' . $e->getMessage();
                }
            }
            if (!empty($sc['igUserId']) && !empty($sc['igToken'])) {
                try {
                    $events = array_merge($events, lseFetchMetaConversations('instagram', trim((string)$sc['igUserId']), trim((string)$sc['igToken'])));
                } catch (Throwable $e) {
                    $errs[] = 'Instagram: ' . $e->getMessage();
                }
            }
            $res = ['inbox' => 0, 'orders' => 0];
            if (count($events) > 0) {
                $res = $storage->runLocked(true, fn(array &$d) => lseIngestSocialEvents($d, $events));
            }
            jsonOut(200, $res + ['errors' => $errs]);

        case 'POST /api/social/status':
            $in = readJsonBody();
            $withAuth('social', true, function (array &$d) use ($in): void {
                $id = (int)($in['id'] ?? 0);
                $st = (string)($in['status'] ?? '');
                foreach ($d['socialInbox'] as &$it) {
                    if ((int)$it['id'] === $id) {
                        if (in_array($st, ['new', 'ignored', 'converted'], true)) {
                            $it['status'] = $st;
                        }
                        return;
                    }
                }
                throw bad('Inbox item not found');
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/social/delete':
            $in = readJsonBody();
            $withAuth('delete', true, function (array &$d) use ($in): void {
                removeByID($d['socialInbox'], (int)($in['id'] ?? 0));
            });
            jsonOut(200, ['ok' => true]);

        // Settings & Backups
        case 'POST /api/settings':
            $in = readJsonBody();
            $withAuth('settings', true, function (array &$d) use ($in): void {
                handleSaveSettings($d, $in);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/users':
            $in = readJsonBody();
            $withAuth('admin', true, function (array &$d) use ($in): void {
                handleSaveUser($d, $in);
            });
            jsonOut(200, ['ok' => true]);

        case 'POST /api/backup':
            $name = $withAuth('admin', false, function (array $d) use ($storage): string {
                $name = 'manual-' . date('Y-m-d_His') . '.json';
                $storage->saveBackup($name, $d);
                return $name;
            });
            jsonOut(200, ['name' => $name]);

        case 'GET /api/backups':
            $list = $withAuth('admin', false, fn() => $storage->listBackups());
            jsonOut(200, $list);

        case 'POST /api/restore':
            $in = readJsonBody();
            $withAuth('admin', true, function (array &$d) use ($in, $storage): void {
                $bak = $storage->readBackup((string)($in['name'] ?? ''));
                if ($bak === null || empty($bak['users'])) {
                    throw bad('Backup not found or invalid');
                }
                $storage->saveBackup('before-restore-' . date('Y-m-d_His') . '.json', $d);
                $d = normalizeData($bak);
                $storage->clearSessions();
            });
            jsonOut(200, ['ok' => true]);

        case 'GET /api/export.xlsx':
            $bytes = $withAuth('money', false, fn(array $d) => buildWorkbookBytes($d));
            header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
            header('Content-Disposition: attachment; filename="LumiereSoftEcom-' . lseToday() . '.xlsx"');
            header('Content-Length: ' . strlen($bytes));
            echo $bytes;
            exit;

        default:
            jsonOut(404, ['error' => 'Not found']);
    }
} catch (ApiError $e) {
    jsonOut($e->statusCode, ['error' => $e->getMessage()]);
} catch (Throwable $e) {
    jsonOut(500, ['error' => 'Server error: ' . $e->getMessage()]);
}
