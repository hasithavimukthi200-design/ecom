<?php
declare(strict_types=1);

class Storage {
    private string $mode; // 'mysql' | 'file'
    private ?PDO $pdo = null;
    private string $dataDir;
    /** @var resource|null */
    private $lockFp = null;

    public function __construct(array $cfg) {
        $reqMode = strtolower((string)($cfg['storage'] ?? 'auto'));
        $hasDb = trim((string)($cfg['db_host'] ?? '')) !== '' && trim((string)($cfg['db_name'] ?? '')) !== '';
        if ($reqMode === 'mysql' || ($reqMode === 'auto' && $hasDb)) {
            $this->mode = 'mysql';
            $dsn = sprintf(
                'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
                $cfg['db_host'],
                $cfg['db_port'] ?: '3306',
                $cfg['db_name']
            );
            $this->pdo = new PDO($dsn, (string)$cfg['db_user'], (string)$cfg['db_pass'], [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            ]);
            $this->ensureSchema();
        } else {
            $this->mode = 'file';
        }
        $this->dataDir = rtrim((string)($cfg['data_dir'] ?? (__DIR__ . '/../data')), '/\\');
        if ($this->mode === 'file') {
            if (!is_dir($this->dataDir)) {
                @mkdir($this->dataDir, 0755, true);
            }
            if (!is_dir($this->dataDir . '/backups')) {
                @mkdir($this->dataDir . '/backups', 0755, true);
            }
            if (!is_dir($this->dataDir . '/sessions')) {
                @mkdir($this->dataDir . '/sessions', 0755, true);
            }
        }
    }

    public function mode(): string {
        return $this->mode;
    }

    public function dataDirLabel(): string {
        return $this->mode === 'mysql' ? 'MySQL Database (InfinityFree)' : $this->dataDir;
    }

