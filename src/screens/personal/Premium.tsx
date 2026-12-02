import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, Grid, Icon, IconBox, PageHeader, Screen, T, useUI } from '../../components/ui';
import { fmt, som } from '../../utils';
import { usePM } from './pm';
import { CheckoutSheet, InvoicesSheet } from '../../components/Connect';

const PLANS = [
  { k: 'free', name: 'Bepul', sub: 'Asosiy imkoniyatlar', price: 0, icon: 'sprout', color: '#22C55E', feats: ['Daromad va xarajatlarni yozish', 'Asosiy byudjet (1 ta)', 'Maqsadlar (1 ta)', 'Oylik oddiy hisobot', 'Eslatmalar (cheklangan)'] },
  { k: 'premium', name: 'Premium', sub: 'Kengaytirilgan imkoniyatlar', price: 29000, icon: 'crown', color: '#F59E0B', popular: true, feats: ['Cheksiz daromad va xarajatlar', 'Cheksiz byudjetlar', 'Cheksiz maqsadlar', "To'lovlar va eslatmalar (to'liq)", 'Kengaytirilgan hisobotlar (Excel/PDF)', 'Bulutda zaxira nusxa va sinxronlash'] },
  { k: 'pro', name: 'Pro', sub: "Biznes va ilg'or foydalanuvchilar uchun", price: 59000, icon: 'diamond-stone', color: '#8B5CF6', feats: ["Premium'dagi barcha imkoniyatlar", 'Moliyaviy prognoz va tahlil (AI)', 'Cheksiz qurilmalarda sinxronlash', 'Kengaytirilgan eksport (Excel, PDF)', "Prioritet qo'llab-quvvatlash", 'Yangi funksiyalarga erta kirish'] },
] as const;

