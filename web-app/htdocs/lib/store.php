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

function addDaysISO(string $iso, int $n): string {
    $ts = strtotime($iso);
    if ($ts === false) {
        return $iso;
    }
    return date('Y-m-d', strtotime("+$n days", $ts));
}

const LSE_ALL_PERMS = ['orders', 'social', 'customers', 'stock', 'buy', 'money', 'cost', 'delete', 'settings'];

function lseDefaultPermsForRole(string $role): array {
    $m = [];
    foreach (LSE_ALL_PERMS as $k) {
        $m[$k] = false;
    }
    if ($role === 'admin') {
        foreach (LSE_ALL_PERMS as $k) $m[$k] = true;
    } elseif ($role === 'warehouse') {
        foreach (['orders', 'customers', 'stock', 'buy', 'cost'] as $k) $m[$k] = true;
    } elseif ($role === 'accounts') {
        foreach (['orders', 'social', 'customers', 'buy', 'money', 'cost'] as $k) $m[$k] = true;
    } else {
        foreach (['orders', 'social', 'customers'] as $k) $m[$k] = true;
    }
    return $m;
}

function lseEffectivePerms(array $u): array {
    $role = (string)($u['role'] ?? 'sales');
    if ($role === 'admin') {
        return lseDefaultPermsForRole('admin');
    }
    if (!empty($u['customPerms']) && is_array($u['perms'] ?? null)) {
        $m = [];
        foreach (LSE_ALL_PERMS as $k) {
            $m[$k] = !empty($u['perms'][$k]);
        }
        return $m;
    }
    return lseDefaultPermsForRole($role);
}

function lseUserCan(array $u, string $perm): bool {
    if ($perm === '') return true;
    if (($u['role'] ?? '') === 'admin') return true;
    if ($perm === 'admin') return false;
    $p = lseEffectivePerms($u);
    return !empty($p[$perm]);
}

function lseCanDo(string $role, string $perm): bool {
    if ($perm === '') return true;
    if ($role === 'admin') return true;
    if ($perm === 'admin') return false;
    $p = lseDefaultPermsForRole($role);
    return !empty($p[$perm]);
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
        'theme' => 'default',
        'promoActive' => false,
        'promoTitle' => '',
        'social' => function_exists('lseDefaultSocialConfig') ? lseDefaultSocialConfig() : [],
        'expenseCats' => ['Rent', 'Salaries', 'Utilities', 'Packaging', 'Transport', 'Software / Internet', 'Repairs', 'Taxes & fees', 'Other'],
        'openingCash' => 0.0,
        'openingBank' => 0.0,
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
        'waPacked' => 'Hello {name}, your order {order} is packed and ready for dispatch from {business}!',
        'waShipped' => 'Hello {name}, your order {order} has been shipped via {courier}. Tracking/Waybill: {waybill}. {cod}',
        'waDelivered' => 'Hello {name}, your order {order} has been delivered! Thank you for shopping with {business}. We look forward to serving you again!',
        'waDigital' => "Hello {name}, thank you for purchasing from {business}! Here are your digital download/access links for order {order}:\n\n{links}\n\nThank you!",
        'waConfirmSi' => 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} තහවුරු කළා. මුළු මුදල {total}. {business} වෙතින් ගත්තාට ස්තූතියි!',
        'waPackedSi' => 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} ඇසුරුම් කර යැවීමට සූදානම් කර ඇත. ({business})',
        'waShippedSi' => 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} {courier} මගින් යවා ඇත. Waybill: {waybill}. {cod}',
        'waDeliveredSi' => 'ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} සාර්ථකව භාර දෙන ලදී! {business} වෙතින් මිලදී ගත්තාට ස්තූතියි!',
        'waDigitalSi' => "ආයුබෝවන් {name}, {business} වෙතින් මිලදී ගත්තාට ස්තූතියි! ඔබගේ ඇණවුම ({order}) සඳහා Digital Product සබැඳි (Links) පහතින් ලබාගන්න:\n\n{links}\n\nස්තූතියි!",
        'waConfirmTa' => 'வணக்கம் {name}, உங்கள் ஆர்டர் {order} உறுதி செய்யப்பட்டது. மொத்த தொகை: {total}. {business} மூலம் வாங்கியதற்கு நன்றி!',
        'waPackedTa' => 'வணக்கம் {name}, உங்கள் ஆர்டர் {order} பேக் செய்யப்பட்டு அனுப்ப தயாராக உள்ளது! ({business})',
        'waShippedTa' => 'வணக்கம் {name}, உங்கள் ஆர்டர் {order} {courier} மூலம் அனுப்பப்பட்டது. Tracking/Waybill: {waybill}. {cod}',
        'waDeliveredTa' => 'வணக்கம் {name}, உங்கள் ஆர்டர் {order} வெற்றிகரமாக டெலிவரி செய்யப்பட்டது! {business} உடன் வாங்கியதற்கு நன்றி!',
        'waDigitalTa' => "வணக்கம் {name}, {business} மூலம் வாங்கியதற்கு நன்றி! உங்கள் ஆர்டர் ({order}) க்கான டிஜிட்டல் இணைப்புகள் (Links):\n\n{links}\n\nநன்றி!",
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
        'promotions' => [],
        'socialInbox' => [],
        'orders' => [],
        'returns' => [],
        'remits' => [],
        'ads' => [],
        'moves' => [],
        'purchases' => [],
        'users' => [],
        'pos' => [],
        'supPays' => [],
        'pReturns' => [],
        'expenses' => [],
        'takes' => [],
        'audit' => [],
    ];
}

