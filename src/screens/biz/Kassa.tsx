// Kassa (POS): smena, kassir, shtrix-kod, savatcha, chegirma, aralash to'lov, qaytarish, kechiktirilgan cheklar, chek chop etish.
// Fiskal modul (OFD) hozircha ulanmagan — sozlamalarda ulanish joyi tayyor.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, Empty, Grid, Icon, IconBox, Input, KV, PageHeader, Pills, Screen, Select, Sheet, StatCard, T, Table, Tip, useUI, useWide } from '../../components/ui';
import { useBiz, useStore } from '../../store';
import { useNav } from '../../nav';
import { BizData, PayType, Product, Sale, Shift } from '../../types';
import { DAY, esc, fmt, fmtDate, fmtTime, printHTML, som, sumBy, uid } from '../../utils';
import { PAY_LABEL, stockOf } from './metrics';

const PAYS: PayType[] = ['naqd', 'karta', 'qr', 'hisobdan'];
type Line = { p: string; q: number };
type Held = { id: string; t: number; lines: Line[]; cust: string; note: string };

/** Smena bo'yicha hisob (X va Z hisobot uchun) */
export function shiftReport(sh: Shift, sales: Sale[]) {
  const ss = sales.filter((s) => s.shift === sh.id);
  const sold = ss.filter((s) => !s.ret);
  const rets = ss.filter((s) => s.ret);
  const byPay: Record<string, number> = { naqd: 0, karta: 0, qr: 0, hisobdan: 0 };
  ss.forEach((s) => (s.pays?.length ? s.pays : [{ k: s.pay, a: s.total }]).forEach((p) => (byPay[p.k] = (byPay[p.k] || 0) + p.a)));
  const kirim = sumBy(sh.ops.filter((o) => o.kind === 'kirim'), (o) => o.amount);
  const chiqim = sumBy(sh.ops.filter((o) => o.kind === 'chiqim'), (o) => o.amount);
  const expectedCash = sh.openCash + byPay.naqd + kirim - chiqim;
  return {
    count: sold.length, revenue: sumBy(sold, (s) => s.total), returns: -sumBy(rets, (s) => s.total), retCount: rets.length,
    discount: sumBy(sold, (s) => s.disc || 0), net: sumBy(ss, (s) => s.total), byPay, kirim, chiqim, expectedCash,
    diff: sh.closeCash !== undefined ? sh.closeCash - expectedCash : 0,
  };
}

function receiptHTML(d: BizData, s: Sale, productName: (id: string) => string) {
  const st = d.stores.find((x) => x.id === s.s);
  const r = d.settings.receipt || {};
  const rows = s.items.map((i) => `<tr><td colspan="2">${esc(productName(i.p))}</td></tr><tr><td>${fmt(Math.abs(i.q))} x ${fmt(i.pr)}</td><td class="r">${fmt(i.q * i.pr)}</td></tr>`).join('');
  const pays = (s.pays?.length ? s.pays : [{ k: s.pay, a: s.total }]).map((p) => `<tr><td>${esc(PAY_LABEL[p.k])}</td><td class="r">${fmt(p.a)}</td></tr>`).join('');
  return `<div class="c b" style="font-size:1.2em">${esc(d.settings.company || st?.name || 'HISOBON')}</div>
    <div class="c">${esc(st?.name || '')}${st?.address ? '<br>' + esc(st.address) : ''}</div>
    ${r.inn && d.settings.inn ? `<div class="c">STIR: ${esc(d.settings.inn)}</div>` : ''}
    <hr><div>${s.ret ? 'QAYTARISH CHEKI' : 'SAVDO CHEKI'} #${String(s.no).padStart(6, '0')}</div>
    <div>${fmtDate(s.t)} ${fmtTime(s.t)}${s.cashier ? ' · Kassir: ' + esc(s.cashier) : ''}</div>
    <hr><table>${rows}</table><hr>
    ${s.disc ? `<table><tr><td>Chegirma</td><td class="r">-${fmt(s.disc)}</td></tr></table>` : ''}
    <table><tr class="b"><td>JAMI</td><td class="r">${fmt(s.total)} so'm</td></tr>${pays}</table>
    <hr>${d.settings.fiscal?.enabled ? `<div class="c">Fiskal modul: ${esc(d.settings.fiscal.deviceId)}</div>` : '<div class="c">Fiskal bo\'lmagan chek</div>'}
    <div class="c">Xaridingiz uchun rahmat!</div><div class="c">HISOBON</div>`;
}

