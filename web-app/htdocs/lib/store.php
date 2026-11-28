<?php
declare(strict_types=1);

const LSE_APP_NAME = 'LUMIERE SOFT Ecom';
const LSE_APP_VERSION = '1.0';
const LSE_STATUS_IDX = ['new' => 0, 'confirmed' => 1, 'packed' => 2, 'shipped' => 3, 'delivered' => 4];

class ApiError extends RuntimeException {
    public int $statusCode;
    public function __construct(string $msg, int $code = 400) {
        parent::__construct($msg);
        $this->statusCode = $code;
    }
}

function bad(string $msg, int $code = 400): ApiError {
    return new ApiError($msg, $code);
}

function lseRound2(float $f): float {
    return round($f, 2);
}

function lseToday(): string {
    return date('Y-m-d');
}

function lseNowStr(): string {
    return date('Y-m-d H:i');
}

function lseFirstNonEmpty(string ...$vals): string {
    foreach ($vals as $v) {
        $t = trim($v);
        if ($t !== '') {
            return $t;
        }
    }
    return '';
}

function lseHashPw(string $pw, string $salt): string {
    return hash_pbkdf2('sha256', $pw, $salt, 60000, 64, false);
}

function lseRandHex(int $bytes): string {
    return bin2hex(random_bytes($bytes));
}

function lseNormPhone(string $p): string {
    $d = preg_replace('/\D+/', '', $p) ?? '';
    if (str_starts_with($d, '94') && strlen($d) >= 11) {
        $d = '0' . substr($d, 2);
    }
    if (strlen($d) === 9) {
        $d = '0' . $d;
    }
    return $d;
}

function lseValidMethod(string $m): string {
    return in_array($m, ['cash', 'card', 'bank', 'online', 'cod', 'credit'], true) ? $m : 'cash';
}

function defaultSettings(): array {
    return [
        'businessName' => 'My Online Store',
        'address' => '',
        'phone' => '',
        'email' => '',
        'vatNo' => '',
        'logo' => '',
        'currency' => 'Rs.',
        'vatEnabled' => false,
        'vatRate' => 18.0,
        'vatInclusive' => false,
        'invTitle' => 'INVOICE',
        'invFooter' => 'Thank you for your order!',
        'thermalWidth' => 80,
        'labelSize' => 'A6',
        'defaultLang' => 'en',
        'warrantyMonths' => 0,
        'allowNegative' => false,
        'loyaltyEarnPer' => 0.0,
        'loyaltyValue' => 1.0,
        'orderPrefix' => 'ORD-',
        'poPrefix' => 'PO-',
        'grnPrefix' => 'GRN-',
        'invPrefix' => 'INV-',
        'quoPrefix' => 'QUO-',
        'creditDays' => 14,
        'channels' => [
            ['key' => 'website', 'name' => 'Website', 'commission' => 0.0, 'fixedFee' => 0.0],
            ['key' => 'facebook', 'name' => 'Facebook', 'commission' => 0.0, 'fixedFee' => 0.0],
            ['key' => 'instagram', 'name' => 'Instagram', 'commission' => 0.0, 'fixedFee' => 0.0],
            ['key' => 'whatsapp', 'name' => 'WhatsApp', 'commission' => 0.0, 'fixedFee' => 0.0],
            ['key' => 'daraz', 'name' => 'Daraz', 'commission' => 8.0, 'fixedFee' => 0.0],
            ['key' => 'shop', 'name' => 'Shop / Walk-in', 'commission' => 0.0, 'fixedFee' => 0.0],
            ['key' => 'other', 'name' => 'Other', 'commission' => 0.0, 'fixedFee' => 0.0],
        ],
        'waConfirm' => 'Hello {name}, your order {order} is confirmed. Total: {total}. Thank you for shopping with {business}!',
        'waPacked' => 'Hello {name}, your order {order} is packed and ready for dispatch from {business}.',
        'waShipped' => 'Hello {name}, your order {order} has been shipped via {courier}. Tracking/Waybill: {waybill}. {cod}',
        'waDelivered' => 'Hello {name}, your order {order} has been delivered. Thank you for shopping with {business}!',
        'waConfirmSi' => 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} තහවුරු කළා. මුළු මුදල {total}. {business} වෙතින් ගත්තාට ස්තූතියි!',
        'waPackedSi' => 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} ඇසුරුම් කර යැවීමට සූදානම්. ({business})',
        'waShippedSi' => 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} {courier} මගින් යවා ඇත. Waybill: {waybill}. {cod}',
        'waDeliveredSi' => 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} සාර්ථකව බාර දී ඇත. {business} සමඟ රැඳී සිටියාට ස්තූතියි!',
    ];
}

function defaultData(): array {
    return [
        'version' => 1,
        'settings' => defaultSettings(),
        'seq' => ['loc' => 1],
        'locations' => [['id' => 1, 'name' => 'Main Warehouse', 'type' => 'warehouse']],
        'products' => [],
        'stock' => [],
        'customers' => [],
        'suppliers' => [],
        'couriers' => [],
        'codes' => [],
        'orders' => [],
        'returns' => [],
        'remits' => [],
        'ads' => [],
        'moves' => [],
        'purchaseOrders' => [],
        'purchases' => [],
        'quotations' => [],
        'expenses' => [],
        'users' => [],
    ];
}

function normalizeData(array $d): array {
    $def = defaultData();
    $d['version'] = (int)($d['version'] ?? 1);
    $d['settings'] = array_merge($def['settings'], is_array($d['settings'] ?? null) ? $d['settings'] : []);
    if (empty($d['settings']['orderPrefix'])) $d['settings']['orderPrefix'] = 'ORD-';
    if (empty($d['settings']['poPrefix'])) $d['settings']['poPrefix'] = 'PO-';
    if (empty($d['settings']['grnPrefix'])) $d['settings']['grnPrefix'] = 'GRN-';
    if (empty($d['settings']['invPrefix'])) $d['settings']['invPrefix'] = 'INV-';
    if (empty($d['settings']['quoPrefix'])) $d['settings']['quoPrefix'] = 'QUO-';
    $d['seq'] = is_array($d['seq'] ?? null) ? $d['seq'] : [];
    $d['stock'] = is_array($d['stock'] ?? null) ? $d['stock'] : [];
    foreach (['locations', 'products', 'customers', 'suppliers', 'couriers', 'codes', 'orders', 'returns', 'remits', 'ads', 'moves', 'purchaseOrders', 'purchases', 'quotations', 'expenses', 'users'] as $k) {
        $d[$k] = array_values(is_array($d[$k] ?? null) ? $d[$k] : []);
    }
    return $d;
}

function encodeDataJson(array $d): string {
    $d = normalizeData($d);
    if (empty($d['seq'])) {
        $d['seq'] = new stdClass();
    }
    if (empty($d['stock'])) {
        $d['stock'] = new stdClass();
    }
    $json = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        throw new RuntimeException('JSON encode error');
    }
    return $json;
}

function reindexVidx(array $d): array {
    $vidx = [];
    foreach ($d['products'] as $pi => $p) {
        foreach ($p['variants'] ?? [] as $vi => $v) {
            $vidx[(int)$v['id']] = [$pi, $vi];
        }
    }
    return $vidx;
}

function nextID(array &$d, string $k): int {
    $d['seq'][$k] = (int)($d['seq'][$k] ?? 0) + 1;
    return $d['seq'][$k];
}

function nextNumber(array &$d, string $kind, string $prefix): string {
    return sprintf('%s%06d', $prefix, nextID($d, $kind));
}

function stockAt(array $d, int $v, int $l): int {
    return (int)($d['stock'][$v . ':' . $l] ?? 0);
}

function stockTotal(array $d, int $v): int {
    $t = 0;
    foreach ($d['locations'] as $l) {
        $t += stockAt($d, $v, (int)$l['id']);
    }
    return $t;
}

function trackedProduct(array $p): bool {
    return (($p['kind'] ?? 'physical') === 'physical') && empty($p['isBundle']);
}

function addStock(array &$d, int $v, int $l, int $q, string $typ, string $ref, string $note, float $cost, string $by): void {
    $k = $v . ':' . $l;
    $d['stock'][$k] = (int)($d['stock'][$k] ?? 0) + $q;
    $d['moves'][] = [
        'id' => nextID($d, 'move'),
        'at' => lseNowStr(),
        'variantId' => $v,
        'locId' => $l,
        'qty' => $q,
        'type' => $typ,
        'ref' => $ref,
        'note' => $note,
        'cost' => $cost,
        'by' => $by,
    ];
}

function componentsOf(array $d, array $vidx, int $variantID, int $qty): array {
    if (!isset($vidx[$variantID])) {
        return [];
    }
    [$pi, $vi] = $vidx[$variantID];
    $p = $d['products'][$pi];
    $v = $p['variants'][$vi];
    if (!empty($p['isBundle'])) {
        $out = [];
        foreach ($p['bundle'] ?? [] as $b) {
            foreach (componentsOf($d, $vidx, (int)$b['variantId'], (int)$b['qty'] * $qty) as $c) {
                $out[] = $c;
            }
        }
        return $out;
    }
    if (!trackedProduct($p)) {
        return [];
    }
    return [['v' => $variantID, 'qty' => $qty, 'cost' => (float)($v['cost'] ?? 0)]];
}

function unitCostOf(array $d, array $vidx, int $variantID): float {
    if (!isset($vidx[$variantID])) {
        return 0.0;
    }
    [$pi, $vi] = $vidx[$variantID];
    $p = $d['products'][$pi];
    $v = $p['variants'][$vi];
    if (!empty($p['isBundle'])) {
        $c = 0.0;
        foreach ($p['bundle'] ?? [] as $b) {
            $c += unitCostOf($d, $vidx, (int)$b['variantId']) * (float)$b['qty'];
        }
        return $c;
    }
    return (float)($v['cost'] ?? 0);
}

function userByID(array $d, int $id): ?array {
    foreach ($d['users'] as $u) {
        if ((int)$u['id'] === $id) {
            return $u;
        }
    }
    return null;
}

function locByID(array $d, int $id): ?array {
    foreach ($d['locations'] as $l) {
        if ((int)$l['id'] === $id) {
            return $l;
        }
    }
    return null;
}

function customerIdxByID(array $d, int $id): ?int {
    foreach ($d['customers'] as $i => $c) {
        if ((int)$c['id'] === $id) {
            return $i;
        }
    }
    return null;
}

function customerIdxByPhone(array $d, string $phone): ?int {
    $n = lseNormPhone($phone);
    if ($n === '') {
        return null;
    }
    foreach ($d['customers'] as $i => $c) {
        if (lseNormPhone((string)($c['phone'] ?? '')) === $n || lseNormPhone((string)($c['phone2'] ?? '')) === $n) {
            return $i;
        }
    }
    return null;
}

function orderIdxByID(array $d, int $id): ?int {
    foreach ($d['orders'] as $i => $o) {
        if ((int)$o['id'] === $id) {
            return $i;
        }
    }
    return null;
}

function poIdxByID(array $d, int $id): ?int {
    foreach ($d['purchaseOrders'] as $i => $po) {
        if ((int)$po['id'] === $id) {
            return $i;
        }
    }
    return null;
}

function purchaseIdxByID(array $d, int $id): ?int {
    foreach ($d['purchases'] as $i => $p) {
        if ((int)$p['id'] === $id) {
            return $i;
        }
    }
    return null;
}

function quotationIdxByID(array $d, int $id): ?int {
    foreach ($d['quotations'] as $i => $q) {
        if ((int)$q['id'] === $id) {
            return $i;
        }
    }
    return null;
}

function upsertByID(array &$list, int $id, array $val): void {
    foreach ($list as $i => $item) {
        if ((int)($item['id'] ?? 0) === $id) {
            $list[$i] = $val;
            return;
        }
    }
    $list[] = $val;
}

function removeByID(array &$list, int $id): bool {
    foreach ($list as $i => $item) {
        if ((int)($item['id'] ?? 0) === $id) {
            array_splice($list, $i, 1);
            return true;
        }
    }
    return false;
}

function channelKnown(array $d, string $k): bool {
    foreach ($d['settings']['channels'] ?? [] as $c) {
        if (($c['key'] ?? '') === $k) {
            return true;
        }
    }
    return false;
}

