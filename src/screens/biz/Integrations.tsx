// Integratsiyalar: do'konda ishlab turgan kassa/hisob tizimlaridan ma'lumot olish (1C, SQL baza, webhook, Excel/CSV)
// va tashqi AI/tizimlar uchun API va MCP.
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, Empty, Grid, Icon, IconBox, Input, KV, PageHeader, Pills, Screen, Select, Sheet, T, Tip, Toggle, useUI } from '../../components/ui';
import { api, errMsg, getApiBase } from '../../api';
import { copyText, fmt, fmtDate, fmtTime } from '../../utils';
import { useMetrics } from './metrics';
import { useSales } from '../../sales';

type IType = 'rest' | 'webhook' | 'csv' | '1c' | 'sql';
const isPull = (t: IType) => t === '1c' || t === 'sql' || t === 'rest';
type Integ = { id: string; type: IType; name: string; storeId: string | null; interval: number; enabled: boolean; status: string; lastSync: number | null; lastError: string | null; stats: any; createdAt: number; keyPrefix?: string; config: Record<string, any> };
type Log = { t: number; level: string; message: string };

const TYPE_META: Record<IType, { title: string; icon: string; color: string; desc: string; how: string }> = {
  rest: { title: 'Kassa dasturi API (universal)', icon: 'cloud-sync-outline', color: '#EC4899', desc: "Zimzim va API'si bor istalgan kassa dasturi: hujjatiga ko'ra manzil, kalit, sahifalash va maydonlarni moslashtirasiz — kod yozish shart emas.", how: "Kassa dasturi ishlab chiquvchisidan API hujjati va kalitini oling. \"Ulanishni tekshirish\" javobdagi haqiqiy maydon nomlarini ko'rsatadi." },
  '1c': { title: '1C:Enterprise', icon: 'database-sync-outline', color: '#F59E0B', desc: "1C bazasidan (Розница, УТ, Бухгалтерия) OData orqali davriy o'qish: mahsulotlar, cheklar, qaytarishlar.", how: "1C'da: Administrirovaniye → OData interfeysini sozlash → kerakli spravochnik va hujjatlarni nashr qiling." },
  sql: { title: 'SQL baza', icon: 'database-outline', color: '#3B82F6', desc: "Kassa dasturining bazasiga faqat o'qish huquqi bilan ulanish: PostgreSQL, MySQL, MS SQL yoki SQLite.", how: "Bazada faqat SELECT huquqli alohida foydalanuvchi yarating. So'rovlar standart ustun nomlarini qaytarishi kerak." },
  webhook: { title: 'Webhook / REST API', icon: 'webhook', color: '#22C55E', desc: "Tashqi tizim har bir chekni HISOBON'ga o'zi yuboradi (real vaqtda). API kalit bilan himoyalangan.", how: "Kassa dasturi ishlab chiquvchisiga URL, API kalit va JSON namunani bering." },
  csv: { title: 'Excel / CSV', icon: 'file-delimited-outline', color: '#8B5CF6', desc: "Deyarli har qanday kassa dasturidan eksport qilingan faylni import qilish: ustunlar avtomatik moslashtiriladi.", how: 'Excel faylni "CSV (vergul yoki nuqtali vergul bilan)" formatida saqlang.' },
};
const STATUS: Record<string, { label: string; color: string }> = { ok: { label: 'Ishlayapti', color: '#22C55E' }, error: { label: 'Xato', color: '#EF4444' }, syncing: { label: 'Sinxronlanmoqda', color: '#3B82F6' }, new: { label: 'Yangi', color: '#94A3B8' } };

const SQL_TEMPLATES = {
  salesQuery: "SELECT c.id AS receipt_id, c.created_at AS sold_at, c.store_code AS store, c.number AS receipt_no,\n       c.payment_type AS payment, c.is_return, l.product_code, l.barcode, l.product_name, l.qty, l.price\nFROM checks c JOIN check_lines l ON l.check_id = c.id\nWHERE c.created_at >= :since",
  productsQuery: 'SELECT code AS product_code, barcode, name AS product_name, category, price, cost FROM products',
  stockQuery: 'SELECT product_code, store_code AS store, qty FROM stock',
};

