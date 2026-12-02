import React, { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Avatar, Badge, Btn, Card, FormModal, Grid, Icon, PageHeader, Screen, Select, T, Toggle, useUI } from '../../components/ui';
import { exportJSON, fmtDate, fmtTime } from '../../utils';
import { useStore } from '../../store';
import { usePM } from './pm';
import { PersonalSettings, ThemeMode } from '../../types';
import { LANGS, Lang, useLang } from '../../i18n';
import { Sheet, Input } from '../../components/ui';
import { TelegramSheet } from '../../components/Connect';
import { uid } from '../../utils';

export function PSettings() {
  const t = useTheme();
  const ui = useUI();
  const { account, updateAccount, changePassword, resetData, deleteAccount } = useStore();
  const { d, set, nav } = usePM();
  const s = d.settings;
  const [prof, setProf] = useState(false);
  const [pw, setPw] = useState(false);
  const [tg, setTg] = useState(false);
  const [cards, setCards] = useState(false);
  const [card, setCard] = useState({ num: '', holder: '' });
  const { lang, setLang } = useLang();
  const upd = (p: Partial<PersonalSettings>) => set((x) => ({ ...x, settings: { ...x.settings, ...p } }));
  const Row = ({ icon, label, children }: { icon: string; label: string; children: React.ReactNode }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7, flexWrap: 'wrap' }}>
      <Icon name={icon} size={19} color={t.primary2} /><T size={13.5} style={{ flex: 1, minWidth: 140 }}>{label}</T>{children}
    </View>
  );
  return (
    <Screen>
      <PageHeader icon="cog-outline" title="Sozlamalar" subtitle="Ilova va hisobingizni shaxsiy ehtiyojlaringizga moslab sozlang." />
      <Grid min={300}>
        <Card title="Umumiy sozlamalar" icon="cog" basis={400} grow={1.3}>
          <Row icon="database-outline" label="Asosiy valyuta"><Select compact value={s.currency} onChange={(v) => upd({ currency: v })} options={["UZS – O'zbekiston so'mi", 'USD – AQSh dollari'].map((x) => ({ value: x, label: x }))} style={{ width: 230 }} /></Row>
          <Row icon="calendar" label="Hisob-kitob davri"><Select compact value={nav.period.key} onChange={(v) => nav.setPeriodKey(v as any)} options={[{ value: 'month', label: 'Oylik' }, { value: '7d', label: 'Haftalik' }, { value: 'year', label: 'Yillik' }]} style={{ width: 230 }} /></Row>
          <Row icon="calendar-week" label="Hafta boshlanishi"><Select compact value={s.weekStart} onChange={(v) => upd({ weekStart: v })} options={['Dushanba', 'Yakshanba'].map((x) => ({ value: x, label: x }))} style={{ width: 230 }} /></Row>
          <Row icon="calendar-text" label="Sana formati"><Select compact value={s.dateFormat} onChange={(v) => upd({ dateFormat: v })} options={['DD.MM.YYYY', 'YYYY-MM-DD'].map((x) => ({ value: x, label: x }))} style={{ width: 230 }} /></Row>
          <Row icon="numeric" label="Raqam formati"><Select compact value={s.numberFormat || 'space'} onChange={(v) => upd({ numberFormat: v as any })} options={[{ value: 'space', label: '1 000 000' }, { value: 'comma', label: '1,000,000' }, { value: 'dot', label: '1.000.000' }]} style={{ width: 230 }} /></Row>
        </Card>
        <Card title="Profil va hisob" icon="account-outline" basis={300}>
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Avatar name={account?.name || ''} size={64} color="#7C3AED" />
            <View style={{ flex: 1 }}>
              <T w="800" size={16}>{account?.name}</T>
              <T sub size={12.5}>{account?.email || '—'}</T>
              <T sub size={12.5}>{account?.phone}</T>
            </View>
          </View>
          <Btn small title="Profilni tahrirlash" icon="pencil-outline" variant="outline" style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={() => setProf(true)} />
        </Card>
        <Card title="Xavfsizlik" icon="shield-check-outline" basis={280}>
          <Pressable onPress={() => setPw(true)}><Row icon="key-outline" label="Parolni o'zgartirish"><Icon name="chevron-right" size={20} color={t.sub} /></Row></Pressable>
          <Row icon="shield-lock-outline" label="Ikki bosqichli himoya (2FA)"><Toggle value={!!s.security.twoFA} onChange={(v) => upd({ security: { ...s.security, twoFA: v } })} /></Row>
          <Row icon="bell-outline" label="Kirish bildirishnomalari"><Toggle value={!!s.security.loginAlerts} onChange={(v) => upd({ security: { ...s.security, loginAlerts: v } })} /></Row>
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="Bildirishnomalar" icon="bell-outline" basis={380}>
          {[['payments', "To'lovlar muddati haqida eslatma", 'calendar-clock'], ['budget', 'Byudjet limiti haqida ogohlantirish', 'chart-pie'], ['goals', "Maqsadlar bo'yicha eslatma", 'target'], ['monthly', "Oylik hisobot tayyor bo'lganda", 'chart-bar']].map(([k, l, i]) => (
            <Row key={k} icon={i} label={l}><Toggle value={!!s.notif[k]} onChange={(v) => upd({ notif: { ...s.notif, [k]: v } })} /></Row>
          ))}
        </Card>
        <Card title="To'lovlar va integratsiya" icon="credit-card-outline" basis={300}>
          <Pressable onPress={() => setCards(true)}><Row icon="bank-outline" label={`Bank kartalari (${(s.cards || []).length})`}><Icon name="chevron-right" size={20} color={t.sub} /></Row></Pressable>
          <Pressable onPress={() => setTg(true)}><Row icon="send" label="Telegram xabarnoma"><Badge text={account?.telegramLinked ? 'Ulangan' : 'Ulash'} color={account?.telegramLinked ? t.green : t.primary2} /></Row></Pressable>
          <Row icon="message-text-outline" label="SMS bildirishnoma"><Toggle value={!!s.notif.sms} onChange={(v) => upd({ notif: { ...s.notif, sms: v } })} /></Row>
        </Card>
      </Grid>
      <Grid min={260}>
        <Card title="Ko'rinish (Tema)" icon="palette-outline" basis={360}>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            {([['light', "Yorug' (Light)", '#F4F2FC', '#fff'], ['dark', "Qorong'i (Dark)", '#0B0B25', '#1A1A47'], ['system', 'Avtomatik', '#6D28D9', '#1E1B4B']] as [ThemeMode, string, string, string][]).map(([m, l, a, b]) => (
              <Pressable key={m} onPress={() => upd({ theme: m })} style={{ flex: 1, minWidth: 100, gap: 6, alignItems: 'center' }}>
                <View style={{ width: '100%', height: 70, borderRadius: 12, backgroundColor: a, borderWidth: 2, borderColor: s.theme === m ? t.primary2 : t.border, padding: 8, gap: 5 }}>
                  <View style={{ height: 8, width: '60%', borderRadius: 4, backgroundColor: b }} />
                  <View style={{ height: 8, width: '80%', borderRadius: 4, backgroundColor: b }} />
                  <View style={{ height: 8, width: '40%', borderRadius: 4, backgroundColor: '#8B5CF6' }} />
                  {s.theme === m && <View style={{ position: 'absolute', top: 6, right: 6 }}><Icon name="check-circle" size={18} color={t.primary2} /></View>}
                </View>
                <T size={12.5}>{l}</T>
              </Pressable>
            ))}
          </View>
        </Card>
        <Card title="Ma'lumotlar va zaxira" icon="database-outline" basis={300}>
          <Row icon="cloud-outline" label="Ma'lumotlarni bulutda saqlash"><Toggle value={s.cloud} onChange={(v) => upd({ cloud: v })} /></Row>
          <Row icon="download" label="Zaxira nusxa olish (Backup)"><Btn small title="Hozir saqlash" variant="outline" onPress={() => { exportJSON(`shaxsiy-moliya-${Date.now()}`, d); upd({ lastBackup: Date.now() }); ui.toast('Zaxira nusxa saqlandi'); }} /></Row>
          {s.lastBackup ? <T sub size={12}>Oxirgi zaxira: {fmtDate(s.lastBackup)} {fmtTime(s.lastBackup)}</T> : null}
          <Pressable onPress={() => {
            if (Platform.OS !== 'web') return ui.toast('Tiklash hozircha veb-versiyada', 'info');
            const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json';
            inp.onchange = async () => { try { const j = JSON.parse(await inp.files![0].text()); if (j.kind !== 'personal') throw 0; set(() => j); ui.toast("Ma'lumotlar tiklandi"); } catch { ui.toast("Fayl noto'g'ri", 'err'); } };
            inp.click();
          }}><Row icon="upload" label="Ma'lumotlarni tiklash (Restore)"><Icon name="chevron-right" size={20} color={t.sub} /></Row></Pressable>
          <Pressable onPress={() => ui.confirm("Demo ma'lumotlar qayta yuklansinmi? Joriy ma'lumotlar almashtiriladi.", () => resetData(true), { danger: true })}><Row icon="refresh" label="Demo ma'lumotlarni yuklash"><Icon name="chevron-right" size={20} color={t.sub} /></Row></Pressable>
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 240 } as any)}>
          <Card title="Til" icon="web">
            <Select value={lang} onChange={(v) => setLang(v as Lang)} options={LANGS} />
          </Card>
          <Btn title="Hisobni o'chirish" icon="delete-outline" variant="soft" color={t.red} onPress={() => ui.confirm("Hisobingiz va barcha ma'lumotlar serverdan butunlay o'chiriladi!", async () => { const e = await deleteAccount(); if (e) ui.toast(e, 'err'); }, { danger: true, yes: "O'chirish" })} />
        </View>
      </Grid>
      <FormModal visible={prof} title="Profilni tahrirlash" onClose={() => setProf(false)} initial={{ name: account?.name, email: account?.email }}
        onSubmit={async (v) => { const e = await updateAccount({ name: v.name, email: v.email || '' }); if (e) return e; setProf(false); ui.toast('Profil yangilandi'); }}
        fields={[{ key: 'name', label: 'Ism-familiya', required: true }, { key: 'email', label: 'Email' }]} />
      <FormModal visible={pw} title="Parolni o'zgartirish" onClose={() => setPw(false)}
        onSubmit={async (v) => {
          if (String(v.new).length < 8 || !/\d/.test(v.new) || !/[a-z]/i.test(v.new)) return "Yangi parol kamida 8 belgi, harf va raqamdan iborat bo'lsin";
          const e = await changePassword(v.old, v.new);
          if (e) return e;
          setPw(false); ui.toast("Parol o'zgartirildi");
        }}
        fields={[{ key: 'old', label: 'Joriy parol', type: 'password', required: true }, { key: 'new', label: 'Yangi parol', type: 'password', required: true }]} />
      <TelegramSheet visible={tg} onClose={() => setTg(false)} />
      <Sheet visible={cards} onClose={() => setCards(false)} title="Bank kartalari" subtitle="Karta raqami to'liq saqlanmaydi — faqat oxirgi 4 raqam" width={460}>
        {(s.cards || []).map((c) => (
          <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <Icon name="credit-card-outline" size={22} color={t.primary2} />
            <View style={{ flex: 1 }}><T w="700">{c.bank} •••• {c.last4}</T><T sub size={12}>{c.holder}</T></View>
            <Pressable onPress={() => upd({ cards: (s.cards || []).filter((x) => x.id !== c.id) })}><Icon name="delete-outline" size={20} color={t.red} /></Pressable>
          </View>
        ))}
        <View style={{ gap: 10, marginTop: 8 }}>
          <Input label="Karta raqami" value={card.num.replace(/(\d{4})(?=\d)/g, '$1 ')} onChangeText={(v) => setCard({ ...card, num: v.replace(/\D/g, '').slice(0, 16) })} placeholder="8600 0000 0000 0000" keyboardType="numeric" icon="credit-card-outline" />
          <Input label="Karta egasi" value={card.holder} onChangeText={(v) => setCard({ ...card, holder: v.toUpperCase() })} placeholder="ISM FAMILIYA" icon="account-outline" />
          <Btn title="Kartani qo'shish" icon="plus" onPress={() => {
            const n = card.num;
            const luhn = n.split('').reverse().map(Number).reduce((a, d, i) => a + (i % 2 ? (d * 2 > 9 ? d * 2 - 9 : d * 2) : d), 0) % 10 === 0;
            if (n.length !== 16 || !luhn) return ui.toast("Karta raqami noto'g'ri", 'err');
            if (card.holder.trim().length < 3) return ui.toast('Karta egasini kiriting', 'err');
            const bank = n.startsWith('8600') ? 'Uzcard' : n.startsWith('9860') ? 'Humo' : n.startsWith('4') ? 'Visa' : n.startsWith('5') ? 'Mastercard' : 'Karta';
            upd({ cards: [...(s.cards || []), { id: uid(), last4: n.slice(-4), holder: card.holder.trim(), bank }] });
            setCard({ num: '', holder: '' });
            ui.toast(`${bank} kartasi qo'shildi`);
          }} />
        </View>
      </Sheet>
    </Screen>
  );
}
