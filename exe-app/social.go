package main

import (
	"crypto/subtle"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

var (
	reSLPhone   = regexp.MustCompile(`(?:\+?94[\s\-]?|0)7\d[\s\-]?\d{3}[\s\-]?\d{4}`)
	reLineQty   = regexp.MustCompile(`(?i)(?:\bx\s*(\d{1,3})\b|\b(\d{1,3})\s*x\b|\*\s*(\d{1,3})\b|qty\s*[:=\-]?\s*(\d{1,3})\b)`)
	reLabelLine = regexp.MustCompile(`^(?i)(name|customer|full\s*name|phone|mobile|tel|contact|address|addr|city|town|district|payment|pay|note|notes|items?|order|product|sku|qty)\s*[:=\-]\s*(.+)$`)
)

var slCities = []string{
	"Colombo", "Dehiwala", "Mount Lavinia", "Moratuwa", "Sri Jayawardenepura Kotte", "Nugegoda", "Maharagama",
	"Kottawa", "Homagama", "Piliyandala", "Kelaniya", "Kadawatha", "Kiribathgoda", "Wattala", "Ja-Ela",
	"Negombo", "Gampaha", "Minuwangoda", "Veyangoda", "Kalutara", "Panadura", "Horana", "Beruwala",
	"Kandy", "Peradeniya", "Gampola", "Katugastota", "Matale", "Dambulla", "Nuwara Eliya", "Hatton",
	"Galle", "Ambalangoda", "Matara", "Weligama", "Tangalle", "Hambantota", "Kurunegala", "Kuliyapitiya",
	"Puttalam", "Chilaw", "Anuradhapura", "Polonnaruwa", "Badulla", "Bandarawela", "Welimada", "Monaragala",
	"Ratnapura", "Balangoda", "Embilipitiya", "Kegalle", "Mawanella", "Avissawella", "Jaffna", "Kilinochchi",
	"Vavuniya", "Mannar", "Trincomalee", "Batticaloa", "Ampara", "Kalmunai",
}

func normSLPhone(raw string) string {
	d := strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, raw)
	if strings.HasPrefix(d, "94") && len(d) >= 11 {
		d = "0" + d[2:]
	} else if len(d) == 9 && strings.HasPrefix(d, "7") {
		d = "0" + d
	}
	if len(d) == 10 && strings.HasPrefix(d, "07") {
		return d
	}
	return ""
}

