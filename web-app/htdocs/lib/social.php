<?php
declare(strict_types=1);

function lseDefaultSocialConfig(): array {
    return [
        'webhookSecret' => lseRandHex(16),
        'verifyToken' => lseRandHex(12),
        'autoCreate' => false,
        'defaultLocId' => 1,
        'bridgeUrl' => '',
        'bridgeToken' => '',
        'bridgeAutoSync' => false,
        'fbPageUrl' => '',
        'fbPageId' => '',
        'fbToken' => '',
        'waPhone' => '',
        'waPhoneId' => '',
        'waToken' => '',
        'igHandle' => '',
        'igUserId' => '',
        'igToken' => '',
        'webStoreUrl' => '',
    ];
}

function lseNormSLPhone(string $raw): string {
    $d = preg_replace('/\D+/', '', $raw) ?? '';
    if (str_starts_with($d, '94') && strlen($d) >= 11) {
        $d = '0' . substr($d, 2);
    } elseif (strlen($d) === 9 && str_starts_with($d, '7')) {
        $d = '0' . $d;
    }
    return (strlen($d) === 10 && str_starts_with($d, '07')) ? $d : '';
}

function lseParseSocialText(string $text, string $channel, array $d): array {
    $lowAll = strtolower($text);
    $pay = 'cod';
    if (str_contains($lowAll, 'bank') || str_contains($lowAll, 'transfer') || str_contains($lowAll, 'deposit')) {
        $pay = 'bank';
    } elseif (str_contains($lowAll, 'card') || str_contains($lowAll, 'visa') || str_contains($lowAll, 'master')) {
        $pay = 'card';
    } elseif (str_contains($lowAll, 'online') || str_contains($lowAll, 'payhere')) {
        $pay = 'online';
    } elseif (str_contains($lowAll, 'cash') && !str_contains($lowAll, 'cash on delivery')) {
        $pay = 'cash';
    }

    $phone = '';
    if (preg_match('/(?:\+?94[\s\-]?|0)7\d[\s\-]?\d{3}[\s\-]?\d{4}/', $text, $m)) {
        $phone = lseNormSLPhone($m[0]);
    }

    $cities = [
        'Colombo', 'Dehiwala', 'Mount Lavinia', 'Moratuwa', 'Sri Jayawardenepura Kotte', 'Nugegoda', 'Maharagama',
        'Kottawa', 'Homagama', 'Piliyandala', 'Kelaniya', 'Kadawatha', 'Kiribathgoda', 'Wattala', 'Ja-Ela',
        'Negombo', 'Gampaha', 'Minuwangoda', 'Veyangoda', 'Kalutara', 'Panadura', 'Horana', 'Beruwala',
        'Kandy', 'Peradeniya', 'Gampola', 'Katugastota', 'Matale', 'Dambulla', 'Nuwara Eliya', 'Hatton',
        'Galle', 'Ambalangoda', 'Matara', 'Weligama', 'Tangalle', 'Hambantota', 'Kurunegala', 'Kuliyapitiya',
        'Puttalam', 'Chilaw', 'Anuradhapura', 'Polonnaruwa', 'Badulla', 'Bandarawela', 'Welimada', 'Monaragala',
        'Ratnapura', 'Balangoda', 'Embilipitiya', 'Kegalle', 'Mawanella', 'Avissawella', 'Jaffna', 'Kilinochchi',
        'Vavuniya', 'Mannar', 'Trincomalee', 'Batticaloa', 'Ampara', 'Kalmunai',
    ];
    $city = '';
    foreach ($cities as $c) {
        if (str_contains($lowAll, strtolower($c))) {
            $city = $c;
            break;
        }
    }

    $cands = [];
    foreach ($d['products'] ?? [] as $p) {
        if (empty($p['active'])) continue;
        $vars = $p['variants'] ?? [];
        foreach ($vars as $v) {
            $keys = [];
            $sku = strtolower(trim((string)($v['sku'] ?? '')));
            if ($sku !== '') $keys[] = $sku;
            $full = trim((string)$p['name'] . ' ' . (string)($v['attrs'] ?? ''));
            if ($full !== '') $keys[] = strtolower($full);
            if (count($vars) === 1 && trim((string)$p['name']) !== '') {
                $keys[] = strtolower(trim((string)$p['name']));
            }
            $maxLen = 0;
            foreach ($keys as $k) {
                $maxLen = max($maxLen, strlen($k));
            }
            $cands[] = [
                'vid' => (int)$v['id'],
                'sku' => (string)($v['sku'] ?? ''),
                'name' => $full,
                'price' => (float)($v['price'] ?? 0),
                'keys' => $keys,
                'len' => $maxLen,
            ];
        }
    }
    usort($cands, fn($a, $b) => $b['len'] <=> $a['len']);

    $lineQty = function (string $ln): int {
        if (preg_match('/(?:\bx\s*(\d{1,3})\b|\b(\d{1,3})\s*x\b|\*\s*(\d{1,3})\b|qty\s*[:=\-]?\s*(\d{1,3})\b)/i', $ln, $m)) {
            for ($i = 1; $i < count($m); $i++) {
                if (!empty($m[$i])) {
                    $q = (int)$m[$i];
                    if ($q > 0 && $q <= 500) return $q;
                }
            }
        }
        return 1;
    };

    $name = '';
    $address = '';
    $freeAddr = [];
    $lines = [];
    $seenV = [];

    foreach (preg_split('/\r?\n/', $text) ?: [] as $raw) {
        $ln = trim($raw);
        if ($ln === '') continue;
        $lowLn = strtolower($ln);
        $matched = false;
        foreach ($cands as $c) {
            foreach ($c['keys'] as $k) {
                if (strlen($k) >= 3 && str_contains($lowLn, $k)) {
                    $q = $lineQty($ln);
                    if (isset($seenV[$c['vid']])) {
                        $lines[$seenV[$c['vid']]]['qty'] += $q;
                    } else {
                        $seenV[$c['vid']] = count($lines);
                        $lines[] = [
                            'variantId' => $c['vid'],
                            'sku' => $c['sku'],
                            'name' => $c['name'],
                            'qty' => $q,
                            'price' => $c['price'],
                        ];
                    }
                    $matched = true;
                    break;
                }
            }
            if ($matched) break;
        }
        if (preg_match('/^(name|customer|full\s*name|phone|mobile|tel|contact|address|addr|city|town|district|payment|pay|note|notes|items?|order|product|sku|qty)\s*[:=\-]\s*(.+)$/i', $ln, $m)) {
            $lbl = strtolower(trim($m[1]));
            $val = trim($m[2]);
            if (str_contains($lbl, 'name') || $lbl === 'customer') {
                if ($name === '') $name = $val;
            } elseif (str_contains($lbl, 'phone') || in_array($lbl, ['mobile', 'tel', 'contact'], true)) {
                $p = lseNormSLPhone($val);
                if ($p !== '') $phone = $p;
            } elseif (str_contains($lbl, 'addr')) {
                $address = $val;
            } elseif (in_array($lbl, ['city', 'town', 'district'], true)) {
                $city = $val;
            }
            continue;
        }
        if (!$matched) {
            $stripped = trim((string)preg_replace('/(?:\+?94[\s\-]?|0)7\d[\s\-]?\d{3}[\s\-]?\d{4}/', '', $ln));
            if ($stripped === '') continue;
            if ($name === '' && !preg_match('/\d/', $stripped) && mb_strlen($stripped) >= 2 && mb_strlen($stripped) <= 50) {
                $name = $stripped;
            } elseif ($address === '' && (str_contains($stripped, ',') || preg_match('/\d/', $stripped) || preg_match('/\b(rd|road|lane|mawatha)\b/i', $stripped))) {
                $freeAddr[] = $stripped;
            }
        }
    }
    if ($address === '' && count($freeAddr) > 0) {
        $address = implode(', ', $freeAddr);
    }
    return [$name, $phone, $address, $city, $pay, $lines];
}