function normalizeData(array $d): array {
    $def = defaultData();
    $d['version'] = (int)($d['version'] ?? 1);
    $d['settings'] = array_merge($def['settings'], is_array($d['settings'] ?? null) ? $d['settings'] : []);
    if (empty($d['settings']['orderPrefix'])) $d['settings']['orderPrefix'] = 'ORD-';
    if (empty($d['settings']['theme'])) $d['settings']['theme'] = 'default';
    $defSoc = function_exists('lseDefaultSocialConfig') ? lseDefaultSocialConfig() : [];
    $d['settings']['social'] = array_merge($defSoc, is_array($d['settings']['social'] ?? null) ? $d['settings']['social'] : []);
    if (empty($d['settings']['social']['webhookSecret'])) $d['settings']['social']['webhookSecret'] = lseRandHex(16);
    if (empty($d['settings']['social']['verifyToken'])) $d['settings']['social']['verifyToken'] = lseRandHex(12);
    if (!isset($d['settings']['expenseCats']) || !is_array($d['settings']['expenseCats'])) {
        $d['settings']['expenseCats'] = $def['settings']['expenseCats'];
    }
    $d['seq'] = is_array($d['seq'] ?? null) ? $d['seq'] : [];
    $d['stock'] = is_array($d['stock'] ?? null) ? $d['stock'] : [];

    // Migration from old schema
    if (empty($d['pos']) && !empty($d['purchaseOrders'])) {
        $d['pos'] = $d['purchaseOrders'];
    }
    unset($d['purchaseOrders'], $d['quotations']);

    foreach (['locations', 'products', 'customers', 'suppliers', 'couriers', 'codes', 'promotions', 'socialInbox', 'orders', 'returns', 'remits', 'ads', 'moves', 'purchases', 'users', 'pos', 'supPays', 'pReturns', 'expenses', 'takes', 'audit'] as $k) {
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
    foreach ($d['pos'] as $i => $po) {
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
    $o['promoDisc'] = 0.0;
    $promoId = (int)($o['promoId'] ?? 0);
    if ($promoId !== 0) {
        $pr = promoByID($d, $promoId);
        if ($pr === null) {
            throw bad('Selected promotion no longer exists');
        }
        $o['promoName'] = (string)$pr['name'];
        $o['promoDisc'] = calcPromoDiscount($d, $pr, $o);
    } else {
        $o['promoName'] = '';
    }
    $o['pointsValue'] = 0.0;
    if ((float)($o['pointsUsed'] ?? 0) > 0) {
        $o['pointsValue'] = lseRound2((float)$o['pointsUsed'] * (float)($st['loyaltyValue'] ?? 1));
    }
    $net = $sub - (float)$o['codeDisc'] - (float)$o['promoDisc'] - (float)$o['manualDisc'] - (float)$o['pointsValue'];
    if ($net < 0) {
        throw bad('Discounts are more than the order value');
    }
    $o['vat'] = 0.0;
    if (!empty($st['vatEnabled']) && (float)($st['vatRate'] ?? 0) > 0) {
        $rate = (float)$st['vatRate'] / 100.0;
        if (!empty($st['vatInclusive'])) {
            $o['vat'] = lseRound2($net - ($net / (1.0 + $rate)));
        } else {
            $o['vat'] = lseRound2($net * $rate);
        }
    }
    $o['shipping'] = lseRound2(max(0.0, (float)($o['shipping'] ?? 0)));
    $tot = $net + (empty($st['vatInclusive']) ? $o['vat'] : 0.0) + $o['shipping'];
    $o['total'] = lseRound2($tot);

    $ch = channelOf($d, (string)($o['channel'] ?? ''));
    $comm = lseRound2($o['total'] * ((float)($ch['commission'] ?? 0) / 100.0) + (float)($ch['fixedFee'] ?? 0));
    $o['commission'] = $comm;
}

function deductOrder(array &$d, array $vidx, array $o, string $by): void {
    if (!empty($o['cancelled'])) {
        return;
    }
    $allowNeg = !empty($d['settings']['allowNegative']);
    foreach ($o['lines'] as $l) {
        foreach (componentsOf($d, $vidx, (int)$l['variantId'], (int)$l['qty']) as $c) {
            $have = stockAt($d, $c['v'], (int)$o['locId']);
            if (!$allowNeg && $have < $c['qty']) {
                $p = $d['products'][$vidx[$c['v']][0]];
                $vr = $p['variants'][$vidx[$c['v']][1]];
                throw bad(sprintf('Not enough stock for %s %s (need %d, have %d)', $p['name'], $vr['attrs'] ?? '', $c['qty'], $have));
            }
        }
    }
    foreach ($o['lines'] as $l) {
        foreach (componentsOf($d, $vidx, (int)$l['variantId'], (int)$l['qty']) as $c) {
            addStock($d, $c['v'], (int)$o['locId'], -$c['qty'], 'sale', (string)$o['no'], '', $c['cost'], $by);
        }
    }
}

function restoreOrder(array &$d, array $vidx, array $o, string $typ, string $by): void {
    $comps = [];
    foreach ($o['lines'] as $l) {
        foreach (componentsOf($d, $vidx, (int)$l['variantId'], (int)$l['qty']) as $c) {
            $comps[$c['v']] = ($comps[$c['v']] ?? 0) + $c['qty'];
        }
    }
    foreach ($comps as $v => $q) {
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
    $role = (string)($u['role'] ?? '');
    $adm = ($role === 'admin');
    $seeCost = lseUserCan($u, 'cost');
    $money = lseUserCan($u, 'money');
    $buy = lseUserCan($u, 'buy');

    $m = [
        'me' => [
            'id' => (int)$u['id'],
            'name' => (string)($u['name'] ?? ''),
            'login' => (string)($u['login'] ?? ''),
            'role' => $role,
            'lang' => (string)($u['lang'] ?? 'en'),
            'perms' => lseEffectivePerms($u),
        ],
        'settings' => $d['settings'],
        'locations' => $d['locations'],
        'stock' => empty($d['stock']) ? new stdClass() : $d['stock'],
        'customers' => $d['customers'],
        'couriers' => $d['couriers'],
        'codes' => $d['codes'],
        'promotions' => $d['promotions'],
        'socialInbox' => $d['socialInbox'],
        'returns' => $d['returns'],
        'takes' => $d['takes'],
        'app' => [
            'name' => LSE_APP_NAME,
            'version' => LSE_APP_VERSION,
            'mode' => 'web',
            'storage' => $storage->mode(),
            'dataDir' => $storage->dataDirLabel(),
        ],
    ];

    if ($seeCost) {
        $m['products'] = $d['products'];
        $m['orders'] = $d['orders'];
    } else {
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
        $m['products'] = $prods;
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
        $m['orders'] = $ords;
    }

    if ($buy) {
        $m['suppliers'] = $d['suppliers'];
        $m['pos'] = $d['pos'];
        $m['purchases'] = $d['purchases'];
        $m['pReturns'] = $d['pReturns'];
        $mv = $d['moves'];
        if (count($mv) > 800) {
            $mv = array_slice($mv, -800);
        }
        $m['moves'] = array_values($mv);
    } else {
        $m['suppliers'] = [];
        $m['pos'] = [];
        $m['purchases'] = [];
        $m['pReturns'] = [];
        $m['moves'] = [];
    }

    if ($money) {
        $m['remits'] = $d['remits'];
        $m['ads'] = $d['ads'];
        $m['expenses'] = $d['expenses'];
        $m['supPays'] = $d['supPays'];
    } else {
        $m['remits'] = [];
        $m['ads'] = [];
        $m['expenses'] = [];
        $m['supPays'] = [];
    }

    if ($adm) {
        $safeUsers = [];
        foreach ($d['users'] as $x) {
            $safeUsers[] = [
                'id' => (int)$x['id'],
                'name' => (string)($x['name'] ?? ''),
                'login' => (string)($x['login'] ?? ''),
                'role' => (string)($x['role'] ?? ''),
                'active' => !empty($x['active']),
                'lang' => (string)($x['lang'] ?? 'en'),
                'customPerms' => !empty($x['customPerms']),
                'perms' => lseEffectivePerms($x),
            ];
        }
        $m['users'] = $safeUsers;
        $au = $d['audit'];
        if (count($au) > 400) {
            $au = array_slice($au, -400);
        }
        $m['audit'] = array_values($au);
    } else {
        $m['users'] = [];
        $m['audit'] = [];
    }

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
    $bundle = [];
    if ($isBundle) {
        $kind = 'physical';
        $bundleIn = is_array($in['bundle'] ?? null) ? array_values($in['bundle']) : [];
        if (count($bundleIn) === 0) {
            throw bad('A bundle needs at least one item');
        }
        if (count($variants) !== 1) {
            throw bad('A bundle is sold as one item - keep a single variant');
        }
        foreach ($bundleIn as $b) {
            $bvid = (int)($b['variantId'] ?? 0);
            $bqty = (int)($b['qty'] ?? 0);
            if (!isset($vidx[$bvid]) || !empty($d['products'][$vidx[$bvid][0]]['isBundle']) || $bqty <= 0) {
                throw bad('Bundle items must be normal physical items with a quantity');
            }
            if ($old !== null && (int)$d['products'][$vidx[$bvid][0]]['id'] === (int)$old['id']) {
                throw bad('A bundle cannot contain itself');
            }
            $bundle[] = ['variantId' => $bvid, 'qty' => $bqty];
        }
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
        $skuLow = strtolower($sku);
        if (isset($skus[$skuLow]) && $skus[$skuLow] !== $vid) {
            throw bad("SKU {$sku} is already used by another item");
        }
        $skus[$skuLow] = $vid;
        $variants[$i] = [
            'id' => $vid,
            'sku' => $sku,
            'barcode' => trim((string)($v['barcode'] ?? '')),
            'attrs' => trim((string)($v['attrs'] ?? '')),
            'price' => $price,
            'cost' => $cost,
            'reorder' => $reorder,
            'digitalLink' => trim((string)($v['digitalLink'] ?? '')),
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
    $img = (string)($in['image'] ?? '');
    if (strlen($img) > 650000) {
        throw bad('Product image is too large (max ~500 KB)');
    }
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
        'image' => $img,
        'digitalLink' => trim((string)($in['digitalLink'] ?? '')),
        'digitalNote' => trim((string)($in['digitalNote'] ?? '')),
        'notes' => (string)($in['notes'] ?? ''),
    ];
    upsertByID($d['products'], $newID, $prod);
    return ['id' => $newID];
}

function handleImportProducts(array &$d, array $in, array $u): array {
    $rows = is_array($in['products'] ?? null) ? $in['products'] : [];
    if (count($rows) === 0) {
        throw bad('No product rows to import');
    }
    $loc = (int)($in['locId'] ?? 0);
    if ($loc === 0 && !empty($d['locations'])) {
        $loc = (int)$d['locations'][0]['id'];
    }
    if (locByID($d, $loc) === null) {
        throw bad('Location not found');
    }
    $created = 0; $updated = 0; $stockAdded = 0; $errs = [];
    runAtomic($d, function (array &$d) use ($rows, $loc, $u, &$created, &$updated, &$stockAdded, &$errs): void {
        $skuMap = [];
        $nameMap = [];
        foreach ($d['products'] as $pi => $p) {
            $nameMap[strtolower(trim((string)$p['name']))] = $pi;
            foreach ($p['variants'] ?? [] as $vi => $v) {
                $skuMap[strtolower((string)$v['sku'])] = [$pi, $vi];
            }
        }
        foreach ($rows as $row) {
            $rowNo = (int)($row['row'] ?? 0);
            $nm = trim((string)($row['name'] ?? ''));
            $sku = trim((string)($row['sku'] ?? ''));
            if ($nm === '' && $sku === '') {
                $errs[] = ['row' => $rowNo, 'name' => $nm, 'error' => 'Product name or SKU is required'];
                continue;
            }
            $price = (float)($row['price'] ?? 0);
            $cost = (float)($row['cost'] ?? 0);
            $qty = (int)($row['qty'] ?? 0);
            $reord = (int)($row['reorder'] ?? 0);
            if ($price < 0 || $cost < 0 || $qty < 0 || $reord < 0) {
                $errs[] = ['row' => $rowNo, 'name' => $nm, 'error' => 'Price, cost, qty and reorder cannot be negative'];
                continue;
            }
            $kind = strtolower(trim((string)($row['kind'] ?? 'physical')));
            if ($kind !== 'digital' && $kind !== 'service') $kind = 'physical';
            $dlink = trim((string)($row['digitalLink'] ?? ''));
            $varAttrs = trim((string)($row['variant'] ?? ''));
            $barcode = trim((string)($row['barcode'] ?? ''));

            if ($sku !== '' && isset($skuMap[strtolower($sku)])) {
                [$pi, $vi] = $skuMap[strtolower($sku)];
                $v = &$d['products'][$pi]['variants'][$vi];
                if ($price > 0) $v['price'] = $price;
                if ($cost > 0) $v['cost'] = $cost;
                if ($barcode !== '') $v['barcode'] = $barcode;
                if ($varAttrs !== '') $v['attrs'] = $varAttrs;
                if ($reord > 0) $v['reorder'] = $reord;
                if ($dlink !== '') $v['digitalLink'] = $dlink;
                if ($qty > 0 && trackedProduct($d['products'][$pi])) {
                    addStock($d, (int)$v['id'], $loc, $qty, 'in', 'IMPORT', 'Imported product stock', (float)$v['cost'], (string)($u['name'] ?? ''));
                    $stockAdded += $qty;
                }
                unset($v);
                $updated++;
                continue;
            }
            if ($nm === '') {
                $errs[] = ['row' => $rowNo, 'name' => $sku, 'error' => 'Product name is required for new SKU'];
                continue;
            }
            $vid = nextID($d, 'variant');
            if ($sku === '') $sku = sprintf('SKU-%05d', $vid);
            $nv = [
                'id' => $vid, 'sku' => $sku, 'barcode' => $barcode, 'attrs' => $varAttrs,
                'price' => $price, 'cost' => $cost, 'reorder' => $reord, 'digitalLink' => $dlink,
            ];
            $nk = strtolower($nm);
            if (isset($nameMap[$nk])) {
                $pi = $nameMap[$nk];
                $d['products'][$pi]['variants'][] = $nv;
                $vi = count($d['products'][$pi]['variants']) - 1;
                $skuMap[strtolower($sku)] = [$pi, $vi];
                if ($qty > 0 && trackedProduct($d['products'][$pi])) {
                    addStock($d, $vid, $loc, $qty, 'in', 'IMPORT', 'Imported product stock', $cost, (string)($u['name'] ?? ''));
                    $stockAdded += $qty;
                }
                $updated++;
                continue;
            }
            $pid = nextID($d, 'product');
            $np = [
                'id' => $pid, 'name' => $nm, 'category' => trim((string)($row['category'] ?? '')),
                'kind' => $kind, 'unit' => '', 'warrantyMonths' => max(0, (int)($row['warrantyMonths'] ?? 0)),
                'active' => true, 'isBundle' => false, 'bundle' => [], 'variants' => [$nv],
                'image' => '', 'digitalLink' => $dlink, 'digitalNote' => '', 'notes' => '',
            ];
            $d['products'][] = $np;
            $pi = count($d['products']) - 1;
            $nameMap[$nk] = $pi;
            $skuMap[strtolower($sku)] = [$pi, 0];
            if ($qty > 0 && trackedProduct($np)) {
                addStock($d, $vid, $loc, $qty, 'in', 'IMPORT', 'Imported product stock', $cost, (string)($u['name'] ?? ''));
                $stockAdded += $qty;
            }
            $created++;
        }
    });
    return ['created' => $created, 'updated' => $updated, 'stockAdded' => $stockAdded, 'errors' => $errs];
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
                break 2;
            }
        }
    }
    foreach ($d['moves'] as $m) {
        if (!empty($vs[(int)$m['variantId']])) {
            $used = true;
            break;
        }
    }
    if ($used) {
        $d['products'][$idx]['active'] = false;
        return ['deactivated' => true];
    }
    removeByID($d['products'], $id);
    return ['deleted' => true];
}

function handleSaveSupplier(array &$d, array $in): ?array {
    $id = (int)($in['id'] ?? 0);
    if (!empty($in['delete'])) {
        $used = false;
        foreach ($d['pos'] as $p) {
            if ((int)($p['supplierId'] ?? 0) === $id) { $used = true; break; }
        }
        if (!$used) {
            foreach ($d['purchases'] as $p) {
                if ((int)($p['supplierId'] ?? 0) === $id) { $used = true; break; }
            }
        }
        if (!$used) {
            foreach ($d['supPays'] as $p) {
                if ((int)($p['supplierId'] ?? 0) === $id) { $used = true; break; }
            }
        }
        if (!$used) {
            foreach ($d['pReturns'] as $p) {
                if ((int)($p['supplierId'] ?? 0) === $id) { $used = true; break; }
            }
        }
        if ($used) {
            foreach ($d['suppliers'] as &$sp) {
                if ((int)$sp['id'] === $id) {
                    $sp['inactive'] = true;
                    return ['deactivated' => true];
                }
            }
            unset($sp);
        }
        removeByID($d['suppliers'], $id);
        return null;
    }
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '') {
        throw bad('Supplier name is required');
    }
    foreach ($d['suppliers'] as $x) {
        if ((int)$x['id'] !== $id && strcasecmp((string)$x['name'], $name) === 0) {
            throw bad('A supplier with this name already exists');
        }
    }
    $terms = (int)($in['termsDays'] ?? 0);
    if ($terms < 0) {
        throw bad('Credit days cannot be negative');
    }
    $code = strtoupper(trim((string)($in['code'] ?? '')));
    if ($code === '') {
        if ($id !== 0) {
            foreach ($d['suppliers'] as $x) {
                if ((int)$x['id'] === $id) {
                    $code = (string)($x['code'] ?? '');
                    break;
                }
            }
        }
        if ($code === '') {
            $code = sprintf('SUP-%03d', (int)($d['seq']['supplier'] ?? 0) + 1);
        }
    }
    foreach ($d['suppliers'] as $x) {
        if ((int)$x['id'] !== $id && strtoupper((string)($x['code'] ?? '')) === $code) {
            throw bad('Supplier code ' . $code . ' is already used');
        }
    }
    if ($id === 0) {
        $id = nextID($d, 'supplier');
    }
    $sup = [
        'id' => $id,
        'code' => $code,
        'name' => $name,
        'contact' => (string)($in['contact'] ?? ''),
        'phone' => (string)($in['phone'] ?? ''),
        'email' => (string)($in['email'] ?? ''),
        'address' => (string)($in['address'] ?? ''),
        'vatNo' => (string)($in['vatNo'] ?? ''),
        'termsDays' => $terms,
        'bank' => (string)($in['bank'] ?? ''),
        'opening' => (float)($in['opening'] ?? 0),
        'inactive' => !empty($in['inactive']),
        'notes' => (string)($in['notes'] ?? ''),
    ];
    upsertByID($d['suppliers'], $id, $sup);
    return ['id' => $id];
}

