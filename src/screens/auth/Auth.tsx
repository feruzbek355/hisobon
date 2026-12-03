import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme';
import { Btn, Icon, Input, Sheet, T, Toggle, useUI, useWide } from '../../components/ui';
import { BrandText, Logo } from '../../components/Shell';
import { Sparkline } from '../../components/charts';
import { DEMO_AGENT, DEMO_BIZ, DEMO_PERSONAL, DEMO_SMALL, SessionPayload, normPhone, useStore } from '../../store';
import { DEFAULT_API_BASE, api, errMsg, getApiBase, pingApi, setApiBase } from '../../api';
import { LANGS, Lang, useLang } from '../../i18n';
import { fmt } from '../../utils';

const glass = { backgroundColor: 'rgba(22,20,60,0.72)', borderWidth: 1, borderColor: 'rgba(139,92,246,0.35)', borderRadius: 24 } as const;
const C = { text: '#fff', sub: '#B9B6E0', soft: '#A9A6D3', accent: '#A78BFA', line: 'rgba(139,92,246,0.3)' };

function Bg({ children }: { children: React.ReactNode }) {
  return (
    <LinearGradient colors={['#0A0A24', '#150F3D', '#0A0A24']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ position: 'absolute', width: 520, height: 520, borderRadius: 260, backgroundColor: 'rgba(124,58,237,0.18)', top: -160, right: -120 }} />
      <View pointerEvents="none" style={{ position: 'absolute', width: 420, height: 420, borderRadius: 210, backgroundColor: 'rgba(59,130,246,0.10)', bottom: -160, left: -100 }} />
      {children}
    </LinearGradient>
  );
}

