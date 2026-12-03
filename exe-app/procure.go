package main

import (
	"fmt"
	"net/http"
	"strings"
	"time"
)

// ---------- types ----------

type POLine struct {
	VariantID int     `json:"variantId"`
	Qty       int     `json:"qty"`
	Cost      float64 `json:"cost"`
	Received  int     `json:"received"`
}

type PurchaseOrder struct {
	ID         int      `json:"id"`
	No         string   `json:"no"`
	Date       string   `json:"date"`
	SupplierID int      `json:"supplierId"`
	LocID      int      `json:"locId"`
	Expected   string   `json:"expected"`
	Lines      []POLine `json:"lines"`
	Total      float64  `json:"total"`
	Status     string   `json:"status"` // draft / sent / partial / received / closed / cancelled
	Notes      string   `json:"notes"`
	By         string   `json:"by"`
}

type SupplierPayment struct {
	ID         int     `json:"id"`
	No         string  `json:"no"`
	Date       string  `json:"date"`
	SupplierID int     `json:"supplierId"`
	Amount     float64 `json:"amount"`
	Method     string  `json:"method"` // cash / bank
	Ref        string  `json:"ref"`
	Note       string  `json:"note"`
	By         string  `json:"by"`
}

type PurchaseReturn struct {
	ID         int            `json:"id"`
	No         string         `json:"no"`
	Date       string         `json:"date"`
	SupplierID int            `json:"supplierId"`
	LocID      int            `json:"locId"`
	Lines      []PurchaseLine `json:"lines"`
	Total      float64        `json:"total"`
	Note       string         `json:"note"`
	By         string         `json:"by"`
}

type Expense struct {
	ID       int     `json:"id"`
	No       string  `json:"no"`
	Date     string  `json:"date"`
	Category string  `json:"category"`
	Amount   float64 `json:"amount"`
	Method   string  `json:"method"` // cash / bank
	Payee    string  `json:"payee"`
	Ref      string  `json:"ref"`
	Note     string  `json:"note"`
	By       string  `json:"by"`
}

type STLine struct {
	VariantID int  `json:"variantId"`
	System    int  `json:"system"`
	Counted   int  `json:"counted"`
	Done      bool `json:"done"`
}

type StockTake struct {
	ID     int      `json:"id"`
	No     string   `json:"no"`
	Date   string   `json:"date"`
	LocID  int      `json:"locId"`
	Status string   `json:"status"` // open / posted
	Lines  []STLine `json:"lines"`
	Note   string   `json:"note"`
	By     string   `json:"by"`
	Posted string   `json:"posted"`
}

type AuditEntry struct {
	At     string `json:"at"`
	User   string `json:"user"`
	Action string `json:"action"`
}

// ---------- permissions ----------

var allPermKeys = []string{"orders", "social", "customers", "stock", "buy", "money", "cost", "delete", "settings"}

func defaultPermsForRole(role string) map[string]bool {
	m := map[string]bool{}
	for _, k := range allPermKeys {
		m[k] = false
	}
	switch role {
	case "admin":
		for _, k := range allPermKeys {
			m[k] = true
		}
	case "warehouse":
		m["orders"], m["customers"], m["stock"], m["buy"], m["cost"] = true, true, true, true, true
	case "accounts":
		m["orders"], m["social"], m["customers"], m["buy"], m["money"], m["cost"] = true, true, true, true, true, true
	default: // sales
		m["orders"], m["social"], m["customers"] = true, true, true
	}
	return m
}

func effectivePerms(u *User) map[string]bool {
	if u.Role == "admin" {
		return defaultPermsForRole("admin")
	}
	if u.CustomPerms && u.Perms != nil {
		m := map[string]bool{}
		for _, k := range allPermKeys {
			m[k] = u.Perms[k]
		}
		return m
	}
	return defaultPermsForRole(u.Role)
}

func userCan(u *User, perm string) bool {
	if perm == "" {
		return true
	}
	if u.Role == "admin" {
		return true
	}
	if perm == "admin" {
		return false
	}
	return effectivePerms(u)[perm]
}

func canDo(role, perm string) bool {
	if perm == "" {
		return true
	}
	if role == "admin" {
		return true
	}
	if perm == "admin" {
		return false
	}
	return defaultPermsForRole(role)[perm]
}