function poRecalc(array &$po): void {
    $all = true;
    $any = false;
    foreach ($po['lines'] as $l) {
        $r = (int)($l['received'] ?? 0);
        $q = (int)($l['qty'] ?? 0);
        if ($r < $q) {
            $all = false;
        }
        if ($r > 0) {
            $any = true;
        }
    }
    if ($all) {
        $po['status'] = 'received';
    } elseif ($any) {
        $po['status'] = 'partial';
    } elseif ($po['status'] === 'received' || $po['status'] === 'partial') {
        $po['status'] = 'sent';
    }
}

function handleSavePO(array &$d, array $in, array $u): array {
    $vidx = reindexVidx($d);
    $supId = (int)($in['supplierId'] ?? 0);
    $sup = null;
    foreach ($d['suppliers'] as $s) {
        if ((int)$s['id'] === $supId) { $sup = $s; break; }
    }
    if ($sup === null) {
        throw bad('Choose the supplier');
    }
    $locId = (int)($in['locId'] ?? 0);
    if (locByID($d, $locId) === null) {
        throw bad('Choose the location the goods will be delivered to');
    }
    $linesIn = is_array($in['lines'] ?? null) ? array_values($in['lines']) : [];
    if (count($linesIn) === 0) {
        throw bad('Add at least one item');
    }
    $status = ($in['status'] ?? '') === 'sent' ? 'sent' : 'draft';
    $total = 0.0;
    $lines = [];
    $seen = [];
    foreach ($linesIn as $l) {
        $vid = (int)($l['variantId'] ?? 0);
        if (!isset($vidx[$vid])) {
            throw bad('Only normal physical items can be ordered');
        }
        [$pi, $vi] = $vidx[$vid];
        $p = $d['products'][$pi];
        if (!trackedProduct($p)) {
            throw bad('Only normal physical items can be ordered');
        }
        if (isset($seen[$vid])) {
            throw bad($p['name'] . ' is listed twice');
        }
        $seen[$vid] = true;
        $qty = (int)($l['qty'] ?? 0);
        $cost = (float)($l['cost'] ?? 0);
        if ($qty <= 0 || $cost < 0) {
            throw bad('Quantity must be 1 or more and cost cannot be negative');
        }
        $lines[] = [
            'variantId' => $vid,
            'qty' => $qty,
            'cost' => $cost,
            'received' => 0,
        ];
        $total += $qty * $cost;
    }
    $total = lseRound2($total);
    $date = lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday());
    $id = (int)($in['id'] ?? 0);
    $no = '';
    $by = (string)($u['name'] ?? '');
    if ($id === 0) {
        $id = nextID($d, 'po');
        $no = nextNumber($d, 'pono', 'PO-');
    } else {
        $poi = poIdxByID($d, $id);
        if ($poi === null) {
            throw bad('Purchase order not found');
        }
        $old = $d['pos'][$poi];
        if ($old['status'] !== 'draft' && $old['status'] !== 'sent') {
            throw bad('This purchase order can no longer be edited');
        }
        foreach ($old['lines'] as $l) {
            if ((int)($l['received'] ?? 0) > 0) {
                throw bad('Goods were already received against this order');
            }
        }
        $no = (string)$old['no'];
        $by = (string)$old['by'];
    }
    $po = [
        'id' => $id,
        'no' => $no,
        'date' => $date,
        'supplierId' => $supId,
        'locId' => $locId,
        'expected' => (string)($in['expected'] ?? ''),
        'lines' => $lines,
        'total' => $total,
        'status' => $status,
        'notes' => (string)($in['notes'] ?? ''),
        'by' => $by,
    ];
    upsertByID($d['pos'], $id, $po);
    return ['id' => $id, 'no' => $no];
}

