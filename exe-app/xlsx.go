package main

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"fmt"
	"io"
	"sort"
	"strconv"
	"strings"
)

// Minimal .xlsx writer (standard library only).

type Sheet struct {
	Name string
	Rows [][]any
}

func colName(i int) string {
	s := ""
	for i >= 0 {
		s = string(rune('A'+i%26)) + s
		i = i/26 - 1
	}
	return s
}

func xmlEsc(s string) string {
	var b bytes.Buffer
	_ = xml.EscapeText(&b, []byte(s))
	// strip control characters not allowed in XML
	out := strings.Map(func(r rune) rune {
		if r < 0x20 && r != '\t' && r != '\n' && r != '\r' {
			return -1
		}
		return r
	}, b.String())
	return out
}

func safeSheetName(n string, used map[string]bool) string {
	for _, c := range []string{"\\", "/", "?", "*", "[", "]", ":"} {
		n = strings.ReplaceAll(n, c, "-")
	}
	if len(n) > 31 {
		n = n[:31]
	}
	if n == "" {
		n = "Sheet"
	}
	base := n
	for i := 2; used[strings.ToLower(n)]; i++ {
		n = fmt.Sprintf("%s%d", base[:min(len(base), 28)], i)
	}
	used[strings.ToLower(n)] = true
	return n
}

func buildXlsx(sheets []Sheet) ([]byte, error) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	add := func(name, content string) error {
		w, err := zw.Create(name)
		if err != nil {
			return err
		}
		_, err = w.Write([]byte(content))
		return err
	}
	used := map[string]bool{}
	names := make([]string, len(sheets))
	for i, sh := range sheets {
		names[i] = safeSheetName(sh.Name, used)
	}
	ct := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
	for i := range sheets {
		ct += fmt.Sprintf(`<Override PartName="/xl/worksheets/sheet%d.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`, i+1)
	}
	ct += `</Types>`
	if err := add("[Content_Types].xml", ct); err != nil {
		return nil, err
	}
	if err := add("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`); err != nil {
		return nil, err
	}
	wb := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>`
	rel := `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
	for i := range sheets {
		wb += fmt.Sprintf(`<sheet name="%s" sheetId="%d" r:id="rId%d"/>`, xmlEsc(names[i]), i+1, i+1)
		rel += fmt.Sprintf(`<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet%d.xml"/>`, i+1, i+1)
	}
	wb += `</sheets></workbook>`
	rel += fmt.Sprintf(`<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`, len(sheets)+1)
	if err := add("xl/workbook.xml", wb); err != nil {
		return nil, err
	}
	if err := add("xl/_rels/workbook.xml.rels", rel); err != nil {
		return nil, err
	}
	if err := add("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3B5BDB"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`); err != nil {
		return nil, err
	}
	for i, sh := range sheets {
		var sb strings.Builder
		sb.WriteString(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`)
		sb.WriteString(`<cols><col min="1" max="30" width="18" customWidth="1"/></cols><sheetData>`)
		for r, row := range sh.Rows {
			sb.WriteString(fmt.Sprintf(`<row r="%d">`, r+1))
			for c, v := range row {
				ref := fmt.Sprintf("%s%d", colName(c), r+1)
				style := ""
				if r == 0 {
					style = ` s="1"`
				}
				switch x := v.(type) {
				case nil:
					sb.WriteString(fmt.Sprintf(`<c r="%s"%s/>`, ref, style))
				case int:
					sb.WriteString(fmt.Sprintf(`<c r="%s"%s><v>%d</v></c>`, ref, style, x))
				case float64:
					sb.WriteString(fmt.Sprintf(`<c r="%s"%s><v>%s</v></c>`, ref, style, trimFloat(x)))
				case bool:
					t := 0
					if x {
						t = 1
					}
					sb.WriteString(fmt.Sprintf(`<c r="%s"%s t="b"><v>%d</v></c>`, ref, style, t))
				default:
					sb.WriteString(fmt.Sprintf(`<c r="%s"%s t="inlineStr"><is><t xml:space="preserve">%s</t></is></c>`, ref, style, xmlEsc(fmt.Sprint(x))))
				}
			}
			sb.WriteString(`</row>`)
		}
		sb.WriteString(`</sheetData></worksheet>`)
		if err := add(fmt.Sprintf("xl/worksheets/sheet%d.xml", i+1), sb.String()); err != nil {
			return nil, err
		}
	}
	if err := zw.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func trimFloat(f float64) string {
	s := fmt.Sprintf("%.4f", f)
	s = strings.TrimRight(s, "0")
	s = strings.TrimRight(s, ".")
	if s == "" || s == "-" {
		return "0"
	}
	return s
}