export function Integrations() {
  const t = useTheme();
  const ui = useUI();
  const { d, nav } = useMetrics();
  const { reload } = useSales();
  const [tab, setTab] = useState<string>(nav.params.tab || 'list');
  const [list, setList] = useState<Integ[]>([]);
  const [defaults, setDefaults] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [pickType, setPickType] = useState(false);
  const [edit, setEdit] = useState<{ type: IType; it?: Integ } | null>(null);
  const [newKey, setNewKey] = useState<{ it: Integ; key: string } | null>(null);
  const [logsFor, setLogsFor] = useState<Integ | null>(null);
  const [testRes, setTestRes] = useState<any>(null);
  const [csvFor, setCsvFor] = useState<Integ | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => nav.clearParams(), []);

  const load = async () => {
    try { const r = await api<{ integrations: Integ[]; defaults: any }>('/integrations'); setList(r.integrations); setDefaults(r.defaults || {}); } catch (e) { ui.toast(errMsg(e), 'err'); }
    setLoading(false);
  };
  useEffect(() => { load(); const iv = setInterval(load, 20000); return () => clearInterval(iv); }, []);
  const storeName = (id: string | null) => d.stores.find((s) => s.id === id)?.name || '—';

  const sync = async (it: Integ) => {
    setBusy(it.id);
    try { const r = await api<{ stats: any }>('/integrations/sync', { body: { id: it.id } }); ui.toast(`Sinxronlandi: ${r.stats.sales} chek, ${r.stats.products} mahsulot, ${r.stats.stock} qoldiq`); reload(); }
    catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(null); load();
  };
  const test = async (it: Integ) => {
    setBusy('t' + it.id);
    try { setTestRes(await api('/integrations/test', { body: { id: it.id } })); } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(null);
  };
  const remove = (it: Integ) => ui.confirm(`"${it.name}" integratsiyasini o'chirasizmi? Import qilingan savdolar saqlanib qoladi.`, async () => {
    try { await api('/integrations/delete', { body: { id: it.id } }); ui.toast("O'chirildi"); load(); } catch (e) { ui.toast(errMsg(e), 'err'); }
  }, { danger: true, yes: "O'chirish" });
  const toggle = async (it: Integ, v: boolean) => { try { await api('/integrations/update', { body: { id: it.id, enabled: v } }); load(); } catch (e) { ui.toast(errMsg(e), 'err'); } };

  return (
    <Screen>
      <PageHeader icon="api" title="Integratsiyalar" subtitle="Do'koningizda ishlab turgan kassa va hisob tizimlaridan ma'lumotlarni avtomatik oling — yangi kassa sotib olish shart emas."
        actions={<>
          <Btn title="Yangi integratsiya" icon="plus" onPress={() => setPickType(true)} />
          <Btn title="Yangilash" icon="refresh" variant="ghost" onPress={() => { load(); reload(); }} />
        </>} />
      <Pills value={tab} onChange={setTab} items={[{ key: 'list', label: `Ulanishlar (${list.length})` }, { key: 'api', label: 'API va MCP' }, { key: 'schema', label: "Ma'lumot formati" }]} />

      {tab === 'list' && (loading ? <T sub>Yuklanmoqda...</T> : list.length === 0 ? (
        <Card>
          <View style={{ alignItems: 'center', gap: 10, padding: 18 }}>
            <IconBox icon="api" color={t.primary} size={60} />
            <T w="800" size={17}>Hali integratsiya yo'q</T>
            <T sub center>Mavjud tizimingizni tanlang: 1C, kassa dasturining SQL bazasi, webhook yoki Excel/CSV fayl. Ma'lumotlar kelgach, AI tahlil va hisobotlar avtomatik ularni ham hisobga oladi.</T>
            <Btn title="Integratsiya qo'shish" icon="plus" onPress={() => setPickType(true)} />
          </View>
        </Card>
      ) : (
        <Grid min={320}>
          {list.map((it) => {
            const m = TYPE_META[it.type], st = STATUS[it.status] || STATUS.new;
            return (
              <Card key={it.id}>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <IconBox icon={m.icon} color={m.color} size={44} />
                  <View style={{ flex: 1, minWidth: 0 }}><T w="800" size={15} numberOfLines={1}>{it.name}</T><T sub size={12}>{m.title} · {storeName(it.storeId)}</T></View>
                  <Toggle value={it.enabled} onChange={(v) => toggle(it, v)} />
                </View>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                  <Badge text={it.enabled ? st.label : "O'chirilgan"} color={it.enabled ? st.color : t.muted} />
                  {isPull(it.type) && <Badge text={`Har ${it.interval} daqiqada`} color={t.blue} icon="timer-outline" />}
                  {it.keyPrefix && <Badge text={`Kalit: ${it.keyPrefix}…`} color={t.primary2} icon="key-outline" />}
                </View>
                <View style={{ marginTop: 8, gap: 2 }}>
                  <T sub size={12.5}>Oxirgi ma'lumot: {it.lastSync ? `${fmtDate(it.lastSync)} ${fmtTime(it.lastSync)}` : 'hali kelmagan'}</T>
                  {it.stats && <T size={12.5}>{fmt(it.stats.sales || 0)} chek · {fmt(it.stats.products || 0)} mahsulot · {fmt(it.stats.stock || 0)} qoldiq{it.stats.productsCreated ? ` · ${it.stats.productsCreated} yangi mahsulot` : ''}{it.stats.skipped ? ` · ${it.stats.skipped} o'tkazildi` : ''}</T>}
                  {it.lastError && <T size={12.5} color={t.red}>{it.lastError}</T>}
                </View>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
                  {isPull(it.type) && <Btn small title="Sinxronlash" icon="sync" onPress={() => sync(it)} loading={busy === it.id} />}
                  {isPull(it.type) && <Btn small title="Tekshirish" icon="lan-connect" variant="soft" onPress={() => test(it)} loading={busy === 't' + it.id} />}
                  {it.type === 'csv' && <Btn small title="Fayl import" icon="upload" onPress={() => setCsvFor(it)} />}
                  {it.type === 'webhook' && <Btn small title="Yangi kalit" icon="key-change" variant="soft" onPress={() => ui.confirm("Eski kalit darhol ishlamay qoladi. Davom etasizmi?", async () => { try { const r = await api<{ apiKey: string }>('/integrations/rotate-key', { body: { id: it.id } }); setNewKey({ it, key: r.apiKey }); load(); } catch (e) { ui.toast(errMsg(e), 'err'); } })} />}
                  <Btn small title="Sozlash" icon="cog-outline" variant="ghost" onPress={() => setEdit({ type: it.type, it })} />
                  <Btn small title="Jurnal" icon="text-box-outline" variant="ghost" onPress={() => setLogsFor(it)} />
                  <Btn small icon="delete-outline" variant="ghost" color={t.red} onPress={() => remove(it)} />
                </View>
              </Card>
            );
          })}
        </Grid>
      ))}
      {tab === 'list' && <Tip title="Qanday ishlaydi?" icon="information-outline" text="Integratsiyadan kelgan cheklar savdolar jadvaliga yoziladi (takrorlanmaydi), yangi mahsulotlar va qoldiqlar katalogga avtomatik qo'shiladi. AI tahlil → Ma'lumot sifati bo'limida noma'lum mahsulotlar, kelmay qolgan kunlar va boshqa muammolar ko'rsatiladi." />}

      {tab === 'api' && <ApiMcp />}
      {tab === 'schema' && <SchemaDoc />}

      <Sheet visible={pickType} onClose={() => setPickType(false)} title="Qaysi tizimdan ma'lumot olamiz?" width={620}>
        {(Object.keys(TYPE_META) as IType[]).map((k) => (
          <Pressable key={k} onPress={() => { setPickType(false); setEdit({ type: k }); }} style={({ hovered }: any) => ({ flexDirection: 'row', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: hovered ? TYPE_META[k].color : t.border, marginBottom: 10, alignItems: 'center' })}>
            <IconBox icon={TYPE_META[k].icon} color={TYPE_META[k].color} size={46} />
            <View style={{ flex: 1 }}><T w="800">{TYPE_META[k].title}</T><T sub size={12.5}>{TYPE_META[k].desc}</T></View>
            <Icon name="chevron-right" size={20} color={t.sub} />
          </Pressable>
        ))}
      </Sheet>
      {edit && <EditSheet type={edit.type} it={edit.it} defaults={defaults} onClose={() => setEdit(null)} onSaved={(it, key) => { setEdit(null); load(); if (key) setNewKey({ it, key }); else if (it.type === 'csv' && !edit.it) setCsvFor(it); }} onTest={setTestRes} />}
      {newKey && <KeySheet it={newKey.it} apiKey={newKey.key} onClose={() => setNewKey(null)} />}
      {logsFor && <LogsSheet it={logsFor} onClose={() => setLogsFor(null)} />}
      {csvFor && <CsvWizard it={csvFor} onClose={() => setCsvFor(null)} onDone={() => { setCsvFor(null); load(); reload(); }} />}
      <Sheet visible={!!testRes} onClose={() => setTestRes(null)} title="Ulanish tekshiruvi" subtitle={testRes?.message} width={720}>
        {testRes && <>
          {testRes.fields && <>
            <T w="700" style={{ marginBottom: 4 }}>Topilgan maydonlar (moslashtirish uchun)</T>
            {Object.entries(testRes.fields).map(([k, v]: any) => <T key={k} size={12.5} sub>{k}: {v.join(', ') || '—'}</T>)}
          </>}
          <T w="700" style={{ marginTop: 10, marginBottom: 4 }}>Namunaviy ma'lumot</T>
          <View style={{ padding: 10, borderRadius: 10, backgroundColor: t.dark ? '#0B0A20' : '#F5F3FF' }}>
            <T size={11.5} style={{ fontFamily: Platform.OS === 'web' ? 'monospace' : undefined }}>{JSON.stringify(testRes.samples, null, 2).slice(0, 6000)}</T>
          </View>
        </>}
      </Sheet>
    </Screen>
  );
}

