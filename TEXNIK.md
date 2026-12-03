# HISOBON — texnik hujjat

Do'konlar uchun AI tahlil va hisobot platformasi. Bir egada bir yoki bir nechta filial bo'ladi.

Ma'lumot uch manbadan keladi:
- o'z kassamiz;
- do'konda ishlab turgan tizimlar: 1C, SQL baza, webhook, Excel/CSV;
- yetkazib beruvchi agentlari.

Asosiy qiymat — shu ma'lumotlardan **to'liq va to'g'ri hisobot hamda statistik tahlil**. Tashqi AI va tizimlar ularni MCP yoki REST orqali oladi.

Hujjat dasturchilar uchun.

---

## 1. Texnologiyalar

| Qatlam | Texnologiya |
|---|---|
| Ilova | Expo SDK 58, React 19.3, React Native 0.88, react-native-web, TypeScript 6 |
| Grafika | react-native-svg, expo-linear-gradient, @expo/vector-icons |
| Klient xotirasi | @react-native-async-storage/async-storage |
| Backend | Node.js 24 (`node:http`, `node:sqlite`, `node:zlib`, `node:crypto`) |
| SQL ulagichlar | `pg`, `mysql2`, `mssql` (faqat serverda, dinamik `import`), SQLite — `node:sqlite` |
| Umumiy kod | `shared/*.ts` — Metro (ilova) va Node 24 (server; TypeScript to'g'ridan-to'g'ri, type stripping) |
| Tashqi | Eskiz.uz (SMS), Telegram Bot API — ixtiyoriy |

Node **22.18+** (yoki 24) shart: server `shared/*.ts` fayllarini kompilyatsiyasiz import qiladi. Shuning uchun u yerda faqat "o'chiriladigan" TypeScript sintaksisi ishlatiladi: enum va parameter properties yo'q, turlar `import type` bilan olinadi, importlarda `.ts` kengaytmasi yoziladi.

---

## 2. Ishga tushirish

```bash
npm install
npm run dev          # backend :4000 + Expo web :8081
npm run server       # faqat backend
npx tsc --noEmit     # TypeScript tekshiruvi
```

`server/.env` (namuna — `.env.example`):

| O'zgaruvchi | Vazifasi |
|---|---|
| `PORT` | backend porti (4000) |
| `DB_FILE` | SQLite fayli (`server/data/hisobon.db`) |
| `HISOBON_SECRET` | integratsiya maxfiy sozlamalarini shifrlash kaliti. Berilmasa, `server/data/secret.key` avtomatik yaratiladi |
| `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, `ESKIZ_FROM` | SMS |
| `TELEGRAM_BOT_TOKEN` | Telegram |
| `DEV_CODES`, `DEV_PAYMENTS` | test rejimi (OTP kod ekranda, test to'lov) |
| `EXPO_PUBLIC_API_URL` (klient, yig'ish vaqtida) | backend manzili. Ilovada "Server: …" orqali keyin ham o'zgartiriladi |

Rollar va demo hisoblar (parol `demo1234`, server ishga tushganda yaratiladi):

| Rol | Hisob turi | Telefon | ID | Menyu |
|---|---|---|---|---|
| Tadbirkor (do'kon egasi) | `biz`, `variant: small` | +998901112233 | `demo-small` | soddalashtirilgan; filial 2 tadan ko'p bo'lsa "Filiallar" qo'shiladi |
| Korporativ mijoz | `biz`, `variant: corp` | +998901234567 | `demo-biz` | to'liq (filiallar, ombor, xodimlar, xarajatlar, mijozlar, yetkazib beruvchilar) |
| Jismoniy shaxs | `personal` | +998907654321 | `demo-personal` | shaxsiy moliya (`src/screens/personal/`) |
| Agent | `agent` | +998901112244 | `demo-agent` | agent kabineti |

AI tahlil, Kassa, Integratsiyalar va MCP ikkala biznes rolida ham ishlaydi.

---

## 3. Tuzilma

```
App.tsx                         LangProvider → StoreProvider → SalesProvider → Root
shared/                         ILOVA VA SERVER UCHUN UMUMIY (TypeScript)
  core.ts                       sana, sumBy, groupSum, mulberry32, mean/stdev
  demo.ts                       deterministik demo-savdo generatori
  analytics.ts                  statistik tahlil dvigateli ("AI tahlil")
server/
  index.mjs                     auth, OTP, hisob, data, sales, billing, agentlar, HTTP
  integrations.mjs              1C / SQL / webhook / CSV, normalizatsiya, jadval, jurnal, inbox
  mcp.mjs                       API tokenlar, REST v1, MCP (Streamable HTTP)
  public/HISOBON.apk            Android APK (GET /apk)
