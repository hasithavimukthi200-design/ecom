package main

import (
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"
)

//go:embed web
var webFS embed.FS

const appName = "LUMIERE SOFT Ecom"
const appVersion = "1.0"

type Config struct {
	DataDir string `json:"dataDir"`
	LAN     bool   `json:"lan"`
	Port    int    `json:"port"`
}

type sess struct {
	UserID int
	Exp    time.Time
}

type App struct {
	st       *Store
	cfg      Config
	cfgPath  string
	sm       sync.Mutex
	sessions map[string]*sess
	srv      *http.Server
	quit     chan struct{}
}

// ---------- helpers ----------

type apiError struct {
	Code int
	Msg  string
}

func (e *apiError) Error() string { return e.Msg }
func bad(format string, a ...any) error {
	return &apiError{400, fmt.Sprintf(format, a...)}
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func dec(r *http.Request, v any) error {
	r.Body = http.MaxBytesReader(nil, r.Body, 30<<20)
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		return bad("Invalid request: %v", err)
	}
	return nil
}

func hashPw(pw, salt string) string {
	k, _ := pbkdf2.Key(sha256.New, pw, []byte(salt), 60000, 32)
	return hex.EncodeToString(k)
}

func randHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// ---------- handler wrapper ----------

type handler func(w http.ResponseWriter, r *http.Request, u *User) (any, error)

// roles: "" = any logged in, "admin" = admin only; mutate => save after
func (a *App) h(role string, mutate bool, fn handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := a.userFrom(r)
		if u == nil {
			writeJSON(w, 401, map[string]string{"error": "Please sign in"})
			return
		}
		if !userCan(u, role) {
			writeJSON(w, 403, map[string]string{"error": "You do not have permission to do this"})
			return
		}
		a.st.mu.Lock()
		defer a.st.mu.Unlock()
		// re-read the live user record
		uu := a.st.userByID(u.ID)
		if uu == nil || !uu.Active {
			writeJSON(w, 401, map[string]string{"error": "Please sign in"})
			return
		}
		res, err := fn(w, r, uu)
		if err != nil {
			var ae *apiError
			code := 400
			if errors.As(err, &ae) {
				code = ae.Code
			}
			writeJSON(w, code, map[string]string{"error": err.Error()})
			return
		}
		if mutate {
			a.st.D.Audit = append(a.st.D.Audit, AuditEntry{At: nowStr(), User: uu.Name, Action: strings.TrimPrefix(r.URL.Path, "/api/")})
			if n := len(a.st.D.Audit); n > 4000 {
				a.st.D.Audit = append([]AuditEntry(nil), a.st.D.Audit[n-3000:]...)
			}
			if err := a.st.saveLocked(); err != nil {
				log.Println("save failed:", err)
				writeJSON(w, 500, map[string]string{"error": "Could not save data: " + err.Error()})
				return
			}
			a.st.markDirty()
		}
		if _, raw := res.(rawDone); raw {
			return
		}
		if res == nil {
			res = map[string]bool{"ok": true}
		}
		writeJSON(w, 200, res)
	}
}

func (s *Store) userByID(id int) *User {
	for i := range s.D.Users {
		if s.D.Users[i].ID == id {
			return &s.D.Users[i]
		}
	}
	return nil
}

func (a *App) userFrom(r *http.Request) *User {
	c, err := r.Cookie("sid")
	if err != nil {
		return nil
	}
	a.sm.Lock()
	se := a.sessions[c.Value]
	if se != nil && time.Now().After(se.Exp) {
		delete(a.sessions, c.Value)
		se = nil
	}
	if se != nil {
		se.Exp = time.Now().Add(12 * time.Hour)
	}
	a.sm.Unlock()
	if se == nil {
		return nil
	}
	a.st.mu.Lock()
	defer a.st.mu.Unlock()
	u := a.st.userByID(se.UserID)
	if u == nil || !u.Active {
		return nil
	}
	cp := *u
	return &cp
}

// ---------- state ----------