    private function ensureSchema(): void {
        $sql = [
            "CREATE TABLE IF NOT EXISTS `lse_store` (
                `id` INT NOT NULL PRIMARY KEY,
                `data` LONGTEXT NOT NULL,
                `updated_at` DATETIME NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS `lse_backups` (
                `name` VARCHAR(120) NOT NULL PRIMARY KEY,
                `data` LONGTEXT NOT NULL,
                `size_bytes` INT NOT NULL DEFAULT 0,
                `created_at` DATETIME NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS `lse_sessions` (
                `token` VARCHAR(64) NOT NULL PRIMARY KEY,
                `user_id` INT NOT NULL,
                `expires_at` INT NOT NULL,
                INDEX `idx_exp` (`expires_at`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            "CREATE TABLE IF NOT EXISTS `lse_login_fails` (
                `login_key` VARCHAR(120) NOT NULL PRIMARY KEY,
                `fails` INT NOT NULL DEFAULT 0,
                `last_at` INT NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
        ];
        foreach ($sql as $q) {
            $this->pdo->exec($q);
        }
    }

    public function runLocked(bool $mutate, callable $fn) {
        if ($this->mode === 'mysql') {
            $this->pdo->beginTransaction();
            try {
                $stmt = $this->pdo->query('SELECT data FROM lse_store WHERE id = 1 FOR UPDATE');
                $row = $stmt->fetch();
                $d = $row ? json_decode((string)$row['data'], true) : defaultData();
                if (!is_array($d)) {
                    throw new RuntimeException('Stored data is damaged');
                }
                $d = normalizeData($d);
                $res = $fn($d);
                if ($mutate) {
                    $json = encodeDataJson($d);
                    $up = $this->pdo->prepare('INSERT INTO lse_store (id, data, updated_at) VALUES (1, ?, NOW()) ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = NOW()');
                    $up->execute([$json]);
                    $this->dailyBackupMysql($json);
                }
                $this->pdo->commit();
                return $res;
            } catch (Throwable $e) {
                if ($this->pdo->inTransaction()) {
                    $this->pdo->rollBack();
                }
                throw $e;
            }
        }

        // File mode with exclusive flock
        $lockPath = $this->dataDir . '/store.lock';
        $this->lockFp = fopen($lockPath, 'c+');
        if (!$this->lockFp || !flock($this->lockFp, LOCK_EX)) {
            throw new RuntimeException('Cannot lock data folder: ' . $this->dataDir);
        }
        try {
            $dataPath = $this->dataDir . '/data.json';
            $bakPath = $this->dataDir . '/data.json.bak';
            if (is_file($dataPath)) {
                $raw = file_get_contents($dataPath);
                $d = $raw !== false ? json_decode($raw, true) : null;
                if (!is_array($d) && is_file($bakPath)) {
                    $raw2 = file_get_contents($bakPath);
                    $d = $raw2 !== false ? json_decode($raw2, true) : null;
                }
                if (!is_array($d)) {
                    throw new RuntimeException('data.json is damaged');
                }
            } else {
                $d = defaultData();
            }
            $d = normalizeData($d);
            $res = $fn($d);
            if ($mutate) {
                $json = encodeDataJson($d);
                if (is_file($dataPath)) {
                    $old = @file_get_contents($dataPath);
                    if ($old !== false && strlen($old) > 0) {
                        @file_put_contents($bakPath, $old);
                    }
                }
                $tmp = $dataPath . '.tmp';
                if (file_put_contents($tmp, $json) === false || !@rename($tmp, $dataPath)) {
                    @unlink($tmp);
                    throw new RuntimeException('Could not save data.json');
                }
                $this->dailyBackupFile($json);
                // Keep a fresh Excel workbook inside data_dir if ZipArchive is available
                if (class_exists('ZipArchive')) {
                    try {
                        $xb = buildWorkbookBytes($d);
                        $xp = $this->dataDir . '/LumiereSoftEcom.xlsx';
                        $xtmp = $xp . '.tmp';
                        if (@file_put_contents($xtmp, $xb) !== false) {
                            if (!@rename($xtmp, $xp)) {
                                @unlink($xtmp);
                            }
                        }
                    } catch (Throwable $ignored) {
                    }
                }
            }
            return $res;
        } finally {
            flock($this->lockFp, LOCK_UN);
            fclose($this->lockFp);
            $this->lockFp = null;
        }
    }

    private function dailyBackupMysql(string $json): void {
        $name = 'auto-' . date('Y-m-d') . '.json';
        $st = $this->pdo->prepare('INSERT INTO lse_backups (name, data, size_bytes, created_at) VALUES (?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE data = VALUES(data), size_bytes = VALUES(size_bytes), created_at = NOW()');
        $st->execute([$name, $json, strlen($json)]);
        $rows = $this->pdo->query("SELECT name FROM lse_backups WHERE name LIKE 'auto-%' ORDER BY name ASC")->fetchAll(PDO::FETCH_COLUMN);
        while (count($rows) > 30) {
            $old = array_shift($rows);
            $del = $this->pdo->prepare('DELETE FROM lse_backups WHERE name = ?');
            $del->execute([$old]);
        }
    }

    private function dailyBackupFile(string $json): void {
        $dir = $this->dataDir . '/backups';
        @mkdir($dir, 0755, true);
        @file_put_contents($dir . '/auto-' . date('Y-m-d') . '.json', $json);
        $autos = glob($dir . '/auto-*.json') ?: [];
        sort($autos);
        while (count($autos) > 30) {
            @unlink(array_shift($autos));
        }
    }

    public function saveBackup(string $name, array $d): void {
        $json = encodeDataJson($d);
        if ($this->mode === 'mysql') {
            $st = $this->pdo->prepare('INSERT INTO lse_backups (name, data, size_bytes, created_at) VALUES (?, ?, ?, NOW()) ON DUPLICATE KEY UPDATE data = VALUES(data), size_bytes = VALUES(size_bytes), created_at = NOW()');
            $st->execute([$name, $json, strlen($json)]);
            return;
        }
        $dir = $this->dataDir . '/backups';
        @mkdir($dir, 0755, true);
        if (file_put_contents($dir . '/' . basename($name), $json) === false) {
            throw new RuntimeException('Could not write backup');
        }
    }

    public function listBackups(): array {
        if ($this->mode === 'mysql') {
            $rows = $this->pdo->query('SELECT name, size_bytes AS size, DATE_FORMAT(created_at, "%Y-%m-%d %H:%i") AS time FROM lse_backups ORDER BY name DESC')->fetchAll();
            return array_map(fn($r) => ['name' => $r['name'], 'size' => (int)$r['size'], 'time' => $r['time']], $rows);
        }
        $dir = $this->dataDir . '/backups';
        $files = glob($dir . '/*.json') ?: [];
        $out = [];
        foreach ($files as $f) {
            $out[] = [
                'name' => basename($f),
                'size' => (int)filesize($f),
                'time' => date('Y-m-d H:i', (int)filemtime($f)),
            ];
        }
        usort($out, fn($a, $b) => strcmp($b['name'], $a['name']));
        return $out;
    }

    public function readBackup(string $name): ?array {
        $name = basename($name);
        if ($this->mode === 'mysql') {
            $st = $this->pdo->prepare('SELECT data FROM lse_backups WHERE name = ?');
            $st->execute([$name]);
            $row = $st->fetch();
            if (!$row) {
                return null;
            }
            $d = json_decode((string)$row['data'], true);
            return is_array($d) ? $d : null;
        }
        $p = $this->dataDir . '/backups/' . $name;
        if (!is_file($p)) {
            return null;
        }
        $d = json_decode((string)file_get_contents($p), true);
        return is_array($d) ? $d : null;
    }

    public function saveSession(string $tok, int $uid, int $exp): void {
        if ($this->mode === 'mysql') {
            $this->pdo->prepare('DELETE FROM lse_sessions WHERE expires_at < ?')->execute([time()]);
            $this->pdo->prepare('INSERT INTO lse_sessions (token, user_id, expires_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), expires_at = VALUES(expires_at)')->execute([$tok, $uid, $exp]);
            return;
        }
        $dir = $this->dataDir . '/sessions';
        @mkdir($dir, 0755, true);
        @file_put_contents($dir . '/' . $tok . '.json', json_encode(['uid' => $uid, 'exp' => $exp]));
    }

    public function getSession(string $tok): ?int {
        if (!preg_match('/^[a-f0-9]{16,64}$/', $tok)) {
            return null;
        }
        $now = time();
        if ($this->mode === 'mysql') {
            $st = $this->pdo->prepare('SELECT user_id, expires_at FROM lse_sessions WHERE token = ?');
            $st->execute([$tok]);
            $row = $st->fetch();
            if (!$row) {
                return null;
            }
            if ((int)$row['expires_at'] < $now) {
                $this->deleteSession($tok);
                return null;
            }
            $this->pdo->prepare('UPDATE lse_sessions SET expires_at = ? WHERE token = ?')->execute([$now + 43200, $tok]);
            return (int)$row['user_id'];
        }
        $p = $this->dataDir . '/sessions/' . $tok . '.json';
        if (!is_file($p)) {
            return null;
        }
        $s = json_decode((string)file_get_contents($p), true);
        if (!is_array($s) || (int)($s['exp'] ?? 0) < $now) {
            @unlink($p);
            return null;
        }
        $s['exp'] = $now + 43200;
        @file_put_contents($p, json_encode($s));
        return (int)$s['uid'];
    }

    public function deleteSession(string $tok): void {
        if (!preg_match('/^[a-f0-9]{16,64}$/', $tok)) {
            return;
        }
        if ($this->mode === 'mysql') {
            $this->pdo->prepare('DELETE FROM lse_sessions WHERE token = ?')->execute([$tok]);
            return;
        }
        @unlink($this->dataDir . '/sessions/' . $tok . '.json');
    }

    public function clearSessions(): void {
        if ($this->mode === 'mysql') {
            $this->pdo->exec('DELETE FROM lse_sessions');
            return;
        }
        foreach (glob($this->dataDir . '/sessions/*.json') ?: [] as $f) {
            @unlink($f);
        }
    }

    public function loginFailCount(string $key): int {
        if ($this->mode === 'mysql') {
            $st = $this->pdo->prepare('SELECT fails FROM lse_login_fails WHERE login_key = ?');
            $st->execute([$key]);
            $row = $st->fetch();
            return $row ? (int)$row['fails'] : 0;
        }
        $p = $this->dataDir . '/login_fails.json';
        $m = is_file($p) ? (json_decode((string)file_get_contents($p), true) ?: []) : [];
        return (int)($m[$key] ?? 0);
    }

    public function recordLogin(string $key, bool $ok): void {
        if ($this->mode === 'mysql') {
            if ($ok) {
                $this->pdo->prepare('DELETE FROM lse_login_fails WHERE login_key = ?')->execute([$key]);
            } else {
                $this->pdo->prepare('INSERT INTO lse_login_fails (login_key, fails, last_at) VALUES (?, 1, ?) ON DUPLICATE KEY UPDATE fails = fails + 1, last_at = VALUES(last_at)')->execute([$key, time()]);
            }
            return;
        }
        $p = $this->dataDir . '/login_fails.json';
        $m = is_file($p) ? (json_decode((string)file_get_contents($p), true) ?: []) : [];
        if ($ok) {
            unset($m[$key]);
        } else {
            $m[$key] = (int)($m[$key] ?? 0) + 1;
        }
        @file_put_contents($p, json_encode($m));
    }
}
