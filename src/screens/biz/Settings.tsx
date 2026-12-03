import React, { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Avatar, Badge, Btn, Card, FormModal, Grid, Icon, IconBox, Input, KV, PageHeader, Pills, Screen, Select, T, Toggle, useUI } from '../../components/ui';
import { exportJSON, fmtDate, fmtTime, uid } from '../../utils';
import { useStore } from '../../store';
import { useMetrics } from './metrics';
import { BizSettings, ThemeMode } from '../../types';
import { LANGS, Lang, useLang } from '../../i18n';
import { Sheet } from '../../components/ui';
import { TelegramSheet } from '../../components/Connect';

const ROLES = [
  { k: 'Tadbirkor', icon: 'crown', c: '#F59E0B', d: "To'liq ruxsat" },
  { k: 'Buxgalter', icon: 'chart-bar', c: '#3B82F6', d: "Moliyaviy bo'lim, hisobotlar" },
  { k: 'Omborchi', icon: 'cube-outline', c: '#F97316', d: 'Ombor va zaxiralar' },
  { k: 'Kassir', icon: 'cash-register', c: '#22C55E', d: 'Savdo (kassa), qaytarish' },
  { k: 'Sotuvchi', icon: 'cart-outline', c: '#EC4899', d: 'Savdo, mijozlar' },
  { k: 'Agent', icon: 'account-tie', c: '#06B6D4', d: "Yetkazib beruvchi xodimi: kam qoldiq xabari, buyurtmani tasdiqlash" },
];

const ROLE_PERMS: Record<string, string[]> = {
  'Savdo (kassa)': ['Tadbirkor', 'Kassir', 'Sotuvchi'],
  'Mahsulotlar va ombor': ['Tadbirkor', 'Omborchi'],
  'Xaridlar va yetkazib beruvchilar': ['Tadbirkor', 'Omborchi', 'Buxgalter'],
  'Mijozlar va qarzdorlik': ['Tadbirkor', 'Buxgalter', 'Sotuvchi'],
  'Xarajatlar va ish haqi': ['Tadbirkor', 'Buxgalter'],
  'Hisobotlar va tahlil': ['Tadbirkor', 'Buxgalter'],
  "Sozlamalar va tarif": ['Tadbirkor'],
  "Agentlar va buyurtma so'rovlari": ['Tadbirkor', 'Omborchi'],
  "Kam qoldiq xabarini olish (SMS/Telegram)": ['Agent'],
  'Agent portali: buyurtmani tasdiqlash / rad etish': ['Agent'],
};