function channelOf(array $d, string $k): array {
    foreach ($d['settings']['channels'] ?? [] as $c) {
        if (($c['key'] ?? '') === $k) {
            return $c;
        }
    }
    return ['key' => $k, 'name' => $k, 'commission' => 0.0, 'fixedFee' => 0.0];
}

function findCodeIdx(array $d, string $code): ?int {
    foreach ($d['codes'] as $i => $c) {
        if (strcasecmp((string)$c['code'], $code) === 0) {
            return $i;
        }
    }
    return null;
}

function validateCode(array $d, array $dc, float $subtotal, string $orderNo): void {
    if (empty($dc['active'])) {
        throw bad('Discount code ' . $dc['code'] . ' is switched off');
    }
    if (!empty($dc['expiry']) && strcmp((string)$dc['expiry'], lseToday()) < 0) {
        throw bad('Discount code ' . $dc['code'] . ' has expired');
    }
    if ((int)($dc['maxUses'] ?? 0) > 0 && (int)($dc['used'] ?? 0) >= (int)$dc['maxUses']) {
        $used = false;
        if ($orderNo !== '') {
            foreach ($d['orders'] as $o) {
                if (($o['no'] ?? '') === $orderNo && strcasecmp((string)($o['code'] ?? ''), (string)$dc['code']) === 0 && empty($o['cancelled'])) {
                    $used = true;
                }
            }
        }
        if (!$used) {
            throw bad('Discount code ' . $dc['code'] . ' has reached its use limit');
        }
    }
    if ($subtotal < (float)($dc['minTotal'] ?? 0)) {
        throw bad(sprintf('Discount code %s needs a minimum order of %.2f', $dc['code'], (float)$dc['minTotal']));
    }
}

function computeOrder(array $d, array &$o): void {
    $st = $d['settings'];
    $sub = 0.0;
    foreach ($o['lines'] as $l) {
        if ((int)$l['qty'] <= 0) {
            throw bad('Quantity must be at least 1 (' . $l['name'] . ')');
        }
        if ((float)$l['price'] < 0 || (float)$l['discount'] < 0) {
            throw bad('Price/discount cannot be negative (' . $l['name'] . ')');
        }
        $sub += (int)$l['qty'] * (float)$l['price'] - (float)$l['discount'];
    }
    $sub = lseRound2($sub);
    $o['subtotal'] = $sub;
    $o['codeDisc'] = 0.0;
    if (!empty($o['code'])) {
        $ci = findCodeIdx($d, (string)$o['code']);
        if ($ci === null) {
            throw bad('Discount code "' . $o['code'] . '" not found');
        }
        $dc = $d['codes'][$ci];
        validateCode($d, $dc, $sub, (string)($o['no'] ?? ''));
        if (($dc['type'] ?? '') === 'percent') {
            $o['codeDisc'] = lseRound2($sub * (float)$dc['value'] / 100.0);
        } else {
            $o['codeDisc'] = (float)$dc['value'];
        }
        if ($o['codeDisc'] > $sub) {
            $o['codeDisc'] = $sub;
        }
    }
    if ((float)($o['manualDisc'] ?? 0) < 0) {
        $o['manualDisc'] = 0.0;
    }
    $o['pointsValue'] = 0.0;
    if ((float)($o['pointsUsed'] ?? 0) > 0) {
        $o['pointsValue'] = lseRound2((float)$o['pointsUsed'] * (float)($st['loyaltyValue'] ?? 1));
    }
    $net = $sub - (float)$o['codeDisc'] - (float)$o['manualDisc'] - (float)$o['pointsValue'];
    if ($net < 0) {
        throw bad('Discounts are more than the order value');
    }
    $o['vat'] = 0.0;
    $total = $net;
    $vatRate = (float)($st['vatRate'] ?? 0);
    if (!empty($st['vatEnabled']) && $vatRate > 0) {
        if (!empty($st['vatInclusive'])) {
            $o['vat'] = lseRound2($net - $net / (1.0 + $vatRate / 100.0));
        } else {
            $o['vat'] = lseRound2($net * $vatRate / 100.0);
            $total = $net + $o['vat'];
        }
    }
    $o['total'] = lseRound2($total + (float)($o['shipping'] ?? 0));
    $ch = channelOf($d, (string)$o['channel']);
    $o['commission'] = lseRound2($o['total'] * (float)($ch['commission'] ?? 0) / 100.0 + (float)($ch['fixedFee'] ?? 0));
}

function deductOrder(array &$d, array $vidx, array $o, string $by): void {
    $need = [];
    foreach ($o['lines'] as $l) {
        foreach (componentsOf($d, $vidx, (int)$l['variantId'], (int)$l['qty']) as $c) {
            $need[$c['v']] = ($need[$c['v']] ?? 0) + $c['qty'];
        }
    }
    if (empty($d['settings']['allowNegative'])) {
        foreach ($need as $v => $q) {
            $have = stockAt($d, (int)$v, (int)$o['locId']);
            if ($have < $q) {
                [$pi, $vi] = $vidx[$v];
                $p = $d['products'][$pi];
                $vr = $p['variants'][$vi];
                throw bad(sprintf('Not enough stock: %s %s (have %d at this location, need %d)', $p['name'], $vr['attrs'] ?? '', $have, $q));
            }
        }
    }
    foreach ($need as $v => $q) {
        [$pi, $vi] = $vidx[$v];
        $cost = (float)($d['products'][$pi]['variants'][$vi]['cost'] ?? 0);
        addStock($d, (int)$v, (int)$o['locId'], -$q, 'sale', (string)$o['no'], '', $cost, $by);
    }
}

function restoreOrder(array &$d, array $vidx, array $o, string $typ, string $by): void {
    $need = [];
    foreach ($o['lines'] as $l) {
        foreach (componentsOf($d, $vidx, (int)$l['variantId'], (int)$l['qty']) as $c) {
            $need[$c['v']] = ($need[$c['v']] ?? 0) + $c['qty'];
        }
    }
    foreach ($need as $v => $q) {
        [$pi, $vi] = $vidx[$v];
        $cost = (float)($d['products'][$pi]['variants'][$vi]['cost'] ?? 0);
        addStock($d, (int)$v, (int)$o['locId'], $q, $typ, (string)$o['no'], '', $cost, $by);
    }
}

function awardPoints(array &$d, array &$o): void {
    $st = $d['settings'];
    if (($o['status'] ?? '') !== 'delivered' || (float)($o['pointsGiven'] ?? 0) > 0 || (float)($st['loyaltyEarnPer'] ?? 0) <= 0 || !empty($o['cancelled'])) {
        return;
    }
    $ci = customerIdxByID($d, (int)($o['customerId'] ?? 0));
    if ($ci === null) {
        return;
    }
    $pts = floor((float)$o['total'] / (float)$st['loyaltyEarnPer']);
    if ($pts > 0) {
        $d['customers'][$ci]['points'] = (float)($d['customers'][$ci]['points'] ?? 0) + $pts;
        $o['pointsGiven'] = $pts;
    }
}

function refreshCod(array &$o): void {
    if (($o['payMethod'] ?? '') !== 'cod') {
        $o['codAmount'] = 0.0;
        $o['codStatus'] = '';
        return;
    }
    if (($o['codStatus'] ?? '') === 'remitted') {
        return;
    }
    $o['codAmount'] = lseRound2((float)$o['total'] - (float)($o['returnedValue'] ?? 0) - (float)($o['paid'] ?? 0));
    if ($o['codAmount'] <= 0.005) {
        $o['codAmount'] = 0.0;
        $o['codStatus'] = '';
    } else {
        $o['codStatus'] = 'pending';
    }
}

function runAtomic(array &$d, callable $fn) {
    $snap = $d;
    try {
        return $fn($d);
    } catch (Throwable $e) {
        $d = $snap;
        throw $e;
    }
}

function buildAppState(array $d, array $u, Storage $storage): array {
    $admin = (($u['role'] ?? '') === 'admin');
    $safeUsers = [];
    if ($admin) {
        foreach ($d['users'] as $x) {
            $safeUsers[] = [
                'id' => (int)$x['id'],
                'name' => $x['name'],
                'login' => $x['login'],
                'role' => $x['role'],
                'active' => !empty($x['active']),
                'lang' => $x['lang'] ?? 'en',
            ];
        }
    }
    $m = [
        'me' => [
            'id' => (int)$u['id'],
            'name' => $u['name'],
            'login' => $u['login'],
            'role' => $u['role'],
            'lang' => $u['lang'] ?? 'en',
        ],
        'settings' => $d['settings'],
        'locations' => $d['locations'],
        'stock' => empty($d['stock']) ? new stdClass() : $d['stock'],
        'customers' => $d['customers'],
        'suppliers' => $d['suppliers'],
        'couriers' => $d['couriers'],
        'codes' => $d['codes'],
        'returns' => $d['returns'],
        'quotations' => $d['quotations'],
        'app' => [
            'name' => LSE_APP_NAME,
            'version' => LSE_APP_VERSION,
            'mode' => 'web',
            'storage' => $storage->mode(),
            'dataDir' => $storage->dataDirLabel(),
        ],
    ];
    if ($admin) {
        $m['products'] = $d['products'];
        $m['orders'] = $d['orders'];
        $m['remits'] = $d['remits'];
        $m['ads'] = $d['ads'];
        $m['purchaseOrders'] = $d['purchaseOrders'];
        $m['purchases'] = $d['purchases'];
        $m['expenses'] = $d['expenses'];
        $m['users'] = $safeUsers;
        $mv = $d['moves'];
        if (count($mv) > 800) {
            $mv = array_slice($mv, -800);
        }
        $m['moves'] = array_values($mv);
        return $m;
    }
    $prods = [];
    foreach ($d['products'] as $p) {
        $vars = [];
        foreach ($p['variants'] ?? [] as $v) {
            $v['cost'] = 0.0;
            $vars[] = $v;
        }
        $p['variants'] = $vars;
        $prods[] = $p;
    }
    $ords = [];
    foreach ($d['orders'] as $o) {
        $lines = [];
        foreach ($o['lines'] ?? [] as $l) {
            $l['cost'] = 0.0;
            $lines[] = $l;
        }
        $o['lines'] = $lines;
        $o['commission'] = 0.0;
        $ords[] = $o;
    }
    $m['products'] = $prods;
    $m['orders'] = $ords;
    $m['remits'] = [];
    $m['ads'] = [];
    $m['purchaseOrders'] = [];
    $m['purchases'] = [];
    $m['expenses'] = [];
    $m['users'] = [];
    $m['moves'] = [];
    return $m;
}

// ---------- Handlers ----------