function handlePOStatus(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    $status = (string)($in['status'] ?? '');
    $poi = poIdxByID($d, $id);
    if ($poi === null) {
        throw bad('Purchase order not found');
    }
    $po = &$d['pos'][$poi];
    $recv = 0;
    foreach ($po['lines'] as $l) {
        $recv += (int)($l['received'] ?? 0);
    }
    switch ($status) {
        case 'sent':
            if ($po['status'] !== 'draft') {
                throw bad('Only a draft can be marked as sent');
            }
            break;
        case 'cancelled':
            if ($recv > 0 || ($po['status'] !== 'draft' && $po['status'] !== 'sent')) {
                throw bad("Goods were already received - use 'Close short' instead");
            }
            break;
        case 'closed':
            if ($po['status'] !== 'partial' && $po['status'] !== 'sent') {
                throw bad('Nothing to close');
            }
            break;
        default:
            throw bad('Unknown status');
    }
    $po['status'] = $status;
}

function handleDeletePO(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    $poi = poIdxByID($d, $id);
    if ($poi === null) {
        throw bad('Not found');
    }
    $po = $d['pos'][$poi];
    if ($po['status'] !== 'draft' && $po['status'] !== 'cancelled') {
        throw bad('Only draft or cancelled orders can be deleted');
    }
    removeByID($d['pos'], $id);
}

