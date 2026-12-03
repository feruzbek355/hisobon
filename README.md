# HISOBON — do'konlar uchun AI tahlil va hisobot platformasi (React Native / Expo)

Rollar: **Tadbirkor**, **Korporativ**, **Jismoniy shaxs**, **Agent**. Biznes rollarida bir egada bir yoki bir nechta filial bo'ladi, har bir filial bo'yicha alohida va umumiy hisobot chiqadi.

- **AI tahlil** (asosiy yo'nalish): xulosa va tavsiyalar, 14 kunlik prognoz (aniqlik bilan), filiallarni solishtirish, ABC/XYZ, hafta kuni × soat faolligi, anomaliyalar, zaxira salomatligi (muzlagan kapital), ma'lumot sifati, A4 PDF hisobot.
- **Integratsiyalar**: do'konda ishlab turgan tizimlardan ma'lumot olish — 1C (OData), SQL baza (PostgreSQL / MySQL / MS SQL / SQLite), webhook / REST, Excel/CSV.
- **API va MCP**: tashqi AI (Claude va boshqalar) va tizimlar shaxsiy token bilan hisobotlarni so'raydi.
- **Kassa**: smena (X/Z hisobot), kassir, shtrix-kod skaneri, chegirma, aralash to'lov, qaytarish, kechiktirilgan cheklar, chek chop etish (58/80 mm). Fiskal modul (OFD) hozircha ulanmagan.
- Mahsulotlar, ombor, xaridlar, xodimlar, xarajatlar, mijozlar/qarzdorlik, yetkazib beruvchilar, **agentlar**, hisobotlar, tariflar.

To'liq texnik tavsif: [TEXNIK.md](TEXNIK.md).

## Ishga tushirish

```bash
npm install
npm run dev               # backend (http://localhost:4000) + web (http://localhost:8081)
npm run server            # faqat backend
```

Node.js **22.18+ / 24** kerak: backend `node:sqlite` va TypeScript fayllarini (umumiy `shared/` modul) to'g'ridan-to'g'ri ishga tushiradi.

## Rollar va demo hisoblar (parol `demo1234`)

| Rol | Telefon | Nima uchun |
|---|---|---|
| Tadbirkor (do'kon egasi) | +998 90 111 22 33 | soddalashtirilgan menyu: AI tahlil, kassa, savdo, tovarlar, xarid, agentlar, integratsiyalar |
| Korporativ mijoz | +998 90 123 45 67 | to'liq menyu: filiallar, ombor, xodimlar, xarajatlar, mijozlar, yetkazib beruvchilar va h.k. |
| Jismoniy shaxs | +998 90 765 43 21 | shaxsiy moliya: daromad, xarajat, byudjet, maqsadlar, to'lovlar |
| Agent (yetkazib beruvchi) | +998 90 111 22 44 | do'konlardan kelgan so'rovlarni tasdiqlash |

Kirish sahifasida "Tadbirkor", "Korporativ", "Shaxsiy" va "Agent" demo tugmalari bor.

## Integratsiya va MCP — tez boshlash

1. **Integratsiyalar → Yangi integratsiya** → tizim turini tanlang.
   - Webhook: berilgan `X-Api-Key` bilan `POST /api/ingest` ga JSON yuboring (format: Integratsiyalar → Ma'lumot formati).
   - 1C: OData manzili, login/parol; "Ulanishni tekshirish" haqiqiy maydon nomlarini ko'rsatadi.
   - SQL: faqat o'qish huquqli foydalanuvchi va `SELECT` so'rovlar (`:since` — oxirgi sinxronlash vaqti).
   - CSV: faylni tanlang, ustunlar avtomatik moslashtiriladi.
2. **Integratsiyalar → API va MCP** → token yarating, so'ng:

```bash
claude mcp add --transport http hisobon http://<server>:4000/mcp --header "Authorization: Bearer hs_..."
curl "http://<server>:4000/api/v1/get_report?period=30d" -H "Authorization: Bearer hs_..."
```

## Test rejimi

SMS (Eskiz) va Telegram kalitlari bo'lmasa, kodlar ekranda ko'rsatiladi, xabarlar server jurnaliga yoziladi. To'lovlar `DEV_PAYMENTS=1` da test rejimida tasdiqlanadi. Sozlamalar: `server/.env.example`.