export function Kassa() {
  const t = useTheme();
  const ui = useUI();
  const { phone, wide } = useWide();
  const { account } = useStore();
  const { d, sales, set, addSales } = useBiz();
  const nav = useNav();
  const activeStores = d.stores.filter((s) => s.active);
  const [store, setStore] = useState(nav.storeId !== 'all' ? nav.storeId : activeStores[0]?.id || '');
  const [tab, setTab] = useState<'sell' | 'shifts'>('sell');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [lines, setLines] = useState<Line[]>([]);
  const [cust, setCust] = useState('');
  const [discMode, setDiscMode] = useState<'sum' | 'pct'>('sum');
  const [discInput, setDiscInput] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [held, setHeld] = useState<Held[]>([]);
  const [heldOpen, setHeldOpen] = useState(false);
  const [retOpen, setRetOpen] = useState(false);
  const [openShift, setOpenShift] = useState(false);
  const [cashOp, setCashOp] = useState<'kirim' | 'chiqim' | null>(null);
  const [report, setReport] = useState<{ sh: Shift; z: boolean } | null>(null);
  const scanRef = useRef<any>(null);

  const shifts = d.shifts || [];
  const shift = shifts.find((s) => s.s === store && !s.closedAt);
  const pmap = useMemo(() => Object.fromEntries(d.products.map((p) => [p.id, p])), [d.products]);
  const cats = useMemo(() => [...new Set(d.products.map((p) => p.category))], [d.products]);
  const cashiers = useMemo(() => {
    const names = [account?.name || 'Kassir', ...d.settings.users.filter((u) => u.active && ['Kassir', 'Tadbirkor', 'Sotuvchi'].includes(u.role)).map((u) => u.name), ...d.employees.filter((e) => e.s === store && e.role === 'Kassir').map((e) => e.name)];
    return [...new Set(names)];
  }, [account, d.settings.users, d.employees, store]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return d.products.filter((p) => (cat === 'all' || p.category === cat) && (!s || p.name.toLowerCase().includes(s) || p.barcode.includes(s))).slice(0, 60);
  }, [q, cat, d.products]);

  const subtotal = sumBy(lines, (l) => l.q * (pmap[l.p]?.sell || 0));
  const discRaw = Number(discInput) || 0;
  const disc = Math.min(subtotal, Math.round(discMode === 'pct' ? (subtotal * Math.min(discRaw, 100)) / 100 : discRaw));
  const total = subtotal - disc;

  useEffect(() => { if (Platform.OS === 'web') setTimeout(() => scanRef.current?.focus(), 100); }, [store, tab, shift?.id]);

  const add = (p: Product, delta = 1) => {
    const avail = stockOf(p, store);
    setLines((ls) => {
      const cur = ls.find((l) => l.p === p.id)?.q || 0;
      const n = Math.max(0, Math.round((cur + delta) * 1000) / 1000);
      if (n > avail) { ui.toast(`Omborda faqat ${fmt(avail)} ${p.unit} bor`, 'err'); return ls; }
      if (!cur) return n ? [...ls, { p: p.id, q: n }] : ls;
      return n ? ls.map((l) => (l.p === p.id ? { ...l, q: n } : l)) : ls.filter((l) => l.p !== p.id);
    });
  };
  const setQty = (id: string, v: string) => {
    const p = pmap[id];
    const n = Math.max(0, Number(v.replace(',', '.')) || 0);
    if (p && n > stockOf(p, store)) return ui.toast(`Omborda faqat ${fmt(stockOf(p, store))} ${p.unit} bor`, 'err');
    setLines((ls) => ls.map((l) => (l.p === id ? { ...l, q: n } : l)));
  };
  // Skaner: shtrix-kod + Enter. Aniq shtrix-kod topilmasa — yagona qidiruv natijasi qo'shiladi
  const onScan = () => {
    const code = q.trim();
    if (!code) return;
    const exact = d.products.find((p) => p.barcode === code);
    const one = exact || (list.length === 1 ? list[0] : null);
    if (one) { add(one); setQ(''); } else ui.toast(list.length ? `${list.length} ta mahsulot topildi — birini tanlang` : `"${code}" topilmadi`, list.length ? 'info' : 'err');
    setTimeout(() => scanRef.current?.focus(), 50);
  };
  const clear = () => { setLines([]); setCust(''); setDiscInput(''); };
  const hold = () => {
    if (!lines.length) return;
    setHeld((h) => [...h, { id: uid(), t: Date.now(), lines, cust, note: `${lines.length} ta mahsulot · ${som(total)}` }]);
    clear();
    ui.toast('Chek kechiktirildi');
  };
  const nextNo = () => Math.max(1000, ...sales.filter((s) => s.s === store).map((s) => s.no || 0)) + 1;

  const finish = (pays: { k: PayType; a: number }[]) => {
    if (!shift) return;
    const main = [...pays].sort((a, b) => b.a - a.a)[0]?.k || 'naqd';
    const debt = sumBy(pays.filter((p) => p.k === 'hisobdan'), (p) => p.a);
    const sale: Sale = {
      id: uid(), s: store, t: Date.now(), no: nextNo(), src: 'pos', shift: shift.id, cashier: shift.cashier,
      items: lines.map((l) => ({ p: l.p, q: l.q, pr: pmap[l.p].sell })), total, pay: main, pays: pays.filter((p) => p.a > 0), disc: disc || undefined, customerId: cust || undefined,
    };
    addSales([sale]);
    set((x) => ({
      ...x,
      products: x.products.map((p) => { const l = lines.find((y) => y.p === p.id); return l ? { ...p, stock: { ...p.stock, [store]: (p.stock[store] || 0) - l.q } } : p; }),
      customers: cust ? x.customers.map((c) => (c.id === cust ? { ...c, totalSales: c.totalSales + total, debt: c.debt + debt, due: debt ? c.due || Date.now() + 14 * DAY : c.due } : c)) : x.customers,
    }));
    setPayOpen(false);
    clear();
    setReceipt(sale);
    if (d.settings.receipt?.autoPrint) printHTML(receiptHTML(d, sale, (id) => pmap[id]?.name || id), d.settings.receiptWidth || 80);
  };

  const shiftSales = shift ? sales.filter((s) => s.shift === shift.id) : [];
  const live = shift ? shiftReport(shift, sales) : null;

  // ---------- Smena ochilmagan ----------
  const noShift = (
    <Card>
      <View style={{ alignItems: 'center', gap: 10, padding: 20 }}>
        <IconBox icon="cash-register" color={t.primary} size={64} />
        <T w="800" size={18}>Smena ochilmagan</T>
        <T sub center>"{d.stores.find((s) => s.id === store)?.name}" filialida savdo qilish uchun smenani oching: kassir va kassadagi boshlang'ich naqd pulni kiriting.</T>
        <Btn title="Smenani ochish" icon="lock-open-variant-outline" variant="success" onPress={() => setOpenShift(true)} />
      </View>
    </Card>
  );

  const productGrid = (
    <View style={{ flex: 1.5, gap: 10, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 2, borderColor: t.primary2, borderRadius: 12, paddingHorizontal: 12, height: 48, backgroundColor: t.dark ? t.card2 : t.card }}>
          <Icon name="barcode-scan" size={22} color={t.primary2} />
          <TextInput ref={scanRef} value={q} onChangeText={setQ} onSubmitEditing={onScan} blurOnSubmit={false} placeholder="Shtrix-kodni skanerlang yoki nomini yozing..." placeholderTextColor={t.muted}
            style={[{ flex: 1, color: t.text, fontSize: 15 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} testID="scan" />
          {q ? <Pressable onPress={() => setQ('')}><Icon name="close" size={18} color={t.sub} /></Pressable> : null}
        </View>
      </View>
      <Pills value={cat} onChange={setCat} items={[{ key: 'all', label: 'Barchasi' }, ...cats.map((c) => ({ key: c, label: c }))]} />
      <ScrollView style={{ maxHeight: wide ? 560 : undefined }} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.map((p) => {
          const avail = stockOf(p, store);
          const inCart = lines.find((l) => l.p === p.id)?.q || 0;
          return (
            <Pressable key={p.id} onPress={() => (avail > inCart ? add(p) : ui.toast('Omborda qolmagan', 'err'))}
              style={({ hovered }: any) => ({ width: phone ? '31%' : 128, padding: 9, borderRadius: 12, borderWidth: 1, gap: 2, borderColor: inCart ? t.primary2 : t.border, backgroundColor: inCart ? alpha(t.primary, 0.15) : hovered ? t.card2 : t.dark ? t.card2 : t.card, opacity: avail ? 1 : 0.45 })}>
              <T size={24}>{p.icon}</T>
              <T size={12} w="600" numberOfLines={2}>{p.name}</T>
              <T size={12} color={t.primary2} w="700">{fmt(p.sell)}</T>
              <T size={10.5} sub>{fmt(avail)} {p.unit}</T>
              {inCart ? <View style={{ position: 'absolute', top: 5, right: 5, backgroundColor: t.primary, borderRadius: 10, minWidth: 20, height: 20, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' }}><T size={11} w="800" color="#fff">{fmt(inCart)}</T></View> : null}
            </Pressable>
          );
        })}
        {!list.length && <Empty text="Mahsulot topilmadi" />}
      </ScrollView>
    </View>
  );

  const cartPanel = (
    <View style={{ flex: 1, minWidth: phone ? 0 : 320, gap: 10, padding: 14, borderRadius: 14, backgroundColor: t.dark ? t.card2 : '#F8F6FF', borderWidth: 1, borderColor: t.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="cart-outline" size={20} color={t.primary2} /><T w="700" size={15} style={{ flex: 1 }}>Chek ({lines.length})</T>
        {held.length > 0 && <Btn small title={`Kechiktirilgan (${held.length})`} icon="pause-circle-outline" variant="soft" onPress={() => setHeldOpen(true)} />}
      </View>
      {lines.length === 0 ? <T sub size={13}>Mahsulotni skanerlang yoki ro'yxatdan tanlang</T> : lines.map((l) => {
        const p = pmap[l.p];
        return (
          <View key={l.p} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ flex: 1, minWidth: 0 }}><T size={13} w="600" numberOfLines={1}>{p.name}</T><T size={11.5} sub>{fmt(p.sell)} · {fmt(l.q * p.sell)}</T></View>
            <Pressable onPress={() => add(p, -1)} style={{ padding: 5, borderRadius: 8, backgroundColor: t.card }}><Icon name="minus" size={16} /></Pressable>
            <TextInput value={String(l.q)} onChangeText={(v) => setQty(l.p, v)} keyboardType="decimal-pad" style={[{ width: 48, textAlign: 'center', color: t.text, fontWeight: '700', borderWidth: 1, borderColor: t.border, borderRadius: 8, paddingVertical: 4 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
            <Pressable onPress={() => add(p, 1)} style={{ padding: 5, borderRadius: 8, backgroundColor: t.card }}><Icon name="plus" size={16} /></Pressable>
            <Pressable onPress={() => setLines((ls) => ls.filter((x) => x.p !== l.p))} style={{ padding: 4 }}><Icon name="close" size={16} color={t.red} /></Pressable>
          </View>
        );
      })}
      <Select value={cust} onChange={setCust} placeholder="Mijoz (ixtiyoriy)" options={[{ value: '', label: '— Mijozsiz —' }, ...d.customers.map((c) => ({ value: c.id, label: c.name }))]} compact />
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Pills value={discMode} onChange={(k) => setDiscMode(k as 'sum' | 'pct')} items={[{ key: 'sum', label: "So'm" }, { key: 'pct', label: '%' }]} />
        <Input value={discInput} onChangeText={(v) => setDiscInput(v.replace(/[^\d.]/g, ''))} placeholder="Chegirma" keyboardType="numeric" icon="tag-outline" style={{ flex: 1 }} />
      </View>
      <View style={{ gap: 3 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T sub>Oraliq summa</T><T>{som(subtotal)}</T></View>
        {disc > 0 && <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T sub>Chegirma</T><T color={t.red}>-{som(disc)}</T></View>}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><T size={15} w="700">Jami</T><T size={24} w="800" color={t.primary2}>{som(total)}</T></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn title="Kechiktirish" icon="pause" variant="ghost" onPress={hold} disabled={!lines.length} style={{ flex: 1 }} />
        <Btn title="Tozalash" icon="delete-outline" variant="ghost" onPress={clear} disabled={!lines.length} style={{ flex: 1 }} />
      </View>
      <Btn title={`To'lash · ${som(total)}`} icon="cash-check" variant="success" onPress={() => setPayOpen(true)} disabled={!lines.length || total < 0} />
    </View>
  );

  return (
    <Screen>
      <PageHeader icon="cash-register" title="Kassa" subtitle="Savdo, smena, qaytarish va chek. Shtrix-kod skaneri klaviatura rejimida ishlaydi (kod + Enter)."
        actions={<>
          {shift && <Btn title="Qaytarish" icon="keyboard-return" variant="ghost" onPress={() => setRetOpen(true)} />}
          {shift && <Btn title="Kirim / chiqim" icon="cash-plus" variant="ghost" onPress={() => setCashOp('kirim')} />}
          {shift && <Btn title="X-hisobot" icon="file-document-outline" variant="ghost" onPress={() => setReport({ sh: shift, z: false })} />}
          {shift && <Btn title="Smenani yopish" icon="lock-outline" variant="danger" onPress={() => setReport({ sh: shift, z: true })} />}
        </>} />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {activeStores.length > 1 && <Select compact value={store} onChange={(v) => { if (lines.length) return ui.toast('Avval chekni yakunlang yoki tozalang', 'err'); setStore(v); }} icon="storefront-outline" options={activeStores.map((s) => ({ value: s.id, label: s.name }))} style={{ minWidth: 200 }} />}
        <Pills value={tab} onChange={(k) => setTab(k as any)} items={[{ key: 'sell', label: 'Savdo' }, { key: 'shifts', label: `Smenalar (${shifts.filter((s) => s.s === store).length})` }]} />
        {shift && <Badge text={`Smena #${shift.no} · ${shift.cashier} · ${fmtTime(shift.openedAt)} dan`} color={t.green} icon="lock-open-variant-outline" />}
        {d.settings.fiscal?.enabled ? <Badge text="Fiskal modul ulangan" color={t.green} icon="shield-check" /> : <Badge text="Fiskal modul ulanmagan" color={t.yellow} icon="shield-alert-outline" />}
      </View>

      {tab === 'sell' && (shift ? (
        <>
          <Grid min={180}>
            <StatCard icon="receipt-text-outline" color={t.primary2} label="Smenadagi cheklar" value={`${live!.count} ta`} />
            <StatCard icon="cash-multiple" color={t.green} label="Smena tushumi" value={som(live!.net)} />
            <StatCard icon="cash" color={t.blue} label="Kassadagi naqd (kutilgan)" value={som(live!.expectedCash)} />
          </Grid>
          <View style={{ flexDirection: phone ? 'column' : 'row', gap: 14 }}>{productGrid}{cartPanel}</View>
        </>
      ) : noShift)}

      {tab === 'shifts' && <ShiftsList store={store} onOpen={(sh) => setReport({ sh, z: !!sh.closedAt })} />}

      <OpenShiftSheet visible={openShift} onClose={() => setOpenShift(false)} cashiers={cashiers}
        onOpen={(cashier, cash) => {
          const sh: Shift = { id: uid(), s: store, no: Math.max(0, ...shifts.filter((x) => x.s === store).map((x) => x.no)) + 1, cashier, openedAt: Date.now(), openCash: cash, ops: [] };
          set((x) => ({ ...x, shifts: [...(x.shifts || []), sh] }));
          setOpenShift(false);
          ui.toast(`Smena #${sh.no} ochildi`);
        }} />
      <PaySheet visible={payOpen} onClose={() => setPayOpen(false)} total={total} hasCustomer={!!cust} onPay={finish} />
      <ReceiptSheet sale={receipt} onClose={() => setReceipt(null)} onPrint={(s) => { if (!printHTML(receiptHTML(d, s, (id) => pmap[id]?.name || id), d.settings.receiptWidth || 80)) ui.toast("Chop etish kompyuter (web) kassasida ishlaydi", 'info'); }} name={(id) => pmap[id]?.name || id} />
      <Sheet visible={heldOpen} onClose={() => setHeldOpen(false)} title="Kechiktirilgan cheklar" width={460}>
        {held.length === 0 ? <Empty text="Kechiktirilgan chek yo'q" /> : held.map((h) => (
          <Pressable key={h.id} onPress={() => { if (lines.length) hold(); setLines(h.lines); setCust(h.cust); setHeld((x) => x.filter((y) => y.id !== h.id)); setHeldOpen(false); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: t.border, marginBottom: 8 }}>
            <Icon name="pause-circle-outline" size={22} color={t.yellow} />
            <View style={{ flex: 1 }}><T w="600">{h.note}</T><T sub size={12}>{fmtTime(h.t)}</T></View>
            <T color={t.primary2} w="700">Davom ettirish</T>
          </Pressable>
        ))}
      </Sheet>
      {shift && <ReturnSheet visible={retOpen} onClose={() => setRetOpen(false)} store={store} shift={shift} nextNo={nextNo} />}
      {shift && <CashOpSheet kind={cashOp} onClose={() => setCashOp(null)} onSave={(kind, amount, note) => {
        set((x) => ({ ...x, shifts: (x.shifts || []).map((s) => (s.id === shift.id ? { ...s, ops: [...s.ops, { t: Date.now(), kind, amount, note }] } : s)) }));
        setCashOp(null);
        ui.toast(`Naqd ${kind}: ${som(amount)}`);
      }} />}
      {report && <ShiftReportSheet sh={(d.shifts || []).find((s) => s.id === report.sh.id) || report.sh} closing={report.z && !report.sh.closedAt} onClose={() => setReport(null)}
        onCloseShift={(counted) => {
          set((x) => ({ ...x, shifts: (x.shifts || []).map((s) => (s.id === report.sh.id ? { ...s, closedAt: Date.now(), closeCash: counted } : s)) }));
          ui.toast('Smena yopildi (Z-hisobot)');
        }} />}
      {tab === 'sell' && shift && shiftSales.length > 0 && (
        <Card title="Smenadagi so'nggi cheklar" icon="history">
          {[...shiftSales].reverse().slice(0, 6).map((s) => (
            <Pressable key={s.id} onPress={() => setReceipt(s)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <Icon name={s.ret ? 'keyboard-return' : 'receipt-text-outline'} size={18} color={s.ret ? t.red : t.primary2} />
              <T size={13} style={{ flex: 1 }}>#{String(s.no).padStart(6, '0')} · {fmtTime(s.t)} · {s.items.length} ta</T>
              <T w="700" color={s.ret ? t.red : t.text}>{som(s.total)}</T>
            </Pressable>
          ))}
        </Card>
      )}
    </Screen>
  );
}

function OpenShiftSheet({ visible, onClose, cashiers, onOpen }: { visible: boolean; onClose: () => void; cashiers: string[]; onOpen: (cashier: string, cash: number) => void }) {
  const [c, setC] = useState(cashiers[0] || '');
  const [cash, setCash] = useState('');
  useEffect(() => { if (visible) { setC(cashiers[0] || ''); setCash(''); } }, [visible]);
  return (
    <Sheet visible={visible} onClose={onClose} title="Smenani ochish" width={420}
      footer={<><Btn title="Bekor qilish" variant="ghost" onPress={onClose} /><Btn title="Ochish" icon="lock-open-variant-outline" variant="success" onPress={() => onOpen(c, Number(cash) || 0)} /></>}>
      <Select label="Kassir" value={c} onChange={setC} options={cashiers.map((x) => ({ value: x, label: x, icon: 'account-outline' }))} />
      <Input label="Kassadagi boshlang'ich naqd (so'm)" value={cash} onChangeText={(v) => setCash(v.replace(/\D/g, ''))} keyboardType="numeric" placeholder="0" icon="cash" style={{ marginTop: 10 }} />
    </Sheet>
  );
}

function PaySheet({ visible, onClose, total, hasCustomer, onPay }: { visible: boolean; onClose: () => void; total: number; hasCustomer: boolean; onPay: (p: { k: PayType; a: number }[]) => void }) {
  const t = useTheme();
  const ui = useUI();
  const [amt, setAmt] = useState<Record<PayType, string>>({ naqd: '', karta: '', qr: '', hisobdan: '' });
  const [given, setGiven] = useState('');
  useEffect(() => { if (visible) { setAmt({ naqd: String(total), karta: '', qr: '', hisobdan: '' }); setGiven(''); } }, [visible, total]);
  const sum = sumBy(PAYS, (k) => Number(amt[k]) || 0);
  const left = total - sum;
  const cash = Number(amt.naqd) || 0;
  const change = given ? (Number(given) || 0) - cash : 0;
  const only = (k: PayType) => setAmt({ naqd: '', karta: '', qr: '', hisobdan: '', [k]: String(total) } as Record<PayType, string>);
  const pay = () => {
    if (left !== 0) return ui.toast(left > 0 ? `Yana ${som(left)} to'lanishi kerak` : `To'lov summadan ${som(-left)} ortiq`, 'err');
    if ((Number(amt.hisobdan) || 0) > 0 && !hasCustomer) return ui.toast("Qarzga yozish uchun chekda mijozni tanlang", 'err');
    if (given && change < 0) return ui.toast("Mijoz bergan naqd yetarli emas", 'err');
    onPay(PAYS.map((k) => ({ k, a: Number(amt[k]) || 0 })).filter((p) => p.a > 0));
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="To'lov" subtitle={`Jami: ${som(total)}`} width={460}
      footer={<><Btn title="Bekor qilish" variant="ghost" onPress={onClose} /><Btn title="To'lovni yakunlash" icon="check" variant="success" onPress={pay} /></>}>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {PAYS.map((k) => <Btn key={k} small title={`Faqat ${PAY_LABEL[k].toLowerCase()}`} variant="soft" onPress={() => only(k)} />)}
      </View>
      {PAYS.map((k) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <T style={{ width: 130 }}>{PAY_LABEL[k]}</T>
          <Input value={amt[k]} onChangeText={(v) => setAmt({ ...amt, [k]: v.replace(/\D/g, '') })} keyboardType="numeric" placeholder="0" style={{ flex: 1 }} />
        </View>
      ))}
      <View style={{ padding: 12, borderRadius: 12, backgroundColor: alpha(left === 0 ? t.green : t.yellow, 0.12), gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{left >= 0 ? 'Qoldi' : 'Ortiqcha'}</T><T w="800" color={left === 0 ? t.green : t.yellow}>{som(Math.abs(left))}</T></View>
        {cash > 0 && <>
          <Input label="Mijoz bergan naqd (qaytim hisobi uchun)" value={given} onChangeText={(v) => setGiven(v.replace(/\D/g, ''))} keyboardType="numeric" placeholder={fmt(cash)} />
          {given ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="700">Qaytim</T><T w="800" size={18} color={change >= 0 ? t.green : t.red}>{som(change)}</T></View> : null}
        </>}
      </View>
    </Sheet>
  );
}

function ReceiptSheet({ sale, onClose, onPrint, name }: { sale: Sale | null; onClose: () => void; onPrint: (s: Sale) => void; name: (id: string) => string }) {
  if (!sale) return null;
  return (
    <Sheet visible onClose={onClose} title={sale.ret ? 'Qaytarish cheki' : 'Chek'} width={380}
      footer={<><Btn title="Chop etish" icon="printer-outline" variant="ghost" onPress={() => onPrint(sale)} /><Btn title="Yangi savdo" icon="plus" onPress={onClose} /></>}>
      <View style={{ backgroundColor: '#fff', borderRadius: 12, padding: 16, gap: 4 }}>
        <T center size={11.5} color="#555">Chek #{String(sale.no).padStart(6, '0')} · {fmtDate(sale.t)} {fmtTime(sale.t)}{sale.cashier ? ` · ${sale.cashier}` : ''}</T>
        <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#999', marginVertical: 8 }} />
        {sale.items.map((i) => (
          <View key={i.p} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <T size={12.5} color="#222" style={{ flex: 1 }}>{name(i.p)}</T>
            <T size={12.5} color="#222">{fmt(i.q)} x {fmt(i.pr)} = {fmt(i.q * i.pr)}</T>
          </View>
        ))}
        <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#999', marginVertical: 8 }} />
        {sale.disc ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={12.5} color="#222">Chegirma</T><T size={12.5} color="#222">-{fmt(sale.disc)}</T></View> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T w="800" size={16} color="#111">Jami:</T><T w="800" size={16} color="#111">{som(sale.total)}</T></View>
        {(sale.pays?.length ? sale.pays : [{ k: sale.pay, a: sale.total }]).map((p) => <T key={p.k} size={12} color="#555">{PAY_LABEL[p.k]}: {fmt(p.a)}</T>)}
        <T center size={11} color="#777" style={{ marginTop: 6 }}>Xaridingiz uchun rahmat!</T>
      </View>
    </Sheet>
  );
}

function ReturnSheet({ visible, onClose, store, shift, nextNo }: { visible: boolean; onClose: () => void; store: string; shift: Shift; nextNo: () => number }) {
  const t = useTheme();
  const ui = useUI();
  const { d, sales, set, addSales } = useBiz();
  const [no, setNo] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [pay, setPay] = useState<PayType>('naqd');
  useEffect(() => { if (visible) { setNo(''); setQty({}); } }, [visible]);
  const orig = sales.find((s) => s.s === store && !s.ret && String(s.no) === no.replace(/^0+/, ''));
  const already = (p: string) => -sumBy(sales.filter((s) => s.ret && s.ref === orig?.id), (s) => sumBy(s.items.filter((i) => i.p === p), (i) => i.q));
  const name = (id: string) => d.products.find((p) => p.id === id)?.name || id;
  useEffect(() => { if (orig) setPay(orig.pay === 'hisobdan' ? 'hisobdan' : orig.pay); }, [orig?.id]);
  const save = () => {
    if (!orig) return;
    const k = orig.total / Math.max(1, sumBy(orig.items, (i) => i.q * i.pr)); // chegirma ulushi qaytarishda ham hisobga olinadi
    const items = orig.items.map((i) => ({ p: i.p, q: -(Number(qty[i.p]) || 0), pr: i.pr })).filter((i) => i.q < 0);
    if (!items.length) return ui.toast('Qaytariladigan miqdorni kiriting', 'err');
    for (const i of items) if (-i.q > (orig.items.find((x) => x.p === i.p)?.q || 0) - already(i.p)) return ui.toast(`"${name(i.p)}" bo'yicha qaytarish miqdori sotilganidan ko'p`, 'err');
    const total = Math.round(sumBy(items, (i) => i.q * i.pr) * k);
    const sale: Sale = { id: uid(), s: store, t: Date.now(), no: nextNo(), src: 'pos', shift: shift.id, cashier: shift.cashier, ret: true, ref: orig.id, items, total, pay, pays: [{ k: pay, a: total }], customerId: orig.customerId };
    addSales([sale]);
    set((x) => ({
      ...x,
      products: x.products.map((p) => { const i = items.find((y) => y.p === p.id); return i ? { ...p, stock: { ...p.stock, [store]: (p.stock[store] || 0) - i.q } } : p; }),
      customers: pay === 'hisobdan' && orig.customerId ? x.customers.map((c) => (c.id === orig.customerId ? { ...c, debt: Math.max(0, c.debt + total) } : c)) : x.customers,
    }));
    ui.toast(`Qaytarish saqlandi: ${som(-total)}`);
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Qaytarish" subtitle="Chek raqami bo'yicha tovarni qaytarish" width={520}
      footer={<><Btn title="Bekor qilish" variant="ghost" onPress={onClose} /><Btn title="Qaytarishni saqlash" icon="keyboard-return" variant="danger" onPress={save} disabled={!orig} /></>}>
      <Input label="Chek raqami" value={no} onChangeText={(v) => setNo(v.replace(/\D/g, ''))} keyboardType="numeric" placeholder="001234" icon="receipt-text-outline" />
      {no && !orig ? <T color={t.red} size={13} style={{ marginTop: 8 }}>Bu filialda #{no} raqamli savdo cheki topilmadi</T> : null}
      {orig && <>
        <T sub size={12.5} style={{ marginTop: 10 }}>{fmtDate(orig.t)} {fmtTime(orig.t)} · {som(orig.total)} · {PAY_LABEL[orig.pay]}</T>
        {orig.items.map((i) => {
          const max = i.q - already(i.p);
          return (
            <View key={i.p} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <View style={{ flex: 1 }}><T size={13} w="600">{name(i.p)}</T><T size={11.5} sub>Sotilgan: {fmt(i.q)} · qaytarish mumkin: {fmt(max)}</T></View>
              <Input value={qty[i.p] || ''} onChangeText={(v) => setQty({ ...qty, [i.p]: v.replace(/[^\d.]/g, '') })} keyboardType="numeric" placeholder="0" style={{ width: 90 }} />
            </View>
          );
        })}
        <T sub size={12.5} style={{ marginTop: 8, marginBottom: 6 }}>Pul qaytarish usuli</T>
        <Pills value={pay} onChange={(k) => setPay(k as PayType)} items={PAYS.map((k) => ({ key: k, label: PAY_LABEL[k] }))} />
      </>}
    </Sheet>
  );
}

function CashOpSheet({ kind, onClose, onSave }: { kind: 'kirim' | 'chiqim' | null; onClose: () => void; onSave: (k: 'kirim' | 'chiqim', amount: number, note: string) => void }) {
  const ui = useUI();
  const [k, setK] = useState<'kirim' | 'chiqim'>('kirim');
  const [a, setA] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { if (kind) { setK(kind); setA(''); setNote(''); } }, [kind]);
  return (
    <Sheet visible={!!kind} onClose={onClose} title="Naqd kirim / chiqim" subtitle="Kassaga pul qo'yish yoki inkassatsiya" width={420}
      footer={<><Btn title="Bekor qilish" variant="ghost" onPress={onClose} /><Btn title="Saqlash" icon="check" onPress={() => (Number(a) > 0 ? onSave(k, Number(a), note) : ui.toast('Summani kiriting', 'err'))} /></>}>
      <Pills value={k} onChange={(x) => setK(x as any)} items={[{ key: 'kirim', label: 'Kirim (kassaga)' }, { key: 'chiqim', label: 'Chiqim (kassadan)' }]} />
      <Input label="Summa" value={a} onChangeText={(v) => setA(v.replace(/\D/g, ''))} keyboardType="numeric" icon="cash" style={{ marginTop: 10 }} />
      <Input label="Izoh" value={note} onChangeText={setNote} placeholder="Masalan: inkassatsiya, maydalash uchun" style={{ marginTop: 10 }} />
    </Sheet>
  );
}

function ShiftReportSheet({ sh, closing, onClose, onCloseShift }: { sh: Shift; closing: boolean; onClose: () => void; onCloseShift: (counted: number) => void }) {
  const t = useTheme();
  const ui = useUI();
  const { d, sales } = useBiz();
  const [counted, setCounted] = useState('');
  const r = shiftReport(sh, sales);
  const z = !!sh.closedAt || closing;
  const store = d.stores.find((s) => s.id === sh.s);
  const print = () => {
    const html = `<div class="c b">${z ? 'Z-HISOBOT' : 'X-HISOBOT'}</div><div class="c">${esc(store?.name || '')}</div><hr>
      <div>Smena #${sh.no} · ${esc(sh.cashier)}</div><div>Ochilgan: ${fmtDate(sh.openedAt)} ${fmtTime(sh.openedAt)}</div>${sh.closedAt ? `<div>Yopilgan: ${fmtDate(sh.closedAt)} ${fmtTime(sh.closedAt)}</div>` : ''}<hr>
      <table><tr><td>Cheklar</td><td class="r">${r.count}</td></tr><tr><td>Savdo</td><td class="r">${fmt(r.revenue)}</td></tr><tr><td>Chegirma</td><td class="r">${fmt(r.discount)}</td></tr>
      <tr><td>Qaytarish (${r.retCount})</td><td class="r">-${fmt(r.returns)}</td></tr><tr class="b"><td>Sof tushum</td><td class="r">${fmt(r.net)}</td></tr></table><hr>
      <table>${PAYS.map((k) => `<tr><td>${PAY_LABEL[k]}</td><td class="r">${fmt(r.byPay[k] || 0)}</td></tr>`).join('')}</table><hr>
      <table><tr><td>Boshlang'ich naqd</td><td class="r">${fmt(sh.openCash)}</td></tr><tr><td>Kirim</td><td class="r">${fmt(r.kirim)}</td></tr><tr><td>Chiqim</td><td class="r">${fmt(r.chiqim)}</td></tr>
      <tr class="b"><td>Kutilgan naqd</td><td class="r">${fmt(r.expectedCash)}</td></tr>${sh.closeCash !== undefined ? `<tr><td>Sanalgan naqd</td><td class="r">${fmt(sh.closeCash)}</td></tr><tr class="b"><td>Farq</td><td class="r">${fmt(r.diff)}</td></tr>` : ''}</table>`;
    if (!printHTML(html, d.settings.receiptWidth || 80)) ui.toast('Chop etish kompyuter (web) kassasida ishlaydi', 'info');
  };
  const cnt = Number(counted) || 0;
  return (
    <Sheet visible onClose={onClose} title={`${z ? 'Z' : 'X'}-hisobot · Smena #${sh.no}`} subtitle={`${store?.name || ''} · ${sh.cashier} · ${fmtDate(sh.openedAt)} ${fmtTime(sh.openedAt)}${sh.closedAt ? ` — ${fmtTime(sh.closedAt)}` : ''}`} width={480}
      footer={<>
        <Btn title="Chop etish" icon="printer-outline" variant="ghost" onPress={print} />
        {closing ? <Btn title="Smenani yopish" icon="lock-outline" variant="danger" onPress={() => ui.confirm(`Smena yopiladi. Sanalgan naqd: ${som(cnt)}, farq: ${som(cnt - r.expectedCash)}.`, () => { onCloseShift(cnt); onClose(); }, { yes: 'Yopish', danger: true })} /> : <Btn title="Yopish" onPress={onClose} />}
      </>}>
      <KV icon="receipt-text-outline" k="Cheklar soni" v={`${r.count} ta`} />
      <KV icon="cash-plus" k="Savdo" v={som(r.revenue)} />
      <KV icon="tag-outline" k="Chegirmalar" v={som(r.discount)} />
      <KV icon="keyboard-return" k={`Qaytarishlar (${r.retCount})`} v={`-${som(r.returns)}`} color={r.returns ? t.red : undefined} />
      <KV k="Sof tushum" v={som(r.net)} bold />
      <View style={{ height: 8 }} />
      {PAYS.map((k) => <KV key={k} k={PAY_LABEL[k]} v={som(r.byPay[k] || 0)} />)}
      <View style={{ height: 8 }} />
      <KV k="Boshlang'ich naqd" v={som(sh.openCash)} />
      <KV k="Naqd kirim / chiqim" v={`+${fmt(r.kirim)} / -${fmt(r.chiqim)}`} />
      <KV k="Kassada bo'lishi kerak" v={som(r.expectedCash)} bold />
      {sh.closeCash !== undefined && <KV k="Sanalgan naqd / farq" v={`${som(sh.closeCash)} / ${som(r.diff)}`} color={r.diff ? t.red : t.green} bold />}
      {closing && <>
        <Input label="Kassada sanalgan naqd" value={counted} onChangeText={(v) => setCounted(v.replace(/\D/g, ''))} keyboardType="numeric" placeholder={fmt(r.expectedCash)} icon="cash" style={{ marginTop: 10 }} />
        {counted ? <T size={13} color={cnt === r.expectedCash ? t.green : t.red} style={{ marginTop: 6 }}>Farq: {som(cnt - r.expectedCash)}</T> : null}
      </>}
    </Sheet>
  );
}

function ShiftsList({ store, onOpen }: { store: string; onOpen: (s: Shift) => void }) {
  const t = useTheme();
  const { d, sales } = useBiz();
  const rows = [...(d.shifts || [])].filter((s) => s.s === store).sort((a, b) => b.openedAt - a.openedAt);
  const cols = [
    { key: 'n', title: 'Smena', width: 80, render: (s: Shift) => `#${s.no}` },
    { key: 'c', title: 'Kassir', flex: 1.2, render: (s: Shift) => s.cashier },
    { key: 'o', title: 'Ochilgan', flex: 1, render: (s: Shift) => `${fmtDate(s.openedAt)} ${fmtTime(s.openedAt)}` },
    { key: 'x', title: 'Yopilgan', flex: 1, render: (s: Shift) => (s.closedAt ? `${fmtDate(s.closedAt)} ${fmtTime(s.closedAt)}` : <Badge text="Ochiq" color={t.green} />) },
    { key: 'r', title: 'Sof tushum', flex: 1, render: (s: Shift) => som(shiftReport(s, sales).net) },
    { key: 'd', title: 'Naqd farqi', flex: 0.9, render: (s: Shift) => { const r = shiftReport(s, sales); return s.closedAt ? <T size={13} w="700" color={r.diff ? t.red : t.green}>{som(r.diff)}</T> : '—'; } },
  ];
  return (
    <Card title="Smenalar tarixi" icon="history">
      <Table columns={cols} data={rows} rowKey={(s) => s.id} onRowPress={onOpen} minWidth={760} empty="Bu filialda hali smena ochilmagan" />
      <Tip title="Maslahat" icon="information-outline" text="Har bir smena yopilganda Z-hisobot saqlanadi: kassadagi kutilgan va sanalgan naqd farqi kassir nazorati uchun ishlatiladi." />
    </Card>
  );
}