function handleStockIn(array &$d, array $in, array $u): array {
    $vidx = reindexVidx($d);
    $linesIn = is_array($in['lines'] ?? null) ? array_values($in['lines']) : [];
    if (count($linesIn) === 0) {
        throw bad('Add at least one item');
    }
    $poId = (int)($in['poId'] ?? 0);
    $po = null;
    $poi = null;
    if ($poId !== 0) {
        $poi = poIdxByID($d, $poId);
        if ($poi === null || ($d['pos'][$poi]['status'] !== 'sent' && $d['pos'][$poi]['status'] !== 'partial')) {
            throw bad('This purchase order is not open for receiving');
        }
        $po = &$d['pos'][$poi];
        $in['supplierId'] = $po['supplierId'];
        if (empty($in['locId'])) {
            $in['locId'] = $po['locId'];
        }
    }
    $supId = (int)($in['supplierId'] ?? 0);
    $sup = null;
    if ($supId !== 0) {
        foreach ($d['suppliers'] as $s) {
            if ((int)$s['id'] === $supId) { $sup = $s; break; }
        }
        if ($sup === null) {
            throw bad('Supplier not found');
        }
    }
    $locId = (int)($in['locId'] ?? 0);
    if (locByID($d, $locId) === null) {
        throw bad('Choose a location');
    }
    $seen = [];
    foreach ($linesIn as $l) {
        $vid = (int)($l['variantId'] ?? 0);
        if (!isset($vidx[$vid])) {
            throw bad('Only normal physical items can be received into stock');
        }
        [$pi, $vi] = $vidx[$vid];
        $p = $d['products'][$pi];
        if (!trackedProduct($p)) {
            throw bad('Only normal physical items can be received into stock');
        }
        $qty = (int)($l['qty'] ?? 0);
        $cost = (float)($l['cost'] ?? 0);
        $price = (float)($l['price'] ?? 0);
        if ($qty <= 0 || $cost < 0 || $price < 0) {
            throw bad('Quantity must be 1 or more; cost cannot be negative');
        }
        if (isset($seen[$vid])) {
            throw bad($p['name'] . ' is listed twice');
        }
        $seen[$vid] = true;
        if ($po !== null) {
            $found = false;
            foreach ($po['lines'] as $pl) {
                if ((int)$pl['variantId'] === $vid) {
                    $found = true;
                    $rem = (int)$pl['qty'] - (int)($pl['received'] ?? 0);
                    if ($qty > $rem) {
                        throw bad(sprintf('%s: only %d still to receive on %s', $p['name'], $rem, $po['no']));
                    }
                }
            }
            if (!$found) {
                throw bad(sprintf('%s is not on %s', $p['name'], $po['no']));
            }
        }
    }
    $id = nextID($d, 'purchase');
    $no = nextNumber($d, 'grn', 'GRN-');
    $date = lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday());
    $by = (string)($u['name'] ?? '');
    $terms = (int)($sup['termsDays'] ?? 0);
    $dueDate = addDaysISO($date, $terms);
    $total = 0.0;
    $purchLines = [];
    foreach ($linesIn as $l) {
        $vid = (int)$l['variantId'];
        $qty = (int)$l['qty'];
        $cost = (float)$l['cost'];
        $price = (float)($l['price'] ?? 0);
        [$pi, $vi] = $vidx[$vid];
        $tot = stockTotal($d, $vid);
        $oldCost = (float)($d['products'][$pi]['variants'][$vi]['cost'] ?? 0);
        if ($tot > 0) {
            $newCost = lseRound2(($tot * $oldCost + $qty * $cost) / ($tot + $qty));
            $d['products'][$pi]['variants'][$vi]['cost'] = $newCost;
        } else {
            $d['products'][$pi]['variants'][$vi]['cost'] = $cost;
        }
        if ($price > 0) {
            $d['products'][$pi]['variants'][$vi]['price'] = $price;
        }
        addStock($d, $vid, $locId, $qty, 'in', $no, (string)($in['note'] ?? ''), $cost, $by);
        $total += $qty * $cost;
        $purchLines[] = [
            'variantId' => $vid,
            'qty' => $qty,
            'cost' => $cost,
            'price' => $price,
        ];
        if ($po !== null) {
            foreach ($po['lines'] as &$pol) {
                if ((int)$pol['variantId'] === $vid) {
                    $pol['received'] = (int)($pol['received'] ?? 0) + $qty;
                }
            }
            unset($pol);
        }
    }
    $total = lseRound2($total);
    if ($po !== null) {
        poRecalc($po);
    }
    $grn = [
        'id' => $id,
        'no' => $no,
        'date' => $date,
        'supplierId' => $supId,
        'locId' => $locId,
        'lines' => $purchLines,
        'total' => $total,
        'note' => (string)($in['note'] ?? ''),
        'by' => $by,
        'poId' => $poId,
        'invNo' => (string)($in['invNo'] ?? ''),
        'dueDate' => $dueDate,
        'voided' => false,
    ];
    $d['purchases'][] = $grn;
    return ['no' => $no];
}

function handleVoidGRN(array &$d, array $in, array $u): void {
    $id = (int)($in['id'] ?? 0);
    $gi = null;
    foreach ($d['purchases'] as $i => $p) {
        if ((int)$p['id'] === $id) { $gi = $i; break; }
    }
    if ($gi === null) {
        throw bad('GRN not found');
    }
    $g = &$d['purchases'][$gi];
    if (!empty($g['voided'])) {
        throw bad('Already voided');
    }
    $vidx = reindexVidx($d);
    foreach ($g['lines'] as $l) {
        $vid = (int)$l['variantId'];
        $qty = (int)$l['qty'];
        if (stockAt($d, $vid, (int)$g['locId']) < $qty) {
            $name = isset($vidx[$vid]) ? $d['products'][$vidx[$vid][0]]['name'] : 'item';
            throw bad(sprintf('%s: part of this stock was already sold or moved. Use a purchase return or a stock adjustment instead.', $name));
        }
    }
    foreach ($g['lines'] as $l) {
        $vid = (int)$l['variantId'];
        $qty = (int)$l['qty'];
        $cost = (float)($l['cost'] ?? 0);
        addStock($d, $vid, (int)$g['locId'], -$qty, 'void', (string)$g['no'], 'GRN voided', $cost, (string)$u['name']);
    }
    $g['voided'] = true;
    $poId = (int)($g['poId'] ?? 0);
    if ($poId !== 0) {
        $poi = poIdxByID($d, $poId);
        if ($poi !== null) {
            $po = &$d['pos'][$poi];
            foreach ($g['lines'] as $l) {
                $vid = (int)$l['variantId'];
                $qty = (int)$l['qty'];
                foreach ($po['lines'] as &$pol) {
                    if ((int)$pol['variantId'] === $vid) {
                        $pol['received'] = max(0, (int)($pol['received'] ?? 0) - $qty);
                    }
                }
                unset($pol);
            }
            poRecalc($po);
        }
    }
}

function handleSaveSupplierPayment(array &$d, array $in, array $u): array {
    $supId = (int)($in['supplierId'] ?? 0);
    $sup = null;
    foreach ($d['suppliers'] as $s) {
        if ((int)$s['id'] === $supId) { $sup = $s; break; }
    }
    if ($sup === null) {
        throw bad('Choose the supplier');
    }
    $amt = (float)($in['amount'] ?? 0);
    if ($amt <= 0) {
        throw bad('Enter the amount paid');
    }
    $method = (($in['method'] ?? '') === 'bank') ? 'bank' : 'cash';
    $date = lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday());
    $id = nextID($d, 'suppay');
    $no = nextNumber($d, 'sp', 'SP-');
    $sp = [
        'id' => $id,
        'no' => $no,
        'date' => $date,
        'supplierId' => $supId,
        'amount' => lseRound2($amt),
        'method' => $method,
        'ref' => (string)($in['ref'] ?? ''),
        'note' => (string)($in['note'] ?? ''),
        'by' => (string)($u['name'] ?? ''),
    ];
    $d['supPays'][] = $sp;
    return ['no' => $no];
}

function handleDeleteSupplierPayment(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    removeByID($d['supPays'], $id);
}

function handleSavePurchaseReturn(array &$d, array $in, array $u): array {
    $supId = (int)($in['supplierId'] ?? 0);
    $sup = null;
    foreach ($d['suppliers'] as $s) {
        if ((int)$s['id'] === $supId) { $sup = $s; break; }
    }
    if ($sup === null) {
        throw bad('Choose the supplier');
    }
    $locId = (int)($in['locId'] ?? 0);
    if (locByID($d, $locId) === null) {
        throw bad('Choose the location the goods are returned from');
    }
    $linesIn = is_array($in['lines'] ?? null) ? array_values($in['lines']) : [];
    if (count($linesIn) === 0) {
        throw bad('Add at least one item');
    }
    $vidx = reindexVidx($d);
    $id = nextID($d, 'pret');
    $no = nextNumber($d, 'prt', 'PRT-');
    $date = lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday());
    $by = (string)($u['name'] ?? '');
    $total = 0.0;
    $retLines = [];
    foreach ($linesIn as $l) {
        $vid = (int)($l['variantId'] ?? 0);
        $qty = (int)($l['qty'] ?? 0);
        $cost = (float)($l['cost'] ?? 0);
        if (!isset($vidx[$vid]) || !trackedProduct($d['products'][$vidx[$vid][0]]) || $qty <= 0 || $cost < 0) {
            throw bad('Check the items, quantities and costs');
        }
        $avail = stockAt($d, $vid, $locId);
        if ($avail < $qty) {
            $name = $d['products'][$vidx[$vid][0]]['name'] . ' ' . ($d['products'][$vidx[$vid][0]]['variants'][$vidx[$vid][1]]['attrs'] ?? '');
            throw bad(sprintf('Not enough stock to return: %s (have %d)', $name, $avail));
        }
        addStock($d, $vid, $locId, -$qty, 'preturn', $no, (string)($in['note'] ?? ''), $cost, $by);
        $total += $qty * $cost;
        $retLines[] = [
            'variantId' => $vid,
            'qty' => $qty,
            'cost' => $cost,
            'price' => (float)($l['price'] ?? 0),
        ];
    }
    $total = lseRound2($total);
    $pr = [
        'id' => $id,
        'no' => $no,
        'date' => $date,
        'supplierId' => $supId,
        'locId' => $locId,
        'lines' => $retLines,
        'total' => $total,
        'note' => (string)($in['note'] ?? ''),
        'by' => $by,
    ];
    $d['pReturns'][] = $pr;
    return ['no' => $no];
}

