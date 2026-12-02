import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, Grid, Icon, IconBox, Input, PageHeader, Pills, Progress, Screen, T, useUI } from '../../components/ui';
import { copyText, daysBetween, fmt, fmtDate, som } from '../../utils';
import { api, errMsg } from '../../api';
import { CheckoutSheet, InvoicesSheet } from '../../components/Connect';
import { useStore } from '../../store';
import { useMetrics } from './metrics';

const PLANS = [
  { k: 'start', name: 'Start', sub: 'Kichik biznes uchun', price: 99000, icon: 'send', stores: 1, users: 3, gb: 5, feats: ["1 ta do'kon", '3 ta foydalanuvchi', '5 GB fayl saqlash', 'Asosiy savdo va ombor', 'Hisobotlar (asosiy)'] },
  { k: 'standard', name: 'Standard', sub: "O'sib borayotgan biznes uchun", price: 199000, icon: 'chart-bar', stores: 3, users: 10, gb: 25, feats: ["3 ta do'kon", '10 ta foydalanuvchi', '25 GB fayl saqlash', "To'liq moliyaviy hisobotlar", 'Tahlil va oddiy prognoz'] },
  { k: 'business', name: 'Business', sub: 'Professional biznes uchun', price: 299000, icon: 'crown', stores: 10, users: 20, gb: 100, popular: true, feats: ["10 ta do'kon", '20 ta foydalanuvchi', '100 GB fayl saqlash', "To'liq tahlil va prognoz (AI)", 'API va integratsiyalar', "Ustuvor texnik qo'llab-quvvatlash"] },
  { k: 'enterprise', name: 'Enterprise', sub: 'Katta tarmoqlar uchun', price: 0, icon: 'office-building', stores: 999, users: 999, gb: 1000, feats: ["Cheksiz do'konlar", 'Cheksiz foydalanuvchi', '1 TB+ fayl saqlash', 'Maxsus integratsiyalar', 'Shaxsiy menejer', "SLA qo'llab-quvvatlash"] },
] as const;

