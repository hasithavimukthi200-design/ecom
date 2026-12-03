package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
)

// ---------- data model ----------

type Settings struct {
	BusinessName   string             `json:"businessName"`
	Address        string             `json:"address"`
	Phone          string             `json:"phone"`
	Email          string             `json:"email"`
	VatNo          string             `json:"vatNo"`
	Logo           string             `json:"logo"` // data URL
	Currency       string             `json:"currency"`
	VatEnabled     bool               `json:"vatEnabled"`
	VatRate        float64            `json:"vatRate"`
	VatInclusive   bool               `json:"vatInclusive"`
	InvTitle       string             `json:"invTitle"`
	InvFooter      string             `json:"invFooter"`
	ThermalWidth   int                `json:"thermalWidth"` // 58 / 80
	LabelSize      string             `json:"labelSize"`    // A6 / A5
	DefaultLang    string             `json:"defaultLang"`
	WarrantyMonths int                `json:"warrantyMonths"` // default for new products
	AllowNegative  bool               `json:"allowNegative"`
	LoyaltyEarnPer float64            `json:"loyaltyEarnPer"` // Rs spent per 1 point (0 = off)
	LoyaltyValue   float64            `json:"loyaltyValue"`   // Rs value of 1 point
	OrderPrefix    string             `json:"orderPrefix"`
	Theme          string             `json:"theme"`
	PromoActive    bool               `json:"promoActive"`
	PromoTitle     string             `json:"promoTitle"`
	Social         SocialConfig       `json:"social"`
	Channels       []Channel          `json:"channels"`
	WaConfirm      string             `json:"waConfirm"`
	WaPacked       string             `json:"waPacked"`
	WaShipped      string             `json:"waShipped"`
	WaDelivered    string             `json:"waDelivered"`
	WaDigital      string             `json:"waDigital"`
	WaConfirmSi    string             `json:"waConfirmSi"`
	WaPackedSi     string             `json:"waPackedSi"`
	WaShippedSi    string             `json:"waShippedSi"`
	WaDeliveredSi  string             `json:"waDeliveredSi"`
	WaDigitalSi    string             `json:"waDigitalSi"`
	WaConfirmTa    string             `json:"waConfirmTa"`
	WaPackedTa     string             `json:"waPackedTa"`
	WaShippedTa    string             `json:"waShippedTa"`
	WaDeliveredTa  string             `json:"waDeliveredTa"`
	WaDigitalTa    string             `json:"waDigitalTa"`
	Statuses       map[string]string  `json:"-"`
	ExpenseCats    []string           `json:"expenseCats"`
	OpeningCash    float64            `json:"openingCash"`
	OpeningBank    float64            `json:"openingBank"`
	Extra          map[string]float64 `json:"extra,omitempty"`
}

type Channel struct {
	Key        string  `json:"key"`
	Name       string  `json:"name"`
	Commission float64 `json:"commission"` // % of order total
	FixedFee   float64 `json:"fixedFee"`   // per order
}

type Location struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
	Type string `json:"type"` // warehouse / shop
}

type Variant struct {
	ID          int     `json:"id"`
	SKU         string  `json:"sku"`
	Barcode     string  `json:"barcode"`
	Attrs       string  `json:"attrs"` // e.g. "Red / M"
	Price       float64 `json:"price"`
	Cost        float64 `json:"cost"`
	Reorder     int     `json:"reorder"`
	DigitalLink string  `json:"digitalLink"`
}

type BundleItem struct {
	VariantID int `json:"variantId"`
	Qty       int `json:"qty"`
}

type Product struct {
	ID             int          `json:"id"`
	Name           string       `json:"name"`
	Category       string       `json:"category"`
	Kind           string       `json:"kind"` // physical / digital / service
	Unit           string       `json:"unit"`
	WarrantyMonths int          `json:"warrantyMonths"`
	Active         bool         `json:"active"`
	IsBundle       bool         `json:"isBundle"`
	Bundle         []BundleItem `json:"bundle"`
	Variants       []Variant    `json:"variants"`
	Image          string       `json:"image"`
	DigitalLink    string       `json:"digitalLink"`
	DigitalNote    string       `json:"digitalNote"`
	Notes          string       `json:"notes"`
}

