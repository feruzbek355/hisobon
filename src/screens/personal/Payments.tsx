import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, Grid, Icon, IconBox, Input, PageHeader, Pills, Screen, Select, StatCard, T, Tip, Toggle, useUI } from '../../components/ui';
import { DonutLegend } from '../../components/charts';
import { Calendar, dayKey } from '../../components/Calendar';
import { DAY, fmt, fmtDate, fmtISO, fmtTime, monthKey, parseDate, short, som, startOfDay, sumBy, uid } from '../../utils';
import { P_EXP_CATS } from '../../seed';
import { usePM } from './pm';
import { TelegramSheet } from '../../components/Connect';
import { RecPayment } from '../../types';

const COLORS = ['#3B82F6', '#8B5CF6', '#F59E0B', '#22C55E', '#EC4899', '#06B6D4'];

export function Payments() {
  const t = useTheme();
  const ui = useUI();
  const { d, set } = usePM();
  const [mode, setMode] = useState('pay');
  const [tg, setTg] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [rep, setRep] = useState('month');
  const [date, setDate] = useState(fmtISO(Date.now() + 3 * DAY));
  const [cat, setCat] = useState('Uy-joy');
  const now = Date.now();
  const mk = monthKey(now);
  const y = new Date(now).getFullYear(), m = new Date(now).getMonth();
  const today = new Date(now).getDate();
  const active = d.payments.filter((p) => p.active);
  const total = sumBy(active, (p) => p.amount);
  const paid = sumBy(active.filter((p) => p.paid.includes(mk)), (p) => p.amount);
  const upcoming = active.filter((p) => !p.paid.includes(mk)).sort((a, b) => a.day - b.day);
  const soon = upcoming.filter((p) => p.day - today <= 3);
  const dueTs = (p: RecPayment) => new Date(y, m, p.day, 12).getTime();

  const marks: Record<string, string[]> = {};
  active.forEach((p) => { const k = dayKey(dueTs(p)); (marks[k] ||= []).push(p.paid.includes(mk) ? t.green : p.day - today <= 3 ? t.red : t.primary2); });
  d.reminders.filter((r) => !r.done).forEach((r) => { const k = dayKey(r.t); (marks[k] ||= []).push(t.yellow); });

  const payNow = (p: RecPayment) => ui.confirm(`"${p.name}" uchun ${som(p.amount)} to'lansinmi? Bu summa xarajatlarga yoziladi.`, () => {
    set((x) => ({
      ...x,
      payments: x.payments.map((q) => (q.id === p.id ? { ...q, paid: [...q.paid, mk] } : q)),
      expenses: [...x.expenses, { id: uid(), name: p.name, category: p.category, amount: p.amount, t: Date.now() }],
    }));
    ui.toast(`${p.name} to'landi ✓`);
  }, { yes: "To'lash" });

  const save = () => {
    if (!name.trim()) return ui.toast('Nomini kiriting', 'err');
    const dd = parseDate(date);
    if (!dd) return ui.toast("Sana formati noto'g'ri", 'err');
    if (mode === 'pay') {
      const a = Number(amount.replace(/\D/g, ''));
      if (!a) return ui.toast('Summani kiriting', 'err');
      const c = P_EXP_CATS.find((x) => x.key === cat)!;
      set((x) => ({ ...x, payments: [...x.payments, { id: uid(), name: name.trim(), amount: a, day: new Date(dd).getDate(), category: cat, icon: c.icon, active: true, paid: rep === 'once' ? [] : [] }] }));
      ui.toast("To'lov qo'shildi");
    } else {
      set((x) => ({ ...x, reminders: [...x.reminders, { id: uid(), title: name.trim(), t: dd + 10 * 3600000 - 12 * 3600000, done: false }] }));
      ui.toast("Eslatma qo'shildi");
    }
    setName(''); setAmount('');
  };

  return (
    <Screen>
      <PageHeader icon="calendar-clock" title="To'lovlar va eslatmalar" subtitle="Doimiy to'lovlaringizni boshqaring va muhim sanalar bo'yicha eslatmalar oling." />
      <Grid min={200}>
        <StatCard icon="calendar-month" color={t.primary2} label="Ushbu oy to'lovlari" value={som(total)} />
        <StatCard icon="check" color={t.green} label="To'langan" value={som(paid)} />
        <StatCard icon="clock-outline" color={t.red} label="To'lanishi kerak" value={som(total - paid)} />
        <StatCard icon="calendar-alert" color={t.blue} label="Yaqin (3 kun)" value={`${soon.length} ta to'lov`} />
      </Grid>
      <Grid min={300}>
        <Card title="Yaqin kunlardagi to'lovlar" basis={400} grow={1.3}>
          {upcoming.length === 0 && <T sub>Bu oy barcha to'lovlar amalga oshirilgan 🎉</T>}
          {upcoming.map((p) => {
            const left = p.day - today;
            return (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, flexWrap: 'wrap' }}>
                <IconBox icon={p.icon} color={t.primary} size={38} solid={false} />
                <T size={13.5} w="600" style={{ flex: 1, minWidth: 120 }}>{p.name}</T>
                <T sub size={12}>📅 {fmtISO(dueTs(p))} <T size={12} color={left < 0 ? t.red : left <= 3 ? t.red : t.sub}>({left < 0 ? `${-left} kun o'tdi` : `${left} kun qoldi`})</T></T>
                <Badge text={som(p.amount)} color={t.red} />
                <Btn small title="To'lash" onPress={() => payNow(p)} />
              </View>
            );
          })}
        </Card>
        <Card basis={300}>
          <Calendar marks={marks} onPick={(ts) => { setDate(fmtISO(ts)); setMode('rem'); }} />
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
            {[["To'langan", t.green], ["To'lov", t.primary2], ['Muddati yaqin', t.red], ['Eslatma', t.yellow]].map(([l, c]) => (
              <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} /><T sub size={11.5}>{l}</T></View>
            ))}
          </View>
        </Card>
        <Card title="Yangi qo'shish" icon="plus-box" iconColor={t.primary2} basis={270}>
          <Pills value={mode} onChange={setMode} items={[{ key: 'pay', label: "To'lov" }, { key: 'rem', label: 'Eslatma' }]} style={{ marginBottom: 10 }} />
          <View style={{ gap: 10 }}>
            <Input label="Nomi" value={name} onChangeText={setName} placeholder={mode === 'pay' ? "Masalan: Internet to'lovi" : "Masalan: Sug'urtani uzaytirish"} />
            {mode === 'pay' && <>
              <Input label="Summa" value={amount ? fmt(Number(amount)) : ''} onChangeText={(s) => setAmount(s.replace(/\D/g, ''))} keyboardType="numeric" placeholder="0 so'm" />
              <Select label="Takrorlanish" value={rep} onChange={setRep} icon="sync" options={[{ value: 'month', label: 'Har oy' }]} />
              <Select label="Kategoriya" value={cat} onChange={setCat} options={P_EXP_CATS.map((c) => ({ value: c.key, label: c.key, icon: c.icon, color: c.color }))} />
            </>}
            <Input label="Muddati" value={date} onChangeText={setDate} icon="calendar" placeholder="YYYY-MM-DD" />
            <Btn title="Saqlash" icon="check" onPress={save} />
          </View>
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="Muntazam (takrorlanuvchi) to'lovlar" basis={340}>
          {d.payments.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
              <IconBox icon={p.icon} color={t.primary} size={34} solid={false} radius={10} />
              <T size={13} style={{ flex: 1 }}>{p.name}</T>
              <T sub size={12}>Har oy, {p.day}-sana</T>
              <T w="700" size={13} color={t.red}>{fmt(p.amount)}</T>
              <Toggle value={p.active} onChange={(v) => set((x) => ({ ...x, payments: x.payments.map((q) => (q.id === p.id ? { ...q, active: v } : q)) }))} />
              <Pressable onPress={() => ui.confirm(`"${p.name}" o'chirilsinmi?`, () => set((x) => ({ ...x, payments: x.payments.filter((q) => q.id !== p.id) })), { danger: true })}><Icon name="delete-outline" size={18} color={t.muted} /></Pressable>
            </View>
          ))}
        </Card>
        <Card title="Eslatmalar" icon="bell-outline" basis={300}>
          {[...d.reminders].sort((a, b) => a.t - b.t).map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
              <Pressable onPress={() => set((x) => ({ ...x, reminders: x.reminders.map((q) => (q.id === r.id ? { ...q, done: !q.done } : q)) }))}>
                <Icon name={r.done ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={r.done ? t.primary2 : t.sub} />
              </Pressable>
              <View style={{ flex: 1 }}>
                <T size={13} w="600" style={{ textDecorationLine: r.done ? 'line-through' : 'none' }}>{r.title}</T>
                <T sub size={11.5}>📅 {fmtDate(r.t)}, {fmtTime(r.t)}</T>
              </View>
              <Pressable onPress={() => set((x) => ({ ...x, reminders: x.reminders.filter((q) => q.id !== r.id) }))}><Icon name="delete-outline" size={18} color={t.muted} /></Pressable>
            </View>
          ))}
          {!d.reminders.length && <T sub>Eslatma yo'q</T>}
        </Card>
        <Card title="Ushbu oy to'lovlari taqsimoti" basis={300}>
          <DonutLegend size={130} center={short(total)} centerSub="so'm" showValue={false} data={active.map((p, i) => ({ label: p.name, value: p.amount, color: COLORS[i % COLORS.length] }))} />
        </Card>
      </Grid>
      <Tip title="Tavsiya" icon="calendar-check" text="To'lovlaringizni o'z vaqtida amalga oshirish uchun Telegram bildirishnomalarini yoqing va jarimalardan saqlaning."
        action={<Btn small title="Telegramga ulash" icon="send" variant="outline" onPress={() => setTg(true)} />} />
      <TelegramSheet visible={tg} onClose={() => setTg(false)} />
    </Screen>
  );
}