function handleSaveProduct(array &$d, array $in): array {
    $vidx = reindexVidx($d);
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '') {
        throw bad('Product name is required');
    }
    $kind = in_array($in['kind'] ?? '', ['digital', 'service'], true) ? $in['kind'] : 'physical';
    $variants = is_array($in['variants'] ?? null) ? array_values($in['variants']) : [];
    if (count($variants) === 0) {
        throw bad('Add at least one variant (even if it is just one size/colour)');
    }
    $warranty = max(0, (int)($in['warrantyMonths'] ?? 0));
    $id = (int)($in['id'] ?? 0);
    $old = null;
    if ($id !== 0) {
        foreach ($d['products'] as $p) {
            if ((int)$p['id'] === $id) {
                $old = $p;
                break;
            }
        }
        if ($old === null) {
            throw bad('Product not found');
        }
    }
    $isBundle = !empty($in['isBundle']);
    $bundle = is_array($in['bundle'] ?? null) ? array_values($in['bundle']) : [];
    if ($isBundle) {
        $kind = 'physical';
        if (count($bundle) === 0) {
            throw bad('A bundle needs at least one item');
        }
        if (count($variants) !== 1) {
            throw bad('A bundle is sold as one item - keep a single variant');
        }
        foreach ($bundle as $b) {
            $bvid = (int)($b['variantId'] ?? 0);
            $bqty = (int)($b['qty'] ?? 0);
            if (!isset($vidx[$bvid]) || $bqty <= 0) {
                throw bad('Bundle items must be normal physical items with a quantity');
            }
            $refP = $d['products'][$vidx[$bvid][0]];
            if (!empty($refP['isBundle'])) {
                throw bad('Bundle items must be normal physical items with a quantity');
            }
            if ($old !== null && (int)$refP['id'] === (int)$old['id']) {
                throw bad('A bundle cannot contain itself');
            }
        }
    } else {
        $bundle = [];
    }

    $newID = $id !== 0 ? $id : ((int)($d['seq']['product'] ?? 0) + 1);
    $skus = [];
    foreach ($d['products'] as $p) {
        if ((int)$p['id'] === $id) {
            continue;
        }
        foreach ($p['variants'] ?? [] as $v) {
            $skus[strtolower((string)$v['sku'])] = (int)$v['id'];
        }
    }
    $oldVars = [];
    if ($old !== null) {
        foreach ($old['variants'] ?? [] as $v) {
            $oldVars[(int)$v['id']] = true;
        }
    }
    $seen = [];
    $nextVar = (int)($d['seq']['variant'] ?? 0);
    foreach ($variants as $i => $v) {
        $vid = (int)($v['id'] ?? 0);
        if ($vid !== 0 && empty($oldVars[$vid])) {
            throw bad('Unknown variant');
        }
        if ($vid !== 0 && !empty($seen[$vid])) {
            throw bad('Duplicate variant');
        }
        if ($vid === 0) {
            $nextVar++;
            $vid = $nextVar;
        }
        $seen[$vid] = true;
        $price = (float)($v['price'] ?? 0);
        $cost = (float)($v['cost'] ?? 0);
        $reorder = (int)($v['reorder'] ?? 0);
        if ($price < 0 || $cost < 0 || $reorder < 0) {
            throw bad('Price, cost and reorder level cannot be negative');
        }
        $sku = trim((string)($v['sku'] ?? ''));
        if ($sku === '') {
            $sku = sprintf('SKU-%05d', $vid);
        }
        $lsku = strtolower($sku);
        if (isset($skus[$lsku]) && $skus[$lsku] !== $vid) {
            throw bad("SKU {$sku} is already used by another item");
        }
        $skus[$lsku] = $vid;
        $variants[$i] = [
            'id' => $vid,
            'sku' => $sku,
            'barcode' => (string)($v['barcode'] ?? ''),
            'attrs' => trim((string)($v['attrs'] ?? '')),
            'price' => $price,
            'cost' => $cost,
            'reorder' => $reorder,
        ];
    }
    foreach ($oldVars as $ovid => $_) {
        if (empty($seen[$ovid])) {
            if (stockTotal($d, (int)$ovid) !== 0) {
                throw bad('Cannot remove a variant that still has stock - adjust its stock to 0 first');
            }
            foreach ($d['products'] as $p) {
                foreach ($p['bundle'] ?? [] as $b) {
                    if ((int)$b['variantId'] === (int)$ovid) {
                        throw bad('A bundle (' . $p['name'] . ') uses this variant');
                    }
                }
            }
        }
    }
    if ($id === 0) {
        $d['seq']['product'] = $newID;
    }
    $d['seq']['variant'] = $nextVar;
    $prod = [
        'id' => $newID,
        'name' => $name,
        'category' => (string)($in['category'] ?? ''),
        'kind' => $kind,
        'unit' => (string)($in['unit'] ?? ''),
        'warrantyMonths' => $warranty,
        'active' => array_key_exists('active', $in) ? !empty($in['active']) : true,
        'isBundle' => $isBundle,
        'bundle' => $bundle,
        'variants' => $variants,
        'notes' => (string)($in['notes'] ?? ''),
    ];
    upsertByID($d['products'], $newID, $prod);
    return ['id' => $newID];
}

function handleDeleteProduct(array &$d, array $in): array {
    $id = (int)($in['id'] ?? 0);
    $idx = null;
    foreach ($d['products'] as $i => $p) {
        if ((int)$p['id'] === $id) {
            $idx = $i;
            break;
        }
    }
    if ($idx === null) {
        throw bad('Product not found');
    }
    $p = $d['products'][$idx];
    $vs = [];
    foreach ($p['variants'] ?? [] as $v) {
        $vid = (int)$v['id'];
        $vs[$vid] = true;
        if (stockTotal($d, $vid) !== 0) {
            throw bad('This product still has stock. Adjust stock to 0 first (or just switch it to inactive).');
        }
    }
    foreach ($d['products'] as $q) {
        foreach ($q['bundle'] ?? [] as $b) {
            if (!empty($vs[(int)$b['variantId']])) {
                throw bad('Bundle ' . $q['name'] . ' uses this product');
            }
        }
    }
    $used = false;
    foreach ($d['orders'] as $o) {
        foreach ($o['lines'] ?? [] as $l) {
            if (!empty($vs[(int)$l['variantId']])) {
                $used = true;
            }
        }
    }
    foreach ($d['moves'] as $m) {
        if (!empty($vs[(int)$m['variantId']])) {
            $used = true;
        }
    }
    if ($used) {
        $d['products'][$idx]['active'] = false;
        return ['deactivated' => true];
    }
    removeByID($d['products'], $id);
    return ['deleted' => true];
}

function handleSavePO(array &$d, array $in, array $u): array {
    $vidx = reindexVidx($d);
    $linesIn = is_array($in['lines'] ?? null) ? array_values($in['lines']) : [];
    if (count($linesIn) === 0) {
        throw bad('Add at least one item to the purchase order');
    }
    $locId = (int)($in['locId'] ?? 0);
    if (locByID($d, $locId) === null) {
        throw bad('Choose a destination warehouse / location');
    }
    $disc = (float)($in['discount'] ?? 0);
    $ship = (float)($in['shipping'] ?? 0);
    if ($disc < 0 || $ship < 0) {
        throw bad('Discount and shipping cannot be negative');
    }
    $id = (int)($in['id'] ?? 0);
    $old = null;
    if ($id !== 0) {
        $poi = poIdxByID($d, $id);
        if ($poi === null) {
            throw bad('Purchase order not found');
        }
        $old = $d['purchaseOrders'][$poi];
        if (in_array($old['status'] ?? '', ['partial', 'received', 'cancelled'], true)) {
            throw bad('Cannot edit a purchase order that is already ' . $old['status']);
        }
    }
    $sub = 0.0;
    $lines = [];
    foreach ($linesIn as $l) {
        $vid = (int)($l['variantId'] ?? 0);
        if (!isset($vidx[$vid]) || !trackedProduct($d['products'][$vidx[$vid][0]])) {
            throw bad('Purchase orders only support physical stock items');
        }
        $qty = (int)($l['qty'] ?? 0);
        $cost = (float)($l['cost'] ?? 0);
        if ($qty <= 0 || $cost < 0) {
            throw bad('Quantity must be 1 or more; cost cannot be negative');
        }
        [$pi, $vi] = $vidx[$vid];
        $p = $d['products'][$pi];
        $v = $p['variants'][$vi];
        $lines[] = [
            'variantId' => $vid,
            'name' => $p['name'],
            'sku' => $v['sku'],
            'attrs' => $v['attrs'] ?? '',
            'qty' => $qty,
            'receivedQty' => 0,
            'cost' => $cost,
        ];
        $sub += $qty * $cost;
    }
    $sub = lseRound2($sub);
    $tot = lseRound2($sub - $disc + $ship);
    if ($tot < 0) {
        throw bad('Discount cannot be more than the subtotal');
    }
    $st = (($in['status'] ?? '') === 'ordered') ? 'ordered' : 'draft';
    $po = [
        'id' => $old !== null ? (int)$old['id'] : nextID($d, 'po'),
        'no' => $old !== null ? (string)$old['no'] : nextNumber($d, 'po_no', lseFirstNonEmpty((string)($d['settings']['poPrefix'] ?? ''), 'PO-')),
        'date' => lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday()),
        'expected' => (string)($in['expected'] ?? ''),
        'supplierId' => (int)($in['supplierId'] ?? 0),
        'locId' => $locId,
        'lines' => $lines,
        'subtotal' => $sub,
        'discount' => $disc,
        'shipping' => $ship,
        'total' => $tot,
        'status' => $st,
        'notes' => (string)($in['notes'] ?? ''),
        'by' => $old !== null ? (string)$old['by'] : (string)$u['name'],
        'created' => $old !== null ? (string)$old['created'] : lseNowStr(),
    ];
    upsertByID($d['purchaseOrders'], $po['id'], $po);
    return ['id' => $po['id'], 'no' => $po['no']];
}

function handlePOStatus(array &$d, array $in): void {
    $poi = poIdxByID($d, (int)($in['id'] ?? 0));
    if ($poi === null) {
        throw bad('Purchase order not found');
    }
    $st = (string)($in['status'] ?? '');
    $cur = (string)($d['purchaseOrders'][$poi]['status'] ?? '');
    if ($st === 'ordered') {
        if ($cur !== 'draft') {
            throw bad('Only a draft PO can be marked as ordered');
        }
        $d['purchaseOrders'][$poi]['status'] = 'ordered';
    } elseif ($st === 'cancelled') {
        if ($cur === 'partial' || $cur === 'received') {
            throw bad('Goods have already been received against this PO');
        }
        $d['purchaseOrders'][$poi]['status'] = 'cancelled';
    } else {
        throw bad('Invalid PO status');
    }
}

function handleDeletePO(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    $poi = poIdxByID($d, $id);
    if ($poi === null) {
        throw bad('Purchase order not found');
    }
    $st = (string)($d['purchaseOrders'][$poi]['status'] ?? '');
    if ($st === 'partial' || $st === 'received') {
        throw bad('Cannot delete a PO that has received goods');
    }
    foreach ($d['purchases'] as $p) {
        if ((int)($p['poId'] ?? 0) === $id) {
            throw bad('Cannot delete a PO linked to a GRN');
        }
    }
    removeByID($d['purchaseOrders'], $id);
}

function handleStockIn(array &$d, array $in, array $u): array {
    $vidx = reindexVidx($d);
    $lines = is_array($in['lines'] ?? null) ? array_values($in['lines']) : [];
    if (count($lines) === 0) {
        throw bad('Add at least one item');
    }
    $locId = (int)($in['locId'] ?? 0);
    if (locByID($d, $locId) === null) {
        throw bad('Choose a location');
    }
    $poId = (int)($in['poId'] ?? 0);
    $poi = null;
    $poNo = '';
    $supId = (int)($in['supplierId'] ?? 0);
    if ($poId !== 0) {
        $poi = poIdxByID($d, $poId);
        if ($poi === null) {
            throw bad('Purchase order not found');
        }
        $poSt = (string)($d['purchaseOrders'][$poi]['status'] ?? '');
        if ($poSt === 'received' || $poSt === 'cancelled') {
            throw bad("This purchase order is already {$poSt}");
        }
        $poNo = (string)$d['purchaseOrders'][$poi]['no'];
        if ($supId === 0) {
            $supId = (int)$d['purchaseOrders'][$poi]['supplierId'];
        }
    }
    foreach ($lines as $l) {
        $vid = (int)($l['variantId'] ?? 0);
        if (!isset($vidx[$vid]) || !trackedProduct($d['products'][$vidx[$vid][0]])) {
            throw bad('Only normal physical items can be received into stock');
        }
        if ((int)($l['qty'] ?? 0) <= 0 || (float)($l['cost'] ?? 0) < 0 || (float)($l['price'] ?? 0) < 0) {
            throw bad('Quantity must be 1 or more; cost cannot be negative');
        }
    }
    if ($poi !== null) {
        $rem = [];
        foreach ($d['purchaseOrders'][$poi]['lines'] as $pl) {
            $pvid = (int)$pl['variantId'];
            $rem[$pvid] = ($rem[$pvid] ?? 0) + ((int)$pl['qty'] - (int)($pl['receivedQty'] ?? 0));
        }
        foreach ($lines as $l) {
            $vid = (int)$l['variantId'];
            $q = (int)$l['qty'];
            if ($q > ($rem[$vid] ?? 0)) {
                [$pi, $vi] = $vidx[$vid];
                $p = $d['products'][$pi];
                $vr = $p['variants'][$vi];
                throw bad(sprintf('Received qty exceeds PO remaining qty for %s %s (remaining %d)', $p['name'], $vr['attrs'] ?? '', $rem[$vid] ?? 0));
            }
            $rem[$vid] = ($rem[$vid] ?? 0) - $q;
        }
    }
    $supInv = (string)($in['supplierInv'] ?? '');
    $pur = [
        'id' => nextID($d, 'purchase'),
        'no' => nextNumber($d, 'grn', lseFirstNonEmpty((string)($d['settings']['grnPrefix'] ?? ''), 'GRN-')),
        'poId' => $poId,
        'poNo' => $poNo,
        'supplierInv' => $supInv,
        'date' => lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday()),
        'supplierId' => $supId,
        'locId' => $locId,
        'lines' => [],
        'total' => 0.0,
        'paid' => 0.0,
        'payments' => [],
        'note' => (string)($in['note'] ?? ''),
        'by' => (string)$u['name'],
    ];
    $total = 0.0;
    foreach ($lines as $l) {
        $vid = (int)$l['variantId'];
        $qty = (int)$l['qty'];
        $cost = (float)($l['cost'] ?? 0);
        $price = (float)($l['price'] ?? 0);
        [$pi, $vi] = $vidx[$vid];
        $tot = stockTotal($d, $vid);
        $curCost = (float)($d['products'][$pi]['variants'][$vi]['cost'] ?? 0);
        if ($tot > 0) {
            $d['products'][$pi]['variants'][$vi]['cost'] = lseRound2(($tot * $curCost + $qty * $cost) / ($tot + $qty));
        } else {
            $d['products'][$pi]['variants'][$vi]['cost'] = $cost;
        }
        if ($price > 0) {
            $d['products'][$pi]['variants'][$vi]['price'] = $price;
        }
        addStock($d, $vid, $locId, $qty, 'in', $pur['no'], lseFirstNonEmpty($supInv, $pur['note']), $cost, (string)$u['name']);
        $total += $qty * $cost;
        $pur['lines'][] = ['variantId' => $vid, 'qty' => $qty, 'cost' => $cost, 'price' => $price];
    }
    $pur['total'] = lseRound2($total);
    $paid = max(0.0, min((float)($in['paid'] ?? 0), $pur['total']));
    $pur['paid'] = $paid;
    if ($paid > 0) {
        $pur['payments'][] = ['date' => $pur['date'], 'amount' => $paid, 'method' => lseValidMethod((string)($in['payMethod'] ?? 'cash')), 'note' => 'At GRN', 'by' => (string)$u['name']];
    }
    if ($poi !== null) {
        foreach ($lines as $l) {
            $left = (int)$l['qty'];
            foreach ($d['purchaseOrders'][$poi]['lines'] as $i => $pl) {
                if ((int)$pl['variantId'] === (int)$l['variantId'] && $left > 0) {
                    $cap = (int)$pl['qty'] - (int)($pl['receivedQty'] ?? 0);
                    $add = min($cap, $left);
                    $d['purchaseOrders'][$poi]['lines'][$i]['receivedQty'] = (int)($pl['receivedQty'] ?? 0) + $add;
                    $left -= $add;
                }
            }
        }
        $allDone = true;
        foreach ($d['purchaseOrders'][$poi]['lines'] as $pl) {
            if ((int)($pl['receivedQty'] ?? 0) < (int)$pl['qty']) {
                $allDone = false;
                break;
            }
        }
        $d['purchaseOrders'][$poi]['status'] = $allDone ? 'received' : 'partial';
    }
    $d['purchases'][] = $pur;
    return ['id' => $pur['id'], 'no' => $pur['no']];
}

