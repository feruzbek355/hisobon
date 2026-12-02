# HISOBON — texnik hujjat

Moliyaviy boshqaruv tizimi: biznes (Tadbirkor va Korporativ), shaxsiy moliya hamda yetkazib beruvchi agentlari uchun.
Hujjat dasturchilar uchun: arxitektura, ma'lumotlar modeli, backend API, xavfsizlik, ishga tushirish va ma'lum cheklovlar.

---

## 1. Texnologiyalar

| Qatlam | Texnologiya | Versiya |
|---|---|---|
| Ilova | Expo (React Native) | SDK 58 (`expo ~58.1.0`) |
| | React / React Native | 19.3.0 / 0.88.1 |
| | Veb | `react-native-web ^0.21.4` |
| | Til | TypeScript `~6.0.3` |
| Grafika | `react-native-svg` (grafiklar), `expo-linear-gradient`, `@expo/vector-icons` (MaterialCommunityIcons) | |
| Saqlash (klient) | `@react-native-async-storage/async-storage` | 2.2.0 |
| Backend | Node.js `node:http` + `node:sqlite` (`DatabaseSync`) | Node 22.5+ (sinov: 24.21) |
| Tashqi xizmatlar | Eskiz.uz (SMS), Telegram Bot API | ixtiyoriy |

Backend uchun **qo'shimcha npm paketi kerak emas** — faqat Node.js standart modullari ishlatiladi.

---

## 2. Ishga tushirish

```bash
npm install
npm run dev        # backend (:4000) + Expo web (:8081) birga
# yoki alohida:
npm run server     # faqat backend
npx expo start --web --port 8081
```

- Kompyuterda: `http://localhost:8081`
- Telefonda (bir Wi-Fi tarmog'ida): `http://<kompyuter-IP>:8081`, masalan `http://172.20.10.8:8081`.
  Klient backend manzilini o'zi aniqlaydi (6-bo'limga qarang).
- Tekshiruv: `npx tsc --noEmit` (TypeScript), `node --check server/index.mjs` (backend sintaksisi).

### Muhit o'zgaruvchilari (`server/.env`, namuna: `server/.env.example`)

| O'zgaruvchi | Vazifasi | Standart |
|---|---|---|
| `PORT` | Backend porti | `4000` |
| `DB_FILE` | SQLite fayli | `server/data/hisobon.db` |
| `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, `ESKIZ_FROM` | Eskiz.uz SMS. Bo'sh bo'lsa SMS konsolga yoziladi | — |
| `TELEGRAM_BOT_TOKEN` | Telegram bot. Bo'sh bo'lsa xabar konsolga yoziladi | — |
| `DEV_CODES` | `1` — OTP kod javobda `devCode` sifatida qaytadi (ekranda ko'rinadi) | SMS sozlanmagan bo'lsa `1` |
| `DEV_PAYMENTS` | `1` — test to'lovini tasdiqlashga ruxsat | `1` |
| `EXPO_PUBLIC_API_URL` (klient) | Backend manzilini qo'lda berish | avtomatik |

`server/data/` va `server/.env` `.gitignore`ga kiritilgan.

### Demo hisoblar (server birinchi ishga tushganda yaratiladi, parol `demo1234`)

| Tur | Telefon | ID |
|---|---|---|
| Tadbirkor (bitta do'kon) | +998 90 111 22 33 | `demo-small` |
| Korporativ (ko'p do'kon) | +998 90 123 45 67 | `demo-biz` |
| Shaxsiy | +998 90 765 43 21 | `demo-personal` |
| Agent | +998 90 111 22 44 | `demo-agent` |

Demo biznes va shaxsiy hisoblarning ma'lumotlari serverda dastlab `null` bo'ladi. Klient birinchi kirishda ularni generatordan (`src/seed.ts`) yaratib, serverga yuboradi.

---

## 3. Loyiha tuzilmasi

```
hisobchi/
├── App.tsx                     # Provayderlar, tema, marshrutlash (Auth / Biz / Personal / Agent / AgentPortal)
├── index.ts                    # Expo kirish nuqtasi
├── app.json                    # nom, ikonkalar, splash
├── scripts/dev.mjs             # backend + web birga
├── server/
│   ├── index.mjs               # butun backend (bitta fayl)
│   └── .env.example
└── src/
    ├── api.ts                  # fetch-wrapper, API_BASE, token
    ├── store.tsx               # sessiya, ma'lumotlar, serverga sinxronlash
    ├── types.ts                # barcha ma'lumot turlari
    ├── seed.ts                 # demo ma'lumot generatorlari
    ├── utils.ts                # formatlash, sanalar, davrlar, prognoz, eksport
    ├── theme.ts                # dark/light tema
    ├── i18n.tsx                # lotin → kirill transliteratsiya
    ├── nav.tsx                 # oddiy navigatsiya konteksti
    ├── components/
    │   ├── ui.tsx              # UI to'plami (T, Card, Grid, Table, Sheet, FormModal, ...)
    │   ├── charts.tsx          # SVG grafiklar
    │   ├── Shell.tsx           # sidebar, header, profil menyusi, logo
    │   ├── Connect.tsx         # to'lov, hisob-fakturalar, Telegram, yordam markazi
    │   └── Calendar.tsx
    └── screens/
        ├── auth/Auth.tsx       # landing, kirish, ro'yxatdan o'tish, parolni tiklash
        ├── biz/                # biznes rejimi (17 ekran + metrics.ts, agentLogic.ts, useAgentSync.ts)
        ├── personal/           # shaxsiy moliya (10 ekran + pm.ts)
        └── agent/
            ├── AgentApp.tsx    # agent kabineti (hisob turi "agent")
            └── AgentPortal.tsx # ?agent=TOKEN — loginsiz tasdiqlash sahifasi