type Customer struct {
	ID          int     `json:"id"`
	Name        string  `json:"name"`
	Phone       string  `json:"phone"`
	Phone2      string  `json:"phone2"`
	Email       string  `json:"email"`
	Address     string  `json:"address"`
	City        string  `json:"city"`
	Notes       string  `json:"notes"`
	Blacklisted bool    `json:"blacklisted"`
	BlackReason string  `json:"blackReason"`
	Points      float64 `json:"points"`
	Created     string  `json:"created"`
}

type Supplier struct {
	ID        int     `json:"id"`
	Code      string  `json:"code"`
	Name      string  `json:"name"`
	Contact   string  `json:"contact"`
	Phone     string  `json:"phone"`
	Email     string  `json:"email"`
	Address   string  `json:"address"`
	VatNo     string  `json:"vatNo"`
	TermsDays int     `json:"termsDays"` // credit period
	Bank      string  `json:"bank"`
	Opening   float64 `json:"opening"` // opening payable balance
	Inactive  bool    `json:"inactive"`
	Notes     string  `json:"notes"`
}

type Courier struct {
	ID     int     `json:"id"`
	Name   string  `json:"name"`
	Kind   string  `json:"kind"` // courier / rider
	Phone  string  `json:"phone"`
	Fee    float64 `json:"fee"`    // default fee per parcel
	CodPct float64 `json:"codPct"` // COD handling % of COD amount
	Active bool    `json:"active"`
	Notes  string  `json:"notes"`
}

type DiscountCode struct {
	ID       int     `json:"id"`
	Code     string  `json:"code"`
	Type     string  `json:"type"` // percent / fixed
	Value    float64 `json:"value"`
	MinTotal float64 `json:"minTotal"`
	MaxUses  int     `json:"maxUses"`
	Used     int     `json:"used"`
	Expiry   string  `json:"expiry"`
	Active   bool    `json:"active"`
}

type Promotion struct {
	ID        int     `json:"id"`
	Name      string  `json:"name"`
	Type      string  `json:"type"` // percent / fixed
	Value     float64 `json:"value"`
	MinTotal  float64 `json:"minTotal"`
	Channel   string  `json:"channel"`  // optional filter
	Category  string  `json:"category"` // optional product category filter
	StartDate string  `json:"startDate"`
	EndDate   string  `json:"endDate"`
	Active    bool    `json:"active"`
}

type SocialConfig struct {
	WebhookSecret  string `json:"webhookSecret"`
	VerifyToken    string `json:"verifyToken"`
	AutoCreate     bool   `json:"autoCreate"`
	DefaultLocID   int    `json:"defaultLocId"`
	BridgeURL      string `json:"bridgeUrl"`
	BridgeToken    string `json:"bridgeToken"`
	BridgeAutoSync bool   `json:"bridgeAutoSync"`
	FBPageURL      string `json:"fbPageUrl"`
	FBPageID       string `json:"fbPageId"`
	FBToken        string `json:"fbToken"`
	WAPhone        string `json:"waPhone"`
	WAPhoneID      string `json:"waPhoneId"`
	WAToken        string `json:"waToken"`
	IGHandle       string `json:"igHandle"`
	IGUserID       string `json:"igUserId"`
	IGToken        string `json:"igToken"`
	WebStoreURL    string `json:"webStoreUrl"`
}

type InboxLine struct {
	VariantID int     `json:"variantId"`
	SKU       string  `json:"sku"`
	Name      string  `json:"name"`
	Qty       int     `json:"qty"`
	Price     float64 `json:"price"`
}

type SocialInboxItem struct {
	ID           int         `json:"id"`
	ExternalID   string      `json:"externalId"`
	At           string      `json:"at"`
	Date         string      `json:"date"`
	Channel      string      `json:"channel"` // facebook / whatsapp / instagram / website / other
	SenderName   string      `json:"senderName"`
	SenderHandle string      `json:"senderHandle"`
	Phone        string      `json:"phone"`
	Address      string      `json:"address"`
	City         string      `json:"city"`
	PayMethod    string      `json:"payMethod"`
	Message      string      `json:"message"`
	Lines        []InboxLine `json:"lines"`
	Subtotal     float64     `json:"subtotal"`
	Status       string      `json:"status"` // new / auto_order / converted / ignored
	OrderID      int         `json:"orderId"`
	OrderNo      string      `json:"orderNo"`
	Note         string      `json:"note"`
}

