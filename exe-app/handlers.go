package main

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"time"
)

// ---------- small generic helpers ----------

func upsertByID[T any](list *[]T, id int, get func(*T) int, val T) {
	for i := range *list {
		if get(&(*list)[i]) == id {
			(*list)[i] = val
			return
		}
	}
	*list = append(*list, val)
}

func removeByID[T any](list *[]T, id int, get func(*T) int) bool {
	for i := range *list {
		if get(&(*list)[i]) == id {
			*list = append((*list)[:i], (*list)[i+1:]...)
			return true
		}
	}
	return false
}

// ---------- journal: undo of stock changes when an operation fails half way ----------

type stockOld struct {
	v  int
	ok bool
}
type journal struct {
	stock    map[string]stockOld
	movesLen int
	seq      map[string]int
}

func (s *Store) atomic(fn func() error) error {
	j := &journal{stock: map[string]stockOld{}, movesLen: len(s.D.Moves), seq: map[string]int{}}
	for k, v := range s.D.Seq {
		j.seq[k] = v
	}
	s.j = j
	err := fn()
	s.j = nil
	if err != nil {
		for k, o := range j.stock {
			if o.ok {
				s.D.Stock[k] = o.v
			} else {
				delete(s.D.Stock, k)
			}
		}
		s.D.Moves = s.D.Moves[:j.movesLen]
		s.D.Seq = j.seq
	}
	return err
}

// ---------- products & stock ----------

func (a *App) saveProduct(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in Product
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return nil, bad("Product name is required")
	}
	if in.Kind != "digital" && in.Kind != "service" {
		in.Kind = "physical"
	}
	if len(in.Variants) == 0 {
		return nil, bad("Add at least one variant (even if it is just one size/colour)")
	}
	if in.WarrantyMonths < 0 {
		in.WarrantyMonths = 0
	}
	var old *Product
	if in.ID != 0 {
		for i := range s.D.Products {
			if s.D.Products[i].ID == in.ID {
				old = &s.D.Products[i]
			}
		}
		if old == nil {
			return nil, bad("Product not found")
		}
	}
	if in.IsBundle {
		in.Kind = "physical"
		if len(in.Bundle) == 0 {
			return nil, bad("A bundle needs at least one item")
		}
		if len(in.Variants) != 1 {
			return nil, bad("A bundle is sold as one item - keep a single variant")
		}
		for _, b := range in.Bundle {
			ref, ok := s.vidx[b.VariantID]
			if !ok || ref.P.IsBundle || b.Qty <= 0 {
				return nil, bad("Bundle items must be normal physical items with a quantity")
			}
			if old != nil && ref.P.ID == old.ID {
				return nil, bad("A bundle cannot contain itself")
			}
		}
	} else {
		in.Bundle = nil
	}
	newID := in.ID
	if newID == 0 {
		newID = s.D.Seq["product"] + 1
	}
	// check variants
	skus := map[string]int{}
	for i := range s.D.Products {
		if s.D.Products[i].ID == in.ID {
			continue
		}
		for _, v := range s.D.Products[i].Variants {
			skus[strings.ToLower(v.SKU)] = v.ID
		}
	}
	oldVars := map[int]bool{}
	if old != nil {
		for _, v := range old.Variants {
			oldVars[v.ID] = true
		}
	}
	seen := map[int]bool{}
	nextVar := s.D.Seq["variant"]
	for i := range in.Variants {
		v := &in.Variants[i]
		if v.ID != 0 && !oldVars[v.ID] {
			return nil, bad("Unknown variant")
		}
		if v.ID != 0 && seen[v.ID] {
			return nil, bad("Duplicate variant")
		}
		if v.ID == 0 {
			nextVar++
			v.ID = nextVar
		}
		seen[v.ID] = true
		if v.Price < 0 || v.Cost < 0 || v.Reorder < 0 {
			return nil, bad("Price, cost and reorder level cannot be negative")
		}
		v.SKU = strings.TrimSpace(v.SKU)
		if v.SKU == "" {
			v.SKU = fmt.Sprintf("SKU-%05d", v.ID)
		}
		if other, dup := skus[strings.ToLower(v.SKU)]; dup && other != v.ID {
			return nil, bad("SKU %s is already used by another item", v.SKU)
		}
		skus[strings.ToLower(v.SKU)] = v.ID
		v.Attrs = strings.TrimSpace(v.Attrs)
	}
	for id := range oldVars {
		if !seen[id] {
			if s.stockTotal(id) != 0 {
				return nil, bad("Cannot remove a variant that still has stock - adjust its stock to 0 first")
			}
			for _, p := range s.D.Products {
				for _, b := range p.Bundle {
					if b.VariantID == id {
						return nil, bad("A bundle (%s) uses this variant", p.Name)
					}
				}
			}
		}
	}
	// commit
	if in.ID == 0 {
		s.D.Seq["product"] = newID
		in.ID = newID
	}
	s.D.Seq["variant"] = nextVar
	upsertByID(&s.D.Products, in.ID, func(p *Product) int { return p.ID }, in)
	s.reindex()
	return map[string]int{"id": in.ID}, nil
}

func (a *App) deleteProduct(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	var p *Product
	for i := range s.D.Products {
		if s.D.Products[i].ID == in.ID {
			p = &s.D.Products[i]
		}
	}
	if p == nil {
		return nil, bad("Product not found")
	}
	vs := map[int]bool{}
	for _, v := range p.Variants {
		vs[v.ID] = true
		if s.stockTotal(v.ID) != 0 {
			return nil, bad("This product still has stock. Adjust stock to 0 first (or just switch it to inactive).")
		}
	}
	for _, q := range s.D.Products {
		for _, b := range q.Bundle {
			if vs[b.VariantID] {
				return nil, bad("Bundle %s uses this product", q.Name)
			}
		}
	}
	used := false
	for _, o := range s.D.Orders {
		for _, l := range o.Lines {
			if vs[l.VariantID] {
				used = true
			}
		}
	}
	for _, m := range s.D.Moves {
		if vs[m.VariantID] {
			used = true
		}
	}
	if used {
		p.Active = false
		return map[string]any{"deactivated": true}, nil
	}
	removeByID(&s.D.Products, in.ID, func(p *Product) int { return p.ID })
	s.reindex()
	return map[string]any{"deleted": true}, nil
}

func (a *App) savePO(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in PurchaseOrder
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if len(in.Lines) == 0 {
		return nil, bad("Add at least one item to the purchase order")
	}
	if s.locByID(in.LocID) == nil {
		return nil, bad("Choose a destination warehouse / location")
	}
	if in.Discount < 0 || in.Shipping < 0 {
		return nil, bad("Discount and shipping cannot be negative")
	}
	var old *PurchaseOrder
	if in.ID != 0 {
		old = s.poByID(in.ID)
		if old == nil {
			return nil, bad("Purchase order not found")
		}
		if old.Status == "partial" || old.Status == "received" || old.Status == "cancelled" {
			return nil, bad("Cannot edit a purchase order that is already %s", old.Status)
		}
	}
	sub := 0.0
	var lines []POLine
	for _, l := range in.Lines {
		ref, ok := s.vidx[l.VariantID]
		if !ok || !s.tracked(ref.P) {
			return nil, bad("Purchase orders only support physical stock items")
		}
		if l.Qty <= 0 || l.Cost < 0 {
			return nil, bad("Quantity must be 1 or more; cost cannot be negative")
		}
		lines = append(lines, POLine{
			VariantID: l.VariantID,
			Name:      ref.P.Name,
			SKU:       ref.V.SKU,
			Attrs:     ref.V.Attrs,
			Qty:       l.Qty,
			Cost:      l.Cost,
		})
		sub += float64(l.Qty) * l.Cost
	}
	sub = round2(sub)
	tot := round2(sub - in.Discount + in.Shipping)
	if tot < 0 {
		return nil, bad("Discount cannot be more than the subtotal")
	}
	st := in.Status
	if st != "ordered" {
		st = "draft"
	}
	if old != nil {
		in.ID = old.ID
		in.No = old.No
		in.Created = old.Created
		in.By = old.By
	} else {
		in.ID = s.nextID("po")
		in.No = s.number("po_no", firstNonEmpty(s.D.Settings.PoPrefix, "PO-"))
		in.Created = nowStr()
		in.By = u.Name
	}
	in.Date = firstNonEmpty(in.Date, today())
	in.Lines = lines
	in.Subtotal = sub
	in.Total = tot
	in.Status = st
	upsertByID(&s.D.PurchaseOrders, in.ID, func(x *PurchaseOrder) int { return x.ID }, in)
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
	switch in.Status {
	case "ordered":
		if po.Status != "draft" {
			return nil, bad("Only a draft PO can be marked as ordered")
		}
		po.Status = "ordered"
	case "cancelled":
		if po.Status == "partial" || po.Status == "received" {
			return nil, bad("Goods have already been received against this PO")
		}
		po.Status = "cancelled"
	default:
		return nil, bad("Invalid PO status")
	}
	return nil, nil
}