function EditSheet({ type, it, defaults, onClose, onSaved, onTest }: { type: IType; it?: Integ; defaults: any; onClose: () => void; onSaved: (it: Integ, key?: string) => void; onTest: (r: any) => void }) {
  const t = useTheme();
  const ui = useUI();
  const { d } = useMetrics();
  const m = TYPE_META[type];
  const base = type === '1c' ? { initialDays: '90', ...(defaults['1c'] || {}) } : type === 'sql' ? { dialect: 'postgres', initialDays: '90', ...SQL_TEMPLATES } : type === 'rest' ? { authType: 'bearer', dateFormat: 'iso', pageMode: 'none', pageSize: '100', startPage: '1', initialDays: '90' } : {};
  const [name, setName] = useState(it?.name || m.title);
  const [store, setStore] = useState(it?.storeId || d.stores[0]?.id || '');
  const [interval, setInterval_] = useState(String(it?.interval || 15));
  const [cfg, setCfg] = useState<Record<string, any>>({ ...base, ...(it?.config || {}) });
  const [adv, setAdv] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const c = (k: string) => String(cfg[k] ?? '');
  const sc = (k: string) => (v: string) => setCfg({ ...cfg, [k]: v });
  const payload = () => ({ type, name, storeId: store, interval: Number(interval) || 15, config: cfg });
  const save = async () => {
    setBusy('save');
    try {
      if (it) { const r = await api<{ integration: Integ }>('/integrations/update', { body: { id: it.id, ...payload() } }); ui.toast('Saqlandi'); onSaved(r.integration); }
      else { const r = await api<{ integration: Integ; apiKey?: string }>('/integrations', { body: payload() }); ui.toast('Integratsiya yaratildi'); onSaved(r.integration, r.apiKey || undefined); }
    } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(null);
  };
  const test = async () => {
    setBusy('test');
    try { onTest(await api('/integrations/test', { body: it ? { id: it.id, config: cfg } : { type, config: cfg } })); } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(null);
  };
  const mono = Platform.OS === 'web' ? ({ fontFamily: 'monospace', fontSize: 12 } as any) : undefined;
  return (
    <Sheet visible onClose={onClose} title={`${it ? 'Sozlash' : 'Yangi'}: ${m.title}`} subtitle={m.how} width={720}
      footer={<>
        {isPull(type) && <Btn title="Ulanishni tekshirish" icon="lan-connect" variant="soft" onPress={test} loading={busy === 'test'} />}
        <Btn title="Saqlash" icon="check" onPress={save} loading={busy === 'save'} />
      </>}>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Input label="Nomi" value={name} onChangeText={setName} style={{ flex: 1, minWidth: 200 }} />
        <Select label="Filial (standart)" value={store} onChange={setStore} options={d.stores.map((s) => ({ value: s.id, label: s.name }))} style={{ flex: 1, minWidth: 200 }} />
      </View>
      {type === '1c' && <>
        <Input label="OData manzili" value={c('url')} onChangeText={sc('url')} placeholder="http://server/baza/odata/standard.odata" icon="link-variant" style={{ marginTop: 10 }} />
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
          <Input label="1C foydalanuvchi" value={c('user')} onChangeText={sc('user')} style={{ flex: 1, minWidth: 160 }} />
          <Input label="Parol" value={c('password')} onChangeText={sc('password')} secure style={{ flex: 1, minWidth: 160 }} />
          <Input label="Necha kunlik tarix" value={c('initialDays')} onChangeText={sc('initialDays')} keyboardType="numeric" style={{ width: 150 }} />
          <Input label="Interval (daqiqa)" value={interval} onChangeText={setInterval_} keyboardType="numeric" style={{ width: 150 }} />
        </View>
        <Pressable onPress={() => setAdv(!adv)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}><Icon name={adv ? 'chevron-up' : 'chevron-down'} size={18} color={t.primary2} /><T color={t.primary2} w="600">Obyekt va maydonlarni moslashtirish</T></Pressable>
        {adv && <>
          <T sub size={12} style={{ marginTop: 6 }}>Standart qiymatlar 1C:Розница uchun. Konfiguratsiyangizda nomlar boshqacha bo'lsa, "Ulanishni tekshirish" orqali haqiqiy maydon nomlarini ko'rib, shu yerga yozing.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {[['productsEntity', 'Mahsulotlar obyekti'], ['pId', 'Mahsulot ID'], ['pName', 'Mahsulot nomi'], ['pBarcode', 'Shtrix-kod maydoni'], ['salesEntity', 'Chek hujjati'], ['sReturnEntity', 'Qaytarish hujjati'], ['sId', 'Chek ID'], ['sDate', 'Sana'], ['sNo', 'Raqam'], ['sTotal', 'Summa'], ['sStore', 'Filial maydoni'], ['lines', 'Tovarlar jadvali'], ['lProduct', 'Qator: mahsulot'], ['lQty', 'Qator: miqdor'], ['lPrice', 'Qator: narx'], ['lSum', 'Qator: summa'], ['postedFilter', "Qo'shimcha filtr"]].map(([k, l]) => (
              <Input key={k} label={l} value={c(k)} onChangeText={sc(k)} style={{ flexBasis: 200, flexGrow: 1 }} />
            ))}
          </View>
        </>}
      </>}
      {type === 'sql' && <>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
          <Select label="Baza turi" value={c('dialect')} onChange={sc('dialect')} options={[{ value: 'postgres', label: 'PostgreSQL' }, { value: 'mysql', label: 'MySQL / MariaDB' }, { value: 'mssql', label: 'MS SQL Server' }, { value: 'sqlite', label: 'SQLite (fayl)' }]} style={{ flex: 1, minWidth: 180 }} />
          <Input label="Interval (daqiqa)" value={interval} onChangeText={setInterval_} keyboardType="numeric" style={{ width: 150 }} />
          <Input label="Necha kunlik tarix" value={c('initialDays')} onChangeText={sc('initialDays')} keyboardType="numeric" style={{ width: 150 }} />
        </View>
        {c('dialect') === 'sqlite' ? <Input label="Fayl yo'li (server kompyuterida)" value={c('file')} onChangeText={sc('file')} placeholder="C:/kassa/data.db" style={{ marginTop: 10 }} /> : (
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
            <Input label="Server (host)" value={c('host')} onChangeText={sc('host')} placeholder="192.168.1.10" style={{ flex: 2, minWidth: 180 }} />
            <Input label="Port" value={c('port')} onChangeText={sc('port')} keyboardType="numeric" placeholder={c('dialect') === 'mysql' ? '3306' : c('dialect') === 'mssql' ? '1433' : '5432'} style={{ width: 110 }} />
            <Input label="Baza nomi" value={c('database')} onChangeText={sc('database')} style={{ flex: 1, minWidth: 150 }} />
            <Input label="Foydalanuvchi (faqat o'qish)" value={c('user')} onChangeText={sc('user')} style={{ flex: 1, minWidth: 150 }} />
            <Input label="Parol" value={c('password')} onChangeText={sc('password')} secure style={{ flex: 1, minWidth: 150 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 22 }}><Toggle value={!!cfg.ssl} onChange={(v) => setCfg({ ...cfg, ssl: v })} /><T size={13}>SSL</T></View>
          </View>
        )}
        <T sub size={12} style={{ marginTop: 12 }}>Har bir so'rov faqat SELECT bo'lishi kerak. :since — oxirgi sinxronlash vaqti (yangi cheklarni olish uchun). Savdo so'rovi har bir chek qatorini qaytaradi: receipt_id, sold_at, store, receipt_no, payment, is_return, product_code, barcode, product_name, qty, price.</T>
        {[['salesQuery', "Savdolar so'rovi (majburiy)"], ['productsQuery', "Mahsulotlar so'rovi"], ['stockQuery', "Qoldiq so'rovi"]].map(([k, l]) => (
          <Input key={k} label={l} value={c(k)} onChangeText={sc(k)} multiline style={[{ marginTop: 10 }, mono]} />
        ))}
      </>}
      {type === 'rest' && <>
        <Input label="API asosiy manzili" value={c('baseUrl')} onChangeText={sc('baseUrl')} placeholder="https://api.kassa-dasturi.uz" icon="link-variant" style={{ marginTop: 10 }} />
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
          <Select label="Avtorizatsiya" value={c('authType')} onChange={sc('authType')} options={[{ value: 'bearer', label: 'Bearer token' }, { value: 'header', label: 'Sarlavhada kalit' }, { value: 'query', label: 'URL parametrida kalit' }, { value: 'basic', label: 'Login / parol (Basic)' }, { value: 'none', label: "Yo'q" }]} style={{ flex: 1, minWidth: 180 }} />
          {(c('authType') === 'header' || c('authType') === 'query') && <Input label="Kalit nomi" value={c('authName')} onChangeText={sc('authName')} placeholder={c('authType') === 'header' ? 'X-Api-Key' : 'api_key'} style={{ flex: 1, minWidth: 140 }} />}
          {c('authType') === 'basic' && <Input label="Login" value={c('user')} onChangeText={sc('user')} style={{ flex: 1, minWidth: 140 }} />}
          {c('authType') !== 'none' && <Input label={c('authType') === 'basic' ? 'Parol' : 'Token / kalit'} value={c('password')} onChangeText={sc('password')} secure style={{ flex: 1, minWidth: 180 }} />}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
          <Select label="Sana formati ({since})" value={c('dateFormat')} onChange={sc('dateFormat')} options={[{ value: 'iso', label: 'ISO 8601' }, { value: 'datetime', label: 'YYYY-MM-DD HH:mm:ss' }, { value: 'date', label: 'YYYY-MM-DD' }, { value: 'unix', label: 'Unix (sekund)' }, { value: 'unixms', label: 'Unix (ms)' }]} style={{ flex: 1, minWidth: 160 }} />
          <Select label="Sahifalash" value={c('pageMode')} onChange={sc('pageMode')} options={[{ value: 'none', label: "Yo'q (bitta so'rov)" }, { value: 'page', label: 'Sahifa raqami' }, { value: 'offset', label: 'Offset / limit' }, { value: 'cursor', label: 'Cursor' }]} style={{ flex: 1, minWidth: 160 }} />
          {c('pageMode') !== 'none' && <Input label="Parametr nomi" value={c('pageParam')} onChangeText={sc('pageParam')} placeholder={c('pageMode') === 'cursor' ? 'cursor' : c('pageMode') === 'offset' ? 'offset' : 'page'} style={{ width: 130 }} />}
          {(c('pageMode') === 'page' || c('pageMode') === 'offset') && <Input label="Hajm parametri" value={c('sizeParam')} onChangeText={sc('sizeParam')} placeholder="limit" style={{ width: 130 }} />}
          {c('pageMode') !== 'none' && c('pageMode') !== 'cursor' && <Input label="Sahifa hajmi" value={c('pageSize')} onChangeText={sc('pageSize')} keyboardType="numeric" style={{ width: 110 }} />}
          {c('pageMode') === 'cursor' && <Input label="Keyingi cursor yo'li" value={c('cursorPath')} onChangeText={sc('cursorPath')} placeholder="meta.next" style={{ width: 160 }} />}
          <Input label="Interval (daqiqa)" value={interval} onChangeText={setInterval_} keyboardType="numeric" style={{ width: 130 }} />
          <Input label="Necha kunlik tarix" value={c('initialDays')} onChangeText={sc('initialDays')} keyboardType="numeric" style={{ width: 130 }} />
        </View>
        <T sub size={12} style={{ marginTop: 12 }}>Manzillarda o'zgaruvchilar: {'{since}'} (oxirgi sinxronlash), {'{until}'}, {'{page}'}, {'{offset}'}, {'{limit}'}, {'{cursor}'}. Maydon yo'llari nuqta bilan: masalan data.items, client.phone. Har bir qiymatni "Ulanishni tekshirish" ko'rsatgan haqiqiy nomlar bo'yicha yozing.</T>
        {([
          ['Savdolar (cheklar)', [['salesPath', "Manzil", '/v1/receipts?from={since}'], ['salesItems', "Javobdagi ro'yxat", 'data.items'], ['sId', 'Chek ID', 'id'], ['sDate', 'Sana', 'created_at'], ['sNo', 'Chek raqami', 'number'], ['sTotal', 'Jami summa', 'total'], ['sStore', 'Filial', 'store'], ['sPayment', "To'lov turi", 'payment_type'], ['sReturn', 'Qaytarishmi', 'is_return'], ['sDiscount', 'Chegirma', 'discount'], ['sCashier', 'Kassir', 'cashier'], ['sLines', 'Tovarlar ro\'yxati', 'items'], ['lCode', 'Qator: mahsulot kodi', 'sku'], ['lBarcode', 'Qator: shtrix-kod', 'barcode'], ['lName', 'Qator: nomi', 'name'], ['lQty', 'Qator: miqdor', 'qty'], ['lPrice', 'Qator: narx', 'price'], ['lSum', 'Qator: summa', 'sum']]],
          ['Mahsulotlar (ixtiyoriy)', [['productsPath', 'Manzil', '/v1/products'], ['productsItems', "Javobdagi ro'yxat", 'data'], ['pCode', 'Kod', 'sku'], ['pBarcode', 'Shtrix-kod', 'barcode'], ['pName', 'Nomi', 'name'], ['pCategory', 'Kategoriya', 'category'], ['pPrice', 'Sotuv narxi', 'price'], ['pCost', 'Xarid narxi', 'cost'], ['pStock', 'Qoldiq', 'stock'], ['pStore', 'Filial', 'store']]],
          ['Qoldiqlar (ixtiyoriy)', [['stockPath', 'Manzil', '/v1/stock'], ['stockItems', "Javobdagi ro'yxat", 'data'], ['kCode', 'Mahsulot kodi', 'sku'], ['kBarcode', 'Shtrix-kod', 'barcode'], ['kStore', 'Filial', 'store'], ['kQty', 'Qoldiq', 'qty']]],
        ] as [string, [string, string, string][]][]).map(([title, fields]) => (
          <View key={title} style={{ marginTop: 12 }}>
            <T w="700">{title}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
              {fields.map(([k, l, ph]) => <Input key={k} label={l} value={c(k)} onChangeText={sc(k)} placeholder={ph} style={{ flexBasis: k.endsWith('Path') ? '100%' : 190, flexGrow: 1 }} />)}
            </View>
          </View>
        ))}
        <Input label="Qo'shimcha sarlavhalar (JSON, ixtiyoriy)" value={c('extraHeaders')} onChangeText={sc('extraHeaders')} placeholder='{"X-Shop-Id": "123"}' style={{ marginTop: 10 }} />
      </>}
      {type === 'webhook' && <T sub size={13} style={{ marginTop: 12 }}>Saqlangandan keyin API kalit va manzil beriladi. Kalit faqat bir marta ko'rsatiladi — uni xavfsiz joyga saqlang.</T>}
      {type === 'csv' && <T sub size={13} style={{ marginTop: 12 }}>Saqlangandan keyin faylni tanlab, ustunlarni moslashtirasiz. Bir xil chek qayta import qilinsa takrorlanmaydi.</T>}
    </Sheet>
  );
}

function KeySheet({ it, apiKey, onClose }: { it: Integ; apiKey: string; onClose: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const url = `${getApiBase()}/api/ingest`;
  const curl = `curl -X POST ${url} \\\n  -H "Content-Type: application/json" \\\n  -H "X-Api-Key: ${apiKey}" \\\n  -d '{"sales":[{"id":"CHK-1001","date":"2026-12-02 14:30","store":"${it.storeId || 's1'}","payment":"card","items":[{"barcode":"4780012345679","name":"Coca-Cola 1.5 l","qty":2,"price":14000}]}]}'`;
  return (
    <Sheet visible onClose={onClose} title="Webhook API kaliti" subtitle="Kalit faqat hozir ko'rsatiladi — nusxalab, xavfsiz joyga saqlang" width={680} footer={<Btn title="Saqladim" icon="check" onPress={onClose} />}>
      <KV icon="link-variant" k="Manzil (POST)" v={url} />
      <View style={{ padding: 12, borderRadius: 12, backgroundColor: alpha(t.green, 0.12), marginVertical: 8, gap: 6 }}>
        <T size={12} sub>X-Api-Key</T>
        <T w="800" size={14} style={{ fontFamily: Platform.OS === 'web' ? 'monospace' : undefined }}>{apiKey}</T>
        <Btn small title="Kalitni nusxalash" icon="content-copy" variant="soft" style={{ alignSelf: 'flex-start' }} onPress={async () => { await copyText(apiKey); ui.toast('Nusxalandi'); }} />
      </View>
      <T w="700" style={{ marginTop: 6 }}>Namuna (curl)</T>
      <View style={{ padding: 10, borderRadius: 10, backgroundColor: t.dark ? '#0B0A20' : '#F5F3FF', marginTop: 6 }}>
        <T size={11.5} style={{ fontFamily: Platform.OS === 'web' ? 'monospace' : undefined }}>{curl}</T>
      </View>
      <Btn small title="Namunani nusxalash" icon="content-copy" variant="ghost" style={{ alignSelf: 'flex-start', marginTop: 8 }} onPress={async () => { await copyText(curl); ui.toast('Nusxalandi'); }} />
    </Sheet>
  );
}

function LogsSheet({ it, onClose }: { it: Integ; onClose: () => void }) {
  const t = useTheme();
  const [logs, setLogs] = useState<Log[] | null>(null);
  useEffect(() => { api<{ logs: Log[] }>(`/integrations/logs?id=${it.id}`).then((r) => setLogs(r.logs)).catch(() => setLogs([])); }, [it.id]);
  const col = (l: string) => (l === 'error' ? t.red : l === 'warn' ? t.yellow : t.green);
  return (
    <Sheet visible onClose={onClose} title={`Jurnal: ${it.name}`} width={640}>
      {!logs ? <T sub>Yuklanmoqda...</T> : logs.length === 0 ? <Empty text="Jurnal bo'sh" /> : logs.map((l, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6) }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col(l.level), marginTop: 6 }} />
          <View style={{ flex: 1 }}><T size={13}>{l.message}</T><T sub size={11.5}>{fmtDate(l.t)} {fmtTime(l.t)}</T></View>
        </View>
      ))}
    </Sheet>
  );
}