type OrderLine struct {
	VariantID   int     `json:"variantId"`
	Name        string  `json:"name"`
	SKU         string  `json:"sku"`
	Attrs       string  `json:"attrs"`
	Kind        string  `json:"kind"` // physical / digital / service
	DigitalLink string  `json:"digitalLink"`
	DigitalNote string  `json:"digitalNote"`
	Qty         int     `json:"qty"`
	Price       float64 `json:"price"`
	Discount    float64 `json:"discount"` // line discount amount
	Cost        float64 `json:"cost"`     // unit cost snapshot
	Warranty    int     `json:"warranty"` // months
}

type Payment struct {
	Date   string  `json:"date"`
	Amount float64 `json:"amount"`
	Method string  `json:"method"`
	Note   string  `json:"note"`
	By     string  `json:"by"`
}

type History struct {
	At     string `json:"at"`
	Status string `json:"status"`
	Note   string `json:"note"`
	By     string `json:"by"`
}

type Order struct {
	ID            int         `json:"id"`
	No            string      `json:"no"`
	Date          string      `json:"date"`
	Created       string      `json:"created"`
	Channel       string      `json:"channel"`
	ChannelRef    string      `json:"channelRef"`
	CustomerID    int         `json:"customerId"`
	CName         string      `json:"cName"`
	CPhone        string      `json:"cPhone"`
	CAddress      string      `json:"cAddress"`
	CCity         string      `json:"cCity"`
	LocID         int         `json:"locId"`
	Lines         []OrderLine `json:"lines"`
	Subtotal      float64     `json:"subtotal"`
	CodeDisc      float64     `json:"codeDisc"`
	Code          string      `json:"code"`
	PromoID       int         `json:"promoId"`
	PromoName     string      `json:"promoName"`
	PromoDisc     float64     `json:"promoDisc"`
	ManualDisc    float64     `json:"manualDisc"`
	PointsUsed    float64     `json:"pointsUsed"`
	PointsValue   float64     `json:"pointsValue"`
	Vat           float64     `json:"vat"`
	Shipping      float64     `json:"shipping"` // charged to customer
	Total         float64     `json:"total"`
	PayMethod     string      `json:"payMethod"` // cash/card/bank/online/cod/credit
	Payments      []Payment   `json:"payments"`
	Paid          float64     `json:"paid"`
	Status        string      `json:"status"`
	CourierID     int         `json:"courierId"`
	Waybill       string      `json:"waybill"`
	CourierFee    float64     `json:"courierFee"` // what we pay the courier
	CodAmount     float64     `json:"codAmount"`
	CodStatus     string      `json:"codStatus"` // "", pending, remitted
	Commission    float64     `json:"commission"`
	Notes         string      `json:"notes"`
	History       []History   `json:"history"`
	By            string      `json:"by"`
	PointsGiven   float64     `json:"pointsGiven"`
	ReturnedValue float64     `json:"returnedValue"`
	Cancelled     bool        `json:"cancelled"`
	CancelReason  string      `json:"cancelReason"`
}

type RetLine struct {
	VariantID int    `json:"variantId"`
	Name      string `json:"name"`
	Qty       int    `json:"qty"`
	Reason    string `json:"reason"`
	Restock   bool   `json:"restock"`
}

type Return struct {
	ID           int       `json:"id"`
	No           string    `json:"no"`
	Date         string    `json:"date"`
	OrderID      int       `json:"orderId"`
	OrderNo      string    `json:"orderNo"`
	Kind         string    `json:"kind"` // return / exchange / refund
	Lines        []RetLine `json:"lines"`
	Refund       float64   `json:"refund"`
	RefundMethod string    `json:"refundMethod"`
	Note         string    `json:"note"`
	By           string    `json:"by"`
}

type Remit struct {
	ID        int     `json:"id"`
	Date      string  `json:"date"`
	CourierID int     `json:"courierId"`
	OrderIDs  []int   `json:"orderIds"`
	CodTotal  float64 `json:"codTotal"`
	Fees      float64 `json:"fees"`
	Received  float64 `json:"received"`
	Note      string  `json:"note"`
	By        string  `json:"by"`
}

type Ad struct {
	ID       int     `json:"id"`
	Date     string  `json:"date"`
	Channel  string  `json:"channel"`
	Campaign string  `json:"campaign"`
	Amount   float64 `json:"amount"`
	Note     string  `json:"note"`
}

type Move struct {
	ID        int     `json:"id"`
	At        string  `json:"at"`
	VariantID int     `json:"variantId"`
	LocID     int     `json:"locId"`
	Qty       int     `json:"qty"`
	Type      string  `json:"type"` // in/out/adjust/transfer/sale/return/cancel
	Ref       string  `json:"ref"`
	Note      string  `json:"note"`
	Cost      float64 `json:"cost"`
	By        string  `json:"by"`
}