func (a *App) deletePO(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	po := s.poByID(in.ID)
	if po == nil {
		return nil, bad("Purchase order not found")
	}
	if po.Status == "partial" || po.Status == "received" {
		return nil, bad("Cannot delete a PO that has received goods")
	}
	for _, p := range s.D.Purchases {
		if p.PoID == po.ID {
			return nil, bad("Cannot delete a PO linked to a GRN")
		}
	}
	removeByID(&s.D.PurchaseOrders, in.ID, func(x *PurchaseOrder) int { return x.ID })
	return nil, nil
}

func (a *App) stockIn(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		Purchase
		PayMethod string `json:"payMethod"`
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if len(in.Lines) == 0 {
		return nil, bad("Add at least one item")
	}
	if s.locByID(in.LocID) == nil {
		return nil, bad("Choose a location")
	}
	var po *PurchaseOrder
	if in.PoID != 0 {
		po = s.poByID(in.PoID)
		if po == nil {
			return nil, bad("Purchase order not found")
		}
		if po.Status == "received" || po.Status == "cancelled" {
			return nil, bad("This purchase order is already %s", po.Status)
		}
		in.PoNo = po.No
		if in.SupplierID == 0 {
			in.SupplierID = po.SupplierID
		}
	}
	for _, l := range in.Lines {
		ref, ok := s.vidx[l.VariantID]
		if !ok || !s.tracked(ref.P) {
			return nil, bad("Only normal physical items can be received into stock")
		}
		if l.Qty <= 0 || l.Cost < 0 || l.Price < 0 {
			return nil, bad("Quantity must be 1 or more; cost cannot be negative")
		}
	}
	if po != nil {
		rem := map[int]int{}
		for _, pl := range po.Lines {
			rem[pl.VariantID] += pl.Qty - pl.ReceivedQty
		}
		for _, l := range in.Lines {
			if l.Qty > rem[l.VariantID] {
				ref := s.vidx[l.VariantID]
				return nil, bad("Received qty exceeds PO remaining qty for %s %s (remaining %d)", ref.P.Name, ref.V.Attrs, rem[l.VariantID])
			}
			rem[l.VariantID] -= l.Qty
		}
	}
	in.ID = s.nextID("purchase")
	in.No = s.number("grn", firstNonEmpty(s.D.Settings.GrnPrefix, "GRN-"))
	if in.Date == "" {
		in.Date = today()
	}
	in.By = u.Name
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
		s.addStock(l.VariantID, in.LocID, l.Qty, "in", in.No, firstNonEmpty(in.SupplierInv, in.Note), l.Cost, u.Name)
		in.Total += float64(l.Qty) * l.Cost
	}
	in.Total = round2(in.Total)
	if in.Paid < 0 {
		in.Paid = 0
	}
	if in.Paid > in.Total {
		in.Paid = in.Total
	}
	if in.Paid > 0 {
		in.Payments = []Payment{{Date: in.Date, Amount: in.Paid, Method: validMethod(in.PayMethod), Note: "At GRN", By: u.Name}}
	} else {
		in.Payments = nil
	}
	if po != nil {
		for _, l := range in.Lines {
			left := l.Qty
			for i := range po.Lines {
				if po.Lines[i].VariantID == l.VariantID && left > 0 {
					cap := po.Lines[i].Qty - po.Lines[i].ReceivedQty
					add := min(cap, left)
					po.Lines[i].ReceivedQty += add
					left -= add
				}
			}
		}
		allDone := true
		for _, pl := range po.Lines {
			if pl.ReceivedQty < pl.Qty {
				allDone = false
				break
			}
		}
		if allDone {
			po.Status = "received"
		} else {
			po.Status = "partial"
		}
	}
	s.D.Purchases = append(s.D.Purchases, in.Purchase)
	return map[string]any{"id": in.ID, "no": in.No}, nil
}

func (a *App) purchasePayment(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		ID     int
		Amount float64
		Method string
		Date   string
		Note   string
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	grn := s.purchaseByID(in.ID)
	if grn == nil {
		return nil, bad("GRN not found")
	}
	if in.Amount <= 0 {
		return nil, bad("Enter an amount")
	}
	bal := round2(grn.Total - grn.Paid)
	if in.Amount > bal+0.005 {
		return nil, bad("Amount exceeds balance due (%.2f)", math.Max(bal, 0))
	}
	grn.Payments = append(grn.Payments, Payment{
		Date:   firstNonEmpty(in.Date, today()),
		Amount: in.Amount,
		Method: validMethod(in.Method),
		Note:   in.Note,
		By:     u.Name,
	})
	grn.Paid = round2(grn.Paid + in.Amount)
	return nil, nil
}

func (a *App) stockAdjust(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		VariantID, LocID, NewQty int
		Note                     string
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	ref, ok := s.vidx[in.VariantID]
	if !ok || !s.tracked(ref.P) {
		return nil, bad("Item not found")
	}
	if s.locByID(in.LocID) == nil {
		return nil, bad("Location not found")
	}
	if in.NewQty < 0 {
		return nil, bad("Stock cannot be negative")
	}
	delta := in.NewQty - s.stockAt(in.VariantID, in.LocID)
	if delta == 0 {
		return nil, bad("Stock is already %d", in.NewQty)
	}
	if strings.TrimSpace(in.Note) == "" {
		return nil, bad("Enter a reason for the adjustment")
	}
	s.addStock(in.VariantID, in.LocID, delta, "adjust", "", in.Note, ref.V.Cost, u.Name)
	return nil, nil
}

func (a *App) stockTransfer(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		VariantID, From, To, Qty int
		Note                     string
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	ref, ok := s.vidx[in.VariantID]
	if !ok || !s.tracked(ref.P) {
		return nil, bad("Item not found")
	}
	if in.From == in.To || s.locByID(in.From) == nil || s.locByID(in.To) == nil {
		return nil, bad("Choose two different locations")
	}
	if in.Qty <= 0 || in.Qty > s.stockAt(in.VariantID, in.From) {
		return nil, bad("Not enough stock at the source location (have %d)", s.stockAt(in.VariantID, in.From))
	}
	ref2 := fmt.Sprintf("%s>%s", s.locByID(in.From).Name, s.locByID(in.To).Name)
	s.addStock(in.VariantID, in.From, -in.Qty, "transfer", ref2, in.Note, ref.V.Cost, u.Name)
	s.addStock(in.VariantID, in.To, in.Qty, "transfer", ref2, in.Note, ref.V.Cost, u.Name)
	return nil, nil
}

func (s *Store) locByID(id int) *Location {
	for i := range s.D.Locations {
		if s.D.Locations[i].ID == id {
			return &s.D.Locations[i]
		}
	}
	return nil
}

func (a *App) saveLocation(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		Location
		Delete bool
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if in.Delete {
		if len(s.D.Locations) <= 1 {
			return nil, bad("Keep at least one location")
		}
		for k, q := range s.D.Stock {
			if q != 0 && strings.HasSuffix(k, fmt.Sprintf(":%d", in.ID)) {
				return nil, bad("This location still has stock - transfer it away first")
			}
		}
		for _, o := range s.D.Orders {
			if o.LocID == in.ID {
				return nil, bad("Orders were fulfilled from this location, so it cannot be deleted")
			}
		}
		for _, p := range s.D.Purchases {
			if p.LocID == in.ID {
				return nil, bad("Stock was received here, so it cannot be deleted")
			}
		}
		removeByID(&s.D.Locations, in.ID, func(l *Location) int { return l.ID })
		return nil, nil
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return nil, bad("Location name is required")
	}
	if in.Type != "shop" {
		in.Type = "warehouse"
	}
	for _, l := range s.D.Locations {
		if l.ID != in.ID && strings.EqualFold(l.Name, in.Name) {
			return nil, bad("A location with this name already exists")
		}
	}
	if in.ID == 0 {
		in.ID = s.nextID("loc")
	}
	upsertByID(&s.D.Locations, in.ID, func(l *Location) int { return l.ID }, in.Location)
	return nil, nil
}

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
		removeByID(&s.D.Suppliers, in.ID, func(x *Supplier) int { return x.ID })
		return nil, nil
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return nil, bad("Supplier name is required")
	}
	if in.ID == 0 {
		in.ID = s.nextID("supplier")
	}
	upsertByID(&s.D.Suppliers, in.ID, func(x *Supplier) int { return x.ID }, in.Supplier)
	return map[string]int{"id": in.ID}, nil
}