func (a *App) state(u *User) map[string]any {
	s := a.st
	d := &s.D
	role := u.Role
	adm := role == "admin"
	seeCost := userCan(u, "cost")
	money := userCan(u, "money")
	buy := userCan(u, "buy")
	m := map[string]any{
		"me":        map[string]any{"id": u.ID, "name": u.Name, "login": u.Login, "role": u.Role, "lang": u.Lang, "perms": effectivePerms(u)},
		"settings":  d.Settings,
		"locations": d.Locations,
		"stock":     d.Stock,
		"customers": d.Customers,
		"couriers":    d.Couriers,
		"codes":       d.Codes,
		"promotions":  d.Promotions,
		"socialInbox": d.SocialInbox,
		"returns":     d.Returns,
		"takes":     d.Takes,
		"app":       map[string]any{"name": appName, "version": appVersion, "dataDir": s.dir, "lan": a.cfg.LAN, "port": a.cfg.Port, "urls": lanURLs(a.cfg.Port)},
	}
	if seeCost {
		m["products"] = d.Products
		m["orders"] = d.Orders
	} else {
		prods := make([]Product, len(d.Products))
		for i, p := range d.Products {
			p.Variants = append([]Variant(nil), p.Variants...)
			for j := range p.Variants {
				p.Variants[j].Cost = 0
			}
			prods[i] = p
		}
		m["products"] = prods
		ords := make([]Order, len(d.Orders))
		for i, o := range d.Orders {
			o.Lines = append([]OrderLine(nil), o.Lines...)
			for j := range o.Lines {
				o.Lines[j].Cost = 0
			}
			o.Commission = 0
			ords[i] = o
		}
		m["orders"] = ords
	}
	if buy {
		m["suppliers"] = d.Suppliers
		m["pos"] = d.POs
		m["purchases"] = d.Purchases
		m["pReturns"] = d.PReturns
		mv := d.Moves
		if len(mv) > 800 {
			mv = mv[len(mv)-800:]
		}
		m["moves"] = mv
	} else {
		m["suppliers"], m["pos"], m["purchases"], m["pReturns"], m["moves"] = []Supplier{}, []PurchaseOrder{}, []Purchase{}, []PurchaseReturn{}, []Move{}
	}
	if money {
		m["remits"], m["ads"], m["expenses"], m["supPays"] = d.Remits, d.Ads, d.Expenses, d.SupPays
	} else {
		m["remits"], m["ads"], m["expenses"], m["supPays"] = []Remit{}, []Ad{}, []Expense{}, []SupplierPayment{}
	}
	if adm {
		m["users"] = safeUsers(d.Users)
		au := d.Audit
		if len(au) > 400 {
			au = au[len(au)-400:]
		}
		m["audit"] = au
	} else {
		m["users"], m["audit"] = []any{}, []AuditEntry{}
	}
	return m
}

func safeUsers(us []User) []map[string]any {
	out := []map[string]any{}
	for _, u := range us {
		cp := u
		out = append(out, map[string]any{
			"id": u.ID, "name": u.Name, "login": u.Login, "role": u.Role,
			"active": u.Active, "lang": u.Lang, "customPerms": u.CustomPerms, "perms": effectivePerms(&cp),
		})
	}
	return out
}

func lanURLs(port int) []string {
	var out []string
	ifs, _ := net.InterfaceAddrs()
	for _, a := range ifs {
		if ipn, ok := a.(*net.IPNet); ok && !ipn.IP.IsLoopback() && ipn.IP.To4() != nil {
			out = append(out, fmt.Sprintf("http://%s:%d", ipn.IP, port))
		}
	}
	return out
}

// ---------- main ----------

func configDir() string {
	d, err := os.UserConfigDir()
	if err != nil || d == "" {
		d = "."
	}
	p := filepath.Join(d, "LumiereSoftEcom")
	_ = os.MkdirAll(p, 0o755)
	return p
}

