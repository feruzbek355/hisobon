import React, { useState } from 'react';
import { Pressable, Text as RNText, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as RawSvgText } from 'react-native-svg';
import { alpha, useTheme } from '../theme';
import { short } from '../utils';
import { useLang } from '../i18n';

/** Grafik matnlari ham tanlangan yozuvga (yangi alifbo / kirill) o'giriladi */
const useTr = () => {
  const { tr } = useLang();
  return (children: React.ReactNode) => React.Children.map(children, (c) => (typeof c === 'string' ? tr(c) : c));
};
function Text(props: React.ComponentProps<typeof RNText>) {
  const tr = useTr();
  return <RNText {...props}>{tr(props.children)}</RNText>;
}
function SvgText(props: React.ComponentProps<typeof RawSvgText>) {
  const tr = useTr();
  return <RawSvgText {...props}>{tr(props.children as React.ReactNode)}</RawSvgText>;
}

export type Series = { name: string; data: number[]; color: string; area?: boolean; forecastFrom?: number };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 8 ? 8 : 10;
  return m * p;
}

function useW() {
  const [w, setW] = useState(0);
  return { w, onLayout: (e: any) => setW(e.nativeEvent.layout.width) };
}

const smooth = (pts: [number, number][]) => {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
};

export function Legend({ items }: { items: { name: string; color: string; dashed?: boolean }[] }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
      {items.map((i) => (
        <View key={i.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i.dashed ? 'transparent' : i.color, borderWidth: i.dashed ? 2 : 0, borderColor: i.color, borderStyle: i.dashed ? 'dashed' : 'solid' }} />
          <Text style={{ color: t.sub, fontSize: 12 }}>{i.name}</Text>
        </View>
      ))}
    </View>
  );
}