func addDaysISO(iso string, n int) string {
	d, err := time.Parse("2006-01-02", iso)
	if err != nil {
		return iso
	}
	return d.AddDate(0, 0, n).Format("2006-01-02")
}

func (s *Store) supplierByID(id int) *Supplier {
	for i := range s.D.Suppliers {
		if s.D.Suppliers[i].ID == id {
			return &s.D.Suppliers[i]
		}
	}
	return nil
}

func (s *Store) poByID(id int) *PurchaseOrder {
	for i := range s.D.POs {
		if s.D.POs[i].ID == id {
			return &s.D.POs[i]
		}
	}
	return nil
}

// ---------- suppliers ----------

func (a *App) saveSupplier(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		Supplier
		Delete bool
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if in.Delete {
		used := false
		for _, p := range s.D.POs {
			if p.SupplierID == in.ID {
				used = true
			}
		}
		for _, p := range s.D.Purchases {
			if p.SupplierID == in.ID {
				used = true
			}
		}
		for _, p := range s.D.SupPays {
			if p.SupplierID == in.ID {
				used = true
			}
		}
		for _, p := range s.D.PReturns {
			if p.SupplierID == in.ID {
				used = true
			}
		}
		if used {
			if sp := s.supplierByID(in.ID); sp != nil {
				sp.Inactive = true
			}
			return map[string]bool{"deactivated": true}, nil
		}
		removeByID(&s.D.Suppliers, in.ID, func(x *Supplier) int { return x.ID })
		return nil, nil
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return nil, bad("Supplier name is required")
	}
	for _, x := range s.D.Suppliers {
		if x.ID != in.ID && strings.EqualFold(x.Name, in.Name) {
			return nil, bad("A supplier with this name already exists")
		}
	}
	if in.TermsDays < 0 {
		return nil, bad("Credit days cannot be negative")
	}
	in.Code = strings.ToUpper(strings.TrimSpace(in.Code))
	if in.Code == "" {
		if in.ID != 0 {
			if old := s.supplierByID(in.ID); old != nil {
				in.Code = old.Code
			}
		}
		if in.Code == "" {
			in.Code = fmt.Sprintf("SUP-%03d", s.D.Seq["supplier"]+1)
		}
	}
	for _, x := range s.D.Suppliers {
		if x.ID != in.ID && x.Code == in.Code {
			return nil, bad("Supplier code %s is already used", in.Code)
		}
	}
	if in.ID == 0 {
		in.ID = s.nextID("supplier")
	}
	upsertByID(&s.D.Suppliers, in.ID, func(x *Supplier) int { return x.ID }, in.Supplier)
	return map[string]int{"id": in.ID}, nil
}

// ---------- purchase orders ----------

func (a *App) savePO(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in PurchaseOrder
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if sp := s.supplierByID(in.SupplierID); sp == nil {
		return nil, bad("Choose the supplier")
	}
	if s.locByID(in.LocID) == nil {
		return nil, bad("Choose the location the goods will be delivered to")
	}
	if len(in.Lines) == 0 {
		return nil, bad("Add at least one item")
	}
	if in.Status != "sent" {
		in.Status = "draft"
	}
	in.Total = 0
	seen := map[int]bool{}
	for i := range in.Lines {
		l := &in.Lines[i]
		ref, ok := s.vidx[l.VariantID]
		if !ok || !s.tracked(ref.P) {
			return nil, bad("Only normal physical items can be ordered")
		}
		if seen[l.VariantID] {
			return nil, bad("%s is listed twice", ref.P.Name)
		}
		seen[l.VariantID] = true
		if l.Qty <= 0 || l.Cost < 0 {
			return nil, bad("Quantity must be 1 or more and cost cannot be negative")
		}
		l.Received = 0
		in.Total += float64(l.Qty) * l.Cost
	}
	in.Total = round2(in.Total)
	in.Date = firstNonEmpty(in.Date, today())
	if in.ID == 0 {
		in.ID = s.nextID("po")
		in.No = s.number("pono", "PO-")
		in.By = u.Name
	} else {
		old := s.poByID(in.ID)
		if old == nil {
			return nil, bad("Purchase order not found")
		}
		if old.Status != "draft" && old.Status != "sent" {
			return nil, bad("This purchase order can no longer be edited")
		}
		for _, l := range old.Lines {
			if l.Received > 0 {
				return nil, bad("Goods were already received against this order")
			}
		}
		in.No, in.By = old.No, old.By
	}
	upsertByID(&s.D.POs, in.ID, func(x *PurchaseOrder) int { return x.ID }, in)
	return map[string]any{"id": in.ID, "no": in.No}, nil
}