// ---------- customers ----------

func (a *App) saveCustomer(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in Customer
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return nil, bad("Customer name is required")
	}
	if p := s.customerByPhone(in.Phone); p != nil && p.ID != in.ID {
		return nil, bad("This phone number already belongs to %s", p.Name)
	}
	if in.ID == 0 {
		in.ID = s.nextID("customer")
		in.Created = today()
		if u.Role != "admin" {
			in.Blacklisted, in.BlackReason, in.Points = false, "", 0
		}
	} else {
		old := s.customerByID(in.ID)
		if old == nil {
			return nil, bad("Customer not found")
		}
		in.Created = old.Created
		if u.Role != "admin" {
			in.Blacklisted, in.BlackReason, in.Points = old.Blacklisted, old.BlackReason, old.Points
		}
	}
	upsertByID(&s.D.Customers, in.ID, func(x *Customer) int { return x.ID }, in)
	return map[string]int{"id": in.ID}, nil
}

func (a *App) deleteCustomer(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	for _, o := range a.st.D.Orders {
		if o.CustomerID == in.ID {
			return nil, bad("This customer has orders, so it cannot be deleted. Mark as blacklisted instead if needed.")
		}
	}
	removeByID(&a.st.D.Customers, in.ID, func(x *Customer) int { return x.ID })
	return nil, nil
}

// ---------- orders ----------

var statusIdx = map[string]int{"new": 0, "confirmed": 1, "packed": 2, "shipped": 3, "delivered": 4}

type OrderIn struct {
	ID         int         `json:"id"`
	Date       string      `json:"date"`
	Channel    string      `json:"channel"`
	ChannelRef string      `json:"channelRef"`
	CustomerID int         `json:"customerId"`
	CName      string      `json:"cName"`
	CPhone     string      `json:"cPhone"`
	CAddress   string      `json:"cAddress"`
	CCity      string      `json:"cCity"`
	LocID      int         `json:"locId"`
	Lines      []OrderLine `json:"lines"`
	Code       string      `json:"code"`
	ManualDisc float64     `json:"manualDisc"`
	PointsUsed float64     `json:"pointsUsed"`
	Shipping   float64     `json:"shipping"`
	PayMethod  string      `json:"payMethod"`
	Paid       float64     `json:"paid"`
	Status     string      `json:"status"`
	CourierID  int         `json:"courierId"`
	Waybill    string      `json:"waybill"`
	CourierFee float64     `json:"courierFee"`
	Notes        string      `json:"notes"`
	DueDate      string      `json:"dueDate"`
	Force        bool        `json:"force"`
	IssueInvoice bool        `json:"issueInvoice"`
}

func (s *Store) channelKnown(k string) bool {
	for _, c := range s.D.Settings.Channels {
		if c.Key == k {
			return true
		}
	}
	return false
}

func (s *Store) awardPoints(o *Order) {
	st := s.D.Settings
	if o.Status != "delivered" || o.PointsGiven > 0 || st.LoyaltyEarnPer <= 0 || o.Cancelled {
		return
	}
	c := s.customerByID(o.CustomerID)
	if c == nil {
		return
	}
	pts := math.Floor(o.Total / st.LoyaltyEarnPer)
	if pts > 0 {
		c.Points += pts
		o.PointsGiven = pts
	}
}

func (s *Store) refreshCod(o *Order) {
	if o.PayMethod != "cod" {
		o.CodAmount, o.CodStatus = 0, ""
		return
	}
	if o.CodStatus == "remitted" {
		return
	}
	o.CodAmount = round2(o.Total - o.ReturnedValue - o.Paid)
	if o.CodAmount <= 0.005 {
		o.CodAmount, o.CodStatus = 0, ""
	} else {
		o.CodStatus = "pending"
	}
}

func validMethod(m string) string {
	switch m {
	case "cash", "card", "bank", "online", "cod", "credit":
		return m
	}
	return "cash"
}

// buildOrder validates the input and applies the stock change. old = existing order when editing.
// It returns the new order plus a commit func for the non-stock changes (which cannot fail).
func (a *App) buildOrder(in *OrderIn, old *Order, u *User) (*Order, func(), error) {
	s := a.st
	if len(in.Lines) == 0 {
		return nil, nil, bad("Add at least one item to the order")
	}
	if !s.channelKnown(in.Channel) {
		return nil, nil, bad("Choose a sales channel")
	}
	loc := in.LocID
	if loc == 0 && len(s.D.Locations) > 0 {
		loc = s.D.Locations[0].ID
	}
	if s.locByID(loc) == nil {
		return nil, nil, bad("Choose the location this order is fulfilled from")
	}
	o := &Order{}
	if old != nil {
		*o = *old
	} else {
		o.Created = nowStr()
		o.By = u.Name
	}
	o.Date = firstNonEmpty(in.Date, o.Date, today())
	o.Channel, o.ChannelRef = in.Channel, strings.TrimSpace(in.ChannelRef)
	o.LocID = loc
	o.Code = strings.TrimSpace(in.Code)
	o.ManualDisc = in.ManualDisc
	o.PointsUsed = in.PointsUsed
	o.Shipping = in.Shipping
	if o.Shipping < 0 {
		return nil, nil, bad("Shipping cannot be negative")
	}
	o.Notes = strings.TrimSpace(in.Notes)
	o.PayMethod = validMethod(in.PayMethod)
	// lines
	o.Lines = nil
	for _, l := range in.Lines {
		ref, ok := s.vidx[l.VariantID]
		if !ok {
			return nil, nil, bad("An item on this order no longer exists")
		}
		if !ref.P.Active && old == nil {
			return nil, nil, bad("%s is switched off (inactive)", ref.P.Name)
		}
		w := l.Warranty
		if w == 0 {
			w = ref.P.WarrantyMonths
		}
		o.Lines = append(o.Lines, OrderLine{VariantID: l.VariantID, Name: ref.P.Name, SKU: ref.V.SKU, Attrs: ref.V.Attrs, Qty: l.Qty, Price: l.Price, Discount: l.Discount, Cost: s.unitCost(l.VariantID), Warranty: w})
	}
	// customer
	var cust *Customer
	if in.CustomerID != 0 {
		cust = s.customerByID(in.CustomerID)
		if cust == nil {
			return nil, nil, bad("Customer not found")
		}
	} else if p := s.customerByPhone(in.CPhone); p != nil {
		cust = p
	}
	name := strings.TrimSpace(in.CName)
	if cust != nil {
		name = firstNonEmpty(name, cust.Name)
	}
	if name == "" && o.Channel != "shop" {
		return nil, nil, bad("Customer name is required")
	}
	if name == "" {
		name = "Walk-in customer"
	}
	if cust != nil && cust.Blacklisted && !in.Force && (old == nil || old.CustomerID != cust.ID) {
		return nil, nil, bad("BLACKLISTED: %s is blacklisted (%s)", cust.Name, cust.BlackReason)
	}
	o.CName, o.CPhone, o.CAddress, o.CCity = name, strings.TrimSpace(in.CPhone), strings.TrimSpace(in.CAddress), strings.TrimSpace(in.CCity)
	if cust != nil {
		o.CPhone = firstNonEmpty(o.CPhone, cust.Phone)
		o.CAddress = firstNonEmpty(o.CAddress, cust.Address)
		o.CCity = firstNonEmpty(o.CCity, cust.City)
	}
	if o.PointsUsed > 0 {
		if cust == nil {
			return nil, nil, bad("Loyalty points need a saved customer")
		}
		avail := cust.Points
		if old != nil && old.CustomerID == cust.ID {
			avail += old.PointsUsed
		}
		if o.PointsUsed > avail {
			return nil, nil, bad("Customer only has %.0f points", avail)
		}
	}
	if in.Paid < 0 {
		return nil, nil, bad("Paid amount cannot be negative")
	}
	// stock: restore old, deduct new (atomic by caller)
	if old != nil && !old.Cancelled {
		s.restoreOrder(old, "edit", u.Name)
	}
	if o.No == "" {
		o.No = s.number("order", s.D.Settings.OrderPrefix)
		o.ID = s.nextID("orderid")
	}
	if err := s.compute(o); err != nil {
		return nil, nil, err
	}
	if err := s.deductOrder(o, u.Name); err != nil {
		return nil, nil, err
	}
	// payments (only for new orders: edit keeps payment list)
	if old == nil {
		if in.Paid > o.Total+0.005 {
			return nil, nil, bad("Paid amount is more than the order total")
		}
		o.Payments = nil
		o.Paid = 0
		if in.Paid > 0 {
			o.Payments = append(o.Payments, Payment{Date: today(), Amount: in.Paid, Method: o.PayMethod, Note: "At order", By: u.Name})
			o.Paid = in.Paid
		}
		st := in.Status
		if _, ok := statusIdx[st]; !ok {
			st = "new"
		}
		o.Status = st
		o.History = []History{{At: nowStr(), Status: st, Note: "Order created", By: u.Name}}
	} else if o.Paid > o.Total+0.005 {
		return nil, nil, bad("Order total is now less than what was already paid (%.2f). Record a refund first.", o.Paid)
	}
	if in.CourierID != 0 {
		o.CourierID = in.CourierID
		o.Waybill = strings.TrimSpace(in.Waybill)
		o.CourierFee = in.CourierFee
	}
	if o.CourierID != 0 {
		o.Waybill = firstNonEmpty(in.Waybill, o.Waybill)
	}
	if o.CodStatus == "remitted" && old != nil && math.Abs(o.Total-old.Total) > 0.005 {
		return nil, nil, bad("COD for this order is already remitted - the total cannot change")
	}
	if o.InvoiceNo == "" && (in.IssueInvoice || o.Status == "delivered") {
		o.InvoiceNo = s.number("inv", firstNonEmpty(s.D.Settings.InvPrefix, "INV-"))
		o.InvoiceDate = o.Date
	}
	if strings.TrimSpace(in.DueDate) != "" {
		o.DueDate = strings.TrimSpace(in.DueDate)
	} else if o.DueDate == "" && o.PayMethod == "credit" && s.D.Settings.CreditDays > 0 {
		if dt, err := time.Parse("2006-01-02", o.Date); err == nil {
			o.DueDate = dt.AddDate(0, 0, s.D.Settings.CreditDays).Format("2006-01-02")
		}
	}
	s.refreshCod(o)
	commit := func() {
		// customer record
		if cust == nil && strings.TrimSpace(in.CPhone) != "" || (cust == nil && in.CName != "" && o.Channel != "shop") {
			nc := Customer{ID: s.nextID("customer"), Name: o.CName, Phone: o.CPhone, Address: o.CAddress, City: o.CCity, Created: today()}
			s.D.Customers = append(s.D.Customers, nc)
			cust = &s.D.Customers[len(s.D.Customers)-1]
		}
		if cust != nil {
			o.CustomerID = cust.ID
		}
		// points
		if old != nil {
			if oc := s.customerByID(old.CustomerID); oc != nil {
				oc.Points += old.PointsUsed
			}
			if old.Code != "" {
				if dc := s.findCode(old.Code); dc != nil && dc.Used > 0 {
					dc.Used--
				}
			}
		}
		if cust != nil && o.PointsUsed > 0 {
			cust.Points -= o.PointsUsed
		}
		if o.Code != "" {
			if dc := s.findCode(o.Code); dc != nil {
				dc.Used++
			}
		}
		s.awardPoints(o)
	}
	return o, commit, nil
}