func parseSocialText(text, channel string, d *Data) (name, phone, address, city, payMethod string, lines []InboxLine) {
	payMethod = "cod"
	lowAll := strings.ToLower(text)
	switch {
	case strings.Contains(lowAll, "bank") || strings.Contains(lowAll, "transfer") || strings.Contains(lowAll, "deposit"):
		payMethod = "bank"
	case strings.Contains(lowAll, "card") || strings.Contains(lowAll, "visa") || strings.Contains(lowAll, "master"):
		payMethod = "card"
	case strings.Contains(lowAll, "online") || strings.Contains(lowAll, "payhere"):
		payMethod = "online"
	case strings.Contains(lowAll, "cash") && !strings.Contains(lowAll, "cash on delivery"):
		payMethod = "cash"
	}
	if m := reSLPhone.FindString(text); m != "" {
		phone = normSLPhone(m)
	}
	for _, c := range slCities {
		if strings.Contains(lowAll, strings.ToLower(c)) {
			city = c
			break
		}
	}

	rawLines := strings.Split(strings.ReplaceAll(text, "\r\n", "\n"), "\n")
	// Pre-sort active variants by match token length descending for reliable matching
	type vcand struct {
		vid   int
		sku   string
		name  string
		price float64
		keys  []string
	}
	var cands []vcand
	for _, p := range d.Products {
		if !p.Active {
			continue
		}
		for _, v := range p.Variants {
			var keys []string
			if strings.TrimSpace(v.SKU) != "" {
				keys = append(keys, strings.ToLower(strings.TrimSpace(v.SKU)))
			}
			full := strings.TrimSpace(p.Name + " " + v.Attrs)
			if full != "" {
				keys = append(keys, strings.ToLower(full))
			}
			if len(p.Variants) == 1 && strings.TrimSpace(p.Name) != "" {
				keys = append(keys, strings.ToLower(strings.TrimSpace(p.Name)))
			}
			cands = append(cands, vcand{vid: v.ID, sku: v.SKU, name: full, price: v.Price, keys: keys})
		}
	}
	sort.Slice(cands, func(i, j int) bool {
		li, lj := 0, 0
		for _, k := range cands[i].keys {
			if len(k) > li {
				li = len(k)
			}
		}
		for _, k := range cands[j].keys {
			if len(k) > lj {
				lj = len(k)
			}
		}
		return li > lj
	})

	lineQty := func(ln string) int {
		if m := reLineQty.FindStringSubmatch(ln); len(m) > 0 {
			for i := 1; i < len(m); i++ {
				if m[i] != "" {
					if q, err := strconv.Atoi(m[i]); err == nil && q > 0 && q <= 500 {
						return q
					}
				}
			}
		}
		return 1
	}

	var freeAddr []string
	seenV := map[int]int{}
	for _, raw := range rawLines {
		ln := strings.TrimSpace(raw)
		if ln == "" {
			continue
		}
		matchedItem := false
		lowLn := strings.ToLower(ln)
		for _, c := range cands {
			for _, k := range c.keys {
				if len(k) >= 3 && strings.Contains(lowLn, k) {
					q := lineQty(ln)
					if idx, ok := seenV[c.vid]; ok {
						lines[idx].Qty += q
					} else {
						seenV[c.vid] = len(lines)
						lines = append(lines, InboxLine{VariantID: c.vid, SKU: c.sku, Name: c.name, Qty: q, Price: c.price})
					}
					matchedItem = true
					break
				}
			}
			if matchedItem {
				break
			}
		}
		if m := reLabelLine.FindStringSubmatch(ln); len(m) == 3 {
			lbl := strings.ToLower(strings.TrimSpace(m[1]))
			val := strings.TrimSpace(m[2])
			switch {
			case strings.Contains(lbl, "name") || lbl == "customer":
				if name == "" {
					name = val
				}
			case strings.Contains(lbl, "phone") || lbl == "mobile" || lbl == "tel" || lbl == "contact":
				if p := normSLPhone(val); p != "" {
					phone = p
				}
			case strings.Contains(lbl, "addr"):
				address = val
			case lbl == "city" || lbl == "town" || lbl == "district":
				city = val
			}
			continue
		}
		if !matchedItem {
			stripped := strings.TrimSpace(reSLPhone.ReplaceAllString(ln, ""))
			if stripped == "" {
				continue
			}
			if name == "" && !strings.ContainsAny(stripped, "0123456789") && len([]rune(stripped)) >= 2 && len([]rune(stripped)) <= 50 {
				name = stripped
			} else if address == "" && (strings.Contains(stripped, ",") || strings.ContainsAny(stripped, "0123456789") || strings.Contains(strings.ToLower(stripped), "rd") || strings.Contains(strings.ToLower(stripped), "road") || strings.Contains(strings.ToLower(stripped), "lane") || strings.Contains(strings.ToLower(stripped), "mawatha")) {
				freeAddr = append(freeAddr, stripped)
			}
		}
	}
	if address == "" && len(freeAddr) > 0 {
		address = strings.Join(freeAddr, ", ")
	}
	return
}

func secretMatch(expected, got string) bool {
	if expected == "" || got == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(expected), []byte(got)) == 1
}

