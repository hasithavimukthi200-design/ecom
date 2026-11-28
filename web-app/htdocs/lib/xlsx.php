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
    $styleRelIdx = count($sheets) + 1;
    $wb .= '</sheets></workbook>';
    $rel .= "<Relationship Id=\"rId{$styleRelIdx}\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/></Relationships>";

    $zip->addFromString('xl/workbook.xml', $wb);
    $zip->addFromString('xl/_rels/workbook.xml.rels', $rel);
    $zip->addFromString('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3B5BDB"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');

    foreach ($sheets as $i => $sh) {
        $xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="30" width="18" customWidth="1"/></cols><sheetData>';
        foreach ($sh['rows'] as $r => $row) {
            $rNum = $r + 1;
            $xml .= "<row r=\"{$rNum}\">";
            $style = ($r === 0) ? ' s="1"' : '';
            foreach (array_values($row) as $c => $v) {
                $ref = xlsxColName($c) . $rNum;
                if ($v === null) {
                    $xml .= "<c r=\"{$ref}\"{$style}/>";
                } elseif (is_int($v)) {
                    $xml .= "<c r=\"{$ref}\"{$style}><v>{$v}</v></c>";
                } elseif (is_float($v)) {
                    $xml .= "<c r=\"{$ref}\"{$style}><v>" . xlsxTrimFloat($v) . '</v></c>';
                } elseif (is_bool($v)) {
                    $b = $v ? 1 : 0;
                    $xml .= "<c r=\"{$ref}\"{$style} t=\"b\"><v>{$b}</v></c>";
                } else {
                    $xml .= "<c r=\"{$ref}\"{$style} t=\"inlineStr\"><is><t xml:space=\"preserve\">" . xlsxXmlEsc((string)$v) . '</t></is></c>';
                }
            }
            $xml .= '</row>';
        }
        $xml .= '</sheetData></worksheet>';
        $idx = $i + 1;
        $zip->addFromString("xl/worksheets/sheet{$idx}.xml", $xml);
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

    $prod = [['Product', 'Category', 'Kind', 'Bundle', 'Variant', 'SKU', 'Barcode', 'Price', 'Cost', 'Warranty (months)', 'Active', 'Total stock']];
    $stock = [['Product', 'Variant', 'SKU', 'Location', 'Qty', 'Reorder level']];
    foreach ($d['products'] ?? [] as $p) {
        $tracked = (($p['kind'] ?? 'physical') === 'physical') && empty($p['isBundle']);
        foreach ($p['variants'] ?? [] as $v) {
            $vid = (int)$v['id'];
            $prod[] = [
                (string)$p['name'], (string)($p['category'] ?? ''), (string)($p['kind'] ?? 'physical'),
                !empty($p['isBundle']), (string)($v['attrs'] ?? ''), (string)($v['sku'] ?? ''),
                (string)($v['barcode'] ?? ''), (float)($v['price'] ?? 0), (float)($v['cost'] ?? 0),
                (int)($p['warrantyMonths'] ?? 0), !empty($p['active']), $stockTotal($vid),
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
    $ord = [['Order No', 'Invoice No', 'Invoice Date', 'Due Date', 'Date', 'Channel', 'Channel ref', 'Customer', 'Phone', 'City', 'Status', 'Payment', 'Subtotal', 'Discounts', 'VAT', 'Shipping', 'Total', 'Paid', 'Balance', 'COD', 'COD status', 'Courier', 'Waybill', 'Courier fee', 'Commission']];
    $lines = [['Order No', 'Date', 'SKU', 'Item', 'Variant', 'Qty', 'Price', 'Line discount', 'Unit cost', 'Warranty (months)']];
    $inv = [['Invoice No', 'Invoice Date', 'Due Date', 'Order No', 'Customer', 'Phone', 'Subtotal', 'Discounts', 'VAT', 'Shipping', 'Total', 'Paid', 'Balance', 'Status']];
    foreach ($d['orders'] ?? [] as $o) {
        $disc = (float)($o['codeDisc'] ?? 0) + (float)($o['manualDisc'] ?? 0) + (float)($o['pointsValue'] ?? 0);
        $bal = lseRound2((float)($o['total'] ?? 0) - (float)($o['returnedValue'] ?? 0) - (float)($o['paid'] ?? 0));
        $invNo = (string)($o['invoiceNo'] ?? '');
        $invDate = (string)($o['invoiceDate'] ?? '');
        $dueDate = (string)($o['dueDate'] ?? '');
        $ord[] = [
            (string)$o['no'], $invNo, $invDate, $dueDate, (string)$o['date'], (string)$o['channel'], (string)($o['channelRef'] ?? ''),
            (string)$o['cName'], (string)($o['cPhone'] ?? ''), (string)($o['cCity'] ?? ''),
            (string)$o['status'], (string)$o['payMethod'], (float)($o['subtotal'] ?? 0),
            $disc, (float)($o['vat'] ?? 0), (float)($o['shipping'] ?? 0), (float)($o['total'] ?? 0),
            (float)($o['paid'] ?? 0), $bal, (float)($o['codAmount'] ?? 0), (string)($o['codStatus'] ?? ''),
            $cour[(int)($o['courierId'] ?? 0)] ?? '', (string)($o['waybill'] ?? ''),
            (float)($o['courierFee'] ?? 0), (float)($o['commission'] ?? 0),
        ];
        if ($invNo !== '') {
            $inv[] = [$invNo, $invDate, $dueDate, (string)$o['no'], (string)$o['cName'], (string)($o['cPhone'] ?? ''), (float)($o['subtotal'] ?? 0), $disc, (float)($o['vat'] ?? 0), (float)($o['shipping'] ?? 0), (float)($o['total'] ?? 0), (float)($o['paid'] ?? 0), $bal, (string)$o['status']];
        }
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

    $sup = [['Name', 'Phone', 'Address', 'Notes']];
    foreach ($d['suppliers'] ?? [] as $c) {
        $sup[] = [(string)$c['name'], (string)($c['phone'] ?? ''), (string)($c['address'] ?? ''), (string)($c['notes'] ?? '')];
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

    $ex = [['Date', 'Category', 'Description', 'Amount', 'Method', 'Note', 'By']];
    foreach ($d['expenses'] ?? [] as $e) {
        $ex[] = [(string)$e['date'], (string)($e['category'] ?? 'Other'), (string)$e['title'], (float)($e['amount'] ?? 0), (string)($e['method'] ?? 'cash'), (string)($e['note'] ?? ''), (string)($e['by'] ?? '')];
    }

    $dc = [['Code', 'Type', 'Value', 'Min order', 'Max uses', 'Used', 'Expiry', 'Active']];
    foreach ($d['codes'] ?? [] as $c) {
        $dc[] = [(string)$c['code'], (string)$c['type'], (float)($c['value'] ?? 0), (float)($c['minTotal'] ?? 0), (int)($c['maxUses'] ?? 0), (int)($c['used'] ?? 0), (string)($c['expiry'] ?? ''), !empty($c['active'])];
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

    $supN = [];
    foreach ($d['suppliers'] ?? [] as $c) {
        $supN[(int)$c['id']] = (string)$c['name'];
    }
    $poRows = [['PO No', 'Date', 'Expected', 'Supplier', 'Location', 'Status', 'Subtotal', 'Discount', 'Shipping', 'Total', 'Notes']];
    foreach ($d['purchaseOrders'] ?? [] as $po) {
        $poRows[] = [(string)$po['no'], (string)$po['date'], (string)($po['expected'] ?? ''), $supN[(int)($po['supplierId'] ?? 0)] ?? '', $locName[(int)($po['locId'] ?? 0)] ?? '', (string)$po['status'], (float)($po['subtotal'] ?? 0), (float)($po['discount'] ?? 0), (float)($po['shipping'] ?? 0), (float)($po['total'] ?? 0), (string)($po['notes'] ?? '')];
    }
    $pu = [['GRN No', 'Date', 'PO No', 'Supplier Inv', 'Supplier', 'Location', 'Total', 'Paid', 'Balance', 'Note']];
    foreach ($d['purchases'] ?? [] as $p) {
        $tot = (float)($p['total'] ?? 0);
        $paid = (float)($p['paid'] ?? 0);
        $pu[] = [(string)$p['no'], (string)$p['date'], (string)($p['poNo'] ?? ''), (string)($p['supplierInv'] ?? ''), $supN[(int)($p['supplierId'] ?? 0)] ?? '', $locName[(int)($p['locId'] ?? 0)] ?? '', $tot, $paid, lseRound2($tot - $paid), (string)($p['note'] ?? '')];
    }

    $qoRows = [['Quotation No', 'Date', 'Valid Until', 'Customer', 'Phone', 'Channel', 'Status', 'Order No', 'Subtotal', 'Discounts', 'VAT', 'Shipping', 'Total', 'Notes']];
    foreach ($d['quotations'] ?? [] as $q) {
        $qoRows[] = [(string)$q['no'], (string)$q['date'], (string)($q['validUntil'] ?? ''), (string)$q['cName'], (string)($q['cPhone'] ?? ''), (string)$q['channel'], (string)$q['status'], (string)($q['orderNo'] ?? ''), (float)($q['subtotal'] ?? 0), (float)($q['codeDisc'] ?? 0) + (float)($q['manualDisc'] ?? 0), (float)($q['vat'] ?? 0), (float)($q['shipping'] ?? 0), (float)($q['total'] ?? 0), (string)($q['notes'] ?? '')];
    }

    return buildXlsx([
        ['name' => 'Orders', 'rows' => $ord],
        ['name' => 'Invoices', 'rows' => $inv],
        ['name' => 'Quotations', 'rows' => $qoRows],
        ['name' => 'Order Lines', 'rows' => $lines],
        ['name' => 'Products', 'rows' => $prod],
        ['name' => 'Stock', 'rows' => $stock],
        ['name' => 'Customers', 'rows' => $cust],
        ['name' => 'Couriers', 'rows' => $cs],
        ['name' => 'COD Remittances', 'rows' => $rm],
        ['name' => 'Returns', 'rows' => $rt],
        ['name' => 'Ad Spend', 'rows' => $ad],
        ['name' => 'Expenses', 'rows' => $ex],
        ['name' => 'Discount Codes', 'rows' => $dc],
        ['name' => 'Suppliers', 'rows' => $sup],
        ['name' => 'Purchase Orders', 'rows' => $poRows],
        ['name' => 'Stock In (GRN)', 'rows' => $pu],
        ['name' => 'Stock Movements', 'rows' => $mv],
    ]);
}
