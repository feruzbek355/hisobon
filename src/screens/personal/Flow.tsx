import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '../../theme';
import { Btn, Card, Grid, Icon, IconBox, Input, PageHeader, Screen, Select, Sheet, StatCard, T, Tip, useUI } from '../../components/ui';
import { BarChart, DonutLegend, HBar } from '../../components/charts';
import { DAY, exportCSV, fmt, fmtDate, fmtISO, fmtTime, groupSum, parseDate, pctChange, short, som, startOfDay, startOfMonth, sumBy, uid } from '../../utils';
import { P_EXP_CATS, P_INC_CATS } from '../../seed';
import { expCat, incCat, usePM } from './pm';

/** Daromadlar yoki Xarajatlar sahifasi */
export function Flow({ kind }: { kind: 'income' | 'expense' }) {
  const t = useTheme();
  const ui = useUI();
  const { d, set, nav, period, cur, prev, months, inIn, exIn } = usePM();
  const isInc = kind === 'income';
  const cats = isInc ? P_INC_CATS : P_EXP_CATS;
  const catOf = isInc ? incCat : expCat;
  const color = isInc ? t.green : t.red;
  const list = (isInc ? inIn : exIn)(period.from, period.to).sort((a, b) => b.t - a.t);
  const all = (isInc ? d.incomes : d.expenses);
  const total = isInc ? cur.inc : cur.exp;
  const prevTotal = isInc ? prev.inc : prev.exp;
  const series = isInc ? months.inc : months.exp;
  const byCat = Object.entries(groupSum(list, (x) => x.category, (x) => x.amount)).sort((a, b) => b[1] - a[1]);
  const [name, setName] = useState('');
  const [cat, setCat] = useState(cats[0].key);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(fmtISO(Date.now()));
  const [showAll, setShowAll] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => nav.clearParams(), []);
  const yearFrom = new Date(new Date().getFullYear(), 0, 1).getTime();
  const yearTotal = sumBy(all.filter((x) => x.t >= yearFrom), (x) => x.amount);
  const biggest = [...list].sort((a, b) => b.amount - a.amount)[0];
  const days = Math.max(1, Math.round((Math.min(period.to, Date.now()) - period.from) / DAY));

  const save = () => {
    const a = Number(amount.replace(/\D/g, ''));
    const tt = parseDate(date);
    if (!name.trim()) return ui.toast('Nomini kiriting', 'err');
    if (!a) return ui.toast('Summani kiriting', 'err');
    if (!tt) return ui.toast("Sana formati noto'g'ri (YYYY-MM-DD)", 'err');
    const isToday = startOfDay(tt) === startOfDay(Date.now());
    const item = { id: uid(), name: name.trim(), category: cat, amount: a, t: isToday ? Date.now() : tt };
    set((x) => (isInc ? { ...x, incomes: [...x.incomes, item] } : { ...x, expenses: [...x.expenses, item] }));
    if (!isInc && d.budgets[cat]) {
      const spent = sumBy(d.expenses.filter((e) => e.category === cat && e.t >= startOfMonth(Date.now())), (e) => e.amount) + a;
      if (spent > d.budgets[cat]) ui.toast(`Diqqat: "${cat}" byudjeti oshib ketdi (${som(spent)} / ${som(d.budgets[cat])})`, 'err');
    }
    ui.toast(isInc ? 'Daromad saqlandi' : 'Xarajat saqlandi');
    setName(''); setAmount('');
  };
  const del = (id: string) => ui.confirm("Yozuvni o'chirasizmi?", () => set((x) => (isInc ? { ...x, incomes: x.incomes.filter((i) => i.id !== id) } : { ...x, expenses: x.expenses.filter((i) => i.id !== id) })), { danger: true, yes: "O'chirish" });

  const Row = ({ x }: { x: (typeof list)[number] }) => {
    const c = catOf(x.category);
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
        <IconBox icon={c.icon} color={c.color} size={38} solid={false} radius={11} />
        <View style={{ flex: 1 }}><T size={13.5} w="600" numberOfLines={1}>{x.name}</T><T sub size={11.5}>{x.category} · {fmtDate(x.t)} {fmtTime(x.t)}</T></View>
        <T w="700" size={13.5} color={color}>{isInc ? '+ ' : '− '}{som(x.amount)}</T>
        <Pressable onPress={() => del(x.id)} hitSlop={6}><Icon name="delete-outline" size={18} color={t.muted} /></Pressable>
      </View>
    );
  };

  const filtered = (showAll ? all : list).filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.t - a.t);
  const topCat = byCat[0];
  return (
    <Screen>
      <PageHeader icon={isInc ? 'tray-arrow-down' : 'cart-outline'} title={isInc ? 'Daromadlar' : 'Xarajatlar'}
        subtitle={isInc ? 'Barcha daromad manbalaringiz, tahlil va statistika.' : 'Barcha xarajatlaringizni yozib boring, nazorat qiling va tahlil qiling.'}
        actions={<Btn title="Excel" icon="download" variant="ghost" onPress={() => exportCSV(isInc ? 'daromadlar' : 'xarajatlar', ['Sana', 'Nomi', 'Kategoriya', 'Summa'], filtered.map((x) => [fmtDate(x.t), x.name, x.category, x.amount]))} />} />
      <Grid min={210}>
        <StatCard icon="wallet-outline" color={color} label={isInc ? 'Jami daromad' : 'Jami xarajat'} value={som(total)} delta={pctChange(total, prevTotal)} invert={!isInc} sub="(o'tgan davrga nisbatan)" />
        {isInc
          ? <StatCard icon="calendar-month" color={t.primary2} label="O'rtacha oylik daromad" value={som(sumBy(series.slice(0, -1), (x) => x) / Math.max(1, series.length - 1))} />
          : <StatCard icon="calendar-today" color={t.green} label="O'rtacha kunlik xarajat" value={som(total / days)} />}
        <StatCard icon="sigma" color={t.blue} label={isInc ? 'Jami daromad (yil)' : 'Yil boshidan jami'} value={som(yearTotal)} />
        <StatCard icon="database-outline" color={t.yellow} label={isInc ? 'Eng katta daromad' : 'Eng katta xarajat'} value={biggest ? som(biggest.amount) : '—'} sub={biggest?.name} />
      </Grid>
      <Grid min={300}>
        <Card title={isInc ? 'Daromadlar dinamikasi' : 'Xarajatlar dinamikasi'} basis={380} grow={1.3}>
          <BarChart labels={months.labels} series={[{ name: isInc ? 'Daromad' : 'Xarajat', data: series, color }]} valueLabels highlightLast />
        </Card>
        <Card title={isInc ? 'Daromad manbalari' : 'Xarajatlar tarkibi'} basis={330}>
          <DonutLegend size={140} center={short(total)} centerSub="so'm" showValue={false} data={byCat.map(([c, v]) => ({ label: c, value: v, color: catOf(c).color }))} />
        </Card>
        <Card title={isInc ? "Yangi daromad qo'shish" : "Yangi xarajat qo'shish"} icon="plus-box" iconColor={isInc ? t.primary2 : t.red} basis={280}>
          <View style={{ gap: 10 }}>
            <Input label={isInc ? 'Daromad nomi' : 'Xarajat nomi'} value={name} onChangeText={setName} placeholder={isInc ? 'Masalan: Ish haqi' : 'Masalan: Oziq-ovqat'} autoFocus={nav.params.action === 'add'} />
            <Select label="Kategoriya" value={cat} onChange={setCat} options={cats.map((c) => ({ value: c.key, label: c.key, icon: c.icon, color: c.color }))} />
            <Input label="Summa" value={amount ? fmt(Number(amount.replace(/\D/g, ''))) : ''} onChangeText={(s) => setAmount(s.replace(/\D/g, ''))} placeholder="0" keyboardType="numeric" right={<T sub size={12}>so'm</T>} />
            <Input label="Sana" value={date} onChangeText={setDate} icon="calendar" placeholder="YYYY-MM-DD" />
            <Btn title={isInc ? 'Daromadni saqlash' : 'Xarajatni saqlash'} onPress={save} />
          </View>
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title={isInc ? "So'nggi daromadlar" : "So'nggi xarajatlar"} basis={380} right={<Pressable onPress={() => setShowAll(!showAll)}><T size={12.5} color={t.primary2}>{showAll ? 'Davr bo\'yicha' : "Barchasini ko'rish →"}</T></Pressable>}>
          {showAll && <Input value={q} onChangeText={setQ} placeholder="Qidirish..." icon="magnify" style={{ marginBottom: 6 }} />}
          {filtered.slice(0, showAll ? 60 : 6).map((x) => <Row key={x.id} x={x} />)}
          {!filtered.length && <T sub>Yozuvlar yo'q</T>}
        </Card>
        <Card title={isInc ? 'Daromadlar taqsimoti' : "Xarajatlar kategoriyalar bo'yicha"} basis={380}>
          {byCat.map(([c, v]) => <HBar key={c} label={c} value={v} max={total} color={catOf(c).color} right={`${som(v)} · ${((v / Math.max(1, total)) * 100).toFixed(0)}%`} />)}
          {!byCat.length && <T sub>Ma'lumot yo'q</T>}
        </Card>
      </Grid>
      {!isInc && topCat && (
        <Tip title="Tezkor tavsiya" text={`${topCat[0]} xarajatlaringiz ${((topCat[1] / Math.max(1, total)) * 100).toFixed(0)}% ni tashkil etmoqda. Uni 10–15% ga kamaytirish orqali oyiga ~${short(topCat[1] * 0.12)} so'm tejashingiz mumkin.`}
          action={<Btn small title="Byudjet belgilash" icon="trending-up" variant="outline" onPress={() => nav.navigate('budget')} />} />
      )}
    </Screen>
  );
}