func (a *App) ingestSocialEvents(events []socialEvent) (int, int, error) {
	s := a.st
	createdInbox := 0
	autoOrders := 0
	err := s.atomic(func() error {
		for _, ev := range events {
			if ev.ExternalID != "" {
				dup := false
				for _, ex := range s.D.SocialInbox {
					if ex.ExternalID == ev.ExternalID {
						dup = true
						break
					}
				}
				if dup {
					continue
				}
			}
			ch := strings.ToLower(strings.TrimSpace(ev.Channel))
			if ch == "" {
				ch = "other"
			}
			if !s.channelKnown(ch) && len(s.D.Settings.Channels) > 0 {
				ch = s.D.Settings.Channels[0].Key
			}
			name, phone, addr, city, pay, lines := parseSocialText(ev.Message, ch, &s.D)
			name = firstNonEmpty(ev.SenderName, name, ev.SenderHandle)
			if ev.Phone != "" {
				if p := normSLPhone(ev.Phone); p != "" {
					phone = p
				} else {
					phone = strings.TrimSpace(ev.Phone)
				}
			}
			if ev.Address != "" {
				addr = strings.TrimSpace(ev.Address)
			}
			if ev.City != "" {
				city = strings.TrimSpace(ev.City)
			}
			if ev.PayMethod != "" {
				pay = validMethod(ev.PayMethod)
			}
			for _, il := range ev.Items {
				var foundV *Variant
				var foundP *Product
				for pi := range s.D.Products {
					p := &s.D.Products[pi]
					for vi := range p.Variants {
						v := &p.Variants[vi]
						if (il.VariantID > 0 && v.ID == il.VariantID) || (il.SKU != "" && strings.EqualFold(v.SKU, strings.TrimSpace(il.SKU))) {
							foundV = v
							foundP = p
							break
						}
					}
					if foundV != nil {
						break
					}
				}
				if foundV != nil {
					q := il.Qty
					if q <= 0 {
						q = 1
					}
					pr := il.Price
					if pr <= 0 {
						pr = foundV.Price
					}
					lines = append(lines, InboxLine{VariantID: foundV.ID, SKU: foundV.SKU, Name: strings.TrimSpace(foundP.Name + " " + foundV.Attrs), Qty: q, Price: pr})
				}
			}
			sub := 0.0
			for _, l := range lines {
				sub += float64(l.Qty) * l.Price
			}
			sub = round2(sub)

			item := SocialInboxItem{
				ID:           s.nextID("inbox"),
				ExternalID:   ev.ExternalID,
				At:           nowStr(),
				Date:         today(),
				Channel:      ch,
				SenderName:   name,
				SenderHandle: ev.SenderHandle,
				Phone:        phone,
				Address:      addr,
				City:         city,
				PayMethod:    pay,
				Message:      strings.TrimSpace(ev.Message),
				Lines:        lines,
				Subtotal:     sub,
				Status:       "new",
			}

			// Attempt auto-create real order when configured & phone/name + items match
			if s.D.Settings.Social.AutoCreate && len(lines) > 0 && name != "" && phone != "" {
				locID := s.D.Settings.Social.DefaultLocID
				if locID == 0 && len(s.D.Locations) > 0 {
					locID = s.D.Locations[0].ID
				}
				var oLines []OrderLine
				for _, l := range lines {
					oLines = append(oLines, OrderLine{VariantID: l.VariantID, Qty: l.Qty, Price: l.Price})
				}
				sysUser := User{Name: "Auto (" + strings.ToUpper(ch) + ")", Role: "admin"}
				oin := OrderIn{
					Date: today(), Channel: ch, ChannelRef: ev.ExternalID,
					CName: name, CPhone: phone, CAddress: addr, CCity: city,
					LocID: locID, Lines: oLines, PayMethod: pay, Status: "new",
					Notes: "Auto-loaded from " + ch,
				}
				o, commit, err := a.buildOrder(&oin, nil, &sysUser)
				if err == nil {
					commit()
					s.D.Orders = append(s.D.Orders, *o)
					item.Status = "auto_order"
					item.OrderID = o.ID
					item.OrderNo = o.No
					item.Note = "Auto-created " + o.No
					autoOrders++
				} else {
					item.Note = "Waiting review: " + err.Error()
				}
			}
			s.D.SocialInbox = append(s.D.SocialInbox, item)
			if len(s.D.SocialInbox) > 500 {
				s.D.SocialInbox = s.D.SocialInbox[len(s.D.SocialInbox)-500:]
			}
			createdInbox++
		}
		return nil
	})
	return createdInbox, autoOrders, err
}

type socialEventItem struct {
	VariantID int     `json:"variantId"`
	SKU       string  `json:"sku"`
	Qty       int     `json:"qty"`
	Price     float64 `json:"price"`
}

type socialEvent struct {
	ExternalID   string            `json:"externalId"`
	Channel      string            `json:"channel"`
	SenderName   string            `json:"senderName"`
	SenderHandle string            `json:"senderHandle"`
	Phone        string            `json:"phone"`
	Address      string            `json:"address"`
	City         string            `json:"city"`
	PayMethod    string            `json:"payMethod"`
	Message      string            `json:"message"`
	Items        []socialEventItem `json:"items"`
}