```

---

## 4. Klient arxitekturasi

### 4.1 Provayderlar va marshrutlash (`App.tsx`)

```
LangProvider → StoreProvider → Root
Root:
  ?agent=TOKEN bor (faqat web)  → AgentPortal (login talab qilinmaydi, doim dark tema)
  ready = false                 → yuklanish
  account yoki data yo'q        → AuthScreen
  data.kind === 'biz'           → BizApp
  data.kind === 'agent'         → AgentApp
  aks holda                     → PersonalApp
```

Tema `data.settings.theme` dan olinadi (`dark | light | system`). Raqam formati `setNumberFormat(data.settings.numberFormat)` orqali o'rnatiladi.
Web uchun global CSS (`html/body/#root` — `overflow: hidden`, `overscroll-behavior: none`) va `viewport` meta tegi `App.tsx` boshida qo'shiladi.

### 4.2 Navigatsiya (`src/nav.tsx`)

Expo Router ishlatilmagan. Har bir rejim (`BizApp`, `PersonalApp`, `AgentApp`) o'z `NavCtx` holatini saqlaydi:

```ts
{ route, params, navigate(route, params?), clearParams(),
  period, setPeriodKey,     // davr filtri: today | 7d | 30d | month | lastMonth | quarter | year
  storeId, setStoreId }     // do'kon filtri ('all' yoki do'kon ID)
```

Ekranlar `SCREENS: Record<string, Component>` xaritasidan olinadi. Ekranlar orasida parametr bilan o'tish mumkin, masalan `nav.navigate('agents', { supplierId })`.

### 4.3 Holat va sinxronlash (`src/store.tsx`)

