<?php
declare(strict_types=1);

function xlsxColName(int $i): string {
    $s = '';
    while ($i >= 0) {
        $s = chr(ord('A') + ($i % 26)) . $s;
        $i = intdiv($i, 26) - 1;
    }
    return $s;
}

function xlsxXmlEsc(string $s): string {
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $s) ?? '';
    return htmlspecialchars($s, ENT_XML1 | ENT_QUOTES, 'UTF-8');
}

function xlsxSafeSheetName(string $n, array &$used): string {
    $n = str_replace(['\\', '/', '?', '*', '[', ']', ':'], '-', $n);
    if (strlen($n) > 31) {
        $n = substr($n, 0, 31);
    }
    if ($n === '') {
        $n = 'Sheet';
    }
    $base = $n;
    $i = 2;
    while (isset($used[strtolower($n)])) {
        $n = substr($base, 0, min(strlen($base), 28)) . $i;
        $i++;
    }
    $used[strtolower($n)] = true;
    return $n;
}

function xlsxTrimFloat(float $f): string {
    $s = sprintf('%.4f', $f);
    $s = rtrim($s, '0');
    $s = rtrim($s, '.');
    if ($s === '' || $s === '-') {
        return '0';
    }
    return $s;
}

function buildXlsx(array $sheets): string {
    if (!class_exists('ZipArchive')) {
        throw new RuntimeException('PHP ZipArchive extension is required for Excel export');
    }
    $tmp = tempnam(sys_get_temp_dir(), 'lse_xlsx_');
    if ($tmp === false) {
        throw new RuntimeException('Cannot create temporary file for Excel export');
    }
    $zip = new ZipArchive();
    if ($zip->open($tmp, ZipArchive::OVERWRITE | ZipArchive::CREATE) !== true) {
        @unlink($tmp);
        throw new RuntimeException('Cannot open ZipArchive for Excel export');
    }

    $used = [];
    $names = [];
    foreach ($sheets as $i => $sh) {
        $names[$i] = xlsxSafeSheetName((string)$sh['name'], $used);
    }

    $ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
    foreach ($sheets as $i => $_) {
        $idx = $i + 1;
        $ct .= "<Override PartName=\"/xl/worksheets/sheet{$idx}.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>";
    }
    $ct .= '</Types>';
    $zip->addFromString('[Content_Types].xml', $ct);

    $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');

    $wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>';
    $rel = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    foreach ($sheets as $i => $_) {
        $idx = $i + 1;
        $wb .= '<sheet name="' . xlsxXmlEsc($names[$i]) . "\" sheetId=\"{$idx}\" r:id=\"rId{$idx}\"/>";
        $rel .= "<Relationship Id=\"rId{$idx}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet{$idx}.xml\"/>";
    }
    $wb .= '</sheets></workbook>';
    $rel .= '<Relationship Id="rId' . (count($sheets) + 1) . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';

    $zip->addFromString('xl/workbook.xml', $wb);
    $zip->addFromString('xl/_rels/workbook.xml.rels', $rel);

    $styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F3F5"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>';
    $zip->addFromString('xl/styles.xml', $styles);

    foreach ($sheets as $i => $sh) {
        $idx = $i + 1;
        $rows = (array)($sh['rows'] ?? []);
        $out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
        foreach ($rows as $ri => $r) {
            $rowNum = $ri + 1;
            $out .= "<row r=\"{$rowNum}\">";
            foreach ((array)$r as $ci => $val) {
                $col = xlsxColName($ci) . $rowNum;
                $sAttr = ($ri === 0) ? ' s="1"' : '';
                if ($val === null) {
                    continue;
                }
                if (is_bool($val)) {
                    $b = $val ? '1' : '0';
                    $out .= "<c r=\"{$col}\" t=\"b\"{$sAttr}><v>{$b}</v></c>";
                } elseif (is_int($val)) {
                    $out .= "<c r=\"{$col}\"{$sAttr}><v>{$val}</v></c>";
                } elseif (is_float($val)) {
                    $f = xlsxTrimFloat($val);
                    $out .= "<c r=\"{$col}\"{$sAttr}><v>{$f}</v></c>";
                } else {
                    $str = xlsxXmlEsc((string)$val);
                    $out .= "<c r=\"{$col}\" t=\"inlineStr\"{$sAttr}><is><t>{$str}</t></is></c>";
                }
            }
            $out .= '</row>';
        }
        $out .= '</sheetData></worksheet>';
        $zip->addFromString("xl/worksheets/sheet{$idx}.xml", $out);
    }

    $zip->close();
    $bytes = file_get_contents($tmp);
    @unlink($tmp);
    if ($bytes === false) {
        throw new RuntimeException('Failed to read generated Excel workbook');
    }
    return $bytes;
}