func extractWebhookEvents(raw []byte) []socialEvent {
	var m map[string]any
	if json.Unmarshal(raw, &m) != nil {
		return nil
	}
	var out []socialEvent
	// 1. Meta WhatsApp Business Cloud API / Facebook Page / Instagram Webhook
	if entries, ok := m["entry"].([]any); ok {
		obj, _ := m["object"].(string)
		for _, ei := range entries {
			em, ok := ei.(map[string]any)
			if !ok {
				continue
			}
			// WhatsApp Cloud API format
			if changes, ok := em["changes"].([]any); ok {
				for _, ci := range changes {
					cm, ok := ci.(map[string]any)
					if !ok {
						continue
					}
					val, _ := cm["value"].(map[string]any)
					if val == nil {
						continue
					}
					contactNames := map[string]string{}
					if contacts, ok := val["contacts"].([]any); ok {
						for _, c := range contacts {
							if cMap, ok := c.(map[string]any); ok {
								waid, _ := cMap["wa_id"].(string)
								if prof, ok := cMap["profile"].(map[string]any); ok {
									if nm, ok := prof["name"].(string); ok {
										contactNames[waid] = nm
									}
								}
							}
						}
					}
					if msgs, ok := val["messages"].([]any); ok {
						for _, mi := range msgs {
							mm, ok := mi.(map[string]any)
							if !ok {
								continue
							}
							from, _ := mm["from"].(string)
							mid, _ := mm["id"].(string)
							txt := ""
							if tb, ok := mm["text"].(map[string]any); ok {
								txt, _ = tb["body"].(string)
							}
							if txt == "" {
								if btn, ok := mm["button"].(map[string]any); ok {
									txt, _ = btn["text"].(string)
								}
							}
							if strings.TrimSpace(txt) == "" {
								continue
							}
							out = append(out, socialEvent{
								ExternalID:   firstNonEmpty(mid, fmt.Sprintf("wa-%s-%d", from, time.Now().UnixNano())),
								Channel:      "whatsapp",
								SenderName:   contactNames[from],
								SenderHandle: from,
								Phone:        normSLPhone(from),
								Message:      txt,
							})
						}
					}
				}
			}
			// Facebook Messenger / Instagram Messaging format
			if messagings, ok := em["messaging"].([]any); ok {
				ch := "facebook"
				if strings.Contains(strings.ToLower(obj), "instagram") {
					ch = "instagram"
				}
				for _, mi := range messagings {
					mm, ok := mi.(map[string]any)
					if !ok {
						continue
					}
					msg, _ := mm["message"].(map[string]any)
					if msg == nil {
						continue
					}
					if isEcho, _ := msg["is_echo"].(bool); isEcho {
						continue
					}
					txt, _ := msg["text"].(string)
					if strings.TrimSpace(txt) == "" {
						continue
					}
					mid, _ := msg["mid"].(string)
					senderID := ""
					if sm, ok := mm["sender"].(map[string]any); ok {
						senderID, _ = sm["id"].(string)
					}
					out = append(out, socialEvent{
						ExternalID:   firstNonEmpty(mid, fmt.Sprintf("%s-%s-%d", ch, senderID, time.Now().UnixNano())),
						Channel:      ch,
						SenderHandle: senderID,
						Message:      txt,
					})
				}
			}
		}
		if len(out) > 0 {
			return out
		}
	}
	// 2. Direct / Generic Webhook JSON (Website, Zapier, Make, n8n, Google Forms, Test)
	ev := socialEvent{
		ExternalID:   fmt.Sprint(firstNonEmptyAny(m["externalId"], m["id"], m["order_id"], m["ref"])),
		Channel:      fmt.Sprint(firstNonEmptyAny(m["channel"], m["source"], m["platform"], "website")),
		SenderName:   fmt.Sprint(firstNonEmptyAny(m["senderName"], m["name"], m["customerName"], m["cName"])),
		SenderHandle: fmt.Sprint(firstNonEmptyAny(m["senderHandle"], m["handle"], m["username"])),
		Phone:        fmt.Sprint(firstNonEmptyAny(m["phone"], m["cPhone"], m["mobile"], m["tel"])),
		Address:      fmt.Sprint(firstNonEmptyAny(m["address"], m["cAddress"])),
		City:         fmt.Sprint(firstNonEmptyAny(m["city"], m["cCity"])),
		PayMethod:    fmt.Sprint(firstNonEmptyAny(m["payMethod"], m["payment"], "")),
		Message:      fmt.Sprint(firstNonEmptyAny(m["message"], m["text"], m["body"], m["note"], "")),
	}
	if rawItems, ok := m["items"].([]any); ok {
		for _, it := range rawItems {
			if im, ok := it.(map[string]any); ok {
				ev.Items = append(ev.Items, socialEventItem{
					VariantID: int(asFloat(im["variantId"])),
					SKU:       fmt.Sprint(firstNonEmptyAny(im["sku"], "")),
					Qty:       int(asFloat(im["qty"])),
					Price:     asFloat(im["price"]),
				})
			}
		}
	}
	if ev.Message != "" || len(ev.Items) > 0 || ev.Phone != "" {
		if ev.ExternalID == "" {
			ev.ExternalID = fmt.Sprintf("hook-%d", time.Now().UnixNano())
		}
		out = append(out, ev)
	}
	return out
}