export function Premium() {
  const t = useTheme();
  const ui = useUI();
  const { d, set } = usePM();
  const [bill, setBill] = useState<1 | 12 | 24>(1);
  const [method, setMethod] = useState('Uzcard');
  const [order, setOrder] = useState<{ plan: string; months: number; method: string } | null>(null);
  const [invoices, setInvoices] = useState(false);
  const disc = bill === 12 ? 0.8 : bill === 24 ? 0.7 : 1;
  const choose = (k: string, price: number) => {
    if (k === d.settings.plan) return ui.toast('Bu sizning joriy tarifingiz', 'info');
    if (!price) return ui.confirm("Bepul tarifga o'tasizmi?", () => set((x) => ({ ...x, settings: { ...x.settings, plan: 'free' } })));
    setOrder({ plan: k, months: bill, method: method === "Bank o'tkazmasi" ? 'Uzcard' : method });
  };
  return (
    <Screen>
      <PageHeader icon="crown-outline" title="Tariflar (Premium)" subtitle="O'zingizga mos tarifni tanlang va Shaxsiy Moliyadan to'liq imkoniyatlarda foydalaning." />
      <View style={{ alignSelf: 'center', flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: t.card, borderWidth: 1, borderColor: t.border }}>
        {([[1, 'Oylik', ''], [12, 'Yillik', '-20%'], [24, '2 yillik', '-30%']] as const).map(([b, l, s]) => (
          <Pressable key={b} onPress={() => setBill(b)} style={{ paddingHorizontal: 22, paddingVertical: 9, borderRadius: 11, backgroundColor: bill === b ? t.primary : 'transparent', flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <T w="600" color={bill === b ? '#fff' : t.text}>{l}</T>{s ? <Badge text={s} color={t.green} solid /> : null}
          </Pressable>
        ))}
      </View>
      <Grid min={300}>
        <View {...({ basis: 640, grow: 2.2 } as any)}>
          <Grid min={240}>
            {PLANS.map((p) => {
              const cur = d.settings.plan === p.k;
              const pop = 'popular' in p && p.popular;
              const inner = (
                <View style={{ padding: 18, gap: 8 }}>
                  {pop && <View style={{ position: 'absolute', top: 0, right: 0, paddingHorizontal: 10, paddingVertical: 4, borderBottomLeftRadius: 10, backgroundColor: t.yellow }}><T size={11} w="800" color="#1E1B4B">Eng ommabop</T></View>}
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                    <IconBox icon={p.icon} color={p.color} size={44} solid={!pop} />
                    <View><T w="800" size={18} color={pop ? '#fff' : undefined}>{p.name}</T><T size={12} color={pop ? '#E9D5FF' : t.sub}>{p.sub}</T></View>
                  </View>
                  <T w="800" size={26} color={pop ? '#fff' : undefined} style={{ marginVertical: 6 }}>{fmt(p.price * disc)} so'm{p.price ? <T size={13} color={pop ? '#E9D5FF' : t.sub}> / oy</T> : null}</T>
                  {p.feats.map((f) => <View key={f} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="check" size={16} color={pop ? '#86EFAC' : t.green} /><T size={12.5} color={pop ? '#fff' : undefined}>{f}</T></View>)}
                  <Btn title={cur ? 'Joriy tarif' : p.price ? `${p.name}'ni tanlash` : 'Hozir foydalanish'} icon={cur ? 'check' : undefined} variant={pop ? 'soft' : 'outline'} color={pop ? '#fff' : undefined} style={{ marginTop: 10 }} onPress={() => choose(p.k, p.price)} />
                </View>
              );
              return pop ? (
                <LinearGradient key={p.k} colors={['#7C3AED', '#5B21B6']} style={{ borderRadius: 18, overflow: 'hidden', borderWidth: cur ? 2 : 0, borderColor: t.yellow }}>{inner}</LinearGradient>
              ) : (
                <View key={p.k} style={{ borderRadius: 18, overflow: 'hidden', backgroundColor: t.card, borderWidth: cur ? 2 : 1, borderColor: cur ? t.green : t.border }}>{inner}</View>
              );
            })}
          </Grid>
          <Card title="Tariflar taqqoslanishi" style={{ marginTop: 14 }}>
            {[['Imkoniyatlar', '🌱 Bepul', '👑 Premium', '💎 Pro'], ['Daromad va xarajatlar', 'Cheklangan', '✓ Cheksiz', '✓ Cheksiz'], ['Byudjetlar', '1 ta', '✓ Cheksiz', '✓ Cheksiz'], ['Maqsadlar', '1 ta', '✓ Cheksiz', '✓ Cheksiz'],
              ["To'lovlar va eslatmalar", 'Cheklangan', "✓ To'liq", "✓ To'liq"], ['Hisobotlar (Excel/PDF)', 'Oddiy', '✓ Kengaytirilgan', '✓ Kengaytirilgan'], ['Bulutda zaxira nusxa', '—', '✓', '✓'], ['AI tahlil va prognoz', '—', '—', '✓']].map((r, i) => (
              <View key={r[0]} style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6), backgroundColor: i === 0 ? t.card2 : 'transparent' }}>
                {r.map((c, j) => <T key={j} size={12.5} w={i === 0 ? '700' : '500'} color={c.startsWith('✓') ? t.green : undefined} style={{ flex: j === 0 ? 1.6 : 1, textAlign: j ? 'center' : 'left', paddingHorizontal: 6 }}>{c}</T>)}
              </View>
            ))}
          </Card>
        </View>
        <View style={{ gap: 14 }} {...({ basis: 280 } as any)}>
          <Card title="Nega Premium?" icon="lightning-bolt" iconColor={t.yellow}>
            {[['infinity', 'Cheksiz imkoniyatlar'], ['chart-bar', 'Chuqur tahlil va hisobotlar'], ['cloud-lock-outline', "Ma'lumotlaringiz xavfsiz saqlanadi"], ['bell-ring-outline', "To'lovlar va muddatlar to'liq nazorati"], ['star-four-points', "Yangi funksiyalar birinchi bo'lib"]].map(([i, l]) => (
              <View key={l} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 6 }}><IconBox icon={i} color={t.primary2} size={30} radius={8} solid={false} /><T size={13}>{l}</T></View>
            ))}
          </Card>
          <Btn title="To'lovlar tarixi" icon="receipt-text-outline" variant="ghost" onPress={() => setInvoices(true)} />
          <Card title="To'lov usullari" icon="wallet-outline">
            {[['Uzcard', '#1D4ED8'], ['Humo', '#16A34A'], ['Payme', '#EF4444'], ['Click', '#2563EB'], ["Bank o'tkazmasi", '#6B7280']].map(([m, c]) => (
              <Pressable key={m} onPress={() => setMethod(m)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 10, marginBottom: 6, borderWidth: 1, borderColor: method === m ? t.primary2 : t.border }}>
                <View style={{ width: 30, height: 22, borderRadius: 5, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}><T size={10} w="800" color="#fff">{m[0]}</T></View>
                <T size={13} style={{ flex: 1 }}>{m}</T>
                <Icon name={method === m ? 'radiobox-marked' : 'radiobox-blank'} size={20} color={method === m ? t.primary2 : t.sub} />
              </Pressable>
            ))}
          </Card>
          <Card style={{ borderColor: alpha(t.green, 0.5), backgroundColor: alpha(t.green, t.dark ? 0.1 : 0.06) }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Icon name="shield-check" size={30} color={t.green} />
              <View style={{ flex: 1 }}><T w="700" color={t.green}>Xavfsiz to'lov</T><T sub size={12}>To'lovlar SSL shifrlash orqali himoyalangan.</T></View>
            </View>
          </Card>
        </View>
      </Grid>
      <CheckoutSheet order={order} onClose={() => setOrder(null)} />
      <InvoicesSheet visible={invoices} onClose={() => setInvoices(false)} />
    </Screen>
  );
}