func (a *App) saveOrder(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in OrderIn
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	var result *Order
	err := s.atomic(func() error {
		var old *Order
		if in.ID != 0 {
			old = s.orderByID(in.ID)
			if old == nil {
				return bad("Order not found")
			}
			if old.Cancelled {
				return bad("This order is cancelled")
			}
			if u.Role != "admin" && statusIdx[old.Status] > 1 {
				return bad("Only the Owner/Admin can edit an order that is already packed or shipped")
			}
			if old.Status == "returned" {
				return bad("This order was returned")
			}
		}
		o, commit, err := a.buildOrder(&in, old, u)
		if err != nil {
			return err
		}
		commit()
		if old != nil {
			*old = *o
			result = old
		} else {
			s.D.Orders = append(s.D.Orders, *o)
			result = &s.D.Orders[len(s.D.Orders)-1]
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return map[string]any{"id": result.ID, "no": result.No}, nil
}

func (a *App) orderStatus(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		ID         int
		Status     string
		Reason     string
		CourierID  int
		Waybill    string
		CourierFee float64
		Note       string
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	err := s.atomic(func() error {
		o := s.orderByID(in.ID)
		if o == nil {
			return bad("Order not found")
		}
		admin := u.Role == "admin"
		cur := o.Status
		if o.Cancelled {
			cur = "cancelled"
		}
		if in.Status == cur && in.CourierID == 0 {
			return bad("Order is already %s", cur)
		}
		switch in.Status {
		case "cancelled":
			if cur == "delivered" || cur == "returned" {
				return bad("A delivered order cannot be cancelled - record a return instead")
			}
			if o.CodStatus == "remitted" || (o.Paid > 0.005 && !admin) {
				return bad("This order has payments - ask the Owner/Admin to cancel it")
			}
			if strings.TrimSpace(in.Reason) == "" {
				return bad("Enter a cancel reason")
			}
			s.restoreOrder(o, "cancel", u.Name)
			o.Cancelled, o.CancelReason, o.Status = true, strings.TrimSpace(in.Reason), "cancelled"
			if c := s.customerByID(o.CustomerID); c != nil {
				c.Points += o.PointsUsed
			}
			if dc := s.findCode(o.Code); dc != nil && dc.Used > 0 {
				dc.Used--
			}
			o.CodAmount, o.CodStatus = 0, ""
		case "returned":
			if !admin {
				return bad("Use Returns to record a return")
			}
			o.Status = "returned"
		default:
			if _, ok := statusIdx[in.Status]; !ok {
				return bad("Unknown status")
			}
			if cur == "returned" {
				return bad("A returned order cannot be reopened")
			}
			if cur == "cancelled" {
				if !admin {
					return bad("Only the Owner/Admin can reopen a cancelled order")
				}
				if err := s.deductOrder(o, u.Name); err != nil {
					return err
				}
				o.Cancelled, o.CancelReason = false, ""
				if c := s.customerByID(o.CustomerID); c != nil {
					c.Points -= o.PointsUsed
				}
				if dc := s.findCode(o.Code); dc != nil {
					dc.Used++
				}
			} else if statusIdx[in.Status] < statusIdx[cur] && !admin {
				return bad("Only the Owner/Admin can move an order backwards")
			}
			o.Status = in.Status
			if in.Status == "shipped" || in.Status == "delivered" {
				if o.CourierID == 0 && in.CourierID == 0 && in.Status == "shipped" && o.Channel != "shop" {
					return bad("Choose the courier / rider before marking as shipped")
				}
			}
		}
		if in.CourierID != 0 {
			var c *Courier
			for i := range s.D.Couriers {
				if s.D.Couriers[i].ID == in.CourierID {
					c = &s.D.Couriers[i]
				}
			}
			if c == nil {
				return bad("Courier not found")
			}
			if o.CodStatus == "remitted" && o.CourierID != in.CourierID {
				return bad("COD already remitted by another courier")
			}
			o.CourierID = in.CourierID
			if w := strings.TrimSpace(in.Waybill); w != "" {
				o.Waybill = w
			}
			if in.CourierFee > 0 {
				o.CourierFee = in.CourierFee
			} else if o.CourierFee == 0 {
				o.CourierFee = c.Fee
			}
		}
		note := firstNonEmpty(in.Reason, in.Note)
		o.History = append(o.History, History{At: nowStr(), Status: o.Status, Note: note, By: u.Name})
		if o.Status == "delivered" && o.InvoiceNo == "" && !o.Cancelled {
			o.InvoiceNo = s.number("inv", firstNonEmpty(s.D.Settings.InvPrefix, "INV-"))
			o.InvoiceDate = today()
		}
		s.refreshCod(o)
		s.awardPoints(o)
		return nil
	})
	return nil, err
}

func (a *App) orderPayment(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		ID     int
		Amount float64
		Method string
		Note   string
		Date   string
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	o := s.orderByID(in.ID)
	if o == nil {
		return nil, bad("Order not found")
	}
	if o.Cancelled {
		return nil, bad("This order is cancelled")
	}
	if in.Amount <= 0 {
		return nil, bad("Enter an amount")
	}
	if bal := round2(o.Total - o.ReturnedValue - o.Paid); in.Amount > bal+0.005 {
		return nil, bad("Amount is more than the balance (%.2f)", math.Max(bal, 0))
	}
	if o.CodStatus == "remitted" {
		return nil, bad("COD for this order was already received through a remittance")
	}
	o.Payments = append(o.Payments, Payment{Date: firstNonEmpty(in.Date, today()), Amount: in.Amount, Method: validMethod(in.Method), Note: in.Note, By: u.Name})
	o.Paid = round2(o.Paid + in.Amount)
	s.refreshCod(o)
	return nil, nil
}

func (a *App) issueInvoice(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	o := s.orderByID(in.ID)
	if o == nil {
		return nil, bad("Order not found")
	}
	if o.Cancelled {
		return nil, bad("Cannot issue an invoice for a cancelled order")
	}
	if o.InvoiceNo == "" {
		o.InvoiceNo = s.number("inv", firstNonEmpty(s.D.Settings.InvPrefix, "INV-"))
		o.InvoiceDate = today()
		o.History = append(o.History, History{At: nowStr(), Status: o.Status, Note: "Invoice " + o.InvoiceNo + " issued", By: u.Name})
	}
	return map[string]string{"invoiceNo": o.InvoiceNo, "invoiceDate": o.InvoiceDate}, nil
}

func (a *App) deleteOrder(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	err := s.atomic(func() error {
		o := s.orderByID(in.ID)
		if o == nil {
			return bad("Order not found")
		}
		if o.CodStatus == "remitted" {
			return bad("Remove the COD remittance that includes this order first")
		}
		for _, rt := range s.D.Returns {
			if rt.OrderID == o.ID {
				return bad("This order has returns recorded, so it cannot be deleted")
			}
		}
		if !o.Cancelled {
			s.restoreOrder(o, "cancel", u.Name)
			if c := s.customerByID(o.CustomerID); c != nil {
				c.Points += o.PointsUsed - o.PointsGiven
			}
			if dc := s.findCode(o.Code); dc != nil && dc.Used > 0 {
				dc.Used--
			}
		}
		removeByID(&s.D.Orders, in.ID, func(x *Order) int { return x.ID })
		return nil
	})
	return nil, err
}

// importOrders creates many orders at once (website CSV). Lines are matched by SKU.
func (a *App) importOrders(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		Orders []struct {
			OrderIn
			Lines []struct {
				SKU   string  `json:"sku"`
				Qty   int     `json:"qty"`
				Price float64 `json:"price"`
			} `json:"lines"`
			Row int `json:"row"`
		} `json:"orders"`
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	bySKU := map[string]int{}
	for _, p := range s.D.Products {
		for _, v := range p.Variants {
			bySKU[strings.ToLower(v.SKU)] = v.ID
		}
	}
	created := 0
	var errs []map[string]any
	for _, io := range in.Orders {
		oi := io.OrderIn
		oi.Lines = nil
		bad1 := ""
		for _, l := range io.Lines {
			vid, ok := bySKU[strings.ToLower(strings.TrimSpace(l.SKU))]
			if !ok {
				bad1 = "Unknown SKU: " + l.SKU
				break
			}
			price := l.Price
			if price == 0 {
				price = s.vidx[vid].V.Price
			}
			oi.Lines = append(oi.Lines, OrderLine{VariantID: vid, Qty: l.Qty, Price: price})
		}
		if bad1 != "" {
			errs = append(errs, map[string]any{"row": io.Row, "ref": oi.ChannelRef, "error": bad1})
			continue
		}
		if oi.ChannelRef != "" {
			dup := false
			for _, o := range s.D.Orders {
				if o.Channel == oi.Channel && o.ChannelRef == oi.ChannelRef {
					dup = true
				}
			}
			if dup {
				errs = append(errs, map[string]any{"row": io.Row, "ref": oi.ChannelRef, "error": "Already imported"})
				continue
			}
		}
		oi.Force = true
		err := s.atomic(func() error {
			o, commit, err := a.buildOrder(&oi, nil, u)
			if err != nil {
				return err
			}
			commit()
			s.D.Orders = append(s.D.Orders, *o)
			return nil
		})
		if err != nil {
			errs = append(errs, map[string]any{"row": io.Row, "ref": oi.ChannelRef, "error": err.Error()})
			continue
		}
		created++
	}
	return map[string]any{"created": created, "errors": errs}, nil
}

// ---------- returns ----------

func (a *App) saveReturn(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in Return
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	err := s.atomic(func() error {
		o := s.orderByID(in.OrderID)
		if o == nil {
			return bad("Choose the order")
		}
		if o.Cancelled {
			return bad("This order was cancelled")
		}
		if statusIdx[o.Status] < 3 && o.Status != "returned" {
			return bad("The order has not been shipped yet - cancel it instead of recording a return")
		}
		if in.Kind != "exchange" && in.Kind != "refund" && in.Kind != "dispute" {
			in.Kind = "return"
		}
		returned := map[int]int{}
		for _, rt := range s.D.Returns {
			if rt.OrderID == o.ID {
				for _, l := range rt.Lines {
					returned[l.VariantID] += l.Qty
				}
			}
		}
		ordered := map[int]int{}
		for _, l := range o.Lines {
			ordered[l.VariantID] += l.Qty
		}
		if len(in.Lines) == 0 && in.Kind != "refund" && in.Kind != "dispute" {
			return bad("Choose the items being returned")
		}
		for i := range in.Lines {
			l := &in.Lines[i]
			if l.Qty <= 0 {
				return bad("Return quantity must be 1 or more")
			}
			if l.Qty+returned[l.VariantID] > ordered[l.VariantID] {
				return bad("Cannot return more than was ordered")
			}
			if ref, ok := s.vidx[l.VariantID]; ok {
				l.Name = ref.P.Name + " " + ref.V.Attrs
			}
			returned[l.VariantID] += l.Qty
		}
		if in.Refund < 0 || in.Refund > o.Paid+0.005 {
			return bad("Refund cannot be more than what the customer paid (%.2f)", o.Paid)
		}
		in.ID = s.nextID("return")
		in.No = s.number("ret", "RET-")
		in.OrderNo = o.No
		in.Date = firstNonEmpty(in.Date, today())
		in.By = u.Name
		in.RefundMethod = validMethod(in.RefundMethod)
		retVal := 0.0
		for _, l := range in.Lines {
			for _, ol := range o.Lines {
				if ol.VariantID == l.VariantID && ol.Qty > 0 {
					retVal += (ol.Price - ol.Discount/float64(ol.Qty)) * float64(l.Qty)
					break
				}
			}
		}
		if len(in.Lines) == 0 {
			retVal = in.Refund
		}
		o.ReturnedValue = round2(o.ReturnedValue + retVal)
		for _, l := range in.Lines {
			if l.Restock {
				for _, c := range s.components(l.VariantID, l.Qty) {
					s.addStock(c.V, o.LocID, c.Qty, "return", in.No, l.Reason, c.Cost, u.Name)
				}
			}
		}
		if in.Refund > 0 {
			o.Payments = append(o.Payments, Payment{Date: in.Date, Amount: -in.Refund, Method: in.RefundMethod, Note: "Refund " + in.No, By: u.Name})
			o.Paid = round2(o.Paid - in.Refund)
			if o.PointsGiven > 0 && o.Total > 0 {
				if c := s.customerByID(o.CustomerID); c != nil {
					back := math.Floor(o.PointsGiven * in.Refund / o.Total)
					c.Points -= back
				}
			}
		}
		full := true
		for v, q := range ordered {
			if returned[v] < q {
				full = false
			}
		}
		if full && in.Kind != "exchange" && in.Kind != "dispute" {
			o.Status = "returned"
			o.History = append(o.History, History{At: nowStr(), Status: "returned", Note: in.No, By: u.Name})
		} else {
			lbl := "Return "
			if in.Kind == "dispute" {
				lbl = "Dispute "
			}
			o.History = append(o.History, History{At: nowStr(), Status: o.Status, Note: lbl + in.No + firstNonEmpty("", " - "+in.Note), By: u.Name})
		}
		s.D.Returns = append(s.D.Returns, in)
		return nil
	})
	return nil, err
}

// ---------- couriers / COD ----------

func (a *App) saveCourier(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		Courier
		Delete bool
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if in.Delete {
		for _, o := range s.D.Orders {
			if o.CourierID == in.ID {
				for i := range s.D.Couriers {
					if s.D.Couriers[i].ID == in.ID {
						s.D.Couriers[i].Active = false
					}
				}
				return map[string]bool{"deactivated": true}, nil
			}
		}
		removeByID(&s.D.Couriers, in.ID, func(c *Courier) int { return c.ID })
		return nil, nil
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return nil, bad("Name is required")
	}
	if in.Kind != "rider" {
		in.Kind = "courier"
	}
	if in.Fee < 0 || in.CodPct < 0 || in.CodPct > 100 {
		return nil, bad("Check the fee and COD %%")
	}
	if in.ID == 0 {
		in.ID = s.nextID("courier")
	}
	upsertByID(&s.D.Couriers, in.ID, func(c *Courier) int { return c.ID }, in.Courier)
	return nil, nil
}

func (a *App) saveRemit(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		CourierID int
		Date      string
		Items     []struct {
			OrderID int
			Fee     float64
		}
		Received float64
		Note     string
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if len(in.Items) == 0 {
		return nil, bad("Select the orders in this settlement")
	}
	rm := Remit{ID: s.nextID("remit"), Date: firstNonEmpty(in.Date, today()), CourierID: in.CourierID, Received: in.Received, Note: in.Note, By: u.Name}
	var orders []*Order
	for _, it := range in.Items {
		o := s.orderByID(it.OrderID)
		if o == nil || o.CodStatus != "pending" || o.Status != "delivered" || o.CourierID != in.CourierID {
			return nil, bad("Order %d is not a delivered, unsettled COD order of this courier", it.OrderID)
		}
		if it.Fee < 0 {
			return nil, bad("Fee cannot be negative")
		}
		orders = append(orders, o)
		rm.OrderIDs = append(rm.OrderIDs, o.ID)
		rm.CodTotal += o.CodAmount
		rm.Fees += it.Fee
	}
	rm.CodTotal, rm.Fees = round2(rm.CodTotal), round2(rm.Fees)
	if in.Received < 0 {
		return nil, bad("Received amount cannot be negative")
	}
	for i, o := range orders {
		o.Payments = append(o.Payments, Payment{Date: rm.Date, Amount: o.CodAmount, Method: "cod", Note: fmt.Sprintf("REMIT#%d", rm.ID), By: u.Name})
		o.Paid = round2(o.Paid + o.CodAmount)
		o.CodStatus = "remitted"
		o.CourierFee = in.Items[i].Fee
	}
	s.D.Remits = append(s.D.Remits, rm)
	return nil, nil
}

func (a *App) deleteRemit(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	var rm *Remit
	for i := range s.D.Remits {
		if s.D.Remits[i].ID == in.ID {
			rm = &s.D.Remits[i]
		}
	}
	if rm == nil {
		return nil, bad("Not found")
	}
	tag := fmt.Sprintf("REMIT#%d", rm.ID)
	for _, id := range rm.OrderIDs {
		o := s.orderByID(id)
		if o == nil {
			continue
		}
		var keep []Payment
		for _, p := range o.Payments {
			if p.Note == tag {
				o.Paid = round2(o.Paid - p.Amount)
			} else {
				keep = append(keep, p)
			}
		}
		o.Payments = keep
		o.CodStatus = ""
		s.refreshCod(o)
	}
	removeByID(&s.D.Remits, in.ID, func(x *Remit) int { return x.ID })
	return nil, nil
}

// ---------- ads & codes ----------

func (a *App) saveAd(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in Ad
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if in.Amount <= 0 {
		return nil, bad("Enter the amount spent")
	}
	if !s.channelKnown(in.Channel) {
		return nil, bad("Choose the channel")
	}
	in.Date = firstNonEmpty(in.Date, today())
	if in.ID == 0 {
		in.ID = s.nextID("ad")
	}
	upsertByID(&s.D.Ads, in.ID, func(x *Ad) int { return x.ID }, in)
	return nil, nil
}

func (a *App) deleteAd(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	removeByID(&a.st.D.Ads, in.ID, func(x *Ad) int { return x.ID })
	return nil, nil
}

func (a *App) saveExpense(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in Expense
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	in.Title = strings.TrimSpace(in.Title)
	if in.Title == "" {
		return nil, bad("Enter expense description")
	}
	if in.Amount <= 0 {
		return nil, bad("Enter the expense amount")
	}
	in.Date = firstNonEmpty(in.Date, today())
	in.Category = firstNonEmpty(in.Category, "Other")
	in.Method = validMethod(in.Method)
	in.By = u.Name
	if in.ID == 0 {
		in.ID = s.nextID("expense")
	}
	upsertByID(&s.D.Expenses, in.ID, func(x *Expense) int { return x.ID }, in)
	return nil, nil
}

func (a *App) deleteExpense(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	removeByID(&a.st.D.Expenses, in.ID, func(x *Expense) int { return x.ID })
	return nil, nil
}

func (a *App) saveCode(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in DiscountCode
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	in.Code = strings.ToUpper(strings.TrimSpace(in.Code))
	if in.Code == "" || strings.ContainsAny(in.Code, " ") {
		return nil, bad("Enter a code without spaces")
	}
	if in.Type != "fixed" {
		in.Type = "percent"
	}
	if in.Value <= 0 || (in.Type == "percent" && in.Value > 100) {
		return nil, bad("Check the discount value")
	}
	for _, c := range s.D.Codes {
		if c.ID != in.ID && strings.EqualFold(c.Code, in.Code) {
			return nil, bad("This code already exists")
		}
	}
	if in.ID == 0 {
		in.ID = s.nextID("code")
	} else {
		for _, c := range s.D.Codes {
			if c.ID == in.ID {
				in.Used = c.Used
			}
		}
	}
	upsertByID(&s.D.Codes, in.ID, func(x *DiscountCode) int { return x.ID }, in)
	return nil, nil
}

func (a *App) deleteCode(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	removeByID(&a.st.D.Codes, in.ID, func(x *DiscountCode) int { return x.ID })
	return nil, nil
}

// ---------- settings, users ----------

func (a *App) saveSettings(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	in := s.D.Settings
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	in.BusinessName = strings.TrimSpace(in.BusinessName)
	if in.BusinessName == "" {
		return nil, bad("Business name is required")
	}
	if in.ThermalWidth != 58 {
		in.ThermalWidth = 80
	}
	in.LabelSize = validLabelSize(in.LabelSize, "A6")
	if in.DefaultLang != "si" {
		in.DefaultLang = "en"
	}
	in.OrderPrefix = firstNonEmpty(in.OrderPrefix, "ORD-")
	in.PoPrefix = firstNonEmpty(in.PoPrefix, "PO-")
	in.GrnPrefix = firstNonEmpty(in.GrnPrefix, "GRN-")
	in.InvPrefix = firstNonEmpty(in.InvPrefix, "INV-")
	in.QuoPrefix = firstNonEmpty(in.QuoPrefix, "QUO-")
	if in.CreditDays < 0 {
		in.CreditDays = 0
	}
	if in.VatRate < 0 || in.VatRate > 100 {
		return nil, bad("VAT rate must be between 0 and 100")
	}
	if in.WarrantyMonths < 0 {
		in.WarrantyMonths = 0
	}
	if in.LoyaltyEarnPer < 0 || in.LoyaltyValue < 0 {
		return nil, bad("Loyalty values cannot be negative")
	}
	if len(in.Logo) > 2_000_000 {
		return nil, bad("Logo image is too large (max ~1.5 MB)")
	}
	if len(in.Channels) == 0 {
		return nil, bad("Keep at least one sales channel")
	}
	keys := map[string]bool{}
	for i := range in.Channels {
		c := &in.Channels[i]
		c.Name = strings.TrimSpace(c.Name)
		c.Key = strings.ToLower(strings.TrimSpace(c.Key))
		if c.Name == "" {
			return nil, bad("Every channel needs a name")
		}
		if c.Key == "" {
			c.Key = strings.ToLower(strings.Map(func(r rune) rune {
				if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' {
					return r
				}
				return -1
			}, c.Name))
			if c.Key == "" {
				c.Key = fmt.Sprintf("ch%d", i+1)
			}
		}
		if keys[c.Key] {
			return nil, bad("Two channels share the key %q", c.Key)
		}
		keys[c.Key] = true
		if c.Commission < 0 || c.Commission > 100 || c.FixedFee < 0 {
			return nil, bad("Check commission for %s", c.Name)
		}
	}
	for _, o := range s.D.Orders {
		if !keys[o.Channel] {
			return nil, bad("Channel %q is used by existing orders and cannot be removed", o.Channel)
		}
	}
	s.D.Settings = in
	return nil, nil
}

func (a *App) saveUser(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		ID       int
		Name     string
		Login    string
		Role     string
		Password string
		Active   bool
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	in.Login = strings.TrimSpace(in.Login)
	if in.Login == "" || strings.TrimSpace(in.Name) == "" {
		return nil, bad("Name and username are required")
	}
	if in.Role != "admin" {
		in.Role = "sales"
	}
	for _, x := range s.D.Users {
		if x.ID != in.ID && strings.EqualFold(x.Login, in.Login) {
			return nil, bad("This username is already used")
		}
	}
	var target *User
	if in.ID != 0 {
		target = s.userByID(in.ID)
		if target == nil {
			return nil, bad("User not found")
		}
	}
	admins := 0
	for _, x := range s.D.Users {
		if x.Active && x.Role == "admin" && (target == nil || x.ID != target.ID) {
			admins++
		}
	}
	if (!in.Active || in.Role != "admin") && admins == 0 {
		return nil, bad("There must be at least one active Owner/Admin")
	}
	if target == nil {
		if len(in.Password) < 4 {
			return nil, bad("Password must be at least 4 characters")
		}
		salt := randHex(8)
		s.D.Users = append(s.D.Users, User{ID: s.nextID("user"), Name: strings.TrimSpace(in.Name), Login: in.Login, Role: in.Role, Salt: salt, Hash: hashPw(in.Password, salt), Active: true, Lang: s.D.Settings.DefaultLang, Created: nowStr()})
		return nil, nil
	}
	target.Name, target.Login, target.Role, target.Active = strings.TrimSpace(in.Name), in.Login, in.Role, in.Active
	if in.Password != "" {
		if len(in.Password) < 4 {
			return nil, bad("Password must be at least 4 characters")
		}
		target.Salt = randHex(8)
		target.Hash = hashPw(in.Password, target.Salt)
	}
	return nil, nil
}

// ---------- backups & storage ----------

func (a *App) backupNow(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	dir := filepath.Join(s.dir, "backups")
	_ = os.MkdirAll(dir, 0o755)
	stamp := time.Now().Format("2006-01-02_150405")
	name := "manual-" + stamp + ".json"
	if err := writeJSONBackup(dir, name, &s.D); err != nil {
		return nil, err
	}
	s.writeWorkbook()
	cloudSynced := false
	if bdir := strings.TrimSpace(a.cfg.BackupDir); bdir != "" {
		if err := writeJSONBackup(bdir, name, &s.D); err == nil {
			cloudSynced = true
		}
		if xb, err := s.workbook(); err == nil {
			_ = os.WriteFile(filepath.Join(bdir, "LumiereSoftEcom.xlsx"), xb, 0o644)
			_ = os.WriteFile(filepath.Join(bdir, "LumiereSoftEcom-"+stamp+".xlsx"), xb, 0o644)
		}
	}
	return map[string]any{"name": name, "cloudSynced": cloudSynced}, nil
}

func (a *App) listBackups(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	seen := map[string]map[string]any{}
	scan := func(dir string, cloud bool) {
		if dir == "" {
			return
		}
		es, _ := os.ReadDir(dir)
		for _, e := range es {
			if strings.HasSuffix(e.Name(), ".json") {
				info, _ := e.Info()
				if cur, ok := seen[e.Name()]; ok {
					if cloud {
						cur["cloud"] = true
					}
					continue
				}
				seen[e.Name()] = map[string]any{
					"name":  e.Name(),
					"size":  info.Size(),
					"time":  info.ModTime().Format("2006-01-02 15:04"),
					"cloud": cloud,
				}
			}
		}
	}
	scan(filepath.Join(a.st.dir, "backups"), false)
	scan(strings.TrimSpace(a.cfg.BackupDir), true)
	out := make([]map[string]any, 0, len(seen))
	for _, v := range seen {
		out = append(out, v)
	}
	sort.Slice(out, func(i, j int) bool { return out[i]["name"].(string) > out[j]["name"].(string) })
	return out, nil
}

func (a *App) restore(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct{ Name string }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	name := filepath.Base(in.Name)
	b, err := os.ReadFile(filepath.Join(s.dir, "backups", name))
	if err != nil && strings.TrimSpace(a.cfg.BackupDir) != "" {
		b, err = os.ReadFile(filepath.Join(strings.TrimSpace(a.cfg.BackupDir), name))
	}
	if err != nil {
		return nil, bad("Backup not found")
	}
	var d Data
	if err := json.Unmarshal(b, &d); err != nil || len(d.Users) == 0 {
		return nil, bad("This backup file is not valid")
	}
	// keep the current state as a restore point
	if cur, err := json.Marshal(&s.D); err == nil {
		_ = os.WriteFile(filepath.Join(s.dir, "backups", "before-restore-"+time.Now().Format("2006-01-02_150405")+".json"), cur, 0o644)
	}
	if d.Seq == nil {
		d.Seq = map[string]int{}
	}
	if d.Stock == nil {
		d.Stock = map[string]int{}
	}
	s.D = d
	s.reindex()
	a.sm.Lock()
	a.sessions = map[string]*sess{}
	a.sm.Unlock()
	return nil, nil
}

func copyFile(src, dst string) error {
	b, err := os.ReadFile(src)
	if err != nil {
		return err
	}
	return os.WriteFile(dst, b, 0o644)
}

func (a *App) setDataFolder(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		Path string
		Mode string // copy | use
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	p := strings.TrimSpace(in.Path)
	if p == "" {
		return nil, bad("Enter the folder path")
	}
	if err := os.MkdirAll(p, 0o755); err != nil {
		return nil, bad("Cannot use this folder: %v", err)
	}
	test := filepath.Join(p, ".write-test")
	if err := os.WriteFile(test, []byte("x"), 0o644); err != nil {
		return nil, bad("This folder is not writable: %v", err)
	}
	_ = os.Remove(test)
	target := filepath.Join(p, "data.json")
	_, existsErr := os.Stat(target)
	exists := existsErr == nil
	if same, _ := filepath.Abs(p); same == mustAbs(s.dir) {
		return nil, bad("This is already the data folder")
	}
	if exists && in.Mode == "" {
		return map[string]any{"exists": true}, nil
	}
	if in.Mode == "use" {
		b, err := os.ReadFile(target)
		if err != nil {
			return nil, bad("Cannot read data there")
		}
		var d Data
		if err := json.Unmarshal(b, &d); err != nil || len(d.Users) == 0 {
			return nil, bad("The data file in that folder is not valid")
		}
		if d.Seq == nil {
			d.Seq = map[string]int{}
		}
		if d.Stock == nil {
			d.Stock = map[string]int{}
		}
		s.D = d
		s.reindex()
		a.sm.Lock()
		a.sessions = map[string]*sess{}
		a.sm.Unlock()
	} else {
		if err := s.saveLocked(); err != nil {
			return nil, err
		}
		if err := copyFile(filepath.Join(s.dir, "data.json"), target); err != nil {
			return nil, bad("Copy failed: %v", err)
		}
	}
	s.dir = p
	a.cfg.DataDir = p
	a.saveConfig()
	if err := s.saveLocked(); err != nil {
		return nil, err
	}
	s.writeWorkbook()
	return map[string]any{"ok": true, "dir": p}, nil
}

func mustAbs(p string) string {
	a, err := filepath.Abs(p)
	if err != nil {
		return p
	}
	return a
}

func (a *App) setLAN(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ On bool }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	a.cfg.LAN = in.On
	a.saveConfig()
	return map[string]string{"note": "Restart the app for this to take effect"}, nil
}

func (a *App) listCloudDrives(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	home, _ := os.UserHomeDir()
	type cand struct {
		Label string
		Path  string
	}
	var cands []cand
	add := func(label, p string) {
		if p == "" {
			return
		}
		if fi, err := os.Stat(p); err == nil && fi.IsDir() {
			for _, c := range cands {
				if strings.EqualFold(c.Path, p) {
					return
				}
			}
			cands = append(cands, cand{label, p})
		}
	}
	if home != "" {
		add("Box Drive", filepath.Join(home, "Box"))
		add("Box Drive", filepath.Join(home, "Box Drive"))
		add("Google Drive", filepath.Join(home, "Google Drive"))
		add("Google Drive", filepath.Join(home, "My Drive"))
		add("Dropbox", filepath.Join(home, "Dropbox"))
	}
	add("OneDrive", os.Getenv("OneDrive"))
	add("OneDrive", os.Getenv("OneDriveCommercial"))
	if home != "" {
		add("OneDrive", filepath.Join(home, "OneDrive"))
	}
	if runtime.GOOS == "windows" {
		for ch := 'D'; ch <= 'Z'; ch++ {
			root := fmt.Sprintf("%c:\\", ch)
			add("Google Drive", filepath.Join(root, "My Drive"))
			add("Box Drive", filepath.Join(root, "Box"))
		}
	}
	out := make([]map[string]string, 0, len(cands))
	for _, c := range cands {
		out = append(out, map[string]string{"label": c.Label, "path": c.Path})
	}
	return out, nil
}

func (a *App) pickFolder(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	if runtime.GOOS != "windows" {
		return nil, bad("Folder picker is only available on Windows")
	}
	ps := `Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.Form; $f.TopMost = $true; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Select cloud backup folder (Google Drive, Box Drive, OneDrive, etc.)'; $d.ShowNewFolderButton = $true; if ($d.ShowDialog($f) -eq 'OK') { [Console]::Out.Write($d.SelectedPath) }`
	cmd := exec.Command("powershell", "-NoProfile", "-STA", "-WindowStyle", "Hidden", "-Command", ps)
	out, err := cmd.Output()
	if err != nil {
		return nil, bad("Could not open folder picker")
	}
	p := strings.TrimSpace(string(out))
	if p == "" {
		return map[string]any{"cancelled": true}, nil
	}
	return map[string]any{"path": p}, nil
}

func (a *App) setBackupDir(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ Path string }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	p := strings.TrimSpace(in.Path)
	if p == "" {
		a.cfg.BackupDir = ""
		a.saveConfig()
		return map[string]any{"ok": true, "backupDir": ""}, nil
	}
	if fi, err := os.Stat(p); err != nil || !fi.IsDir() {
		if err := os.MkdirAll(p, 0o755); err != nil {
			return nil, bad("Cannot access this folder: %v", err)
		}
	}
	base := strings.ToLower(filepath.Base(p))
	if base != "lumieresoftecom-backups" && base != "backups" {
		p = filepath.Join(p, "LumiereSoftEcom-Backups")
	}
	if err := os.MkdirAll(p, 0o755); err != nil {
		return nil, bad("Cannot create backup folder: %v", err)
	}
	test := filepath.Join(p, ".write-test")
	if err := os.WriteFile(test, []byte("ok"), 0o644); err != nil {
		return nil, bad("This folder is not writable: %v", err)
	}
	_ = os.Remove(test)
	a.cfg.BackupDir = p
	a.saveConfig()
	a.syncCloudLocked()
	return map[string]any{"ok": true, "backupDir": p}, nil
}