type PurchaseLine struct {
	VariantID int     `json:"variantId"`
	Qty       int     `json:"qty"`
	Cost      float64 `json:"cost"`
	Price     float64 `json:"price"` // optional new selling price (0 = keep)
}

type Purchase struct {
	ID         int            `json:"id"`
	No         string         `json:"no"`
	Date       string         `json:"date"`
	SupplierID int            `json:"supplierId"`
	LocID      int            `json:"locId"`
	Lines      []PurchaseLine `json:"lines"`
	Total      float64        `json:"total"`
	Note       string         `json:"note"`
	By         string         `json:"by"`
	POID       int            `json:"poId"`
	InvNo      string         `json:"invNo"`
	DueDate    string         `json:"dueDate"`
	Voided     bool           `json:"voided"`
}

type User struct {
	ID          int             `json:"id"`
	Name        string          `json:"name"`
	Login       string          `json:"login"`
	Role        string          `json:"role"` // admin / sales / warehouse / accounts
	CustomPerms bool            `json:"customPerms,omitempty"`
	Perms       map[string]bool `json:"perms,omitempty"`
	Salt        string          `json:"salt"`
	Hash        string          `json:"hash"`
	Active      bool            `json:"active"`
	Lang        string          `json:"lang"`
	Created     string          `json:"created"`
}

type Data struct {
	Version   int               `json:"version"`
	Settings  Settings          `json:"settings"`
	Seq       map[string]int    `json:"seq"`
	Locations []Location        `json:"locations"`
	Products  []Product         `json:"products"`
	Stock     map[string]int    `json:"stock"` // "variantId:locId"
	Customers []Customer        `json:"customers"`
	Suppliers []Supplier        `json:"suppliers"`
	Couriers  []Courier         `json:"couriers"`
	Codes       []DiscountCode    `json:"codes"`
	Promotions  []Promotion       `json:"promotions"`
	SocialInbox []SocialInboxItem `json:"socialInbox"`
	Orders      []Order           `json:"orders"`
	Returns   []Return          `json:"returns"`
	Remits    []Remit           `json:"remits"`
	Ads       []Ad              `json:"ads"`
	Moves     []Move            `json:"moves"`
	Purchases []Purchase        `json:"purchases"`
	Users     []User            `json:"users"`
	POs       []PurchaseOrder   `json:"pos"`
	SupPays   []SupplierPayment `json:"supPays"`
	PReturns  []PurchaseReturn  `json:"pReturns"`
	Expenses  []Expense         `json:"expenses"`
	Takes     []StockTake       `json:"takes"`
	Audit     []AuditEntry      `json:"audit"`
}

type vref struct {
	P *Product
	V *Variant
}

type Store struct {
	mu      sync.Mutex
	D       Data
	dir     string
	vidx    map[int]vref
	dirtyCh chan struct{}
	j       *journal
}