// workbook builds the full data export workbook.
func (s *Store) workbook() ([]byte, error) {
	d := &s.D
	locName := map[int]string{}
	for _, l := range d.Locations {
		locName[l.ID] = l.Name
	}
	prod := [][]any{{"Product", "Category", "Kind", "Bundle", "Variant", "SKU", "Barcode", "Price", "Cost", "Warranty (months)", "Active", "Total stock", "Digital Link"}}
	stock := [][]any{{"Product", "Variant", "SKU", "Location", "Qty", "Reorder level"}}
	for _, p := range d.Products {
		for _, v := range p.Variants {
			dl := v.DigitalLink
			if dl == "" {
				dl = p.DigitalLink
			}
			prod = append(prod, []any{p.Name, p.Category, p.Kind, p.IsBundle, v.Attrs, v.SKU, v.Barcode, v.Price, v.Cost, p.WarrantyMonths, p.Active, s.stockTotal(v.ID), dl})
			if s.tracked(&p) {
				for _, l := range d.Locations {
					stock = append(stock, []any{p.Name, v.Attrs, v.SKU, l.Name, s.stockAt(v.ID, l.ID), v.Reorder})
				}
			}
		}
	}
	ord := [][]any{{"Order No", "Date", "Channel", "Channel ref", "Customer", "Phone", "City", "Status", "Payment", "Subtotal", "Discounts", "VAT", "Shipping", "Total", "Paid", "Balance", "COD", "COD status", "Courier", "Waybill", "Courier fee", "Commission"}}
	lines := [][]any{{"Order No", "Date", "SKU", "Item", "Variant", "Qty", "Price", "Line discount", "Unit cost", "Warranty (months)"}}
	cour := map[int]string{}
	for _, c := range d.Couriers {
		cour[c.ID] = c.Name
	}
	for _, o := range d.Orders {
		ord = append(ord, []any{o.No, o.Date, o.Channel, o.ChannelRef, o.CName, o.CPhone, o.CCity, o.Status, o.PayMethod, o.Subtotal, o.CodeDisc + o.PromoDisc + o.ManualDisc + o.PointsValue, o.Vat, o.Shipping, o.Total, o.Paid, round2(o.Total - o.ReturnedValue - o.Paid), o.CodAmount, o.CodStatus, cour[o.CourierID], o.Waybill, o.CourierFee, o.Commission})
		for _, l := range o.Lines {
			lines = append(lines, []any{o.No, o.Date, l.SKU, l.Name, l.Attrs, l.Qty, l.Price, l.Discount, l.Cost, l.Warranty})
		}
	}
	cust := [][]any{{"Name", "Phone", "Phone 2", "Email", "Address", "City", "Points", "Blacklisted", "Notes"}}
	for _, c := range d.Customers {
		cust = append(cust, []any{c.Name, c.Phone, c.Phone2, c.Email, c.Address, c.City, c.Points, c.Blacklisted, c.Notes})
	}
	sup := [][]any{{"Code", "Name", "Contact", "Phone", "Email", "Address", "VAT no", "Credit days", "Bank", "Opening balance", "Inactive", "Notes"}}
	for _, c := range d.Suppliers {
		sup = append(sup, []any{c.Code, c.Name, c.Contact, c.Phone, c.Email, c.Address, c.VatNo, c.TermsDays, c.Bank, c.Opening, c.Inactive, c.Notes})
	}
	cs := [][]any{{"Name", "Kind", "Phone", "Fee / parcel", "COD %", "Active"}}
	for _, c := range d.Couriers {
		cs = append(cs, []any{c.Name, c.Kind, c.Phone, c.Fee, c.CodPct, c.Active})
	}
	rm := [][]any{{"Date", "Courier", "Orders", "COD total", "Fees", "Received", "Note"}}
	for _, r := range d.Remits {
		rm = append(rm, []any{r.Date, cour[r.CourierID], len(r.OrderIDs), r.CodTotal, r.Fees, r.Received, r.Note})
	}
	rt := [][]any{{"Return No", "Date", "Order", "Type", "Item", "Qty", "Reason", "Restocked", "Refund", "Refund method"}}
	for _, r := range d.Returns {
		for i, l := range r.Lines {
			ref := 0.0
			if i == 0 {
				ref = r.Refund
			}
			rt = append(rt, []any{r.No, r.Date, r.OrderNo, r.Kind, l.Name, l.Qty, l.Reason, l.Restock, ref, r.RefundMethod})
		}
	}
	ad := [][]any{{"Date", "Channel", "Campaign", "Amount", "Note"}}
	for _, a := range d.Ads {
		ad = append(ad, []any{a.Date, a.Channel, a.Campaign, a.Amount, a.Note})
	}
	dc := [][]any{{"Code", "Type", "Value", "Min order", "Max uses", "Used", "Expiry", "Active"}}
	for _, c := range d.Codes {
		dc = append(dc, []any{c.Code, c.Type, c.Value, c.MinTotal, c.MaxUses, c.Used, c.Expiry, c.Active})
	}
	pm := [][]any{{"Name", "Type", "Value", "Min order", "Channel", "Category", "Start", "End", "Active"}}
	for _, p := range d.Promotions {
		pm = append(pm, []any{p.Name, p.Type, p.Value, p.MinTotal, p.Channel, p.Category, p.StartDate, p.EndDate, p.Active})
	}
	si := [][]any{{"Time", "Channel", "Customer", "Phone", "City", "Subtotal", "Status", "Order No", "Message"}}
	for _, it := range d.SocialInbox {
		si = append(si, []any{it.At, it.Channel, it.SenderName, it.Phone, it.City, it.Subtotal, it.Status, it.OrderNo, it.Message})
	}
	mv := [][]any{{"Time", "Type", "SKU", "Item", "Location", "Qty", "Ref", "Note", "By"}}
	for _, m := range d.Moves {
		name, sku := "", ""
		if r, ok := s.vidx[m.VariantID]; ok {
			name, sku = r.P.Name+" "+r.V.Attrs, r.V.SKU
		}
		mv = append(mv, []any{m.At, m.Type, sku, name, locName[m.LocID], m.Qty, m.Ref, m.Note, m.By})
	}
	pu := [][]any{{"GRN No", "Date", "Supplier", "Location", "PO", "Supplier invoice", "Due date", "Total", "Voided", "Note"}}
	supN := map[int]string{}
	for _, c := range d.Suppliers {
		supN[c.ID] = c.Name
	}
	poNo := map[int]string{}
	for _, p := range d.POs {
		poNo[p.ID] = p.No
	}
	for _, p := range d.Purchases {
		pu = append(pu, []any{p.No, p.Date, supN[p.SupplierID], locName[p.LocID], poNo[p.POID], p.InvNo, p.DueDate, p.Total, p.Voided, p.Note})
	}
	po := [][]any{{"PO No", "Date", "Supplier", "Deliver to", "Expected", "Status", "Item", "Qty", "Received", "Unit cost"}}
	for _, p := range d.POs {
		for _, l := range p.Lines {
			nm := ""
			if r, ok := s.vidx[l.VariantID]; ok {
				nm = r.P.Name + " " + r.V.Attrs
			}
			po = append(po, []any{p.No, p.Date, supN[p.SupplierID], locName[p.LocID], p.Expected, p.Status, nm, l.Qty, l.Received, l.Cost})
		}
	}
	sp := [][]any{{"No", "Date", "Supplier", "Amount", "Method", "Reference", "Note"}}
	for _, p := range d.SupPays {
		sp = append(sp, []any{p.No, p.Date, supN[p.SupplierID], p.Amount, p.Method, p.Ref, p.Note})
	}
	pr := [][]any{{"No", "Date", "Supplier", "Location", "Total", "Note"}}
	for _, p := range d.PReturns {
		pr = append(pr, []any{p.No, p.Date, supN[p.SupplierID], locName[p.LocID], p.Total, p.Note})
	}
	ex := [][]any{{"No", "Date", "Category", "Amount", "Paid from", "Payee", "Reference", "Note"}}
	for _, e := range d.Expenses {
		ex = append(ex, []any{e.No, e.Date, e.Category, e.Amount, e.Method, e.Payee, e.Ref, e.Note})
	}
	return buildXlsx([]Sheet{{"Orders", ord}, {"Order Lines", lines}, {"Products", prod}, {"Stock", stock}, {"Customers", cust}, {"Couriers", cs}, {"COD Remittances", rm}, {"Returns", rt}, {"Ad Spend", ad}, {"Discount Codes", dc}, {"Promotions", pm}, {"Social Inbox", si}, {"Suppliers", sup}, {"Purchase Orders", po}, {"Stock In (GRN)", pu}, {"Supplier Payments", sp}, {"Purchase Returns", pr}, {"Expenses", ex}, {"Stock Movements", mv}})
}

