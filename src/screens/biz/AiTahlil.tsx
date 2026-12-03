// AI tahlil — HISOBON'ning asosiy bo'limi: filial va umumiy hisobot, prognoz, ABC/XYZ, anomaliyalar, zaxira va ma'lumot sifati.
// Hisob-kitob shared/analytics.ts da — server (MCP, REST) bilan bir xil natija beradi.
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Card, Empty, Grid, Icon, IconBox, PageHeader, Pills, Screen, StatCard, T, Table, Tip, useUI } from '../../components/ui';
import { LineChart } from '../../components/charts';
import { esc, exportCSV, fmt, fmtDate, printA4, short, som } from '../../utils';
import { useMetrics } from './metrics';
import { AiAssistant, PnlPanel } from './AiPanels';
import { AbcRow, Anomaly, Insight, StockRow, WEEKDAYS_SHORT, fullReport } from '../../../shared/analytics';

const SEV: Record<string, { color: string; icon: string; label: string }> = {
  risk: { color: '#EF4444', icon: 'alert-octagon-outline', label: 'Xavf' },
  warn: { color: '#F59E0B', icon: 'alert-outline', label: 'Diqqat' },
  good: { color: '#22C55E', icon: 'check-decagram-outline', label: 'Yaxshi' },
  info: { color: '#3B82F6', icon: 'lightbulb-on-outline', label: "Ma'lumot" },
};
const STOCK_META: Record<StockRow['status'], { label: string; color: string }> = {
  stockout: { label: 'Tugagan', color: '#EF4444' }, risk: { label: '7 kundan kam', color: '#F59E0B' }, ok: { label: 'Yetarli', color: '#22C55E' },
  overstock: { label: "Ortiqcha (90+ kun)", color: '#8B5CF6' }, dead: { label: 'Sotilmayapti', color: '#94A3B8' },
};
/** kartochkalar uchun: katta summalar qisqa ko'rinishda (319.6 mln so'm) */
const money = (n: number) => (Math.abs(n) >= 1e7 ? short(n) : som(n));
const pctS = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;