func defaultSettings() Settings {
	return Settings{
		BusinessName: "My Online Store", Currency: "Rs.", VatRate: 18, InvTitle: "INVOICE",
		ThermalWidth: 80, LabelSize: "A6", DefaultLang: "en", WarrantyMonths: 0,
		OrderPrefix: "ORD-", Theme: "default", PromoActive: false, PromoTitle: "",
		LoyaltyEarnPer: 0, LoyaltyValue: 1,
		InvFooter:   "Thank you for your order!",
		ExpenseCats: []string{"Rent", "Salaries", "Utilities", "Packaging", "Transport", "Software / Internet", "Repairs", "Taxes & fees", "Other"},
		Channels: []Channel{
			{"website", "Website", 0, 0}, {"facebook", "Facebook", 0, 0}, {"instagram", "Instagram", 0, 0},
			{"whatsapp", "WhatsApp", 0, 0}, {"daraz", "Daraz", 8, 0}, {"shop", "Shop / Walk-in", 0, 0}, {"other", "Other", 0, 0},
		},
		WaConfirm:     "Hello {name}, your order {order} is confirmed. Total: {total}. Thank you for shopping with {business}!",
		WaPacked:      "Hello {name}, your order {order} is packed and ready for dispatch from {business}!",
		WaShipped:     "Hello {name}, your order {order} has been shipped via {courier}. Tracking/Waybill: {waybill}. {cod}",
		WaDelivered:   "Hello {name}, your order {order} has been delivered! Thank you for shopping with {business}. We look forward to serving you again!",
		WaDigital:     "Hello {name}, thank you for purchasing from {business}! Here are your digital download/access links for order {order}:\n\n{links}\n\nThank you!",
		WaConfirmSi:   "ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} තහවුරු කළා. මුළු මුදල {total}. {business} වෙතින් ගත්තාට ස්තූතියි!",
		WaPackedSi:    "ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} ඇසුරුම් කර යැවීමට සූදානම් කර ඇත. ({business})",
		WaShippedSi:   "ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} {courier} මගින් යවා ඇත. Waybill: {waybill}. {cod}",
		WaDeliveredSi: "ආයුබෝවන් {name}, ඔබගේ ඇණවුම {order} සාර්ථකව භාර දෙන ලදී! {business} වෙතින් මිලදී ගත්තාට ස්තූතියි!",
		WaDigitalSi:   "ආයුබෝවන් {name}, {business} වෙතින් මිලදී ගත්තාට ස්තූතියි! ඔබගේ ඇණවුම ({order}) සඳහා Digital Product සබැඳි (Links) පහතින් ලබාගන්න:\n\n{links}\n\nස්තූතියි!",
		WaConfirmTa:   "வணக்கம் {name}, உங்கள் ஆர்டர் {order} உறுதி செய்யப்பட்டது. மொத்த தொகை: {total}. {business} மூலம் வாங்கியதற்கு நன்றி!",
		WaPackedTa:    "வணக்கம் {name}, உங்கள் ஆர்டர் {order} பேக் செய்யப்பட்டு அனுப்ப தயாராக உள்ளது! ({business})",
		WaShippedTa:   "வணக்கம் {name}, உங்கள் ஆர்டர் {order} {courier} மூலம் அனுப்பப்பட்டது. Tracking/Waybill: {waybill}. {cod}",
		WaDeliveredTa: "வணக்கம் {name}, உங்கள் ஆர்டர் {order} வெற்றிகரமாக டெலிவரி செய்யப்பட்டது! {business} உடன் வாங்கியதற்கு நன்றி!",
		WaDigitalTa:   "வணக்கம் {name}, {business} மூலம் வாங்கியதற்கு நன்றி! உங்கள் ஆர்டர் ({order}) க்கான டிஜிட்டல் இணைப்புகள் (Links):\n\n{links}\n\nநன்றி!",
	}
}

func NewStore(dir string) (*Store, error) {
	s := &Store{dir: dir, dirtyCh: make(chan struct{}, 1)}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	b, err := os.ReadFile(filepath.Join(dir, "data.json"))
	if err == nil {
		if err := json.Unmarshal(b, &s.D); err != nil {
			// try the safety copy
			b2, err2 := os.ReadFile(filepath.Join(dir, "data.json.bak"))
			if err2 != nil || json.Unmarshal(b2, &s.D) != nil {
				return nil, fmt.Errorf("data.json is damaged: %v", err)
			}
		}
	} else if os.IsNotExist(err) {
		s.D = Data{Version: 1, Settings: defaultSettings(), Seq: map[string]int{},
			Locations: []Location{{ID: 1, Name: "Main Warehouse", Type: "warehouse"}}, Stock: map[string]int{}}
		s.D.Seq["loc"] = 1
	} else {
		return nil, err
	}
	if s.D.Seq == nil {
		s.D.Seq = map[string]int{}
	}
	if s.D.Stock == nil {
		s.D.Stock = map[string]int{}
	}
	if s.D.Settings.Theme == "" {
		s.D.Settings.Theme = "default"
	}
	def := defaultSettings()
	if s.D.Settings.WaPacked == "" {
		s.D.Settings.WaPacked = def.WaPacked
	}
	if s.D.Settings.WaDelivered == "" {
		s.D.Settings.WaDelivered = def.WaDelivered
	}
	if s.D.Settings.WaDigital == "" {
		s.D.Settings.WaDigital = def.WaDigital
	}
	if s.D.Settings.WaPackedSi == "" {
		s.D.Settings.WaPackedSi = def.WaPackedSi
	}
	if s.D.Settings.WaDeliveredSi == "" {
		s.D.Settings.WaDeliveredSi = def.WaDeliveredSi
	}
	if s.D.Settings.WaDigitalSi == "" {
		s.D.Settings.WaDigitalSi = def.WaDigitalSi
	}
	if s.D.Settings.WaConfirmTa == "" {
		s.D.Settings.WaConfirmTa = def.WaConfirmTa
	}
	if s.D.Settings.WaPackedTa == "" {
		s.D.Settings.WaPackedTa = def.WaPackedTa
	}
	if s.D.Settings.WaShippedTa == "" {
		s.D.Settings.WaShippedTa = def.WaShippedTa
	}
	if s.D.Settings.WaDeliveredTa == "" {
		s.D.Settings.WaDeliveredTa = def.WaDeliveredTa
	}
	if s.D.Settings.WaDigitalTa == "" {
		s.D.Settings.WaDigitalTa = def.WaDigitalTa
	}
	if s.D.Settings.Social.WebhookSecret == "" {
		s.D.Settings.Social.WebhookSecret = randHex(16)
	}
	if s.D.Settings.Social.VerifyToken == "" {
		s.D.Settings.Social.VerifyToken = randHex(12)
	}
	s.reindex()
	return s, nil
}