func loadConfig() (Config, string) {
	cd := configDir()
	p := filepath.Join(cd, "config.json")
	cfg := Config{Port: 8766}
	if b, err := os.ReadFile(p); err == nil {
		_ = json.Unmarshal(b, &cfg)
	}
	if cfg.Port == 0 {
		cfg.Port = 8766
	}
	if env := os.Getenv("LSE_DATA"); env != "" {
		cfg.DataDir = env
	}
	if cfg.DataDir == "" {
		home, _ := os.UserHomeDir()
		if home == "" {
			home = "."
		}
		cfg.DataDir = filepath.Join(home, "Documents", "LumiereSoftEcom")
	}
	return cfg, p
}

func (a *App) saveConfig() {
	b, _ := json.MarshalIndent(a.cfg, "", "  ")
	_ = os.WriteFile(a.cfgPath, b, 0o644)
}

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func main() {
	cfg, cfgPath := loadConfig()
	if lf, err := os.OpenFile(filepath.Join(configDir(), "lumiere-ecom.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644); err == nil {
		log.SetOutput(lf)
	}
	addr := fmt.Sprintf("127.0.0.1:%d", cfg.Port)
	if cfg.LAN {
		addr = fmt.Sprintf("0.0.0.0:%d", cfg.Port)
	}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		// already running? just open the browser
		openBrowser(fmt.Sprintf("http://127.0.0.1:%d", cfg.Port))
		return
	}
	st, err := NewStore(cfg.DataDir)
	if err != nil {
		log.Println("cannot open data:", err)
		fmt.Println("Cannot open data:", err)
		os.Exit(1)
	}
	a := &App{st: st, cfg: cfg, cfgPath: cfgPath, sessions: map[string]*sess{}, quit: make(chan struct{})}
	go a.autosaver()
	go a.socialPoller()

	mux := http.NewServeMux()
	a.routes(mux)
	sub, _ := fs.Sub(webFS, "web")
	mux.Handle("/", noCache(http.FileServer(http.FS(sub))))
	a.srv = &http.Server{Handler: mux, ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if err := a.srv.Serve(ln); err != nil && err != http.ErrServerClosed {
			log.Println("server:", err)
		}
	}()
	if os.Getenv("LSE_NOBROWSER") == "" {
		openBrowser(fmt.Sprintf("http://127.0.0.1:%d", cfg.Port))
	}
	<-a.quit
	a.st.mu.Lock()
	_ = a.st.saveLocked()
	a.st.writeWorkbook()
	a.st.mu.Unlock()
	_ = a.srv.Close()
}

func noCache(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache")
		h.ServeHTTP(w, r)
	})
}

// autosaver writes the Excel workbook shortly after changes, and keeps daily backups.
func (a *App) autosaver() {
	for {
		<-a.st.dirtyCh
		time.Sleep(2 * time.Second)
		a.st.mu.Lock()
		a.st.writeWorkbook()
		a.st.dailyBackup()
		a.st.mu.Unlock()
	}
}

func (s *Store) writeWorkbook() {
	b, err := s.workbook()
	if err != nil {
		log.Println("workbook:", err)
		return
	}
	p := filepath.Join(s.dir, "LumiereSoftEcom.xlsx")
	tmp := p + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		log.Println("workbook write:", err)
		return
	}
	if err := os.Rename(tmp, p); err != nil {
		log.Println("workbook (is it open in Excel?):", err)
		_ = os.Remove(tmp)
	}
}

func (s *Store) dailyBackup() {
	dir := filepath.Join(s.dir, "backups")
	_ = os.MkdirAll(dir, 0o755)
	p := filepath.Join(dir, "auto-"+today()+".json")
	b, err := json.Marshal(&s.D)
	if err != nil {
		return
	}
	_ = os.WriteFile(p, b, 0o644) // overwritten through the day => latest state of that day
	es, _ := os.ReadDir(dir)
	var autos []string
	for _, e := range es {
		if strings.HasPrefix(e.Name(), "auto-") {
			autos = append(autos, e.Name())
		}
	}
	sort.Strings(autos)
	for len(autos) > 30 {
		_ = os.Remove(filepath.Join(dir, autos[0]))
		autos = autos[1:]
	}
}