src/
  store.tsx                     sessiya, do'kon hujjati (AppData) sinxroni, useBiz()
  sales.tsx                     savdolar: server jadvalidan yuklash, kesh, oflayn navbat (outbox)
  api.ts                        fetch-wrapper, server manzili (o'zgartiriladi)
  components/ui.tsx, charts.tsx, Shell.tsx, Connect.tsx
  screens/auth/Auth.tsx         landing, kirish, ro'yxatdan o'tish (Do'kon egasi / Agent), server manzili
  screens/biz/
    AiTahlil.tsx                AI tahlil (asosiy bo'lim)
    Integrations.tsx            integratsiyalar, CSV import ustasi, API va MCP
    Kassa.tsx                   kassa (smena, chek, qaytarish, X/Z)
    useInboxSync.ts             integratsiyadan kelgan mahsulot/qoldiqni qo'llash
    Agents.tsx, agentLogic.ts, useAgentSync.ts
    metrics.ts                  ekranlar uchun tezkor hisoblar (useMetrics)
    … Home, Stores (Filiallar), Sales, Products, Warehouse, Purchases, Employees, Expenses, Finance,
      Customers, Suppliers, Debts, Reports, Settings, Tariff
  screens/agent/AgentApp.tsx, AgentPortal.tsx
```

---

## 4. Ma'lumotlar arxitekturasi

Ma'lumot ikki xil saqlanadi:

| Nima | Qayerda | Kim yozadi |
|---|---|---|
| Do'kon hujjati (`BizData`): filiallar, mahsulotlar, qoldiq, xarid, xarajat, mijoz, yetkazib beruvchi, xodim, agent, smenalar, sozlamalar | `data` jadvali (bitta JSON) | faqat ilova (`PUT /api/data`, 600 ms debounce) |
| **Savdolar** (kassa, integratsiya, import) | `sales` jadvali (har bir chek alohida qator) | ilova (`POST /api/sales`) va server integratsiyalari |
| Integratsiyadan kelgan mahsulot/qoldiq o'zgarishlari | `inbox` jadvali (navbat) | server → ilova qo'llaydi → `ack` |

**Nega savdolar alohida?** Savdolar soni minglab va yuz minglab bo'ladi. Ularni hujjat ichida saqlansa, har bir tahrirda butun hujjat qayta yuborilardi. Bundan tashqari, integratsiyalar savdo yozganda ilova bilan to'qnashuv bo'lardi.

**Nega mahsulot o'zgarishlari navbatda?** Hujjatni faqat bitta yozuvchi — ilova — o'zgartiradi. Server hujjatga to'g'ridan-to'g'ri yozmaydi, shuning uchun "oxirgi yozuv g'olib" muammosi bu yerda yuzaga kelmaydi.

### 4.1 Savdo (`Sale`)
```ts
{ id, s /*filial*/, t, no, items: [{ p, q, pr }], total, pay,
  pays?: [{ k, a }], disc?, ret?, ref?, shift?, cashier?, customerId?,
  src?: 'pos' | 'demo' | 'csv' | '1c' | 'sql' | 'webhook' | 'manual', ext? }
```
- **Qaytarish** — `ret: true`, `q` va `total` manfiy, `ref` asl chekka ishora qiladi. Shuning uchun yig'indilar qaytarishni avtomatik ayiradi.
- **Integratsiya cheki ID** — `<integratsiya_id>:<tashqi_id>`. Qayta yuborilgan chek yangilanadi, takrorlanmaydi (`INSERT OR REPLACE`, `UNIQUE(account_id, id)`).

### 4.2 Savdolarni yuklash (`src/sales.tsx`)
- `GET /api/sales?after=<seq>` bosqichma-bosqich, 10 000 tadan yuklanadi. Javob 32 KB dan katta bo'lsa gzip bilan siqiladi.
- Yuklangan savdolar `AsyncStorage` dagi `hisobon:sales:<hisob>` kalitida keshlanadi. Brauzerda joy cheklangan bo'lsa, kesh yozilmaydi.
- Har 30 soniyada yangilari olinadi — integratsiyalardan kelganlari ham shu yo'l bilan ko'rinadi.
- **Oflayn kassa:** yangi savdo darhol ko'rinadi, `hisobon:outbox:<hisob>` navbatiga yoziladi va `POST /api/sales` ga yuboriladi. Xato bo'lsa, 10 soniyada qayta uriniladi.
- **Eski hisoblar:** hujjat ichidagi `sales` bir marta server jadvaliga ko'chiriladi va hujjatdan o'chiriladi.
- **Demo hisob:** savdolar saqlanmaydi. Ular `shared/demo.ts` bilan ilovada ham, serverda ham bir xil generatsiya qilinadi.

### 4.3 Inbox (`useInboxSync`)
- Ilova har 30 soniyada `GET /api/inbox` ni so'raydi va natijani qo'llaydi:
  - `product` — mavjud mahsulotni yangilaydi yoki yangisini yaratadi;
  - `stock` — `product.stock[filial] = qty`.
- Keyingi tsiklda `POST /api/inbox/ack` yuboriladi. Bu vaqtgacha hujjat serverga saqlanib bo'lgan bo'ladi.
- Qayta qo'llash xavfsiz (idempotent).

---

## 5. Kassa (`Kassa.tsx`)

- **Smena** (`BizData.shifts`): `{ s, no, cashier, openedAt, closedAt?, openCash, closeCash?, ops[] }`. Ochiq smenasiz savdo qilib bo'lmaydi.
- **X va Z hisobot** (`shiftReport`): cheklar, savdo, chegirma, qaytarish, sof tushum, to'lov turlari bo'yicha summa.
  - Kutilgan naqd = boshlang'ich naqd + naqd to'lovlar (qaytarish manfiy) + kirim − chiqim.
  - Smena yopilganda sanalgan naqd va farq saqlanadi.
- **Skaner:** klaviatura rejimidagi skaner kod yozib Enter bosadi. Avval aniq shtrix-kod qidiriladi, bo'lmasa yagona qidiruv natijasi olinadi.
- **Chek tuzish:**
  - miqdorni qo'lda kiritish mumkin (kg uchun kasr ham), qoldiqdan oshirib bo'lmaydi;
  - chegirma so'm yoki % da beriladi;
  - aralash to'lov: naqd, karta, QR, qarz (qarz uchun mijoz majburiy);
  - mijoz bergan naqddan qaytim hisoblanadi;
  - chekni kechiktirib, keyin davom ettirish mumkin.
- **Qaytarish:** chek raqami bo'yicha. Qaytarish miqdori sotilganidan (oldingi qaytarishlarni hisobga olib) oshmaydi. Chekdagi chegirma ulushi qaytarishda ham hisobga olinadi.
- **Chek chop etish:** `printHTML(html, 58 | 80)` — yashirin iframe orqali, web/kompyuter kassada. Native ilovada chop etish yo'q.
- **Fiskal modul:** `settings.fiscal = { enabled, provider, deviceId }` — ulanish joyi tayyor, hozir `enabled = false`, chekda "Fiskal bo'lmagan chek" deb yoziladi.

---

## 6. AI tahlil dvigateli (`shared/analytics.ts`)

Til modeli ishlatilmaydi — barcha hisob statistik va qoidaga asoslangan. Bitta funksiya ilova ekrani, PDF hisobot, MCP va REST uchun ishlaydi. Shuning uchun raqamlar hamma joyda bir xil.

Kirish ma'lumoti: `Dataset = { stores, products, sales, expenses }` va `Scope = { from, to, storeId | 'all' }`.

| Funksiya | Hisob |
|---|---|
| `kpis` | tushum (qaytarish ayirilgan), tannarx (`qty × product.buy`; noma'lum bo'lsa narxning 75% i — `unknownCost` da qayd etiladi), yalpi foyda, marja, cheklar (qaytarishsiz), o'rtacha chek, qaytarish ulushi, chegirma, xarajat, sof foyda |
| `compare` | joriy va oldingi **teng uzunlikdagi** davr, har ko'rsatkich bo'yicha % o'zgarish |
| `byStore` | har filial ko'rsatkichlari, ulushi, o'rni, o'zgarishi |
| `byCategory` | kategoriya bo'yicha tushum, foyda, ulush |
| `abcXyz` | **ABC:** tushum bo'yicha tartiblab yig'ma ulush; A < 80%, B < 95%, qolgani C. **XYZ:** haftalik sotuv miqdorining variatsiya koeffitsiyenti (CV); X < 0.5, Y < 1, aks holda Z |
| `heatmap` | hafta kuni × soat bo'yicha tushum va cheklar, eng gavjum vaqt |
| `forecast` | so'nggi 56 kun: hafta kuni mavsumiylik indeksi → mavsumiylikdan tozalangan qatorga chiziqli regressiya → keyingi N kun prognozi, ±1.28σ oraliq (taxminan 80%). **Aniqlik (MAPE):** oxirgi 7 kun yashirilib, model shu kunlarni bashorat qiladi. Bugungi tugallanmagan kun hisobga olinmaydi |
| `stockHealth` | oxirgi 30 kunlik o'rtacha kunlik sotuv va zaxira necha kunga yetishi. Holatlar: `stockout` (0), `risk` (< 7 kun), `ok`, `overstock` (> 90 kun), `dead` (30 kun sotilmagan). Ortiqcha va o'lik zaxira uchun muzlagan kapital = qoldiq × tannarx |
| `anomalies` | 1) filialning kunlik tushumi o'tgan 4 haftaning shu kunlari medianasi bilan solishtiriladi: −40% (−60% xavf), +60%, savdo umuman yo'q. 2) mahsulotning 14 kunlik sotuv tezligi oldingi 28 kunga nisbatan < 40% ga tushgan, ammo zaxirasi bor. 3) qaytarish ulushi > 3% va 1.5 baravar oshgan. 4) chegirma > 5% va 1.5 baravar oshgan |
| `dataQuality` | **hisobot to'g'riligi:** tannarxsiz mahsulot; xarid narxi sotuvdan yuqori; katalogda yo'q mahsulot bilan savdo; manfiy qoldiq; narxi 0 bo'lgan qator; kelajak sanasidagi savdo; takror chek raqami (filial + kun + raqam); faol filialda savdo kelmagan kunlar. Ball: 100 dan muammo og'irligi × log(soni) ayiriladi |
| `insights` | yuqoridagilardan o'zbekcha xulosa va tavsiya: tushum o'zgarishi va sababi (oqim yoki o'rtacha chek), marja, eng yaxshi va eng past filial, A guruhi, tugayotgan A mahsulotlar, muzlagan kapital, gavjum vaqt, prognoz, foydaning taxminiyligi |
| `fullReport` | hammasini bitta tuzilmada qaytaradi |

Tezlik: 30 mingga yaqin savdo, 3 filial, 30 kun — `fullReport` taxminan 150 ms (Node 24).

**Ekran** (`AiTahlil.tsx`) bo'limlari:
- Xulosalar va prognoz grafigi;
- Filiallar (filialni tanlab, uning to'liq tahliliga o'tish mumkin);
- ABC/XYZ matritsa va jadval;
- Vaqt tahlili;
- Zaxira;
- Anomaliyalar;
- Ma'lumot sifati.

Eksport: A4 hisobot (`printA4` → brauzerda "PDF sifatida saqlash"), ABC va filiallar bo'yicha CSV.

---

## 7. Integratsiyalar (`server/integrations.mjs`)

### 7.1 Turlar
| Tur | Yo'nalish | Qanday |
|---|---|---|
| `webhook` | tashqi tizim → HISOBON | `POST /api/ingest`, sarlavha `X-Api-Key: hk_…` (bazada sha256 saqlanadi; kalit bir marta ko'rsatiladi, almashtirish mumkin) |
| `csv` | fayl → HISOBON | ilovada CSV o'qiladi (`;` `,` TAB avtomatik, qo'shtirnoqlar). Ustunlar nom bo'yicha moslashtiriladi (o'zbek, rus, ingliz). Qatorlar chek ID bo'yicha guruhlanib, 2000 tadan `POST /api/integrations/import` ga yuboriladi |
| `1c` | HISOBON ← 1C | OData REST (Basic auth, `$format=json`, 1000 tadan sahifalab). Standart nomlar 1C:Розница uchun: `Catalog_Номенклатура`, `Document_ЧекККМ` (+`Товары`), `Document_ЧекККМВозврат`; hammasi sozlamada o'zgartiriladi |
| `sql` | HISOBON ← kassa bazasi | PostgreSQL / MySQL / MS SQL / SQLite. Foydalanuvchi bergan **faqat SELECT** so'rovlari (tekshiriladi, bitta so'rov). `:since` parametri dialektga mos placeholder'ga almashtiriladi. Savdo so'rovi chek qatorlarini qaytaradi va ular `receipt_id` bo'yicha guruhlanadi |

### 7.2 Standart sxema va normalizatsiya
```json
{ "sales":    [{ "id", "date", "store", "number", "payment", "payments": [{ "type", "amount" }], "discount", "return", "cashier",
                 "items": [{ "code", "barcode", "name", "qty", "price", "sum" }] }],
  "products": [{ "code", "barcode", "name", "category", "unit", "price", "cost", "stock", "store" }],
  "stock":    [{ "code", "barcode", "store", "qty" }] }
```
- **Maydon nomlari:** sinonimlar qabul qilinadi, harf katta-kichikligi farq qilmaydi (`receipt_id`, `sold_at`, `product_code`, `quantity`, …).
- **Sonlar:** `"14 000"`, `"1 250,50"`.
- **Sana:** ISO, `2026-12-02 14:30` (mahalliy vaqt), `02.12.2026 14:30`, Unix (sekund yoki ms).
- **To'lov:** `cash / naqd / наличные → naqd`, `card / безнал / humo → karta`, `click / payme → qr`, `credit / nasiya / долг → hisobdan`.
- **Qaytarish:** `return / is_return / возврат` → miqdor va summa manfiyga o'giriladi.
- **Mahsulotni bog'lash:** `ext_map` (integratsiya + kod) → shtrix-kod → aniq nom → kod HISOBON ID bilan bir xil bo'lsa. Topilmasa, barqaror ID (`x` + sha) yaratiladi va mahsulot inbox orqali katalogga qo'shiladi.
- **Filialni bog'lash:** `storeMap` → filial ID yoki nomi → integratsiyaning standart filiali.

### 7.3 Sinxronlash, xavfsizlik, jurnal
- **Rejalashtiruvchi:** har daqiqada `enabled = 1` bo'lgan 1C va SQL integratsiyalaridan `last_sync + interval` vaqti kelganlarini ishga tushiradi. Bitta integratsiya bir vaqtda faqat bitta oqimda sinxronlanadi.
- **Kursor:** oxirgi chek vaqti. Keyingi so'rovlar 1 soat ustma-ust qilib yuboriladi (takror cheklar upsert bilan yo'qoladi). Birinchi sinxronlashda `initialDays` (90) kunlik tarix olinadi.
- **Maxfiy sozlamalar** (parol va h.k.) **AES-256-GCM** bilan shifrlanadi. API javobida ular `••••••` bo'lib qaytadi va bo'sh/maska qiymat eskisini o'chirmaydi.
- **Jurnal:** `integration_logs` — har integratsiya uchun oxirgi 300 ta yozuv. Holat (`ok | error | syncing`) va oxirgi xato kartochkada ko'rsatiladi.
- **"Ulanishni tekshirish":** namunaviy qatorlar va haqiqiy maydon nomlari qaytadi. 1C va SQL so'rovlarini moslashtirishda shundan foydalaniladi.

### 7.4 Universal REST ulagich (`rest`) — Zimzim va API'si bor boshqa kassa dasturlari
Hech bir tizimning formati kodga yozilmagan — hammasi integratsiya sozlamasida, tizim hujjatiga ko'ra:
- **Avtorizatsiya:** `bearer` | `header` (sarlavha nomi) | `query` (URL parametri) | `basic` | `none`; qo'shimcha sarlavhalar JSON ko'rinishida.
- **Manzillar:** `salesPath`, `productsPath`, `stockPath`. O'zgaruvchilar: `{since}` (oxirgi sinxronlash, format: `iso | datetime | date | unix | unixms`), `{until}`, `{page}`, `{offset}`, `{limit}`, `{cursor}`.
- **Sahifalash:** `none | page | offset | cursor` (keyingi cursor yo'li), sahifa hajmi; ko'pi bilan 200 sahifa.
- **Maydonlar:** javobdagi ro'yxat yo'li (`data.items`) va har bir maydon yo'li nuqta bilan (chek: id, sana, raqam, summa, filial, to'lov, qaytarish, chegirma, kassir, qatorlar; qator: kod, shtrix-kod, nom, miqdor, narx, summa; mahsulot va qoldiq maydonlari).
- **"Ulanishni tekshirish":** har bir manzildan bitta sahifa olib, haqiqiy maydon nomlarini ko'rsatadi.
- Natija standart sxemaga keltirilib, boshqa ulagichlar bilan bir xil normalizatsiyadan o'tadi (7.2).

### 7.5 Jadvallar
`integrations`, `integration_logs`, `ext_map(account_id, integration_id, code → product_id)`, `inbox(seq, account_id, kind, json)`.

### 7.5a Yetkazib beruvchi katalogi va buyurtma berish (`SupplierOrder.tsx`, `agentLogic.ts`)
- `Supplier.catalog: { p, price, minQty, pack, active }[]` — kompaniya nima olib keladi va qaysi narxda; `leadDays`, `deliveryDays` (hafta kunlari), `minOrder`.
- **Buyurtma oynasi:** yetkazib beruvchi + filial → katalogdagi mahsulotlar qoldiq, kunlik sotuv va tavsiya bilan (`orderLines`). Tavsiya = kunlik sotuv × zaxira kunlari + minimal qoldiq − qoldiq, kompaniyaning minimal miqdori va qadog'iga yaxlitlanadi (`fitToCatalog`). Minimal buyurtma summasi tekshiriladi, taxminiy kelish kuni `expectedDelivery` bilan hisoblanadi.
- **Kanal** (`placeSupplierOrder`): agent bo'lsa — agent (kabinet/SMS/Telegram, kompaniya API'si ham bo'lsa u ham); faqat API bo'lsa — kompaniya tizimi; hech biri bo'lmasa — `channel: 'manual'` (buyurtma saqlanadi, kompaniyaga o'zingiz xabar berasiz).
- **Qabul:** ochiq (`yuborildi` yoki `tasdiqlandi`) buyurtma omborga qabul qilinadi; xarid **katalog narxi** (`item.pr`) bilan yoziladi, qoldiq va yetkazib beruvchi qarzi yangilanadi.
- Mahsulotning yetkazib beruvchisi (`supplierOf`): `product.supplierId` → katalogida faol bo'lgan eng arzon kompaniya → oxirgi xarid → kategoriya.
- Kirish nuqtalari: Yetkazib beruvchilar (Tadbirkor menyusida ham), Agentlar, Xaridlar, Ombor.

### 7.6 Yetkazib beruvchi kompaniya tizimi (agentlar ishlatadigan ilova) — chiquvchi integratsiya
`supplier_apis` jadvali: `(account_id, supplier_id) → url, auth (shifrlangan), imzo siri (shifrlangan), enabled, oxirgi holat`.
- Agentga so'rov yaratilganda (`POST /api/agents/notify`) yetkazib beruvchida faol API bo'lsa, HISOBON `POST url` yuboradi:
  `{ event: "order.created", sentAt, data: { order: { id, company, items[], agent }, respond: { url, token }, portalLink } }`.
- Sarlavhalar: `X-Hisobon-Event`, `X-Hisobon-Signature: sha256=HMAC_SHA256(body, sir)` va kompaniya kaliti (masalan `Authorization`).
- Kompaniya tizimi **darhol** javobda `{ status: "tasdiqlandi" | "rad", items: [{ p, s, confirmed }], deliveryDate, note }` qaytarsa, so'rov shu zahoti yopiladi. **Keyinroq** javob berish uchun `respond.url` (`/api/agent-portal/respond`) ga `token` bilan yuboradi.
- `order.delivered` / `order.cancelled` holatlari ham yuboriladi; `ping` — ulanish tekshiruvi.
- API bo'lmasa yoki xato bersa, buyurtma HISOBON kanallari orqali boradi (agent kabineti, SMS, Telegram, portal havolasi).
- Yo'llar: `GET/POST /api/supplier-apis`, `POST /api/supplier-apis/delete`, `POST /api/supplier-apis/test`. UI: Yetkazib beruvchilar → kompaniya kartasi → "Ulash".

---

## 8. API tokenlar, REST v1 va MCP (`server/mcp.mjs`)

- **Token:** `hs_…` — Integratsiyalar → API va MCP bo'limida yaratiladi. Bazada sha256 saqlanadi, `last_used` qayd etiladi. Huquq faqat o'qish uchun, bitta hisobga ko'pi bilan 20 ta.
- **Server ma'lumot to'plami:** hujjat, `sales` jadvali va (demo hisobda) generator. Hujjat versiyasi va oxirgi `seq` bo'yicha keshlanadi.

### 8.1 Vositalar (MCP tools = REST v1)
| Vosita | Vazifasi |
|---|---|
| `list_stores` | filiallar |
| `get_report` | KPI (oldingi davr bilan), xulosalar, filiallar, kategoriyalar, prognoz, ma'lumot sifati |
| `sales_summary` | `group_by: none \| day \| store \| category` |
| `top_products` | `by: revenue \| qty \| profit`, `limit` |
| `abc_analysis` | ABC/XYZ matritsa va ro'yxat |
| `forecast` | `days` (≤ 60), oraliq, xato, mavsumiylik |
| `stock_status` | `status: problem \| all \| stockout \| risk \| dead \| overstock` |
| `anomalies` | anomaliyalar |
| `compare_stores` | filiallar reytingi |
| `sales_by_time` | hafta kuni va soat |
| `data_quality` | hisobot to'g'riligi |
| `profit_and_loss` | foyda va zarar (P&L): `by: month \| store` |
| `find_product` | nom, shtrix-kod yoki ID bo'yicha: narx, qoldiq, 30 kunlik sotuv |

Umumiy parametrlar:
- `period`: `today | yesterday | 7d | 30d | 90d | month | lastMonth | quarter | year`, yoki `from` / `to` (`YYYY-MM-DD`);
- `store`: filial ID yoki nomi.

### 8.2 REST
- `GET /api/v1/tools` — vositalar sxemasi;
- `GET /api/v1/<vosita>?…` — natija JSON, `Authorization: Bearer hs_…`.

### 8.3 MCP
- **Transport:** Streamable HTTP, `POST /mcp`, JSON-RPC 2.0. Paketli so'rov ham qabul qilinadi.
- **Usullar:**
  - `initialize`: mijoz versiyasi qo'llansa o'sha qaytadi (`2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`), aks holda eng yangisi. Javobda `capabilities.tools`, `serverInfo`, `instructions` va `Mcp-Session-Id` sarlavhasi bo'ladi;
  - `notifications/*` → 202;
  - `ping`, `tools/list`;
  - `tools/call` → `content[text]` + `structuredContent`. Vosita xatosi `isError: true` bilan qaytadi.
- **Xatolar:** noma'lum usul → `-32601`; tokensiz → HTTP 401 va `WWW-Authenticate: Bearer`.
- **Cheklovlar:** `GET /mcp` → 405 (SSE oqimi yo'q), `DELETE /mcp` → 204. Server holatsiz (stateless).

Ulash:
```bash
claude mcp add --transport http hisobon http://<server>:4000/mcp --header "Authorization: Bearer hs_..."
```

### 8.4 Foyda va zarar (`pnl` — `shared/analytics.ts`)
Tushum (chegirmagacha) − chegirmalar − qaytarishlar = **sof tushum**; − sotilgan tovar tannarxi = **yalpi foyda** (marja %); − xarajatlar (Xarajatlar bo'limidagi turlar bo'yicha, ish haqi ham) = **sof foyda (zarar)** va sof marja. Ustunlar oylar yoki filiallar; jami ikkala kesimda bir xil. Tannarxi noma'lum savdo ulushi (`unknownCostShare`) alohida ko'rsatiladi. UI: AI tahlil → Foyda-zarar (Excel, A4 PDF).

### 8.5 AI yordamchi — Claude (`server/ai.mjs`)
- `@anthropic-ai/sdk`, `client.beta.messages.toolRunner`, model **`claude-opus-5-5`**, `output_config.effort: "medium"`, `max_iterations: 8`, `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`) — xavfsizlik filtri rad etsa, server zaxira modelga o'tadi.
- **Raqamlarni Claude hisoblamaydi:** unga MCP'dagi 13 ta vosita (`get_report`, `profit_and_loss`, `compare_stores`, …) beriladi; tizim ko'rsatmasi har bir raqamni vositadan olishni talab qiladi. Javobda qaysi vositalar ishlatilgani ko'rsatiladi.
- Kalit: hisob bo'yicha (`ai_settings`, AES-GCM) yoki server `ANTHROPIC_API_KEY`. Yo'llar: `GET /api/ai/status`, `POST /api/ai/key`, `POST /api/ai/ask { messages, period, store }`.
- Xatolar SDK sinflari bo'yicha: noto'g'ri kalit, ruxsat yo'q, so'rovlar chegarasi, aloqa yo'q; `stop_reason: "refusal"` alohida.
- Har bir savol kalit egasining Anthropic hisobidan to'lanadi; savol va hisobot natijalari Anthropic'ga yuboriladi.

---

## 9. Boshqa backend bo'limlari (`server/index.mjs`)

- **Auth:**
  - parollar `scrypt` bilan xeshlanadi;
  - sessiya 30 kun, bazada sha256 saqlanadi;
  - OTP: 6 xonali, 5 daqiqa, 5 urinish, qayta yuborish 30 soniyadan keyin. Tasdiqlangach bir martalik `verifyToken` (15 daqiqa) beriladi.
- **Hisob turlari:** `biz` (do'kon egasi) va `agent`. Eski `personal` hisoblar kira olmaydi (410 yoki 401).
- **Yo'llar:**
  - `/api/me`, `/api/data`, `/api/sales`;
  - billing: start 99 000, standard 199 000, business 299 000 so'm/oy; 3, 12 va 24 oyga 10, 20 va 30% chegirma; promokodlar;
  - agentlar: `agents/notify`, portal, agent kabineti;
  - SMS va Telegram.
- **APK:** `GET /apk` — `server/public/HISOBON.apk`.
- **CORS:** `*`. Ruxsat etilgan sarlavhalar: `Authorization`, `X-Api-Key`, `Mcp-Session-Id`, `Mcp-Protocol-Version`.

---

## 10. Testlar

Playwright (`playwright-core` + Chrome) va Node skriptlari — ishchi papkada, repozitoriyda emas.

| Skript | Tekshiradi | Natija |
|---|---|---|
| `apitest.mjs` | tokenlar, MCP protokoli (initialize, notifications, tools/list, tools/call, xato, paketli so'rov), REST v1, webhook (takrorlanmaslik, qaytarish, ruscha to'lov nomi, inbox), CSV import, SQL (SQLite; SELECT bo'lmagan so'rov rad etiladi, filial nom bo'yicha), 1C (soxta OData; noto'g'ri parol), jurnal | 30/30 |
| `e2e.js` | landing, murojaat, kirill, ro'yxatdan o'tish (Do'kon egasi), mahsulot qo'shish → smena → kassada savdo → serverda, sessiya tiklanishi, to'lov, promokod, parol tiklash, OTP bilan kirish | 16/16 |
| `kassa.js` | smena, skaner, chegirma, karta to'lovi, chek, qaytarish, Z-hisobot, serverga yozilishi | asosiy qadamlar o'tgan; bitta tekshiruv ("Z-hisobotda 1 ta qaytarish") test ma'lumoti sababli FAIL |
| `integ.js` | inbox mahsuloti katalogda, integratsiyalar ro'yxati, CSV ustasi (avtomatik moslashtirish), token va MCP buyrug'i | o'tgan |
| `agent.js`, `agent2.js` | agentga avtomatik so'rov → portal yoki kabinetda tasdiq → omborga qabul | o'tgan |
| `audit.js` (390 px) | 36 ekranda gorizontal chetga chiqish | xato yo'q |

---

## 11. Ma'lum cheklovlar

| # | Cheklov | Keyingi qadam |
|---|---|---|
| 1 | Do'kon hujjati (mahsulotlar va boshqalar) "oxirgi yozuv g'olib" tamoyilida — bir vaqtda ikki qurilmadan tahrir qilinsa, biri yo'qolishi mumkin. Savdolar bu muammodan xoli | `version` bo'yicha optimistik blokirovka yoki mahsulotlarni ham alohida jadvalga o'tkazish |
| 2 | 1C ulagichi haqiqiy 1C bazasida sinalmagan — faqat soxta OData server bilan. Obyekt va maydon nomlari konfiguratsiyaga bog'liq | birinchi mijoz bazasida "Ulanishni tekshirish" orqali moslashtirish |
| 3 | PostgreSQL, MySQL va MS SQL drayverlari o'rnatilgan va yuklanadi, lekin haqiqiy serverlarda sinalmagan (SQLite sinalgan) | sinov bazalarida tekshirish |
| 4 | Excel (.xlsx) to'g'ridan-to'g'ri o'qilmaydi — CSV kerak | xlsx o'quvchi qo'shish |
| 5 | Tannarx — mahsulotning joriy `buy` narxi, tarixiy emas | partiya yoki o'rtacha tannarx (FIFO/AVG) |
| 6 | Fiskal modul (OFD) ulanmagan; cheklar fiskal emas | sertifikatlangan provayder bilan integratsiya |
| 7 | Rollar serverda majburiy emas, kassirlar alohida login va PIN'siz ishlaydi | xodimlar uchun sessiya va PIN |
| 8 | MCP va REST faqat o'qish uchun. Server lokal tarmoqda, http orqali ishlaydi | ommaviy domen + HTTPS, rate limit, OAuth (MCP auth spetsifikatsiyasi) |
| 9 | Brauzerdagi savdo keshi localStorage hajmiga sig'masa yozilmaydi (har ochilishda serverdan qayta yuklanadi) | IndexedDB |
| 10 | Chek chop etish faqat web/kompyuter kassasida | Android uchun Bluetooth/ESC-POS printer |
| 11 | Claude yordamchisi haqiqiy kalit bilan sinalmagan (kalitsiz holat va xatolar sinalgan) | kalit kiritib, savol-javob sifatini baholash (eval) |
| 12 | Universal REST ulagich va kompaniya tizimi faqat soxta serverlar bilan sinalgan; Zimzim API hujjati yo'q | hujjat kelganda Zimzim uchun tayyor shablon |