func (s *Store) reindex() {
	s.vidx = map[int]vref{}
	for i := range s.D.Products {
		p := &s.D.Products[i]
		for j := range p.Variants {
			s.vidx[p.Variants[j].ID] = vref{p, &p.Variants[j]}
		}
	}
}

func (s *Store) nextID(k string) int { s.D.Seq[k]++; return s.D.Seq[k] }

func (s *Store) number(kind, prefix string) string {
	return fmt.Sprintf("%s%06d", prefix, s.nextID(kind))
}

func (s *Store) markDirty() {
	select {
	case s.dirtyCh <- struct{}{}:
	default:
	}
}

// save writes data.json atomically (with a .bak of the previous copy).
func (s *Store) saveLocked() error {
	b, err := json.Marshal(&s.D)
	if err != nil {
		return err
	}
	p := filepath.Join(s.dir, "data.json")
	if old, err := os.ReadFile(p); err == nil && len(old) > 0 {
		_ = os.WriteFile(p+".bak", old, 0o644)
	}
	tmp := p + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, p)
}

func today() string  { return time.Now().Format("2006-01-02") }
func nowStr() string { return time.Now().Format("2006-01-02 15:04") }

func (s *Store) stockKey(v, l int) string { return fmt.Sprintf("%d:%d", v, l) }
func (s *Store) stockAt(v, l int) int     { return s.D.Stock[s.stockKey(v, l)] }
func (s *Store) stockTotal(v int) int {
	t := 0
	for _, l := range s.D.Locations {
		t += s.stockAt(v, l.ID)
	}
	return t
}

func (s *Store) addStock(v, l, q int, typ, ref, note string, cost float64, by string) {
	k := s.stockKey(v, l)
	if s.j != nil {
		if _, seen := s.j.stock[k]; !seen {
			old, ok := s.D.Stock[k]
			s.j.stock[k] = stockOld{old, ok}
		}
	}
	s.D.Stock[k] += q
	s.D.Moves = append(s.D.Moves, Move{ID: s.nextID("move"), At: nowStr(), VariantID: v, LocID: l, Qty: q, Type: typ, Ref: ref, Note: note, Cost: cost, By: by})
}

func (s *Store) tracked(p *Product) bool { return p.Kind == "physical" && !p.IsBundle }

// components expands a line into (variantId, qty, cost) of real stock items.
type comp struct {
	V    int
	Qty  int
	Cost float64
}

func (s *Store) components(variantID, qty int) []comp {
	r, ok := s.vidx[variantID]
	if !ok {
		return nil
	}
	if r.P.IsBundle {
		var out []comp
		for _, b := range r.P.Bundle {
			out = append(out, s.components(b.VariantID, b.Qty*qty)...)
		}
		return out
	}
	if !s.tracked(r.P) {
		return nil
	}
	return []comp{{variantID, qty, r.V.Cost}}
}

func (s *Store) unitCost(variantID int) float64 {
	r, ok := s.vidx[variantID]
	if !ok {
		return 0
	}
	if r.P.IsBundle {
		c := 0.0
		for _, b := range r.P.Bundle {
			c += s.unitCost(b.VariantID) * float64(b.Qty)
		}
		return c
	}
	return r.V.Cost
}