function buildWorkbookBytes(array $d): string {
    $locName = [];
    foreach ($d['locations'] ?? [] as $l) {
        $locName[(int)$l['id']] = (string)$l['name'];
    }
    $vidx = [];
    foreach ($d['products'] ?? [] as $p) {
        foreach ($p['variants'] ?? [] as $v) {
            $vidx[(int)$v['id']] = [$p, $v];
        }
    }
    $stockAt = function (int $vid, int $lid) use ($d): int {
        $k = $vid . ':' . $lid;
        return (int)($d['stock'][$k] ?? 0);
    };
    $stockTotal = function (int $vid) use ($d, $stockAt): int {
        $t = 0;
        foreach ($d['locations'] ?? [] as $l) {
            $t += $stockAt($vid, (int)$l['id']);
        }
        return $t;
    };

    $prod = [['Product', 'Category', 'Kind', 'Bundle', 'Variant', 'SKU', 'Barcode', 'Price', 'Cost', 'Warranty (months)', 'Active', 'Total stock', 'Digital Link']];
    $stock = [['Product', 'Variant', 'SKU', 'Location', 'Qty', 'Reorder level']];
    foreach ($d['products'] ?? [] as $p) {
        $tracked = (($p['kind'] ?? 'physical') === 'physical') && empty($p['isBundle']);
        foreach ($p['variants'] ?? [] as $v) {
            $vid = (int)$v['id'];
            $dl = lseFirstNonEmpty((string)($v['digitalLink'] ?? ''), (string)($p['digitalLink'] ?? ''));
            $prod[] = [
                (string)$p['name'], (string)($p['category'] ?? ''), (string)($p['kind'] ?? 'physical'),
                !empty($p['isBundle']), (string)($v['attrs'] ?? ''), (string)($v['sku'] ?? ''),
                (string)($v['barcode'] ?? ''), (float)($v['price'] ?? 0), (float)($v['cost'] ?? 0),
                (int)($p['warrantyMonths'] ?? 0), !empty($p['active']), $stockTotal($vid), $dl,
            ];
            if ($tracked) {
                foreach ($d['locations'] ?? [] as $l) {
                    $stock[] = [
                        (string)$p['name'], (string)($v['attrs'] ?? ''), (string)($v['sku'] ?? ''),
                        (string)$l['name'], $stockAt($vid, (int)$l['id']), (int)($v['reorder'] ?? 0),
                    ];
                }
            }
        }
    }

    $cour = [];
    foreach ($d['couriers'] ?? [] as $c) {
        $cour[(int)$c['id']] = (string)$c['name'];
    }
    $ord = [['Order No', 'Date', 'Channel', 'Channel ref', 'Customer', 'Phone', 'City', 'Status', 'Payment', 'Subtotal', 'Discounts', 'VAT', 'Shipping', 'Total', 'Paid', 'Balance', 'COD', 'COD status', 'Courier', 'Waybill', 'Courier fee', 'Commission']];
    $lines = [['Order No', 'Date', 'SKU', 'Item', 'Variant', 'Qty', 'Price', 'Line discount', 'Unit cost', 'Warranty (months)']];
    foreach ($d['orders'] ?? [] as $o) {
        $disc = (float)($o['codeDisc'] ?? 0) + (float)($o['promoDisc'] ?? 0) + (float)($o['manualDisc'] ?? 0) + (float)($o['pointsValue'] ?? 0);
        $bal = lseRound2((float)($o['total'] ?? 0) - (float)($o['returnedValue'] ?? 0) - (float)($o['paid'] ?? 0));
        $ord[] = [
            (string)$o['no'], (string)$o['date'], (string)$o['channel'], (string)($o['channelRef'] ?? ''),
            (string)$o['cName'], (string)($o['cPhone'] ?? ''), (string)($o['cCity'] ?? ''),
            (string)$o['status'], (string)$o['payMethod'], (float)($o['subtotal'] ?? 0),
            $disc, (float)($o['vat'] ?? 0), (float)($o['shipping'] ?? 0), (float)($o['total'] ?? 0),
            (float)($o['paid'] ?? 0), $bal, (float)($o['codAmount'] ?? 0), (string)($o['codStatus'] ?? ''),
            $cour[(int)($o['courierId'] ?? 0)] ?? '', (string)($o['waybill'] ?? ''),
            (float)($o['courierFee'] ?? 0), (float)($o['commission'] ?? 0),
        ];
        foreach ($o['lines'] ?? [] as $l) {
            $lines[] = [
                (string)$o['no'], (string)$o['date'], (string)($l['sku'] ?? ''), (string)($l['name'] ?? ''),
                (string)($l['attrs'] ?? ''), (int)($l['qty'] ?? 0), (float)($l['price'] ?? 0),
                (float)($l['discount'] ?? 0), (float)($l['cost'] ?? 0), (int)($l['warranty'] ?? 0),
            ];
        }
    }

    $cust = [['Name', 'Phone', 'Phone 2', 'Email', 'Address', 'City', 'Points', 'Blacklisted', 'Notes']];
    foreach ($d['customers'] ?? [] as $c) {
        $cust[] = [
            (string)$c['name'], (string)($c['phone'] ?? ''), (string)($c['phone2'] ?? ''),
            (string)($c['email'] ?? ''), (string)($c['address'] ?? ''), (string)($c['city'] ?? ''),
            (float)($c['points'] ?? 0), !empty($c['blacklisted']), (string)($c['notes'] ?? ''),
        ];
    }

    $sup = [['Code', 'Name', 'Contact', 'Phone', 'Email', 'Address', 'VAT no', 'Credit days', 'Bank', 'Opening balance', 'Inactive', 'Notes']];
    $supN = [];
    foreach ($d['suppliers'] ?? [] as $c) {
        $supN[(int)$c['id']] = (string)$c['name'];
        $sup[] = [
            (string)($c['code'] ?? ''), (string)$c['name'], (string)($c['contact'] ?? ''),
            (string)($c['phone'] ?? ''), (string)($c['email'] ?? ''), (string)($c['address'] ?? ''),
            (string)($c['vatNo'] ?? ''), (int)($c['termsDays'] ?? 0), (string)($c['bank'] ?? ''),
            (float)($c['opening'] ?? 0), !empty($c['inactive']), (string)($c['notes'] ?? ''),
        ];
    }

    $cs = [['Name', 'Kind', 'Phone', 'Fee / parcel', 'COD %', 'Active']];
    foreach ($d['couriers'] ?? [] as $c) {
        $cs[] = [(string)$c['name'], (string)($c['kind'] ?? 'courier'), (string)($c['phone'] ?? ''), (float)($c['fee'] ?? 0), (float)($c['codPct'] ?? 0), !empty($c['active'])];
    }

    $rm = [['Date', 'Courier', 'Orders', 'COD total', 'Fees', 'Received', 'Note']];
    foreach ($d['remits'] ?? [] as $r) {
        $rm[] = [(string)$r['date'], $cour[(int)($r['courierId'] ?? 0)] ?? '', count($r['orderIds'] ?? []), (float)($r['codTotal'] ?? 0), (float)($r['fees'] ?? 0), (float)($r['received'] ?? 0), (string)($r['note'] ?? '')];
    }

    $rt = [['Return No', 'Date', 'Order', 'Type', 'Item', 'Qty', 'Reason', 'Restocked', 'Refund', 'Refund method']];
    foreach ($d['returns'] ?? [] as $r) {
        foreach ($r['lines'] ?? [] as $i => $l) {
            $ref = ($i === 0) ? (float)($r['refund'] ?? 0) : 0.0;
            $rt[] = [(string)$r['no'], (string)$r['date'], (string)$r['orderNo'], (string)$r['kind'], (string)($l['name'] ?? ''), (int)($l['qty'] ?? 0), (string)($l['reason'] ?? ''), !empty($l['restock']), $ref, (string)($r['refundMethod'] ?? '')];
        }
    }

    $ad = [['Date', 'Channel', 'Campaign', 'Amount', 'Note']];
    foreach ($d['ads'] ?? [] as $a) {
        $ad[] = [(string)$a['date'], (string)$a['channel'], (string)($a['campaign'] ?? ''), (float)($a['amount'] ?? 0), (string)($a['note'] ?? '')];
    }

    $dc = [['Code', 'Type', 'Value', 'Min order', 'Max uses', 'Used', 'Expiry', 'Active']];
    foreach ($d['codes'] ?? [] as $c) {
        $dc[] = [(string)$c['code'], (string)$c['type'], (float)($c['value'] ?? 0), (float)($c['minTotal'] ?? 0), (int)($c['maxUses'] ?? 0), (int)($c['used'] ?? 0), (string)($c['expiry'] ?? ''), !empty($c['active'])];
    }

    $pm = [['Name', 'Type', 'Value', 'Min order', 'Channel', 'Category', 'Start', 'End', 'Active']];
    foreach ($d['promotions'] ?? [] as $p) {
        $pm[] = [(string)($p['name'] ?? ''), (string)($p['type'] ?? 'percent'), (float)($p['value'] ?? 0), (float)($p['minTotal'] ?? 0), (string)($p['channel'] ?? ''), (string)($p['category'] ?? ''), (string)($p['startDate'] ?? ''), (string)($p['endDate'] ?? ''), !empty($p['active'])];
    }

    $si = [['Time', 'Channel', 'Customer', 'Phone', 'City', 'Subtotal', 'Status', 'Order No', 'Message']];
    foreach ($d['socialInbox'] ?? [] as $it) {
        $si[] = [(string)($it['at'] ?? ''), (string)($it['channel'] ?? ''), (string)($it['senderName'] ?? ''), (string)($it['phone'] ?? ''), (string)($it['city'] ?? ''), (float)($it['subtotal'] ?? 0), (string)($it['status'] ?? ''), (string)($it['orderNo'] ?? ''), (string)($it['message'] ?? '')];
    }

    $mv = [['Time', 'Type', 'SKU', 'Item', 'Location', 'Qty', 'Ref', 'Note', 'By']];
    foreach ($d['moves'] ?? [] as $m) {
        $vid = (int)($m['variantId'] ?? 0);
        $name = '';
        $sku = '';
        if (isset($vidx[$vid])) {
            $name = $vidx[$vid][0]['name'] . ' ' . ($vidx[$vid][1]['attrs'] ?? '');
            $sku = (string)($vidx[$vid][1]['sku'] ?? '');
        }
        $mv[] = [(string)$m['at'], (string)$m['type'], $sku, $name, $locName[(int)($m['locId'] ?? 0)] ?? '', (int)($m['qty'] ?? 0), (string)($m['ref'] ?? ''), (string)($m['note'] ?? ''), (string)($m['by'] ?? '')];
    }

    $poNo = [];
    foreach ($d['pos'] ?? [] as $p) {
        $poNo[(int)$p['id']] = (string)$p['no'];
    }

    $pu = [['GRN No', 'Date', 'Supplier', 'Location', 'PO', 'Supplier invoice', 'Due date', 'Total', 'Voided', 'Note']];
    foreach ($d['purchases'] ?? [] as $p) {
        $pu[] = [
            (string)$p['no'], (string)$p['date'], $supN[(int)($p['supplierId'] ?? 0)] ?? '',
            $locName[(int)($p['locId'] ?? 0)] ?? '', $poNo[(int)($p['poId'] ?? 0)] ?? '',
            (string)($p['invNo'] ?? ''), (string)($p['dueDate'] ?? ''), (float)($p['total'] ?? 0),
            !empty($p['voided']), (string)($p['note'] ?? ''),
        ];
    }

    $poRows = [['PO No', 'Date', 'Supplier', 'Deliver to', 'Expected', 'Status', 'Item', 'Qty', 'Received', 'Unit cost']];
    foreach ($d['pos'] ?? [] as $p) {
        foreach ($p['lines'] ?? [] as $l) {
            $vid = (int)($l['variantId'] ?? 0);
            $nm = isset($vidx[$vid]) ? ($vidx[$vid][0]['name'] . ' ' . ($vidx[$vid][1]['attrs'] ?? '')) : '';
            $poRows[] = [
                (string)$p['no'], (string)$p['date'], $supN[(int)($p['supplierId'] ?? 0)] ?? '',
                $locName[(int)($p['locId'] ?? 0)] ?? '', (string)($p['expected'] ?? ''),
                (string)$p['status'], $nm, (int)($l['qty'] ?? 0), (int)($l['received'] ?? 0), (float)($l['cost'] ?? 0),
            ];
        }
    }

    $sp = [['No', 'Date', 'Supplier', 'Amount', 'Method', 'Reference', 'Note']];
    foreach ($d['supPays'] ?? [] as $p) {
        $sp[] = [
            (string)$p['no'], (string)$p['date'], $supN[(int)($p['supplierId'] ?? 0)] ?? '',
            (float)($p['amount'] ?? 0), (string)($p['method'] ?? 'cash'), (string)($p['ref'] ?? ''),
            (string)($p['note'] ?? ''),
        ];
    }

    $pr = [['No', 'Date', 'Supplier', 'Location', 'Total', 'Note']];
    foreach ($d['pReturns'] ?? [] as $p) {
        $pr[] = [
            (string)$p['no'], (string)$p['date'], $supN[(int)($p['supplierId'] ?? 0)] ?? '',
            $locName[(int)($p['locId'] ?? 0)] ?? '', (float)($p['total'] ?? 0), (string)($p['note'] ?? ''),
        ];
    }

    $ex = [['No', 'Date', 'Category', 'Amount', 'Paid from', 'Payee', 'Reference', 'Note']];
    foreach ($d['expenses'] ?? [] as $e) {
        $ex[] = [
            (string)$e['no'], (string)$e['date'], (string)($e['category'] ?? 'Other'),
            (float)($e['amount'] ?? 0), (string)($e['method'] ?? 'cash'), (string)($e['payee'] ?? ''),
            (string)($e['ref'] ?? ''), (string)($e['note'] ?? ''),
        ];
    }

    return buildXlsx([
        ['name' => 'Orders', 'rows' => $ord],
        ['name' => 'Order Lines', 'rows' => $lines],
        ['name' => 'Products', 'rows' => $prod],
        ['name' => 'Stock', 'rows' => $stock],
        ['name' => 'Customers', 'rows' => $cust],
        ['name' => 'Couriers', 'rows' => $cs],
        ['name' => 'COD Remittances', 'rows' => $rm],
        ['name' => 'Returns', 'rows' => $rt],
        ['name' => 'Ad Spend', 'rows' => $ad],
        ['name' => 'Discount Codes', 'rows' => $dc],
        ['name' => 'Promotions', 'rows' => $pm],
        ['name' => 'Social Inbox', 'rows' => $si],
        ['name' => 'Suppliers', 'rows' => $sup],
        ['name' => 'Purchase Orders', 'rows' => $poRows],
        ['name' => 'Stock In (GRN)', 'rows' => $pu],
        ['name' => 'Supplier Payments', 'rows' => $sp],
        ['name' => 'Purchase Returns', 'rows' => $pr],
        ['name' => 'Expenses', 'rows' => $ex],
        ['name' => 'Stock Movements', 'rows' => $mv],
    ]);
}