const Divider = ({ label = 'Yoki' }: { label?: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <View style={{ flex: 1, height: 1, backgroundColor: C.line }} /><T size={12} color={C.soft}>{label}</T><View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
  </View>
);

/** Test rejimida (SMS provayder ulanmagan) server qaytargan kodni ko'rsatish */
const DevCode = ({ code }: { code?: string }) => (code ? (
  <View style={{ padding: 10, borderRadius: 10, backgroundColor: 'rgba(59,130,246,0.15)', borderWidth: 1, borderColor: 'rgba(59,130,246,0.45)', flexDirection: 'row', gap: 8, alignItems: 'center' }}>
    <Icon name="information-outline" size={18} color="#93C5FD" />
    <T size={12.5} color="#DBEAFE" style={{ flex: 1 }}>Test rejimi (SMS provayder ulanmagan). Tasdiqlash kodi: <T w="800" color="#fff">{code}</T></T>
  </View>
) : null);

const PAGES = [
  { key: 'home', label: 'Bosh sahifa' }, { key: 'features', label: 'Imkoniyatlar' }, { key: 'pricing', label: 'Tariflar' },
  { key: 'about', label: 'Biz haqimizda' }, { key: 'help', label: 'Yordam' },
] as const;
type PageKey = (typeof PAGES)[number]['key'];

const FEATURES = [
  { icon: 'storefront-outline', title: "Do'kon va biznes boshqaruvi", sub: 'Savdo, ombor, xarajat va foyda' },
  { icon: 'account-group-outline', title: 'Xodimlar va ish haqi', sub: 'Oylik, bonus, jarima va davomat' },
  { icon: 'chart-bar', title: 'Moliyaviy tahlil', sub: 'Sof foyda, zarar va hisobotlar' },
  { icon: 'layers-outline', title: 'Bir nechta biznes', sub: "Bitta akkauntda bir nechta do'kon va filiallar" },
];

export function AuthScreen() {
  const { wide, phone, short, height, width } = useWide();
  const c = wide && short;
  const { lang, setLang } = useLang();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [page, setPage] = useState<PageKey>('home');
  const [menu, setMenu] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const ref = Platform.OS === 'web' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('ref') || undefined : undefined;
  useEffect(() => { if (ref) setMode('register'); }, []);
  if (mode === 'register') return <Register onBack={() => setMode('login')} refCode={ref} />;

  return (
    <Bg>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: phone ? 16 : c ? 40 : 56, paddingVertical: phone ? 16 : c ? 14 : 28 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: c ? 8 : 24, gap: 10 }}>
          <Pressable onPress={() => setPage('home')} style={{ flexShrink: 1 }}><Logo sub="" size={phone ? 30 : 40} /></Pressable>
          {!phone && (
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {PAGES.map((x) => (
                <Pressable key={x.key} onPress={() => setPage(x.key)} style={({ hovered }: any) => ({ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: page === x.key ? 'rgba(139,92,246,0.22)' : hovered ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
                  <T color={page === x.key ? '#fff' : C.sub} w={page === x.key ? '700' : '500'} size={14}>{x.label}</T>
                </Pressable>
              ))}
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => setLangOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: phone ? 10 : 12, height: 40, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(139,92,246,0.35)' }}>
              <T size={14}>🇺🇿</T><T size={13} color="#fff">{phone ? (lang === 'cyrl' ? 'ЎЗ' : 'UZ') : lang === 'cyrl' ? 'Ўзбекча' : "O'zbekcha"}</T><Icon name="chevron-down" size={16} color={C.sub} />
            </Pressable>
            {phone && <Pressable testID="landing-menu" onPress={() => setMenu(true)} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(139,92,246,0.35)' }}><Icon name="menu" size={20} color="#fff" /></Pressable>}
          </View>
        </View>
        <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', gap: 32, alignItems: wide ? 'center' : 'stretch' }}>
          <View style={{ flex: wide ? (page === 'home' ? 1.2 : 2.3) : undefined, gap: c ? 12 : 18, alignSelf: 'stretch', justifyContent: 'center' }}>
            {page === 'home' && <Hero c={c} phone={phone} height={height} onStart={() => setMode('register')} />}
            {page === 'features' && <FeaturesPage />}
            {page === 'pricing' && <PricingPage onStart={() => setMode('register')} />}
            {page === 'about' && <AboutPage />}
            {page === 'help' && <HelpPage />}
          </View>
          {page === 'home' && width >= 1350 && <Preview />}
          <View style={{ flex: wide ? 0.9 : undefined, maxWidth: 480, width: '100%', alignSelf: 'center' }}>
            <LoginCard compact={c} onRegister={() => setMode('register')} />
          </View>
        </View>
      </ScrollView>
      <Sheet visible={menu} onClose={() => setMenu(false)} title="Menyu" width={360}>
        {PAGES.map((x) => (
          <Pressable key={x.key} onPress={() => { setPage(x.key); setMenu(false); }} style={{ paddingVertical: 12, paddingHorizontal: 8, borderRadius: 10, backgroundColor: page === x.key ? 'rgba(139,92,246,0.2)' : 'transparent' }}>
            <T w={page === x.key ? '700' : '500'}>{x.label}</T>
          </Pressable>
        ))}
      </Sheet>
      <Sheet visible={langOpen} onClose={() => setLangOpen(false)} title="Tilni tanlang" width={360}>
        {LANGS.map((l) => (
          <Pressable key={l.value} onPress={() => { setLang(l.value as Lang); setLangOpen(false); }} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 8, borderRadius: 10, backgroundColor: lang === l.value ? 'rgba(139,92,246,0.2)' : 'transparent' }}>
            <T style={{ flex: 1 }}>{l.label}</T>{lang === l.value ? <Icon name="check" size={18} color={C.accent} /> : null}
          </Pressable>
        ))}
      </Sheet>
    </Bg>
  );
}

function Hero({ c, phone, height, onStart }: { c: boolean; phone: boolean; height: number; onStart: () => void }) {
  return (
    <>
      <View style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(168,85,247,0.5)' }}>
        <Icon name="star-four-points" size={14} color="#C4B5FD" /><T size={12.5} color="#DDD6FE">Do'konlar uchun AI tahlil va hisobot platformasi</T>
      </View>
      <View>
        <BrandText size={phone ? 40 : c ? 50 : 60} />
        <T size={phone ? 22 : c ? 27 : 32} w="800" color="#fff">Moliyangiz va biznesingiz —</T>
        <T size={phone ? 22 : c ? 27 : 32} w="800" color={C.accent}>yagona nazorat ostida</T>
      </View>
      <T size={15} color="#C4C1EA" style={{ maxWidth: 520, lineHeight: 22 }}>Daromad, xarajat, do'kon, ombor, xodimlar va ish haqi — barchasi bitta platformada.</T>
      {!phone && (
        <View style={{ gap: c ? 10 : 14, marginTop: c ? 0 : 6 }}>
          {FEATURES.map((f) => (
            <View key={f.title} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(139,92,246,0.18)', borderWidth: 1, borderColor: 'rgba(139,92,246,0.35)', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={f.icon} size={22} color="#C4B5FD" />
              </View>
              <View><T w="700" color="#fff">{f.title}</T><T size={12.5} color={C.soft}>{f.sub}</T></View>
            </View>
          ))}
        </View>
      )}
      {!phone && height > 760 && (
        <View style={{ flexDirection: 'row', gap: 32, marginTop: c ? 4 : 10 }}>
          {[['account-group-outline', '10 000+', 'faol foydalanuvchi'], ['storefront-outline', '2 500+', "do'kon va korxona"], ['shield-check-outline', '99.9%', 'xavfsiz va ishonchli']].map(([i, a, b]) => (
            <View key={a} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Icon name={i} size={26} color={C.accent} />
              <View><T w="800" size={18} color="#fff">{a}</T><T size={12} color={C.soft}>{b}</T></View>
            </View>
          ))}
        </View>
      )}
      {phone && <Btn title="Bepul boshlash" iconRight="arrow-right" onPress={onStart} />}
    </>
  );
}

// ================= Landing sahifalari =================
const PageTitle = ({ title, sub }: { title: string; sub: string }) => (
  <View style={{ gap: 6, marginBottom: 6 }}>
    <T size={30} w="800" color="#fff">{title}</T>
    <T size={14.5} color="#C4C1EA" style={{ maxWidth: 680, lineHeight: 21 }}>{sub}</T>
  </View>
);
const GlassCard = ({ children, style }: { children: React.ReactNode; style?: any }) => (
  <View style={[{ padding: 16, borderRadius: 16, backgroundColor: 'rgba(22,20,60,0.6)', borderWidth: 1, borderColor: 'rgba(139,92,246,0.3)' }, style]}>{children}</View>
);

const ALL_FEATURES = [
  ['cash-register', 'Savdo (Kassa)', "Tez sotish, chek chop etish, naqd/karta/QR va qarzga savdo."],
  ['cube-outline', 'Mahsulotlar va ombor', "Qoldiq, shtrix-kod, muddat nazorati, kirim-chiqim va inventarizatsiya."],
  ['storefront-outline', "Ko'p do'kon", "Filiallarni bitta hisobdan boshqarish va natijalarni taqqoslash."],
  ['account-group-outline', 'Xodimlar va ish haqi', 'Davomat, bonus, jarima va oylikni avtomatik hisoblash.'],
  ['chart-bar', 'Daromad va foyda', "Sof foyda, marja, xarajatlar tarkibi va oylik natijalar."],
  ['account-cash-outline', 'Qarzdorlik nazorati', "Mijoz va yetkazib beruvchi qarzlari, eslatmalar va SMS xabarnoma."],
  ['chart-timeline-variant', 'Tahlil va prognoz', "Trend asosida kelgusi oylar prognozi va tavsiyalar."],
  ['robot-outline', 'AI tahlil', "Prognoz, ABC tahlil, anomaliyalar, filiallarni solishtirish va avtomatik tavsiyalar."],
  ['wallet-outline', 'Shaxsiy moliya', "Jismoniy shaxslar uchun: daromad-xarajat, byudjet limitlari, maqsadlar va to'lovlar."],
  ['api', 'Integratsiyalar va MCP', "1C, SQL baza, Excel/CSV va webhook orqali mavjud kassa tizimingizdan ma'lumot olish."],
  ['cloud-lock-outline', 'Xavfsiz saqlash', "Ma'lumotlar serverda saqlanadi, zaxira nusxa va tiklash."],
];
function FeaturesPage() {
  const { phone } = useWide();
  return (
    <View style={{ gap: 14 }}>
      <PageTitle title="Imkoniyatlar" sub="HISOBON — do'kon va filiallar uchun kassa, ombor, integratsiya va AI tahlil bitta platformada." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {ALL_FEATURES.map(([i, t, s]) => (
          <GlassCard key={t} style={{ flexBasis: phone ? '100%' : 260, flexGrow: 1, gap: 8 }}>
            <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: 'rgba(139,92,246,0.25)', alignItems: 'center', justifyContent: 'center' }}><Icon name={i} size={22} color="#C4B5FD" /></View>
            <T w="800" color="#fff" size={15}>{t}</T>
            <T size={12.5} color={C.soft} style={{ lineHeight: 18 }}>{s}</T>
          </GlassCard>
        ))}
      </View>
    </View>
  );
}

const PRICING = {
  personal: [['Bepul', 0, ['Daromad va xarajat', '1 ta byudjet', '1 ta maqsad']], ['Premium', 29000, ['Cheksiz yozuvlar', 'Excel/PDF', 'Bulutli zaxira']], ['Pro', 59000, ['AI prognoz', "Ko'p qurilma", "Prioritet qo'llab-quvvatlash"]]],
  biz: [['Start', 99000, ["1 ta do'kon", '3 foydalanuvchi', 'Savdo va ombor', 'Asosiy hisobotlar']], ['Standard', 199000, ["3 ta do'kon", '10 foydalanuvchi', "To'liq hisobotlar", 'Tahlil']],
    ['Business', 299000, ["10 ta do'kon", '20 foydalanuvchi', 'AI prognoz', 'API va integratsiyalar']], ['Enterprise', 0, ["Cheksiz do'kon", 'Shaxsiy menejer', 'SLA', 'Maxsus integratsiyalar']]],
} as const;
function PricingPage({ onStart }: { onStart: () => void }) {
  const [tab, setTab] = useState<'biz' | 'personal'>('biz');
  return (
    <View style={{ gap: 14 }}>
      <PageTitle title="Tariflar" sub="Kichik do'kondan yirik tarmoqgacha — ehtiyojingizga mos tarifni tanlang. Yillik to'lovda 20% chegirma." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 8, width: '100%' }}>
          {([['biz', 'Biznes uchun'], ['personal', 'Shaxsiy moliya']] as const).map(([k, l]) => (
            <Pressable key={k} onPress={() => setTab(k)} style={{ paddingHorizontal: 16, paddingVertical: 9, borderRadius: 11, backgroundColor: tab === k ? '#7C3AED' : 'rgba(255,255,255,0.06)' }}><T w="600" color="#fff">{l}</T></Pressable>
          ))}
        </View>
        {PRICING[tab].map(([name, price, feats]) => (
          <GlassCard key={name} style={{ flexBasis: 200, flexGrow: 1, gap: 8, borderColor: name === 'Business' || name === 'Premium' ? '#A855F7' : 'rgba(139,92,246,0.3)' }}>
            <T w="800" color="#fff" size={17}>{name}</T>
            <T w="800" color={C.accent} size={20}>{price ? `${fmt(price)} so'm / oy` : name === 'Enterprise' ? 'Kelishuv asosida' : "0 so'm"}</T>
            {feats.map((f) => <View key={f} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="check" size={16} color="#4ADE80" /><T size={12.5} color="#E5E7EB">{f}</T></View>)}
            <Btn small title="Boshlash" iconRight="arrow-right" onPress={onStart} style={{ marginTop: 6 }} />
          </GlassCard>
        ))}
      </View>
    </View>
  );
}