export function AiTahlil() {
  const t = useTheme();
  const ui = useUI();
  const { d, sales, nav, period } = useMetrics();
  const [tab, setTab] = useState('overview');
  const [stockF, setStockF] = useState<'problem' | 'all'>('problem');
  const sc = useMemo(() => ({ from: period.from, to: period.to, storeId: nav.storeId }), [period.from, period.to, nav.storeId]);
  const r = useMemo(() => fullReport({ stores: d.stores, products: d.products, sales, expenses: d.expenses }, sc), [d.stores, d.products, d.expenses, sales, sc]);
  const storeName = nav.storeId === 'all' ? (d.stores.length > 1 ? 'Barcha filiallar' : d.stores[0]?.name || '') : d.stores.find((s) => s.id === nav.storeId)?.name || '';
  const { cur, delta } = r.kpis;
  const multi = nav.storeId === 'all' && r.stores.length > 1;

  const fcLabels = [...r.forecast.history.slice(-28), ...r.forecast.points].map((x) => fmtDate(x.day).slice(0, 5));
  const fcData = [...r.forecast.history.slice(-28).map((x) => x.revenue), ...r.forecast.points.map((p) => p.value)];

  const printReport = () => {
    const kpiBox = (k: string, v: string, dlt?: number) => `<div class="kpi">${esc(k)}<b>${esc(v)}</b>${dlt !== undefined ? `<span class="muted">${pctS(dlt)} oldingi davrga</span>` : ''}</div>`;
    const html = `<h1>HISOBON — ${esc(d.settings.company)}</h1>
      <div class="muted">${esc(storeName)} · ${fmtDate(period.from)} — ${fmtDate(period.to)} · Tayyorlandi: ${fmtDate(Date.now())} · Ma'lumot sifati: ${r.quality.score}/100</div>
      <h2>Asosiy ko'rsatkichlar</h2><div class="kpis">
      ${kpiBox('Tushum', som(cur.revenue), delta.revenue)}${kpiBox('Yalpi foyda', som(cur.grossProfit), delta.grossProfit)}${kpiBox('Marja', `${cur.margin.toFixed(1)}%`)}
      ${kpiBox('Cheklar', fmt(cur.receipts), delta.receipts)}${kpiBox("O'rtacha chek", som(cur.avgCheck), delta.avgCheck)}${kpiBox('Qaytarish', `${som(cur.returns)} (${cur.returnRate.toFixed(1)}%)`)}
      ${kpiBox('Xarajatlar', som(cur.opex))}${kpiBox('Sof foyda', som(cur.netProfit), delta.netProfit)}</div>
      <h2>Xulosa va tavsiyalar</h2>${r.insights.map((i) => `<div class="ins ${i.severity}"><b>${esc(i.title)}</b><br>${esc(i.text)}${i.action ? `<br><i>Tavsiya: ${esc(i.action)}</i>` : ''}</div>`).join('')}
      ${r.stores.length > 1 ? `<h2>Filiallar bo'yicha</h2><table><tr><th>#</th><th>Filial</th><th class="r">Tushum</th><th class="r">Ulush</th><th class="r">O'zgarish</th><th class="r">Cheklar</th><th class="r">O'rt. chek</th><th class="r">Marja</th><th class="r">Qaytarish</th></tr>
        ${r.stores.map((s) => `<tr><td>${s.rank}</td><td>${esc(s.name)}</td><td class="r">${fmt(s.revenue)}</td><td class="r">${s.share.toFixed(1)}%</td><td class="r">${pctS(s.delta)}</td><td class="r">${fmt(s.receipts)}</td><td class="r">${fmt(s.avgCheck)}</td><td class="r">${s.margin.toFixed(1)}%</td><td class="r">${fmt(s.returns)}</td></tr>`).join('')}</table>` : ''}
      <h2>Kategoriyalar</h2><table><tr><th>Kategoriya</th><th class="r">Tushum</th><th class="r">Ulush</th><th class="r">Yalpi foyda</th></tr>${r.categories.map((c) => `<tr><td>${esc(c.category)}</td><td class="r">${fmt(c.revenue)}</td><td class="r">${c.share.toFixed(1)}%</td><td class="r">${fmt(c.profit)}</td></tr>`).join('')}</table>
      <h2>ABC tahlil (top 25)</h2><table><tr><th>Mahsulot</th><th>ABC</th><th>XYZ</th><th class="r">Miqdor</th><th class="r">Tushum</th><th class="r">Ulush</th></tr>${r.abc.slice(0, 25).map((a) => `<tr><td>${esc(a.name)}</td><td>${a.abc}</td><td>${a.xyz}</td><td class="r">${fmt(a.qty)}</td><td class="r">${fmt(a.revenue)}</td><td class="r">${a.share.toFixed(1)}%</td></tr>`).join('')}</table>
      <h2>Prognoz (keyingi 14 kun)</h2><div>Jami: <b>${som(r.forecast.total)}</b> · haftalik trend ${pctS(r.forecast.weeklyTrend)}${r.forecast.mape !== null ? ` · model xatosi ±${r.forecast.mape}%` : ''}</div>
      <table><tr>${r.forecast.points.map((p) => `<th>${fmtDate(p.day).slice(0, 5)}</th>`).join('')}</tr><tr>${r.forecast.points.map((p) => `<td class="r">${short(p.value)}</td>`).join('')}</tr></table>
      <h2>Zaxira muammolari</h2><table><tr><th>Mahsulot</th><th>Holat</th><th class="r">Qoldiq</th><th class="r">Kunlik sotuv</th><th class="r">Necha kunga</th></tr>${r.stock.filter((s) => s.status !== 'ok').slice(0, 30).map((s) => `<tr><td>${esc(s.name)}</td><td>${STOCK_META[s.status].label}</td><td class="r">${fmt(s.stock)}</td><td class="r">${s.avgDaily}</td><td class="r">${s.daysCover ?? '—'}</td></tr>`).join('')}</table>
      ${r.anomalies.length ? `<h2>Anomaliyalar</h2>${r.anomalies.slice(0, 15).map((a) => `<div class="ins ${a.severity}"><b>${esc(a.title)}</b> — ${esc(a.text)}</div>`).join('')}` : ''}
      <h2>Ma'lumot sifati: ${r.quality.score}/100</h2>${r.quality.issues.length ? r.quality.issues.map((i) => `<div class="ins ${i.severity}"><b>${esc(i.title)}: ${i.count}</b> ${i.examples.length ? `(${esc(i.examples.join(', '))})` : ''}<br>${esc(i.fix)}</div>`).join('') : '<div>Muammo topilmadi.</div>'}
      <p class="muted">Hisobot HISOBON statistik tahlil dvigateli tomonidan avtomatik tayyorlandi.</p>`;
    if (!printA4(`HISOBON hisobot ${fmtDate(period.from)}-${fmtDate(period.to)}`, html)) ui.toast('Hisobotni chop etish kompyuterda (web) ishlaydi', 'info');
  };

  const abcCols = [
    { key: 'n', title: 'Mahsulot', flex: 1.8, render: (a: AbcRow) => <T size={13} w="600" numberOfLines={1}>{a.name}</T> },
    { key: 'g', title: 'Guruh', width: 90, render: (a: AbcRow) => <View style={{ flexDirection: 'row', gap: 4 }}><Badge text={a.abc} color={a.abc === 'A' ? t.green : a.abc === 'B' ? t.yellow : t.muted} /><Badge text={a.xyz} color={a.xyz === 'X' ? t.blue : a.xyz === 'Y' ? t.primary2 : t.red} /></View> },
    { key: 'q', title: 'Miqdor', flex: 0.8, render: (a: AbcRow) => fmt(a.qty) },
    { key: 'r', title: 'Tushum', flex: 1, render: (a: AbcRow) => som(a.revenue) },
    { key: 's', title: 'Ulush', flex: 0.7, render: (a: AbcRow) => `${a.share.toFixed(1)}%` },
    { key: 'p', title: 'Yalpi foyda', flex: 1, render: (a: AbcRow) => som(a.profit) },
  ];
  const stockRows = r.stock.filter((s) => stockF === 'all' || s.status !== 'ok').sort((a, b) => ['stockout', 'risk', 'dead', 'overstock', 'ok'].indexOf(a.status) - ['stockout', 'risk', 'dead', 'overstock', 'ok'].indexOf(b.status));
  const stockCols = [
    { key: 'n', title: 'Mahsulot', flex: 1.6, render: (s: StockRow) => <T size={13} w="600" numberOfLines={1}>{s.name}</T> },
    { key: 'st', title: 'Holat', flex: 1.1, render: (s: StockRow) => <Badge text={STOCK_META[s.status].label} color={STOCK_META[s.status].color} /> },
    { key: 'q', title: 'Qoldiq', flex: 0.8, render: (s: StockRow) => `${fmt(s.stock)} ${s.unit}` },
    { key: 'a', title: 'Kunlik sotuv', flex: 0.8, render: (s: StockRow) => `${s.avgDaily}` },
    { key: 'c', title: 'Necha kunga', flex: 0.8, render: (s: StockRow) => (s.daysCover === null ? '—' : `${s.daysCover} kun`) },
    { key: 'f', title: 'Muzlagan pul', flex: 1, render: (s: StockRow) => (s.frozen ? som(s.frozen) : '—') },
  ];
  const maxHeat = Math.max(1, ...r.heatmap.rev.flat());
  const hours = Array.from({ length: 16 }, (_, i) => i + 7);

  return (
    <Screen>
      <PageHeader icon="robot-outline" title="AI tahlil" subtitle={`${storeName} · ${period.label}. Statistik tahlil: prognoz, ABC/XYZ, anomaliyalar, zaxira va ma'lumot sifati.`}
        actions={<>
          <Btn title="To'liq hisobot (PDF)" icon="file-pdf-box" onPress={printReport} />
          <Btn title="ABC (Excel)" icon="microsoft-excel" variant="ghost" onPress={() => exportCSV('abc-xyz', ['Mahsulot', 'Kategoriya', 'ABC', 'XYZ', 'Miqdor', 'Tushum', 'Ulush %', 'Yalpi foyda', 'CV'], r.abc.map((a) => [a.name, a.category, a.abc, a.xyz, a.qty, Math.round(a.revenue), a.share.toFixed(2), Math.round(a.profit), a.cv]))} />
          {multi && <Btn title="Filiallar (Excel)" icon="microsoft-excel" variant="ghost" onPress={() => exportCSV('filiallar', ['Filial', 'Tushum', 'Ulush %', "O'zgarish %", 'Cheklar', "O'rtacha chek", 'Yalpi foyda', 'Marja %', 'Qaytarish', 'Xarajat', 'Sof foyda'], r.stores.map((s) => [s.name, Math.round(s.revenue), s.share.toFixed(1), s.delta.toFixed(1), s.receipts, Math.round(s.avgCheck), Math.round(s.grossProfit), s.margin.toFixed(1), Math.round(s.returns), Math.round(s.opex), Math.round(s.netProfit)]))} />}
        </>} />

      <Grid min={190}>
        <StatCard icon="cash-multiple" color={t.green} label="Tushum" value={money(cur.revenue)} delta={delta.revenue} />
        <StatCard icon="trending-up" color={t.blue} label="Yalpi foyda" value={money(cur.grossProfit)} delta={delta.grossProfit} sub={`Marja ${cur.margin.toFixed(1)}%`} />
        <StatCard icon="receipt-text-outline" color={t.primary2} label="Cheklar" value={fmt(cur.receipts)} delta={delta.receipts} sub={`O'rtacha ${som(cur.avgCheck)}`} />
        <StatCard icon="keyboard-return" color={t.red} label="Qaytarishlar" value={money(cur.returns)} sub={`${cur.returnRate.toFixed(1)}% · ${cur.returnCount} ta`} invert delta={delta.returns} />
        <StatCard icon="shield-check-outline" color={r.quality.score >= 85 ? t.green : r.quality.score >= 60 ? t.yellow : t.red} label="Ma'lumot sifati" value={`${r.quality.score}/100`} sub={`${r.quality.issues.length} ta muammo`} onPress={() => setTab('quality')} />
      </Grid>

      <Pills value={tab} onChange={setTab} items={[
        { key: 'overview', label: 'Xulosalar' }, { key: 'ai', label: 'AI yordamchi', color: t.primary2 }, { key: 'pnl', label: 'Foyda-zarar' }, ...(multi ? [{ key: 'stores', label: `Filiallar (${r.stores.length})` }] : []),
        { key: 'abc', label: 'ABC / XYZ' }, { key: 'time', label: 'Vaqt tahlili' }, { key: 'stock', label: 'Zaxira' },
        { key: 'anom', label: `Anomaliyalar (${r.anomalies.length})`, color: r.anomalies.some((a) => a.severity === 'risk') ? t.red : undefined },
        { key: 'quality', label: "Ma'lumot sifati" },
      ]} />

      {tab === 'ai' && <AiAssistant />}
      {tab === 'pnl' && <PnlPanel />}

      {tab === 'overview' && <>
        <Grid min={300}>
          {r.insights.map((i: Insight, k) => (
            <View key={k} {...({ basis: 320 } as any)} style={{ padding: 14, borderRadius: 14, borderWidth: 1, borderColor: alpha(SEV[i.severity].color, 0.45), backgroundColor: alpha(SEV[i.severity].color, t.dark ? 0.1 : 0.06), gap: 6 }}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Icon name={SEV[i.severity].icon} size={20} color={SEV[i.severity].color} />
                <T w="800" size={14} style={{ flex: 1 }}>{i.title}</T>
              </View>
              <T size={13} sub>{i.text}</T>
              {i.action ? <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}><Icon name="arrow-right-bold-circle-outline" size={16} color={SEV[i.severity].color} /><T size={12.5} w="600" style={{ flex: 1 }}>{i.action}</T></View> : null}
            </View>
          ))}
        </Grid>
        <Card title="Tushum va 14 kunlik prognoz" icon="chart-timeline-variant" right={<T sub size={12}>{r.forecast.mape !== null ? `Model xatosi ±${r.forecast.mape}% · ` : ''}trend {pctS(r.forecast.weeklyTrend)}/hafta</T>}>
          {r.forecast.history.length < 14 ? <Empty text="Prognoz uchun kamida 14 kunlik savdo kerak" /> : <>
            <LineChart labels={fcLabels} series={[{ name: 'Tushum', data: fcData, color: t.primary2, area: true, forecastFrom: 28 }]} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 8 }}>
              <T size={13}>Keyingi 14 kun: <T w="800" size={13}>{som(r.forecast.total)}</T></T>
              <T size={13} sub>Ertaga: {som(r.forecast.points[0]?.value || 0)} ({short(r.forecast.points[0]?.lo || 0)} – {short(r.forecast.points[0]?.hi || 0)})</T>
            </View>
          </>}
        </Card>
        <Card title="Kategoriyalar" icon="shape-outline">
          {r.categories.map((c) => (
            <View key={c.category} style={{ paddingVertical: 6, gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={13} w="600">{c.category}</T><T size={13}>{som(c.revenue)} · {c.share.toFixed(1)}%</T></View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: alpha(t.primary, 0.15) }}><View style={{ height: 6, borderRadius: 3, width: `${Math.min(100, c.share)}%`, backgroundColor: t.primary2 }} /></View>
            </View>
          ))}
        </Card>
      </>}

      {tab === 'stores' && multi && <>
        <Grid min={260}>
          {r.stores.map((s) => (
            <Card key={s.id}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <IconBox icon="storefront" color={s.rank === 1 ? t.green : t.primary} size={40} />
                <View style={{ flex: 1 }}><T w="800" size={15}>{s.name}</T><T sub size={12}>{s.city} · {s.rank}-o'rin</T></View>
                <Badge text={pctS(s.delta)} color={s.delta >= 0 ? t.green : t.red} />
              </View>
              <T w="800" size={20}>{som(s.revenue)}</T>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: alpha(t.primary, 0.15), marginVertical: 6 }}><View style={{ height: 6, borderRadius: 3, width: `${s.share}%`, backgroundColor: t.primary2 }} /></View>
              <T sub size={12}>Ulush {s.share.toFixed(1)}% · {fmt(s.receipts)} chek · o'rtacha {som(s.avgCheck)}</T>
              <T sub size={12}>Marja {s.margin.toFixed(1)}% · qaytarish {s.returnRate.toFixed(1)}% · sof foyda {som(s.netProfit)}</T>
              <Btn small title="Shu filial tahlili" icon="magnify" variant="soft" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => nav.setStoreId(s.id)} />
            </Card>
          ))}
        </Grid>
        <Tip title="Filiallarni solishtirish" text="Har bir filial tanlangan davr bo'yicha alohida, yuqoridagi ko'rsatkichlar esa umumiy hisoblanadi. O'zgarish — oldingi teng davrga nisbatan. Filialni tanlab, uning to'liq tahlilini ko'ring." />
      </>}

      {tab === 'abc' && <>
        <Grid min={240}>
          <Card title="ABC × XYZ matritsasi" icon="grid">
            <View style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', gap: 4 }}><View style={{ width: 34 }} />{(['X', 'Y', 'Z'] as const).map((x) => <T key={x} w="700" center style={{ flex: 1 }}>{x}</T>)}</View>
              {(['A', 'B', 'C'] as const).map((a) => (
                <View key={a} style={{ flexDirection: 'row', gap: 4 }}>
                  <T w="700" style={{ width: 34, alignSelf: 'center' }}>{a}</T>
                  {(['X', 'Y', 'Z'] as const).map((x) => { const n = r.abc.filter((q) => q.abc === a && q.xyz === x).length; return <View key={x} style={{ flex: 1, height: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(a === 'A' ? t.green : a === 'B' ? t.yellow : t.muted, n ? 0.25 : 0.06) }}><T w="800">{n}</T></View>; })}
                </View>
              ))}
            </View>
            <T sub size={12} style={{ marginTop: 10 }}>A — tushumning 80%, B — keyingi 15%, C — 5%. X — barqaror talab, Y — o'zgaruvchan, Z — tasodifiy. AX/AY mahsulotlar doim zaxirada bo'lishi kerak; CZ — assortimentdan chiqarishga nomzod.</T>
          </Card>
        </Grid>
        <Card><Table columns={abcCols} data={r.abc} rowKey={(a) => a.id} minWidth={760} empty="Davrda savdo yo'q" /></Card>
      </>}

      {tab === 'time' && <>
        <Card title="Hafta kuni × soat (tushum)" icon="calendar-clock" right={r.heatmap.best.v > 0 ? <Badge text={`Eng gavjum: ${WEEKDAYS_SHORT[r.heatmap.best.wd]} ${r.heatmap.best.h}:00`} color={t.primary2} /> : undefined}>
          <View style={{ gap: 3 }}>
            <View style={{ flexDirection: 'row', gap: 3 }}><View style={{ width: 30 }} />{hours.map((h) => <T key={h} size={9.5} sub center style={{ flex: 1 }}>{h}</T>)}</View>
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
              <View key={wd} style={{ flexDirection: 'row', gap: 3 }}>
                <T size={11} sub style={{ width: 30 }}>{WEEKDAYS_SHORT[wd]}</T>
                {hours.map((h) => { const v = r.heatmap.rev[wd][h]; return <View key={h} style={{ flex: 1, height: 22, borderRadius: 4, backgroundColor: alpha(t.primary2, 0.06 + 0.9 * (v / maxHeat)) }} />; })}
              </View>
            ))}
          </View>
          <T sub size={12} style={{ marginTop: 8 }}>Rang qanchalik to'q bo'lsa, shu vaqtda tushum shuncha ko'p. Smena jadvali va yetkazib berish vaqtini shunga moslang.</T>
        </Card>
        <Grid min={280}>
          <Card title="Hafta kunlari" icon="calendar-week">
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => { const v = r.heatmap.byWeekday[wd], mx = Math.max(1, ...r.heatmap.byWeekday); return (
              <View key={wd} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                <T size={12.5} style={{ width: 30 }}>{WEEKDAYS_SHORT[wd]}</T>
                <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: alpha(t.primary, 0.12) }}><View style={{ height: 8, borderRadius: 4, width: `${(v / mx) * 100}%`, backgroundColor: t.primary2 }} /></View>
                <T size={12} style={{ width: 70, textAlign: 'right' }}>{short(v)}</T>
              </View>); })}
          </Card>
          <Card title="Mavsumiylik (prognoz koeffitsiyenti)" icon="sine-wave">
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => <View key={wd} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}><T size={12.5}>{WEEKDAYS_SHORT[wd]}</T><T size={12.5} w="700" color={r.forecast.seasonality[wd] >= 1 ? t.green : t.yellow}>×{r.forecast.seasonality[wd]}</T></View>)}
            <T sub size={12} style={{ marginTop: 6 }}>1 dan katta — o'rtachadan gavjum kun. Prognoz shu koeffitsiyentlar va chiziqli trend asosida tuziladi.</T>
          </Card>
        </Grid>
      </>}

      {tab === 'stock' && <>
        <Grid min={180}>
          <StatCard icon="close-circle-outline" color={t.red} label="Tugagan" value={`${r.stock.filter((s) => s.status === 'stockout').length} ta`} />
          <StatCard icon="timer-sand" color={t.yellow} label="7 kundan kamga yetadi" value={`${r.stock.filter((s) => s.status === 'risk').length} ta`} />
          <StatCard icon="sleep" color={t.muted} label="30 kun sotilmagan" value={`${r.stock.filter((s) => s.status === 'dead').length} ta`} />
          <StatCard icon="snowflake" color={t.primary2} label="Muzlagan kapital" value={money(r.stock.reduce((a, s) => a + s.frozen, 0))} />
        </Grid>
        <Card right={<Pills value={stockF} onChange={(k) => setStockF(k as any)} items={[{ key: 'problem', label: 'Muammoli' }, { key: 'all', label: 'Barchasi' }]} />} title="Zaxira salomatligi" icon="cube-scan">
          <Table columns={stockCols} data={stockRows} rowKey={(s) => s.id} minWidth={760} empty="Muammoli mahsulot yo'q" />
          <Btn small title="Agentlarga buyurtma" icon="account-tie" variant="soft" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => nav.navigate('agents', { tab: 'need' })} />
        </Card>
      </>}

      {tab === 'anom' && (
        <Card title="Anomaliyalar (oxirgi 14 kun)" icon="radar">
          {r.anomalies.length === 0 ? <Empty text="Odatdan tashqari holat topilmadi" icon="check-circle-outline" /> : r.anomalies.map((a: Anomaly, k) => (
            <View key={k} style={{ flexDirection: 'row', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6) }}>
              <Icon name={SEV[a.severity].icon} size={20} color={SEV[a.severity].color} />
              <View style={{ flex: 1 }}><T w="700" size={13.5}>{a.title}</T><T sub size={12.5}>{a.text}</T></View>
              {a.expected !== undefined && a.value !== undefined && a.kind !== 'product_drop' && a.kind !== 'returns' ? <T size={12} sub>{short(a.value)} / ~{short(a.expected)}</T> : null}
            </View>
          ))}
          <T sub size={12} style={{ marginTop: 8 }}>Kunlik tushum o'tgan 4 haftaning shu kunlari medianasi bilan solishtiriladi. Mahsulotlar — oxirgi 14 kun sotuv tezligi oldingi 28 kunga nisbatan.</T>
        </Card>
      )}

      {tab === 'quality' && (
        <Card title={`Ma'lumot sifati: ${r.quality.score}/100`} icon="shield-check-outline">
          <T sub size={12.5} style={{ marginBottom: 8 }}>Hisobot to'g'ri bo'lishi uchun ma'lumotlar to'liq va mos bo'lishi kerak. Quyidagi muammolar hisobot aniqligiga ta'sir qiladi.</T>
          {r.quality.issues.length === 0 ? <Empty text="Muammo topilmadi — hisobot ishonchli" icon="check-decagram-outline" /> : r.quality.issues.map((i) => (
            <View key={i.code} style={{ flexDirection: 'row', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6) }}>
              <Icon name={SEV[i.severity].icon} size={20} color={SEV[i.severity].color} />
              <View style={{ flex: 1, gap: 2 }}>
                <T w="700" size={13.5}>{i.title}: {i.count}</T>
                {i.examples.length ? <T sub size={12}>Masalan: {i.examples.join(', ')}</T> : null}
                <T size={12.5}>{i.fix}</T>
              </View>
            </View>
          ))}
          <Pressable onPress={() => nav.navigate('integrations')}><T size={13} color={t.primary2} style={{ marginTop: 10 }}>Integratsiyalar va import jurnali →</T></Pressable>
        </Card>
      )}
    </Screen>
  );
}