// ---------- CSV import ----------
function parseCSV(text: string) {
  const firstLine = text.split(/\r?\n/)[0] || '';
  const delim = [';', ',', '\t'].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); if (row.some((x) => x.trim())) rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  row.push(cur); if (row.some((x) => x.trim())) rows.push(row);
  const head = (rows.shift() || []).map((h) => h.replace(/^\uFEFF/, '').trim());
  return { delim, head, rows };
}
const FIELDS: Record<'sales' | 'products' | 'stock', [string, string, string[]][]> = {
  sales: [['receipt_id', 'Chek ID / raqami', ['chek', 'receipt', 'check', 'номер', 'документ', 'id']], ['sold_at', 'Sana va vaqt', ['sana', 'date', 'дата', 'vaqt', 'time']], ['product_code', 'Mahsulot kodi', ['kod', 'code', 'sku', 'артикул', 'код']], ['barcode', 'Shtrix-kod', ['shtrix', 'barcode', 'штрих', 'ean']], ['product_name', 'Mahsulot nomi', ['nom', 'name', 'mahsulot', 'товар', 'наименование', 'номенклатура']], ['qty', 'Miqdor', ['miqdor', 'qty', 'soni', 'кол', 'count', 'quantity']], ['price', 'Narx', ['narx', 'price', 'цена']], ['line_total', 'Qator summasi', ['summa', 'sum', 'сумма', 'total', 'jami']], ['payment', "To'lov turi", ['tolov', "to'lov", 'payment', 'оплата']], ['store', 'Filial', ['filial', 'store', "do'kon", 'магазин', 'shop']], ['is_return', 'Qaytarishmi', ['qaytar', 'return', 'возврат']]],
  products: [['product_code', 'Mahsulot kodi', ['kod', 'code', 'sku', 'артикул', 'код']], ['barcode', 'Shtrix-kod', ['shtrix', 'barcode', 'штрих', 'ean']], ['product_name', 'Nomi', ['nom', 'name', 'товар', 'наименование']], ['category', 'Kategoriya', ['kategor', 'category', 'группа', 'категор']], ['price', 'Sotuv narxi', ['narx', 'price', 'цена', 'sotuv']], ['cost', 'Xarid narxi', ['xarid', 'cost', 'себест', 'закуп']], ['stock', 'Qoldiq', ['qoldiq', 'stock', 'остаток', 'qty']]],
  stock: [['product_code', 'Mahsulot kodi', ['kod', 'code', 'sku', 'артикул', 'код']], ['barcode', 'Shtrix-kod', ['shtrix', 'barcode', 'штрих']], ['product_name', 'Nomi', ['nom', 'name', 'товар']], ['qty', 'Qoldiq', ['qoldiq', 'qty', 'остаток', 'stock', 'miqdor']], ['store', 'Filial', ['filial', 'store', 'магазин']]],
};