func (a *App) poStatus(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		ID     int
		Status string
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	po := s.poByID(in.ID)
	if po == nil {
		return nil, bad("Purchase order not found")
	}
	recv := 0
	for _, l := range po.Lines {
		recv += l.Received
	}
	switch in.Status {
	case "sent":
		if po.Status != "draft" {
			return nil, bad("Only a draft can be marked as sent")
		}
	case "cancelled":
		if recv > 0 || (po.Status != "draft" && po.Status != "sent") {
			return nil, bad("Goods were already received - use 'Close short' instead")
		}
	case "closed":
		if po.Status != "partial" && po.Status != "sent" {
			return nil, bad("Nothing to close")
		}
	default:
		return nil, bad("Unknown status")
	}
	po.Status = in.Status
	return nil, nil
}

func (a *App) deletePO(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	po := a.st.poByID(in.ID)
	if po == nil {
		return nil, bad("Not found")
	}
	if po.Status != "draft" && po.Status != "cancelled" {
		return nil, bad("Only draft or cancelled orders can be deleted")
	}
	removeByID(&a.st.D.POs, in.ID, func(x *PurchaseOrder) int { return x.ID })
	return nil, nil
}

func poRecalc(po *PurchaseOrder) {
	all, any := true, false
	for _, l := range po.Lines {
		if l.Received < l.Qty {
			all = false
		}
		if l.Received > 0 {
			any = true
		}
	}
	switch {
	case all:
		po.Status = "received"
	case any:
		po.Status = "partial"
	case po.Status == "received" || po.Status == "partial":
		po.Status = "sent"
	}
}

// ---------- GRN (goods received) ----------

