// Yetkazib beruvchi katalogi (nima olib keladi, narxi, minimal miqdor, qadoq, yetkazish shartlari)
// va dastur orqali buyurtma berish (mahsulotlarni tanlash → agent / kompaniya tizimi / qo'lda → omborga qabul).
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Empty, Icon, Input, Pills, Select, Sheet, T, Toggle, useUI } from '../../components/ui';
import { api, errMsg } from '../../api';
import { DAY, fmt, fmtDate, som, sumBy, uid } from '../../utils';
import { useMetrics, stockOf } from './metrics';
import { Product, Supplier, SupplierItem } from '../../types';
import { avgPurchaseQty, dailySales, expectedDelivery, fitToCatalog, orderLines, placeSupplierOrder } from './agentLogic';
import { BIZ_CATEGORIES } from '../../seed';

const WD = ['Yak', 'Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha'];
const mono = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null;

// ================= Katalog =================
export function CatalogSheet({ supplierId, onClose, onOrder }: { supplierId: string; onClose: () => void; onOrder?: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const { d, set } = useMetrics();
  const sup = d.suppliers.find((s) => s.id === supplierId)!;
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [newP, setNewP] = useState<{ name: string; category: string; unit: string; sell: string } | null>(null);
  const catalog = sup?.catalog || [];
  const pmap = useMemo(() => Object.fromEntries(d.products.map((p) => [p.id, p])), [d.products]);
  const updSup = (patch: Partial<Supplier>) => set((x) => ({ ...x, suppliers: x.suppliers.map((s) => (s.id === supplierId ? { ...s, ...patch } : s)) }));
  const updItem = (pid: string, patch: Partial<SupplierItem>) => updSup({ catalog: catalog.map((c) => (c.p === pid ? { ...c, ...patch } : c)) });
  const addItem = (p: Product) => { if (catalog.some((c) => c.p === p.id)) return; updSup({ catalog: [...catalog, { p: p.id, price: p.buy, active: true, minQty: 1, pack: 1 }] }); };
  const notIn = d.products.filter((p) => !catalog.some((c) => c.p === p.id) && (!q || p.name.toLowerCase().includes(q.toLowerCase()) || p.barcode.includes(q)));
  const byCat = (cat: string) => { const ps = d.products.filter((p) => p.category === cat && !catalog.some((c) => c.p === p.id)); updSup({ catalog: [...catalog, ...ps.map((p) => ({ p: p.id, price: p.buy, active: true, minQty: 1, pack: 1 }))] }); ui.toast(`${ps.length} ta mahsulot qo'shildi`); };
  const createProduct = () => {
    if (!newP || !newP.name.trim()) return ui.toast('Mahsulot nomini kiriting', 'err');
    const id = uid();
    const p: Product = { id, name: newP.name.trim(), category: newP.category, unit: newP.unit, sell: Number(newP.sell) || 0, buy: 0, icon: '📦', barcode: '', expiry: null, zone: 'A1', min: 5, stock: Object.fromEntries(d.stores.map((s) => [s.id, 0])), supplierId };
    set((x) => ({ ...x, products: [...x.products, p], suppliers: x.suppliers.map((s) => (s.id === supplierId ? { ...s, catalog: [...(s.catalog || []), { p: id, price: 0, active: true, minQty: 1, pack: 1 }] } : s)) }));
    setNewP(null);
    ui.toast(`"${p.name}" yaratildi va katalogga qo'shildi — kompaniya narxini kiriting`);
  };
  if (!sup) return null;
  const numIn = (v: number | undefined, on: (n: number) => void, w = 84, ph = '0') => (
    <TextInput value={v ? String(v) : ''} onChangeText={(s) => on(Number(s.replace(/[^\d.]/g, '')) || 0)} keyboardType="numeric" placeholder={ph} placeholderTextColor={t.muted}
      style={[{ width: w, color: t.text, borderWidth: 1, borderColor: t.border, borderRadius: 8, paddingHorizontal: 8, height: 34, textAlign: 'right' }, mono]} />
  );
  return (
    <Sheet visible onClose={onClose} title={`Katalog: ${sup.name}`} subtitle="Bu kompaniya qaysi mahsulotlarni, qaysi narxda va qanday miqdorda olib keladi" width={860}
      footer={<>
        <Btn title="Mahsulot qo'shish" icon="plus" variant="soft" onPress={() => setAdding(true)} />
        {onOrder && <Btn title="Buyurtma berish" icon="cart-arrow-right" variant="success" onPress={onOrder} disabled={!catalog.some((c) => c.active)} />}
      </>}>
      <T w="700">Yetkazish shartlari</T>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 6, alignItems: 'flex-end' }}>
        <Input label="Necha kunda olib keladi" value={String(sup.leadDays ?? 1)} onChangeText={(v) => updSup({ leadDays: Number(v.replace(/\D/g, '')) || 0 })} keyboardType="numeric" style={{ width: 170 }} />
        <Input label="Minimal buyurtma (so'm)" value={sup.minOrder ? String(sup.minOrder) : ''} onChangeText={(v) => updSup({ minOrder: Number(v.replace(/\D/g, '')) || 0 })} keyboardType="numeric" placeholder="0" style={{ width: 190 }} />
        <View style={{ gap: 4 }}>
          <T sub size={12.5}>Yetkazish kunlari (hech biri tanlanmasa — har kuni)</T>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {[1, 2, 3, 4, 5, 6, 0].map((w) => { const on = sup.deliveryDays?.includes(w); return (
              <Pressable key={w} onPress={() => updSup({ deliveryDays: on ? (sup.deliveryDays || []).filter((x) => x !== w) : [...(sup.deliveryDays || []), w] })}
                style={{ paddingHorizontal: 9, height: 34, borderRadius: 8, justifyContent: 'center', borderWidth: 1, borderColor: on ? t.primary2 : t.border, backgroundColor: on ? alpha(t.primary, 0.2) : 'transparent' }}>
                <T size={12} w={on ? '700' : '400'}>{WD[w]}</T>
              </Pressable>); })}
          </View>
        </View>
      </View>
      <T sub size={12} style={{ marginTop: 6 }}>Bugun buyurtma bersangiz, taxminan {fmtDate(expectedDelivery(sup))} kuni keladi.</T>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 8 }}>
        <T w="700" style={{ flex: 1 }}>Mahsulotlar ({catalog.length})</T>
      </View>
      {catalog.length === 0 ? <Empty text="Katalog bo'sh — kompaniya olib keladigan mahsulotlarni qo'shing" icon="package-variant" /> : (
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={{ minWidth: 760 }}>
            <View style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: t.border, gap: 8 }}>
              {[['Mahsulot', 230], ['Bizning narx', 100], ['Kompaniya narxi', 96], ['Marja', 64], ['Min. miqdor', 84], ['Qadoq', 84], ['Faol', 50], ['', 30]].map(([h, w]) => <T key={String(h)} sub size={11.5} w="600" style={{ width: Number(w), textAlign: h === 'Mahsulot' ? 'left' : 'right' }}>{h}</T>)}
            </View>
            {catalog.map((c) => {
              const p = pmap[c.p];
              const m = p && p.sell && c.price ? ((p.sell - c.price) / p.sell) * 100 : null;
              return (
                <View key={c.p} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderColor: alpha(t.border, 0.5), gap: 8, opacity: c.active ? 1 : 0.5 }}>
                  <View style={{ width: 230 }}><T size={13} w="600" numberOfLines={1}>{p ? `${p.icon} ${p.name}` : `(o'chirilgan: ${c.p})`}</T><T sub size={11}>{p?.category} · {p?.unit}</T></View>
                  <T size={12.5} style={{ width: 100, textAlign: 'right' }}>{p ? fmt(p.sell) : '—'}</T>
                  {numIn(c.price, (n) => updItem(c.p, { price: n }), 96)}
                  <T size={12.5} w="700" color={m === null ? t.muted : m < 10 ? t.red : m < 20 ? t.yellow : t.green} style={{ width: 64, textAlign: 'right' }}>{m === null ? '—' : `${m.toFixed(0)}%`}</T>
                  {numIn(c.minQty, (n) => updItem(c.p, { minQty: n }), 84, '1')}
                  {numIn(c.pack, (n) => updItem(c.p, { pack: n }), 84, '1')}
                  <View style={{ width: 50, alignItems: 'flex-end' }}><Toggle value={c.active} onChange={(v) => updItem(c.p, { active: v })} /></View>
                  <Pressable onPress={() => updSup({ catalog: catalog.filter((x) => x.p !== c.p) })} style={{ width: 30, alignItems: 'flex-end' }}><Icon name="close" size={18} color={t.red} /></Pressable>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
      <T sub size={12} style={{ marginTop: 8 }}>Kompaniya narxi — omborga qabul qilinganda xarid narxi shundan olinadi. Qadoq — buyurtma miqdori shunga karrali yaxlitlanadi (masalan, karobkada 12 dona).</T>

      <Sheet visible={adding} onClose={() => { setAdding(false); setNewP(null); }} title="Katalogga qo'shish" width={560}>
        <T sub size={12.5}>Kategoriya bo'yicha hammasini qo'shish:</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          {[...new Set(d.products.map((p) => p.category))].map((c) => <Btn key={c} small title={c} variant="soft" onPress={() => byCat(c)} />)}
        </View>
        <Input value={q} onChangeText={setQ} placeholder="Mahsulot nomi yoki shtrix-kod..." icon="magnify" style={{ marginTop: 12 }} />
        <View style={{ marginTop: 8 }}>
          {notIn.slice(0, 40).map((p) => (
            <Pressable key={p.id} onPress={() => addItem(p)} style={({ hovered }: any) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10, backgroundColor: hovered ? t.card2 : 'transparent' })}>
              <T size={18}>{p.icon}</T>
              <View style={{ flex: 1 }}><T size={13} w="600">{p.name}</T><T sub size={11}>{p.category} · sotuv {fmt(p.sell)} · xarid {fmt(p.buy)}</T></View>
              <Icon name="plus-circle-outline" size={20} color={t.primary2} />
            </Pressable>
          ))}
          {!notIn.length && <T sub size={12.5}>Mos mahsulot topilmadi.</T>}
        </View>
        {!newP ? <Btn small title="Katalogda yo'q yangi mahsulot yaratish" icon="package-variant-plus" variant="ghost" style={{ alignSelf: 'flex-start', marginTop: 10 }} onPress={() => setNewP({ name: q, category: BIZ_CATEGORIES[0], unit: 'dona', sell: '' })} /> : (
          <View style={{ marginTop: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: t.border, gap: 8 }}>
            <T w="700">Yangi mahsulot</T>
            <Input label="Nomi" value={newP.name} onChangeText={(v) => setNewP({ ...newP, name: v })} />
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Select label="Kategoriya" value={newP.category} onChange={(v) => setNewP({ ...newP, category: v })} options={BIZ_CATEGORIES.map((c) => ({ value: c, label: c }))} style={{ flex: 1, minWidth: 160 }} />
              <Select label="O'lchov" value={newP.unit} onChange={(v) => setNewP({ ...newP, unit: v })} options={['dona', 'kg', 'l', 'qadoq', 'quti'].map((c) => ({ value: c, label: c }))} style={{ width: 120 }} />
              <Input label="Sotuv narxi" value={newP.sell} onChangeText={(v) => setNewP({ ...newP, sell: v.replace(/\D/g, '') })} keyboardType="numeric" style={{ width: 140 }} />
            </View>
            <Btn small title="Yaratish va qo'shish" icon="check" onPress={createProduct} style={{ alignSelf: 'flex-start' }} />
          </View>
        )}
      </Sheet>
    </Sheet>
  );
}

