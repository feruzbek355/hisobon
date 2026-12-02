import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, FormModal, Grid, Icon, IconBox, Input, PageHeader, Progress, Screen, Sheet, StatCard, T, Tip, useUI } from '../../components/ui';
import { DonutLegend, LineChart } from '../../components/charts';
import { DAY, fmt, fmtDate, fmtISO, lastMonths, parseDate, short, som, sumBy, uid, daysBetween } from '../../utils';
import { usePM } from './pm';
import { Goal } from '../../types';

const ICONS = [['home-outline', '#3B82F6'], ['car-outline', '#22C55E'], ['laptop', '#8B5CF6'], ['airplane', '#F59E0B'], ['school-outline', '#EC4899'], ['ring', '#06B6D4'], ['piggy-bank-outline', '#14B8A6'], ['gift-outline', '#EF4444']];

export function Goals() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, nav } = usePM();
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [due, setDue] = useState(fmtISO(Date.now() + 365 * DAY));
  const [icon, setIcon] = useState(0);
  const [dep, setDep] = useState<Goal | null>(null);
  const [menu, setMenu] = useState<Goal | null>(null);
  useEffect(() => nav.clearParams(), []);
  const need = sumBy(d.goals, (g) => g.target);
  const saved = sumBy(d.goals, (g) => g.saved);
  const done = d.goals.filter((g) => g.saved >= g.target).length;
  const ms = lastMonths(6);
  const cum = ms.map((m) => sumBy(d.goals, (g) => g.saved - sumBy(g.history.filter((h) => h.t > m.to), (h) => h.amount)));
  const urgent = d.goals.filter((g) => g.saved < g.target).map((g) => ({ g, months: Math.max(1, Math.ceil(daysBetween(Date.now(), g.due) / 30)) })).map((x) => ({ ...x, per: (x.g.target - x.g.saved) / x.months }));
  const perMonth = sumBy(urgent, (x) => x.per);

  const create = () => {
    const tg = Number(target.replace(/\D/g, ''));
    const dd = parseDate(due);
    if (!name.trim() || !tg) return ui.toast('Nomi va summani kiriting', 'err');
    if (!dd) return ui.toast("Sana formati noto'g'ri", 'err');
    set((x) => ({ ...x, goals: [...x.goals, { id: uid(), name: name.trim(), target: tg, saved: 0, due: dd, icon: ICONS[icon][0], color: ICONS[icon][1], history: [] }] }));
    ui.toast('Yangi maqsad yaratildi 🎯');
    setName(''); setTarget('');
  };

  return (
    <Screen>
      <PageHeader icon="bullseye-arrow" title="Maqsadlar" subtitle="O'z orzu va rejalaringiz uchun mablag' jamg'aring va ularni nazorat qiling." />
      <Grid min={200}>
        <StatCard icon="wallet-outline" color={t.green} label="Faol maqsadlar" value={`${d.goals.length - done} ta`} />
        <StatCard icon="database-outline" color={t.primary2} label="Jami kerak" value={som(need)} />
        <StatCard icon="piggy-bank-outline" color={t.blue} label="Jami jamg'arilgan" value={som(saved)} />
        <StatCard icon="chart-bar" color={t.yellow} label="Bajarilish darajasi" value={`${need ? ((saved / need) * 100).toFixed(1) : 0}%`} sub={<View style={{ marginTop: 6 }}><Progress value={need ? saved / need : 0} color={t.green} /></View>} />
        <StatCard icon="trophy-outline" color={t.pink} label="Bajarilgan maqsadlar" value={`${done} ta`} />
      </Grid>
      <Grid min={300}>
        <Card title="Mening maqsadlarim" basis={560} grow={2}>
          <Grid min={250}>
            {d.goals.map((g) => {
              const p = g.saved / g.target;
              return (
                <View key={g.id} style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: p >= 1 ? t.green : t.border, backgroundColor: t.dark ? t.card2 : t.card, gap: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    <View style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: alpha(g.color, 0.18), alignItems: 'center', justifyContent: 'center' }}><Icon name={g.icon} size={34} color={g.color} /></View>
                    <View style={{ flex: 1 }}>
                      <T w="700" size={14.5} numberOfLines={1}>{g.name}</T>
                      <T w="800" size={17}>{som(g.target)}</T>
                    </View>
                    <Pressable onPress={() => setMenu(g)} hitSlop={8}><Icon name="dots-horizontal" size={22} color={t.sub} /></Pressable>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ flex: 1 }}><Progress value={p} color={t.green} height={10} /></View>
                    <Badge text={`${Math.round(p * 100)}%`} color={t.green} />
                  </View>
                  <T sub size={12}>{fmt(g.saved)} / {fmt(g.target)} so'm</T>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <T sub size={12}>📅 Muddati: {fmtDate(g.due)}</T>
                    {p < 1 ? <Btn small title="Pul qo'shish" icon="plus" variant="soft" onPress={() => setDep(g)} /> : <Badge text="Bajarildi 🎉" color={t.green} solid />}
                  </View>
                </View>
              );
            })}
          </Grid>
          {!d.goals.length && <T sub>Hozircha maqsad yo'q. O'ng tomondan yangi maqsad yarating.</T>}
        </Card>
        <Card title="Yangi maqsad yaratish" icon="plus-box" iconColor={t.primary2} basis={280}>
          <View style={{ gap: 10 }}>
            <Input label="Maqsad nomi" value={name} onChangeText={setName} placeholder="Masalan: Uy sotib olish" />
            <Input label="Kerakli summa" value={target ? fmt(Number(target)) : ''} onChangeText={(s) => setTarget(s.replace(/\D/g, ''))} keyboardType="numeric" icon="cash" placeholder="0 so'm" />
            <Input label="Muddati" value={due} onChangeText={setDue} icon="calendar" placeholder="YYYY-MM-DD" />
            <T sub size={12.5}>Ikonka</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {ICONS.map(([i, c], k) => (
                <Pressable key={i} onPress={() => setIcon(k)} style={{ width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: icon === k ? c : t.border, backgroundColor: icon === k ? alpha(c, 0.2) : 'transparent' }}>
                  <Icon name={i} size={20} color={c} />
                </Pressable>
              ))}
            </View>
            <Btn title="Maqsad yaratish" onPress={create} />
          </View>
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="Jamg'arish dinamikasi" basis={360}>
          <LineChart height={190} labels={ms.map((m) => m.label)} series={[{ name: "Jamg'arilgan", data: cum, color: t.primary2, area: true }]} />
        </Card>
        <Card title="Maqsadlar tarkibi" basis={340}>
          <DonutLegend size={130} center={short(need)} centerSub="so'm (jami)" showValue={false} data={d.goals.map((g) => ({ label: g.name, value: g.target, color: g.color }))} />
        </Card>
        <Tip title="Tavsiya" color={t.green} {...({ basis: 280 } as any)}
          text={perMonth ? `Barcha maqsadlaringizga o'z vaqtida erishish uchun oyiga kamida ${som(Math.round(perMonth / 10000) * 10000)} jamg'arishni tavsiya qilamiz.` : "Barcha maqsadlar bajarilgan. Yangi maqsad qo'ying!"} />
      </Grid>
      <FormModal visible={!!dep} title="Maqsadga pul qo'shish" subtitle={dep ? `${dep.name}: ${som(dep.saved)} / ${som(dep.target)}` : ''} onClose={() => setDep(null)}
        initial={{ amount: dep ? Math.min(dep.target - dep.saved, 500000) : 0, asExpense: false }}
        onSubmit={(v) => {
          if (!dep || !v.amount) return 'Summani kiriting';
          set((x) => ({ ...x, goals: x.goals.map((g) => (g.id === dep.id ? { ...g, saved: g.saved + v.amount, history: [...g.history, { t: Date.now(), amount: v.amount }] } : g)) }));
          ui.toast(dep.saved + v.amount >= dep.target ? `Tabriklaymiz! "${dep.name}" maqsadiga erishdingiz 🎉` : `${som(v.amount)} qo'shildi`);
          setDep(null);
        }}
        fields={[{ key: 'amount', label: 'Summa', type: 'money', required: true }]} />
      <Sheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.name} width={380}>
        {menu && <View style={{ gap: 8 }}>
          <T sub>Tarix: {menu.history.length} ta to'ldirish</T>
          {menu.history.slice(-5).reverse().map((h, i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={13}>{fmtDate(h.t)}</T><T size={13} w="700" color={t.green}>+{som(h.amount)}</T></View>)}
          <Btn title="Pul qo'shish" icon="plus" onPress={() => { setDep(menu); setMenu(null); }} />
          <Btn title="O'chirish" icon="delete-outline" variant="soft" color={t.red} onPress={() => { const g = menu; setMenu(null); ui.confirm(`"${g.name}" maqsadini o'chirasizmi?`, () => set((x) => ({ ...x, goals: x.goals.filter((y) => y.id !== g.id) })), { danger: true }); }} />
        </View>}
      </Sheet>
    </Screen>
  );
}