function handleSaveExpense(array &$d, array $in, array $u): void {
    if (!empty($in['delete'])) {
        $id = (int)($in['id'] ?? 0);
        removeByID($d['expenses'], $id);
        return;
    }
    $cat = trim((string)($in['category'] ?? ''));
    if ($cat === '') {
        throw bad('Choose a category');
    }
    $amt = (float)($in['amount'] ?? 0);
    if ($amt <= 0) {
        throw bad('Enter the amount');
    }
    $method = (($in['method'] ?? '') === 'bank') ? 'bank' : 'cash';
    $date = lseFirstNonEmpty((string)($in['date'] ?? ''), lseToday());
    $id = (int)($in['id'] ?? 0);
    $no = '';
    $by = (string)($u['name'] ?? '');
    if ($id === 0) {
        $id = nextID($d, 'expense');
        $no = nextNumber($d, 'exp', 'EXP-');
    } else {
        foreach ($d['expenses'] as $x) {
            if ((int)$x['id'] === $id) {
                $no = (string)$x['no'];
                $by = (string)$x['by'];
                break;
            }
        }
    }
    $ex = [
        'id' => $id,
        'no' => $no,
        'date' => $date,
        'category' => $cat,
        'amount' => lseRound2($amt),
        'method' => $method,
        'payee' => (string)($in['payee'] ?? ''),
        'ref' => (string)($in['ref'] ?? ''),
        'note' => (string)($in['note'] ?? ''),
        'by' => $by,
    ];
    upsertByID($d['expenses'], $id, $ex);
}

function handleNewTake(array &$d, array $in, array $u): array {
    $locId = (int)($in['locId'] ?? 0);
    if (locByID($d, $locId) === null) {
        throw bad('Choose a location');
    }
    foreach ($d['takes'] as $t) {
        if ((int)$t['locId'] === $locId && ($t['status'] ?? '') === 'open') {
            throw bad(sprintf('There is already an open stock take for this location (%s)', $t['no']));
        }
    }
    $id = nextID($d, 'take');
    $no = nextNumber($d, 'st', 'ST-');
    $lines = [];
    foreach ($d['products'] as $p) {
        if (empty($p['active']) || !trackedProduct($p)) {
            continue;
        }
        foreach ($p['variants'] ?? [] as $v) {
            $vid = (int)$v['id'];
            $lines[] = [
                'variantId' => $vid,
                'system' => stockAt($d, $vid, $locId),
                'counted' => 0,
                'done' => false,
            ];
        }
    }
    if (count($lines) === 0) {
        throw bad('There are no stock items to count');
    }
    $st = [
        'id' => $id,
        'no' => $no,
        'date' => lseToday(),
        'locId' => $locId,
        'status' => 'open',
        'lines' => $lines,
        'note' => (string)($in['note'] ?? ''),
        'by' => (string)($u['name'] ?? ''),
        'posted' => '',
    ];
    $d['takes'][] = $st;
    return ['id' => $id];
}

function handleSaveTake(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    $ti = null;
    foreach ($d['takes'] as $i => $t) {
        if ((int)$t['id'] === $id) { $ti = $i; break; }
    }
    if ($ti === null || ($d['takes'][$ti]['status'] ?? '') !== 'open') {
        throw bad('Stock take not found or already posted');
    }
    $t = &$d['takes'][$ti];
    $idx = [];
    foreach ($t['lines'] as $i => $l) {
        $idx[(int)$l['variantId']] = $i;
    }
    foreach ($in['lines'] ?? [] as $l) {
        $vid = (int)($l['variantId'] ?? 0);
        if (!isset($idx[$vid])) {
            continue;
        }
        $done = !empty($l['done']);
        $counted = (int)($l['counted'] ?? 0);
        if ($done && $counted < 0) {
            throw bad('Counted quantity cannot be negative');
        }
        $li = $idx[$vid];
        $t['lines'][$li]['counted'] = $counted;
        $t['lines'][$li]['done'] = $done;
    }
}

function handlePostTake(array &$d, array $in, array $u): void {
    $id = (int)($in['id'] ?? 0);
    $ti = null;
    foreach ($d['takes'] as $i => $t) {
        if ((int)$t['id'] === $id) { $ti = $i; break; }
    }
    if ($ti === null || ($d['takes'][$ti]['status'] ?? '') !== 'open') {
        throw bad('Stock take not found or already posted');
    }
    $t = &$d['takes'][$ti];
    $vidx = reindexVidx($d);
    $locId = (int)$t['locId'];
    foreach ($t['lines'] as $l) {
        if (empty($l['done'])) {
            continue;
        }
        $vid = (int)$l['variantId'];
        $diff = (int)$l['counted'] - (int)$l['system'];
        if ($diff === 0) {
            continue;
        }
        if (stockAt($d, $vid, $locId) + $diff < 0) {
            $name = isset($vidx[$vid]) ? $d['products'][$vidx[$vid][0]]['name'] : 'item';
            throw bad(sprintf('%s: counted result would make stock negative - recount it', $name));
        }
        $cost = isset($vidx[$vid]) ? (float)($d['products'][$vidx[$vid][0]]['variants'][$vidx[$vid][1]]['cost'] ?? 0) : 0.0;
        addStock($d, $vid, $locId, $diff, 'adjust', (string)$t['no'], 'Stock take', $cost, (string)($u['name'] ?? ''));
    }
    $t['status'] = 'posted';
    $t['posted'] = lseNowStr();
}

