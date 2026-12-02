import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Btn, Divider, Icon, Input, Pills, Select, Sheet, T, useUI, useWide } from '../../components/ui';
import { useBiz } from '../../store';
import { useNav } from '../../nav';
import { PayType, Sale } from '../../types';
import { DAY, fmt, fmtDate, fmtTime, som, uid } from '../../utils';
import { PAY_LABEL, stockOf } from './metrics';

/** Kassa: yangi savdo oynasi */
export function PosModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const { phone } = useWide();
  const { d, sales, set } = useBiz();
  const nav = useNav();
  const activeStores = d.stores.filter((s) => s.active);
  const [store, setStore] = useState(nav.storeId !== 'all' ? nav.storeId : activeStores[0]?.id || '');
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [pay, setPay] = useState<PayType>('naqd');
  const [cust, setCust] = useState('');
  const [receipt, setReceipt] = useState<Sale | null>(null);

  useEffect(() => {
    if (visible) {
      setCart({}); setQ(''); setPay('naqd'); setCust(''); setReceipt(null);
      setStore(nav.storeId !== 'all' ? nav.storeId : activeStores[0]?.id || '');
    }
  }, [visible]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return d.products.filter((p) => !s || p.name.toLowerCase().includes(s) || p.barcode.includes(s)).slice(0, 40);
  }, [q, d.products]);

  const lines = Object.entries(cart).map(([id, qty]) => ({ p: d.products.find((x) => x.id === id)!, qty })).filter((l) => l.p);
  const total = lines.reduce((a, l) => a + l.qty * l.p.sell, 0);
  const add = (id: string, delta: number) => {
    const p = d.products.find((x) => x.id === id)!;
    const avail = p.stock[store] || 0;
    setCart((c) => {
      const n = Math.max(0, (c[id] || 0) + delta);
      if (n > avail) { ui.toast(`Omborda faqat ${avail} ${p.unit} bor`, 'err'); return c; }
      const next = { ...c, [id]: n };
      if (!n) delete next[id];
      return next;
    });
  };

  const sell = () => {
    if (!lines.length) return ui.toast("Savatcha bo'sh", 'err');
    if (pay === 'hisobdan' && !cust) return ui.toast('Qarzga sotish uchun mijozni tanlang', 'err');
    const no = Math.max(1000, ...sales.map((s) => s.no)) + 1;
    const sale: Sale = { id: uid(), s: store, t: Date.now(), items: lines.map((l) => ({ p: l.p.id, q: l.qty, pr: l.p.sell })), total, pay, customerId: cust || undefined, no };
    set((x) => ({
      ...x,
      sales: [...x.sales, sale],
      products: x.products.map((p) => (cart[p.id] ? { ...p, stock: { ...p.stock, [store]: (p.stock[store] || 0) - cart[p.id] } } : p)),
      customers: cust ? x.customers.map((c) => c.id === cust ? {
        ...c, totalSales: c.totalSales + total, debt: pay === 'hisobdan' ? c.debt + total : c.debt, due: pay === 'hisobdan' ? (c.due || Date.now() + 14 * DAY) : c.due,
      } : c) : x.customers,
    }));
    setReceipt(sale);
    ui.toast(`Savdo #${String(no).padStart(6, '0')} saqlandi: ${som(total)}`);
  };

  if (receipt) {
    const st = d.stores.find((s) => s.id === receipt.s);
    return (
      <Sheet visible={visible} onClose={onClose} title="Chek" width={380}
        footer={<><Btn title="Yangi savdo" icon="plus" variant="ghost" onPress={() => { setReceipt(null); setCart({}); }} /><Btn title="Yopish" onPress={onClose} /></>}>
        <View style={{ backgroundColor: '#fff', borderRadius: 12, padding: 16, gap: 4 }}>
          <T center w="800" size={16} color="#111">{st?.name}</T>
          <T center size={11.5} color="#555">{st?.city} {st?.address}</T>
          <T center size={11.5} color="#555">Chek #{String(receipt.no).padStart(6, '0')} · {fmtDate(receipt.t)} {fmtTime(receipt.t)}</T>
          <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#999', marginVertical: 8 }} />
          {receipt.items.map((i) => {
            const p = d.products.find((x) => x.id === i.p);
            return (
              <View key={i.p} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T size={12.5} color="#222" style={{ flex: 1 }}>{p?.name}</T>
                <T size={12.5} color="#222">{i.q} x {fmt(i.pr)} = {fmt(i.q * i.pr)}</T>
              </View>
            );
          })}
          <View style={{ borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#999', marginVertical: 8 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T w="800" size={16} color="#111">Jami:</T><T w="800" size={16} color="#111">{som(receipt.total)}</T>
          </View>
          <T size={12} color="#555">To'lov: {PAY_LABEL[receipt.pay]}</T>
          <T center size={22} color="#111" style={{ letterSpacing: 2, marginTop: 8 }}>▌▍▌▌▍▌▍▍▌▌▍▌▍▌▌</T>
          <T center size={11} color="#777">Xaridingiz uchun rahmat!</T>
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Yangi savdo (Kassa)" subtitle="Mahsulotni bosib savatchaga qo'shing" width={980}>
      <View style={{ flexDirection: phone ? 'column' : 'row', gap: 16 }}>
        <View style={{ flex: 1.4, gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <Select value={store} onChange={(v) => { setStore(v); setCart({}); }} options={activeStores.map((s) => ({ value: s.id, label: s.name, icon: 'storefront-outline' }))} style={{ minWidth: 200, flex: 1 }} compact />
            <Input value={q} onChangeText={setQ} placeholder="Mahsulot nomi yoki shtrix-kod..." icon="barcode-scan" style={{ flex: 2, minWidth: 220 }} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {list.map((p) => {
              const avail = stockOf(p, store);
              const inCart = cart[p.id] || 0;
              return (
                <Pressable key={p.id} onPress={() => (avail > inCart ? add(p.id, 1) : ui.toast('Omborda qolmagan', 'err'))}
                  style={({ hovered }: any) => ({
                    width: phone ? '47%' : 140, padding: 10, borderRadius: 12, borderWidth: 1, gap: 2,
                    borderColor: inCart ? t.primary2 : t.border, backgroundColor: inCart ? alpha(t.primary, 0.15) : hovered ? t.card2 : t.dark ? t.card2 : t.card, opacity: avail ? 1 : 0.45,
                  })}>
                  <T size={26}>{p.icon}</T>
                  <T size={12.5} w="600" numberOfLines={1}>{p.name}</T>
                  <T size={12} color={t.primary2} w="700">{fmt(p.sell)} so'm</T>
                  <T size={11} sub>Qoldiq: {avail} {p.unit}</T>
                  {inCart ? <View style={{ position: 'absolute', top: 6, right: 6, backgroundColor: t.primary, borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}><T size={11} w="800" color="#fff">{inCart}</T></View> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={{ flex: 1, minWidth: 280, gap: 10, padding: 14, borderRadius: 14, backgroundColor: t.dark ? t.card2 : '#F8F6FF', borderWidth: 1, borderColor: t.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="cart-outline" size={20} color={t.primary2} /><T w="700" size={15}>Savatcha ({lines.length})</T></View>
          {lines.length === 0 ? <T sub size={13}>Mahsulot tanlanmagan</T> : lines.map((l) => (
            <View key={l.p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T size={18}>{l.p.icon}</T>
              <View style={{ flex: 1 }}><T size={13} w="600" numberOfLines={1}>{l.p.name}</T><T size={11.5} sub>{fmt(l.p.sell)} x {l.qty}</T></View>
              <Pressable onPress={() => add(l.p.id, -1)} style={{ padding: 4, borderRadius: 8, backgroundColor: t.card }}><Icon name="minus" size={16} /></Pressable>
              <T w="700" style={{ minWidth: 20, textAlign: 'center' }}>{l.qty}</T>
              <Pressable onPress={() => add(l.p.id, 1)} style={{ padding: 4, borderRadius: 8, backgroundColor: t.card }}><Icon name="plus" size={16} /></Pressable>
            </View>
          ))}
          <Divider />
          <T size={12.5} sub>To'lov turi</T>
          <Pills value={pay} onChange={(k) => setPay(k as PayType)} items={(['naqd', 'karta', 'qr', 'hisobdan'] as PayType[]).map((k) => ({ key: k, label: PAY_LABEL[k] }))} />
          <Select label={pay === 'hisobdan' ? 'Mijoz (majburiy)' : 'Mijoz (ixtiyoriy)'} value={cust} onChange={setCust} placeholder="Mijozni tanlang"
            options={[{ value: '', label: '— Mijozsiz —' }, ...d.customers.map((c) => ({ value: c.id, label: c.name }))]} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            <T size={15} w="600">Jami:</T><T size={22} w="800" color={t.primary2}>{som(total)}</T>
          </View>
          <Btn title="Sotish" icon="check" variant="success" onPress={sell} disabled={!lines.length} />
        </View>
      </View>
    </Sheet>
  );
}