function lseExtractWebhookEvents(array $m): array {
    $out = [];
    if (!empty($m['entry']) && is_array($m['entry'])) {
        $obj = (string)($m['object'] ?? '');
        foreach ($m['entry'] as $em) {
            if (!is_array($em)) continue;
            foreach ($em['changes'] ?? [] as $cm) {
                $val = $cm['value'] ?? null;
                if (!is_array($val)) continue;
                $contactNames = [];
                foreach ($val['contacts'] ?? [] as $c) {
                    $waid = (string)($c['wa_id'] ?? '');
                    if ($waid !== '' && !empty($c['profile']['name'])) {
                        $contactNames[$waid] = (string)$c['profile']['name'];
                    }
                }
                foreach ($val['messages'] ?? [] as $mm) {
                    $from = (string)($mm['from'] ?? '');
                    $mid = (string)($mm['id'] ?? '');
                    $txt = (string)($mm['text']['body'] ?? $mm['button']['text'] ?? '');
                    if (trim($txt) === '') continue;
                    $out[] = [
                        'externalId' => $mid !== '' ? $mid : 'wa-' . $from . '-' . uniqid(),
                        'channel' => 'whatsapp',
                        'senderName' => $contactNames[$from] ?? '',
                        'senderHandle' => $from,
                        'phone' => lseNormSLPhone($from),
                        'message' => $txt,
                    ];
                }
            }
            foreach ($em['messaging'] ?? [] as $mm) {
                $msg = $mm['message'] ?? null;
                if (!is_array($msg) || !empty($msg['is_echo'])) continue;
                $txt = trim((string)($msg['text'] ?? ''));
                if ($txt === '') continue;
                $ch = str_contains(strtolower($obj), 'instagram') ? 'instagram' : 'facebook';
                $senderId = (string)($mm['sender']['id'] ?? '');
                $mid = (string)($msg['mid'] ?? '');
                $out[] = [
                    'externalId' => $mid !== '' ? $mid : $ch . '-' . $senderId . '-' . uniqid(),
                    'channel' => $ch,
                    'senderHandle' => $senderId,
                    'message' => $txt,
                ];
            }
        }
        if (count($out) > 0) return $out;
    }

    $extId = lseFirstNonEmpty((string)($m['externalId'] ?? ''), (string)($m['id'] ?? ''), (string)($m['order_id'] ?? ''), (string)($m['ref'] ?? ''));
    $ev = [
        'externalId' => $extId !== '' ? $extId : 'hook-' . uniqid(),
        'channel' => lseFirstNonEmpty((string)($m['channel'] ?? ''), (string)($m['source'] ?? ''), (string)($m['platform'] ?? ''), 'website'),
        'senderName' => lseFirstNonEmpty((string)($m['senderName'] ?? ''), (string)($m['name'] ?? ''), (string)($m['customerName'] ?? ''), (string)($m['cName'] ?? '')),
        'senderHandle' => lseFirstNonEmpty((string)($m['senderHandle'] ?? ''), (string)($m['handle'] ?? ''), (string)($m['username'] ?? '')),
        'phone' => lseFirstNonEmpty((string)($m['phone'] ?? ''), (string)($m['cPhone'] ?? ''), (string)($m['mobile'] ?? ''), (string)($m['tel'] ?? '')),
        'address' => lseFirstNonEmpty((string)($m['address'] ?? ''), (string)($m['cAddress'] ?? '')),
        'city' => lseFirstNonEmpty((string)($m['city'] ?? ''), (string)($m['cCity'] ?? '')),
        'payMethod' => lseFirstNonEmpty((string)($m['payMethod'] ?? ''), (string)($m['payment'] ?? '')),
        'message' => lseFirstNonEmpty((string)($m['message'] ?? ''), (string)($m['text'] ?? ''), (string)($m['body'] ?? ''), (string)($m['note'] ?? '')),
        'items' => is_array($m['items'] ?? null) ? $m['items'] : [],
    ];
    if ($ev['message'] !== '' || count($ev['items']) > 0 || $ev['phone'] !== '') {
        return [$ev];
    }
    return [];
}