func firstNonEmptyAny(vs ...any) string {
	for _, v := range vs {
		if v == nil {
			continue
		}
		s := strings.TrimSpace(fmt.Sprint(v))
		if s != "" && s != "<nil>" {
			return s
		}
	}
	return ""
}

func asFloat(v any) float64 {
	switch x := v.(type) {
	case float64:
		return x
	case int:
		return float64(x)
	case string:
		f, _ := strconv.ParseFloat(strings.TrimSpace(x), 64)
		return f
	}
	return 0
}

func (a *App) webhookSocial(w http.ResponseWriter, r *http.Request) {
	a.st.mu.Lock()
	sc := a.st.D.Settings.Social
	a.st.mu.Unlock()

	if r.Method == http.MethodGet {
		q := r.URL.Query()
		mode := q.Get("hub.mode")
		tok := q.Get("hub.verify_token")
		chal := q.Get("hub.challenge")
		if mode == "subscribe" && secretMatch(sc.VerifyToken, tok) {
			w.WriteHeader(200)
			_, _ = w.Write([]byte(chal))
			return
		}
		writeJSON(w, 403, map[string]string{"error": "Verification failed"})
		return
	}

	tok := firstNonEmpty(r.URL.Query().Get("token"), r.Header.Get("X-Webhook-Secret"))
	body, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeJSON(w, 400, map[string]string{"error": "Read error"})
		return
	}
	// Accept either webhookSecret query/header OR Meta verifyToken query
	if !secretMatch(sc.WebhookSecret, tok) && !secretMatch(sc.VerifyToken, tok) {
		writeJSON(w, 401, map[string]string{"error": "Invalid webhook token"})
		return
	}
	events := extractWebhookEvents(body)
	if len(events) == 0 {
		writeJSON(w, 200, map[string]any{"ok": true, "inbox": 0, "orders": 0})
		return
	}
	ci, ao, err := a.ingestSocialEvents(events)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "inbox": ci, "orders": ao})
}

func (a *App) socialFeed(w http.ResponseWriter, r *http.Request) {
	a.st.mu.Lock()
	sc := a.st.D.Settings.Social
	tok := firstNonEmpty(r.URL.Query().Get("token"), r.Header.Get("X-Webhook-Secret"))
	if !secretMatch(sc.WebhookSecret, tok) {
		a.st.mu.Unlock()
		writeJSON(w, 401, map[string]string{"error": "Invalid token"})
		return
	}
	afterID, _ := strconv.Atoi(r.URL.Query().Get("afterId"))
	var items []SocialInboxItem
	for _, it := range a.st.D.SocialInbox {
		if it.ID > afterID {
			items = append(items, it)
		}
	}
	a.st.mu.Unlock()
	if items == nil {
		items = []SocialInboxItem{}
	}
	writeJSON(w, 200, map[string]any{"items": items})
}

func (a *App) fetchGraphConversations(channel, targetID, token string) ([]socialEvent, error) {
	u := fmt.Sprintf("https://graph.facebook.com/v21.0/%s/conversations?fields=participants,messages.limit(8){id,message,from,created_time}&limit=15&access_token=%s", url.PathEscape(targetID), url.QueryEscape(token))
	cl := &http.Client{Timeout: 10 * time.Second}
	resp, err := cl.Get(u)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(resp.Body, 2<<20))
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("Meta API %d: %s", resp.StatusCode, strings.TrimSpace(string(b)))
	}
	var res struct {
		Data []struct {
			Messages struct {
				Data []struct {
					ID      string `json:"id"`
					Message string `json:"message"`
					From    struct {
						ID   string `json:"id"`
						Name string `json:"name"`
					} `json:"from"`
				} `json:"data"`
			} `json:"messages"`
		} `json:"data"`
	}
	if err := json.Unmarshal(b, &res); err != nil {
		return nil, err
	}
	var evs []socialEvent
	for _, conv := range res.Data {
		for _, m := range conv.Messages.Data {
			if strings.TrimSpace(m.Message) == "" || m.From.ID == targetID {
				continue
			}
			evs = append(evs, socialEvent{
				ExternalID:   m.ID,
				Channel:      channel,
				SenderName:   m.From.Name,
				SenderHandle: m.From.ID,
				Message:      m.Message,
			})
		}
	}
	return evs, nil
}

