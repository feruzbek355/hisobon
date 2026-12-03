// AI tahlil sahifasining ikki bo'limi: Foyda-zarar (P&L) jadvali va Claude bilan ishlaydigan AI yordamchi.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, Empty, Icon, Pills, T, Tip, useUI } from '../../components/ui';
import { api, errMsg } from '../../api';
import { esc, exportCSV, fmt, fmtDate, printA4 } from '../../utils';
import { useMetrics } from './metrics';
import { pnl } from '../../../shared/analytics';

export function PnlPanel() {
  const t = useTheme();
  const ui = useUI();
  const { d, sales, nav, period } = useMetrics();
  const [by, setBy] = useState<'month' | 'store'>('month');
  const p = useMemo(() => pnl({ stores: d.stores, products: d.products, sales, expenses: d.expenses }, { from: period.from, to: period.to, storeId: nav.storeId }, by), [d.stores, d.products, d.expenses, sales, period.from, period.to, nav.storeId, by]);
  const show = (v: number, kind: string) => (kind === 'pct' ? `${v.toFixed(1)}%` : fmt(v));
  const color = (v: number, key: string) => (['net', 'gp', 'np'].includes(key) ? (v >= 0 ? t.green : t.red) : undefined);
  const exportX = () => exportCSV(`foyda-zarar-${by}`, ["Ko'rsatkich", ...p.columns.map((c) => c.label), 'Jami'], p.rows.map((r) => [r.label, ...r.values.map((v) => (r.kind === 'pct' ? v.toFixed(1) : Math.round(v))), r.kind === 'pct' ? r.total.toFixed(1) : Math.round(r.total)]));
  const print = () => {
    const head = `<tr><th>Ko'rsatkich</th>${p.columns.map((c) => `<th class="r">${esc(c.label)}</th>`).join('')}<th class="r">Jami</th></tr>`;
    const body = p.rows.map((r) => `<tr${r.level === 0 ? ' style="font-weight:bold;background:#F3F0FF"' : ''}><td>${r.level === 2 ? '&nbsp;&nbsp;&nbsp;' : ''}${esc(r.label)}</td>${r.values.map((v) => `<td class="r">${show(v, r.kind)}</td>`).join('')}<td class="r">${show(r.total, r.kind)}</td></tr>`).join('');
    const html = `<h1>Foyda va zarar hisoboti</h1><div class="muted">${esc(d.settings.company)} · ${fmtDate(period.from)} — ${fmtDate(period.to)} · ${by === 'month' ? 'oylar kesimida' : 'filiallar kesimida'} · so'm</div><table>${head}${body}</table>${p.unknownCostShare > 0 ? `<p class="muted">Savdoning ${p.unknownCostShare}% i bo'yicha tannarx noma'lum — sotuv narxining 75% i deb olingan.</p>` : ''}`;
    if (!printA4('Foyda va zarar', html)) ui.toast('Chop etish kompyuterda (web) ishlaydi', 'info');
  };
  return (
    <Card title="Foyda va zarar hisoboti (P&L)" icon="scale-balance" right={<View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      <Pills value={by} onChange={(k) => setBy(k as any)} items={[{ key: 'month', label: 'Oylar' }, { key: 'store', label: 'Filiallar' }]} />
      <Btn small title="Excel" icon="microsoft-excel" variant="ghost" onPress={exportX} />
      <Btn small title="PDF" icon="file-pdf-box" variant="ghost" onPress={print} />
    </View>}>
      {p.columns.length === 0 ? <Empty text="Davr tanlanmagan" /> : (
        <ScrollView horizontal showsHorizontalScrollIndicator>
          <View style={{ minWidth: '100%' }}>
            <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: t.border, paddingVertical: 8 }}>
              <T sub size={12} w="600" style={{ width: 220 }}>Ko'rsatkich</T>
              {p.columns.map((c) => <T key={c.key} sub size={12} w="600" style={{ width: 120, textAlign: 'right' }} numberOfLines={1}>{c.label}</T>)}
              <T sub size={12} w="700" style={{ width: 130, textAlign: 'right' }}>Jami</T>
            </View>
            {p.rows.map((r) => (
              <View key={r.key} style={{ flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 1, borderColor: alpha(t.border, 0.5), backgroundColor: r.level === 0 ? alpha(t.primary, t.dark ? 0.12 : 0.06) : 'transparent' }}>
                <T size={13} w={r.level === 0 ? '800' : r.level === 1 ? '600' : '400'} sub={r.level === 2} style={{ width: 220, paddingLeft: r.level === 2 ? 14 : 0 }} numberOfLines={1}>{r.label}</T>
                {r.values.map((v, i) => <T key={i} size={13} w={r.level === 0 ? '700' : '400'} color={color(v, r.key)} style={{ width: 120, textAlign: 'right' }}>{show(v, r.kind)}</T>)}
                <T size={13} w="800" color={color(r.total, r.key)} style={{ width: 130, textAlign: 'right' }}>{show(r.total, r.kind)}</T>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
      <T sub size={12} style={{ marginTop: 10 }}>Sof tushum = tushum − chegirma − qaytarish. Yalpi foyda = sof tushum − tannarx (mahsulot xarid narxi bo'yicha). Sof foyda = yalpi foyda − xarajatlar (Xarajatlar bo'limidagi yozuvlar, jumladan ish haqi).</T>
      {p.unknownCostShare > 0 && <Tip title="Tannarx qisman taxminiy" icon="alert-outline" color={t.yellow} text={`Savdoning ${p.unknownCostShare}% i bo'yicha mahsulot xarid narxi kiritilmagan — sotuv narxining 75% i deb olingan. Aniq foyda uchun Mahsulotlar bo'limida xarid narxini to'ldiring.`} />}
    </Card>
  );
}

type Msg = { role: 'user' | 'assistant'; content: string; tools?: string[]; error?: boolean };
const SUGGEST = ["O'tgan oyda sof foydam qancha bo'ldi va nimaga o'zgardi?", 'Qaysi filial eng yaxshi ishlayapti va nega?', 'Qaysi mahsulotlar tugayapti va qancha buyurtma qilish kerak?', "Xarajatlarning qaysi turi foydani eng ko'p kamaytiryapti?"];

export function AiAssistant() {
  const t = useTheme();
  const { nav, period } = useMetrics();
  const [status, setStatus] = useState<{ configured: boolean; source: string | null } | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<any>(null);
  useEffect(() => { api<{ configured: boolean; source: string | null }>('/ai/status').then(setStatus).catch(() => setStatus({ configured: false, source: null })); }, []);
  const ask = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const next: Msg[] = [...msgs, { role: 'user', content: question }];
    setMsgs(next);
    setQ('');
    setBusy(true);
    try {
      const r = await api<{ answer: string; tools: string[] }>('/ai/ask', { body: { messages: next.filter((m) => !m.error).map(({ role, content }) => ({ role, content })), period: period.key, store: nav.storeId } });
      setMsgs((m) => [...m, { role: 'assistant', content: r.answer, tools: r.tools }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'assistant', content: errMsg(e), error: true }]);
    }
    setBusy(false);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 100);
  };
  if (status && !status.configured) {
    return (
      <Card title="AI yordamchi (Claude)" icon="robot-outline">
        <View style={{ alignItems: 'center', gap: 10, padding: 16 }}>
          <Icon name="key-outline" size={40} color={t.primary2} />
          <T w="800" size={16}>Claude hali ulanmagan</T>
          <T sub center>AI yordamchi hisobotlaringiz bo'yicha savollarga javob beradi: raqamlarni HISOBON tahlil vositalari hisoblaydi, Claude ularni tushuntiradi va tavsiya beradi. Buning uchun Anthropic API kaliti kerak.</T>
          <Btn title="Kalitni kiritish" icon="key-plus" onPress={() => nav.navigate('integrations', { tab: 'api' })} />
        </View>
      </Card>
    );
  }
  return (
    <Card title="AI yordamchi (Claude)" icon="robot-outline" right={<Badge text={`Davr: ${period.label}`} color={t.primary2} />}>
      <ScrollView ref={scroll} style={{ maxHeight: 520 }} contentContainerStyle={{ gap: 10, paddingBottom: 6 }}>
        {msgs.length === 0 && (
          <View style={{ gap: 8 }}>
            <T sub size={13}>Savol bering — javob HISOBON hisob-kitoblariga asoslanadi. Masalan:</T>
            {SUGGEST.map((s) => (
              <Pressable key={s} onPress={() => ask(s)} style={({ hovered }: any) => ({ padding: 10, borderRadius: 12, borderWidth: 1, borderColor: hovered ? t.primary2 : t.border })}>
                <T size={13}>{s}</T>
              </Pressable>
            ))}
          </View>
        )}
        {msgs.map((m, i) => (
          <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '92%', padding: 12, borderRadius: 14, backgroundColor: m.role === 'user' ? alpha(t.primary, 0.22) : m.error ? alpha(t.red, 0.12) : t.dark ? t.card2 : '#F5F3FF', gap: 6 }}>
            <T size={13.5} color={m.error ? t.red : undefined} style={{ lineHeight: 20 }}>{m.content}</T>
            {m.tools?.length ? <T sub size={11}>Ishlatilgan hisoblar: {m.tools.join(', ')}</T> : null}
          </View>
        ))}
        {busy && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name="dots-horizontal" size={22} color={t.primary2} /><T sub size={13}>Claude hisobotlarni tahlil qilmoqda...</T></View>}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 10 }}>
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={() => ask(q)} placeholder="Savolingizni yozing..." placeholderTextColor={t.muted} editable={!busy}
          style={[{ flex: 1, color: t.text, borderWidth: 1, borderColor: t.border, borderRadius: 12, paddingHorizontal: 12, height: 44, backgroundColor: t.dark ? t.card2 : t.card }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]} />
        <Btn title="Yuborish" icon="send" onPress={() => ask(q)} loading={busy} disabled={!q.trim()} />
      </View>
      <T sub size={11.5} style={{ marginTop: 8 }}>Model: Claude Opus 5.5. Savol va hisobot natijalari Anthropic'ga yuboriladi; har bir savol API kaliti egasining hisobidan to'lanadi.</T>
    </Card>
  );
}