function lseIngestSocialEvents(array &$d, array $events): array {
    $createdInbox = 0;
    $autoOrders = 0;
    runAtomic($d, function (array &$d) use ($events, &$createdInbox, &$autoOrders): void {
        foreach ($events as $ev) {
            $ext = (string)($ev['externalId'] ?? '');
            if ($ext !== '') {
                foreach ($d['socialInbox'] ?? [] as $ex) {
                    if (($ex['externalId'] ?? '') === $ext) continue 2;
                }
            }
            $ch = strtolower(trim((string)($ev['channel'] ?? 'other')));
            if (!channelKnown($d, $ch) && !empty($d['settings']['channels'])) {
                $ch = (string)$d['settings']['channels'][0]['key'];
            }
            [$name, $phone, $addr, $city, $pay, $lines] = lseParseSocialText((string)($ev['message'] ?? ''), $ch, $d);
            $name = lseFirstNonEmpty((string)($ev['senderName'] ?? ''), $name, (string)($ev['senderHandle'] ?? ''));
            if (!empty($ev['phone'])) {
                $np = lseNormSLPhone((string)$ev['phone']);
                $phone = $np !== '' ? $np : trim((string)$ev['phone']);
            }
            if (!empty($ev['address'])) $addr = trim((string)$ev['address']);
            if (!empty($ev['city'])) $city = trim((string)$ev['city']);
            if (!empty($ev['payMethod'])) $pay = lseValidMethod((string)$ev['payMethod']);

            foreach ($ev['items'] ?? [] as $il) {
                $vidIn = (int)($il['variantId'] ?? 0);
                $skuIn = trim((string)($il['sku'] ?? ''));
                $foundP = null;
                $foundV = null;
                foreach ($d['products'] ?? [] as $p) {
                    foreach ($p['variants'] ?? [] as $v) {
                        if (($vidIn > 0 && (int)$v['id'] === $vidIn) || ($skuIn !== '' && strcasecmp((string)$v['sku'], $skuIn) === 0)) {
                            $foundP = $p;
                            $foundV = $v;
                            break 2;
                        }
                    }
                }
                if ($foundV !== null) {
                    $q = max(1, (int)($il['qty'] ?? 1));
                    $pr = (float)($il['price'] ?? 0);
                    if ($pr <= 0) $pr = (float)($foundV['price'] ?? 0);
                    $lines[] = [
                        'variantId' => (int)$foundV['id'],
                        'sku' => (string)$foundV['sku'],
                        'name' => trim((string)$foundP['name'] . ' ' . (string)($foundV['attrs'] ?? '')),
                        'qty' => $q,
                        'price' => $pr,
                    ];
                }
            }

            $sub = 0.0;
            foreach ($lines as $l) {
                $sub += (int)$l['qty'] * (float)$l['price'];
            }
            $sub = lseRound2($sub);

            $item = [
                'id' => nextID($d, 'inbox'),
                'externalId' => $ext,
                'at' => lseNowStr(),
                'date' => lseToday(),
                'channel' => $ch,
                'senderName' => $name,
                'senderHandle' => (string)($ev['senderHandle'] ?? ''),
                'phone' => $phone,
                'address' => $addr,
                'city' => $city,
                'payMethod' => $pay,
                'message' => trim((string)($ev['message'] ?? '')),
                'lines' => $lines,
                'subtotal' => $sub,
                'status' => 'new',
                'orderId' => 0,
                'orderNo' => '',
                'note' => '',
            ];

            $sc = $d['settings']['social'] ?? [];
            if (!empty($sc['autoCreate']) && count($lines) > 0 && $name !== '' && $phone !== '') {
                $locId = (int)($sc['defaultLocId'] ?? 0);
                if ($locId === 0 && !empty($d['locations'])) {
                    $locId = (int)$d['locations'][0]['id'];
                }
                $oLines = [];
                foreach ($lines as $l) {
                    $oLines[] = ['variantId' => $l['variantId'], 'qty' => $l['qty'], 'price' => $l['price']];
                }
                try {
                    $sysUser = ['id' => 0, 'name' => 'Auto (' . strtoupper($ch) . ')', 'role' => 'admin'];
                    $o = buildOrderAndCommit($d, [
                        'date' => lseToday(),
                        'channel' => $ch,
                        'channelRef' => $ext,
                        'cName' => $name,
                        'cPhone' => $phone,
                        'cAddress' => $addr,
                        'cCity' => $city,
                        'locId' => $locId,
                        'lines' => $oLines,
                        'payMethod' => $pay,
                        'status' => 'new',
                        'notes' => 'Auto-loaded from ' . $ch,
                    ], null, $sysUser);
                    $d['orders'][] = $o;
                    $item['status'] = 'auto_order';
                    $item['orderId'] = (int)$o['id'];
                    $item['orderNo'] = (string)$o['no'];
                    $item['note'] = 'Auto-created ' . $o['no'];
                    $autoOrders++;
                } catch (Throwable $e) {
                    $item['note'] = 'Waiting review: ' . $e->getMessage();
                }
            }
            $d['socialInbox'][] = $item;
            if (count($d['socialInbox']) > 500) {
                $d['socialInbox'] = array_slice($d['socialInbox'], -500);
            }
            $createdInbox++;
        }
    });
    return ['inbox' => $createdInbox, 'orders' => $autoOrders];
}