func (a *App) syncSocialNow() (int, int, []string) {
	a.st.mu.Lock()
	sc := a.st.D.Settings.Social
	maxBridgeID := 0
	for _, it := range a.st.D.SocialInbox {
		if strings.HasPrefix(it.ExternalID, "bridge-") {
			if n, err := strconv.Atoi(strings.TrimPrefix(it.ExternalID, "bridge-")); err == nil && n > maxBridgeID {
				maxBridgeID = n
			}
		}
	}
	a.st.mu.Unlock()

	var all []socialEvent
	var errs []string

	// 1. Pull from Cloud Web App Bridge if configured
	if strings.TrimSpace(sc.BridgeURL) != "" && strings.TrimSpace(sc.BridgeToken) != "" {
		base := strings.TrimRight(strings.TrimSpace(sc.BridgeURL), "/")
		feedURL := fmt.Sprintf("%s/api/social/feed?token=%s&afterId=%d", base, url.QueryEscape(sc.BridgeToken), maxBridgeID)
		cl := &http.Client{Timeout: 10 * time.Second}
		resp, err := cl.Get(feedURL)
		if err != nil {
			errs = append(errs, "Bridge: "+err.Error())
		} else {
			b, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
			resp.Body.Close()
			if resp.StatusCode >= 400 {
				errs = append(errs, fmt.Sprintf("Bridge %d: %s", resp.StatusCode, strings.TrimSpace(string(b))))
			} else {
				var res struct {
					Items []SocialInboxItem `json:"items"`
				}
				if json.Unmarshal(b, &res) == nil {
					for _, it := range res.Items {
						if it.Status == "ignored" {
							continue
						}
						ev := socialEvent{
							ExternalID:   firstNonEmpty(it.ExternalID, fmt.Sprintf("bridge-%d", it.ID)),
							Channel:      it.Channel,
							SenderName:   it.SenderName,
							SenderHandle: it.SenderHandle,
							Phone:        it.Phone,
							Address:      it.Address,
							City:         it.City,
							PayMethod:    it.PayMethod,
							Message:      it.Message,
						}
						for _, l := range it.Lines {
							ev.Items = append(ev.Items, socialEventItem{VariantID: l.VariantID, SKU: l.SKU, Qty: l.Qty, Price: l.Price})
						}
						all = append(all, ev)
					}
				}
			}
		}
	}

	// 2. Pull Meta Facebook Page Conversations if configured
	if strings.TrimSpace(sc.FBPageID) != "" && strings.TrimSpace(sc.FBToken) != "" {
		evs, err := a.fetchGraphConversations("facebook", strings.TrimSpace(sc.FBPageID), strings.TrimSpace(sc.FBToken))
		if err != nil {
			errs = append(errs, "Facebook: "+err.Error())
		} else {
			all = append(all, evs...)
		}
	}

	// 3. Pull Meta Instagram Conversations if configured
	if strings.TrimSpace(sc.IGUserID) != "" && strings.TrimSpace(sc.IGToken) != "" {
		evs, err := a.fetchGraphConversations("instagram", strings.TrimSpace(sc.IGUserID), strings.TrimSpace(sc.IGToken))
		if err != nil {
			errs = append(errs, "Instagram: "+err.Error())
		} else {
			all = append(all, evs...)
		}
	}

	if len(all) == 0 {
		return 0, 0, errs
	}
	ci, ao, err := a.ingestSocialEvents(all)
	if err != nil {
		errs = append(errs, err.Error())
	}
	return ci, ao, errs
}

func (a *App) socialPoller() {
	t := time.NewTicker(25 * time.Second)
	defer t.Stop()
	for {
		select {
		case <-a.quit:
			return
		case <-t.C:
			a.st.mu.Lock()
			sc := a.st.D.Settings.Social
			should := sc.BridgeAutoSync && ((sc.BridgeURL != "" && sc.BridgeToken != "") || (sc.FBPageID != "" && sc.FBToken != "") || (sc.IGUserID != "" && sc.IGToken != ""))
			a.st.mu.Unlock()
			if should {
				_, _, _ = a.syncSocialNow()
			}
		}
	}
}