func (a *App) stockIn(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in Purchase
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	var out map[string]string
	err := s.atomic(func() error {
		if len(in.Lines) == 0 {
			return bad("Add at least one item")
		}
		var po *PurchaseOrder
		if in.POID != 0 {
			po = s.poByID(in.POID)
			if po == nil || (po.Status != "sent" && po.Status != "partial") {
				return bad("This purchase order is not open for receiving")
			}
			in.SupplierID = po.SupplierID
			if in.LocID == 0 {
				in.LocID = po.LocID
			}
		}
		sup := s.supplierByID(in.SupplierID)
		if in.SupplierID != 0 && sup == nil {
			return bad("Supplier not found")
		}
		if s.locByID(in.LocID) == nil {
			return bad("Choose a location")
		}
		seen := map[int]bool{}
		for _, l := range in.Lines {
			ref, ok := s.vidx[l.VariantID]
			if !ok || !s.tracked(ref.P) {
				return bad("Only normal physical items can be received into stock")
			}
			if l.Qty <= 0 || l.Cost < 0 || l.Price < 0 {
				return bad("Quantity must be 1 or more; cost cannot be negative")
			}
			if seen[l.VariantID] {
				return bad("%s is listed twice", ref.P.Name)
			}
			seen[l.VariantID] = true
			if po != nil {
				found := false
				for _, pl := range po.Lines {
					if pl.VariantID == l.VariantID {
						found = true
						if l.Qty > pl.Qty-pl.Received {
							return bad("%s: only %d still to receive on %s", ref.P.Name, pl.Qty-pl.Received, po.No)
						}
					}
				}
				if !found {
					return bad("%s is not on %s", ref.P.Name, po.No)
				}
			}
		}
		in.ID = s.nextID("purchase")
		in.No = s.number("grn", "GRN-")
		in.Date = firstNonEmpty(in.Date, today())
		in.By = u.Name
		in.Voided = false
		terms := 0
		if sup != nil {
			terms = sup.TermsDays
		}
		in.DueDate = addDaysISO(in.Date, terms)
		in.Total = 0
		for _, l := range in.Lines {
			ref := s.vidx[l.VariantID]
			tot := s.stockTotal(l.VariantID)
			if tot > 0 {
				ref.V.Cost = round2((float64(tot)*ref.V.Cost + float64(l.Qty)*l.Cost) / float64(tot+l.Qty))
			} else {
				ref.V.Cost = l.Cost
			}
			if l.Price > 0 {
				ref.V.Price = l.Price
			}
			s.addStock(l.VariantID, in.LocID, l.Qty, "in", in.No, in.Note, l.Cost, u.Name)
			in.Total += float64(l.Qty) * l.Cost
			if po != nil {
				for i := range po.Lines {
					if po.Lines[i].VariantID == l.VariantID {
						po.Lines[i].Received += l.Qty
					}
				}
			}
		}
		in.Total = round2(in.Total)
		if po != nil {
			poRecalc(po)
		}
		s.D.Purchases = append(s.D.Purchases, in)
		out = map[string]string{"no": in.No}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return out, nil
}

func (a *App) voidGRN(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	err := s.atomic(func() error {
		var g *Purchase
		for i := range s.D.Purchases {
			if s.D.Purchases[i].ID == in.ID {
				g = &s.D.Purchases[i]
			}
		}
		if g == nil {
			return bad("GRN not found")
		}
		if g.Voided {
			return bad("Already voided")
		}
		for _, l := range g.Lines {
			if s.stockAt(l.VariantID, g.LocID) < l.Qty {
				return bad("%s: part of this stock was already sold or moved. Use a purchase return or a stock adjustment instead.", vname(s, l.VariantID))
			}
		}
		for _, l := range g.Lines {
			s.addStock(l.VariantID, g.LocID, -l.Qty, "void", g.No, "GRN voided", l.Cost, u.Name)
		}
		g.Voided = true
		if g.POID != 0 {
			if po := s.poByID(g.POID); po != nil {
				for _, l := range g.Lines {
					for i := range po.Lines {
						if po.Lines[i].VariantID == l.VariantID {
							po.Lines[i].Received -= l.Qty
							if po.Lines[i].Received < 0 {
								po.Lines[i].Received = 0
							}
						}
					}
				}
				poRecalc(po)
			}
		}
		return nil
	})
	return nil, err
}

func vname(s *Store, vid int) string {
	if r, ok := s.vidx[vid]; ok {
		return r.P.Name + " " + r.V.Attrs
	}
	return "item"
}

// ---------- supplier payments & purchase returns ----------

func validCashBank(m string) string {
	if m == "bank" {
		return "bank"
	}
	return "cash"
}

func (a *App) saveSupplierPayment(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in SupplierPayment
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if s.supplierByID(in.SupplierID) == nil {
		return nil, bad("Choose the supplier")
	}
	if in.Amount <= 0 {
		return nil, bad("Enter the amount paid")
	}
	in.Method = validCashBank(in.Method)
	in.Date = firstNonEmpty(in.Date, today())
	in.By = u.Name
	in.ID = s.nextID("suppay")
	in.No = s.number("sp", "SP-")
	s.D.SupPays = append(s.D.SupPays, in)
	return map[string]string{"no": in.No}, nil
}

func (a *App) deleteSupplierPayment(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	removeByID(&a.st.D.SupPays, in.ID, func(x *SupplierPayment) int { return x.ID })
	return nil, nil
}

func (a *App) savePurchaseReturn(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in PurchaseReturn
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	err := s.atomic(func() error {
		if s.supplierByID(in.SupplierID) == nil {
			return bad("Choose the supplier")
		}
		if s.locByID(in.LocID) == nil {
			return bad("Choose the location the goods are returned from")
		}
		if len(in.Lines) == 0 {
			return bad("Add at least one item")
		}
		in.ID = s.nextID("pret")
		in.No = s.number("prt", "PRT-")
		in.Date = firstNonEmpty(in.Date, today())
		in.By = u.Name
		in.Total = 0
		for _, l := range in.Lines {
			ref, ok := s.vidx[l.VariantID]
			if !ok || !s.tracked(ref.P) || l.Qty <= 0 || l.Cost < 0 {
				return bad("Check the items, quantities and costs")
			}
			if s.stockAt(l.VariantID, in.LocID) < l.Qty {
				return bad("Not enough stock to return: %s (have %d)", vname(s, l.VariantID), s.stockAt(l.VariantID, in.LocID))
			}
			s.addStock(l.VariantID, in.LocID, -l.Qty, "preturn", in.No, in.Note, l.Cost, u.Name)
			in.Total += float64(l.Qty) * l.Cost
		}
		in.Total = round2(in.Total)
		s.D.PReturns = append(s.D.PReturns, in)
		return nil
	})
	return nil, err
}

// ---------- expenses ----------

func (a *App) saveExpense(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		Expense
		Delete bool
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if in.Delete {
		removeByID(&s.D.Expenses, in.ID, func(x *Expense) int { return x.ID })
		return nil, nil
	}
	in.Category = strings.TrimSpace(in.Category)
	if in.Category == "" {
		return nil, bad("Choose a category")
	}
	if in.Amount <= 0 {
		return nil, bad("Enter the amount")
	}
	in.Method = validCashBank(in.Method)
	in.Date = firstNonEmpty(in.Date, today())
	if in.ID == 0 {
		in.ID = s.nextID("expense")
		in.No = s.number("exp", "EXP-")
		in.By = u.Name
	} else {
		for _, x := range s.D.Expenses {
			if x.ID == in.ID {
				in.No, in.By = x.No, x.By
			}
		}
	}
	upsertByID(&s.D.Expenses, in.ID, func(x *Expense) int { return x.ID }, in.Expense)
	return nil, nil
}

// ---------- stock take ----------

func (s *Store) takeByID(id int) *StockTake {
	for i := range s.D.Takes {
		if s.D.Takes[i].ID == id {
			return &s.D.Takes[i]
		}
	}
	return nil
}

func (a *App) newTake(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		LocID int
		Note  string
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if s.locByID(in.LocID) == nil {
		return nil, bad("Choose a location")
	}
	for _, t := range s.D.Takes {
		if t.LocID == in.LocID && t.Status == "open" {
			return nil, bad("There is already an open stock take for this location (%s)", t.No)
		}
	}
	t := StockTake{ID: s.nextID("take"), No: s.number("st", "ST-"), Date: today(), LocID: in.LocID, Status: "open", Note: in.Note, By: u.Name}
	for _, p := range s.D.Products {
		if !p.Active || !s.tracked(&p) {
			continue
		}
		for _, v := range p.Variants {
			t.Lines = append(t.Lines, STLine{VariantID: v.ID, System: s.stockAt(v.ID, in.LocID)})
		}
	}
	if len(t.Lines) == 0 {
		return nil, bad("There are no stock items to count")
	}
	s.D.Takes = append(s.D.Takes, t)
	return map[string]int{"id": t.ID}, nil
}

func (a *App) saveTake(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		ID    int
		Lines []STLine
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	t := s.takeByID(in.ID)
	if t == nil || t.Status != "open" {
		return nil, bad("Stock take not found or already posted")
	}
	idx := map[int]*STLine{}
	for i := range t.Lines {
		idx[t.Lines[i].VariantID] = &t.Lines[i]
	}
	for _, l := range in.Lines {
		x := idx[l.VariantID]
		if x == nil {
			continue
		}
		if l.Done && l.Counted < 0 {
			return nil, bad("Counted quantity cannot be negative")
		}
		x.Counted, x.Done = l.Counted, l.Done
	}
	return nil, nil
}

func (a *App) postTake(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	err := s.atomic(func() error {
		t := s.takeByID(in.ID)
		if t == nil || t.Status != "open" {
			return bad("Stock take not found or already posted")
		}
		for _, l := range t.Lines {
			if !l.Done {
				continue
			}
			d := l.Counted - l.System
			if d == 0 {
				continue
			}
			if s.stockAt(l.VariantID, t.LocID)+d < 0 {
				return bad("%s: counted result would make stock negative - recount it", vname(s, l.VariantID))
			}
			s.addStock(l.VariantID, t.LocID, d, "adjust", t.No, "Stock take", s.vidx[l.VariantID].V.Cost, u.Name)
		}
		t.Status, t.Posted = "posted", nowStr()
		return nil
	})
	return nil, err
}

func (a *App) deleteTake(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	t := a.st.takeByID(in.ID)
	if t == nil || t.Status != "open" {
		return nil, bad("Only an open stock take can be deleted")
	}
	removeByID(&a.st.D.Takes, in.ID, func(x *StockTake) int { return x.ID })
	return nil, nil
}