func productsTemplateXlsx() ([]byte, error) {
	rows := [][]any{
		{"Product", "Category", "Type", "Variant", "SKU", "Barcode", "Price", "Cost", "Qty", "Reorder level", "Warranty (months)", "Digital Link"},
		{"Cotton T-Shirt", "Apparel", "physical", "Blue / M", "TSH-BLU-M", "890100001", 2200, 1200, 25, 5, 0, ""},
		{"Cotton T-Shirt", "Apparel", "physical", "Blue / L", "TSH-BLU-L", "890100002", 2200, 1200, 18, 5, 0, ""},
		{"POS Excel Course", "Digital", "digital", "", "DIG-EXCEL-01", "", 1500, 0, 0, 0, 0, "https://drive.google.com/example"},
	}
	return buildXlsx([]Sheet{{"Products", rows}})
}

func colIndexFromRef(ref string) int {
	col := 0
	for i := 0; i < len(ref); i++ {
		c := ref[i]
		if c >= 'a' && c <= 'z' {
			c -= 32
		}
		if c < 'A' || c > 'Z' {
			break
		}
		col = col*26 + int(c-'A'+1)
	}
	return col - 1
}

func readZipFile(zf *zip.File) ([]byte, error) {
	rc, err := zf.Open()
	if err != nil {
		return nil, err
	}
	defer rc.Close()
	return io.ReadAll(io.LimitReader(rc, 20<<20))
}