export function Tariff() {
  const t = useTheme();
  const ui = useUI();
  const { account, applyServerData } = useStore();
  const [order, setOrder] = useState<{ plan: string; months: number } | null>(null);
  const [invoices, setInvoices] = useState(false);
  const [refs, setRefs] = useState<{ invited: number; active: number; commission: number; code: string } | null>(null);
  const { d, set } = useMetrics();
  const [tab, setTab] = useState('plans');
  const [yearly, setYearly] = useState(false);
  useEffect(() => { if (tab === 'partner') api('/referrals').then(setRefs).catch(() => {}); }, [tab]);
  const s = d.settings;
  const cur = PLANS.find((p) => p.k === s.plan)!;
  const left = Math.max(0, daysBetween(Date.now(), s.planUntil));
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://hisobon.uz';
  const ref = `${origin}/?ref=${account?.refCode || ''}`;

  const buy = (k: string, months = 1) => {
    if (k === 'enterprise') {
      return ui.confirm("Enterprise tarifi bo'yicha menejer siz bilan bog'lanishi uchun so'rov yuborilsinmi?", async () => {
        try {
          await api('/support', { body: { kind: 'lead', text: `Enterprise tarif so'rovi: ${d.settings.company}, ${d.stores.length} ta do'kon, tel: ${account?.phone}` } });
          ui.toast("So'rovingiz qabul qilindi. Menejer siz bilan bog'lanadi.");
        } catch (e) { ui.toast(errMsg(e), 'err'); }
      }, { title: 'Enterprise', yes: 'Yuborish' });
    }
    setOrder({ plan: k, months });
  };

  return (
    <Screen>
      <PageHeader icon="crown-outline" title="Tarif va hamkorlik" subtitle="Tizim tariflari, obuna holati, yangilash, tarif sotib olish va hamkorlik dasturi." />
      <Pills value={tab} onChange={setTab} items={[{ key: 'plans', label: 'Tariflar va obuna' }, { key: 'partner', label: 'Hamkorlik (Affiliate)' }, { key: 'promo', label: 'Promokod' }]} />
      <Grid min={320}>
        <Card basis={560} grow={2} style={{ borderColor: alpha(t.green, 0.6), backgroundColor: t.dark ? alpha(t.green, 0.08) : t.card }}>
          <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <IconBox icon="crown" color={t.green} size={70} radius={18} />
            <View style={{ flex: 1, minWidth: 200, gap: 4 }}>
              <Badge text="Joriy obuna" color={t.green} solid icon="check" />
              <T size={22} w="800">{cur.name} tarif</T>
              <T sub size={13}>Faol muddat: {fmtDate(s.planUntil)} gacha</T>
              <Progress value={left / 31} color={t.green} />
              <T size={12} sub>Qolgan muddat: {left} kun</T>
            </View>
            <View style={{ gap: 6, minWidth: 180 }}>
              <T size={13}>🏬 Do'konlar: {d.stores.length} / {cur.stores > 100 ? '∞' : cur.stores}</T>
              <T size={13}>👥 Foydalanuvchilar: {s.users.length} / {cur.users > 100 ? '∞' : cur.users}</T>
              <T size={13}>💾 Xotira: 1.2 GB / {cur.gb} GB</T>
            </View>
            <View style={{ gap: 8 }}>
              <Btn title="Tarifni yangilash" icon="refresh" onPress={() => buy(s.plan)} />
              <Btn title="Tarifni kengaytirish" icon="plus" variant="outline" onPress={() => setTab('plans')} />
              <Btn title="To'lovlar tarixi" icon="receipt-text-outline" variant="ghost" onPress={() => setInvoices(true)} />
            </View>
          </View>
        </Card>
        <LinearGradient colors={['#5B21B6', '#7C3AED', '#4C1D95']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 16, padding: 18, gap: 8, flexBasis: 300 }} {...({ basis: 300 } as any)}>
          <T size={20} w="800" color="#fff">Biz bilan hamkorlik qiling! 🤝</T>
          <T size={13} color="#E9D5FF">HISOBON'ni tavsiya qiling va har bir mijoz uchun komissiya oling.</T>
          <Btn title="Hamkorlik dasturi" iconRight="arrow-right" variant="soft" color="#fff" style={{ alignSelf: 'flex-start' }} onPress={() => setTab('partner')} />
        </LinearGradient>
      </Grid>

      {tab === 'plans' && (
        <>
          <Card title="Tariflar" icon="layers-outline" right={
            <View style={{ flexDirection: 'row', padding: 3, borderRadius: 12, backgroundColor: t.card2 }}>
              {[['Oylik', false], ['Yillik -20%', true]].map(([l, y]) => (
                <Pressable key={String(l)} onPress={() => setYearly(y as boolean)} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, backgroundColor: yearly === y ? t.primary : 'transparent' }}>
                  <T size={12.5} w="600" color={yearly === y ? '#fff' : t.sub}>{l as string}</T>
                </Pressable>
              ))}
            </View>}>
            <Grid min={240}>
              {PLANS.map((p) => {
                const active = p.k === s.plan;
                const popular = 'popular' in p && p.popular;
                return (
                  <View key={p.k} style={{ padding: 16, borderRadius: 16, borderWidth: active || popular ? 2 : 1, borderColor: active ? t.yellow : popular ? t.primary2 : t.border, backgroundColor: active ? alpha(t.yellow, 0.06) : t.dark ? t.card2 : t.card, gap: 8 }}>
                    {popular && <View style={{ position: 'absolute', top: -11, right: 12 }}><Badge text="Eng ommabop" color={t.yellow} solid /></View>}
                    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                      <IconBox icon={p.icon} color={active ? t.yellow : t.primary} size={40} />
                      <View><T w="800" size={16}>{p.name}</T><T sub size={11.5}>{p.sub}</T></View>
                    </View>
                    <T size={20} w="800" style={{ marginVertical: 4 }}>{p.price ? `${fmt(yearly ? p.price * 0.8 : p.price)} so'm / oy` : 'Bepul kelishuv'}</T>
                    {p.feats.map((f) => <View key={f} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="check" size={16} color={t.green} /><T size={12.5}>{f}</T></View>)}
                    <Btn title={active ? 'Joriy tarif' : p.k === 'enterprise' ? "Bog'lanish" : 'Sotib olish'} icon={active ? 'check' : p.k === 'enterprise' ? 'phone' : undefined}
                      color={active ? t.yellow : undefined} style={{ marginTop: 8 }} onPress={() => buy(p.k, yearly ? 12 : 1)} />
                  </View>
                );
              })}
            </Grid>
          </Card>
          <Grid min={300}>
            <Card title="Tarif imkoniyatlari taqqoslash" icon="chart-bar" basis={480} grow={1.6}>
              {[['Imkoniyatlar', 'Start', 'Standard', 'Business', 'Enterprise'], ["Do'konlar soni", '1', '3', '10', 'Cheksiz'], ['Foydalanuvchilar soni', '3', '10', '20', 'Cheksiz'], ['Fayl saqlash (xotira)', '5 GB', '25 GB', '100 GB', '1 TB+'],
                ['Tahlil va prognoz (AI)', '—', '✓', '✓', '✓'], ['API va integratsiyalar', '—', '—', '✓', '✓'], ["Ustuvor qo'llab-quvvatlash", '—', '✓', '✓', '✓']].map((r, i) => (
                <View key={r[0]} style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6) }}>
                  {r.map((c, j) => <T key={j} size={12.5} w={i === 0 ? '700' : '500'} color={c === '✓' ? t.green : i === 0 ? t.sub : undefined} style={{ flex: j === 0 ? 1.8 : 1, textAlign: j ? 'center' : 'left', backgroundColor: j === 3 ? alpha(t.yellow, 0.08) : 'transparent' }}>{c}</T>)}
                </View>
              ))}
            </Card>
            <Card title="Tarifni uzaytirish" icon="sync" basis={300}>
              {[[1, 0], [3, 10], [12, 20]].map(([m, disc]) => (
                <Pressable key={m} onPress={() => buy(s.plan, m)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: t.border, marginBottom: 6 }}>
                  <Icon name="clock-outline" size={18} color={t.primary2} /><T size={13} style={{ flex: 1 }}>{m} oyga uzaytirish</T>
                  <T w="700" size={13}>{som(cur.price * m * (1 - disc / 100))}</T>{disc ? <Badge text={`-${disc}%`} color={t.green} solid /> : null}
                </Pressable>
              ))}
              <T w="700" style={{ marginTop: 8, marginBottom: 6 }}>To'lov usullari</T>
              {['Uzcard / Humo', 'Bank karta (Visa / Mastercard)', 'Click / Payme', "Bank o'tkazmasi (yuridik shaxslar)"].map((x) => (
                <View key={x} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 4 }}><Icon name="credit-card-outline" size={16} color={t.sub} /><T size={12.5}>{x}</T></View>
              ))}
            </Card>
          </Grid>
        </>
      )}
      {tab === 'partner' && (
        <Card title="Hamkorlik dasturi" icon="account-group-outline">
          <T sub size={13}>Tizimni tavsiya qiling va har bir faol mijoz uchun 20% komissiya oling.</T>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
            <T sub>Sizning havola:</T>
            <View style={{ flex: 1, minWidth: 220, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: t.border, backgroundColor: t.input }}><T>{ref}</T></View>
            <Btn icon="content-copy" title="Nusxalash" variant="soft" onPress={async () => { await copyText(ref); ui.toast('Havola nusxalandi'); }} />
          </View>
          <Grid min={180} style={{ marginTop: 14 }}>
            {[['account-plus-outline', 'Taklif qilingan', refs ? `${refs.invited} ta` : '…', t.primary2], ['account-check-outline', "Faol (to'lagan) mijoz", refs ? `${refs.active} ta` : '…', t.green], ['cash-multiple', 'Sizning komissiyangiz (20%)', refs ? som(refs.commission) : '…', t.yellow]].map(([i, l, v, c]) => (
              <View key={l} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: t.border }}>
                <IconBox icon={i} color={c} size={40} /><View><T sub size={12}>{l}</T><T w="800" size={16}>{v}</T></View>
              </View>
            ))}
          </Grid>
        </Card>
      )}
      {tab === 'promo' && <Promo onApply={async (c) => {
        try {
          const r = await api<{ days: number; data: any }>('/promo/apply', { body: { code: c } });
          applyServerData(r.data);
          ui.toast(`Promokod qabul qilindi: +${r.days} kun bepul!`);
        } catch (e) { ui.toast(errMsg(e), 'err'); }
      }} />}
      <CheckoutSheet order={order} onClose={() => setOrder(null)} />
      <InvoicesSheet visible={invoices} onClose={() => setInvoices(false)} />
    </Screen>
  );
}

function Promo({ onApply }: { onApply: (c: string) => void | Promise<void> }) {
  const [c, setC] = useState('');
  return (
    <Card title="Promokod" icon="ticket-percent-outline">
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <Input value={c} onChangeText={setC} placeholder="Promokodni kiriting (demo: HISOBON2026)" style={{ flex: 1, minWidth: 240 }} />
        <Btn title="Qo'llash" icon="check" onPress={() => onApply(c)} />
      </View>
    </Card>
  );
}