function handlePurchasePayment(array &$d, array $in, array $u): void {
    $pi = purchaseIdxByID($d, (int)($in['id'] ?? 0));
    if ($pi === null) {
        throw bad('GRN not found');
    }
    $amt = (float)($in['amount'] ?? 0);
    if ($amt <= 0) {
        throw bad('Enter an amount');
    }
    $grn = &$d['purchases'][$pi];
    $bal = lseRound2((float)$grn['total'] - (float)($grn['paid'] ?? 0));
    if ($amt > $bal + 0.005) {
        throw bad(sprintf('Amount exceeds balance due (%.2f)', max($bal, 0.0)));
    }
    $grn['payments'][] = [
        'date' => lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday()),
        'amount' => $amt,
        'method' => lseValidMethod((string)($in['method'] ?? 'cash')),
        'note' => (string)($in['note'] ?? ''),
        'by' => (string)$u['name'],
    ];
    $grn['paid'] = lseRound2((float)($grn['paid'] ?? 0) + $amt);
}

function handleStockAdjust(array &$d, array $in, array $u): void {
    $vidx = reindexVidx($d);
    $vid = (int)($in['variantId'] ?? 0);
    $lid = (int)($in['locId'] ?? 0);
    $newQty = (int)($in['newQty'] ?? 0);
    $note = (string)($in['note'] ?? '');
    if (!isset($vidx[$vid]) || !trackedProduct($d['products'][$vidx[$vid][0]])) {
        throw bad('Item not found');
    }
    if (locByID($d, $lid) === null) {
        throw bad('Location not found');
    }
    if ($newQty < 0) {
        throw bad('Stock cannot be negative');
    }
    $delta = $newQty - stockAt($d, $vid, $lid);
    if ($delta === 0) {
        throw bad("Stock is already {$newQty}");
    }
    if (trim($note) === '') {
        throw bad('Enter a reason for the adjustment');
    }
    [$pi, $vi] = $vidx[$vid];
    $cost = (float)($d['products'][$pi]['variants'][$vi]['cost'] ?? 0);
    addStock($d, $vid, $lid, $delta, 'adjust', '', $note, $cost, (string)$u['name']);
}

function handleStockTransfer(array &$d, array $in, array $u): void {
    $vidx = reindexVidx($d);
    $vid = (int)($in['variantId'] ?? 0);
    $from = (int)($in['from'] ?? 0);
    $to = (int)($in['to'] ?? 0);
    $qty = (int)($in['qty'] ?? 0);
    $note = (string)($in['note'] ?? '');
    if (!isset($vidx[$vid]) || !trackedProduct($d['products'][$vidx[$vid][0]])) {
        throw bad('Item not found');
    }
    $locFrom = locByID($d, $from);
    $locTo = locByID($d, $to);
    if ($from === $to || $locFrom === null || $locTo === null) {
        throw bad('Choose two different locations');
    }
    $have = stockAt($d, $vid, $from);
    if ($qty <= 0 || $qty > $have) {
        throw bad("Not enough stock at the source location (have {$have})");
    }
    [$pi, $vi] = $vidx[$vid];
    $cost = (float)($d['products'][$pi]['variants'][$vi]['cost'] ?? 0);
    $ref = $locFrom['name'] . '>' . $locTo['name'];
    addStock($d, $vid, $from, -$qty, 'transfer', $ref, $note, $cost, (string)$u['name']);
    addStock($d, $vid, $to, $qty, 'transfer', $ref, $note, $cost, (string)$u['name']);
}

function handleSaveLocation(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    if (!empty($in['delete'])) {
        if (count($d['locations']) <= 1) {
            throw bad('Keep at least one location');
        }
        foreach ($d['stock'] as $k => $q) {
            if ((int)$q !== 0 && str_ends_with((string)$k, ':' . $id)) {
                throw bad('This location still has stock - transfer it away first');
            }
        }
        foreach ($d['orders'] as $o) {
            if ((int)$o['locId'] === $id) {
                throw bad('Orders were fulfilled from this location, so it cannot be deleted');
            }
        }
        foreach ($d['purchases'] as $p) {
            if ((int)$p['locId'] === $id) {
                throw bad('Stock was received here, so it cannot be deleted');
            }
        }
        removeByID($d['locations'], $id);
        return;
    }
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '') {
        throw bad('Location name is required');
    }
    $type = (($in['type'] ?? '') === 'shop') ? 'shop' : 'warehouse';
    foreach ($d['locations'] as $l) {
        if ((int)$l['id'] !== $id && strcasecmp((string)$l['name'], $name) === 0) {
            throw bad('A location with this name already exists');
        }
    }
    if ($id === 0) {
        $id = nextID($d, 'loc');
    }
    upsertByID($d['locations'], $id, ['id' => $id, 'name' => $name, 'type' => $type]);
}

function handleSaveSupplier(array &$d, array $in): ?array {
    $id = (int)($in['id'] ?? 0);
    if (!empty($in['delete'])) {
        removeByID($d['suppliers'], $id);
        return null;
    }
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '') {
        throw bad('Supplier name is required');
    }
    if ($id === 0) {
        $id = nextID($d, 'supplier');
    }
    upsertByID($d['suppliers'], $id, [
        'id' => $id,
        'name' => $name,
        'phone' => (string)($in['phone'] ?? ''),
        'address' => (string)($in['address'] ?? ''),
        'notes' => (string)($in['notes'] ?? ''),
    ]);
    return ['id' => $id];
}

function handleSaveCustomer(array &$d, array $in, array $u): array {
    $id = (int)($in['id'] ?? 0);
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '') {
        throw bad('Customer name is required');
    }
    $phone = (string)($in['phone'] ?? '');
    $pi = customerIdxByPhone($d, $phone);
    if ($pi !== null && (int)$d['customers'][$pi]['id'] !== $id) {
        throw bad('This phone number already belongs to ' . $d['customers'][$pi]['name']);
    }
    $admin = (($u['role'] ?? '') === 'admin');
    if ($id === 0) {
        $id = nextID($d, 'customer');
        $cust = [
            'id' => $id,
            'name' => $name,
            'phone' => $phone,
            'phone2' => (string)($in['phone2'] ?? ''),
            'email' => (string)($in['email'] ?? ''),
            'address' => (string)($in['address'] ?? ''),
            'city' => (string)($in['city'] ?? ''),
            'notes' => (string)($in['notes'] ?? ''),
            'blacklisted' => $admin ? !empty($in['blacklisted']) : false,
            'blackReason' => $admin ? (string)($in['blackReason'] ?? '') : '',
            'points' => $admin ? (float)($in['points'] ?? 0) : 0.0,
            'created' => lseToday(),
        ];
    } else {
        $oi = customerIdxByID($d, $id);
        if ($oi === null) {
            throw bad('Customer not found');
        }
        $old = $d['customers'][$oi];
        $cust = [
            'id' => $id,
            'name' => $name,
            'phone' => $phone,
            'phone2' => (string)($in['phone2'] ?? ''),
            'email' => (string)($in['email'] ?? ''),
            'address' => (string)($in['address'] ?? ''),
            'city' => (string)($in['city'] ?? ''),
            'notes' => (string)($in['notes'] ?? ''),
            'blacklisted' => $admin ? !empty($in['blacklisted']) : !empty($old['blacklisted']),
            'blackReason' => $admin ? (string)($in['blackReason'] ?? '') : (string)($old['blackReason'] ?? ''),
            'points' => $admin ? (float)($in['points'] ?? 0) : (float)($old['points'] ?? 0),
            'created' => (string)($old['created'] ?? lseToday()),
        ];
    }
    upsertByID($d['customers'], $id, $cust);
    return ['id' => $id];
}

function handleDeleteCustomer(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    foreach ($d['orders'] as $o) {
        if ((int)($o['customerId'] ?? 0) === $id) {
            throw bad('This customer has orders, so it cannot be deleted. Mark as blacklisted instead if needed.');
        }
    }
    removeByID($d['customers'], $id);
}