export function BizSettingsScreen() {
  const t = useTheme();
  const ui = useUI();
  const { account, updateAccount, changePassword, resetData, deleteAccount } = useStore();
  const { d, set, nav } = useMetrics();
  const s = d.settings;
  const [tab, setTab] = useState('main');
  const [org, setOrg] = useState({ company: s.company, inn: s.inn, phone: s.phone, email: s.email, address: s.address });
  const [userForm, setUserForm] = useState(false);
  const [pw, setPw] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [tg, setTg] = useState(false);
  const { lang, setLang } = useLang();
  const upd = (patch: Partial<BizSettings>) => set((x) => ({ ...x, settings: { ...x.settings, ...patch } }));
  const togg = (group: 'notif' | 'integrations' | 'payMethods' | 'receipt', k: string, v: boolean) => upd({ [group]: { ...s[group], [k]: v } } as any);

  const Row = ({ label, children, icon }: { label: string; children: React.ReactNode; icon?: string }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, flexWrap: 'wrap' }}>
      {icon ? <Icon name={icon} size={19} color={t.sub} /> : null}
      <T size={13.5} style={{ flex: 1, minWidth: 140 }}>{label}</T>
      {children}
    </View>
  );

  const show = (k: string) => tab === 'main' || tab === k;
  return (
    <Screen>
      <PageHeader icon="cog-outline" title="Sozlamalar" subtitle="Tizim, do'kon, foydalanuvchilar va boshqa asosiy parametrlarni boshqaring." />
      <Pills value={tab} onChange={setTab} items={[['main', 'Asosiy sozlamalar'], ['users', 'Foydalanuvchilar'], ['roles', 'Rollar va ruxsatlar'], ['stores', "Do'konlar"], ['pos', "Kassa va to'lovlar"], ['int', 'Integratsiyalar'], ['backup', 'Zaxira nusxa']].map(([k, l]) => ({ key: k, label: l }))} />
      <Grid min={300}>
        {show('main') && (
          <Card title="Tashkilot ma'lumotlari" icon="office-building-outline" basis={420} grow={1.4}
            right={<Btn small title="Saqlash" icon="content-save-outline" onPress={() => { upd(org); ui.toast("Tashkilot ma'lumotlari saqlandi"); }} />}>
            <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
              <View style={{ width: 96, height: 96, borderRadius: 20, backgroundColor: alpha(t.primary, 0.2), alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: alpha(t.primary2, 0.5) }}>
                <Icon name="storefront" size={46} color={t.primary2} />
              </View>
              <View style={{ flex: 1, minWidth: 240, gap: 10 }}>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <Input label="Tashkilot nomi *" value={org.company} onChangeText={(v) => setOrg({ ...org, company: v })} style={{ flex: 1, minWidth: 180 }} />
                  <Input label="INN" value={org.inn} onChangeText={(v) => setOrg({ ...org, inn: v.replace(/\D/g, '').slice(0, 9) })} style={{ flex: 1, minWidth: 120 }} keyboardType="numeric" />
                </View>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <Input label="Telefon" value={org.phone} onChangeText={(v) => setOrg({ ...org, phone: v })} style={{ flex: 1, minWidth: 160 }} />
                  <Input label="Email" value={org.email} onChangeText={(v) => setOrg({ ...org, email: v })} style={{ flex: 1, minWidth: 160 }} />
                </View>
                <Input label="Manzil" value={org.address} onChangeText={(v) => setOrg({ ...org, address: v })} icon="map-marker-outline" />
              </View>
            </View>
          </Card>
        )}
        {show('main') && (
          <Card title="Tizim sozlamalari" icon="cog-outline" basis={300}>
            <Row label="Tizim tili" icon="web"><Select compact value={lang} onChange={(v) => setLang(v as Lang)} options={LANGS} style={{ width: 210 }} /></Row>
            <Row label="Asosiy valyuta" icon="currency-usd"><Select compact value={s.currency} onChange={(v) => upd({ currency: v })} options={["So'm (UZS)", 'USD ($)'].map((x) => ({ value: x, label: x }))} style={{ width: 150 }} /></Row>
            <Row label="Moliyaviy yil boshi" icon="calendar"><Select compact value={s.fiscalStart} onChange={(v) => upd({ fiscalStart: v })} options={['1-yanvar', '1-aprel', '1-iyul'].map((x) => ({ value: x, label: x }))} style={{ width: 150 }} /></Row>
            <Row label="QQS (soliq stavkasi)" icon="percent">
              <Toggle value={s.vatOn} onChange={(v) => upd({ vatOn: v })} />
              <Input value={String(s.vat)} onChangeText={(v) => upd({ vat: Number(v.replace(/\D/g, '')) || 0 })} style={{ width: 64 }} keyboardType="numeric" />
            </Row>
            <Row label="Mavzu (tema)" icon="theme-light-dark">
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {([['light', 'white-balance-sunny'], ['dark', 'weather-night'], ['system', 'monitor']] as [ThemeMode, string][]).map(([m, i]) => (
                  <Pressable key={m} onPress={() => upd({ theme: m })} style={{ padding: 8, borderRadius: 9, borderWidth: 1, borderColor: s.theme === m ? t.primary2 : t.border, backgroundColor: s.theme === m ? alpha(t.primary, 0.2) : 'transparent' }}>
                    <Icon name={i} size={18} color={s.theme === m ? t.primary2 : t.sub} />
                  </Pressable>
                ))}
              </View>
            </Row>
          </Card>
        )}
        {show('main') && (
          <Card title="Bildirishnomalar" icon="bell-outline" basis={280}>
            {[['lowStock', 'Past zaxira haqida ogohlantirish'], ['debtDue', 'Qarzdorlik muddati eslatmasi'], ['bigExpense', 'Katta xarajatlar haqida xabar'], ['dailyReport', 'Kunlik hisobot (Email / Telegram)'], ['agentAuto', 'Kam qoldiqda agentga avtomatik xabar']].map(([k, l]) => (
              <Row key={k} label={l}><Toggle color={t.green} value={k === 'agentAuto' ? s.notif[k] !== false : !!s.notif[k]} onChange={(v) => togg('notif', k, v)} /></Row>
            ))}
          </Card>
        )}
        {show('users') && (
          <Card title={`Foydalanuvchilar (${s.users.length})`} icon="account-group-outline" basis={340} right={<Btn small title="Yangi foydalanuvchi" icon="plus" onPress={() => setUserForm(true)} />}>
            {s.users.map((u) => (
              <View key={u.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
                <Avatar name={u.name} size={32} />
                <T size={13.5} w="600" style={{ flex: 1 }}>{u.name}</T>
                <Badge text={u.role} color={ROLES.find((r) => r.k === u.role)?.c || t.primary} solid />
                <Pressable onPress={() => upd({ users: s.users.map((x) => (x.id === u.id ? { ...x, active: !x.active } : x)) })}>
                  <T size={12} color={u.active ? t.green : t.muted}>● {u.active ? 'Faol' : 'Nofaol'}</T>
                </Pressable>
                {u.role !== 'Tadbirkor' && <Pressable onPress={() => ui.confirm(`${u.name} ni o'chirasizmi?`, () => upd({ users: s.users.filter((x) => x.id !== u.id) }), { danger: true })}><Icon name="delete-outline" size={18} color={t.red} /></Pressable>}
              </View>
            ))}
          </Card>
        )}
        {show('roles') && (
          <Card title="Rollar va ruxsatlar" icon="shield-account-outline" basis={300}>
            {ROLES.map((r) => (
              <Pressable key={r.k} onPress={() => setRole(r.k)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
                <Icon name={r.icon} size={20} color={r.c} /><T w="600" size={13.5} style={{ width: 90 }}>{r.k}</T><T sub size={12.5} style={{ flex: 1 }}>{r.d}</T><Icon name="chevron-right" size={18} color={t.sub} />
              </Pressable>
            ))}
          </Card>
        )}
        {show('stores') && (
          <Card title={`Do'konlar (${d.stores.length})`} icon="storefront-outline" basis={300} right={<Btn small title="Do'kon qo'shish" icon="plus" onPress={() => nav.navigate('stores', { action: 'add' })} />}>
            {d.stores.map((st) => (
              <View key={st.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
                <IconBox icon="storefront" color={st.active ? t.green : t.muted} size={36} />
                <View style={{ flex: 1 }}><T w="600" size={13.5}>{st.name}</T><T sub size={11.5}>{st.main ? "Asosiy do'kon" : "Filial do'kon"}</T></View>
                <Badge text={st.active ? 'Faol' : 'Nofaol'} color={st.active ? t.green : t.muted} />
                <Pressable onPress={() => nav.navigate('stores', { id: st.id })}><Icon name="pencil-outline" size={18} color={t.primary2} /></Pressable>
              </View>
            ))}
          </Card>
        )}
        {show('pos') && (
          <Card title="Kassa va to'lov sozlamalari" icon="cash-register" basis={420} grow={1.4}>
            <View style={{ flexDirection: 'row', gap: 20, flexWrap: 'wrap' }}>
              <View style={{ minWidth: 150, gap: 6 }}>
                <T sub size={12.5}>Kassa qurilmasi</T>
                <Select compact value={s.posDevice || 'pos'} onChange={(v) => { upd({ posDevice: v }); ui.toast('Kassa qurilmasi saqlandi'); }} options={[{ value: 'pos', label: 'Printer (POS, 80 mm)' }, { value: 'pos58', label: 'Printer (POS, 58 mm)' }, { value: 'a4', label: 'Oddiy printer (A4)' }, { value: 'none', label: 'Printersiz' }]} />
              </View>
              <View style={{ minWidth: 150 }}>
                <T sub size={12.5} style={{ marginBottom: 4 }}>To'lov usullari</T>
                {Object.entries(s.payMethods).map(([k, v]) => (
                  <Pressable key={k} onPress={() => togg('payMethods', k, !v)} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 4 }}>
                    <Icon name={v ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={v ? t.green : t.sub} /><T size={13}>{k}</T>
                  </Pressable>
                ))}
              </View>
              <View style={{ minWidth: 200, flex: 1 }}>
                <T sub size={12.5} style={{ marginBottom: 4 }}>Chek (kvitansiya) sozlamalari</T>
                {[['logo', "Chekda logotipni ko'rsatish"], ['inn', 'INN va tashkilot nomini chiqarish'], ['qr', "QR-kod (to'lov uchun)"], ['autoPrint', 'Sotuvdan keyin avtomatik chop etish']].map(([k, l]) => (
                  <Pressable key={k} onPress={() => togg('receipt', k, !s.receipt[k])} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 4 }}>
                    <Icon name={s.receipt[k] ? 'checkbox-marked' : 'checkbox-blank-outline'} size={20} color={s.receipt[k] ? t.green : t.sub} /><T size={13}>{l}</T>
                  </Pressable>
                ))}
              </View>
            </View>
          </Card>
        )}
        {show('int') && (
          <Card title="Integratsiyalar" icon="power-plug-outline" basis={280}>
            <T sub size={12.5}>1C, kassa dasturining SQL bazasi, webhook va Excel/CSV orqali ma'lumot olish, shuningdek API va MCP tokenlari alohida bo'limda.</T>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <Btn small title="Integratsiyalar" icon="api" onPress={() => nav.navigate('integrations')} />
              <Btn small title="API va MCP" icon="robot-outline" variant="soft" onPress={() => nav.navigate('integrations', { tab: 'api' })} />
            </View>
            <Row label="Telegram bot (bildirishnomalar)" icon="send">
              <Toggle color={t.green} value={!!account?.telegramLinked} onChange={() => setTg(true)} />
            </Row>
          </Card>
        )}
        {show('backup') && (
          <Card title="Zaxira nusxa va xavfsizlik" icon="database-lock-outline" basis={300}>
            <Row label="Avtomatik zaxira nusxa"><Toggle color={t.green} value={s.autoBackup} onChange={(v) => upd({ autoBackup: v })} /></Row>
            <KV k="Oxirgi zaxira" v={s.lastBackup ? `${fmtDate(s.lastBackup)} ${fmtTime(s.lastBackup)}` : '—'} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <Btn small title="Zaxira nusxa olish" icon="download" onPress={() => { exportJSON(`hisobon-zaxira-${Date.now()}`, d); upd({ lastBackup: Date.now() }); ui.toast('Zaxira nusxa yuklab olindi'); }} />
              <Btn small title="Tiklash" icon="restore" variant="ghost" onPress={() => {
                if (Platform.OS !== 'web') return ui.toast('Tiklash hozircha veb-versiyada mavjud', 'info');
                const inp = document.createElement('input');
                inp.type = 'file'; inp.accept = 'application/json';
                inp.onchange = async () => {
                  try {
                    const txt = await inp.files![0].text();
                    const j = JSON.parse(txt);
                    if (j.kind !== 'biz') throw new Error();
                    set(() => j);
                    ui.toast("Ma'lumotlar tiklandi");
                  } catch { ui.toast("Fayl noto'g'ri", 'err'); }
                };
                inp.click();
              }} />
            </View>
            <View style={{ height: 1, backgroundColor: t.border, marginVertical: 12 }} />
            <Btn small title="Parolni o'zgartirish" icon="lock-reset" variant="ghost" onPress={() => setPw(true)} />
            <Btn small title="Demo ma'lumotlarni qayta yuklash" icon="refresh" variant="ghost" style={{ marginTop: 8 }} onPress={() => ui.confirm("Barcha ma'lumotlar demo ma'lumotlar bilan almashtiriladi. Davom etasizmi?", () => { resetData(true); ui.toast("Demo ma'lumotlar yuklandi"); }, { danger: true })} />
            <Btn small title="Ma'lumotlarni tozalash" icon="broom" variant="soft" color={t.yellow} style={{ marginTop: 8 }} onPress={() => ui.confirm("Barcha ma'lumotlar o'chiriladi (bo'sh hisob). Davom etasizmi?", () => { resetData(false); nav.setStoreId('all'); ui.toast('Tozalandi'); }, { danger: true })} />
            <Btn small title="Hisobni o'chirish" icon="delete-outline" variant="soft" color={t.red} style={{ marginTop: 8 }} onPress={() => ui.confirm("Hisobingiz va barcha ma'lumotlar serverdan butunlay o'chiriladi!", async () => { const e = await deleteAccount(); if (e) ui.toast(e, 'err'); }, { danger: true, yes: "O'chirish" })} />
          </Card>
        )}
      </Grid>
      <FormModal visible={userForm} title="Yangi foydalanuvchi" onClose={() => setUserForm(false)} initial={{ role: 'Kassir' }}
        onSubmit={(v) => { upd({ users: [...s.users, { id: uid(), name: v.name, role: v.role, active: true }] }); setUserForm(false); ui.toast("Foydalanuvchi qo'shildi"); }}
        fields={[{ key: 'name', label: 'Ism', required: true }, { key: 'role', label: 'Rol', type: 'select', options: ROLES.map((r) => ({ value: r.k, label: r.k, icon: r.icon, color: r.c })) }]} />
      <FormModal visible={pw} title="Parolni o'zgartirish" subtitle={account?.phone} onClose={() => setPw(false)}
        onSubmit={async (v) => {
          if (String(v.new).length < 8 || !/\d/.test(v.new) || !/[a-z]/i.test(v.new)) return "Yangi parol kamida 8 belgi, harf va raqamdan iborat bo'lsin";
          const e = await changePassword(v.old, v.new);
          if (e) return e;
          setPw(false); ui.toast("Parol o'zgartirildi");
        }}
        fields={[{ key: 'old', label: 'Joriy parol', type: 'password', required: true }, { key: 'new', label: 'Yangi parol', type: 'password', required: true }]} />
      <TelegramSheet visible={tg} onClose={() => setTg(false)} />
      <Sheet visible={!!role} onClose={() => setRole(null)} title={`Rol: ${role}`} subtitle="Ushbu rol uchun ruxsatlar" width={440}>
        {Object.entries(ROLE_PERMS).map(([sec, roles]) => {
          const ok = role ? roles.includes(role) : false;
          return (
            <View key={sec} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
              <Icon name={ok ? 'check-circle' : 'close-circle-outline'} size={20} color={ok ? t.green : t.muted} />
              <T style={{ flex: 1 }}>{sec}</T><T sub size={12}>{ok ? 'Ruxsat bor' : "Ruxsat yo'q"}</T>
            </View>
          );
        })}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center' }}>
          <T sub size={12.5} style={{ flex: 1 }}>Bu roldagi foydalanuvchilar: {s.users.filter((u) => u.role === role).length} ta</T>
          <Btn small title="Foydalanuvchi qo'shish" icon="plus" onPress={() => { setRole(null); setUserForm(true); }} />
        </View>
      </Sheet>
    </Screen>
  );
}
