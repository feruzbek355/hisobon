import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Avatar, Badge, Btn, Card, FormModal, Grid, Icon, Input, KV, PageHeader, Pills, Screen, StatCard, T, Table, useUI } from '../../components/ui';
import { exportCSV, fmt, fmtDate, monthKey, monthLabel, som, startOfMonth, uid } from '../../utils';
import { ROLES } from '../../seed';
import { storeName, useMetrics } from './metrics';
import { Employee } from '../../types';

const payrollStart = (now = Date.now()) => (new Date(now).getDate() < 10 ? startOfMonth(now, -1) : startOfMonth(now));
const net = (e: Employee) => Math.round((e.salary * e.worked) / Math.max(1, e.total)) + e.bonus - e.fine;

export function Employees() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, nav } = useMetrics();
  const [tab, setTab] = useState('list');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [form, setForm] = useState<Employee | 'new' | null>(nav.params.action === 'add' ? 'new' : null);
  const [adj, setAdj] = useState<Employee | null>(null);
  useEffect(() => nav.clearParams(), []);

  const pm = payrollStart();
  const pk = monthKey(pm);
  const emps = d.employees.filter((e) => (nav.storeId === 'all' || e.s === nav.storeId) && e.name.toLowerCase().includes(q.toLowerCase()));
  const fund = emps.reduce((a, e) => a + e.salary, 0);
  const toPay = emps.filter((e) => !e.paid.includes(pk)).reduce((a, e) => a + net(e), 0);
  const bonus = emps.reduce((a, e) => a + e.bonus, 0);
  const fines = emps.reduce((a, e) => a + e.fine, 0);
  const cur = d.employees.find((e) => e.id === sel) || emps[0];

  const pay = (list: Employee[]) => {
    const unpaid = list.filter((e) => !e.paid.includes(pk));
    if (!unpaid.length) return ui.toast(`${monthLabel(pm)} uchun ish haqi allaqachon to'langan`, 'info');
    const total = unpaid.reduce((a, e) => a + net(e), 0);
    ui.confirm(`${unpaid.length} ta xodimga jami ${som(total)} ish haqi to'lansinmi? Bu summa xarajatlarga yoziladi.`, () => {
      const byStore: Record<string, number> = {};
      unpaid.forEach((e) => (byStore[e.s] = (byStore[e.s] || 0) + net(e)));
      set((x) => ({
        ...x,
        employees: x.employees.map((e) => (unpaid.some((u) => u.id === e.id) ? { ...e, paid: [...e.paid, pk] } : e)),
        expenses: [...x.expenses, ...Object.entries(byStore).map(([s, amount]) => ({ id: uid(), s, name: `Ish haqi (${pk})`, category: 'Ish haqi', t: Date.now(), amount, pay: 'bank' as const, note: `${unpaid.filter((e) => e.s === s).length} ta xodim` }))],
      }));
      ui.toast(`Ish haqi to'landi: ${som(total)}`);
    }, { title: "Ish haqini to'lash", yes: "To'lash" });
  };

  const save = (v: Record<string, any>) => {
    if (form === 'new') {
      set((x) => ({ ...x, employees: [...x.employees, { id: uid(), s: v.s, name: v.name, role: v.role, phone: v.phone, salary: v.salary, worked: 0, total: 26, bonus: 0, fine: 0, hired: v.hired || Date.now(), paid: [], status: 'ishda' }] }));
      ui.toast("Xodim qo'shildi");
    } else if (form) {
      set((x) => ({ ...x, employees: x.employees.map((e) => (e.id === form.id ? { ...e, ...v, hired: v.hired || e.hired } : e)) }));
      ui.toast('Xodim yangilandi');
    }
    setForm(null);
  };

  const cols = [
    { key: 'i', title: '#', width: 36, render: (_: Employee, i: number) => String(i + 1) },
    { key: 'n', title: 'Xodim (F.I.Sh.)', flex: 2, render: (e: Employee) => <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Avatar name={e.name} size={32} /><T size={13} w="600" numberOfLines={1} style={{ flexShrink: 1 }}>{e.name}</T></View> },
    { key: 'r', title: 'Lavozim', flex: 1.1, render: (e: Employee) => <Badge text={e.role} color={t.primary2} /> },
    { key: 's', title: 'Oylik maosh', flex: 1, render: (e: Employee) => fmt(e.salary) },
    { key: 'w', title: 'Ishlangan kun', flex: 0.9, render: (e: Employee) => `${e.worked} / ${e.total}` },
    { key: 'b', title: 'Bonus', flex: 0.8, render: (e: Employee) => <T size={13} color={e.bonus ? t.green : t.sub}>{fmt(e.bonus)}</T> },
    { key: 'f', title: 'Jarima', flex: 0.8, render: (e: Employee) => <T size={13} color={e.fine ? t.red : t.sub}>{fmt(e.fine)}</T> },
    { key: 'p', title: "To'lanadi", flex: 1, render: (e: Employee) => <T size={13} w="700">{fmt(net(e))}</T> },
    { key: 'h', title: 'Holat', flex: 1, render: (e: Employee) => e.paid.includes(pk) ? <Badge text="To'langan" color={t.blue} icon="check" /> : <Badge text="To'lanadi" color={t.green} /> },
  ];

  return (
    <Screen>
      <PageHeader icon="account-group-outline" title="Xodimlar va ish haqi" subtitle="Xodimlarni boshqarish, davomat, oylik maosh, bonus va jarimalarni hisoblash."
        actions={<>
          <Btn title="Xodim qo'shish" icon="plus" onPress={() => setForm('new')} />
          <Btn title="Ish haqi hisoblash" icon="calculator" variant="ghost" onPress={() => pay(emps)} />
          <Btn title="Hisobot (Excel)" icon="download" variant="ghost" onPress={() => exportCSV(`ish-haqi-${pk}`, ['Xodim', 'Lavozim', "Do'kon", 'Maosh', 'Ishlangan', 'Bonus', 'Jarima', "To'lanadi", 'Holat'],
            emps.map((e) => [e.name, e.role, storeName(d, e.s), e.salary, `${e.worked}/${e.total}`, e.bonus, e.fine, net(e), e.paid.includes(pk) ? "To'langan" : "To'lanadi"]))} />
        </>} />
      <Grid min={200}>
        <StatCard icon="account-group-outline" color={t.primary2} label="Jami xodimlar" value={`${emps.length} nafar`} />
        <StatCard icon="database-outline" color={t.green} label="Oylik ish haqi fondi" value={som(fund)} />
        <StatCard icon="trending-up" color={t.blue} label={`To'lanadi (${monthLabel(pm)})`} value={som(toPay)} />
        <StatCard icon="clock-outline" color={t.yellow} label="O'rtacha maosh" value={som(emps.length ? fund / emps.length : 0)} />
        <StatCard icon="gift-outline" color={t.pink} label="Bonuslar" value={som(bonus)} />
        <StatCard icon="gavel" color={t.red} label="Jarimalar" value={som(fines)} />
      </Grid>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Pills value={tab} onChange={setTab} items={[{ key: 'list', label: "Xodimlar ro'yxati" }, { key: 'att', label: 'Davomat' }, { key: 'bonus', label: 'Bonus va jarima' }]} style={{ flexGrow: 0 }} />
        <Input value={q} onChangeText={setQ} placeholder="Xodim nomi..." icon="magnify" style={{ flex: 1, minWidth: 200 }} />
      </View>
      <Grid min={300}>
        <Card basis={620} grow={2.4}>
          {tab === 'list' && <Table columns={cols} data={emps} rowKey={(e) => e.id} onRowPress={(e) => setSel(e.id)} selectedKey={cur?.id} minWidth={900} empty="Xodim yo'q" />}
          {tab !== 'list' && emps.map((e) => (
            <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6), flexWrap: 'wrap' }}>
              <Avatar name={e.name} size={34} />
              <View style={{ flex: 1, minWidth: 140 }}><T w="600" size={13.5}>{e.name}</T><T sub size={12}>{e.role} · {storeName(d, e.s)}</T></View>
              {tab === 'att' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Pressable onPress={() => set((x) => ({ ...x, employees: x.employees.map((y) => y.id === e.id ? { ...y, worked: Math.max(0, y.worked - 1) } : y) }))} style={{ padding: 6, borderRadius: 8, backgroundColor: t.card2 }}><Icon name="minus" size={16} /></Pressable>
                  <T w="700" style={{ minWidth: 60, textAlign: 'center' }}>{e.worked} / {e.total}</T>
                  <Pressable onPress={() => set((x) => ({ ...x, employees: x.employees.map((y) => y.id === e.id ? { ...y, worked: Math.min(y.total, y.worked + 1) } : y) }))} style={{ padding: 6, borderRadius: 8, backgroundColor: t.card2 }}><Icon name="plus" size={16} /></Pressable>
                  {(['ishda', 'tatilda', 'kasal'] as const).map((s) => (
                    <Pressable key={s} onPress={() => set((x) => ({ ...x, employees: x.employees.map((y) => y.id === e.id ? { ...y, status: s } : y) }))}>
                      <Badge text={{ ishda: 'Ishda', tatilda: "Ta'tilda", kasal: 'Kasal' }[s]} color={e.status === s ? ({ ishda: t.green, tatilda: t.yellow, kasal: t.red }[s]) : t.muted} solid={e.status === s} />
                    </Pressable>
                  ))}
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <T size={13} color={t.green}>+{fmt(e.bonus)}</T><T size={13} color={t.red}>-{fmt(e.fine)}</T>
                  <Btn small title="O'zgartirish" icon="pencil-outline" variant="soft" onPress={() => setAdj(e)} />
                </View>
              )}
            </View>
          ))}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <T w="700">Jami: {emps.length} nafar</T>
            <Badge text={`Ish haqi fondi: ${som(fund)}`} color={t.primary2} icon="database-outline" />
            <Badge text={`Bonus: ${som(bonus)}`} color={t.green} icon="gift-outline" />
            <Badge text={`Jarima: ${som(fines)}`} color={t.red} icon="gavel" />
            <Badge text={`To'lanadi: ${som(toPay)}`} color={t.primary} solid />
          </View>
        </Card>
        {cur && (
          <Card basis={300} style={{ borderColor: alpha(t.primary2, 0.5) }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Avatar name={cur.name} size={58} />
              <View style={{ flex: 1 }}>
                <T w="800" size={16}>{cur.name}</T>
                <Badge text={cur.role} color={t.primary2} />
                <T sub size={12} style={{ marginTop: 4 }}>Ishga qabul: {fmtDate(cur.hired)}</T>
                <T sub size={12}>{cur.phone}</T>
              </View>
              <Pressable onPress={() => setForm(cur)} style={{ padding: 8, borderRadius: 10, backgroundColor: t.card2 }}><Icon name="pencil-outline" size={18} /></Pressable>
            </View>
            <T w="700" style={{ marginTop: 14, marginBottom: 4 }}>{monthLabel(pm)} — hisob-kitob</T>
            <KV icon="account-outline" color={t.primary2} k="Asosiy maosh" v={som(cur.salary)} />
            <KV icon="calendar-check" color={t.blue} k="Ishlangan kun" v={`${cur.worked} / ${cur.total} kun`} />
            <KV icon="gift-outline" color={t.green} k="Bonus" v={<T w="700" color={t.green}>+{som(cur.bonus)}</T>} />
            <KV icon="gavel" color={t.red} k="Jarima" v={<T w="700" color={t.red}>-{som(cur.fine)}</T>} />
            <View style={{ marginTop: 10, padding: 14, borderRadius: 14, backgroundColor: alpha(t.primary, 0.2), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T w="600">To'lanadigan summa</T><T w="800" size={18}>{som(net(cur))}</T>
            </View>
            <Btn title={cur.paid.includes(pk) ? "To'langan ✓" : "Ish haqini to'lash"} icon="credit-card-outline" variant="success" style={{ marginTop: 12 }} disabled={cur.paid.includes(pk)} onPress={() => pay([cur])} />
            <Btn title="Xodimni o'chirish" icon="delete-outline" variant="soft" color={t.red} style={{ marginTop: 8 }} onPress={() => ui.confirm(`${cur.name} ni o'chirasizmi?`, () => { set((x) => ({ ...x, employees: x.employees.filter((e) => e.id !== cur.id) })); setSel(null); }, { danger: true, yes: "O'chirish" })} />
          </Card>
        )}
      </Grid>
      <FormModal visible={!!form} title={form === 'new' ? "Yangi xodim" : 'Xodimni tahrirlash'} onClose={() => setForm(null)} onSubmit={save}
        initial={form && form !== 'new' ? form : { s: nav.storeId === 'all' ? d.stores[0]?.id : nav.storeId, role: ROLES[0], hired: Date.now() }}
        fields={[
          { key: 'name', label: 'F.I.Sh.', required: true, icon: 'account-outline' },
          { key: 'role', label: 'Lavozim', type: 'select', half: true, options: ROLES.map((r) => ({ value: r, label: r })) },
          { key: 's', label: "Do'kon", type: 'select', half: true, options: d.stores.map((s) => ({ value: s.id, label: s.name })) },
          { key: 'salary', label: 'Oylik maosh', type: 'money', half: true, required: true }, { key: 'phone', label: 'Telefon', type: 'phone', half: true },
          { key: 'hired', label: 'Ishga qabul sanasi', type: 'date' },
        ]} />
      <FormModal visible={!!adj} title="Bonus va jarima" subtitle={adj?.name} onClose={() => setAdj(null)} initial={adj || {}}
        onSubmit={(v) => { set((x) => ({ ...x, employees: x.employees.map((e) => (e.id === adj!.id ? { ...e, bonus: v.bonus, fine: v.fine } : e)) })); setAdj(null); ui.toast('Saqlandi'); }}
        fields={[{ key: 'bonus', label: 'Bonus', type: 'money', half: true }, { key: 'fine', label: 'Jarima', type: 'money', half: true }]} />
    </Screen>
  );
}