function AboutPage() {
  return (
    <View style={{ gap: 14 }}>
      <PageTitle title="Biz haqimizda" sub="HISOBON — AI Storm jamoasi tomonidan ishlab chiqilgan moliyaviy texnologiyalar platformasi." />
      <GlassCard style={{ gap: 10 }}>
        <T color="#E5E7EB" style={{ lineHeight: 21 }}>Maqsadimiz — O'zbekistondagi do'konlarga savdo natijalarini aniq, to'liq va tushunarli ko'rish imkonini berish. Platforma kassa, ombor, filiallar va mavjud tizimlardan kelgan ma'lumotlarni birlashtirib, AI tahlil va hisobotlar tayyorlaydi.</T>
        <T color="#E5E7EB" style={{ lineHeight: 21 }}>Barcha ma'lumotlar himoyalangan serverda saqlanadi, parollar shifrlangan holda yoziladi, har bir foydalanuvchi faqat o'z ma'lumotlarini ko'radi.</T>
      </GlassCard>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {[['rocket-launch-outline', 'Missiya', "Har bir biznesga raqamli moliyaviy nazorat"], ['shield-lock-outline', 'Xavfsizlik', 'Shifrlangan parollar va sessiyalar'], ['translate', "O'zbek tilida", 'Lotin va kirill yozuvlarida'], ['headset', "Qo'llab-quvvatlash", "Savollaringizga tezkor javob"]].map(([i, t, s]) => (
          <GlassCard key={t} style={{ flexBasis: 200, flexGrow: 1, gap: 6 }}>
            <Icon name={i} size={26} color={C.accent} /><T w="800" color="#fff">{t}</T><T size={12.5} color={C.soft}>{s}</T>
          </GlassCard>
        ))}
      </View>
      <GlassCard style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>
        {[['phone-outline', '+998 90 000 00 00'], ['email-outline', 'info@hisobon.uz'], ['send', '@hisobon_bot'], ['map-marker-outline', "Toshkent, O'zbekiston"]].map(([i, v]) => (
          <View key={v} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name={i} size={18} color={C.accent} /><T color="#fff">{v}</T></View>
        ))}
      </GlassCard>
    </View>
  );
}