function buildProductsTemplateXlsx(): string {
    $rows = [
        ['Product', 'Category', 'Type', 'Variant', 'SKU', 'Barcode', 'Price', 'Cost', 'Qty', 'Reorder level', 'Warranty (months)', 'Digital Link'],
        ['Cotton T-Shirt', 'Apparel', 'physical', 'Blue / M', 'TSH-BLU-M', '890100001', 2200, 1200, 25, 5, 0, ''],
        ['Cotton T-Shirt', 'Apparel', 'physical', 'Blue / L', 'TSH-BLU-L', '890100002', 2200, 1200, 18, 5, 0, ''],
        ['POS Excel Course', 'Digital', 'digital', '', 'DIG-EXCEL-01', '', 1500, 0, 0, 0, 0, 'https://drive.google.com/example'],
    ];
    return buildXlsx([['name' => 'Products', 'rows' => $rows]]);
}

function xlsxColIdx(string $ref): int {
    $col = 0;
    for ($i = 0; $i < strlen($ref); $i++) {
        $ch = strtoupper($ref[$i]);
        if ($ch < 'A' || $ch > 'Z') break;
        $col = $col * 26 + (ord($ch) - ord('A') + 1);
    }
    return $col - 1;
}

function parseXlsxSheets(string $bytes): array {
    if (!class_exists('ZipArchive')) {
        throw bad('ZipArchive extension is required to read .xlsx files on this server - please save as CSV and import');
    }
    $tmp = tempnam(sys_get_temp_dir(), 'xlsx');
    if ($tmp === false || file_put_contents($tmp, $bytes) === false) {
        throw bad('Could not read uploaded Excel file');
    }
    $zip = new ZipArchive();
    if ($zip->open($tmp) !== true) {
        @unlink($tmp);
        throw bad('Not a valid .xlsx Excel file');
    }
    $shared = [];
    $ssXml = $zip->getFromName('xl/sharedStrings.xml');
    if (is_string($ssXml)) {
        $sx = @simplexml_load_string($ssXml);
        if ($sx) {
            foreach ($sx->si as $si) {
                if (isset($si->t)) {
                    $shared[] = (string)$si->t;
                } else {
                    $txt = '';
                    foreach ($si->r ?? [] as $r) {
                        $txt .= (string)($r->t ?? '');
                    }
                    $shared[] = $txt;
                }
            }
        }
    }
    $rels = [];
    $relXml = $zip->getFromName('xl/_rels/workbook.xml.rels');
    if (is_string($relXml)) {
        $rx = @simplexml_load_string($relXml);
        if ($rx) {
            foreach ($rx->Relationship as $r) {
                $id = (string)$r['Id'];
                $tgt = ltrim(str_replace('\\', '/', (string)$r['Target']), '/');
                if (!str_starts_with($tgt, 'xl/')) $tgt = 'xl/' . $tgt;
                $rels[$id] = $tgt;
            }
        }
    }
    $metas = [];
    $wbXml = $zip->getFromName('xl/workbook.xml');
    if (is_string($wbXml)) {
        $wx = @simplexml_load_string($wbXml);
        if ($wx && isset($wx->sheets->sheet)) {
            $nsR = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
            foreach ($wx->sheets->sheet as $sh) {
                $nm = (string)$sh['name'];
                $rid = (string)$sh->attributes($nsR)['id'];
                if ($nm !== '' && isset($rels[$rid])) {
                    $metas[] = ['name' => $nm, 'path' => $rels[$rid]];
                }
            }
        }
    }
    if (count($metas) === 0) {
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $fn = $zip->getNameIndex($i);
            if ($fn && str_starts_with($fn, 'xl/worksheets/') && str_ends_with($fn, '.xml')) {
                $metas[] = ['name' => 'Sheet' . (count($metas) + 1), 'path' => $fn];
            }
        }
    }
    $order = [];
    $sheets = [];
    foreach ($metas as $m) {
        $xml = $zip->getFromName($m['path']);
        if (!is_string($xml)) continue;
        $sx = @simplexml_load_string($xml);
        if (!$sx || !isset($sx->sheetData->row)) continue;
        $rows = [];
        foreach ($sx->sheetData->row as $r) {
            $cur = [];
            foreach ($r->c as $c) {
                $t = (string)$c['t'];
                $ref = (string)$c['r'];
                $txt = '';
                if ($t === 's') {
                    $idx = (int)(string)$c->v;
                    $txt = $shared[$idx] ?? '';
                } elseif ($t === 'inlineStr') {
                    $txt = (string)($c->is->t ?? '');
                } elseif ($t === 'b') {
                    $txt = ((string)$c->v === '1') ? 'TRUE' : 'FALSE';
                } else {
                    $txt = (string)($c->v ?? '');
                }
                $col = xlsxColIdx($ref);
                if ($col < 0) $col = count($cur);
                while (count($cur) <= $col) $cur[] = '';
                $cur[$col] = trim($txt);
            }
            foreach ($cur as $v) {
                if ($v !== '') { $rows[] = $cur; break; }
            }
        }
        if (count($rows) > 0) {
            $order[] = $m['name'];
            $sheets[$m['name']] = $rows;
        }
    }
    $zip->close();
    @unlink($tmp);
    if (count($order) === 0) {
        throw bad('No readable worksheet rows found in Excel file');
    }
    return ['sheetNames' => $order, 'sheets' => $sheets];
}