function buildOrderAndCommit(array &$d, array $in, ?array $old, array $u): array {
    $vidx = reindexVidx($d);
    $linesIn = is_array($in['lines'] ?? null) ? array_values($in['lines']) : [];
    if (count($linesIn) === 0) {
        throw bad('Add at least one item to the order');
    }
    $channel = (string)($in['channel'] ?? '');
    if (!channelKnown($d, $channel)) {
        throw bad('Choose a sales channel');
    }
    $loc = (int)($in['locId'] ?? 0);
    if ($loc === 0 && count($d['locations']) > 0) {
        $loc = (int)$d['locations'][0]['id'];
    }
    if (locByID($d, $loc) === null) {
        throw bad('Choose the location this order is fulfilled from');
    }

    $o = $old !== null ? $old : [
        'id' => 0, 'no' => '', 'invoiceNo' => '', 'invoiceDate' => '', 'dueDate' => '', 'date' => '', 'created' => lseNowStr(), 'channel' => '', 'channelRef' => '',
        'customerId' => 0, 'cName' => '', 'cPhone' => '', 'cAddress' => '', 'cCity' => '', 'locId' => 0,
        'lines' => [], 'subtotal' => 0.0, 'codeDisc' => 0.0, 'code' => '', 'manualDisc' => 0.0,
        'pointsUsed' => 0.0, 'pointsValue' => 0.0, 'vat' => 0.0, 'shipping' => 0.0, 'total' => 0.0,
        'payMethod' => 'cash', 'payments' => [], 'paid' => 0.0, 'status' => 'new', 'courierId' => 0,
        'waybill' => '', 'courierFee' => 0.0, 'codAmount' => 0.0, 'codStatus' => '', 'commission' => 0.0,
        'notes' => '', 'history' => [], 'by' => (string)$u['name'], 'pointsGiven' => 0.0,
        'returnedValue' => 0.0, 'cancelled' => false, 'cancelReason' => '',
    ];
    $o['date'] = lseFirstNonEmpty((string)($in['date'] ?? ''), (string)($o['date'] ?? ''), lseToday());
    $o['channel'] = $channel;
    $o['channelRef'] = trim((string)($in['channelRef'] ?? ''));
    $o['locId'] = $loc;
    $o['code'] = trim((string)($in['code'] ?? ''));
    $o['manualDisc'] = (float)($in['manualDisc'] ?? 0);
    $o['pointsUsed'] = (float)($in['pointsUsed'] ?? 0);
    $o['shipping'] = (float)($in['shipping'] ?? 0);
    if ($o['shipping'] < 0) {
        throw bad('Shipping cannot be negative');
    }
    $o['notes'] = trim((string)($in['notes'] ?? ''));
    $o['payMethod'] = lseValidMethod((string)($in['payMethod'] ?? 'cash'));

    $o['lines'] = [];
    foreach ($linesIn as $l) {
        $vid = (int)($l['variantId'] ?? 0);
        if (!isset($vidx[$vid])) {
            throw bad('An item on this order no longer exists');
        }
        [$pi, $vi] = $vidx[$vid];
        $p = $d['products'][$pi];
        $v = $p['variants'][$vi];
        if (empty($p['active']) && $old === null) {
            throw bad($p['name'] . ' is switched off (inactive)');
        }
        $w = (int)($l['warranty'] ?? 0);
        if ($w === 0) {
            $w = (int)($p['warrantyMonths'] ?? 0);
        }
        $o['lines'][] = [
            'variantId' => $vid,
            'name' => $p['name'],
            'sku' => $v['sku'],
            'attrs' => $v['attrs'] ?? '',
            'qty' => (int)($l['qty'] ?? 0),
            'price' => (float)($l['price'] ?? 0),
            'discount' => (float)($l['discount'] ?? 0),
            'cost' => unitCostOf($d, $vidx, $vid),
            'warranty' => $w,
        ];
    }

    $custIdx = null;
    $inCustID = (int)($in['customerId'] ?? 0);
    $inPhone = (string)($in['cPhone'] ?? '');
    if ($inCustID !== 0) {
        $custIdx = customerIdxByID($d, $inCustID);
        if ($custIdx === null) {
            throw bad('Customer not found');
        }
    } else {
        $custIdx = customerIdxByPhone($d, $inPhone);
    }
    $cust = $custIdx !== null ? $d['customers'][$custIdx] : null;
    $name = trim((string)($in['cName'] ?? ''));
    if ($cust !== null) {
        $name = lseFirstNonEmpty($name, (string)$cust['name']);
    }
    if ($name === '' && $o['channel'] !== 'shop') {
        throw bad('Customer name is required');
    }
    if ($name === '') {
        $name = 'Walk-in customer';
    }
    if ($cust !== null && !empty($cust['blacklisted']) && empty($in['force']) && ($old === null || (int)$old['customerId'] !== (int)$cust['id'])) {
        throw bad('BLACKLISTED: ' . $cust['name'] . ' is blacklisted (' . ($cust['blackReason'] ?? '') . ')');
    }
    $o['cName'] = $name;
    $o['cPhone'] = trim($inPhone);
    $o['cAddress'] = trim((string)($in['cAddress'] ?? ''));
    $o['cCity'] = trim((string)($in['cCity'] ?? ''));
    if ($cust !== null) {
        $o['cPhone'] = lseFirstNonEmpty($o['cPhone'], (string)($cust['phone'] ?? ''));
        $o['cAddress'] = lseFirstNonEmpty($o['cAddress'], (string)($cust['address'] ?? ''));
        $o['cCity'] = lseFirstNonEmpty($o['cCity'], (string)($cust['city'] ?? ''));
    }
    if ($o['pointsUsed'] > 0) {
        if ($cust === null) {
            throw bad('Loyalty points need a saved customer');
        }
        $avail = (float)($cust['points'] ?? 0);
        if ($old !== null && (int)$old['customerId'] === (int)$cust['id']) {
            $avail += (float)($old['pointsUsed'] ?? 0);
        }
        if ($o['pointsUsed'] > $avail) {
            throw bad(sprintf('Customer only has %.0f points', $avail));
        }
    }
    $inPaid = (float)($in['paid'] ?? 0);
    if ($inPaid < 0) {
        throw bad('Paid amount cannot be negative');
    }
    if ($old !== null && empty($old['cancelled'])) {
        restoreOrder($d, $vidx, $old, 'edit', (string)$u['name']);
    }
    if ($o['no'] === '') {
        $o['no'] = nextNumber($d, 'order', (string)($d['settings']['orderPrefix'] ?? 'ORD-'));
        $o['id'] = nextID($d, 'orderid');
    }
    computeOrder($d, $o);
    deductOrder($d, $vidx, $o, (string)$u['name']);

    if ($old === null) {
        if ($inPaid > $o['total'] + 0.005) {
            throw bad('Paid amount is more than the order total');
        }
        $o['payments'] = [];
        $o['paid'] = 0.0;
        if ($inPaid > 0) {
            $o['payments'][] = ['date' => lseToday(), 'amount' => $inPaid, 'method' => $o['payMethod'], 'note' => 'At order', 'by' => (string)$u['name']];
            $o['paid'] = $inPaid;
        }
        $st = (string)($in['status'] ?? 'new');
        if (!isset(LSE_STATUS_IDX[$st])) {
            $st = 'new';
        }
        $o['status'] = $st;
        $o['history'] = [['at' => lseNowStr(), 'status' => $st, 'note' => 'Order created', 'by' => (string)$u['name']]];
    } elseif ((float)$o['paid'] > $o['total'] + 0.005) {
        throw bad(sprintf('Order total is now less than what was already paid (%.2f). Record a refund first.', (float)$o['paid']));
    }

    if (!empty($in['courierId'])) {
        $o['courierId'] = (int)$in['courierId'];
        $o['waybill'] = trim((string)($in['waybill'] ?? ''));
        $o['courierFee'] = (float)($in['courierFee'] ?? 0);
    }
    if (!empty($o['courierId'])) {
        $o['waybill'] = lseFirstNonEmpty(trim((string)($in['waybill'] ?? '')), (string)($o['waybill'] ?? ''));
    }
    if (($o['codStatus'] ?? '') === 'remitted' && $old !== null && abs($o['total'] - (float)$old['total']) > 0.005) {
        throw bad('COD for this order is already remitted - the total cannot change');
    }
    if (empty($o['invoiceNo']) && (!empty($in['issueInvoice']) || ($o['status'] ?? '') === 'delivered')) {
        $o['invoiceNo'] = nextNumber($d, 'inv', lseFirstNonEmpty((string)($d['settings']['invPrefix'] ?? ''), 'INV-'));
        $o['invoiceDate'] = $o['date'];
    }
    $dueIn = trim((string)($in['dueDate'] ?? ''));
    if ($dueIn !== '') {
        $o['dueDate'] = $dueIn;
    } elseif (empty($o['dueDate']) && $o['payMethod'] === 'credit' && (int)($d['settings']['creditDays'] ?? 0) > 0) {
        $days = (int)$d['settings']['creditDays'];
        $o['dueDate'] = date('Y-m-d', strtotime($o['date'] . " +{$days} days"));
    }
    refreshCod($o);

    // Commit customer, points, code usage
    if (($custIdx === null && trim($inPhone) !== '') || ($custIdx === null && trim((string)($in['cName'] ?? '')) !== '' && $o['channel'] !== 'shop')) {
        $d['customers'][] = [
            'id' => nextID($d, 'customer'),
            'name' => $o['cName'],
            'phone' => $o['cPhone'],
            'phone2' => '',
            'email' => '',
            'address' => $o['cAddress'],
            'city' => $o['cCity'],
            'notes' => '',
            'blacklisted' => false,
            'blackReason' => '',
            'points' => 0.0,
            'created' => lseToday(),
        ];
        $custIdx = count($d['customers']) - 1;
    }
    if ($custIdx !== null) {
        $o['customerId'] = (int)$d['customers'][$custIdx]['id'];
    }
    if ($old !== null) {
        $oci = customerIdxByID($d, (int)($old['customerId'] ?? 0));
        if ($oci !== null) {
            $d['customers'][$oci]['points'] = (float)($d['customers'][$oci]['points'] ?? 0) + (float)($old['pointsUsed'] ?? 0);
        }
        if (!empty($old['code'])) {
            $dci = findCodeIdx($d, (string)$old['code']);
            if ($dci !== null && (int)$d['codes'][$dci]['used'] > 0) {
                $d['codes'][$dci]['used']--;
            }
        }
    }
    if ($custIdx !== null && $o['pointsUsed'] > 0) {
        $d['customers'][$custIdx]['points'] = (float)($d['customers'][$custIdx]['points'] ?? 0) - $o['pointsUsed'];
    }
    if (!empty($o['code'])) {
        $dci = findCodeIdx($d, (string)$o['code']);
        if ($dci !== null) {
            $d['codes'][$dci]['used'] = (int)($d['codes'][$dci]['used'] ?? 0) + 1;
        }
    }
    awardPoints($d, $o);
    return $o;
}

function handleSaveOrder(array &$d, array $in, array $u): array {
    return runAtomic($d, function (array &$d) use ($in, $u): array {
        $id = (int)($in['id'] ?? 0);
        $oldIdx = null;
        $old = null;
        if ($id !== 0) {
            $oldIdx = orderIdxByID($d, $id);
            if ($oldIdx === null) {
                throw bad('Order not found');
            }
            $old = $d['orders'][$oldIdx];
            if (!empty($old['cancelled'])) {
                throw bad('This order is cancelled');
            }
            if (($u['role'] ?? '') !== 'admin' && (LSE_STATUS_IDX[$old['status']] ?? 0) > 1) {
                throw bad('Only the Owner/Admin can edit an order that is already packed or shipped');
            }
            if (($old['status'] ?? '') === 'returned') {
                throw bad('This order was returned');
            }
        }
        $o = buildOrderAndCommit($d, $in, $old, $u);
        if ($oldIdx !== null) {
            $d['orders'][$oldIdx] = $o;
        } else {
            $d['orders'][] = $o;
        }
        return ['id' => (int)$o['id'], 'no' => $o['no']];
    });
}