func parseXlsxSheets(b []byte) ([]string, map[string][][]string, error) {
	zr, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		return nil, nil, bad("Not a valid .xlsx Excel file")
	}
	files := map[string]*zip.File{}
	for _, f := range zr.File {
		files[strings.TrimPrefix(strings.ReplaceAll(f.Name, "\\", "/"), "/")] = f
	}
	// Shared strings
	var shared []string
	if sf := files["xl/sharedStrings.xml"]; sf != nil {
		if sb, err := readZipFile(sf); err == nil {
			dec := xml.NewDecoder(bytes.NewReader(sb))
			var inSI, inT bool
			var cur strings.Builder
			for {
				tok, err := dec.Token()
				if err != nil {
					break
				}
				switch x := tok.(type) {
				case xml.StartElement:
					if x.Name.Local == "si" {
						inSI = true
						cur.Reset()
					} else if x.Name.Local == "t" && inSI {
						inT = true
					}
				case xml.CharData:
					if inSI && inT {
						cur.Write(x)
					}
				case xml.EndElement:
					if x.Name.Local == "t" {
						inT = false
					} else if x.Name.Local == "si" && inSI {
						shared = append(shared, cur.String())
						inSI = false
					}
				}
			}
		}
	}
	// Workbook sheet names + rels mapping
	rels := map[string]string{}
	if rf := files["xl/_rels/workbook.xml.rels"]; rf != nil {
		if rb, err := readZipFile(rf); err == nil {
			var doc struct {
				Rels []struct {
					ID     string `xml:"Id,attr"`
					Target string `xml:"Target,attr"`
				} `xml:"Relationship"`
			}
			if xml.Unmarshal(rb, &doc) == nil {
				for _, r := range doc.Rels {
					tgt := strings.TrimPrefix(strings.ReplaceAll(r.Target, "\\", "/"), "/")
					if !strings.HasPrefix(tgt, "xl/") {
						tgt = "xl/" + tgt
					}
					rels[r.ID] = tgt
				}
			}
		}
	}
	type sheetMeta struct {
		Name string
		Path string
	}
	var metas []sheetMeta
	if wf := files["xl/workbook.xml"]; wf != nil {
		if wb, err := readZipFile(wf); err == nil {
			dec := xml.NewDecoder(bytes.NewReader(wb))
			for {
				tok, err := dec.Token()
				if err != nil {
					break
				}
				if se, ok := tok.(xml.StartElement); ok && se.Name.Local == "sheet" {
					var nm, rid string
					for _, a := range se.Attr {
						if a.Name.Local == "name" {
							nm = a.Value
						} else if a.Name.Local == "id" {
							rid = a.Value
						}
					}
					p := rels[rid]
					if p != "" && nm != "" {
						metas = append(metas, sheetMeta{Name: nm, Path: p})
					}
				}
			}
		}
	}
	if len(metas) == 0 {
		var wsPaths []string
		for k := range files {
			if strings.HasPrefix(k, "xl/worksheets/") && strings.HasSuffix(k, ".xml") {
				wsPaths = append(wsPaths, k)
			}
		}
		sort.Strings(wsPaths)
		for i, p := range wsPaths {
			metas = append(metas, sheetMeta{Name: fmt.Sprintf("Sheet%d", i+1), Path: p})
		}
	}

	out := map[string][][]string{}
	var order []string
	for _, sm := range metas {
		zf := files[sm.Path]
		if zf == nil {
			continue
		}
		sb, err := readZipFile(zf)
		if err != nil {
			continue
		}
		dec := xml.NewDecoder(bytes.NewReader(sb))
		var rows [][]string
		var curRow []string
		var inC, inV, inT bool
		var cType, cRef string
		var valBuf strings.Builder
		for {
			tok, err := dec.Token()
			if err != nil {
				break
			}
			switch x := tok.(type) {
			case xml.StartElement:
				switch x.Name.Local {
				case "row":
					curRow = nil
				case "c":
					inC = true
					cType, cRef = "", ""
					valBuf.Reset()
					for _, a := range x.Attr {
						if a.Name.Local == "t" {
							cType = a.Value
						} else if a.Name.Local == "r" {
							cRef = a.Value
						}
					}
				case "v":
					if inC {
						inV = true
						valBuf.Reset()
					}
				case "t":
					if inC {
						inT = true
					}
				}
			case xml.CharData:
				if inC && (inV || inT) {
					valBuf.Write(x)
				}
			case xml.EndElement:
				switch x.Name.Local {
				case "v":
					inV = false
				case "t":
					inT = false
				case "c":
					if inC {
						txt := valBuf.String()
						if cType == "s" {
							if idx, err := strconv.Atoi(strings.TrimSpace(txt)); err == nil && idx >= 0 && idx < len(shared) {
								txt = shared[idx]
							}
						} else if cType == "b" {
							if strings.TrimSpace(txt) == "1" {
								txt = "TRUE"
							} else {
								txt = "FALSE"
							}
						}
						col := colIndexFromRef(cRef)
						if col < 0 {
							col = len(curRow)
						}
						for len(curRow) <= col {
							curRow = append(curRow, "")
						}
						curRow[col] = strings.TrimSpace(txt)
						inC = false
					}
				case "row":
					hasData := false
					for _, cell := range curRow {
						if cell != "" {
							hasData = true
							break
						}
					}
					if hasData {
						rows = append(rows, curRow)
					}
				}
			}
		}
		if len(rows) > 0 {
			order = append(order, sm.Name)
			out[sm.Name] = rows
		}
	}
	if len(order) == 0 {
		return nil, nil, bad("No readable worksheet rows found in Excel file")
	}
	return order, out, nil
}
