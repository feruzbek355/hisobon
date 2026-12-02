import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, FormModal, Grid, Icon, PageHeader, Pills, Screen, StatCard, T, Toggle, useUI } from '../../components/ui';
import { Calendar, dayKey } from '../../components/Calendar';
import { DAY, fmtDayMonth, som, startOfDay, sumBy, uid, daysBetween } from '../../utils';
import { useMetrics } from './metrics';
import { TelegramSheet } from '../../components/Connect';
import { useStore } from '../../store';
import { Reminder } from '../../types';

export function Debts() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, nav } = useMetrics();
  const [tab, setTab] = useState('all');
  const [rtab, setRtab] = useState('all');
  const [form, setForm] = useState<Reminder | 'new' | null>(null);
  const [tg, setTg] = useState(false);
  const { account } = useStore();
  const today = startOfDay(Date.now());
  const custs = d.customers.filter((c) => c.debt > 0).sort((a, b) => (a.due || 0) - (b.due || 0));
  const sups = d.suppliers.filter((s) => s.debt > 0).sort((a, b) => (a.due || 0) - (b.due || 0));
  const recv = sumBy(custs, (c) => c.debt);
  const owe = sumBy(sups, (s) => s.debt);
  const dueToday = [...d.reminders.filter((r) => !r.done && startOfDay(r.t) === today), ...sups.filter((s) => s.due && startOfDay(s.due) === today)];
  const dueTodaySum = sumBy(d.reminders.filter((r) => !r.done && startOfDay(r.t) === today), (r) => r.amount) + sumBy(sups.filter((s) => s.due && startOfDay(s.due) === today), (s) => s.debt);

  const marks: Record<string, string[]> = {};
  const mark = (ts: number | null, c: string) => { if (!ts) return; const k = dayKey(ts); (marks[k] ||= []).push(c); };
  custs.forEach((c) => mark(c.due, t.green));
  sups.forEach((s) => mark(s.due, t.red));
  d.reminders.filter((r) => !r.done).forEach((r) => mark(r.t, t.yellow));

  const rems = [...d.reminders].sort((a, b) => a.t - b.t).filter((r) =>
    rtab === 'all' ? !r.done : rtab === 'today' ? !r.done && startOfDay(r.t) === today : rtab === 'soon' ? !r.done && r.t > today + DAY - 1 && r.t < today + 7 * DAY : r.done);
  const left = (ts: number) => {
    const n = daysBetween(Date.now(), ts);
    if (n < 0) return { text: `${-n} kun o'tdi`, color: t.red };
    if (n === 0) return { text: 'Muddati bugun', color: t.red };
    return { text: `Qolgan: ${n} kun`, color: n <= 2 ? t.yellow : t.green };
  };
  const DueBadge = ({ ts }: { ts: number | null }) => {
    if (!ts) return <T sub>—</T>;
    const l = left(ts);
    return <Badge text={fmtDayMonth(ts)} color={l.color} icon="calendar" />;
  };

  const saveRem = (v: Record<string, any>) => {
    if (form === 'new') set((x) => ({ ...x, reminders: [...x.reminders, { id: uid(), title: v.title, amount: v.amount || 0, t: v.t + 12 * 3600000 - 12 * 3600000, done: false, kind: v.kind }] }));
    else if (form) set((x) => ({ ...x, reminders: x.reminders.map((r) => (r.id === form.id ? { ...r, ...v } : r)) }));
    ui.toast('Eslatma saqlandi');
    setForm(null);
  };

  const showCust = tab === 'all' || tab === 'in';
  const showSup = tab === 'all' || tab === 'out';
  return (
    <Screen>
      <PageHeader icon="calendar-clock" title="To'lovlar va eslatmalar (Qarzlar)" subtitle="Qarzdorliklar, beriladigan to'lovlar va eslatmalar nazorati"
        actions={<Btn title="Yangi eslatma" icon="plus" onPress={() => setForm('new')} />} />
      <Pills value={tab} onChange={setTab} items={[{ key: 'all', label: 'Qarzlar (Umumiy)' }, { key: 'in', label: '↓ Olishim kerak (Mijozlar)' }, { key: 'out', label: "↑ To'lashim kerak (Yetkazib beruvchilar)" }]} />
      <Grid min={210}>
        <StatCard icon="arrow-down" color={t.green} label="Mendan olishlari (qarz)" value={som(recv)} sub={`${custs.length} ta mijoz`} onPress={() => nav.navigate('customers')} />
        <StatCard icon="arrow-up" color={t.red} label="Men to'lashim kerak" value={som(owe)} sub={`${sups.length} ta yetkazib beruvchi`} onPress={() => nav.navigate('suppliers')} />
        <StatCard icon="scale-balance" color={t.primary2} label="Sof qarz (mening foydam)" value={`${recv - owe >= 0 ? '+' : ''}${som(recv - owe)}`} />
        <StatCard icon="calendar-today" color={t.blue} label="Bugun to'lov muddati" value={`${dueToday.length} ta to'lov`} sub={som(dueTodaySum)} />
      </Grid>
      <Grid min={300}>
        {showCust && (
          <Card title="Mendan olishlari (Mijozlar)" icon="arrow-down" iconColor={t.green} basis={340} right={<Pressable onPress={() => nav.navigate('customers')}><T size={12.5} color={t.primary2}>Barchasi →</T></Pressable>}>
            {custs.slice(0, 6).map((c, i) => (
              <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderColor: alpha(t.border, 0.5) }}>
                <T sub style={{ width: 16 }}>{i + 1}</T><Icon name="account-outline" size={18} color={t.primary2} />
                <T size={13} style={{ flex: 1 }} numberOfLines={1}>{c.name}</T><T w="700" size={13}>{som(c.debt)}</T><DueBadge ts={c.due} />
              </View>
            ))}
            {!custs.length && <T sub>Qarzdor mijoz yo'q</T>}
          </Card>
        )}
        {showSup && (
          <Card title="Men to'lashim kerak (Yetkazib beruvchilar)" icon="arrow-up" iconColor={t.red} basis={340} right={<Pressable onPress={() => nav.navigate('suppliers')}><T size={12.5} color={t.primary2}>Barchasi →</T></Pressable>}>
            {sups.slice(0, 6).map((s, i) => (
              <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderColor: alpha(t.border, 0.5) }}>
                <T sub style={{ width: 16 }}>{i + 1}</T><Icon name="truck-outline" size={18} color={t.primary2} />
                <T size={13} style={{ flex: 1 }} numberOfLines={1}>"{s.name}"</T><T w="700" size={13}>{som(s.debt)}</T><DueBadge ts={s.due} />
              </View>
            ))}
            {!sups.length && <T sub>Qarz yo'q</T>}
          </Card>
        )}
        <Card title="To'lovlar kalendari" icon="calendar-month" basis={300}>
          <Calendar marks={marks} onPick={(ts) => setForm({ id: '', title: '', amount: 0, t: ts + 12 * 3600000, done: false, kind: 'boshqa' })} />
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
            {[['Olish', t.green], ["To'lash", t.red], ['Eslatma', t.yellow]].map(([l, c]) => (
              <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} /><T sub size={11.5}>{l}</T></View>
            ))}
          </View>
        </Card>
      </Grid>
      <Grid min={300}>
        <Card title="Eslatmalar" icon="bell-outline" iconColor={t.yellow} basis={560} grow={2.2} right={<Btn small title="Yangi eslatma" icon="plus" onPress={() => setForm('new')} />}>
          <Pills value={rtab} onChange={setRtab} style={{ marginBottom: 10 }} items={[
            { key: 'all', label: `Barchasi (${d.reminders.filter((r) => !r.done).length})` }, { key: 'today', label: `Bugun (${d.reminders.filter((r) => !r.done && startOfDay(r.t) === today).length})` },
            { key: 'soon', label: 'Yaqin (7 kun)' }, { key: 'done', label: 'Bajarilgan' }]} />
          {rems.length === 0 && <T sub>Eslatma yo'q</T>}
          {rems.map((r) => {
            const l = left(r.t);
            return (
              <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, marginBottom: 6, borderRadius: 12, flexWrap: 'wrap', backgroundColor: !r.done && l.color === t.red ? alpha(t.red, 0.1) : 'transparent', borderWidth: 1, borderColor: alpha(t.border, 0.7) }}>
                <Icon name="bell-outline" size={20} color={r.done ? t.muted : l.color === t.red ? t.red : t.yellow} />
                <T size={13.5} w="600" style={{ flex: 1, minWidth: 160, textDecorationLine: r.done ? 'line-through' : 'none' }}>{r.title}</T>
                {r.amount ? <T w="700" size={13}>{som(r.amount)}</T> : null}
                <Badge text={fmtDayMonth(r.t)} color={t.sub} icon="calendar" />
                {!r.done && <Badge text={l.text} color={l.color} />}
                <Pressable onPress={() => setForm(r)} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.primary, 0.15) }}><Icon name="pencil-outline" size={16} color={t.primary2} /></Pressable>
                <Pressable onPress={() => { set((x) => ({ ...x, reminders: x.reminders.map((y) => (y.id === r.id ? { ...y, done: !y.done } : y)) })); ui.toast(r.done ? 'Qayta ochildi' : 'Bajarildi ✓'); }} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.green, 0.15) }}><Icon name={r.done ? 'undo' : 'check'} size={16} color={t.green} /></Pressable>
                <Pressable onPress={() => set((x) => ({ ...x, reminders: x.reminders.filter((y) => y.id !== r.id) }))} style={{ padding: 6, borderRadius: 8, backgroundColor: alpha(t.red, 0.12) }}><Icon name="delete-outline" size={16} color={t.red} /></Pressable>
              </View>
            );
          })}
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 280 } as any)}>
          <Card title="Tezkor amallar" icon="lightning-bolt" iconColor={t.yellow}>
            <Grid min={110} gap={8}>
              {[['account-plus-outline', 'Yangi qarz (olish)', t.green, () => nav.navigate('customers')], ['truck-outline', "Yangi to'lov (to'lash)", t.red, () => nav.navigate('suppliers')],
                ['bell-plus-outline', "Eslatma qo'shish", t.primary2, () => setForm('new')], ['calendar-month', "To'lovlar taqvimi", t.blue, () => setRtab('soon')]].map(([i, l, c, on]) => (
                <Pressable key={l as string} onPress={on as () => void} style={{ padding: 10, borderRadius: 12, alignItems: 'center', gap: 4, backgroundColor: alpha(c as string, 0.14), borderWidth: 1, borderColor: alpha(c as string, 0.4) }}>
                  <Icon name={i as string} size={22} color={c as string} /><T size={12} w="600" center>{l as string}</T>
                </Pressable>
              ))}
            </Grid>
          </Card>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#229ED9', alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={18} color="#fff" /></View>
              <T w="700" style={{ flex: 1 }}>Bildirishnomalar</T>
              <Toggle value={!!d.settings.integrations['Telegram bot'] && !!account?.telegramLinked} onChange={(v) => { if (v && !account?.telegramLinked) return setTg(true); set((x) => ({ ...x, settings: { ...x.settings, integrations: { ...x.settings.integrations, 'Telegram bot': v } } })); }} />
            </View>
            <T sub size={12.5} style={{ marginTop: 8 }}>To'lovlar va qarzlar bo'yicha eslatmalarni Telegram orqali olish</T>
            <Btn small title={account?.telegramLinked ? 'Telegram sozlamalari' : 'Telegramga ulash'} icon="send" variant="soft" style={{ marginTop: 8, alignSelf: 'flex-start' }} onPress={() => setTg(true)} />
            <TelegramSheet visible={tg} onClose={() => setTg(false)} />
          </Card>
        </View>
      </Grid>
      <FormModal visible={!!form} title={form && form !== 'new' && form.id ? 'Eslatmani tahrirlash' : 'Yangi eslatma'} onClose={() => setForm(null)}
        onSubmit={(v) => { if (form && form !== 'new' && !form.id) { set((x) => ({ ...x, reminders: [...x.reminders, { id: uid(), title: v.title, amount: v.amount || 0, t: v.t, done: false, kind: v.kind }] })); ui.toast("Eslatma qo'shildi"); setForm(null); } else saveRem(v); }}
        initial={form && form !== 'new' ? form : { kind: 'tolash', t: Date.now() + DAY }}
        fields={[{ key: 'title', label: 'Sarlavha', required: true }, { key: 'amount', label: 'Summa (ixtiyoriy)', type: 'money', half: true }, { key: 't', label: 'Sana', type: 'date', half: true },
          { key: 'kind', label: 'Turi', type: 'select', options: [{ value: 'olish', label: 'Olish (mijozdan)' }, { value: 'tolash', label: "To'lash (yetkazib beruvchiga)" }, { value: 'boshqa', label: 'Boshqa' }] }]} />
    </Screen>
  );
}