const FAQ = [
  ["Qanday ro'yxatdan o'taman?", "\"Ro'yxatdan o'tish\" tugmasini bosing, telefon raqamingizni kiriting, SMS kodni tasdiqlang va foydalanuvchi turini tanlang."],
  ['Parolni unutdim, nima qilaman?', "Kirish oynasidagi \"Parolni unutdingizmi?\" tugmasi orqali telefoningizga kod olib, yangi parol o'rnating."],
  ["Ma'lumotlarim qayerda saqlanadi?", "Ma'lumotlar serverda saqlanadi va har bir o'zgarish avtomatik sinxronlanadi. Sozlamalardan zaxira nusxa yuklab olishingiz mumkin."],
  ["Bir nechta do'konni boshqarsa bo'ladimi?", "Ha, bitta hisobga bir nechta filial qo'shib, har birini alohida va umumiy tahlil qilish mumkin."],
  ["To'lov qanday amalga oshiriladi?", "Tarif sahifasida tarifni tanlab, Click, Payme, Uzcard yoki Humo orqali to'lash mumkin."],
] as const;
function HelpPage() {
  const ui = useUI();
  const [open, setOpen] = useState<number | null>(0);
  const [f, setF] = useState({ name: '', contact: '', text: '' });
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const isEmail = f.contact.includes('@');
    if (!f.contact.trim()) return ui.toast('Telefon yoki email kiriting', 'err');
    setBusy(true);
    try {
      await api('/contact', { body: { name: f.name, [isEmail ? 'email' : 'phone']: f.contact, text: f.text, kind: 'contact' } });
      ui.toast("Xabaringiz yuborildi. Tez orada bog'lanamiz!");
      setF({ name: '', contact: '', text: '' });
    } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(false);
  };
  return (
    <View style={{ gap: 14 }}>
      <PageTitle title="Yordam" sub="Ko'p so'raladigan savollar va biz bilan bog'lanish." />
      <View style={{ gap: 8 }}>
        {FAQ.map(([q, a], i) => (
          <Pressable key={q} onPress={() => setOpen(open === i ? null : i)}>
            <GlassCard style={{ gap: 8, paddingVertical: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T w="700" color="#fff" style={{ flex: 1 }}>{q}</T><Icon name={open === i ? 'chevron-up' : 'chevron-down'} size={20} color={C.sub} />
              </View>
              {open === i && <T size={13} color="#D1D5DB" style={{ lineHeight: 19 }}>{a}</T>}
            </GlassCard>
          </Pressable>
        ))}
      </View>
      <GlassCard style={{ gap: 10 }}>
        <T w="800" color="#fff" size={16}>Savolingiz bormi? Yozing</T>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Input value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="Ismingiz" icon="account-outline" style={{ flex: 1, minWidth: 180 }} />
          <Input value={f.contact} onChangeText={(v) => setF({ ...f, contact: v })} placeholder="Telefon yoki email" icon="phone-outline" style={{ flex: 1, minWidth: 180 }} />
        </View>
        <Input value={f.text} onChangeText={(v) => setF({ ...f, text: v })} placeholder="Xabar matni" multiline />
        <Btn title="Yuborish" icon="send" onPress={send} loading={busy} style={{ alignSelf: 'flex-start' }} />
      </GlassCard>
    </View>
  );
}

/** Katta ekranlar uchun: platforma ko'rinishining namunasi */
function Preview() {
  const row = (icon: string, label: string, on?: boolean) => (
    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8, backgroundColor: on ? '#7C3AED' : 'transparent' }}>
      <Icon name={icon} size={14} color="#fff" /><T size={11} color="#fff">{label}</T>
    </View>
  );
  const tile = (icon: string, c: string, l: string, v: string, d: string) => (
    <View style={{ flex: 1, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: c + '88', backgroundColor: c + '1F', gap: 2 }}>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name={icon} size={16} color={c} /><T size={10.5} color="#C4C1EA">{l}</T></View>
      <T size={14} w="800" color="#fff">{v}</T>
      <T size={10.5} w="700" color="#4ADE80">↗ {d}</T>
    </View>
  );
  return (
    <View style={{ flex: 1.1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }}>
      <View style={{ width: '100%', maxWidth: 560, borderRadius: 20, padding: 12, backgroundColor: 'rgba(12,11,36,0.92)', borderWidth: 1, borderColor: 'rgba(139,92,246,0.45)', flexDirection: 'row', gap: 12, shadowColor: '#7C3AED', shadowOpacity: 0.45, shadowRadius: 40 }}>
        <View style={{ width: 130, gap: 2 }}>
          <View style={{ marginBottom: 8 }}><Logo sub="" size={26} /></View>
          {row('home-outline', 'Bosh sahifa', true)}{row('cart-outline', 'Savdo')}{row('cube-outline', 'Mahsulotlar')}{row('layers-outline', 'Ombor')}
          {row('account-group-outline', 'Xodimlar')}{row('file-chart-outline', 'Hisobotlar')}{row('cog-outline', 'Sozlamalar')}
        </View>
        <View style={{ flex: 1, gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {tile('database-outline', '#22C55E', 'Umumiy savdo', '548 700 000', '+18.4%')}
            {tile('star-outline', '#3B82F6', 'Sof foyda', '124 860 000', '+21.7%')}
          </View>
          <View style={{ padding: 10, borderRadius: 12, backgroundColor: 'rgba(139,92,246,0.10)', borderWidth: 1, borderColor: 'rgba(139,92,246,0.3)' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
              <T size={11.5} w="700" color="#fff">Savdo dinamikasi</T>
              <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: '#7C3AED' }}><T size={10} w="700" color="#fff">224 mln so'm</T></View>
            </View>
            <Sparkline data={[50, 90, 115, 105, 160, 135, 170, 165, 205, 180, 215, 224]} color="#A855F7" height={120} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[['cart-outline', 'Savdo'], ['cube-outline', 'Ombor'], ['account-group-outline', 'Xodimlar'], ['chart-bar', 'Hisobot']].map(([i, l]) => (
              <View key={l} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.05)' }}>
                <Icon name={i} size={18} color="#C4B5FD" /><T size={10} color="#C4C1EA">{l}</T>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

function MethodBtn({ icon, color, label, onPress, h = 50 }: { icon: string; color: string; label: string; onPress: () => void; h?: number }) {
  return (
    <Pressable onPress={onPress} style={({ hovered }: any) => ({
      flexDirection: 'row', alignItems: 'center', gap: 12, height: h, paddingHorizontal: 14, borderRadius: 13,
      backgroundColor: hovered ? 'rgba(139,92,246,0.14)' : 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(139,92,246,0.3)',
    })}>
      <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={17} color="#fff" /></View>
      <T color="#fff" style={{ flex: 1 }}>{label}</T>
      <Icon name="chevron-right" size={20} color={C.soft} />
    </Pressable>
  );
}

/** 6 xonali kod kiritish maydoni */
function CodeInput({ value, onChange, onSubmit }: { value: string; onChange: (v: string) => void; onSubmit?: () => void }) {
  const ref = useRef<any>(null);
  useEffect(() => { setTimeout(() => ref.current?.focus(), 250); }, []);
  return (
    <View>
      <Pressable onPress={() => ref.current?.focus()} style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={{ width: 42, height: 50, borderRadius: 10, borderWidth: 1, borderColor: value.length === i ? '#A855F7' : 'rgba(139,92,246,0.4)', backgroundColor: '#161640', alignItems: 'center', justifyContent: 'center' }}>
            <T size={20} w="700" color="#fff">{value[i] || ''}</T>
          </View>
        ))}
      </Pressable>
      <TextInput ref={ref} value={value} onChangeText={(s) => onChange(s.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} onSubmitEditing={onSubmit}
        style={[{ position: 'absolute', opacity: 0, height: 1, width: 1 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
    </View>
  );
}

function useCountdown() {
  const [timer, setTimer] = useState(0);
  useEffect(() => {
    if (timer <= 0) return;
    const id = setTimeout(() => setTimer(timer - 1), 1000);
    return () => clearTimeout(id);
  }, [timer]);
  return [timer, setTimer] as const;
}

type OtpChannel = 'sms' | 'telegram' | 'google';
const CHANNEL_META: Record<OtpChannel, { title: string; icon: string; color: string; label: string; placeholder: string; note: string }> = {
  sms: { title: 'SMS kod orqali kirish', icon: 'cellphone-message', color: '#3B82F6', label: 'Telefon raqam', placeholder: '90 123 45 67', note: "Ro'yxatdan o'tgan raqamingizga bir martalik kod yuboriladi." },
  telegram: { title: 'Telegram orqali kirish', icon: 'send', color: '#229ED9', label: 'Telefon raqam', placeholder: '90 123 45 67', note: "Hisobingiz Telegram'ga ulangan bo'lsa, kod @hisobon_bot orqali, aks holda SMS orqali yuboriladi." },
  google: { title: 'Google akkaunti orqali kirish', icon: 'google', color: '#EA4335', label: 'Google email (Gmail)', placeholder: 'siz@gmail.com', note: "Hisobingizga bog'langan Gmail manzilingizga bir martalik kod yuboriladi." },
};

/** Parolsiz kirish: SMS / Telegram / Google (email) orqali bir martalik kod */
function OtpLoginSheet({ channel, onClose, onRegister }: { channel: OtpChannel | null; onClose: () => void; onRegister: () => void }) {
  const { openSession } = useStore();
  const [target, setTarget] = useState('');
  const [step, setStep] = useState(0);
  const [code, setCode] = useState('');
  const [dev, setDev] = useState<string>();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [timer, setTimer] = useCountdown();
  useEffect(() => { if (channel) { setTarget(''); setStep(0); setCode(''); setDev(undefined); setErr(''); } }, [channel]);
  if (!channel) return null;
  const m = CHANNEL_META[channel];
  const send = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api<{ devCode?: string }>('/otp/send', { body: { target, purpose: 'login', channel } });
      setDev(r.devCode); setStep(1); setTimer(60); setCode('');
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const verify = async () => {
    setBusy(true); setErr('');
    try {
      const v = await api<{ verifyToken: string }>('/otp/verify', { body: { target, purpose: 'login', code } });
      const s = await api<SessionPayload>('/auth/otp-login', { body: { target, verifyToken: v.verifyToken } });
      onClose();
      await openSession(s);
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  return (
    <Sheet visible onClose={onClose} title={m.title} width={440}>
      <View style={{ gap: 12 }}>
        <View style={{ alignItems: 'center' }}><View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center' }}><Icon name={m.icon} size={30} color="#fff" /></View></View>
        <T sub size={13} center>{m.note}</T>
        {step === 0 ? (
          <>
            <Input label={m.label} value={target} onChangeText={setTarget} placeholder={m.placeholder} keyboardType={channel === 'google' ? 'email-address' : 'phone-pad'} icon={channel === 'google' ? 'email-outline' : 'phone-outline'} />
            <Btn title="Kod yuborish" iconRight="send" onPress={send} loading={busy} disabled={!target.trim()} />
          </>
        ) : (
          <>
            <T size={13} center>{target} manziliga yuborilgan kodni kiriting</T>
            <DevCode code={dev} />
            <CodeInput value={code} onChange={setCode} onSubmit={verify} />
            <Btn title="Kirish" iconRight="arrow-right" onPress={verify} loading={busy} disabled={code.length !== 6} />
            <Pressable disabled={timer > 0} onPress={send}><T center size={13} color={timer > 0 ? '#888' : C.accent}>{timer > 0 ? `Qayta yuborish (00:${String(timer).padStart(2, '0')})` : 'Kodni qayta yuborish'}</T></Pressable>
          </>
        )}
        {err ? <T color="#F87171" size={13} center>{err}</T> : null}
        {err.includes("ro'yxatdan") && <Btn title="Ro'yxatdan o'tish" variant="outline" onPress={() => { onClose(); onRegister(); }} />}
      </View>
    </Sheet>
  );
}

/** Parolni tiklash: telefon → kod → yangi parol */
function ForgotSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { openSession } = useStore();
  const ui = useUI();
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState(0);
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [dev, setDev] = useState<string>();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) { setStep(0); setCode(''); setPw(''); setErr(''); setDev(undefined); } }, [visible]);
  const send = async () => {
    setBusy(true); setErr('');
    try { const r = await api<{ devCode?: string }>('/otp/send', { body: { target: phone, purpose: 'reset' } }); setDev(r.devCode); setStep(1); } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const reset = async () => {
    if (pw.length < 8 || !/\d/.test(pw) || !/[a-z]/i.test(pw)) return setErr("Parol kamida 8 belgi, harf va raqamdan iborat bo'lsin");
    setBusy(true); setErr('');
    try {
      const v = await api<{ verifyToken: string }>('/otp/verify', { body: { target: phone, purpose: 'reset', code } });
      const s = await api<SessionPayload>('/auth/reset', { body: { target: phone, verifyToken: v.verifyToken, password: pw } });
      onClose();
      ui.toast("Parol yangilandi. Xush kelibsiz!");
      await openSession(s);
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Parolni tiklash" subtitle="Telefoningizga tasdiqlash kodi yuboriladi" width={440}>
      <View style={{ gap: 12 }}>
        {step === 0 ? (
          <>
            <Input label="Telefon raqam" value={phone} onChangeText={setPhone} placeholder="90 123 45 67" keyboardType="phone-pad" icon="phone-outline" />
            <Btn title="Kod yuborish" iconRight="send" onPress={send} loading={busy} disabled={!phone.trim()} />
          </>
        ) : (
          <>
            <DevCode code={dev} />
            <CodeInput value={code} onChange={setCode} />
            <Input label="Yangi parol" value={pw} onChangeText={setPw} secure icon="lock-outline" placeholder="Kamida 8 belgi, harf va raqam" />
            <Btn title="Parolni yangilash" icon="check" onPress={reset} loading={busy} disabled={code.length !== 6 || !pw} />
          </>
        )}
        {err ? <T color="#F87171" size={13} center>{err}</T> : null}
      </View>
    </Sheet>
  );
}

function LoginCard({ onRegister, compact }: { onRegister: () => void; compact?: boolean }) {
  const mh = compact ? 42 : 50;
  const { login } = useStore();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState('');
  const [srv, setSrv] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [otp, setOtp] = useState<OtpChannel | null>(null);
  const [forgot, setForgot] = useState(false);
  const submit = async (a = id, b = pw, key = 'main') => {
    if (!a || !b) return setErr('Telefon/email va parolni kiriting');
    setBusy(key); setErr('');
    const e = await login(a, b);
    if (e) { setErr(e); setBusy(null); }
  };
  return (
    <View style={[glass, { padding: compact ? 18 : 24, gap: compact ? 9 : 14 }]}>
      <View style={{ alignItems: 'center', gap: compact ? 4 : 6 }}>
        <Logo sub="" size={compact ? 34 : 40} />
        <T size={13} color={C.sub}>Akkauntingizga kiring yoki yangi hisob yarating</T>
      </View>
      <View style={{ flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.05)' }}>
        <LinearGradient colors={['#7C3AED', '#A855F7']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, height: compact ? 38 : 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }}>
          <T w="700" color="#fff">Kirish</T>
        </LinearGradient>
        <Pressable onPress={onRegister} style={{ flex: 1, height: compact ? 38 : 42, alignItems: 'center', justifyContent: 'center' }}><T color="#C4C1EA">Ro'yxatdan o'tish</T></Pressable>
      </View>
      <MethodBtn icon="cellphone-message" color="#3B82F6" label="Telefon raqam orqali (SMS)" onPress={() => setOtp('sms')} h={mh} />
      <MethodBtn icon="send" color="#229ED9" label="Telegram orqali" onPress={() => setOtp('telegram')} h={mh} />
      <MethodBtn icon="google" color="#EA4335" label="Google akkaunti orqali" onPress={() => setOtp('google')} h={mh} />
      <Divider />
      <Input value={id} onChangeText={(s) => { setId(s); setErr(''); }} placeholder="Telefon yoki email" icon="email-outline" />
      <Input value={pw} onChangeText={(s) => { setPw(s); setErr(''); }} placeholder="Parol" icon="lock-outline" secure />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => setRemember(!remember)} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Icon name={remember ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color="#A855F7" /><T size={13} color="#DDD">Meni eslab qolish</T>
        </Pressable>
        <Pressable onPress={() => setForgot(true)}><T size={13} color={C.accent}>Parolni unutdingizmi?</T></Pressable>
      </View>
      {err ? <T color="#F87171" size={13}>{err}</T> : null}
      <Btn title="Kirish" iconRight="arrow-right" onPress={() => submit()} loading={busy === 'main'} style={{ marginTop: 2 }} />
      <View style={{ padding: compact ? 10 : 12, borderRadius: 12, backgroundColor: 'rgba(139,92,246,0.12)', gap: 8 }}>
        <T size={12} color="#C4C1EA">Demo hisoblar bilan tezkor kirish:</T>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Btn small title="Tadbirkor" icon="storefront-outline" variant="soft" color="#F59E0B" loading={busy === 's'} style={{ flex: 1, minWidth: 110 }} onPress={() => submit(DEMO_SMALL.phone, DEMO_SMALL.password, 's')} />
          <Btn small title="Korporativ" icon="office-building-outline" variant="soft" loading={busy === 'c'} style={{ flex: 1, minWidth: 110 }} onPress={() => submit(DEMO_BIZ.phone, DEMO_BIZ.password, 'c')} />
          <Btn small title="Shaxsiy" icon="wallet-outline" variant="soft" color="#22C55E" loading={busy === 'p'} style={{ flex: 1, minWidth: 110 }} onPress={() => submit(DEMO_PERSONAL.phone, DEMO_PERSONAL.password, 'p')} />
          <Btn small title="Agent" icon="account-tie" variant="soft" color="#06B6D4" loading={busy === 'a'} style={{ flex: 1, minWidth: 110 }} onPress={() => submit(DEMO_AGENT.phone, DEMO_AGENT.password, 'a')} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
        <T size={13} color={C.soft}>Hisobingiz yo'qmi?</T>
        <Pressable onPress={onRegister}><T size={13} w="700" color={C.accent}>Ro'yxatdan o'tish</T></Pressable>
      </View>
      <Pressable onPress={() => setSrv(true)} style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
        <Icon name="server-network" size={14} color={C.soft} />
        <T size={11.5} color={C.soft}>Server: {getApiBase().replace(/^https?:\/\//, '')}</T>
        <Icon name="pencil-outline" size={13} color={C.accent} />
      </Pressable>
      <OtpLoginSheet channel={otp} onClose={() => setOtp(null)} onRegister={onRegister} />
      <ForgotSheet visible={forgot} onClose={() => setForgot(false)} />
      <ServerSheet visible={srv} onClose={() => setSrv(false)} />
    </View>
  );
}

/** Server (backend) manzilini o'zgartirish — kompyuter IP manzili o'zgarganda APK'ni qayta yig'ish shart emas */
function ServerSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const ui = useUI();
  const [v, setV] = useState('');
  const [st, setSt] = useState<'idle' | 'checking' | 'ok' | 'fail'>('idle');
  useEffect(() => { if (visible) { setV(getApiBase().replace(/^http:\/\//, '')); setSt('idle'); } }, [visible]);
  const check = async () => { setSt('checking'); setSt((await pingApi(v)) ? 'ok' : 'fail'); };
  const save = async () => {
    setSt('checking');
    const ok = await pingApi(v);
    if (!ok) { setSt('fail'); return; }
    const b = await setApiBase(v);
    ui.toast(`Server saqlandi: ${b}`);
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Server manzili" subtitle="HISOBON backend ishlayotgan kompyuterning IP manzili" width={440}
      footer={<><Btn title="Standart" variant="ghost" onPress={async () => { await setApiBase(''); ui.toast('Standart server tiklandi'); onClose(); }} /><Btn title="Saqlash" icon="check" loading={st === 'checking'} onPress={save} /></>}>
      <Input label="IP manzil va port" value={v} onChangeText={(x) => { setV(x); setSt('idle'); }} placeholder="192.168.1.5:4000" icon="server-network" keyboardType="url" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 }}>
        <Btn small title="Ulanishni tekshirish" icon="lan-connect" variant="soft" onPress={check} loading={st === 'checking'} />
        {st === 'ok' && <T size={13} color="#22C55E">✓ Server ishlayapti</T>}
        {st === 'fail' && <T size={13} color="#F87171">✕ Server javob bermadi</T>}
      </View>
      <T size={12} color={C.soft} style={{ marginTop: 12 }}>Kompyuterda: ipconfig → IPv4 manzil. Telefon va kompyuter bir Wi-Fi tarmog'ida bo'lishi kerak. Port kiritilmasa 4000 qo'yiladi.</T>
      <T size={11.5} color={C.soft} style={{ marginTop: 6 }}>Standart: {DEFAULT_API_BASE}</T>
    </Sheet>
  );
}

// ================= Ro'yxatdan o'tish =================
const STEPS = ['Telefon raqami', 'SMS tasdiqlash', "Ma'lumotlarni to'ldirish", 'Foydalanuvchi turi'];

function Register({ onBack, refCode }: { onBack: () => void; refCode?: string }) {
  const ui = useUI();
  const { phone: isPhone, short } = useWide();
  const { register } = useStore();
  const [step, setStep] = useState(0);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [dev, setDev] = useState<string>();
  const [verifyToken, setVerifyToken] = useState('');
  const [timer, setTimer] = useCountdown();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [type, setType] = useState<'personal' | 'biz' | 'corp' | 'agent'>('biz');
  const [storeName, setStoreName] = useState('');
  const [demo, setDemo] = useState(true);
  const [ref, setRef] = useState(refCode || '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState<OtpChannel | null>(null);

  const sendCode = async () => {
    if (phone.replace(/\D/g, '').length !== 9) return setErr("Telefon raqamni to'liq kiriting (9 raqam)");
    setBusy(true); setErr('');
    try {
      const r = await api<{ devCode?: string }>('/otp/send', { body: { target: phone, purpose: 'register' } });
      setDev(r.devCode); setCode(''); setTimer(60); setStep(1);
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const verify = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api<{ verifyToken: string }>('/otp/verify', { body: { target: phone, purpose: 'register', code } });
      setVerifyToken(r.verifyToken); setStep(2);
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const checks = [
    { ok: pw.length >= 8, label: 'Kamida 8 ta belgi' },
    { ok: /[a-zA-Z]/.test(pw), label: 'Kamida bitta harf (A–Z, a–z)' },
    { ok: /\d/.test(pw), label: 'Kamida bitta raqam (0–9)' },
  ];
  const info = () => {
    if (name.trim().length < 3) return setErr("Ism-familiyani to'liq kiriting");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return setErr("Email formati noto'g'ri");
    if (!checks.every((c) => c.ok)) return setErr('Parol talablarga javob bermaydi');
    if (pw !== pw2) return setErr('Parollar mos emas');
    setErr(''); setStep(3);
  };
  const create = async () => {
    setBusy(true); setErr('');
    const e = await register(
      { name: name.trim(), phone: normPhone(phone), email: email.trim() || undefined, password: pw, type: type === 'personal' ? 'personal' : type === 'agent' ? 'agent' : 'biz', variant: type === 'corp' ? 'corp' : 'small', verifyToken, ref: ref || undefined },
      { demo: type === 'agent' ? false : demo, storeName },
    );
    setBusy(false);
    if (e) {
      setErr(e);
      if (/Tasdiqlash muddati/.test(e)) setStep(0);
    } else ui.toast('Hisob muvaffaqiyatli yaratildi! 🎉');
  };

  const box = (i: number, title: string, children: React.ReactNode) => step === i ? (
    <View key={i} style={[glass, { width: '100%', maxWidth: 500, alignSelf: 'center', padding: isPhone ? 16 : 24, gap: short ? 11 : 14, borderColor: '#A855F7' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: 'rgba(139,92,246,0.25)' }}><T size={11.5} color="#DDD6FE">{i + 1}/4</T></View>
        <T size={13} color="#DDD">{title}</T>
      </View>
      {children}
      {err ? <T color="#F87171" size={13} center>{err}</T> : null}
    </View>
  ) : null;
  const Illus = ({ icon, title, sub }: { icon: string; title: string; sub: string }) => (
    <View style={{ alignItems: 'center', gap: 8, paddingVertical: 4 }}>
      <View style={{ width: short ? 64 : 84, height: short ? 64 : 84, borderRadius: 20, backgroundColor: 'rgba(139,92,246,0.25)', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={short ? 36 : 46} color="#C4B5FD" /></View>
      <T w="800" size={17} color="#fff" center>{title}</T>
      <T size={12.5} color={C.soft} center>{sub}</T>
    </View>
  );

  return (
    <Bg>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: isPhone ? 14 : short ? 18 : 28, gap: short ? 14 : 22 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <Pressable onPress={onBack}><Logo sub="" size={38} /></Pressable>
          {!isPhone && <View style={{ width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.2)' }} />}
          <T size={18} w="600" color="#fff" style={{ flex: 1 }}>Ro'yxatdan o'tish jarayoni</T>
          {!isPhone && (
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(139,92,246,0.35)' }}>
              <Icon name="lock-outline" size={16} color="#fff" /><T size={13} color="#fff">Ma'lumotlaringiz xavfsiz saqlanadi</T>
            </View>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', width: '100%', maxWidth: 860, alignSelf: 'center' }}>
          {STEPS.map((s, i) => (
            <React.Fragment key={s}>
              <View style={{ alignItems: 'center', gap: 6, width: isPhone ? 70 : 150 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: step >= i ? '#7C3AED' : 'rgba(255,255,255,0.06)', borderWidth: 2, borderColor: step >= i ? '#C4B5FD' : 'rgba(139,92,246,0.4)' }}>
                  {step > i ? <Icon name="check" size={20} color="#fff" /> : <T w="800" color="#fff">{i + 1}</T>}
                </View>
                <T size={isPhone ? 10.5 : 13} color={step >= i ? '#fff' : C.soft} center>{s}</T>
              </View>
              {i < 3 && <View style={{ flex: 1, height: 2, marginTop: 19, backgroundColor: step > i ? '#A855F7' : 'rgba(139,92,246,0.3)' }} />}
            </React.Fragment>
          ))}
        </View>

        <View style={{ alignItems: 'center' }}>
          {box(0, 'Telefonni tasdiqlash', <>
            <Illus icon="cellphone-message" title="Telefon raqamingizni kiriting" sub="Hisobingizni tasdiqlash uchun SMS kod yuboramiz." />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ height: 44, paddingHorizontal: 12, borderRadius: 11, backgroundColor: '#161640', borderWidth: 1, borderColor: '#28275F', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <T>🇺🇿</T><T color="#fff">+998</T>
              </View>
              <Input value={phone} onChangeText={(s) => { setPhone(s.replace(/[^\d ]/g, '').slice(0, 12)); setErr(''); }} placeholder="90 123 45 67" keyboardType="phone-pad" style={{ flex: 1 }} />
            </View>
            <Btn title="SMS kod yuborish" iconRight="send" onPress={sendCode} loading={busy} />
            <Divider label="Hisobingiz bormi?" />
            <MethodBtn icon="send" color="#229ED9" label="Telegram orqali kirish" onPress={() => setOtp('telegram')} />
            <MethodBtn icon="google" color="#EA4335" label="Google akkaunti orqali kirish" onPress={() => setOtp('google')} />
          </>)}
          {box(1, 'SMS kodni tasdiqlash', <>
            <Illus icon="email-check-outline" title="Tasdiqlash kodini kiriting" sub={`${normPhone(phone)} raqamiga yuborilgan 6 xonali kodni kiriting.`} />
            <DevCode code={dev} />
            <CodeInput value={code} onChange={(v) => { setCode(v); setErr(''); }} onSubmit={verify} />
            <Pressable disabled={timer > 0} onPress={sendCode} style={{ flexDirection: 'row', gap: 6, justifyContent: 'center', alignItems: 'center' }}>
              <Icon name="timer-outline" size={16} color={C.soft} />
              <T size={13} color={timer > 0 ? C.soft : C.accent}>{timer > 0 ? `Qayta yuborish (00:${String(timer).padStart(2, '0')})` : 'Kodni qayta yuborish'}</T>
            </Pressable>
            <Btn title="Davom etish" iconRight="arrow-right" onPress={verify} disabled={code.length !== 6} loading={busy} />
            <Pressable onPress={() => { setStep(0); setErr(''); }}><T center size={13} color={C.soft}>← Orqaga</T></Pressable>
          </>)}
          {box(2, "Asosiy ma'lumotlar", <>
            <Input label="To'liq ism-familiya" value={name} onChangeText={setName} placeholder="Ism Familiya" icon="account-outline" />
            <Input label="Email (ixtiyoriy)" value={email} onChangeText={setEmail} placeholder="user@email.uz" icon="email-outline" keyboardType="email-address" />
            <Input label="Parol" value={pw} onChangeText={setPw} icon="lock-outline" secure placeholder="••••••••" />
            <Input label="Parolni qayta kiriting" value={pw2} onChangeText={setPw2} icon="lock-outline" secure placeholder="••••••••" />
            <View style={{ padding: 10, borderRadius: 12, backgroundColor: 'rgba(34,197,94,0.08)', borderWidth: 1, borderColor: 'rgba(34,197,94,0.3)', gap: 6 }}>
              {checks.map((c) => (
                <View key={c.label} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Icon name={c.ok ? 'check-circle' : 'circle-outline'} size={17} color={c.ok ? '#22C55E' : '#6E6E99'} />
                  <T size={12.5} color={c.ok ? '#DCFCE7' : C.soft}>{c.label}</T>
                </View>
              ))}
            </View>
            <Btn title="Davom etish" iconRight="arrow-right" onPress={info} />
          </>)}
          {box(3, 'Foydalanuvchi turini tanlash', <>
            <View style={{ alignItems: 'center', gap: 6 }}>
              <Icon name="shield-check" size={44} color="#22C55E" />
              <T w="800" size={17} color="#fff" center>Siz kim sifatida foydalanasiz?</T>
              <T size={12} color={C.soft} center>O'zingizga mos faoliyat turini tanlang.</T>
            </View>
            {([
              ['personal', 'account-outline', 'Jismoniy shaxs', 'Shaxsiy daromad va xarajatlarimni boshqaraman'],
              ['biz', 'storefront-outline', "Tadbirkor (do'kon egasi)", "Do'konim (yoki bir necha filialim) savdosi va tahlilini yuritaman"],
              ['corp', 'office-building-outline', 'Korporativ mijoz', 'Korxona, filiallar, xodimlar va yirik biznesni boshqaraman'],
              ['agent', 'account-tie', 'Agent (yetkazib beruvchi)', "Kompaniya xodimiman, do'konlarga tovar yetkazib beraman"],
            ] as const).map(([k, icon, title, sub]) => {
              const on = type === k;
              return (
                <Pressable key={k} onPress={() => setType(k)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: on ? '#A855F7' : 'rgba(139,92,246,0.3)', backgroundColor: on ? 'rgba(124,58,237,0.28)' : 'rgba(255,255,255,0.03)' }}>
                  <Icon name={icon} size={28} color={on ? '#fff' : '#C4B5FD'} />
                  <View style={{ flex: 1 }}><T w="700" color="#fff">{title}</T><T size={11.5} color={C.sub}>{sub}</T></View>
                  <Icon name={on ? 'check-circle' : 'circle-outline'} size={22} color={on ? '#fff' : '#6E6E99'} />
                </Pressable>
              );
            })}
            {type !== 'personal' && <Input value={storeName} onChangeText={setStoreName} placeholder={type === 'agent' ? 'Ishlaydigan kompaniyangiz (yetkazib beruvchi)' : "Do'kon / korxona nomi"} icon={type === 'agent' ? 'truck-outline' : 'storefront-outline'} />}
            {type === 'agent' && <T size={11.5} color={C.soft}>Do'kon egalari sizni shu telefon raqami bilan agent sifatida qo'shganda, so'rovlar kabinetingizga keladi.</T>}
            <Input value={ref} onChangeText={setRef} placeholder="Taklif kodi (ixtiyoriy)" icon="ticket-percent-outline" />
{type !== 'agent' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T size={12.5} color="#DDD" style={{ flex: 1 }}>Demo ma'lumotlar bilan boshlash</T>
              <Toggle value={demo} onChange={setDemo} />
            </View>
            )}
            <Btn title="Hisob yaratish" iconRight="check" onPress={create} loading={busy} />
          </>)}
        </View>
        <Pressable onPress={onBack} style={{ alignSelf: 'center' }}><T color={C.accent} w="600">Kirish sahifasiga qaytish</T></Pressable>
      </ScrollView>
      <OtpLoginSheet channel={otp} onClose={() => setOtp(null)} onRegister={() => setStep(0)} />
    </Bg>
  );
}