/** Chiziqli grafik (bir yoki bir nechta qator, maydon bilan) */
export function LineChart({ labels, series, height = 230, format = short, showLastPills = true, maxLabels = 8 }: {
  labels: string[]; series: Series[]; height?: number; format?: (n: number) => string; showLastPills?: boolean; maxLabels?: number;
}) {
  const t = useTheme();
  const { w, onLayout } = useW();
  const [sel, setSel] = useState<number | null>(null);
  const padL = 50, padR = showLastPills ? 64 : 14, padT = 18, padB = 26;
  const all = series.flatMap((s) => s.data);
  const max = niceMax(Math.max(1, ...all) * 1.08);
  const n = labels.length;
  const iw = Math.max(1, w - padL - padR), ih = height - padT - padB;
  const x = (i: number) => padL + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));
  const y = (v: number) => padT + ih - (v / max) * ih;
  // belgilar orasida kamida ~58px bo'lsin (tor ekranda ustma-ust tushmasligi uchun)
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.min(maxLabels, Math.floor(iw / 58)))));
  const gid = React.useId().replace(/:/g, '');
  return (
    <View onLayout={onLayout} style={{ height }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            {series.map((s, si) => (
              <LinearGradient key={si} id={`${gid}g${si}`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={s.color} stopOpacity={t.dark ? 0.45 : 0.28} />
                <Stop offset="1" stopColor={s.color} stopOpacity={0} />
              </LinearGradient>
            ))}
          </Defs>
          {[0, 1, 2, 3, 4].map((k) => {
            const v = (max * k) / 4;
            return (
              <G key={k}>
                <Line x1={padL} x2={w - padR} y1={y(v)} y2={y(v)} stroke={t.border} strokeDasharray={k ? '3,4' : undefined} strokeWidth={1} />
                <SvgText x={padL - 8} y={y(v) + 4} fill={t.sub} fontSize={10.5} textAnchor="end">{format(v)}</SvgText>
              </G>
            );
          })}
          {labels.map((l, i) => (i % step === 0 || i === n - 1) && (n - 1 - i >= step / 2 || i === n - 1) ? (
            <SvgText key={i} x={x(i)} y={height - 6} fill={t.sub} fontSize={10.5} textAnchor="middle">{l}</SvgText>
          ) : null)}
          {series.map((s, si) => {
            const pts = s.data.map((v, i) => [x(i), y(v)] as [number, number]);
            const ff = s.forecastFrom ?? pts.length;
            const solid = pts.slice(0, Math.min(ff + 1, pts.length));
            const dashed = ff < pts.length ? pts.slice(ff) : [];
            const area = s.area && pts.length > 1 ? `${smooth(pts)} L${pts[pts.length - 1][0]},${padT + ih} L${pts[0][0]},${padT + ih} Z` : '';
            return (
              <G key={si}>
                {area ? <Path d={area} fill={`url(#${gid}g${si})`} /> : null}
                <Path d={smooth(solid)} stroke={s.color} strokeWidth={2.5} fill="none" />
                {dashed.length > 1 && <Path d={smooth(dashed)} stroke={s.color} strokeWidth={2.5} fill="none" strokeDasharray="6,5" />}
                {n <= 40 && pts.map((p, i) => (
                  <Circle key={i} cx={p[0]} cy={p[1]} r={sel === i ? 5 : 3} fill={i >= ff ? t.card : s.color} stroke={s.color} strokeWidth={i >= ff ? 2 : 0} />
                ))}
              </G>
            );
          })}
          {sel !== null && <Line x1={x(sel)} x2={x(sel)} y1={padT} y2={padT + ih} stroke={alpha(t.primary2, 0.6)} strokeDasharray="3,3" />}
          {showLastPills && n > 0 && series.map((s, si) => {
            const v = s.data[n - 1] ?? 0;
            const yy = Math.max(padT + 8, Math.min(padT + ih - 8, y(v)));
            const label = format(v);
            const pw = Math.max(44, label.length * 6.4 + 12);
            return (
              <G key={`p${si}`}>
                <Rect x={w - padR + 6} y={yy - 10 + si * 0} width={pw > padR - 8 ? padR - 8 : pw} height={20} rx={6} fill={s.color} />
                <SvgText x={w - padR + 6 + Math.min(pw, padR - 8) / 2} y={yy + 4} fill="#fff" fontSize={10.5} fontWeight="bold" textAnchor="middle">{label}</SvgText>
              </G>
            );
          })}
        </Svg>
      )}
      {w > 0 && n > 0 && (
        <Pressable style={{ position: 'absolute', left: padL - 10, top: padT, width: iw + 20, height: ih }}
          onPress={(e) => {
            const lx = e.nativeEvent.locationX - 10;
            const i = n <= 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round((lx * (n - 1)) / iw)));
            setSel(sel === i ? null : i);
          }} />
      )}
      {sel !== null && w > 0 && (
        <View pointerEvents="none" style={{
          position: 'absolute', top: 4, left: Math.min(Math.max(x(sel) - 70, 0), w - 150), width: 150, padding: 8, borderRadius: 10,
          backgroundColor: t.dark ? '#0F0E2E' : '#1E1B4B', borderWidth: 1, borderColor: alpha(t.primary2, 0.6),
        }}>
          <Text style={{ color: '#fff', fontSize: 11.5, fontWeight: '700', marginBottom: 3 }}>{labels[sel]}</Text>
          {series.map((s) => (
            <View key={s.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: s.color }} />
              <Text style={{ color: '#ddd', fontSize: 11 }} numberOfLines={1}>{s.name}: {format(s.data[sel] ?? 0)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** Ustunli grafik (guruhlangan), ixtiyoriy chiziq bilan */
export function BarChart({ labels, series, line, height = 230, format = short, valueLabels, highlightLast }: {
  labels: string[]; series: Series[]; line?: Series; height?: number; format?: (n: number) => string; valueLabels?: boolean; highlightLast?: boolean;
}) {
  const t = useTheme();
  const { w, onLayout } = useW();
  const [sel, setSel] = useState<number | null>(null);
  const padL = 50, padR = 12, padT = valueLabels ? 24 : 14, padB = 26;
  const all = [...series.flatMap((s) => s.data), ...(line ? line.data : [])];
  const max = niceMax(Math.max(1, ...all) * 1.05);
  const n = labels.length;
  const iw = Math.max(1, w - padL - padR), ih = height - padT - padB;
  const slot = iw / Math.max(1, n);
  const bw = Math.min(38, (slot * 0.62) / series.length);
  const y = (v: number) => padT + ih - (Math.max(0, v) / max) * ih;
  const cx = (i: number) => padL + slot * i + slot / 2;
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.min(10, Math.floor(iw / 50)))));
  const gid = React.useId().replace(/:/g, '');
  return (
    <View onLayout={onLayout} style={{ height }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            {series.map((s, si) => (
              <LinearGradient key={si} id={`${gid}b${si}`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={s.color} stopOpacity={1} />
                <Stop offset="1" stopColor={s.color} stopOpacity={0.55} />
              </LinearGradient>
            ))}
          </Defs>
          {[0, 1, 2, 3, 4].map((k) => {
            const v = (max * k) / 4;
            return (
              <G key={k}>
                <Line x1={padL} x2={w - padR} y1={y(v)} y2={y(v)} stroke={t.border} strokeDasharray={k ? '3,4' : undefined} />
                <SvgText x={padL - 8} y={y(v) + 4} fill={t.sub} fontSize={10.5} textAnchor="end">{format(v)}</SvgText>
              </G>
            );
          })}
          {labels.map((l, i) => (
            <G key={i}>
              {series.map((s, si) => {
                const v = s.data[i] ?? 0;
                const bx = cx(i) - (bw * series.length) / 2 + si * bw + 1;
                const isLast = highlightLast && i === n - 1;
                return (
                  <G key={si}>
                    <Rect x={bx} y={y(v)} width={Math.max(2, bw - 2)} height={Math.max(0, padT + ih - y(v))} rx={Math.min(6, bw / 3)}
                      fill={`url(#${gid}b${si})`} opacity={sel === null || sel === i ? (highlightLast && !isLast && series.length === 1 ? 0.75 : 1) : 0.45} />
                    {valueLabels && series.length === 1 && v > 0 && (
                      <SvgText x={bx + bw / 2 - 1} y={y(v) - 6} fill={t.text} fontSize={10.5} fontWeight="bold" textAnchor="middle">{format(v)}</SvgText>
                    )}
                  </G>
                );
              })}
              {(i % step === 0 || i === n - 1) && <SvgText x={cx(i)} y={height - 6} fill={t.sub} fontSize={10.5} textAnchor="middle">{l}</SvgText>}
            </G>
          ))}
          {line && line.data.length > 1 && (
            <G>
              <Path d={line.data.map((v, i) => `${i ? 'L' : 'M'}${cx(i)},${y(v)}`).join(' ')} stroke={line.color} strokeWidth={2.5} fill="none" />
              {line.data.map((v, i) => <Circle key={i} cx={cx(i)} cy={y(v)} r={4.5} fill={t.card} stroke={line.color} strokeWidth={2.5} />)}
            </G>
          )}
        </Svg>
      )}
      {w > 0 && n > 0 && (
        <Pressable style={{ position: 'absolute', left: padL, top: padT, width: iw, height: ih }}
          onPress={(e) => { const i = Math.max(0, Math.min(n - 1, Math.floor(e.nativeEvent.locationX / slot))); setSel(sel === i ? null : i); }} />
      )}
      {sel !== null && w > 0 && (
        <View pointerEvents="none" style={{
          position: 'absolute', top: 2, left: Math.min(Math.max(cx(sel) - 75, 0), w - 150), width: 150, padding: 8, borderRadius: 10,
          backgroundColor: t.dark ? '#0F0E2E' : '#1E1B4B', borderWidth: 1, borderColor: alpha(t.primary2, 0.6),
        }}>
          <Text style={{ color: '#fff', fontSize: 11.5, fontWeight: '700', marginBottom: 3 }}>{labels[sel]}</Text>
          {[...series, ...(line ? [line] : [])].map((s) => (
            <View key={s.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: s.color }} />
              <Text style={{ color: '#ddd', fontSize: 11 }} numberOfLines={1}>{s.name}: {format(s.data[sel] ?? 0)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export type Slice = { label: string; value: number; color: string };

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0},${y0} A${r},${r} 0 ${large} 1 ${x1},${y1}`;
}

/** Halqa (donut) diagramma */
export function Donut({ data, size = 170, thickness = 22, center, centerSub }: { data: Slice[]; size?: number; thickness?: number; center?: string; centerSub?: string }) {
  const t = useTheme();
  const total = data.reduce((a, d) => a + Math.max(0, d.value), 0);
  const r = (size - thickness) / 2;
  const c = size / 2;
  let a = -Math.PI / 2;
  const gap = data.filter((d) => d.value > 0).length > 1 ? 0.025 : 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={c} cy={c} r={r} stroke={t.dark ? '#22215A' : '#EEEBF8'} strokeWidth={thickness} fill="none" />
        {total > 0 && data.map((d, i) => {
          if (d.value <= 0) return null;
          const sweep = (d.value / total) * Math.PI * 2;
          const a0 = a + gap / 2;
          const a1 = a + sweep - gap / 2;
          a += sweep;
          if (sweep >= Math.PI * 2 - 0.001) return <Circle key={i} cx={c} cy={c} r={r} stroke={d.color} strokeWidth={thickness} fill="none" />;
          return <Path key={i} d={arc(c, c, r, a0, Math.max(a0 + 0.001, a1))} stroke={d.color} strokeWidth={thickness} fill="none" />;
        })}
      </Svg>
      {center ? <Text style={{ color: t.text, fontWeight: '800', fontSize: size > 150 ? 18 : 14, textAlign: 'center' }}>{center}</Text> : null}
      {centerSub ? <Text style={{ color: t.sub, fontSize: 11.5, textAlign: 'center', marginTop: 2, maxWidth: size - thickness * 2 - 8 }}>{centerSub}</Text> : null}
    </View>
  );
}

/** Donut + legenda */
export function DonutLegend({ data, center, centerSub, size = 160, format, showValue = true }: {
  data: Slice[]; center?: string; centerSub?: string; size?: number; format?: (n: number) => string; showValue?: boolean;
}) {
  const t = useTheme();
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, flexWrap: 'wrap', justifyContent: 'center' }}>
      <Donut data={data} size={size} center={center} centerSub={centerSub} thickness={size * 0.13} />
      <View style={{ flex: 1, minWidth: 170, gap: 9 }}>
        {data.map((d) => (
          <View key={d.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: d.color }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontSize: 12.5 }} numberOfLines={1}>{d.label}</Text>
              {showValue && format ? <Text style={{ color: t.sub, fontSize: 11 }}>{format(d.value)}</Text> : null}
            </View>
            <Text style={{ color: t.text, fontSize: 12.5, fontWeight: '700' }}>{total ? ((d.value / total) * 100).toFixed(1) : '0.0'}%</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function Sparkline({ data, color, height = 30 }: { data: number[]; color: string; height?: number }) {
  const { w, onLayout } = useW();
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const pts = data.map((v, i) => [(i * w) / Math.max(1, data.length - 1), height - 3 - ((v - min) / Math.max(1, max - min)) * (height - 6)] as [number, number]);
  const gid = React.useId().replace(/:/g, '');
  return (
    <View onLayout={onLayout} style={{ height }}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id={`${gid}s`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.35} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={`${smooth(pts)} L${w},${height} L0,${height} Z`} fill={`url(#${gid}s)`} />
          <Path d={smooth(pts)} stroke={color} strokeWidth={2} fill="none" />
        </Svg>
      )}
    </View>
  );
}

export function HBar({ label, value, max, color, right, sub }: { label: string; value: number; max: number; color: string; right?: string; sub?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 5, paddingVertical: 5 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ color: t.text, fontSize: 12.5, flex: 1 }} numberOfLines={1}>{label}</Text>
        {right ? <Text style={{ color: t.text, fontSize: 12.5, fontWeight: '700' }}>{right}</Text> : null}
      </View>
      <View style={{ height: 8, borderRadius: 8, backgroundColor: t.dark ? '#25245A' : '#ECE9F6', overflow: 'hidden' }}>
        <View style={{ width: `${Math.min(100, max ? (value / max) * 100 : 0)}%`, height: 8, borderRadius: 8, backgroundColor: color }} />
      </View>
      {sub ? <Text style={{ color: t.sub, fontSize: 11 }}>{sub}</Text> : null}
    </View>
  );
}