function handleDeleteTake(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    $ti = null;
    foreach ($d['takes'] as $i => $t) {
        if ((int)$t['id'] === $id) { $ti = $i; break; }
    }
    if ($ti === null || ($d['takes'][$ti]['status'] ?? '') !== 'open') {
        throw bad('Only an open stock take can be deleted');
    }
    removeByID($d['takes'], $id);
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
        'id' => 0, 'no' => '', 'date' => '', 'created' => lseNowStr(), 'channel' => '', 'channelRef' => '',
        'customerId' => 0, 'cName' => '', 'cPhone' => '', 'cAddress' => '', 'cCity' => '', 'locId' => 0,
        'lines' => [], 'subtotal' => 0.0, 'codeDisc' => 0.0, 'code' => '', 'promoId' => 0, 'promoName' => '', 'promoDisc' => 0.0,
        'manualDisc' => 0.0, 'pointsUsed' => 0.0, 'pointsValue' => 0.0, 'vat' => 0.0, 'shipping' => 0.0, 'total' => 0.0,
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
    $inPromoId = (int)($in['promoId'] ?? 0);
    if ($inPromoId !== 0 && empty($d['settings']['promoActive']) && ($old === null || (int)($old['promoId'] ?? 0) !== $inPromoId)) {
        throw bad('Activate Promotion mode before applying a promotion discount');
    }
    $o['promoId'] = $inPromoId;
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
            'kind' => (string)($p['kind'] ?? 'physical'),
            'digitalLink' => lseFirstNonEmpty(trim((string)($l['digitalLink'] ?? '')), trim((string)($v['digitalLink'] ?? '')), trim((string)($p['digitalLink'] ?? ''))),
            'digitalNote' => lseFirstNonEmpty(trim((string)($l['digitalNote'] ?? '')), trim((string)($p['digitalNote'] ?? ''))),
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
        throw bad(sprintf('BLACKLISTED: %s is blacklisted (%s)', $cust['name'], $cust['blackReason'] ?? ''));
    }
    $o['cName'] = $name;
    $o['cPhone'] = lseFirstNonEmpty(trim($inPhone), $cust ? (string)($cust['phone'] ?? '') : '');
    $o['cAddress'] = lseFirstNonEmpty(trim((string)($in['cAddress'] ?? '')), $cust ? (string)($cust['address'] ?? '') : '');
    $o['cCity'] = lseFirstNonEmpty(trim((string)($in['cCity'] ?? '')), $cust ? (string)($cust['city'] ?? '') : '');

    if ($o['pointsUsed'] > 0) {
        if ($cust === null) {
            throw bad('Loyalty points need a saved customer');
        }
        $avail = (float)$cust['points'];
        if ($old !== null && (int)$old['customerId'] === (int)$cust['id']) {
            $avail += (float)$old['pointsUsed'];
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

    if (empty($o['no'])) {
        $o['no'] = nextNumber($d, 'order', lseFirstNonEmpty((string)($d['settings']['orderPrefix'] ?? ''), 'ORD-'));
        $o['id'] = nextID($d, 'orderid');
    }

    computeOrder($d, $o);
    deductOrder($d, $vidx, $o, (string)$u['name']);

    if ($old === null) {
        if ($inPaid > (float)$o['total'] + 0.005) {
            throw bad('Paid amount is more than the order total');
        }
        $o['payments'] = [];
        $o['paid'] = 0.0;
        if ($inPaid > 0) {
            $o['payments'][] = [
                'date' => lseToday(),
                'amount' => $inPaid,
                'method' => $o['payMethod'],
                'note' => 'At order',
                'by' => (string)$u['name'],
            ];
            $o['paid'] = $inPaid;
        }
        $st = (string)($in['status'] ?? 'new');
        if (!isset(LSE_STATUS_IDX[$st])) {
            $st = 'new';
        }
        $o['status'] = $st;
        $o['history'] = [['at' => lseNowStr(), 'status' => $st, 'note' => 'Order created', 'by' => (string)$u['name']]];
    } elseif ((float)$o['paid'] > (float)$o['total'] + 0.005) {
        throw bad(sprintf('Order total is now less than what was already paid (%.2f). Record a refund first.', (float)$o['paid']));
    }

    $inCourId = (int)($in['courierId'] ?? 0);
    if ($inCourId !== 0) {
        $o['courierId'] = $inCourId;
        $o['waybill'] = trim((string)($in['waybill'] ?? ''));
        $o['courierFee'] = (float)($in['courierFee'] ?? 0);
    }
    if (!empty($o['courierId'])) {
        $o['waybill'] = lseFirstNonEmpty((string)($in['waybill'] ?? ''), (string)$o['waybill']);
    }
    if (($o['codStatus'] ?? '') === 'remitted' && $old !== null && abs((float)$o['total'] - (float)$old['total']) > 0.005) {
        throw bad('COD for this order is already remitted - the total cannot change');
    }
    refreshCod($o);

    // Commit customer record & loyalty points
    if ($cust === null && trim((string)$o['cPhone']) !== '') {
        $nid = nextID($d, 'customer');
        $nc = [
            'id' => $nid,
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
        $d['customers'][] = $nc;
        $o['customerId'] = $nid;
        $cust = $nc;
        $custIdx = count($d['customers']) - 1;
    } elseif ($cust !== null) {
        $o['customerId'] = (int)$cust['id'];
    }

    if ($old !== null) {
        $oldCustIdx = customerIdxByID($d, (int)($old['customerId'] ?? 0));
        if ($oldCustIdx !== null) {
            $d['customers'][$oldCustIdx]['points'] = (float)($d['customers'][$oldCustIdx]['points'] ?? 0) + (float)($old['pointsUsed'] ?? 0);
        }
        if (!empty($old['code'])) {
            $dci = findCodeIdx($d, (string)$old['code']);
            if ($dci !== null && (int)$d['codes'][$dci]['used'] > 0) {
                $d['codes'][$dci]['used']--;
            }
        }
    }
    if ($custIdx !== null && (float)$o['pointsUsed'] > 0) {
        $d['customers'][$custIdx]['points'] = (float)($d['customers'][$custIdx]['points'] ?? 0) - (float)$o['pointsUsed'];
    }
    if (!empty($o['code'])) {
        $dci = findCodeIdx($d, (string)$o['code']);
        if ($dci !== null) {
            $d['codes'][$dci]['used'] = (int)($d['codes'][$dci]['used'] ?? 0) + 1;
        }
    }
    awardPoints($d, $o);
    if ($old === null && !empty($in['inboxId'])) {
        $ibid = (int)$in['inboxId'];
        foreach ($d['socialInbox'] as &$ib) {
            if ((int)$ib['id'] === $ibid) {
                $ib['status'] = 'converted';
                $ib['orderId'] = (int)$o['id'];
                $ib['orderNo'] = (string)$o['no'];
                break;
            }
        }
        unset($ib);
    }

    return $o;
}

function handleSaveOrder(array &$d, array $in, array $u): array {
    return runAtomic($d, function (array &$d) use ($in, $u): array {
        $id = (int)($in['id'] ?? 0);
        $old = null;
        $oldIdx = null;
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
        return ['id' => $o['id'], 'no' => $o['no']];
    });
}

function handleOrderStatus(array &$d, array $in, array $u): void {
    runAtomic($d, function (array &$d) use ($in, $u): void {
        $vidx = reindexVidx($d);
        $id = (int)($in['id'] ?? 0);
        $oi = orderIdxByID($d, $id);
        if ($oi === null) {
            throw bad('Order not found');
        }
        $o = &$d['orders'][$oi];
        $admin = (($u['role'] ?? '') === 'admin');
        $cur = (string)$o['status'];
        if (!empty($o['cancelled'])) {
            $cur = 'cancelled';
        }
        $newStatus = (string)($in['status'] ?? '');
        $inCourId = (int)($in['courierId'] ?? 0);
        if ($newStatus === $cur && $inCourId === 0) {
            throw bad("Order is already {$cur}");
        }
        switch ($newStatus) {
            case 'cancelled':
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
                break;
            case 'returned':
                if (!$admin) {
                    throw bad('Use Returns to record a return');
                }
                $o['status'] = 'returned';
                break;
            default:
                if (!isset(LSE_STATUS_IDX[$newStatus])) {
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
                } elseif ((LSE_STATUS_IDX[$newStatus] ?? 0) < (LSE_STATUS_IDX[$cur] ?? 0) && !$admin) {
                    throw bad('Only the Owner/Admin can move an order backwards');
                }
                $o['status'] = $newStatus;
                if (($newStatus === 'shipped' || $newStatus === 'delivered') && empty($o['courierId']) && $inCourId === 0 && $newStatus === 'shipped' && ($o['channel'] ?? '') !== 'shop') {
                    throw bad('Choose the courier / rider before marking as shipped');
                }
                break;
        }

        if ($inCourId !== 0) {
            $cour = null;
            foreach ($d['couriers'] as $c) {
                if ((int)$c['id'] === $inCourId) { $cour = $c; break; }
            }
            if ($cour === null) {
                throw bad('Courier not found');
            }
            if (($o['codStatus'] ?? '') === 'remitted' && (int)$o['courierId'] !== $inCourId) {
                throw bad('COD already remitted by another courier');
            }
            $o['courierId'] = $inCourId;
            $w = trim((string)($in['waybill'] ?? ''));
            if ($w !== '') {
                $o['waybill'] = $w;
            }
            $fee = (float)($in['courierFee'] ?? 0);
            if ($fee > 0) {
                $o['courierFee'] = $fee;
            } elseif (empty($o['courierFee'])) {
                $o['courierFee'] = (float)($cour['fee'] ?? 0);
            }
        }

        $note = lseFirstNonEmpty((string)($in['reason'] ?? ''), (string)($in['note'] ?? ''));
        $o['history'][] = ['at' => lseNowStr(), 'status' => $o['status'], 'note' => $note, 'by' => (string)$u['name']];
        refreshCod($o);
        awardPoints($d, $o);
    });
}

function handleOrderPayment(array &$d, array $in, array $u): void {
    $id = (int)($in['id'] ?? 0);
    $oi = orderIdxByID($d, $id);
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

function promoByID(array $d, int $id): ?array {
    foreach ($d['promotions'] ?? [] as $p) {
        if ((int)($p['id'] ?? 0) === $id) {
            return $p;
        }
    }
    return null;
}

function calcPromoDiscount(array $d, array $pr, array $o): float {
    if (empty($pr['active'])) {
        throw bad('Promotion "' . ($pr['name'] ?? '') . '" is switched off');
    }
    $td = lseToday();
    if (!empty($pr['startDate']) && (string)$pr['startDate'] > $td) {
        throw bad('Promotion "' . ($pr['name'] ?? '') . '" has not started yet');
    }
    if (!empty($pr['endDate']) && (string)$pr['endDate'] < $td) {
        throw bad('Promotion "' . ($pr['name'] ?? '') . '" has expired');
    }
    if (!empty($pr['channel']) && strcasecmp((string)$pr['channel'], (string)($o['channel'] ?? '')) !== 0) {
        throw bad('Promotion "' . ($pr['name'] ?? '') . '" applies only to ' . $pr['channel']);
    }
    $sub = (float)($o['subtotal'] ?? 0);
    if ($sub < (float)($pr['minTotal'] ?? 0)) {
        throw bad(sprintf('Promotion "%s" needs a minimum order of %.2f', $pr['name'] ?? '', (float)($pr['minTotal'] ?? 0)));
    }
    $elig = $sub;
    $cat = trim((string)($pr['category'] ?? ''));
    if ($cat !== '') {
        $elig = 0.0;
        $vidx = reindexVidx($d);
        foreach ($o['lines'] ?? [] as $l) {
            $vid = (int)($l['variantId'] ?? 0);
            if (isset($vidx[$vid]) && strcasecmp(trim((string)($d['products'][$vidx[$vid][0]]['category'] ?? '')), $cat) === 0) {
                $elig += (int)$l['qty'] * (float)$l['price'] - (float)($l['discount'] ?? 0);
            }
        }
        $elig = lseRound2($elig);
        if ($elig <= 0) {
            throw bad('No items in category "' . $cat . '" match promotion "' . ($pr['name'] ?? '') . '"');
        }
    }
    $val = (float)($pr['value'] ?? 0);
    $disc = (($pr['type'] ?? '') === 'percent') ? lseRound2($elig * $val / 100.0) : $val;
    return lseRound2(min($disc, $elig));
}

function handleTogglePromotion(array &$d, array $in): array {
    $d['settings']['promoActive'] = !empty($in['active']);
    if (isset($in['title']) && trim((string)$in['title']) !== '') {
        $d['settings']['promoTitle'] = trim((string)$in['title']);
    }
    return ['promoActive' => !empty($d['settings']['promoActive']), 'promoTitle' => (string)($d['settings']['promoTitle'] ?? '')];
}

function handleSavePromotion(array &$d, array $in): array {
    if (empty($d['settings']['promoActive'])) {
        throw bad('Activate Promotion first before adding or editing promotion discounts');
    }
    $name = trim((string)($in['name'] ?? ''));
    if ($name === '') {
        throw bad('Enter a promotion discount name');
    }
    $type = (($in['type'] ?? '') === 'fixed') ? 'fixed' : 'percent';
    $val = (float)($in['value'] ?? 0);
    if ($val <= 0 || ($type === 'percent' && $val > 100)) {
        throw bad('Check the discount value');
    }
    $id = (int)($in['id'] ?? 0);
    if ($id === 0) {
        $id = nextID($d, 'promo');
    }
    upsertByID($d['promotions'], $id, [
        'id' => $id,
        'name' => $name,
        'type' => $type,
        'value' => $val,
        'minTotal' => max(0.0, (float)($in['minTotal'] ?? 0)),
        'channel' => trim((string)($in['channel'] ?? '')),
        'category' => trim((string)($in['category'] ?? '')),
        'startDate' => trim((string)($in['startDate'] ?? '')),
        'endDate' => trim((string)($in['endDate'] ?? '')),
        'active' => array_key_exists('active', $in) ? !empty($in['active']) : true,
    ]);
    return ['id' => $id];
}

function handleSaveSettings(array &$d, array $in): void {
    $st = array_merge($d['settings'], $in);
    $st['businessName'] = trim((string)($st['businessName'] ?? ''));
    if ($st['businessName'] === '') {
        throw bad('Business name is required');
    }
    $st['thermalWidth'] = ((int)($st['thermalWidth'] ?? 80) === 58) ? 58 : 80;
    $ls = trim((string)($st['labelSize'] ?? 'A6'));
    if (in_array($ls, ['A6', 'A5', '4x6', '100x150', '100x100', '100x70', '80x50', '58x40', '50x25'], true)) {
        $st['labelSize'] = $ls;
    } else {
        $st['labelSize'] = 'A6';
    }
    $dl = (string)($st['defaultLang'] ?? 'en');
    $st['defaultLang'] = in_array($dl, ['en', 'si', 'ta'], true) ? $dl : 'en';
    $th = (string)($st['theme'] ?? 'default');
    $st['theme'] = in_array($th, ['default', 'dark', 'light', 'christmas', 'newyear'], true) ? $th : 'default';
    $st['promoTitle'] = trim((string)($st['promoTitle'] ?? ''));
    $st['promoActive'] = !empty($st['promoActive']);
    $oldSoc = is_array($d['settings']['social'] ?? null) ? $d['settings']['social'] : [];
    $inSoc = is_array($st['social'] ?? null) ? $st['social'] : [];
    $st['social'] = array_merge($oldSoc, $inSoc);
    if (empty($st['social']['webhookSecret'])) $st['social']['webhookSecret'] = $oldSoc['webhookSecret'] ?? lseRandHex(16);
    if (empty($st['social']['verifyToken'])) $st['social']['verifyToken'] = $oldSoc['verifyToken'] ?? lseRandHex(12);
    $st['orderPrefix'] = strtoupper(lseFirstNonEmpty((string)($st['orderPrefix'] ?? ''), 'ORD-'));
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
    $st['channels'] = $chs;
    if (isset($in['expenseCats']) && is_array($in['expenseCats'])) {
        $st['expenseCats'] = array_values(array_filter(array_map('trim', $in['expenseCats'])));
    }
    $st['openingCash'] = (float)($in['openingCash'] ?? $st['openingCash'] ?? 0);
    $st['openingBank'] = (float)($in['openingBank'] ?? $st['openingBank'] ?? 0);
    $d['settings'] = $st;
}

function handleSaveUser(array &$d, array $in): void {
    $id = (int)($in['id'] ?? 0);
    $login = trim((string)($in['login'] ?? ''));
    $name = trim((string)($in['name'] ?? ''));
    if ($login === '' || $name === '') {
        throw bad('Name and username are required');
    }
    $role = (string)($in['role'] ?? 'sales');
    if (!in_array($role, ['admin', 'sales', 'warehouse', 'accounts'], true)) {
        $role = 'sales';
    }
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
    $customPerms = ($role !== 'admin') && !empty($in['customPerms']) && is_array($in['perms'] ?? null);
    $cleanPerms = [];
    if ($customPerms) {
        foreach (LSE_ALL_PERMS as $k) {
            $cleanPerms[$k] = !empty($in['perms'][$k]);
        }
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
            'customPerms' => $customPerms,
            'perms' => $cleanPerms,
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
    $d['users'][$targetIdx]['customPerms'] = $customPerms;
    $d['users'][$targetIdx]['perms'] = $cleanPerms;
    if ($pw !== '') {
        if (strlen($pw) < 4) {
            throw bad('Password must be at least 4 characters');
        }
        $salt = lseRandHex(8);
        $d['users'][$targetIdx]['salt'] = $salt;
        $d['users'][$targetIdx]['hash'] = lseHashPw($pw, $salt);
    }
}