function lseHttpGetJson(string $url): array {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_SSL_VERIFYPEER => true,
        ]);
        $body = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        if ($body === false) {
            throw new RuntimeException($err ?: 'HTTP request failed');
        }
        $j = json_decode($body, true);
        if ($code >= 400) {
            throw new RuntimeException('Meta API ' . $code . ': ' . ($j['error']['message'] ?? $body));
        }
        return is_array($j) ? $j : [];
    }
    $ctx = stream_context_create(['http' => ['timeout' => 10, 'ignore_errors' => true]]);
    $body = @file_get_contents($url, false, $ctx);
    if ($body === false) {
        throw new RuntimeException('HTTP request failed');
    }
    $j = json_decode($body, true);
    return is_array($j) ? $j : [];
}

function lseFetchMetaConversations(string $channel, string $targetId, string $token): array {
    $u = 'https://graph.facebook.com/v21.0/' . rawurlencode($targetId)
        . '/conversations?fields=participants,messages.limit(8){id,message,from,created_time}&limit=15&access_token='
        . rawurlencode($token);
    $res = lseHttpGetJson($u);
    $evs = [];
    foreach ($res['data'] ?? [] as $conv) {
        foreach ($conv['messages']['data'] ?? [] as $m) {
            $txt = trim((string)($m['message'] ?? ''));
            $fromId = (string)($m['from']['id'] ?? '');
            if ($txt === '' || $fromId === $targetId) continue;
            $evs[] = [
                'externalId' => (string)($m['id'] ?? ''),
                'channel' => $channel,
                'senderName' => (string)($m['from']['name'] ?? ''),
                'senderHandle' => $fromId,
                'message' => $txt,
            ];
        }
    }
    return $evs;
}
