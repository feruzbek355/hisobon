# HISOBON — moliyaviy texnologiyalar platformasi (React Native / Expo)

Ikki rejimli ilova:
- **Tadbirkor** — mayda do'kon uchun soddalashtirilgan versiya: sotuvlar, xaridlar, tovarlar (ombor), moliyaviy natija, hisobotlar, to'lovlar, sozlamalar.
- **Korporativ** — do'konlar, kassa (POS), mahsulotlar, ombor, xaridlar, xodimlar va ish haqi, xarajatlar, daromad va foyda, mijozlar/qarzdorlik, yetkazib beruvchilar, to'lovlar va eslatmalar, hisobotlar, tahlil va prognoz, sozlamalar, tariflar.
- **Shaxsiy moliya (Jismoniy shaxs)** — daromadlar, xarajatlar, byudjet, moliya tahlili, maqsadlar, hisobotlar, to'lovlar va eslatmalar, sozlamalar, premium.

## Ishga tushirish

```bash
npm install
npm run dev               # backend (http://localhost:4000) + web (http://localhost:8081) birga
# yoki alohida:
npm run server            # faqat backend
npx expo start --web      # faqat frontend
npx expo start            # telefonda: Expo Go orqali QR kodni skanerlang (backend shu kompyuterda ishlashi kerak)
```

Node.js 22.5+ kerak (backend ichki `node:sqlite` dan foydalanadi, qo'shimcha kutubxona yo'q).

## Backend (`server/index.mjs`)

Ma'lumotlar bazasi: `server/data/hisobon.db` (SQLite). Sozlamalar: `server/.env.example` ni `server/.env` ga nusxalang.

| Bo'lim | Endpointlar |
|---|---|
| Tasdiqlash kodlari | `POST /api/otp/send`, `POST /api/otp/verify` |
| Kirish / ro'yxat | `POST /api/auth/register`, `/auth/login`, `/auth/otp-login` (SMS/Telegram/Google), `/auth/reset`, `/auth/logout` |
| Profil | `GET/PATCH/DELETE /api/me`, `POST /api/me/password` |
| Ma'lumotlar | `PUT /api/data` (har bir o'zgarish avtomatik sinxronlanadi) |
| To'lovlar | `POST /api/billing/checkout`, `/billing/confirm`, `/billing/cancel`, `GET /billing/invoices`, `POST /api/promo/apply`, `GET /api/referrals` |
| Xabarlar | `POST /api/contact`, `GET/POST /api/support`, `POST /api/notify/sms`, `/telegram/link`, `/telegram/unlink`, `/telegram/send` |

**Test rejimi:** SMS provayder (Eskiz.uz) sozlanmagan bo'lsa, tasdiqlash kodi ekranda ko'rsatiladi va SMS/Telegram xabarlari server jurnaliga yoziladi.
Click/Payme ulanmaguncha tarif to'lovlari test rejimida tasdiqlanadi (`DEV_PAYMENTS=1`).
Haqiqiy rejim uchun `.env` da `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, `TELEGRAM_BOT_TOKEN` ni to'ldiring, `DEV_CODES=0`, `DEV_PAYMENTS=0` qiling.

## Demo hisoblar

| Rejim | Telefon | Parol |
|---|---|---|
| Tadbirkor (bitta do'kon, yorug' tema) | +998 90 111 22 33 | demo1234 |
| Korporativ (ko'p do'kon, qorong'i tema) | +998 90 123 45 67 | demo1234 |
| Shaxsiy | +998 90 765 43 21 | demo1234 |

Kirish sahifasidagi **"Tadbirkor"** / **"Korporativ"** / **"Shaxsiy"** demo tugmalari bilan bir bosishda kirish mumkin.
Tarif promokodlari: `HISOBON2026` (+30 kun), `AISTORM` (+14 kun) — har biri bir marta. Til: lotin / kirill (kirish sahifasi yoki profil menyusidan).

## Tuzilishi

```
App.tsx                    ildiz: tema, sessiya, Biznes/Shaxsiy tanlovi
src/store.tsx              sessiya, serverga sinxronlash, oflayn kesh
src/api.ts                 backend mijozi
src/i18n.tsx               lotin/kirill
src/components/Connect.tsx to'lov, Telegram, yordam markazi
server/index.mjs           backend (Node.js + SQLite)
src/seed.ts                demo ma'lumotlar generatori
src/components/ui.tsx      Card, StatCard, Table, FormModal, Select, Toast...
src/components/charts.tsx  SVG grafiklar (Line, Bar, Donut, Sparkline)
src/components/Shell.tsx   sidebar + header (moslashuvchan)
src/screens/auth           kirish va 4 bosqichli ro'yxatdan o'tish
src/screens/biz            biznes sahifalari + metrics.ts (hisob-kitoblar)
src/screens/personal       shaxsiy moliya sahifalari
```

Ma'lumotlar serverda saqlanadi; qurilmada faqat oflayn kesh bo'ladi. Excel eksport — CSV fayl, PDF — brauzerning chop etish oynasi orqali.

## Agentlar (yetkazib beruvchi xodimlari)

Agent — yetkazib beruvchi kompaniyaning tovar olib keluvchi xodimi (Yetkazib beruvchilar → kompaniya → Agentlar).

1. Mahsulot "Kam qoldi" yoki "Tugagan" holatiga tushganda, shu mahsulotning yetkazib beruvchisiga biriktirilgan agentga xabar ketadi (SMS va/yoki Telegram). "Avto xabar" yoqilgan bo'lsa — avtomatik.
2. Xabarda: qoldiq, o'rtacha kunlik sotuv, o'rtacha olib kelish (oldingi xaridlar) va tavsiya etilgan miqdor (kunlik sotuv × zaxira kunlari + minimal qoldiq − qoldiq).
3. Agent xabardagi havola (`/?agent=TOKEN`) orqali login qilmasdan miqdor va yetkazish vaqtini tasdiqlaydi yoki rad etadi.
4. Tadbirkor "Agentlar → So'rovlar"da tasdiqni ko'radi va "Omborga qabul qilish" bilan xarid yaratadi — ombor qoldig'i va yetkazib beruvchi qarzi avtomatik yangilanadi.

### Agent kabineti (hisob turi "agent")
- Ro'yxatdan o'tishda "Agent (yetkazib beruvchi)" turini tanlang. Do'kon egasi agentni shu telefon raqami bilan qo'shsa, barcha so'rovlar kabinetga keladi (SMS/Telegram'ga ham).
- Demo agent: `+998901112244` / `demo1234` (Jasur Rahimov, Mega Distribyutor). Login sahifasida "Agent" demo tugmasi bor.
- Kabinet: Bosh sahifa, So'rovlar (tasdiqlash / rad etish / miqdorni o'zgartirish), Mijoz do'konlar, Sozlamalar.
- Agent API: `GET /api/agent/orders`, `POST /api/agent/respond`; egasi uchun `POST /api/agents/lookup` (agentning kabineti bormi).

API: `POST /api/agents/notify`, `GET /api/agents/orders`, `POST /api/agents/orders/status`, `GET /api/agent-portal?token=`, `POST /api/agent-portal/respond`.