// ---------- routes ----------

func (a *App) routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/boot", func(w http.ResponseWriter, r *http.Request) {
		a.st.mu.Lock()
		defer a.st.mu.Unlock()
		writeJSON(w, 200, map[string]any{"needSetup": len(a.st.D.Users) == 0, "name": appName, "version": appVersion, "business": a.st.D.Settings.BusinessName, "logo": a.st.D.Settings.Logo, "lang": a.st.D.Settings.DefaultLang})
	})
	mux.HandleFunc("POST /api/setup", a.setup)
	mux.HandleFunc("POST /api/login", a.login)
	mux.HandleFunc("POST /api/logout", func(w http.ResponseWriter, r *http.Request) {
		if c, err := r.Cookie("sid"); err == nil {
			a.sm.Lock()
			delete(a.sessions, c.Value)
			a.sm.Unlock()
		}
		writeJSON(w, 200, map[string]bool{"ok": true})
	})
	mux.HandleFunc("GET /api/state", a.h("", false, func(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
		return a.state(u), nil
	}))
	mux.HandleFunc("POST /api/quit", a.h("admin", false, func(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
		go func() { time.Sleep(300 * time.Millisecond); close(a.quit) }()
		return nil, nil
	}))
	mux.HandleFunc("POST /api/password", a.h("", true, a.changePassword))
	mux.HandleFunc("POST /api/lang", a.h("", true, func(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
		var in struct{ Lang string }
		if err := dec(r, &in); err != nil {
			return nil, err
		}
		if in.Lang != "en" && in.Lang != "si" && in.Lang != "ta" {
			return nil, bad("Unknown language")
		}
		u.Lang = in.Lang
		return nil, nil
	}))

	// products & stock
	mux.HandleFunc("POST /api/products", a.h("stock", true, a.saveProduct))
	mux.HandleFunc("POST /api/products/import", a.h("stock", true, a.importProducts))
	mux.HandleFunc("GET /api/products/template.xlsx", a.h("stock", false, func(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
		b, err := productsTemplateXlsx()
		if err != nil {
			return nil, err
		}
		w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
		w.Header().Set("Content-Disposition", `attachment; filename="products-import-template.xlsx"`)
		_, _ = w.Write(b)
		return rawDone{}, nil
	}))
	mux.HandleFunc("POST /api/xlsx/parse", a.h("", false, a.parseXlsxHandler))
	mux.HandleFunc("POST /api/products/delete", a.h("stock", true, a.deleteProduct))
	mux.HandleFunc("POST /api/stock/in", a.h("buy", true, a.stockIn))
	mux.HandleFunc("POST /api/stock/adjust", a.h("stock", true, a.stockAdjust))
	mux.HandleFunc("POST /api/stock/transfer", a.h("stock", true, a.stockTransfer))
	mux.HandleFunc("POST /api/locations", a.h("stock", true, a.saveLocation))
	mux.HandleFunc("POST /api/suppliers", a.h("buy", true, a.saveSupplier))

	// customers
	mux.HandleFunc("POST /api/customers", a.h("customers", true, a.saveCustomer))
	mux.HandleFunc("POST /api/customers/delete", a.h("delete", true, a.deleteCustomer))

	// orders
	mux.HandleFunc("POST /api/orders", a.h("orders", true, a.saveOrder))
	mux.HandleFunc("POST /api/orders/status", a.h("orders", true, a.orderStatus))
	mux.HandleFunc("POST /api/orders/payment", a.h("orders", true, a.orderPayment))
	mux.HandleFunc("POST /api/orders/delete", a.h("delete", true, a.deleteOrder))
	mux.HandleFunc("POST /api/orders/import", a.h("orders", true, a.importOrders))
	mux.HandleFunc("POST /api/returns", a.h("orders", true, a.saveReturn))

	// purchasing
	mux.HandleFunc("POST /api/po", a.h("buy", true, a.savePO))
	mux.HandleFunc("POST /api/po/status", a.h("buy", true, a.poStatus))
	mux.HandleFunc("POST /api/po/delete", a.h("buy", true, a.deletePO))
	mux.HandleFunc("POST /api/grn/void", a.h("buy", true, a.voidGRN))
	mux.HandleFunc("POST /api/preturns", a.h("buy", true, a.savePurchaseReturn))
	mux.HandleFunc("POST /api/suppay", a.h("money", true, a.saveSupplierPayment))
	mux.HandleFunc("POST /api/suppay/delete", a.h("money", true, a.deleteSupplierPayment))
	mux.HandleFunc("POST /api/expenses", a.h("money", true, a.saveExpense))
	mux.HandleFunc("POST /api/takes", a.h("stock", true, a.newTake))
	mux.HandleFunc("POST /api/takes/save", a.h("stock", true, a.saveTake))
	mux.HandleFunc("POST /api/takes/post", a.h("stock", true, a.postTake))
	mux.HandleFunc("POST /api/takes/delete", a.h("stock", true, a.deleteTake))

	// couriers & COD
	mux.HandleFunc("POST /api/couriers", a.h("stock", true, a.saveCourier))
	mux.HandleFunc("POST /api/remit", a.h("money", true, a.saveRemit))
	mux.HandleFunc("POST /api/remit/delete", a.h("money", true, a.deleteRemit))

	// marketing, codes & promotions
	mux.HandleFunc("POST /api/ads", a.h("money", true, a.saveAd))
	mux.HandleFunc("POST /api/ads/delete", a.h("money", true, a.deleteAd))
	mux.HandleFunc("POST /api/codes", a.h("money", true, a.saveCode))
	mux.HandleFunc("POST /api/codes/delete", a.h("money", true, a.deleteCode))
	mux.HandleFunc("POST /api/promotions/toggle", a.h("money", true, a.togglePromotion))
	mux.HandleFunc("POST /api/promotions", a.h("money", true, a.savePromotion))
	mux.HandleFunc("POST /api/promotions/delete", a.h("money", true, a.deletePromotion))

	// social links & auto-orders (webhooks + sync)
	mux.HandleFunc("GET /api/webhook/social", a.webhookSocial)
	mux.HandleFunc("POST /api/webhook/social", a.webhookSocial)
	mux.HandleFunc("GET /api/social/feed", a.socialFeed)
	mux.HandleFunc("POST /api/social/sync", a.h("social", false, a.socialSync))
	mux.HandleFunc("POST /api/social/test", a.h("social", false, a.socialTest))
	mux.HandleFunc("POST /api/social/status", a.h("social", true, a.socialStatus))
	mux.HandleFunc("POST /api/social/delete", a.h("delete", true, a.socialDelete))

	// admin / settings
	mux.HandleFunc("POST /api/settings", a.h("settings", true, a.saveSettings))
	mux.HandleFunc("POST /api/users", a.h("admin", true, a.saveUser))
	mux.HandleFunc("POST /api/backup", a.h("admin", false, a.backupNow))
	mux.HandleFunc("GET /api/backups", a.h("admin", false, a.listBackups))
	mux.HandleFunc("POST /api/restore", a.h("admin", true, a.restore))
	mux.HandleFunc("POST /api/datafolder", a.h("admin", true, a.setDataFolder))
	mux.HandleFunc("POST /api/lan", a.h("admin", false, a.setLAN))
	mux.HandleFunc("GET /api/export.xlsx", a.h("money", false, func(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
		b, err := a.st.workbook()
		if err != nil {
			return nil, err
		}
		w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
		w.Header().Set("Content-Disposition", `attachment; filename="LumiereSoftEcom-`+today()+`.xlsx"`)
		_, _ = w.Write(b)
		return rawDone{}, nil
	}))
}