- **Sessiya:** token `AsyncStorage` dagi `hisobon:token` kalitida saqlanadi. Ilova ochilganda `GET /api/me` bilan tiklanadi.
- **Kesh:** `hisobon:cache` (hisob va ma'lumotlar). Server mavjud bo'lmasa ilova keshdan ochiladi, holat "Oflayn" bo'ladi.
- **Yozish:** `setData(fn)` lokal holatni darhol yangilaydi va 600 ms debounce bilan `PUT /api/data` yuboradi. Xato bo'lsa har 5 soniyada qayta uriniladi. 401 javobida urinish to'xtaydi.
- **Sinxronlash ko'rsatkichi** (`sync`): `saved | saving | offline`. Header'da "Saqlandi / Saqlanmoqda / Oflayn" ko'rinadi.
- **Butun hujjat yuboriladi:** har bir hisobning barcha ma'lumoti bitta JSON hujjat (`AppData`) sifatida saqlanadi va to'liq yuboriladi.
- **Hooklar:**
  - `useBiz()` → `{ d, sales, set }`. Demo hisobda `generateSales()` (deterministik, `mulberry32`) yordamida 190 kunlik savdolar har safar xotirada generatsiya qilinadi va `d.sales` bilan birlashtiriladi. Serverga faqat real savdolar boradi.
  - `usePersonal()` — shaxsiy rejim uchun.
- **Context metodlari:** `login`, `openSession`, `register`, `logout`, `setData`, `applyServerData`, `updateAccount`, `changePassword`, `resetData`, `deleteAccount`.

### 4.4 API klienti (`src/api.ts`)

`API_BASE` quyidagi tartibda aniqlanadi:
1. `EXPO_PUBLIC_API_URL`;
2. web'da `window.location.hostname:4000`;
3. Expo Go / native'da `Constants.expoConfig.hostUri` xosti + `:4000`;
4. Android emulyatorida `10.0.2.2:4000`.

`api(path, { method?, body? })` `Authorization: Bearer` sarlavhasini qo'shadi. Xatoda `ApiError(status, message)` tashlaydi; status 0 — server bilan aloqa yo'q.

### 4.5 Biznes hisob-kitoblari (`src/screens/biz/metrics.ts`)

`makeCtx(d, sales, storeId)` quyidagilarni qaytaradi:
- `salesIn(from, to)` — vaqt bo'yicha tartiblangan savdolardan ikkilik qidiruv bilan tanlaydi;
- `summary()` — tushum, tannarx (`buy` narx bo'yicha), operatsion xarajat, foyda, marja, cheklar soni, o'rtacha chek;
- `months(n)`, `series(buckets)`, `topProducts()`, `expenseBreakdown()`, `cogsOf()`.

Zaxira holati `statusOf(p, storeId)`:
- `out` — qoldiq ≤ 0;
- `expired` — yaroqlilik muddati o'tgan;
- `low` — qoldiq < min × 0.6. "Barcha do'konlar" filtrida min do'konlar soniga ko'paytiriladi;
- aks holda `ok`.

`useMetrics()` joriy davr (`cur`) va oldingi teng davr (`prev`) ko'rsatkichlarini beradi; delta foizlari shundan hisoblanadi.

### 4.6 UI qatlami (`src/components/ui.tsx`)

- **Moslashuvchanlik:** `useWide()` → `{ width, height, wide (≥1024), phone (<700), short (balandlik <1000) }`.
- **Telefon rejimi:**
  - `Grid` — kichik kartalar 2 ustunda (45%), qolganlari 100% kenglikda;
  - `StatCard` — ixcham vertikal ko'rinish;
  - `PageHeader` amallari bitta gorizontal scroll qatorida, `BtnSmall` konteksti orqali kichik tugmalar bilan;
  - `Table` → `TableCards` (har bir qator — kartochka).
- **`Table` gorizontal scrollsiz ishlaydi.** Kenglik `minWidth` dan kichik bo'lsa:
  - qat'iy kenglikdagi ustunlar (`Amal` ustunidan tashqari) 0.8 gacha kichraytiriladi;
  - `#` ustuni yashiriladi, matnlar 2 qatorga o'tadi;
  - kenglik `minWidth` ning 60% idan kichik bo'lsa, jadval kartochkalarga o'tadi.
- **`FormModal`:** maydonlar ro'yxatidan forma yasaydi. Turlar: `text | number | money | select | date | phone | toggle | multiline | password | email`. `onSubmit` xato matnini qaytarishi mumkin; async bo'lsa yuklanish ko'rsatkichi chiqadi.
- **`UIProvider`:** `toast(msg, 'ok'|'err'|'info')` va `confirm(msg, onYes, { danger, yes })`.
- **Transliteratsiya:** `T` va `Input` placeholderlari avtomatik transliteratsiya qilinadi (4.8-bo'lim).

### 4.7 Grafiklar (`src/components/charts.tsx`)

`LineChart` (prognoz segmenti, oxirgi qiymat yorlig'i, bosilganda tooltip), `BarChart`, `Donut`/`DonutLegend`, `Sparkline`, `HBar`, `Legend` — barchasi `react-native-svg` da yozilgan.
O'q yorliqlari kenglikka qarab siyraklashtiriladi: chiziqli grafikda `iw/58`, ustunli grafikda `iw/50`.
SVG ichida `onPress` ishlatilmaydi — tooltip uchun ustidan `Pressable` qatlam qo'yilgan.

### 4.8 Tillar (`src/i18n.tsx`)

UI matnlari o'zbek lotin yozuvida. Kirill rejimida `toCyrillic()` qoidaga asoslangan transliteratsiya qiladi (sh/ch/o'/g'/ya/yu/yo/ye, so'z boshidagi e→э).
O'zgarmaydigan matnlar:
- email, URL va kodlar (`[A-Z0-9-]{4,}`);
- brendlar: HISOBON, Click, Payme, Telegram va boshqalar;
- til tanlovining "(lotin)/(кирилл)" yorliqlari.

Til `hisobon:lang` kalitida saqlanadi.

---

## 5. Ma'lumotlar modeli (`src/types.ts`)

```ts
type AppData = BizData | PersonalData | AgentData;   // kind: 'biz' | 'personal' | 'agent'
```

### BizData
| Maydon | Tavsif |
|---|---|
| `variant` | `small` (Tadbirkor, bitta do'kon) yoki `corp` (Korporativ) |
| `demo` | demo savdolar generatsiya qilinadimi |
| `stores[]` | do'konlar |
| `products[]` | `stock: Record<storeId, number>`, `min`, `buy`/`sell`, `expiry`, `zone`, `supplierId?` |
| `sales[]` | `{ s: storeId, t, items: {p, q, pr}[], total, pay, customerId?, no }` |
| `purchases[]` | xaridlar: `supplierId`, `items`, `total`, `paid` (qarz = total − paid) |
| `expenses[]`, `customers[]`, `suppliers[]`, `employees[]`, `reminders[]` | |
| `agents[]` | agentlar: `supplierId`, `phone`, `telegram?`, `sms`, `tg`, `auto`, `active` |
| `agentOrders[]` | agentga yuborilgan so'rovlar (7.4-bo'lim) |
| `settings` | kompaniya, QQS, bildirishnomalar (`notif.agentAuto`), integratsiyalar, tarif (`plan`, `planUntil`), `agentCoverDays`, `users[]` (rollar) |

### PersonalData
`incomes[]`, `expenses[]`, `budgets` (kategoriya → limit), `goals[]`, `payments[]` (doimiy to'lovlar, `paid: monthKey[]`), `reminders[]`, `settings` (tarif, kartalar, xavfsizlik).

### AgentData
`settings` (`theme`, `supplier`, `region`, `notif`). Agentning so'rovlari klientda saqlanmaydi — ular serverda telefon raqami bo'yicha olinadi.

---

## 6. Backend (`server/index.mjs`)

### 6.1 Tuzilishi
- Bitta faylda `node:http` server ishlaydi; marshrutlar `route(method, path, handler, auth)` bilan ro'yxatga olinadi va yo'l aniq moslik bo'yicha tanlanadi.
- So'rov tanasi JSON (maksimum 20 MB). GET so'rovlarida query parametrlari `body` sifatida uzatiladi.
- Javob har doim JSON. Xatolar `HttpError(status, message)` orqali `{ error }` ko'rinishida qaytadi.
- CORS: `Access-Control-Allow-Origin: *`.

### 6.2 Ma'lumotlar bazasi (SQLite, WAL rejimi)

| Jadval | Ustunlar | Vazifasi |
|---|---|---|
| `accounts` | id, name, phone (UNIQUE), email, pass_hash, type (`biz`/`personal`/`agent`), variant, created_at, telegram_chat_id, referred_by, promo_used | hisoblar |
| `data` | account_id, json, version, updated_at | hisobning butun `AppData` hujjati |
| `sessions` | token (sha256), account_id, created_at, expires_at | sessiyalar (30 kun) |
| `otps` | id, target, purpose, code_hash, expires_at, attempts, used | tasdiqlash kodlari |
| `verifications` | token, target, purpose, expires_at | OTP tasdiqlangandan keyingi bir martalik token (15 daqiqa) |
| `invoices` | id, account_id, plan, months, amount, method, status, created_at, paid_at | hisob-fakturalar |
| `messages` | id, kind (`contact`/`support`), account_id, name, phone, email, text | murojaatlar |
| `notifications` | id, account_id, channel, target, text, status | yuborilgan xabarlar jurnali |
| `agent_orders` | id, token (UNIQUE), account_id (do'kon egasi), agent_id, agent_json, company, items_json, status, response_json, created_at, updated_at, agent_phone (indeks) | agent so'rovlari |

`agent_phone` ustuni eski bazalarga ishga tushishda `ALTER TABLE` orqali qo'shiladi.

### 6.3 Autentifikatsiya va xavfsizlik
- **Parollar:** `scrypt` (16 bayt tuz, 64 bayt kalit) bilan xeshlanadi, `timingSafeEqual` bilan solishtiriladi. Talab: kamida 8 belgi, harf va raqam.
- **Sessiya:** 32 baytlik tasodifiy token. Bazada uning sha256 xeshi saqlanadi, muddati 30 kun.
- **OTP:**
  - 6 xonali kod (`crypto.randomInt`), bazada `sha256(code + target)` saqlanadi;
  - muddati 5 daqiqa, 5 ta urinish, qayta yuborish uchun 30 soniya kutish;
  - maqsadlar: `register | login | reset`.
- **Bir martalik tasdiq tokeni:** kod to'g'ri bo'lsa `verifyToken` beriladi. U ro'yxatdan o'tish (`/auth/register`) va parolni tiklash (`/auth/reset`) uchun bir marta ishlatiladi.
- **Telefon normallashtirish:** 9 yoki 12 raqam `+998XXXXXXXXX` ko'rinishiga keltiriladi.
- **Agent portali:** login yo'q, 16 baytlik tasodifiy token bilan kiriladi. Token faqat bitta so'rovga ruxsat beradi.

### 6.4 API yo'llari

Barcha yo'llar `/api` prefiksi bilan. 🔒 — `Authorization: Bearer <token>` talab qilinadi.

**Umumiy va autentifikatsiya**
| Metod | Yo'l | Tavsif |
|---|---|---|
| GET | `/health` | holat, test rejimlari, SMS/Telegram ulanganmi |
| POST | `/otp/send` | `{ target, purpose, channel }` → kod yuborish (`devCode` test rejimida) |
| POST | `/otp/verify` | `{ target, purpose, code }` → `{ verifyToken }` |
| POST | `/auth/register` | `{ verifyToken, phone, name, email?, password, type, variant?, ref?, data? }` |
| POST | `/auth/login` | `{ login (telefon/email), password }` |
| POST | `/auth/otp-login` | `{ verifyToken, target }` — SMS/Telegram kod bilan kirish |
| POST | `/auth/reset` | `{ verifyToken, target, password }` — parolni tiklash; barcha eski sessiyalar o'chiriladi |
| POST 🔒 | `/auth/logout` | sessiyani o'chirish |

Kirish yo'llari `{ token, account, data, version, updatedAt }` qaytaradi.

**Hisob va ma'lumotlar**
| Metod | Yo'l | Tavsif |
|---|---|---|
| GET 🔒 | `/me` | hisob va ma'lumotlar |
| PATCH 🔒 | `/me` | `{ name?, email? }` |
| POST 🔒 | `/me/password` | `{ old, new }` |
| DELETE 🔒 | `/me` | hisobni va barcha ma'lumotlarni o'chirish |
| PUT 🔒 | `/data` | `{ data: AppData }` — `kind` hisob turiga mos bo'lishi shart |

**Tariflar va to'lovlar**
| Metod | Yo'l | Tavsif |
|---|---|---|
| POST 🔒 | `/billing/checkout` | `{ plan, months, method }` → `pending` holatidagi hisob-faktura |
| POST 🔒 | `/billing/confirm` | `{ invoiceId }` — to'lovni tasdiqlash (`DEV_PAYMENTS=1` da) va tarifni yoqish |
| POST 🔒 | `/billing/cancel` | hisob-fakturani bekor qilish |
| GET 🔒 | `/billing/invoices` | oxirgi 50 ta hisob-faktura |
| POST 🔒 | `/promo/apply` | `HISOBON2026` (+30 kun), `AISTORM` (+14 kun); har biri bir marta |
| GET 🔒 | `/referrals` | taklif kodi va taklif qilinganlar |

Narxlar (so'm/oy): start 99 000, standard 199 000, business 299 000, premium 29 000, pro 59 000.
Chegirmalar: 3 oy −10%, 12 oy −20%, 24 oy −30%. Enterprise tarifi faqat so'rov orqali.

**Aloqa va bildirishnomalar**
| Metod | Yo'l | Tavsif |
|---|---|---|
| POST | `/contact` | landing sahifasidagi murojaat formasi |
| POST/GET 🔒 | `/support` | qo'llab-quvvatlashga murojaat / tarix |
| POST 🔒 | `/notify/sms` | `{ recipients: [{ phone, text }] }` — mijozlarga eslatma (200 tagacha) |
| POST 🔒 | `/telegram/link`, `/telegram/unlink`, `/telegram/send` | Telegram chat ID ulash, uzish va xabar yuborish |
| GET 🔒 | `/notifications` | oxirgi 50 ta xabar jurnali |

**Agentlar — do'kon egasi tomoni**
| Metod | Yo'l | Tavsif |
|---|---|---|
| POST 🔒 | `/agents/notify` | `{ orderId, company, portalBase, agent, items[] }` → so'rov yaratadi, SMS, Telegram va agent kabinetiga yuboradi. Javob: `{ id, token, link, delivery }` |
| GET 🔒 | `/agents/orders` | egasining so'rovlari (`items` va `response` bilan) |
| POST 🔒 | `/agents/orders/status` | `{ id, status: 'yetkazildi' \| 'bekor' }` |
| POST 🔒 | `/agents/lookup` | `{ phones[] }` → `{ registered: { phone: name } }` — qaysi agentlarning HISOBON kabineti bor |

**Agentlar — agent tomoni**
| Metod | Yo'l | Tavsif |
|---|---|---|
| GET | `/agent-portal?token=` | portal: so'rov ma'lumoti (login yo'q) |
| POST | `/agent-portal/respond` | `{ token, status: 'tasdiqlandi' \| 'rad', items: [{p, s, confirmed}], deliveryDate, note }` |
| GET 🔒 | `/agent/orders` | agent kabineti: `agent_phone = account.phone` bo'yicha barcha so'rovlar |
| POST 🔒 | `/agent/respond` | `{ id, ... }` — kabinetdan javob (faqat `type = 'agent'`) |

### 6.5 Tashqi kanallar
- **SMS:** Eskiz.uz orqali yuboriladi (`/api/auth/login` dan token olinadi, 401 bo'lsa token yangilanadi). Kalitlar bo'lmasa xabar `[SMS dev]` bilan konsolga yoziladi.
- **Telegram:** `sendMessage` orqali yuboriladi. Token bo'lmasa xabar `[Telegram dev]` bilan konsolga yoziladi.
- Har bir yuborilgan xabar `notifications` jadvaliga holati bilan yoziladi: `sent | failed | dev | saved`.

---

## 7. Agentlar tizimi (yetkazib beruvchi xodimlari)

### 7.1 Tushunchalar
- **Agent** — yetkazib beruvchi kompaniyaning tovar olib keluvchi xodimi. `Agent.supplierId` → `Supplier`.
- **Mahsulotning yetkazib beruvchisi** (`supplierOf`) quyidagi tartibda aniqlanadi:
  1. `product.supplierId`;
  2. mahsulot qatnashgan oxirgi xariddagi `supplierId`;
  3. kategoriyasi mos keladigan yetkazib beruvchi.

### 7.2 Tavsiya etilgan miqdor (`src/screens/biz/agentLogic.ts`)

```
avgDaily    = oxirgi 30 kundagi sotuv / 30        (mahsulot × do'kon)
avgPurchase = oldingi xaridlardagi o'rtacha partiya (mahsulot bo'yicha)
need        = avgDaily × coverDays + min − max(0, stock)     coverDays = settings.agentCoverDays (standart 14)
suggested   = roundUp(max(need, min, avgPurchase × 0.5), 50 dan katta bo'lsa 10 ga, aks holda 5 ga)
```

`lowItemsFor(d, sales, agent, { skipOpen })` agentning yetkazib beruvchisiga tegishli va har bir faol do'konda `low` yoki `out` holatidagi mahsulotlarni qaytaradi. `skipOpen` bo'lsa, ochiq so'rovdagi `mahsulot|do'kon` juftliklari chiqarib tashlanadi — bu takroriy xabar yuborilishining oldini oladi.

### 7.3 Fon jarayoni (`useAgentSync`, `BizApp` ichida)
- **Migratsiya:** eski demo ma'lumotida `agents` bo'lmasa, `demoAgents()` qo'shiladi.
- **Avtomatik xabar:** `products`, `agents` yoki sozlamalar o'zgargach 2 soniya kutiladi. So'ng `auto && active` agentlar uchun yangi kam mahsulotlar bo'lsa `/agents/notify` chaqiriladi. Server bilan aloqa bo'lmasa 60 soniya kutib qayta uriniladi. Sozlamada o'chirish mumkin: `settings.notif.agentAuto === false`.
- **Javoblarni olish:** `/agents/orders` ochiq so'rov bo'lsa har 15 soniyada, aks holda har 60 soniyada so'raladi. `mergeServerOrders()` holatlar, tasdiqlangan miqdorlar va yetkazish vaqtini lokal ma'lumotga qo'shadi. Serverda bor, lokalda yo'q so'rovlarni (agent bizda bo'lsa) ham import qiladi.

### 7.4 So'rov hayot sikli

```
yuborildi ──(agent tasdiqlaydi)──► tasdiqlandi ──(egasi "Omborga qabul qilish")──► yetkazildi
    │                                   │
    ├──(agent rad etadi)──► rad          └──(egasi bekor qiladi)──► bekor
    └──(egasi bekor qiladi)──► bekor
```

- Agent `yuborildi` yoki `tasdiqlandi` holatidagi so'rovga javob bera oladi (tasdiqni yangilash mumkin).
- **"Omborga qabul qilish"** (`receiveOrder`):
  - har bir do'kon uchun alohida `Purchase` yaratadi (narx — mahsulotning `buy` narxi);
  - `stock` ni oshiradi;
  - yetkazib beruvchining `totalSupplied` va (qarzga olinsa) `debt`/`due` maydonlarini yangilaydi;
  - so'rov holatini `yetkazildi` qiladi va serverga ham yuboradi.
- **Agent javobi kelganda:** egasining Telegram'iga xabar boradi (ulangan bo'lsa), aks holda `notifications` ga yoziladi. Ilovada bildirishnoma, menyuda belgi va qalqib chiquvchi xabar chiqadi.

### 7.5 Agentning ikki xil kirish yo'li
1. **Portal havolasi** (`/?agent=TOKEN`) — SMS yoki Telegram xabaridagi havola. Login talab qilinmaydi, faqat shu bitta so'rov ochiladi.
2. **Agent kabineti** — `type = 'agent'` hisob. Do'kon egalari agentni shu **telefon raqami** bilan qo'shsa, `agent_orders.agent_phone` orqali barcha do'konlarning so'rovlari bitta kabinetda ko'rinadi.
   - Bo'limlar: Bosh sahifa, So'rovlar, Mijoz do'konlar, Sozlamalar. So'rovlar har 15 soniyada yangilanadi.
   - Egasi tomonida bunday agent "Kabinet" belgisi bilan ko'rinadi (`/agents/lookup`). Unga SMS yoki Telegram kanali yoqilmagan bo'lsa ham so'rov yuborish mumkin.

Portal havolasining asosi (`portalBase`): web'da `window.location.origin`, native'da `API_BASE` dagi `:4000` o'rniga `:8081`.

---

## 8. Rollar

`settings.users[]` dagi rollar: Tadbirkor, Buxgalter, Omborchi, Kassir, Sotuvchi, **Agent**.
Ruxsatlar jadvali `src/screens/biz/Settings.tsx` → `ROLE_PERMS`.

> Hozircha rollar **ma'lumot va ko'rsatish darajasida** ishlaydi (ruxsatlar matritsasi UI'da ko'rsatiladi). Biznes hisobidagi foydalanuvchilar alohida login qila olmaydi va serverda rolga asoslangan cheklov yo'q. Mustaqil login va kabinetga ega bo'lgan yagona tashqi rol — Agent (hisob turi `agent`).

---

## 9. Testlash

Avtomatik testlar Playwright (`playwright-core` + o'rnatilgan Chrome, headless) bilan yozilgan. Skriptlar loyiha repozitoriysida emas, alohida ishchi papkada turadi.

| Skript | Tekshiradi |
|---|---|
| `e2e.js` | 16 ta stsenariy: landing sahifalari, murojaat formasi, kirill rejimi, ro'yxatdan o'tish (OTP), kassa va savdo, to'lov va promokod, sinxronlash va sessiyani tiklash, parolni tiklash, OTP bilan kirish |
| `agent.js` | avtomatik xabar → portal havolasi → agent tasdiqlaydi → egasi ko'radi → omborga qabul |
| `agent2.js` | demo agent kabineti, tasdiqlash, egasi tomonida import va "Kabinet" belgisi, yangi agentni ro'yxatdan o'tkazish |
| `audit.js` | barcha 47 ta ekranni telefon kengligida ochib, ekrandan chiqib ketgan elementlarni qidiradi (`W=390`, `W=360`, `W=600`) |
| `tbl.js` | 1366, 1100 va 820 px kengliklarda jadvallarda gorizontal scroll yo'qligi |

Hozirgi holat:
- TypeScript xatosiz;
- `e2e` 16/16 o'tadi;
- telefon o'lchami tekshiruvida (390 px) xato topilmadi;
- `agent.js` ikkala kenglikda o'tadi, `agent2.js` 1366 px da to'liq o'tadi;
- `agent2.js` qayta ishga tushirilganda (390 px) demo so'rov avvalgi sinovda tasdiqlanganligi sababli to'xtaydi. Bu test ma'lumoti muammosi, ilova xatosi emas.

---

## 10. Ma'lum cheklovlar va keyingi qadamlar

| # | Cheklov | Tavsiya |
|---|---|---|
| 1 | **Sinxronlash "oxirgi yozuv g'olib" tamoyilida.** `PUT /data` butun hujjatni yozadi, `version` tekshirilmaydi. Bitta hisobga ikki qurilmadan bir vaqtda yozilsa, ma'lumot yo'qolishi mumkin | `version` bo'yicha optimistik blokirovka (409) yoki yozuvlar darajasidagi API |
| 2 | Butun `AppData` bitta JSON hujjat — ma'lumot ko'paygani sari so'rov hajmi o'sadi | savdolar va xaridlarni alohida jadvallarga ajratish |
| 3 | To'lovlar test rejimida (`DEV_PAYMENTS=1`) — Click va Payme ulanmagan | merchant ma'lumotlari bilan Click/Payme callback'larini ulash |
| 4 | SMS va Telegram kalitlarsiz faqat konsolga yoziladi | `.env` ga Eskiz va bot tokenini qo'shish |
| 5 | Sessiya tokeni `AsyncStorage` da (shifrlanmagan) | native'da `expo-secure-store` |
| 6 | CORS `*`, OTP'dan tashqari yo'llarda so'rovlar sonini cheklash (rate limit) yo'q | ishlab chiqarishda domen bo'yicha CORS va rate limit |
| 7 | Rollar serverda majburiy emas (8-bo'lim) | xodimlar uchun alohida sessiya va rolga asoslangan tekshiruv |
| 8 | Agent portali havolasi lokal IP bilan yaratiladi — faqat shu tarmoq ichida ishlaydi | serverni ommaviy domenga joylashtirish (HTTPS) |
| 9 | Navigatsiya o'zimizning kontekst orqali (Expo Router emas) — URL va brauzerning "orqaga" tugmasi ekranlarni boshqarmaydi | Expo Router'ga ko'chirish (`src/app/`) |
| 10 | Asosiy sinovlar web'da o'tkazilgan; Android bandl eksport qilinadi, lekin haqiqiy qurilmada to'liq sinalmagan | EAS development build bilan qurilmada sinash |
| 11 | Demo savdolar klientda har safar generatsiya qilinadi va serverga yozilmaydi | demo uchun muammo emas; haqiqiy hisoblarda faqat real savdolar saqlanadi |