function handleOrderStatus(array &$d, array $in, array $u): void {
    runAtomic($d, function (array &$d) use ($in, $u): void {
        $vidx = reindexVidx($d);
        $oi = orderIdxByID($d, (int)($in['id'] ?? 0));
        if ($oi === null) {
            throw bad('Order not found');
        }
        $o = &$d['orders'][$oi];
        $admin = (($u['role'] ?? '') === 'admin');
        $cur = !empty($o['cancelled']) ? 'cancelled' : (string)$o['status'];
        $status = (string)($in['status'] ?? '');
        $courierID = (int)($in['courierId'] ?? 0);
        if ($status === $cur && $courierID === 0) {
            throw bad("Order is already {$cur}");
        }
        if ($status === 'cancelled') {
            if ($cur === 'delivered' || $cur === 'returned') {
                throw bad('A delivered order cannot be cancelled - record a return instead');
            }
            if (($o['codStatus'] ?? '') === 'remitted' || ((float)($o['paid'] ?? 0) > 0.005 && !$admin)) {
                throw bad('This order has payments - ask the Owner/Admin to cancel it');
            }
            $reason = trim((string)($in['reason'] ?? ''));
            if ($reason === '') {
                throw bad('Enter a cancel reason');
            }
            restoreOrder($d, $vidx, $o, 'cancel', (string)$u['name']);
            $o['cancelled'] = true;
            $o['cancelReason'] = $reason;
            $o['status'] = 'cancelled';
            $ci = customerIdxByID($d, (int)($o['customerId'] ?? 0));
            if ($ci !== null) {
                $d['customers'][$ci]['points'] = (float)($d['customers'][$ci]['points'] ?? 0) + (float)($o['pointsUsed'] ?? 0);
            }
            if (!empty($o['code'])) {
                $dci = findCodeIdx($d, (string)$o['code']);
                if ($dci !== null && (int)$d['codes'][$dci]['used'] > 0) {
                    $d['codes'][$dci]['used']--;
                }
            }
            $o['codAmount'] = 0.0;
            $o['codStatus'] = '';
        } elseif ($status === 'returned') {
            if (!$admin) {
                throw bad('Use Returns to record a return');
            }
            $o['status'] = 'returned';
        } else {
            if (!isset(LSE_STATUS_IDX[$status])) {
                throw bad('Unknown status');
            }
            if ($cur === 'returned') {
                throw bad('A returned order cannot be reopened');
            }
            if ($cur === 'cancelled') {
                if (!$admin) {
                    throw bad('Only the Owner/Admin can reopen a cancelled order');
                }
                deductOrder($d, $vidx, $o, (string)$u['name']);
                $o['cancelled'] = false;
                $o['cancelReason'] = '';
                $ci = customerIdxByID($d, (int)($o['customerId'] ?? 0));
                if ($ci !== null) {
                    $d['customers'][$ci]['points'] = (float)($d['customers'][$ci]['points'] ?? 0) - (float)($o['pointsUsed'] ?? 0);
                }
                if (!empty($o['code'])) {
                    $dci = findCodeIdx($d, (string)$o['code']);
                    if ($dci !== null) {
                        $d['codes'][$dci]['used'] = (int)($d['codes'][$dci]['used'] ?? 0) + 1;
                    }
                }
            } elseif (LSE_STATUS_IDX[$status] < LSE_STATUS_IDX[$cur] && !$admin) {
                throw bad('Only the Owner/Admin can move an order backwards');
            }
            $o['status'] = $status;
            if ($status === 'shipped' && (int)($o['courierId'] ?? 0) === 0 && $courierID === 0 && ($o['channel'] ?? '') !== 'shop') {
                throw bad('Choose the courier / rider before marking as shipped');
            }
        }
        if ($courierID !== 0) {
            $c = null;
            foreach ($d['couriers'] as $cr) {
                if ((int)$cr['id'] === $courierID) {
                    $c = $cr;
                    break;
                }
            }
            if ($c === null) {
                throw bad('Courier not found');
            }
            if (($o['codStatus'] ?? '') === 'remitted' && (int)$o['courierId'] !== $courierID) {
                throw bad('COD already remitted by another courier');
            }
            $o['courierId'] = $courierID;
            $w = trim((string)($in['waybill'] ?? ''));
            if ($w !== '') {
                $o['waybill'] = $w;
            }
            $fee = (float)($in['courierFee'] ?? 0);
            if ($fee > 0) {
                $o['courierFee'] = $fee;
            } elseif ((float)($o['courierFee'] ?? 0) == 0.0) {
                $o['courierFee'] = (float)($c['fee'] ?? 0);
            }
        }
        $note = lseFirstNonEmpty((string)($in['reason'] ?? ''), (string)($in['note'] ?? ''));
        $o['history'][] = ['at' => lseNowStr(), 'status' => $o['status'], 'note' => $note, 'by' => (string)$u['name']];
        if ($o['status'] === 'delivered' && empty($o['invoiceNo']) && empty($o['cancelled'])) {
            $o['invoiceNo'] = nextNumber($d, 'inv', lseFirstNonEmpty((string)($d['settings']['invPrefix'] ?? ''), 'INV-'));
            $o['invoiceDate'] = lseToday();
        }
        refreshCod($o);
        awardPoints($d, $o);
    });
}

function handleOrderPayment(array &$d, array $in, array $u): void {
    $oi = orderIdxByID($d, (int)($in['id'] ?? 0));
    if ($oi === null) {
        throw bad('Order not found');
    }
    $o = &$d['orders'][$oi];
    if (!empty($o['cancelled'])) {
        throw bad('This order is cancelled');
    }
    $amt = (float)($in['amount'] ?? 0);
    if ($amt <= 0) {
        throw bad('Enter an amount');
    }
    $bal = lseRound2((float)$o['total'] - (float)($o['returnedValue'] ?? 0) - (float)($o['paid'] ?? 0));
    if ($amt > $bal + 0.005) {
        throw bad(sprintf('Amount is more than the balance (%.2f)', max($bal, 0.0)));
    }
    if (($o['codStatus'] ?? '') === 'remitted') {
        throw bad('COD for this order was already received through a remittance');
    }
    $o['payments'][] = [
        'date' => lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday()),
        'amount' => $amt,
        'method' => lseValidMethod((string)($in['method'] ?? 'cash')),
        'note' => (string)($in['note'] ?? ''),
        'by' => (string)$u['name'],
    ];
    $o['paid'] = lseRound2((float)$o['paid'] + $amt);
    refreshCod($o);
}

function handleIssueInvoice(array &$d, array $in, array $u): array {
    $oi = orderIdxByID($d, (int)($in['id'] ?? 0));
    if ($oi === null) {
        throw bad('Order not found');
    }
    $o = &$d['orders'][$oi];
    if (!empty($o['cancelled'])) {
        throw bad('Cannot issue an invoice for a cancelled order');
    }
    if (empty($o['invoiceNo'])) {
        $o['invoiceNo'] = nextNumber($d, 'inv', lseFirstNonEmpty((string)($d['settings']['invPrefix'] ?? ''), 'INV-'));
        $o['invoiceDate'] = lseToday();
        $o['history'][] = ['at' => lseNowStr(), 'status' => $o['status'], 'note' => 'Invoice ' . $o['invoiceNo'] . ' issued', 'by' => (string)$u['name']];
    }
    return ['invoiceNo' => (string)$o['invoiceNo'], 'invoiceDate' => (string)$o['invoiceDate']];
}

function handleDeleteOrder(array &$d, array $in, array $u): void {
    runAtomic($d, function (array &$d) use ($in, $u): void {
        $vidx = reindexVidx($d);
        $id = (int)($in['id'] ?? 0);
        $oi = orderIdxByID($d, $id);
        if ($oi === null) {
            throw bad('Order not found');
        }
        $o = $d['orders'][$oi];
        if (($o['codStatus'] ?? '') === 'remitted') {
            throw bad('Remove the COD remittance that includes this order first');
        }
        foreach ($d['returns'] as $rt) {
            if ((int)$rt['orderId'] === (int)$o['id']) {
                throw bad('This order has returns recorded, so it cannot be deleted');
            }
        }
        if (empty($o['cancelled'])) {
            restoreOrder($d, $vidx, $o, 'cancel', (string)$u['name']);
            $ci = customerIdxByID($d, (int)($o['customerId'] ?? 0));
            if ($ci !== null) {
                $d['customers'][$ci]['points'] = (float)($d['customers'][$ci]['points'] ?? 0) + (float)($o['pointsUsed'] ?? 0) - (float)($o['pointsGiven'] ?? 0);
            }
            if (!empty($o['code'])) {
                $dci = findCodeIdx($d, (string)$o['code']);
                if ($dci !== null && (int)$d['codes'][$dci]['used'] > 0) {
                    $d['codes'][$dci]['used']--;
                }
            }
        }
        removeByID($d['orders'], $id);
    });
}

function handleImportOrders(array &$d, array $in, array $u): array {
    $vidx = reindexVidx($d);
    $bySKU = [];
    foreach ($d['products'] as $p) {
        foreach ($p['variants'] ?? [] as $v) {
            $bySKU[strtolower((string)$v['sku'])] = (int)$v['id'];
        }
    }
    $created = 0;
    $errs = [];
    foreach ($in['orders'] ?? [] as $io) {
        $oi = $io;
        $oi['lines'] = [];
        $bad1 = '';
        foreach ($io['lines'] ?? [] as $l) {
            $sku = trim((string)($l['sku'] ?? ''));
            $vid = $bySKU[strtolower($sku)] ?? null;
            if ($vid === null) {
                $bad1 = 'Unknown SKU: ' . ($l['sku'] ?? '');
                break;
            }
            $price = (float)($l['price'] ?? 0);
            if ($price == 0.0) {
                [$pi, $vi] = $vidx[$vid];
                $price = (float)$d['products'][$pi]['variants'][$vi]['price'];
            }
            $oi['lines'][] = ['variantId' => $vid, 'qty' => (int)($l['qty'] ?? 0), 'price' => $price];
        }
        if ($bad1 !== '') {
            $errs[] = ['row' => (int)($io['row'] ?? 0), 'ref' => (string)($oi['channelRef'] ?? ''), 'error' => $bad1];
            continue;
        }
        $chRef = (string)($oi['channelRef'] ?? '');
        if ($chRef !== '') {
            $dup = false;
            foreach ($d['orders'] as $o) {
                if (($o['channel'] ?? '') === ($oi['channel'] ?? '') && ($o['channelRef'] ?? '') === $chRef) {
                    $dup = true;
                    break;
                }
            }
            if ($dup) {
                $errs[] = ['row' => (int)($io['row'] ?? 0), 'ref' => $chRef, 'error' => 'Already imported'];
                continue;
            }
        }
        $oi['force'] = true;
        try {
            runAtomic($d, function (array &$d) use ($oi, $u): void {
                $o = buildOrderAndCommit($d, $oi, null, $u);
                $d['orders'][] = $o;
            });
            $created++;
        } catch (Throwable $e) {
            $errs[] = ['row' => (int)($io['row'] ?? 0), 'ref' => $chRef, 'error' => $e->getMessage()];
        }
    }
    return ['created' => $created, 'errors' => $errs];
}

function handleSaveReturn(array &$d, array $in, array $u): void {
    runAtomic($d, function (array &$d) use ($in, $u): void {
        $vidx = reindexVidx($d);
        $oi = orderIdxByID($d, (int)($in['orderId'] ?? 0));
        if ($oi === null) {
            throw bad('Choose the order');
        }
        $o = &$d['orders'][$oi];
        if (!empty($o['cancelled'])) {
            throw bad('This order was cancelled');
        }
        if ((LSE_STATUS_IDX[$o['status']] ?? -1) < 3 && ($o['status'] ?? '') !== 'returned') {
            throw bad('The order has not been shipped yet - cancel it instead of recording a return');
        }
        $kind = in_array($in['kind'] ?? '', ['exchange', 'refund', 'dispute'], true) ? $in['kind'] : 'return';
        $returned = [];
        foreach ($d['returns'] as $rt) {
            if ((int)$rt['orderId'] === (int)$o['id']) {
                foreach ($rt['lines'] ?? [] as $l) {
                    $vid = (int)$l['variantId'];
                    $returned[$vid] = ($returned[$vid] ?? 0) + (int)$l['qty'];
                }
            }
        }
        $ordered = [];
        foreach ($o['lines'] as $l) {
            $vid = (int)$l['variantId'];
            $ordered[$vid] = ($ordered[$vid] ?? 0) + (int)$l['qty'];
        }
        $lines = is_array($in['lines'] ?? null) ? array_values($in['lines']) : [];
        if (count($lines) === 0 && $kind !== 'refund' && $kind !== 'dispute') {
            throw bad('Choose the items being returned');
        }
        foreach ($lines as $i => $l) {
            $vid = (int)($l['variantId'] ?? 0);
            $qty = (int)($l['qty'] ?? 0);
            if ($qty <= 0) {
                throw bad('Return quantity must be 1 or more');
            }
            if ($qty + ($returned[$vid] ?? 0) > ($ordered[$vid] ?? 0)) {
                throw bad('Cannot return more than was ordered');
            }
            $name = (string)($l['name'] ?? '');
            if (isset($vidx[$vid])) {
                [$pi, $vi] = $vidx[$vid];
                $name = $d['products'][$pi]['name'] . ' ' . ($d['products'][$pi]['variants'][$vi]['attrs'] ?? '');
            }
            $lines[$i]['variantId'] = $vid;
            $lines[$i]['qty'] = $qty;
            $lines[$i]['name'] = $name;
            $lines[$i]['reason'] = (string)($l['reason'] ?? '');
            $lines[$i]['restock'] = !empty($l['restock']);
            $returned[$vid] = ($returned[$vid] ?? 0) + $qty;
        }
        $refund = (float)($in['refund'] ?? 0);
        if ($refund < 0 || $refund > (float)$o['paid'] + 0.005) {
            throw bad(sprintf('Refund cannot be more than what the customer paid (%.2f)', (float)$o['paid']));
        }
        $ret = [
            'id' => nextID($d, 'return'),
            'no' => nextNumber($d, 'ret', 'RET-'),
            'date' => lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday()),
            'orderId' => (int)$o['id'],
            'orderNo' => (string)$o['no'],
            'kind' => $kind,
            'lines' => $lines,
            'refund' => $refund,
            'refundMethod' => lseValidMethod((string)($in['refundMethod'] ?? 'cash')),
            'note' => (string)($in['note'] ?? ''),
            'by' => (string)$u['name'],
        ];
        $retVal = 0.0;
        foreach ($lines as $l) {
            foreach ($o['lines'] as $ol) {
                if ((int)$ol['variantId'] === $l['variantId'] && (int)$ol['qty'] > 0) {
                    $retVal += ((float)$ol['price'] - (float)$ol['discount'] / (int)$ol['qty']) * $l['qty'];
                    break;
                }
            }
        }
        if (count($lines) === 0) {
            $retVal = $refund;
        }
        $o['returnedValue'] = lseRound2((float)($o['returnedValue'] ?? 0) + $retVal);
        foreach ($lines as $l) {
            if ($l['restock']) {
                foreach (componentsOf($d, $vidx, $l['variantId'], $l['qty']) as $c) {
                    addStock($d, $c['v'], (int)$o['locId'], $c['qty'], 'return', $ret['no'], $l['reason'], $c['cost'], (string)$u['name']);
                }
            }
        }
        if ($refund > 0) {
            $o['payments'][] = ['date' => $ret['date'], 'amount' => -$refund, 'method' => $ret['refundMethod'], 'note' => 'Refund ' . $ret['no'], 'by' => (string)$u['name']];
            $o['paid'] = lseRound2((float)$o['paid'] - $refund);
            if ((float)($o['pointsGiven'] ?? 0) > 0 && (float)$o['total'] > 0) {
                $ci = customerIdxByID($d, (int)($o['customerId'] ?? 0));
                if ($ci !== null) {
                    $back = floor((float)$o['pointsGiven'] * $refund / (float)$o['total']);
                    $d['customers'][$ci]['points'] = (float)($d['customers'][$ci]['points'] ?? 0) - $back;
                }
            }
        }
        $full = true;
        foreach ($ordered as $v => $q) {
            if (($returned[$v] ?? 0) < $q) {
                $full = false;
            }
        }
        if ($full && $kind !== 'exchange' && $kind !== 'dispute') {
            $o['status'] = 'returned';
            $o['history'][] = ['at' => lseNowStr(), 'status' => 'returned', 'note' => $ret['no'], 'by' => (string)$u['name']];
        } else {
            $lbl = ($kind === 'dispute') ? 'Dispute ' : 'Return ';
            $o['history'][] = ['at' => lseNowStr(), 'status' => $o['status'], 'note' => $lbl . $ret['no'] . ($ret['note'] ? ' - ' . $ret['note'] : ''), 'by' => (string)$u['name']];
        }
        $d['returns'][] = $ret;
    });
}

