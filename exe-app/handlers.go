package main

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"os"
	"path/filepath"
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
	in.DigitalLink = strings.TrimSpace(in.DigitalLink)
	in.DigitalNote = strings.TrimSpace(in.DigitalNote)
	if len(in.Image) > 650_000 {
		return nil, bad("Product image is too large (max ~500 KB)")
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
		v.DigitalLink = strings.TrimSpace(v.DigitalLink)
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

func (a *App) parseXlsxHandler(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct {
		Data string `json:"data"`
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	b64 := strings.TrimSpace(in.Data)
	if i := strings.Index(b64, ","); i >= 0 {
		b64 = b64[i+1:]
	}
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil || len(raw) == 0 {
		return nil, bad("Invalid file data")
	}
	order, sheets, err := parseXlsxSheets(raw)
	if err != nil {
		return nil, err
	}
	return map[string]any{"sheetNames": order, "sheets": sheets}, nil
}

type prodImportRow struct {
	Row            int     `json:"row"`
	Name           string  `json:"name"`
	Category       string  `json:"category"`
	Kind           string  `json:"kind"`
	Variant        string  `json:"variant"`
	SKU            string  `json:"sku"`
	Barcode        string  `json:"barcode"`
	Price          float64 `json:"price"`
	Cost           float64 `json:"cost"`
	Qty            int     `json:"qty"`
	Reorder        int     `json:"reorder"`
	WarrantyMonths int     `json:"warrantyMonths"`
	DigitalLink    string  `json:"digitalLink"`
}

func (a *App) importProducts(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	var in struct {
		LocID    int             `json:"locId"`
		Products []prodImportRow `json:"products"`
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if len(in.Products) == 0 {
		return nil, bad("No product rows to import")
	}
	loc := in.LocID
	if loc == 0 && len(s.D.Locations) > 0 {
		loc = s.D.Locations[0].ID
	}
	if s.locByID(loc) == nil {
		return nil, bad("Location not found")
	}
	type impErr struct {
		Row   int    `json:"row"`
		Name  string `json:"name"`
		Error string `json:"error"`
	}
	var errs []impErr
	created, updated, stockAdded := 0, 0, 0

	err := s.atomic(func() error {
		skuIdx := map[string]*Product{}
		skuVar := map[string]*Variant{}
		prodNameIdx := map[string]*Product{}
		for i := range s.D.Products {
			p := &s.D.Products[i]
			prodNameIdx[strings.ToLower(strings.TrimSpace(p.Name))] = p
			for j := range p.Variants {
				v := &p.Variants[j]
				skuIdx[strings.ToLower(v.SKU)] = p
				skuVar[strings.ToLower(v.SKU)] = v
			}
		}
		for _, row := range in.Products {
			nm := strings.TrimSpace(row.Name)
			sku := strings.TrimSpace(row.SKU)
			if nm == "" && sku == "" {
				errs = append(errs, impErr{row.Row, row.Name, "Product name or SKU is required"})
				continue
			}
			if row.Price < 0 || row.Cost < 0 || row.Qty < 0 || row.Reorder < 0 {
				errs = append(errs, impErr{row.Row, nm, "Price, cost, qty and reorder cannot be negative"})
				continue
			}
			kind := strings.ToLower(strings.TrimSpace(row.Kind))
			if kind != "digital" && kind != "service" {
				kind = "physical"
			}
			// 1. Existing SKU match -> update variant + add stock
			if sku != "" {
				if ev, ok := skuVar[strings.ToLower(sku)]; ok {
					ep := skuIdx[strings.ToLower(sku)]
					if row.Price > 0 {
						ev.Price = row.Price
					}
					if row.Cost > 0 {
						ev.Cost = row.Cost
					}
					if row.Barcode != "" {
						ev.Barcode = strings.TrimSpace(row.Barcode)
					}
					if row.Variant != "" {
						ev.Attrs = strings.TrimSpace(row.Variant)
					}
					if row.Reorder > 0 {
						ev.Reorder = row.Reorder
					}
					if row.DigitalLink != "" {
						ev.DigitalLink = strings.TrimSpace(row.DigitalLink)
					}
					if row.Qty > 0 && s.tracked(ep) {
						s.addStock(ev.ID, loc, row.Qty, "in", "IMPORT", "Imported product stock", ev.Cost, u.Name)
						stockAdded += row.Qty
					}
					updated++
					continue
				}
			}
			if nm == "" {
				errs = append(errs, impErr{row.Row, sku, "Product name is required for new SKU"})
				continue
			}
			vid := s.nextID("variant")
			if sku == "" {
				sku = fmt.Sprintf("SKU-%05d", vid)
			}
			nv := Variant{
				ID: vid, SKU: sku, Barcode: strings.TrimSpace(row.Barcode), Attrs: strings.TrimSpace(row.Variant),
				Price: row.Price, Cost: row.Cost, Reorder: row.Reorder, DigitalLink: strings.TrimSpace(row.DigitalLink),
			}
			// 2. Existing Product by name -> append variant
			if ep, ok := prodNameIdx[strings.ToLower(nm)]; ok {
				ep.Variants = append(ep.Variants, nv)
				nvPtr := &ep.Variants[len(ep.Variants)-1]
				skuIdx[strings.ToLower(sku)] = ep
				skuVar[strings.ToLower(sku)] = nvPtr
				if row.Qty > 0 && s.tracked(ep) {
					s.addStock(nvPtr.ID, loc, row.Qty, "in", "IMPORT", "Imported product stock", nvPtr.Cost, u.Name)
					stockAdded += row.Qty
				}
				updated++
				continue
			}
			// 3. Brand new Product
			np := Product{
				ID: s.nextID("product"), Name: nm, Category: strings.TrimSpace(row.Category), Kind: kind,
				WarrantyMonths: max(0, row.WarrantyMonths), Active: true,
				DigitalLink: strings.TrimSpace(row.DigitalLink),
				Variants:    []Variant{nv},
			}
			s.D.Products = append(s.D.Products, np)
			ep := &s.D.Products[len(s.D.Products)-1]
			prodNameIdx[strings.ToLower(nm)] = ep
			skuIdx[strings.ToLower(sku)] = ep
			skuVar[strings.ToLower(sku)] = &ep.Variants[0]
			if row.Qty > 0 && s.tracked(ep) {
				s.addStock(nv.ID, loc, row.Qty, "in", "IMPORT", "Imported product stock", nv.Cost, u.Name)
				stockAdded += row.Qty
			}
			created++
		}
		s.reindex()
		return nil
	})
	if err != nil {
		return nil, err
	}
	return map[string]any{"created": created, "updated": updated, "stockAdded": stockAdded, "errors": errs}, nil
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
	PromoID    int         `json:"promoId"`
	ManualDisc float64     `json:"manualDisc"`
	PointsUsed float64     `json:"pointsUsed"`
	Shipping   float64     `json:"shipping"`
	PayMethod  string      `json:"payMethod"`
	Paid       float64     `json:"paid"`
	Status     string      `json:"status"`
	CourierID  int         `json:"courierId"`
	Waybill    string      `json:"waybill"`
	CourierFee float64     `json:"courierFee"`
	Notes      string      `json:"notes"`
	Force      bool        `json:"force"`
	InboxID    int         `json:"inboxId"`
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
	o.PromoID = in.PromoID
	if in.PromoID != 0 && !s.D.Settings.PromoActive && (old == nil || old.PromoID != in.PromoID) {
		return nil, nil, bad("Activate Promotion mode before applying a promotion discount")
	}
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
		dlink := firstNonEmpty(l.DigitalLink, ref.V.DigitalLink, ref.P.DigitalLink)
		dnote := firstNonEmpty(l.DigitalNote, ref.P.DigitalNote)
		o.Lines = append(o.Lines, OrderLine{VariantID: l.VariantID, Name: ref.P.Name, SKU: ref.V.SKU, Attrs: ref.V.Attrs, Kind: ref.P.Kind, DigitalLink: dlink, DigitalNote: dnote, Qty: l.Qty, Price: l.Price, Discount: l.Discount, Cost: s.unitCost(l.VariantID), Warranty: w})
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
			if in.InboxID != 0 {
				for i := range s.D.SocialInbox {
					if s.D.SocialInbox[i].ID == in.InboxID {
						s.D.SocialInbox[i].Status = "converted"
						s.D.SocialInbox[i].OrderID = result.ID
						s.D.SocialInbox[i].OrderNo = result.No
						break
					}
				}
			}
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
		if in.Kind != "exchange" && in.Kind != "refund" {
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
		if len(in.Lines) == 0 && in.Kind != "refund" {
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
		if full && in.Kind != "exchange" {
			o.Status = "returned"
			o.History = append(o.History, History{At: nowStr(), Status: "returned", Note: in.No, By: u.Name})
		} else {
			o.History = append(o.History, History{At: nowStr(), Status: o.Status, Note: "Return " + in.No, By: u.Name})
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

// ---------- promotions & social ----------

func (a *App) togglePromotion(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct {
		Active bool   `json:"active"`
		Title  string `json:"title"`
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	a.st.D.Settings.PromoActive = in.Active
	if strings.TrimSpace(in.Title) != "" {
		a.st.D.Settings.PromoTitle = strings.TrimSpace(in.Title)
	}
	return map[string]any{"promoActive": a.st.D.Settings.PromoActive, "promoTitle": a.st.D.Settings.PromoTitle}, nil
}

func (a *App) savePromotion(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	s := a.st
	if !s.D.Settings.PromoActive {
		return nil, bad("Activate Promotion first before adding or editing promotion discounts")
	}
	var in Promotion
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return nil, bad("Enter a promotion discount name")
	}
	if in.Type != "fixed" {
		in.Type = "percent"
	}
	if in.Value <= 0 || (in.Type == "percent" && in.Value > 100) {
		return nil, bad("Check the discount value")
	}
	in.Channel = strings.TrimSpace(in.Channel)
	in.Category = strings.TrimSpace(in.Category)
	if in.ID == 0 {
		in.ID = s.nextID("promo")
	}
	upsertByID(&s.D.Promotions, in.ID, func(x *Promotion) int { return x.ID }, in)
	return map[string]any{"id": in.ID}, nil
}

func (a *App) deletePromotion(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	removeByID(&a.st.D.Promotions, in.ID, func(x *Promotion) int { return x.ID })
	return nil, nil
}

func (a *App) socialTest(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in socialEvent
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if strings.TrimSpace(in.Message) == "" && len(in.Items) == 0 {
		return nil, bad("Enter a sample message to test")
	}
	in.ExternalID = fmt.Sprintf("test-%d", time.Now().UnixNano())
	ci, ao, err := a.ingestSocialEvents([]socialEvent{in})
	if err != nil {
		return nil, err
	}
	return map[string]any{"inbox": ci, "orders": ao}, nil
}

func (a *App) socialSync(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	ci, ao, errs := a.syncSocialNow()
	return map[string]any{"inbox": ci, "orders": ao, "errors": errs}, nil
}

func (a *App) socialStatus(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct {
		ID     int    `json:"id"`
		Status string `json:"status"`
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	for i := range a.st.D.SocialInbox {
		if a.st.D.SocialInbox[i].ID == in.ID {
			if in.Status == "new" || in.Status == "ignored" || in.Status == "converted" {
				a.st.D.SocialInbox[i].Status = in.Status
			}
			return nil, nil
		}
	}
	return nil, bad("Inbox item not found")
}

func (a *App) socialDelete(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ ID int }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	removeByID(&a.st.D.SocialInbox, in.ID, func(x *SocialInboxItem) int { return x.ID })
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
	switch in.LabelSize {
	case "A5", "A6", "4x6", "100x150", "100x100", "100x70", "80x50", "58x40", "50x25":
	default:
		in.LabelSize = "A6"
	}
	if in.DefaultLang != "si" && in.DefaultLang != "ta" {
		in.DefaultLang = "en"
	}
	switch in.Theme {
	case "default", "dark", "light", "christmas", "newyear":
	default:
		in.Theme = "default"
	}
	in.PromoTitle = strings.TrimSpace(in.PromoTitle)
	if in.Social.WebhookSecret == "" {
		in.Social.WebhookSecret = s.D.Settings.Social.WebhookSecret
	}
	if in.Social.VerifyToken == "" {
		in.Social.VerifyToken = s.D.Settings.Social.VerifyToken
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
		ID          int
		Name        string
		Login       string
		Role        string
		Password    string
		Active      bool
		CustomPerms bool
		Perms       map[string]bool
	}
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	in.Login = strings.TrimSpace(in.Login)
	if in.Login == "" || strings.TrimSpace(in.Name) == "" {
		return nil, bad("Name and username are required")
	}
	if in.Role != "admin" && in.Role != "warehouse" && in.Role != "accounts" {
		in.Role = "sales"
	}
	cleanPerms := map[string]bool{}
	if in.Role != "admin" && in.CustomPerms {
		for _, k := range allPermKeys {
			cleanPerms[k] = in.Perms[k]
		}
	} else {
		in.CustomPerms = false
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
		s.D.Users = append(s.D.Users, User{ID: s.nextID("user"), Name: strings.TrimSpace(in.Name), Login: in.Login, Role: in.Role, CustomPerms: in.CustomPerms, Perms: cleanPerms, Salt: salt, Hash: hashPw(in.Password, salt), Active: true, Lang: s.D.Settings.DefaultLang, Created: nowStr()})
		return nil, nil
	}
	target.Name, target.Login, target.Role, target.Active = strings.TrimSpace(in.Name), in.Login, in.Role, in.Active
	target.CustomPerms, target.Perms = in.CustomPerms, cleanPerms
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
	name := "manual-" + time.Now().Format("2006-01-02_150405") + ".json"
	b, err := json.Marshal(&s.D)
	if err != nil {
		return nil, err
	}
	if err := os.WriteFile(filepath.Join(dir, name), b, 0o644); err != nil {
		return nil, err
	}
	return map[string]string{"name": name}, nil
}

func (a *App) listBackups(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	dir := filepath.Join(a.st.dir, "backups")
	es, _ := os.ReadDir(dir)
	out := []map[string]any{}
	for _, e := range es {
		if strings.HasSuffix(e.Name(), ".json") {
			info, _ := e.Info()
			out = append(out, map[string]any{"name": e.Name(), "size": info.Size(), "time": info.ModTime().Format("2006-01-02 15:04")})
		}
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

var _ = http.StatusOK