func validLabelSize(s, def string) string {
	s = strings.TrimSpace(s)
	switch s {
	case "A6", "A5", "4x6", "100x100", "80x50", "58x40", "50x25", "40x30", "38x25":
		return s
	}
	if parts := strings.Split(strings.ToLower(s), "x"); len(parts) == 2 {
		var w, h int
		if _, err1 := fmt.Sscanf(parts[0], "%d", &w); err1 == nil {
			if _, err2 := fmt.Sscanf(parts[1], "%d", &h); err2 == nil && w >= 25 && w <= 250 && h >= 15 && h <= 300 {
				return fmt.Sprintf("%dx%d", w, h)
			}
		}
	}
	return def
}

// ---------- quotations ----------

func (a *App) saveQuotation(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in Quotation
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if len(in.Lines) == 0 {
		return nil, bad("Add at least one item to the quotation")
	}
	if !s.channelKnown(in.Channel) {
		if len(s.D.Settings.Channels) > 0 {
			in.Channel = s.D.Settings.Channels[0].Key
		} else {
			return nil, bad("Choose a sales channel")
		}
	}
	loc := in.LocID
	if loc == 0 && len(s.D.Locations) > 0 {
		loc = s.D.Locations[0].ID
	}
	if s.locByID(loc) == nil {
		return nil, bad("Choose a warehouse / location")
	}
	if in.Shipping < 0 {
		return nil, bad("Shipping cannot be negative")
	}
	var old *Quotation
	if in.ID != 0 {
		old = s.quotationByID(in.ID)
		if old == nil {
			return nil, bad("Quotation not found")
		}
		if old.Status == "converted" {
			return nil, bad("This quotation is already converted to an order")
		}
	}
	var cust *Customer
	if in.CustomerID != 0 {
		cust = s.customerByID(in.CustomerID)
		if cust == nil {
			return nil, bad("Customer not found")
		}
	} else if p := s.customerByPhone(in.CPhone); p != nil {
		cust = p
	}
	name := strings.TrimSpace(in.CName)
	if cust != nil {
		name = firstNonEmpty(name, cust.Name)
		in.CustomerID = cust.ID
		in.CPhone = firstNonEmpty(in.CPhone, cust.Phone)
		in.CAddress = firstNonEmpty(in.CAddress, cust.Address)
		in.CCity = firstNonEmpty(in.CCity, cust.City)
	}
	if name == "" {
		return nil, bad("Customer name is required")
	}
	in.CName = name
	var lines []OrderLine
	for _, l := range in.Lines {
		ref, ok := s.vidx[l.VariantID]
		if !ok {
			return nil, bad("An item on this quotation no longer exists")
		}
		w := l.Warranty
		if w == 0 {
			w = ref.P.WarrantyMonths
		}
		lines = append(lines, OrderLine{
			VariantID: l.VariantID, Name: ref.P.Name, SKU: ref.V.SKU, Attrs: ref.V.Attrs,
			Qty: l.Qty, Price: l.Price, Discount: l.Discount, Cost: s.unitCost(l.VariantID), Warranty: w,
		})
	}
	tmp := Order{Lines: lines, Code: strings.TrimSpace(in.Code), ManualDisc: in.ManualDisc, Shipping: in.Shipping, Channel: in.Channel}
	if err := s.compute(&tmp); err != nil {
		return nil, err
	}
	st := in.Status
	if st != "sent" && st != "accepted" && st != "declined" {
		st = "draft"
	}
	if old != nil {
		in.ID, in.No, in.Created, in.By = old.ID, old.No, old.Created, old.By
	} else {
		in.ID = s.nextID("quotation")
		in.No = s.number("quo", firstNonEmpty(s.D.Settings.QuoPrefix, "QUO-"))
		in.Created = nowStr()
		in.By = u.Name
	}
	in.Date = firstNonEmpty(in.Date, today())
	in.LocID = loc
	in.Lines = lines
	in.Subtotal = tmp.Subtotal
	in.Code = tmp.Code
	in.CodeDisc = tmp.CodeDisc
	in.ManualDisc = tmp.ManualDisc
	in.Vat = tmp.Vat
	in.Total = tmp.Total
	in.Status = st
	upsertByID(&s.D.Quotations, in.ID, func(x *Quotation) int { return x.ID }, in)
	return map[string]any{"id": in.ID, "no": in.No}, nil
}