function handleSaveCourier(array &$d, array $in): ?array {
    $id = (int)($in['id'] ?? 0);
    if (!empty($in['delete'])) {
        foreach ($d['orders'] as $o) {
            if ((int)($o['courierId'] ?? 0) === $id) {
                foreach ($d['couriers'] as $i => $c) {
                    if ((int)$c['id'] === $id) {
                        $d['couriers'][$i]['active'] = false;
                    }
                }
                return ['deactivated' => true];
            }
        }
        removeByID($d['couriers'], $id);
        return null;
    }
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '') {
        throw bad('Name is required');
    }
    $kind = (($in['kind'] ?? '') === 'rider') ? 'rider' : 'courier';
    $fee = (float)($in['fee'] ?? 0);
    $codPct = (float)($in['codPct'] ?? 0);
    if ($fee < 0 || $codPct < 0 || $codPct > 100) {
        throw bad('Check the fee and COD %');
    }
    if ($id === 0) {
        $id = nextID($d, 'courier');
    }
    upsertByID($d['couriers'], $id, [
        'id' => $id,
        'name' => $name,
        'kind' => $kind,
        'phone' => (string)($in['phone'] ?? ''),
        'fee' => $fee,
        'codPct' => $codPct,
        'active' => array_key_exists('active', $in) ? !empty($in['active']) : true,
        'notes' => (string)($in['notes'] ?? ''),
    ]);
    return null;
}

function handleSaveRemit(array &$d, array $in, array $u): void {
    $items = is_array($in['items'] ?? null) ? array_values($in['items']) : [];
    if (count($items) === 0) {
        throw bad('Select the orders in this settlement');
    }
    $courierID = (int)($in['courierId'] ?? 0);
    $received = (float)($in['received'] ?? 0);
    if ($received < 0) {
        throw bad('Received amount cannot be negative');
    }
    $rm = [
        'id' => nextID($d, 'remit'),
        'date' => lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday()),
        'courierId' => $courierID,
        'orderIds' => [],
        'codTotal' => 0.0,
        'fees' => 0.0,
        'received' => $received,
        'note' => (string)($in['note'] ?? ''),
        'by' => (string)$u['name'],
    ];
    $idxs = [];
    foreach ($items as $it) {
        $oid = (int)($it['orderId'] ?? 0);
        $fee = (float)($it['fee'] ?? 0);
        $oi = orderIdxByID($d, $oid);
        if ($oi === null || ($d['orders'][$oi]['codStatus'] ?? '') !== 'pending' || ($d['orders'][$oi]['status'] ?? '') !== 'delivered' || (int)$d['orders'][$oi]['courierId'] !== $courierID) {
            throw bad("Order {$oid} is not a delivered, unsettled COD order of this courier");
        }
        if ($fee < 0) {
            throw bad('Fee cannot be negative');
        }
        $idxs[] = [$oi, $fee];
        $rm['orderIds'][] = $oid;
        $rm['codTotal'] += (float)$d['orders'][$oi]['codAmount'];
        $rm['fees'] += $fee;
    }
    $rm['codTotal'] = lseRound2($rm['codTotal']);
    $rm['fees'] = lseRound2($rm['fees']);
    foreach ($idxs as [$oi, $fee]) {
        $cod = (float)$d['orders'][$oi]['codAmount'];
        $d['orders'][$oi]['payments'][] = ['date' => $rm['date'], 'amount' => $cod, 'method' => 'cod', 'note' => 'REMIT#' . $rm['id'], 'by' => (string)$u['name']];
        $d['orders'][$oi]['paid'] = lseRound2((float)$d['orders'][$oi]['paid'] + $cod);
        $d['orders'][$oi]['codStatus'] = 'remitted';
        $d['orders'][$oi]['courierFee'] = $fee;
    }
    $d['remits'][] = $rm;
}

function handleDeleteRemit(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    $rm = null;
    foreach ($d['remits'] as $r) {
        if ((int)$r['id'] === $id) {
            $rm = $r;
            break;
        }
    }
    if ($rm === null) {
        throw bad('Not found');
    }
    $tag = 'REMIT#' . $rm['id'];
    foreach ($rm['orderIds'] ?? [] as $oid) {
        $oi = orderIdxByID($d, (int)$oid);
        if ($oi === null) {
            continue;
        }
        $keep = [];
        foreach ($d['orders'][$oi]['payments'] ?? [] as $p) {
            if (($p['note'] ?? '') === $tag) {
                $d['orders'][$oi]['paid'] = lseRound2((float)$d['orders'][$oi]['paid'] - (float)$p['amount']);
            } else {
                $keep[] = $p;
            }
        }
        $d['orders'][$oi]['payments'] = $keep;
        $d['orders'][$oi]['codStatus'] = '';
        refreshCod($d['orders'][$oi]);
    }
    removeByID($d['remits'], $id);
}

function handleSaveAd(array &$d, array $in): void {
    $amt = (float)($in['amount'] ?? 0);
    if ($amt <= 0) {
        throw bad('Enter the amount spent');
    }
    $ch = (string)($in['channel'] ?? '');
    if (!channelKnown($d, $ch)) {
        throw bad('Choose the channel');
    }
    $id = (int)($in['id'] ?? 0);
    if ($id === 0) {
        $id = nextID($d, 'ad');
    }
    upsertByID($d['ads'], $id, [
        'id' => $id,
        'date' => lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday()),
        'channel' => $ch,
        'campaign' => (string)($in['campaign'] ?? ''),
        'amount' => $amt,
        'note' => (string)($in['note'] ?? ''),
    ]);
}

function handleSaveExpense(array &$d, array $in, array $u): void {
    $title = trim((string)($in['title'] ?? ''));
    if ($title === '') {
        throw bad('Enter expense description');
    }
    $amt = (float)($in['amount'] ?? 0);
    if ($amt <= 0) {
        throw bad('Enter the expense amount');
    }
    $id = (int)($in['id'] ?? 0);
    if ($id === 0) {
        $id = nextID($d, 'expense');
    }
    upsertByID($d['expenses'], $id, [
        'id' => $id,
        'date' => lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday()),
        'category' => lseFirstNonEmpty((string)($in['category'] ?? ''), 'Other'),
        'title' => $title,
        'amount' => $amt,
        'method' => lseValidMethod((string)($in['method'] ?? 'cash')),
        'note' => (string)($in['note'] ?? ''),
        'by' => (string)$u['name'],
    ]);
}

function handleSaveCode(array &$d, array $in): void {
    $code = strtoupper(trim((string)($in['code'] ?? '')));
    if ($code === '' || str_contains($code, ' ')) {
        throw bad('Enter a code without spaces');
    }
    $type = (($in['type'] ?? '') === 'fixed') ? 'fixed' : 'percent';
    $val = (float)($in['value'] ?? 0);
    if ($val <= 0 || ($type === 'percent' && $val > 100)) {
        throw bad('Check the discount value');
    }
    $id = (int)($in['id'] ?? 0);
    foreach ($d['codes'] as $c) {
        if ((int)$c['id'] !== $id && strcasecmp((string)$c['code'], $code) === 0) {
            throw bad('This code already exists');
        }
    }
    $used = 0;
    if ($id === 0) {
        $id = nextID($d, 'code');
    } else {
        foreach ($d['codes'] as $c) {
            if ((int)$c['id'] === $id) {
                $used = (int)($c['used'] ?? 0);
            }
        }
    }
    upsertByID($d['codes'], $id, [
        'id' => $id,
        'code' => $code,
        'type' => $type,
        'value' => $val,
        'minTotal' => (float)($in['minTotal'] ?? 0),
        'maxUses' => (int)($in['maxUses'] ?? 0),
        'used' => $used,
        'expiry' => (string)($in['expiry'] ?? ''),
        'active' => array_key_exists('active', $in) ? !empty($in['active']) : true,
    ]);
}

function handleSaveSettings(array &$d, array $in): void {
    $st = array_merge($d['settings'], $in);
    $st['businessName'] = trim((string)($st['businessName'] ?? ''));
    if ($st['businessName'] === '') {
        throw bad('Business name is required');
    }
    $st['thermalWidth'] = ((int)($st['thermalWidth'] ?? 80) === 58) ? 58 : 80;
    $ls = trim((string)($st['labelSize'] ?? 'A6'));
    if (in_array($ls, ['A6', 'A5', '4x6', '100x100', '80x50', '58x40', '50x25', '40x30', '38x25'], true)) {
        $st['labelSize'] = $ls;
    } elseif (preg_match('/^(\d{2,3})x(\d{2,3})$/i', $ls, $m) && (int)$m[1] >= 25 && (int)$m[1] <= 250 && (int)$m[2] >= 15 && (int)$m[2] <= 300) {
        $st['labelSize'] = ((int)$m[1]) . 'x' . ((int)$m[2]);
    } else {
        $st['labelSize'] = 'A6';
    }
    $st['defaultLang'] = (($st['defaultLang'] ?? '') === 'si') ? 'si' : 'en';
    $st['orderPrefix'] = lseFirstNonEmpty((string)($st['orderPrefix'] ?? ''), 'ORD-');
    $st['poPrefix'] = lseFirstNonEmpty((string)($st['poPrefix'] ?? ''), 'PO-');
    $st['grnPrefix'] = lseFirstNonEmpty((string)($st['grnPrefix'] ?? ''), 'GRN-');
    $st['invPrefix'] = lseFirstNonEmpty((string)($st['invPrefix'] ?? ''), 'INV-');
    $st['quoPrefix'] = lseFirstNonEmpty((string)($st['quoPrefix'] ?? ''), 'QUO-');
    $st['creditDays'] = max(0, (int)($st['creditDays'] ?? 14));
    $st['vatRate'] = (float)($st['vatRate'] ?? 0);
    if ($st['vatRate'] < 0 || $st['vatRate'] > 100) {
        throw bad('VAT rate must be between 0 and 100');
    }
    $st['warrantyMonths'] = max(0, (int)($st['warrantyMonths'] ?? 0));
    if ((float)($st['loyaltyEarnPer'] ?? 0) < 0 || (float)($st['loyaltyValue'] ?? 0) < 0) {
        throw bad('Loyalty values cannot be negative');
    }
    if (strlen((string)($st['logo'] ?? '')) > 2000000) {
        throw bad('Logo image is too large (max ~1.5 MB)');
    }
    $chs = is_array($st['channels'] ?? null) ? array_values($st['channels']) : [];
    if (count($chs) === 0) {
        throw bad('Keep at least one sales channel');
    }
    $keys = [];
    foreach ($chs as $i => $c) {
        $name = trim((string)($c['name'] ?? ''));
        $key = strtolower(trim((string)($c['key'] ?? '')));
        if ($name === '') {
            throw bad('Every channel needs a name');
        }
        if ($key === '') {
            $key = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $name) ?? '');
            if ($key === '') {
                $key = 'ch' . ($i + 1);
            }
        }
        if (!empty($keys[$key])) {
            throw bad('Two channels share the key "' . $key . '"');
        }
        $keys[$key] = true;
        $comm = (float)($c['commission'] ?? 0);
        $fixed = (float)($c['fixedFee'] ?? 0);
        if ($comm < 0 || $comm > 100 || $fixed < 0) {
            throw bad('Check commission for ' . $name);
        }
        $chs[$i] = ['key' => $key, 'name' => $name, 'commission' => $comm, 'fixedFee' => $fixed];
    }
    foreach ($d['orders'] as $o) {
        if (empty($keys[(string)$o['channel']])) {
            throw bad('Channel "' . $o['channel'] . '" is used by existing orders and cannot be removed');
        }
    }
    $st['channels'] = $chs;
    $d['settings'] = $st;
}

