import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Avatar, Badge, Btn, Card, FormModal, Grid, Icon, Input, KV, PageHeader, Pager, Pills, RankDot, Screen, Sheet, StatCard, T, Table, Tip, useUI, usePaged } from '../../components/ui';
import { DonutLegend, LineChart } from '../../components/charts';
import { DAY, exportCSV, fmtDate, lastMonths, printPage, short, som, startOfDay, sumBy, uid } from '../../utils';
import { useMetrics } from './metrics';
import { api, errMsg } from '../../api';
import { Customer } from '../../types';

export function Customers() {
  const t = useTheme();
  const ui = useUI();
  const { d, set, ctx } = useMetrics();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<Customer | 'new' | null>(null);
  const [payFor, setPayFor] = useState<{ c: Customer; mode: 'pay' | 'debt' } | null>(null);
  const [menu, setMenu] = useState<Customer | null>(null);
  const today = startOfDay(Date.now());
  const overdue = (c: Customer) => c.debt > 0 && !!c.due && c.due < today;
  const debtors = d.customers.filter((c) => c.debt > 0);
  const od = d.customers.filter(overdue);
  const totalDebt = sumBy(debtors, (c) => c.debt);
  const odDebt = sumBy(od, (c) => c.debt);
  const rows = d.customers.filter((c) => (tab === 'all' || (tab === 'debt' && c.debt > 0) || (tab === 'od' && overdue(c))) && (!q || c.name.toLowerCase().includes(q.toLowerCase()) || c.phone.includes(q)))
    .sort((a, b) => b.totalSales - a.totalSales);
  const pg = usePaged(rows, 10);
  const ms = lastMonths(6);
  const newDebt = ms.map((m) => sumBy(ctx.salesIn(m.from, m.to).filter((s) => s.pay === 'hisobdan'), (s) => s.total));
  let acc = totalDebt;
  const debtLine = [...newDebt].reverse().map((v) => { const r = acc; acc = Math.max(0, acc - v * 0.2); return r; }).reverse();
  const monthPaid = sumBy(d.customers, (c) => c.paidMonth);
  const status = (c: Customer) => overdue(c) ? <Badge text="Muddati o'tgan" color={t.red} solid /> : c.debt > 0 ? <Badge text="Qarzdor" color={t.yellow} solid /> : <Badge text="To'langan" color={t.green} solid />;

  const cols = [
    { key: 'i', title: '#', width: 36, render: (_: Customer, i: number) => String(i + 1) },
    { key: 'n', title: 'Mijoz (F.I.Sh.)', flex: 1.8, render: (c: Customer) => <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Avatar name={c.name} size={30} /><T size={13} w="600" numberOfLines={1} style={{ flexShrink: 1 }}>{c.name}</T></View> },
    { key: 'p', title: 'Telefon', flex: 1.3, render: (c: Customer) => c.phone },
    { key: 's', title: 'Umumiy savdo', flex: 1.2, render: (c: Customer) => som(c.totalSales) },
    { key: 'd', title: 'Qarz qoldig\'i', flex: 1.2, render: (c: Customer) => c.debt ? <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: alpha(overdue(c) ? t.red : t.yellow, 0.2) }}><T size={12.5} w="700" color={overdue(c) ? t.red : t.yellow}>{som(c.debt)}</T></View> : <T size={13} sub>0 so'm</T> },
    { key: 'due', title: 'Muddati', flex: 0.9, render: (c: Customer) => c.debt && c.due ? fmtDate(c.due) : '—' },
    { key: 'h', title: 'Holat', flex: 1.1, render: status },
    { key: 'a', title: '', width: 44, render: (c: Customer) => <Pressable onPress={() => setMenu(c)} style={{ padding: 6 }}><Icon name="dots-horizontal" size={20} color={t.sub} /></Pressable> },
  ];

  const saveCust = (v: Record<string, any>) => {
    if (form === 'new') set((x) => ({ ...x, customers: [...x.customers, { id: uid(), name: v.name, phone: v.phone, totalSales: 0, debt: v.debt || 0, due: v.debt ? v.due : null, paidMonth: 0 }] }));
    else if (form) set((x) => ({ ...x, customers: x.customers.map((c) => (c.id === form.id ? { ...c, name: v.name, phone: v.phone } : c)) }));
    ui.toast('Saqlandi');
    setForm(null);
  };
  const savePay = (v: Record<string, any>) => {
    if (!payFor) return;
    const { c, mode } = payFor;
    if (mode === 'pay' && v.amount > c.debt) return `Qarz ${som(c.debt)} dan oshmasligi kerak`;
    set((x) => ({ ...x, customers: x.customers.map((y) => y.id !== c.id ? y : mode === 'pay'
      ? { ...y, debt: y.debt - v.amount, paidMonth: y.paidMonth + v.amount, due: y.debt - v.amount > 0 ? y.due : null }
      : { ...y, debt: y.debt + v.amount, due: v.due, totalSales: y.totalSales + v.amount }) }));
    ui.toast(mode === 'pay' ? `To'lov qabul qilindi: ${som(v.amount)}` : `Qarz yozildi: ${som(v.amount)}`);
    setPayFor(null);
  };

  return (
    <Screen>
      <PageHeader icon="account-cash-outline" title="Mijozlar va qarzdorlik" subtitle="Mijozlar bazasi, qarzlar, to'lovlar va hisob-kitoblarni boshqaring."
        actions={<>
          <Btn title="Yangi mijoz" icon="plus" onPress={() => setForm('new')} />
          <Btn title="Qarzdorlik hisoboti" icon="file-document-outline" variant="ghost" onPress={() => exportCSV('qarzdorlik', ['Mijoz', 'Telefon', 'Qarz', 'Muddati', 'Holat'], debtors.map((c) => [c.name, c.phone, c.debt, c.due ? fmtDate(c.due) : '', overdue(c) ? "Muddati o'tgan" : 'Qarzdor']))} />
          <Btn title="Excel" icon="download" variant="ghost" onPress={() => exportCSV('mijozlar', ['Mijoz', 'Telefon', 'Umumiy savdo', 'Qarz'], d.customers.map((c) => [c.name, c.phone, c.totalSales, c.debt]))} />
          <Btn title="PDF" icon="file-pdf-box" variant="ghost" onPress={printPage} />
        </>} />
      <Grid min={200}>
        <StatCard icon="account-group-outline" color={t.primary2} label="Jami mijozlar" value={`${d.customers.length} nafar`} />
        <StatCard icon="wallet-outline" color={t.green} label="Jami qarzdorlik" value={som(totalDebt)} />
        <StatCard icon="timer-alert-outline" color={t.red} label="Muddati o'tgan qarz" value={som(odDebt)} onPress={() => setTab('od')} />
        <StatCard icon="calendar-check" color={t.blue} label="Oylik to'lovlar" value={som(monthPaid)} />
        <StatCard icon="chart-pie" color={t.yellow} label="Qarzdor mijozlar" value={`${debtors.length} nafar`} sub={`(jami mijozlarning ${((debtors.length / Math.max(1, d.customers.length)) * 100).toFixed(1)}%)`} />
      </Grid>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Pills value={tab} onChange={setTab} items={[{ key: 'all', label: 'Mijozlar (barchasi)' }, { key: 'debt', label: `Qarzdorlar (${debtors.length})` }, { key: 'od', label: `Muddati o'tgan (${od.length})`, color: t.red }]} style={{ flexGrow: 0 }} />
        <Input value={q} onChangeText={setQ} placeholder="Mijoz nomi yoki telefoni..." icon="magnify" style={{ flex: 1, minWidth: 200 }} />
      </View>
      <Grid min={300}>
        <Card basis={620} grow={2.4}>
          <Table columns={cols} data={pg.slice} startIndex={pg.offset} rowKey={(c) => c.id} minWidth={860} onRowPress={setMenu} highlight={(c) => (overdue(c) ? t.red : undefined)} />
          <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <T sub size={12.5}>Jami: {rows.length} mijoz</T><Pager page={pg.page} pages={pg.pages} onChange={pg.setPage} />
          </View>
        </Card>
        <View style={{ gap: 14 }} {...({ basis: 280 } as any)}>
          <Card title="Qarzdorlik bo'yicha taqsimot">
            <DonutLegend size={120} center={short(totalDebt)} centerSub="so'm" format={som} data={[{ label: "Muddati o'tgan", value: odDebt, color: t.red }, { label: 'Joriy qarz', value: totalDebt - odDebt, color: t.yellow }]} />
          </Card>
          <Card title="Top qarzdor mijozlar" icon="account-alert-outline">
            {[...debtors].sort((a, b) => b.debt - a.debt).slice(0, 5).map((c, i) => (
              <Pressable key={c.id} onPress={() => setMenu(c)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                <RankDot n={i + 1} /><T size={13} style={{ flex: 1 }}>{c.name}</T><T w="700" size={13}>{som(c.debt)}</T>
              </Pressable>
            ))}
          </Card>
        </View>
      </Grid>
      <Grid min={280}>
        <Card title="Qarzdorlik dinamikasi" basis={340}>
          <LineChart height={180} labels={ms.map((m) => m.label)} series={[{ name: 'Qarz', data: debtLine, color: t.primary2, area: true }]} />
        </Card>
        <Card title="To'lovlar harakati (oy)" basis={300}>
          <KV icon="arrow-down" color={t.green} k="Qaytarilgan to'lovlar" v={som(monthPaid)} />
          <KV icon="plus" color={t.blue} k="Yangi qarzdorlik" v={som(newDebt[newDebt.length - 1])} />
          <KV icon="sigma" color={t.primary2} k="Qarz qoldig'i (hozir)" v={som(totalDebt)} bold />
        </Card>
        <Tip text={od.length ? `${od.length} ta mijozning qarz muddati o'tgan. Umumiy summa: ${som(odDebt)}. Qarzlarni undirish uchun eslatma yuborishni tavsiya qilamiz.` : "Muddati o'tgan qarzlar yo'q. Ajoyib natija!"}
          action={od.length ? <Btn small title="Eslatma yuborish" icon="send" onPress={() => ui.confirm(`${od.length} ta mijozga qarz bo'yicha SMS eslatma yuborilsinmi?`, async () => {
            try {
              const r = await api<{ sent: number; failed: number; dev: boolean }>('/notify/sms', { body: { recipients: od.map((c) => ({ phone: c.phone, text: `Hurmatli ${c.name}! ${d.settings.company} oldidagi ${som(c.debt)} qarzingiz muddati o'tgan. Iltimos, to'lovni amalga oshiring.` })) } });
              ui.toast(`SMS yuborildi: ${r.sent} ta${r.failed ? `, xato: ${r.failed}` : ''}${r.dev ? ' (test rejimi — server jurnaliga yozildi)' : ''}`);
            } catch (e) { ui.toast(errMsg(e), 'err'); }
          }, { title: 'SMS eslatma', yes: 'Yuborish' })} /> : undefined} {...({ basis: 300 } as any)} />
      </Grid>
      <FormModal visible={!!form} title={form === 'new' ? 'Yangi mijoz' : 'Mijozni tahrirlash'} onClose={() => setForm(null)} onSubmit={saveCust}
        initial={form && form !== 'new' ? form : { due: Date.now() + 14 * DAY }}
        fields={[{ key: 'name', label: 'F.I.Sh.', required: true }, { key: 'phone', label: 'Telefon', type: 'phone', required: true },
          ...(form === 'new' ? [{ key: 'debt', label: "Boshlang'ich qarz (ixtiyoriy)", type: 'money' as const, half: true }, { key: 'due', label: 'Qarz muddati', type: 'date' as const, half: true }] : [])]} />
      <FormModal visible={!!payFor} title={payFor?.mode === 'pay' ? "To'lov qabul qilish" : 'Qarzga yozish'} subtitle={payFor ? `${payFor.c.name} · joriy qarz: ${som(payFor.c.debt)}` : ''}
        onClose={() => setPayFor(null)} onSubmit={savePay} initial={{ amount: payFor?.mode === 'pay' ? payFor?.c.debt : '', due: Date.now() + 14 * DAY }}
        fields={[{ key: 'amount', label: 'Summa', type: 'money', required: true }, ...(payFor?.mode === 'debt' ? [{ key: 'due', label: "To'lov muddati", type: 'date' as const }] : [])]} />
      <Sheet visible={!!menu} onClose={() => setMenu(null)} title={menu?.name} subtitle={menu?.phone} width={420}>
        {menu && <>
          <KV k="Umumiy savdo" v={som(menu.totalSales)} />
          <KV k="Qarz qoldig'i" v={som(menu.debt)} color={menu.debt ? t.red : t.green} bold />
          <KV k="Muddati" v={menu.due && menu.debt ? fmtDate(menu.due) : '—'} />
          <View style={{ gap: 8, marginTop: 10 }}>
            <Btn title="To'lov qabul qilish" icon="cash-plus" variant="success" disabled={!menu.debt} onPress={() => { setPayFor({ c: menu, mode: 'pay' }); setMenu(null); }} />
            <Btn title="Qarzga yozish" icon="wallet-plus-outline" variant="soft" onPress={() => { setPayFor({ c: menu, mode: 'debt' }); setMenu(null); }} />
            <Btn title="Tahrirlash" icon="pencil-outline" variant="ghost" onPress={() => { setForm(menu); setMenu(null); }} />
            <Btn title="O'chirish" icon="delete-outline" variant="soft" color={t.red} onPress={() => { const c = menu; setMenu(null); ui.confirm(`${c.name} ni o'chirasizmi?`, () => set((x) => ({ ...x, customers: x.customers.filter((y) => y.id !== c.id) })), { danger: true, yes: "O'chirish" }); }} />
          </View>
        </>}
      </Sheet>
    </Screen>
  );
}