func (a *App) quotationStatus(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct {
		ID     int
		Status string
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	q := a.st.quotationByID(in.ID)
	if q == nil {
		return nil, bad("Quotation not found")
	}
	if q.Status == "converted" {
		return nil, bad("This quotation is already converted to an order")
	}
	if in.Status != "draft" && in.Status != "sent" && in.Status != "accepted" && in.Status != "declined" {
		return nil, bad("Invalid quotation status")
	}
	q.Status = in.Status
	return nil, nil
}

func (a *App) convertQuotation(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		ID           int     `json:"id"`
		PayMethod    string  `json:"payMethod"`
		Paid         float64 `json:"paid"`
		Status       string  `json:"status"`
		DueDate      string  `json:"dueDate"`
		IssueInvoice bool    `json:"issueInvoice"`
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	var out *Order
	err := s.atomic(func() error {
		q := s.quotationByID(in.ID)
		if q == nil {
			return bad("Quotation not found")
		}
		if q.Status == "converted" {
			return bad("This quotation is already converted to order %s", q.OrderNo)
		}
		if q.Status == "declined" {
			return bad("Cannot convert a declined quotation")
		}
		oi := OrderIn{
			Date: today(), Channel: q.Channel, ChannelRef: q.No,
			CustomerID: q.CustomerID, CName: q.CName, CPhone: q.CPhone, CAddress: q.CAddress, CCity: q.CCity,
			LocID: q.LocID, Lines: q.Lines, Code: q.Code, ManualDisc: q.ManualDisc, Shipping: q.Shipping,
			PayMethod: firstNonEmpty(in.PayMethod, "credit"), Paid: in.Paid,
			Status: firstNonEmpty(in.Status, "confirmed"), DueDate: in.DueDate,
			Notes: q.Notes, Force: true, IssueInvoice: in.IssueInvoice,
		}
		o, commit, err := a.buildOrder(&oi, nil, u)
		if err != nil {
			return err
		}
		commit()
		s.D.Orders = append(s.D.Orders, *o)
		out = &s.D.Orders[len(s.D.Orders)-1]
		q.Status = "converted"
		q.OrderID = out.ID
		q.OrderNo = out.No
		return nil
	})
	if err != nil {
		return nil, err
	}
	return map[string]any{"id": out.ID, "no": out.No, "invoiceNo": out.InvoiceNo}, nil
}

func (a *App) deleteQuotation(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	q := a.st.quotationByID(in.ID)
	if q == nil {
		return nil, bad("Quotation not found")
	}
	if q.Status == "converted" {
		return nil, bad("Cannot delete a converted quotation")
	}
	removeByID(&a.st.D.Quotations, in.ID, func(x *Quotation) int { return x.ID })
	return nil, nil
}

var _ = http.StatusOK