function handleSaveUser(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    $login = trim((string)($in['login'] ?? ''));
    $name = trim((string)($in['name'] ?? ''));
    if ($login === '' || $name === '') {
        throw bad('Name and username are required');
    }
    $role = (($in['role'] ?? '') === 'admin') ? 'admin' : 'sales';
    $active = !empty($in['active']);
    foreach ($d['users'] as $x) {
        if ((int)$x['id'] !== $id && strcasecmp((string)$x['login'], $login) === 0) {
            throw bad('This username is already used');
        }
    }
    $targetIdx = null;
    if ($id !== 0) {
        foreach ($d['users'] as $i => $x) {
            if ((int)$x['id'] === $id) {
                $targetIdx = $i;
                break;
            }
        }
        if ($targetIdx === null) {
            throw bad('User not found');
        }
    }
    $admins = 0;
    foreach ($d['users'] as $i => $x) {
        if (!empty($x['active']) && ($x['role'] ?? '') === 'admin' && ($targetIdx === null || $i !== $targetIdx)) {
            $admins++;
        }
    }
    if ((!$active || $role !== 'admin') && $admins === 0) {
        throw bad('There must be at least one active Owner/Admin');
    }
    $pw = (string)($in['password'] ?? '');
    if ($targetIdx === null) {
        if (strlen($pw) < 4) {
            throw bad('Password must be at least 4 characters');
        }
        $salt = lseRandHex(8);
        $d['users'][] = [
            'id' => nextID($d, 'user'),
            'name' => $name,
            'login' => $login,
            'role' => $role,
            'salt' => $salt,
            'hash' => lseHashPw($pw, $salt),
            'active' => true,
            'lang' => $d['settings']['defaultLang'] ?? 'en',
            'created' => lseNowStr(),
        ];
        return;
    }
    $d['users'][$targetIdx]['name'] = $name;
    $d['users'][$targetIdx]['login'] = $login;
    $d['users'][$targetIdx]['role'] = $role;
    $d['users'][$targetIdx]['active'] = $active;
    if ($pw !== '') {
        if (strlen($pw) < 4) {
            throw bad('Password must be at least 4 characters');
        }
        $salt = lseRandHex(8);
        $d['users'][$targetIdx]['salt'] = $salt;
        $d['users'][$targetIdx]['hash'] = lseHashPw($pw, $salt);
    }
}

function handleSaveQuotation(array &$d, array $in, array $u): array {
    $vidx = reindexVidx($d);
    $linesIn = is_array($in['lines'] ?? null) ? array_values($in['lines']) : [];
    if (count($linesIn) === 0) {
        throw bad('Add at least one item to the quotation');
    }
    $ch = (string)($in['channel'] ?? '');
    if (!channelKnown($d, $ch)) {
        if (!empty($d['settings']['channels'][0]['key'])) {
            $ch = (string)$d['settings']['channels'][0]['key'];
        } else {
            throw bad('Choose a sales channel');
        }
    }
    $loc = (int)($in['locId'] ?? 0);
    if ($loc === 0 && count($d['locations']) > 0) {
        $loc = (int)$d['locations'][0]['id'];
    }
    if (locByID($d, $loc) === null) {
        throw bad('Choose a warehouse / location');
    }
    $ship = (float)($in['shipping'] ?? 0);
    if ($ship < 0) {
        throw bad('Shipping cannot be negative');
    }
    $id = (int)($in['id'] ?? 0);
    $old = null;
    if ($id !== 0) {
        $qi = quotationIdxByID($d, $id);
        if ($qi === null) {
            throw bad('Quotation not found');
        }
        $old = $d['quotations'][$qi];
        if (($old['status'] ?? '') === 'converted') {
            throw bad('This quotation is already converted to an order');
        }
    }
    $custIdx = null;
    $inCustID = (int)($in['customerId'] ?? 0);
    $inPhone = (string)($in['cPhone'] ?? '');
    if ($inCustID !== 0) {
        $custIdx = customerIdxByID($d, $inCustID);
        if ($custIdx === null) {
            throw bad('Customer not found');
        }
    } else {
        $custIdx = customerIdxByPhone($d, $inPhone);
    }
    $cust = $custIdx !== null ? $d['customers'][$custIdx] : null;
    $name = trim((string)($in['cName'] ?? ''));
    if ($cust !== null) {
        $name = lseFirstNonEmpty($name, (string)$cust['name']);
    }
    if ($name === '') {
        throw bad('Customer name is required');
    }
    $cPhone = lseFirstNonEmpty(trim($inPhone), $cust ? (string)($cust['phone'] ?? '') : '');
    $cAddress = lseFirstNonEmpty(trim((string)($in['cAddress'] ?? '')), $cust ? (string)($cust['address'] ?? '') : '');
    $cCity = lseFirstNonEmpty(trim((string)($in['cCity'] ?? '')), $cust ? (string)($cust['city'] ?? '') : '');

    $lines = [];
    foreach ($linesIn as $l) {
        $vid = (int)($l['variantId'] ?? 0);
        if (!isset($vidx[$vid])) {
            throw bad('An item on this quotation no longer exists');
        }
        [$pi, $vi] = $vidx[$vid];
        $p = $d['products'][$pi];
        $v = $p['variants'][$vi];
        $w = (int)($l['warranty'] ?? 0);
        if ($w === 0) {
            $w = (int)($p['warrantyMonths'] ?? 0);
        }
        $lines[] = [
            'variantId' => $vid, 'name' => $p['name'], 'sku' => $v['sku'], 'attrs' => $v['attrs'] ?? '',
            'qty' => (int)($l['qty'] ?? 0), 'price' => (float)($l['price'] ?? 0),
            'discount' => (float)($l['discount'] ?? 0), 'cost' => unitCostOf($d, $vidx, $vid), 'warranty' => $w,
        ];
    }
    $tmp = [
        'no' => '', 'lines' => $lines, 'code' => trim((string)($in['code'] ?? '')),
        'manualDisc' => (float)($in['manualDisc'] ?? 0), 'pointsUsed' => 0.0, 'shipping' => $ship, 'channel' => $ch,
    ];
    computeOrder($d, $tmp);

    $st = in_array($in['status'] ?? '', ['sent', 'accepted', 'declined'], true) ? $in['status'] : 'draft';
    $q = [
        'id' => $old !== null ? (int)$old['id'] : nextID($d, 'quotation'),
        'no' => $old !== null ? (string)$old['no'] : nextNumber($d, 'quo', lseFirstNonEmpty((string)($d['settings']['quoPrefix'] ?? ''), 'QUO-')),
        'date' => lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday()),
        'validUntil' => (string)($in['validUntil'] ?? ''),
        'channel' => $ch,
        'customerId' => $cust ? (int)$cust['id'] : 0,
        'cName' => $name,
        'cPhone' => $cPhone,
        'cAddress' => $cAddress,
        'cCity' => $cCity,
        'locId' => $loc,
        'lines' => $lines,
        'subtotal' => $tmp['subtotal'],
        'code' => $tmp['code'],
        'codeDisc' => $tmp['codeDisc'],
        'manualDisc' => $tmp['manualDisc'],
        'vat' => $tmp['vat'],
        'shipping' => $ship,
        'total' => $tmp['total'],
        'status' => $st,
        'orderId' => 0,
        'orderNo' => '',
        'notes' => (string)($in['notes'] ?? ''),
        'by' => $old !== null ? (string)$old['by'] : (string)$u['name'],
        'created' => $old !== null ? (string)$old['created'] : lseNowStr(),
    ];
    upsertByID($d['quotations'], $q['id'], $q);
    return ['id' => $q['id'], 'no' => $q['no']];
}

function handleQuotationStatus(array &$d, array $in): void {
    $qi = quotationIdxByID($d, (int)($in['id'] ?? 0));
    if ($qi === null) {
        throw bad('Quotation not found');
    }
    if (($d['quotations'][$qi]['status'] ?? '') === 'converted') {
        throw bad('This quotation is already converted to an order');
    }
    $st = (string)($in['status'] ?? '');
    if (!in_array($st, ['draft', 'sent', 'accepted', 'declined'], true)) {
        throw bad('Invalid quotation status');
    }
    $d['quotations'][$qi]['status'] = $st;
}

function handleConvertQuotation(array &$d, array $in, array $u): array {
    return runAtomic($d, function (array &$d) use ($in, $u): array {
        $qi = quotationIdxByID($d, (int)($in['id'] ?? 0));
        if ($qi === null) {
            throw bad('Quotation not found');
        }
        $q = $d['quotations'][$qi];
        if (($q['status'] ?? '') === 'converted') {
            throw bad('This quotation is already converted to order ' . ($q['orderNo'] ?? ''));
        }
        if (($q['status'] ?? '') === 'declined') {
            throw bad('Cannot convert a declined quotation');
        }
        $oi = [
            'date' => lseToday(), 'channel' => $q['channel'], 'channelRef' => $q['no'],
            'customerId' => $q['customerId'], 'cName' => $q['cName'], 'cPhone' => $q['cPhone'],
            'cAddress' => $q['cAddress'], 'cCity' => $q['cCity'], 'locId' => $q['locId'],
            'lines' => $q['lines'], 'code' => $q['code'], 'manualDisc' => $q['manualDisc'],
            'shipping' => $q['shipping'], 'payMethod' => lseFirstNonEmpty((string)($in['payMethod'] ?? ''), 'credit'),
            'paid' => (float)($in['paid'] ?? 0), 'status' => lseFirstNonEmpty((string)($in['status'] ?? ''), 'confirmed'),
            'dueDate' => (string)($in['dueDate'] ?? ''), 'notes' => $q['notes'],
            'force' => true, 'issueInvoice' => !empty($in['issueInvoice']),
        ];
        $o = buildOrderAndCommit($d, $oi, null, $u);
        $d['orders'][] = $o;
        $d['quotations'][$qi]['status'] = 'converted';
        $d['quotations'][$qi]['orderId'] = (int)$o['id'];
        $d['quotations'][$qi]['orderNo'] = (string)$o['no'];
        return ['id' => (int)$o['id'], 'no' => (string)$o['no'], 'invoiceNo' => (string)($o['invoiceNo'] ?? '')];
    });
}

function handleDeleteQuotation(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    $qi = quotationIdxByID($d, $id);
    if ($qi === null) {
        throw bad('Quotation not found');
    }
    if (($d['quotations'][$qi]['status'] ?? '') === 'converted') {
        throw bad('Cannot delete a converted quotation');
    }
    removeByID($d['quotations'], $id);
}