function CsvWizard({ it, onClose, onDone }: { it: Integ; onClose: () => void; onDone: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const [file, setFile] = useState<{ name: string; head: string[]; rows: string[][] } | null>(null);
  const [kind, setKind] = useState<'sales' | 'products' | 'stock'>('sales');
  const [map, setMap] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const pick = () => {
    if (Platform.OS !== 'web') return ui.toast('Fayl import qilish kompyuterdagi (web) versiyada ishlaydi', 'info');
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.csv,.txt,text/csv';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      if (/\.xlsx?$/i.test(f.name)) return ui.toast('Excel faylni "CSV" formatida saqlab, qayta tanlang', 'err');
      const p = parseCSV(await f.text());
      if (!p.head.length || !p.rows.length) return ui.toast("Faylda ma'lumot topilmadi", 'err');
      setFile({ name: f.name, head: p.head, rows: p.rows });
    };
    inp.click();
  };
  // ustunlarni nomi bo'yicha avtomatik moslashtirish
  useEffect(() => {
    if (!file) return;
    const m: Record<string, string> = {};
    // aniqroq maydonlar birinchi: "Shtrix-kod" ustuni "Mahsulot kodi"ga tushib qolmasligi uchun
    const order = [...FIELDS[kind]].sort((a, b) => (a[0] === 'barcode' ? -1 : b[0] === 'barcode' ? 1 : 0));
    for (const [k, , hints] of order) {
      const col = file.head.find((h) => h.toLowerCase() === k) || file.head.find((h) => hints.some((x) => h.toLowerCase().includes(x)));
      if (col && !Object.values(m).includes(col)) m[k] = col;
    }
    setMap(m);
  }, [file, kind]);
  const rowsAsObjects = useMemo(() => {
    if (!file) return [];
    const ix = Object.fromEntries(Object.entries(map).filter(([, c]) => c).map(([k, c]) => [k, file.head.indexOf(c)]));
    return file.rows.map((r) => Object.fromEntries(Object.entries(ix).map(([k, i]) => [k, (r[i] ?? '').trim()])));
  }, [file, map]);
  const run = async () => {
    if (!file) return;
    const need = kind === 'sales' ? ['qty'] : kind === 'stock' ? ['qty'] : [];
    const idNeed = !map.product_code && !map.barcode && !map.product_name;
    if (idNeed) return ui.toast('Mahsulot kodi, shtrix-kod yoki nomidan kamida bittasini moslashtiring', 'err');
    for (const n of need) if (!map[n]) return ui.toast(`"${FIELDS[kind].find((f) => f[0] === n)?.[1]}" ustunini tanlang`, 'err');
    if (kind === 'sales' && !map.sold_at) return ui.toast('Sana ustunini tanlang', 'err');
    setBusy(true);
    try {
      let payload: any[] = rowsAsObjects;
      if (kind === 'sales') {
        // qatorlarni cheklarga guruhlash (chek ID bo'lmasa — har bir qator alohida chek)
        const g = new Map<string, any>();
        rowsAsObjects.forEach((r, i) => {
          const key = r.receipt_id || `${file.name}-${i + 1}`;
          let s = g.get(key);
          if (!s) { s = { receipt_id: key, sold_at: r.sold_at, store: r.store, payment: r.payment, is_return: r.is_return, items: [] }; g.set(key, s); }
          s.items.push({ product_code: r.product_code, barcode: r.barcode, product_name: r.product_name, qty: r.qty, price: r.price, line_total: r.line_total });
        });
        payload = [...g.values()];
      }
      const total = { sales: 0, products: 0, stock: 0, skipped: 0 };
      for (let i = 0; i < payload.length; i += 2000) {
        const r = await api<{ stats: any }>('/integrations/import', { body: { id: it.id, [kind]: payload.slice(i, i + 2000) } });
        total.sales += r.stats.sales; total.products += r.stats.products; total.stock += r.stats.stock; total.skipped += r.stats.skipped;
      }
      ui.toast(`Import tugadi: ${total.sales} chek, ${total.products} mahsulot, ${total.stock} qoldiq${total.skipped ? `, ${total.skipped} o'tkazib yuborildi` : ''}`);
      onDone();
    } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(false);
  };
  return (
    <Sheet visible onClose={onClose} title={`Import: ${it.name}`} subtitle={file ? `${file.name} · ${fmt(file.rows.length)} qator · ${file.head.length} ustun` : 'CSV faylni tanlang'} width={760}
      footer={<><Btn title="Bekor qilish" variant="ghost" onPress={onClose} /><Btn title="Import qilish" icon="upload" onPress={run} loading={busy} disabled={!file} /></>}>
      <Btn title={file ? 'Boshqa fayl tanlash' : 'Faylni tanlash (.csv)'} icon="file-upload-outline" variant="soft" onPress={pick} style={{ alignSelf: 'flex-start' }} />
      {file && <>
        <T sub size={12.5} style={{ marginTop: 12, marginBottom: 6 }}>Fayldagi ma'lumot turi</T>
        <Pills value={kind} onChange={(k) => setKind(k as any)} items={[{ key: 'sales', label: 'Savdolar (cheklar)' }, { key: 'products', label: 'Mahsulotlar' }, { key: 'stock', label: 'Qoldiqlar' }]} />
        <T w="700" style={{ marginTop: 12 }}>Ustunlarni moslashtirish</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
          {FIELDS[kind].map(([k, label]) => (
            <Select key={k} label={label} value={map[k] || ''} onChange={(v) => setMap({ ...map, [k]: v })} options={[{ value: '', label: '— yo\'q —' }, ...file.head.map((h) => ({ value: h, label: h }))]} style={{ flexBasis: 220, flexGrow: 1 }} />
          ))}
        </View>
        <T w="700" style={{ marginTop: 12 }}>Oldindan ko'rish (dastlabki 5 qator)</T>
        {rowsAsObjects.slice(0, 5).map((r, i) => (
          <T key={i} size={12} sub numberOfLines={1}>{Object.entries(r).map(([k, v]) => `${k}=${v}`).join(' · ')}</T>
        ))}
      </>}
    </Sheet>
  );
}

// ---------- API va MCP ----------
function ApiMcp() {
  const [ai, setAi] = useState<{ configured: boolean; source: string | null } | null>(null);
  const [aiKey, setAiKey] = useState('');
  useEffect(() => { api<{ configured: boolean; source: string | null }>('/ai/status').then(setAi).catch(() => {}); }, []);
  const t = useTheme();
  const ui = useUI();
  const [tokens, setTokens] = useState<{ id: string; name: string; prefix: string; created_at: number; last_used: number | null }[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [name, setName] = useState('Claude');
  const load = () => api<{ tokens: any[] }>('/tokens').then((r) => setTokens(r.tokens)).catch((e) => ui.toast(errMsg(e), 'err'));
  useEffect(() => { load(); }, []);
  const base = getApiBase();
  const mcpUrl = `${base}/mcp`;
  const tok = fresh || 'hs_…';
  const claudeCmd = `claude mcp add --transport http hisobon ${mcpUrl} --header "Authorization: Bearer ${tok}"`;
  const desktopJson = JSON.stringify({ mcpServers: { hisobon: { type: 'http', url: mcpUrl, headers: { Authorization: `Bearer ${tok}` } } } }, null, 2);
  const restEx = `curl "${base}/api/v1/get_report?period=30d" -H "Authorization: Bearer ${tok}"`;
  const mono = { fontFamily: Platform.OS === 'web' ? 'monospace' : undefined } as any;
  const Code = ({ text }: { text: string }) => (
    <View style={{ padding: 10, borderRadius: 10, backgroundColor: t.dark ? '#0B0A20' : '#F5F3FF', marginTop: 6, gap: 6 }}>
      <T size={11.5} style={mono}>{text}</T>
      <Pressable onPress={async () => { await copyText(text); ui.toast('Nusxalandi'); }} style={{ alignSelf: 'flex-end' }}><T size={12} color={t.primary2}>Nusxalash</T></Pressable>
    </View>
  );
  return (
    <>
      <Grid min={320}>
        <Card title="API tokenlar" icon="key-outline">
          <T sub size={12.5}>Token tashqi AI (MCP) va tizimlarga do'kon hisobotlarini faqat o'qish huquqi bilan beradi. Token faqat yaratilganda bir marta ko'rsatiladi.</T>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'flex-end' }}>
            <Input label="Token nomi" value={name} onChangeText={setName} style={{ flex: 1 }} />
            <Btn title="Yaratish" icon="plus" onPress={async () => { try { const r = await api<{ token: string }>('/tokens', { body: { name } }); setFresh(r.token); load(); } catch (e) { ui.toast(errMsg(e), 'err'); } }} />
          </View>
          {fresh && (
            <View style={{ padding: 12, borderRadius: 12, backgroundColor: alpha(t.green, 0.12), marginTop: 10, gap: 6 }}>
              <T size={12} sub>Yangi token (hozir nusxalang):</T>
              <T w="800" size={13} style={mono}>{fresh}</T>
              <Btn small title="Nusxalash" icon="content-copy" variant="soft" style={{ alignSelf: 'flex-start' }} onPress={async () => { await copyText(fresh); ui.toast('Nusxalandi'); }} />
            </View>
          )}
          <View style={{ marginTop: 10 }}>
            {tokens.length === 0 ? <T sub size={12.5}>Hali token yo'q</T> : tokens.map((x) => (
              <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6) }}>
                <Icon name="key-variant" size={18} color={t.primary2} />
                <View style={{ flex: 1 }}><T size={13} w="600">{x.name} · {x.prefix}…</T><T sub size={11.5}>Yaratilgan {fmtDate(x.created_at)} · {x.last_used ? `oxirgi marta ${fmtDate(x.last_used)} ${fmtTime(x.last_used)}` : 'ishlatilmagan'}</T></View>
                <Pressable onPress={() => ui.confirm(`"${x.name}" tokeni bekor qilinsinmi?`, async () => { await api('/tokens/delete', { body: { id: x.id } }); load(); }, { danger: true, yes: 'Bekor qilish' })}><Icon name="delete-outline" size={18} color={t.red} /></Pressable>
              </View>
            ))}
          </View>
        </Card>
        <Card title="MCP server (AI uchun)" icon="robot-outline">
          <T sub size={12.5}>Claude va MCP'ni qo'llaydigan boshqa AI yordamchilar HISOBON'dan to'g'ridan-to'g'ri so'rashi mumkin: "o'tgan oy qaysi filial yaxshi ishladi?", "qaysi mahsulot tugayapti?" va h.k.</T>
          <KV icon="link-variant" k="MCP manzili (Streamable HTTP)" v={mcpUrl} />
          <T w="700" size={13} style={{ marginTop: 8 }}>Claude Code</T>
          <Code text={claudeCmd} />
          <T w="700" size={13} style={{ marginTop: 8 }}>MCP mijoz sozlamasi (JSON)</T>
          <Code text={desktopJson} />
          <T sub size={12} style={{ marginTop: 8 }}>Vositalar: list_stores, get_report, sales_summary, top_products, abc_analysis, forecast, stock_status, anomalies, compare_stores, sales_by_time, data_quality, find_product.</T>
        </Card>
      </Grid>
      <Card title="Claude (AI yordamchi)" icon="robot-happy-outline">
        <T sub size={12.5}>AI tahlil → AI yordamchi bo'limi Claude Opus 5.5 modelidan foydalanadi. Raqamlarni HISOBON hisoblaydi (P&L, filiallar, zaxira), Claude ularni o'qib, tushuntiradi va savollarga javob beradi. Kalit serverda shifrlangan saqlanadi.</T>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
          <Badge text={ai?.configured ? (ai.source === 'server' ? 'Ulangan (server kaliti)' : 'Ulangan') : 'Ulanmagan'} color={ai?.configured ? t.green : t.muted} icon={ai?.configured ? 'check-circle' : 'close-circle-outline'} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <Input label="Anthropic API kaliti" value={aiKey} onChangeText={setAiKey} secure placeholder="sk-ant-..." style={{ flex: 1, minWidth: 220 }} />
          <Btn title="Saqlash" icon="check" onPress={async () => { try { const r = await api<{ configured: boolean }>('/ai/key', { body: { apiKey: aiKey } }); setAi({ configured: r.configured, source: aiKey ? 'account' : ai?.source || null }); setAiKey(''); ui.toast(aiKey ? 'Claude kaliti saqlandi' : "Kalit o'chirildi"); } catch (e) { ui.toast(errMsg(e), 'err'); } }} />
        </View>
        <T sub size={11.5} style={{ marginTop: 6 }}>Kalitni console.anthropic.com dan oling. Bo'sh qoldirib saqlasangiz, kalit o'chiriladi. Har bir savol kalit egasining Anthropic hisobidan to'lanadi.</T>
      </Card>
      <Card title="REST API (v1)" icon="api">
        <T sub size={12.5}>Har bir MCP vositasi oddiy GET so'rov sifatida ham mavjud: {base}/api/v1/&lt;vosita&gt;?parametrlar. Ro'yxat: {base}/api/v1/tools</T>
        <Code text={restEx} />
        <Tip title="Muhim" icon="shield-alert-outline" text="Server hozir lokal tarmoqda (http). Tashqi AI xizmatlari ulanishi uchun server ommaviy domen va HTTPS bilan joylashtirilishi kerak. Tokenni hech kimga bermang; kerak bo'lmasa bekor qiling." />
      </Card>
    </>
  );
}