// ================= Buyurtma berish =================
export function OrderSheet({ supplierId: initialSup, onClose, onDone }: { supplierId?: string; onClose: () => void; onDone?: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const { d, sales, set, nav } = useMetrics();
  const sups = d.suppliers.filter((s) => s.status !== 'nofaol');
  const [supId, setSupId] = useState(initialSup || sups.find((s) => s.catalog?.length)?.id || sups[0]?.id || '');
  const [store, setStore] = useState(nav.storeId !== 'all' ? nav.storeId : d.stores.find((s) => s.active)?.id || '');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'need' | 'all'>('need');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasApi, setHasApi] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const sup = d.suppliers.find((s) => s.id === supId);
  const agents = (d.agents || []).filter((a) => a.active && a.supplierId === supId);
  const [agentId, setAgentId] = useState('');
  useEffect(() => { setAgentId(agents[0]?.id || ''); }, [supId]);
  useEffect(() => { api<{ apis: { supplierId: string; enabled: boolean }[] }>('/supplier-apis').then((r) => setHasApi(r.apis.some((a) => a.supplierId === supId && a.enabled))).catch(() => setHasApi(false)); }, [supId]);
  const daily = useMemo(() => dailySales(sales), [sales]);
  const avgP = useMemo(() => avgPurchaseQty(d), [d.purchases]);
  const lines = useMemo(() => (supId && store ? orderLines(d, sales, supId, store, { daily, avgP }) : []), [d.suppliers, d.products, supId, store, daily, avgP]);
  // tavsiya etilgan miqdor bilan boshlaymiz
  useEffect(() => { setQty(Object.fromEntries(lines.filter((l) => l.suggested > 0).map((l) => [l.p, String(l.suggested)]))); }, [supId, store, lines.length]);
  const pmap = useMemo(() => Object.fromEntries(d.products.map((p) => [p.id, p])), [d.products]);
  const shown = lines.filter((l) => (filter === 'all' || l.suggested > 0 || Number(qty[l.p]) > 0) && (!q || l.name.toLowerCase().includes(q.toLowerCase())));
  const chosen = lines.filter((l) => Number(qty[l.p]) > 0);
  const total = sumBy(chosen, (l) => Number(qty[l.p]) * (l.pr || 0));
  const minOk = !sup?.minOrder || total >= sup.minOrder;
  const ciOf = (pid: string) => sup?.catalog?.find((c) => c.p === pid);
  const channel = agents.length ? 'agent' : hasApi ? 'api' : 'manual';
  const submit = async () => {
    if (!sup) return;
    if (!chosen.length) return ui.toast('Kamida bitta mahsulot miqdorini kiriting', 'err');
    for (const l of chosen) {
      const ci = ciOf(l.p);
      const n = Number(qty[l.p]);
      if (ci?.minQty && n < ci.minQty) return ui.toast(`"${l.name}": kompaniya kamida ${ci.minQty} ${l.unit} qabul qiladi`, 'err');
    }
    if (!minOk) return ui.toast(`Minimal buyurtma summasi ${som(sup.minOrder || 0)} — yana ${som((sup.minOrder || 0) - total)} qo'shing`, 'err');
    setBusy(true);
    try {
      const items = chosen.map((l) => ({ ...l, suggested: fitToCatalog(Number(qty[l.p]), ciOf(l.p)) }));
      const agent = agents.find((a) => a.id === agentId) || agents[0];
      const o = await placeSupplierOrder(d, sup, agent, items, store, hasApi);
      set((x) => ({ ...x, agentOrders: [o, ...(x.agentOrders || [])] }));
      ui.toast(o.channel === 'manual' ? `Buyurtma saqlandi (${som(total)}). Agent yoki kompaniya tizimi ulanmagan — ${sup.name}ga o'zingiz xabar bering: ${sup.phone}` : `Buyurtma ${o.channel === 'agent' ? `agent ${agent?.name}ga` : 'kompaniya tizimiga'} yuborildi: ${chosen.length} ta mahsulot, ${som(total)}`);
      onDone?.();
      onClose();
    } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(false);
  };
  if (!sups.length) return (
    <Sheet visible onClose={onClose} title="Buyurtma berish" width={520}>
      <Empty text="Avval yetkazib beruvchi qo'shing (Yetkazib beruvchilar bo'limi)" icon="truck-outline" />
      <Btn title="Yetkazib beruvchilar" icon="truck-outline" onPress={() => { onClose(); nav.navigate('suppliers', { action: 'add' }); }} style={{ alignSelf: 'center', marginTop: 10 }} />
    </Sheet>
  );
  return (
    <Sheet visible onClose={onClose} title="Yetkazib beruvchidan buyurtma" subtitle="Kompaniya katalogidan mahsulot va miqdorni tanlang" width={920}
      footer={<>
        <View style={{ flex: 1 }}>
          <T w="800" size={16}>{som(total)}</T>
          <T sub size={12} color={minOk ? undefined : t.red}>{chosen.length} ta mahsulot{sup?.minOrder ? ` · minimal ${som(sup.minOrder)}` : ''}{sup ? ` · taxminan ${fmtDate(expectedDelivery(sup))} keladi` : ''}</T>
        </View>
        <Btn title="Bekor qilish" variant="ghost" onPress={onClose} />
        <Btn title={channel === 'agent' ? 'Agentga yuborish' : channel === 'api' ? 'Kompaniya tizimiga yuborish' : 'Buyurtmani saqlash'} icon="send" variant="success" onPress={submit} loading={busy} disabled={!chosen.length} />
      </>}>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Select label="Yetkazib beruvchi" value={supId} onChange={setSupId} options={sups.map((s) => ({ value: s.id, label: `${s.name}${s.catalog?.length ? ` (${s.catalog.length})` : ' — katalog bo\'sh'}` }))} style={{ flex: 2, minWidth: 220 }} />
        {d.stores.filter((s) => s.active).length > 1 && <Select label="Qaysi filialga" value={store} onChange={setStore} options={d.stores.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))} style={{ flex: 1, minWidth: 180 }} />}
        {agents.length > 1 && <Select label="Agent" value={agentId} onChange={setAgentId} options={agents.map((a) => ({ value: a.id, label: a.name }))} style={{ flex: 1, minWidth: 160 }} />}
      </View>
      {sup && (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
          <Badge text={channel === 'agent' ? `Agent: ${(agents.find((a) => a.id === agentId) || agents[0])?.name}${hasApi ? ' + kompaniya API' : ''}` : channel === 'api' ? 'Kompaniya tizimi (API)' : "Agent va API yo'q — qo'lda"} color={channel === 'manual' ? t.yellow : t.green} icon={channel === 'manual' ? 'phone-outline' : 'send-check-outline'} />
          <Badge text={`${sup.leadDays ?? 1} kunda · ${sup.deliveryDays?.length ? sup.deliveryDays.sort().map((w) => WD[w]).join(', ') : 'har kuni'}`} color={t.blue} icon="truck-fast-outline" />
          <Pressable onPress={() => setCatalogOpen(true)}><Badge text="Katalogni tahrirlash" color={t.primary2} icon="pencil-outline" /></Pressable>
        </View>
      )}
      {!sup?.catalog?.length ? (
        <View style={{ alignItems: 'center', padding: 20, gap: 8 }}>
          <Empty text="Bu yetkazib beruvchining katalogi bo'sh — u nima olib kelishini kiriting" icon="package-variant" />
          <Btn title="Katalogni to'ldirish" icon="plus" onPress={() => setCatalogOpen(true)} />
        </View>
      ) : <>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <Pills value={filter} onChange={(k) => setFilter(k as any)} items={[{ key: 'need', label: `Kerakli (${lines.filter((l) => l.suggested > 0).length})` }, { key: 'all', label: `Butun katalog (${lines.length})` }]} />
          <Input value={q} onChangeText={setQ} placeholder="Qidirish..." icon="magnify" style={{ flex: 1, minWidth: 160 }} />
          <Btn small title="Tavsiyani qo'llash" icon="auto-fix" variant="soft" onPress={() => setQty(Object.fromEntries(lines.filter((l) => l.suggested > 0).map((l) => [l.p, String(l.suggested)])))} />
          <Btn small title="Tozalash" icon="close" variant="ghost" onPress={() => setQty({})} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator style={{ marginTop: 8 }}>
          <View style={{ minWidth: 820 }}>
            <View style={{ flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderColor: t.border, gap: 8 }}>
              {[['Mahsulot', 230], ['Qoldiq', 80], ['Kunlik sotuv', 80], ['Tavsiya', 80], ['Narx', 90], ['Qadoq / min', 90], ['Miqdor', 100], ['Summa', 100]].map(([h, w]) => <T key={String(h)} sub size={11.5} w="600" style={{ width: Number(w), textAlign: h === 'Mahsulot' ? 'left' : 'right' }}>{h}</T>)}
            </View>
            {shown.length === 0 && <Empty text={filter === 'need' ? "Hozir buyurtma kerak bo'lgan mahsulot yo'q — \"Butun katalog\"ni tanlang" : 'Topilmadi'} />}
            {shown.map((l) => {
              const ci = ciOf(l.p);
              const n = Number(qty[l.p]) || 0;
              const bad = n > 0 && ((ci?.minQty && n < ci.minQty) || (ci?.pack && ci.pack > 1 && Math.abs(n / ci.pack - Math.round(n / ci.pack)) > 1e-6));
              const p = pmap[l.p];
              return (
                <View key={l.p} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderColor: alpha(t.border, 0.5), gap: 8, backgroundColor: n > 0 ? alpha(t.green, 0.06) : 'transparent' }}>
                  <View style={{ width: 230 }}><T size={13} w="600" numberOfLines={1}>{p?.icon} {l.name}</T><T sub size={11}>{l.stock <= 0 ? 'tugagan' : l.suggested > 0 ? 'kam qolgan' : 'yetarli'}{p && l.avgDaily > 0 ? ` · ${Math.round(stockOf(p, store) / l.avgDaily)} kunga yetadi` : ''}</T></View>
                  <T size={12.5} w="600" color={l.stock <= 0 ? t.red : l.suggested > 0 ? t.yellow : undefined} style={{ width: 80, textAlign: 'right' }}>{fmt(l.stock)} {l.unit}</T>
                  <T size={12.5} style={{ width: 80, textAlign: 'right' }}>{l.avgDaily}</T>
                  <Pressable onPress={() => l.suggested && setQty({ ...qty, [l.p]: String(l.suggested) })} style={{ width: 80 }}><T size={12.5} w="700" color={t.primary2} style={{ textAlign: 'right' }}>{l.suggested ? fmt(l.suggested) : '—'}</T></Pressable>
                  <T size={12.5} style={{ width: 90, textAlign: 'right' }}>{fmt(l.pr || 0)}</T>
                  <T size={12} sub style={{ width: 90, textAlign: 'right' }}>{ci?.pack && ci.pack > 1 ? `×${ci.pack}` : '—'}{ci?.minQty && ci.minQty > 1 ? ` / ${ci.minQty}` : ''}</T>
                  <View style={{ width: 100, alignItems: 'flex-end' }}>
                    <TextInput value={qty[l.p] || ''} onChangeText={(v) => setQty({ ...qty, [l.p]: v.replace(/[^\d.]/g, '') })} onBlur={() => { if (n > 0) setQty((x) => ({ ...x, [l.p]: String(fitToCatalog(n, ci)) })); }} keyboardType="numeric" placeholder="0" placeholderTextColor={t.muted}
                      style={[{ width: 92, color: t.text, borderWidth: 1, borderColor: bad ? t.red : n > 0 ? t.green : t.border, borderRadius: 8, paddingHorizontal: 8, height: 34, textAlign: 'right', fontWeight: '700' }, mono]} />
                  </View>
                  <T size={12.5} w="700" style={{ width: 100, textAlign: 'right' }}>{n ? fmt(n * (l.pr || 0)) : '—'}</T>
                </View>
              );
            })}
          </View>
        </ScrollView>
        <T sub size={12} style={{ marginTop: 8 }}>Tavsiya = o'rtacha kunlik sotuv × {d.settings.agentCoverDays || 14} kunlik zaxira + minimal qoldiq − hozirgi qoldiq, kompaniyaning minimal miqdori va qadog'iga yaxlitlangan. Miqdor maydonidan chiqqanda qadoqqa yaxlitlanadi.</T>
      </>}
      {catalogOpen && sup && <CatalogSheet supplierId={sup.id} onClose={() => setCatalogOpen(false)} />}
    </Sheet>
  );
}