// availability of a variant at a location (bundles: limited by components)
func (s *Store) available(variantID, loc int) int {
	r, ok := s.vidx[variantID]
	if !ok {
		return 0
	}
	if r.P.IsBundle {
		min := -1
		for _, b := range r.P.Bundle {
			if b.Qty <= 0 {
				continue
			}
			a := s.available(b.VariantID, loc) / b.Qty
			if min < 0 || a < min {
				min = a
			}
		}
		if min < 0 {
			return 0
		}
		return min
	}
	if !s.tracked(r.P) {
		return 1 << 20
	}
	return s.stockAt(variantID, loc)
}

func round2(f float64) float64 {
	if f < 0 {
		return -float64(int64(-f*100+0.5)) / 100
	}
	return float64(int64(f*100+0.5)) / 100
}

func (s *Store) channelOf(key string) Channel {
	for _, c := range s.D.Settings.Channels {
		if c.Key == key {
			return c
		}
	}
	return Channel{Key: key, Name: key}
}

var errMsg = func(format string, a ...any) error { return errors.New(fmt.Sprintf(format, a...)) }

// compute fills the money fields of an order from its lines.
func (s *Store) compute(o *Order) error {
	st := &s.D.Settings
	sub := 0.0
	for i := range o.Lines {
		l := &o.Lines[i]
		if l.Qty <= 0 {
			return errMsg("Quantity must be at least 1 (%s)", l.Name)
		}
		if l.Price < 0 || l.Discount < 0 {
			return errMsg("Price/discount cannot be negative (%s)", l.Name)
		}
		sub += float64(l.Qty)*l.Price - l.Discount
	}
	sub = round2(sub)
	o.Subtotal = sub
	// discount code
	o.CodeDisc = 0
	if o.Code != "" {
		dc := s.findCode(o.Code)
		if dc == nil {
			return errMsg("Discount code %q not found", o.Code)
		}
		if err := s.codeValid(dc, sub, o.No); err != nil {
			return err
		}
		if dc.Type == "percent" {
			o.CodeDisc = round2(sub * dc.Value / 100)
		} else {
			o.CodeDisc = dc.Value
		}
		if o.CodeDisc > sub {
			o.CodeDisc = sub
		}
	}
	if o.ManualDisc < 0 {
		o.ManualDisc = 0
	}
	o.PromoDisc = 0
	if o.PromoID != 0 {
		pr := s.promoByID(o.PromoID)
		if pr == nil {
			return errMsg("Selected promotion no longer exists")
		}
		if o.PromoName == "" {
			o.PromoName = pr.Name
		}
		dval, perr := s.calcPromoDiscount(pr, o)
		if perr != nil {
			return perr
		}
		o.PromoName = pr.Name
		o.PromoDisc = dval
	} else {
		o.PromoName = ""
	}
	o.PointsValue = 0
	if o.PointsUsed > 0 {
		o.PointsValue = round2(o.PointsUsed * st.LoyaltyValue)
	}
	net := sub - o.CodeDisc - o.PromoDisc - o.ManualDisc - o.PointsValue
	if net < 0 {
		return errMsg("Discounts are more than the order value")
	}
	o.Vat = 0
	total := net
	if st.VatEnabled && st.VatRate > 0 {
		if st.VatInclusive {
			o.Vat = round2(net - net/(1+st.VatRate/100))
		} else {
			o.Vat = round2(net * st.VatRate / 100)
			total = net + o.Vat
		}
	}
	o.Total = round2(total + o.Shipping)
	ch := s.channelOf(o.Channel)
	o.Commission = round2(o.Total*ch.Commission/100 + ch.FixedFee)
	return nil
}

func (s *Store) findCode(code string) *DiscountCode {
	for i := range s.D.Codes {
		if strings.EqualFold(s.D.Codes[i].Code, code) {
			return &s.D.Codes[i]
		}
	}
	return nil
}

func (s *Store) promoByID(id int) *Promotion {
	for i := range s.D.Promotions {
		if s.D.Promotions[i].ID == id {
			return &s.D.Promotions[i]
		}
	}
	return nil
}

