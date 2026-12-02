import React from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Avatar, Card, Grid, Icon, IconBox, KV, Progress, Screen, StatCard, T, Tip, useWide } from '../../components/ui';
import { DonutLegend, Legend, LineChart } from '../../components/charts';
import { useStore } from '../../store';
import { fmtDate, fmtTime, groupSum, pctChange, short, som } from '../../utils';
import { expCat, incCat, usePM } from './pm';

export function PHome() {
  const t = useTheme();
  const { phone } = useWide();
  const { account } = useStore();
  const { d, nav, period, cur, prev, months, exIn, inIn } = usePM();
  const left = cur.inc - cur.exp;
  const byCat = Object.entries(groupSum(exIn(period.from, period.to), (e) => e.category, (e) => e.amount)).sort((a, b) => b[1] - a[1]);
  const ops = [...inIn(0, Infinity).map((x) => ({ ...x, kind: 'in' as const })), ...exIn(0, Infinity).map((x) => ({ ...x, kind: 'out' as const }))].sort((a, b) => b.t - a.t).slice(0, 5);
  const goal = [...d.goals].sort((a, b) => b.target - a.target)[0];
  const biggest = byCat[0];
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Avatar name={account?.name || ''} size={phone ? 44 : 52} color="#7C3AED" />
        <View style={{ flex: 1 }}>
          <T size={phone ? 19 : 23} w="800">Xush kelibsiz, {account?.name}!</T>
          <T sub size={13}>Shaxsiy moliyangiz nazorati sizning qo'lingizda. · {period.label}</T>
        </View>
      </View>
      <Grid min={210}>
        <StatCard icon="wallet-outline" color={t.green} label="Daromad" value={som(cur.inc)} delta={pctChange(cur.inc, prev.inc)} />
        <StatCard icon="cart-outline" color={t.blue} label="Xarajat" value={som(cur.exp)} delta={pctChange(cur.exp, prev.exp)} invert />
        <StatCard icon="layers-outline" color={t.primary2} label="Qolgan mablag'" value={som(left)} />
        <StatCard icon="percent" color={t.yellow} label="Xarajat ulushi" value={`${cur.inc ? ((cur.exp / cur.inc) * 100).toFixed(1) : '0.0'}%`} />
      </Grid>
      <Grid min={300}>
        <Card title="Daromad va xarajat dinamikasi" basis={440} grow={1.4} right={<Legend items={[{ name: 'Daromad', color: t.green }, { name: 'Xarajat', color: t.red }]} />}>
          <LineChart labels={months.labels} series={[{ name: 'Daromad', data: months.inc, color: t.green, area: true }, { name: 'Xarajat', data: months.exp, color: t.red, area: true }]} />
        </Card>
        <Card title="Xarajatlar tarkibi" basis={340}>
          <DonutLegend size={140} center={short(cur.exp)} centerSub="so'm" format={som} data={byCat.map(([c, v]) => ({ label: c, value: v, color: expCat(c).color }))} />
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="Tezkor amallar" icon="plus-circle-outline" basis={380} grow={1.3}>
          <Grid min={120} gap={10}>
            {[['plus', "Daromad qo'shish", t.green, 'incomes'], ['minus', "Xarajat qo'shish", t.red, 'expenses'], ['target', 'Byudjet belgilash', t.blue, 'budget'], ['flag-outline', "Maqsad qo'shish", t.primary2, 'goals']].map(([i, l, c, r]) => (
              <Pressable key={l} onPress={() => nav.navigate(r, { action: 'add' })} style={{ padding: 12, borderRadius: 14, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: t.border, backgroundColor: t.dark ? t.card2 : t.card }}>
                <IconBox icon={i} color={c} size={44} /><T size={12.5} w="600" center>{l}</T>
              </Pressable>
            ))}
          </Grid>
        </Card>
        <Card title="Mening maqsadlarim" icon="flag-outline" basis={340} right={<Pressable onPress={() => nav.navigate('goals')}><T size={12.5} color={t.primary2}>Barchasi →</T></Pressable>}>
          {goal ? (
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <IconBox icon={goal.icon} color={goal.color} size={50} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="700">{goal.name}</T><T w="700">{Math.round((goal.saved / goal.target) * 100)}%</T></View>
                <Progress value={goal.saved / goal.target} color={t.green} height={10} />
                <T sub size={12}>{som(goal.saved)} / {som(goal.target)}</T>
              </View>
            </View>
          ) : <T sub>Maqsad qo'shilmagan</T>}
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="So'nggi operatsiyalar" icon="history" basis={420} grow={1.3} right={<Pressable onPress={() => nav.navigate('expenses')}><T size={12.5} color={t.primary2}>Barchasi →</T></Pressable>}>
          {ops.map((o) => {
            const c = o.kind === 'in' ? incCat(o.category) : expCat(o.category);
            return (
              <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
                <IconBox icon={o.kind === 'in' ? 'arrow-down' : c.icon} color={o.kind === 'in' ? t.green : c.color} size={34} solid={false} radius={10} />
                <T size={13} style={{ flex: 1 }} numberOfLines={1}>{o.name}</T>
                <T sub size={12}>{fmtDate(o.t)} {fmtTime(o.t)}</T>
                <T w="700" size={13} color={o.kind === 'in' ? t.green : t.red} style={{ minWidth: 110, textAlign: 'right' }}>{o.kind === 'in' ? '+ ' : '− '}{som(o.amount)}</T>
              </View>
            );
          })}
        </Card>
        <Card title="Bu davr bo'yicha xulosa" icon="chart-box-outline" basis={340}>
          <KV icon="check-circle" color={t.green} k="Daromad:" v={som(cur.inc)} />
          <KV icon="check-circle" color={t.green} k="Xarajat:" v={som(cur.exp)} />
          <KV icon="check-circle" color={t.green} k="Qolgan:" v={som(left)} />
          <KV icon="check-circle" color={t.green} k="Jamg'arma (maqsadlarga):" v={som(d.goals.reduce((a, g) => a + (g.history.filter((h) => h.t >= period.from && h.t <= period.to).reduce((x, h) => x + h.amount, 0)), 0))} />
        </Card>
      </Grid>
      <Tip title="Tavsiya" text={biggest ? `${biggest[0]} xarajatlaringiz ${((biggest[1] / Math.max(1, cur.exp)) * 100).toFixed(0)}% ni tashkil etmoqda. Uni 10–15% ga kamaytirsangiz, oyiga ${short(biggest[1] * 0.1)} – ${short(biggest[1] * 0.15)} so'm jamg'arishingiz mumkin.` : "Xarajatlaringizni yozib boring — biz tahlil qilib, tejash bo'yicha maslahat beramiz."} color={t.yellow} />
    </Screen>
  );
}