// rawDone marks that the handler has written the response itself.
type rawDone struct{}

func init() {}

// ---------- auth ----------

func (a *App) setup(w http.ResponseWriter, r *http.Request) {
	var in struct{ Business, Name, Login, Password string }
	if err := dec(r, &in); err != nil {
		writeJSON(w, 400, map[string]string{"error": err.Error()})
		return
	}
	a.st.mu.Lock()
	defer a.st.mu.Unlock()
	if len(a.st.D.Users) > 0 {
		writeJSON(w, 403, map[string]string{"error": "Already set up"})
		return
	}
	in.Login = strings.TrimSpace(in.Login)
	if in.Login == "" || len(in.Password) < 4 {
		writeJSON(w, 400, map[string]string{"error": "Enter a username and a password (4+ characters)"})
		return
	}
	salt := randHex(8)
	u := User{ID: a.st.nextID("user"), Name: firstNonEmpty(in.Name, in.Login), Login: in.Login, Role: "admin", Salt: salt, Hash: hashPw(in.Password, salt), Active: true, Lang: a.st.D.Settings.DefaultLang, Created: nowStr()}
	a.st.D.Users = append(a.st.D.Users, u)
	if strings.TrimSpace(in.Business) != "" {
		a.st.D.Settings.BusinessName = strings.TrimSpace(in.Business)
	}
	if err := a.st.saveLocked(); err != nil {
		writeJSON(w, 500, map[string]string{"error": err.Error()})
		return
	}
	a.st.markDirty()
	a.startSession(w, u.ID)
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func firstNonEmpty(v ...string) string {
	for _, s := range v {
		if strings.TrimSpace(s) != "" {
			return strings.TrimSpace(s)
		}
	}
	return ""
}

func (a *App) startSession(w http.ResponseWriter, uid int) {
	tok := randHex(24)
	a.sm.Lock()
	a.sessions[tok] = &sess{UserID: uid, Exp: time.Now().Add(12 * time.Hour)}
	a.sm.Unlock()
	http.SetCookie(w, &http.Cookie{Name: "sid", Value: tok, Path: "/", HttpOnly: true, SameSite: http.SameSiteLaxMode})
}

var loginFails = struct {
	sync.Mutex
	n map[string]int
}{n: map[string]int{}}

func (a *App) login(w http.ResponseWriter, r *http.Request) {
	var in struct{ Login, Password string }
	if err := dec(r, &in); err != nil {
		writeJSON(w, 400, map[string]string{"error": err.Error()})
		return
	}
	key := strings.ToLower(strings.TrimSpace(in.Login))
	loginFails.Lock()
	n := loginFails.n[key]
	loginFails.Unlock()
	if n >= 5 {
		time.Sleep(2 * time.Second)
	}
	a.st.mu.Lock()
	var found *User
	for i := range a.st.D.Users {
		u := &a.st.D.Users[i]
		if strings.EqualFold(u.Login, in.Login) && u.Active {
			found = u
			break
		}
	}
	ok := false
	var uid int
	if found != nil {
		ok = subtle.ConstantTimeCompare([]byte(hashPw(in.Password, found.Salt)), []byte(found.Hash)) == 1
		uid = found.ID
	}
	a.st.mu.Unlock()
	loginFails.Lock()
	if ok {
		delete(loginFails.n, key)
	} else {
		loginFails.n[key]++
	}
	loginFails.Unlock()
	if !ok {
		writeJSON(w, 401, map[string]string{"error": "Wrong username or password"})
		return
	}
	a.startSession(w, uid)
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (a *App) changePassword(w http.ResponseWriter, r *http.Request, u *User) (any, error) {
	var in struct{ Old, New string }
	if err := dec(r, &in); err != nil {
		return nil, err
	}
	if hashPw(in.Old, u.Salt) != u.Hash {
		return nil, bad("Current password is wrong")
	}
	if len(in.New) < 4 {
		return nil, bad("New password must be at least 4 characters")
	}
	u.Salt = randHex(8)
	u.Hash = hashPw(in.New, u.Salt)
	return nil, nil
}

var _ = io.Discard