func (s *Store) calcPromoDiscount(pr *Promotion, o *Order) (float64, error) {
	if !pr.Active {
		return 0, errMsg("Promotion %q is switched off", pr.Name)
	}
	td := today()
	if pr.StartDate != "" && pr.StartDate > td {
		return 0, errMsg("Promotion %q has not started yet", pr.Name)
	}
	if pr.EndDate != "" && pr.EndDate < td {
		return 0, errMsg("Promotion %q has expired", pr.Name)
	}
	if pr.Channel != "" && !strings.EqualFold(pr.Channel, o.Channel) {
		return 0, errMsg("Promotion %q applies only to %s", pr.Name, pr.Channel)
	}
	if o.Subtotal < pr.MinTotal {
		return 0, errMsg("Promotion %q needs a minimum order of %.2f", pr.Name, pr.MinTotal)
	}
	elig := o.Subtotal
	if pr.Category != "" {
		elig = 0
		for _, l := range o.Lines {
			if r, ok := s.vidx[l.VariantID]; ok && strings.EqualFold(strings.TrimSpace(r.P.Category), strings.TrimSpace(pr.Category)) {
				elig += float64(l.Qty)*l.Price - l.Discount
			}
		}
		elig = round2(elig)
		if elig <= 0 {
			return 0, errMsg("No items in category %q match promotion %q", pr.Category, pr.Name)
		}
	}
	var disc float64
	if pr.Type == "percent" {
		disc = round2(elig * pr.Value / 100)
	} else {
		disc = pr.Value
	}
	if disc > elig {
		disc = elig
	}
	return round2(disc), nil
}

func (s *Store) codeValid(dc *DiscountCode, subtotal float64, orderNo string) error {
	if !dc.Active {
		return errMsg("Discount code %s is switched off", dc.Code)
	}
	if dc.Expiry != "" && dc.Expiry < today() {
		return errMsg("Discount code %s has expired", dc.Code)
	}
	if dc.MaxUses > 0 && dc.Used >= dc.MaxUses {
		// editing an order that already used it is fine
		used := false
		if orderNo != "" {
			for _, o := range s.D.Orders {
				if o.No == orderNo && strings.EqualFold(o.Code, dc.Code) && !o.Cancelled {
					used = true
				}
			}
		}
		if !used {
			return errMsg("Discount code %s has reached its use limit", dc.Code)
		}
	}
	if subtotal < dc.MinTotal {
		return errMsg("Discount code %s needs a minimum order of %.2f", dc.Code, dc.MinTotal)
	}
	return nil
}

// deduct stock for an order; returns error (and changes nothing) if short.
func (s *Store) deductOrder(o *Order, by string) error {
	need := map[int]int{}
	for _, l := range o.Lines {
		for _, c := range s.components(l.VariantID, l.Qty) {
			need[c.V] += c.Qty
		}
	}
	if !s.D.Settings.AllowNegative {
		for v, q := range need {
			if s.stockAt(v, o.LocID) < q {
				r := s.vidx[v]
				return errMsg("Not enough stock: %s %s (have %d at this location, need %d)", r.P.Name, r.V.Attrs, s.stockAt(v, o.LocID), q)
			}
		}
	}
	for v, q := range need {
		s.addStock(v, o.LocID, -q, "sale", o.No, "", s.vidx[v].V.Cost, by)
	}
	return nil
}

func (s *Store) restoreOrder(o *Order, typ, by string) {
	need := map[int]int{}
	for _, l := range o.Lines {
		for _, c := range s.components(l.VariantID, l.Qty) {
			need[c.V] += c.Qty
		}
	}
	for v, q := range need {
		s.addStock(v, o.LocID, q, typ, o.No, "", s.vidx[v].V.Cost, by)
	}
}

func (s *Store) orderByID(id int) *Order {
	for i := range s.D.Orders {
		if s.D.Orders[i].ID == id {
			return &s.D.Orders[i]
		}
	}
	return nil
}

func (s *Store) customerByID(id int) *Customer {
	for i := range s.D.Customers {
		if s.D.Customers[i].ID == id {
			return &s.D.Customers[i]
		}
	}
	return nil
}

func normPhone(p string) string {
	var b strings.Builder
	for _, r := range p {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	d := b.String()
	if strings.HasPrefix(d, "94") && len(d) >= 11 {
		d = "0" + d[2:]
	}
	if len(d) == 9 {
		d = "0" + d
	}
	return d
}

func (s *Store) customerByPhone(phone string) *Customer {
	n := normPhone(phone)
	if n == "" {
		return nil
	}
	for i := range s.D.Customers {
		if normPhone(s.D.Customers[i].Phone) == n || normPhone(s.D.Customers[i].Phone2) == n {
			return &s.D.Customers[i]
		}
	}
	return nil
}

func sortOrdersDesc(o []Order) {
	sort.SliceStable(o, func(i, j int) bool { return o[i].ID > o[j].ID })
}