function SchemaDoc() {
  const t = useTheme();
  const mono = { fontFamily: Platform.OS === 'web' ? 'monospace' : undefined } as any;
  const ex = JSON.stringify({
    sales: [{ id: 'CHK-1001', date: '2026-12-02 14:30', store: 's1', number: 1001, payment: 'card', discount: 0, return: false, cashier: 'Ali', items: [{ code: 'SKU-1', barcode: '4780012345679', name: 'Coca-Cola 1.5 l', qty: 2, price: 14000 }] }],
    products: [{ code: 'SKU-1', barcode: '4780012345679', name: 'Coca-Cola 1.5 l', category: 'Ichimliklar', price: 14000, cost: 10500, stock: 120, store: 's1' }],
    stock: [{ code: 'SKU-1', store: 's1', qty: 118 }],
  }, null, 2);
  return (
    <Card title="Standart ma'lumot formati" icon="code-json">
      <T sub size={12.5}>Barcha integratsiyalar shu formatga keltiriladi. Webhook to'g'ridan-to'g'ri shu JSON'ni qabul qiladi; SQL va CSV ustun nomlari ham shunga mos (receipt_id, sold_at, product_code, qty, price …).</T>
      <View style={{ padding: 10, borderRadius: 10, backgroundColor: t.dark ? '#0B0A20' : '#F5F3FF', marginTop: 8 }}><T size={11.5} style={mono}>{ex}</T></View>
      <View style={{ marginTop: 10, gap: 4 }}>
        <T size={12.5}>• <T w="700" size={12.5}>Mahsulot</T> kod → shtrix-kod → nom bo'yicha katalogga bog'lanadi; topilmasa avtomatik yaratiladi.</T>
        <T size={12.5}>• <T w="700" size={12.5}>Filial</T> — HISOBON filial ID yoki nomi; bo'lmasa integratsiyadagi standart filial.</T>
        <T size={12.5}>• <T w="700" size={12.5}>To'lov</T>: cash/naqd/наличные, card/karta/безнал, click/payme/qr, credit/nasiya/долг.</T>
        <T size={12.5}>• <T w="700" size={12.5}>Sana</T>: ISO (2026-12-02T14:30:00), "2026-12-02 14:30", "02.12.2026 14:30" yoki Unix vaqt.</T>
        <T size={12.5}>• Bir xil chek ID qayta yuborilsa yangilanadi, takrorlanmaydi.</T>
      </View>
    </Card>
  );
}
