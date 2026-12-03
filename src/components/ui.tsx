import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, KeyboardTypeOptions, Modal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput,
  TextStyle, View, ViewStyle, useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha, useTheme } from '../theme';
import { fmt, parseDate, fmtISO } from '../utils';
import { Sparkline } from './charts';
import { useLang } from '../i18n';

// ================= Asosiy =================
export function Icon({ name, size = 20, color, style }: { name: any; size?: number; color?: string; style?: any }) {
  const t = useTheme();
  return <MaterialCommunityIcons name={name} size={size} color={color || t.text} style={style} />;
}

export function T({ children, style, size = 14, w, color, sub, numberOfLines, center }: {
  children: React.ReactNode; style?: StyleProp<TextStyle>; size?: number; w?: '400' | '500' | '600' | '700' | '800'; color?: string; sub?: boolean; numberOfLines?: number; center?: boolean;
}) {
  const t = useTheme();
  const { lang, tr } = useLang();
  const content = lang === 'latn' ? children : React.Children.map(children, (c) => (typeof c === 'string' ? tr(c) : c));
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: color || (sub ? t.sub : t.text), fontSize: size, fontWeight: w || '400', textAlign: center ? 'center' : undefined }, style]}>
      {content}
    </Text>
  );
}

export function useWide() {
  const { width, height } = useWindowDimensions();
  return { width, height, wide: width >= 1024, mid: width >= 700, phone: width < 700, short: height < 1000 };
}

export function Card({ children, style, title, icon, iconColor, right, pad = 16 }: {
  children?: React.ReactNode; style?: StyleProp<ViewStyle>; title?: string; icon?: string; iconColor?: string; right?: React.ReactNode; pad?: number;
  grow?: number; basis?: number;
}) {
  const t = useTheme();
  return (
    <View style={[{
      backgroundColor: t.card, borderRadius: 16, borderWidth: 1, borderColor: t.border, padding: pad,
      ...(t.dark ? {} : { shadowColor: '#6D5BD0', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 }),
    }, style]}>
      {(title || right) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minWidth: 140 }}>
            {icon && <Icon name={icon} size={20} color={iconColor || t.primary2} />}
            {title && <T size={16} w="700" numberOfLines={2} style={{ flexShrink: 1 }}>{title}</T>}
          </View>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

/** Moslashuvchan to'r: bolalar `basis` (min kenglik) va `grow` bilan */
export function Grid({ children, min = 260, gap = 14, style }: { children: React.ReactNode; min?: number; gap?: number; style?: StyleProp<ViewStyle> }) {
  const items = React.Children.toArray(children).filter(Boolean) as React.ReactElement<any>[];
  const { phone } = useWide();
  const half = phone && min <= 230; // statistik kartalar telefonda 2 ustunda
  const g = phone ? Math.min(gap, 10) : gap;
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: g }, style]}>
      {items.map((c, i) => (
        <View key={i} style={{ flexGrow: c.props?.grow ?? 1, flexShrink: 1, flexBasis: half ? '45%' : phone ? '100%' : c.props?.basis ?? min, maxWidth: '100%', minWidth: 0 }}>
          {c}
        </View>
      ))}
    </View>
  );
}

export function IconBox({ icon, color, size = 44, solid, radius = 12 }: { icon: string; color: string; size?: number; solid?: boolean; radius?: number }) {
  const t = useTheme();
  const isSolid = solid ?? true;
  if (isSolid) {
    return (
      <LinearGradient colors={[color, alpha(color, 0.75)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ width: size, height: size, borderRadius: radius, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={size * 0.52} color="#fff" />
      </LinearGradient>
    );
  }
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: alpha(color, t.dark ? 0.2 : 0.12), alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.52} color={color} />
    </View>
  );
}

export function Delta({ value, invert, suffix = '', size = 12, digits = 1 }: { value: number; invert?: boolean; suffix?: string; size?: number; digits?: number }) {
  const t = useTheme();
  const good = invert ? value <= 0 : value >= 0;
  const c = Math.abs(value) < 0.05 ? t.sub : good ? t.green : t.red;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      <Icon name={value >= 0 ? 'arrow-top-right' : 'arrow-bottom-right'} size={size + 2} color={c} />
      <T size={size} w="600" color={c}>{`${value > 0 ? '+' : ''}${value.toFixed(digits)}%`}</T>
      {suffix ? <T size={size - 1} sub>{` ${suffix}`}</T> : null}
    </View>
  );
}

export function StatCard({ icon, color, label, value, delta, invert, sub, spark, onPress, grow, basis }: {
  icon: string; color: string; label: string; value: string; delta?: number; invert?: boolean; sub?: React.ReactNode; spark?: number[]; onPress?: () => void; grow?: number; basis?: number;
}) {
  const t = useTheme();
  const { phone } = useWide();
  if (phone) {
    const body = (
      <View style={{
        borderRadius: 14, padding: 11, borderWidth: 1, overflow: 'hidden', minHeight: 112, gap: 4,
        borderColor: t.dark ? alpha(color, 0.45) : t.border, backgroundColor: t.dark ? alpha(color, 0.1) : t.card,
      }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <IconBox icon={icon} color={color} size={32} radius={9} />
          {delta !== undefined ? <Delta value={delta} invert={invert} size={11} /> : null}
        </View>
        <T size={11.5} sub numberOfLines={2} style={{ marginTop: 2 }}>{label}</T>
        <T size={value.length > 15 ? 13.5 : value.length > 11 ? 15 : 17} w="800" numberOfLines={1}>{value}</T>
        {sub ? (typeof sub === 'string' ? <T size={10.5} sub numberOfLines={1}>{sub}</T> : sub) : null}
        {spark && spark.length > 1 && <View style={{ marginHorizontal: -4, marginTop: 'auto' }}><Sparkline data={spark} color={color} height={20} /></View>}
      </View>
    );
    return onPress ? <Pressable onPress={onPress} style={{ flex: 1 }}>{body}</Pressable> : body;
  }
  const body = (
    <View style={{
      borderRadius: 16, padding: 14, borderWidth: 1, overflow: 'hidden', minHeight: 86,
      borderColor: t.dark ? alpha(color, 0.45) : t.border,
      backgroundColor: t.dark ? alpha(color, 0.1) : t.card,
    }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <IconBox icon={icon} color={color} size={46} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={12.5} sub numberOfLines={1}>{label}</T>
          <T size={value.length > 17 ? 15 : value.length > 13 ? 17 : 19} w="800" numberOfLines={1} style={{ marginTop: 2 }}>{value}</T>
          {delta !== undefined && <View style={{ marginTop: 3 }}><Delta value={delta} invert={invert} /></View>}
          {sub ? (typeof sub === 'string' ? <T size={11.5} sub numberOfLines={1} style={{ marginTop: 3 }}>{sub}</T> : sub) : null}
        </View>
      </View>
      {spark && spark.length > 1 && (
        <View style={{ marginTop: 6, marginHorizontal: -4 }}>
          <Sparkline data={spark} color={color} height={30} />
        </View>
      )}
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{body}</Pressable> : body;
}

export function Badge({ text, color, icon, solid }: { text: string; color: string; icon?: string; solid?: boolean }) {
  const t = useTheme();
  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', maxWidth: '100%', flexShrink: 1, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8,
      backgroundColor: solid ? color : alpha(color, t.dark ? 0.2 : 0.12), borderWidth: 1, borderColor: alpha(color, 0.35),
    }}>
      {icon && <Icon name={icon} size={13} color={solid ? '#fff' : color} />}
      <T size={11.5} w="600" color={solid ? '#fff' : color} numberOfLines={1} style={{ flexShrink: 1 }}>{text}</T>
    </View>
  );
}

type BtnVariant = 'primary' | 'outline' | 'ghost' | 'success' | 'danger' | 'soft';
/** PageHeader ichida (telefonda) tugmalarni avtomatik kichik qilish uchun */
const BtnSmall = createContext(false);
export function Btn({ title, icon, onPress, variant = 'primary', small, style, color, disabled, loading, iconRight }: {
  title?: string; icon?: string; onPress?: () => void; variant?: BtnVariant; small?: boolean; style?: StyleProp<ViewStyle>; color?: string; disabled?: boolean; loading?: boolean; iconRight?: string;
}) {
  const t = useTheme();
  const ctxSmall = useContext(BtnSmall);
  small = small ?? ctxSmall;
  const h = small ? 34 : 42;
  const base = color || (variant === 'success' ? t.green : variant === 'danger' ? t.red : t.primary);
  const fg = variant === 'primary' || variant === 'success' || variant === 'danger' ? '#fff' : variant === 'ghost' ? t.text : base === t.primary ? (t.dark ? '#C4B5FD' : t.primary) : base;
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, height: h, paddingHorizontal: title ? (small ? 12 : 16) : 0, width: title ? undefined : h }}>
      {loading ? <ActivityIndicator color={fg} size="small" /> : icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} /> : null}
      {title ? <T size={small ? 12.5 : 14} w="600" color={fg} numberOfLines={1}>{title}</T> : null}
      {iconRight ? <Icon name={iconRight} size={small ? 16 : 18} color={fg} /> : null}
    </View>
  );
  const wrap: ViewStyle = { borderRadius: 11, overflow: 'hidden', opacity: disabled ? 0.5 : 1 };
  return (
    <Pressable onPress={disabled || loading ? undefined : onPress} style={({ pressed }) => [wrap, { transform: [{ scale: pressed ? 0.98 : 1 }] }, style]}>
      {variant === 'primary' && !color ? (
        <LinearGradient colors={[t.primary, t.primary2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>{content}</LinearGradient>
      ) : (
        <View style={{
          backgroundColor: variant === 'outline' || variant === 'ghost' ? (variant === 'ghost' ? (t.dark ? t.card2 : t.card) : 'transparent') : variant === 'soft' ? alpha(base, t.dark ? 0.18 : 0.1) : base,
          borderWidth: variant === 'outline' || variant === 'ghost' || variant === 'soft' ? 1 : 0,
          borderColor: variant === 'ghost' ? t.border : alpha(base, 0.5), borderRadius: 11,
        }}>
          {content}
        </View>
      )}
    </Pressable>
  );
}

export function Input({ label, value, onChangeText, placeholder, icon, secure, keyboardType, multiline, style, error, right, editable = true, autoFocus }: {
  label?: string; value: string; onChangeText?: (s: string) => void; placeholder?: string; icon?: string; secure?: boolean; keyboardType?: KeyboardTypeOptions;
  multiline?: boolean; style?: StyleProp<ViewStyle>; error?: string; right?: React.ReactNode; editable?: boolean; autoFocus?: boolean;
}) {
  const t = useTheme();
  const [show, setShow] = useState(false);
  const [focus, setFocus] = useState(false);
  const { tr } = useLang();
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? <T size={12.5} sub w="500">{label}</T> : null}
      <View style={{
        flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, borderRadius: 11,
        backgroundColor: t.input, borderWidth: 1, borderColor: error ? t.red : focus ? t.primary2 : t.border,
      }}>
        {icon ? <Icon name={icon} size={18} color={t.sub} style={multiline ? { marginTop: 12 } : undefined} /> : null}
        <TextInput
          value={value} onChangeText={onChangeText} placeholder={placeholder ? tr(placeholder) : placeholder} placeholderTextColor={t.muted} editable={editable} autoFocus={autoFocus}
          secureTextEntry={secure && !show} keyboardType={keyboardType} multiline={multiline} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          style={[{ flex: 1, color: t.text, fontSize: 14, paddingVertical: 10, minWidth: 0 }, multiline && { minHeight: 70, textAlignVertical: 'top' }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
        />
        {secure ? (
          <Pressable onPress={() => setShow(!show)} hitSlop={8}><Icon name={show ? 'eye-outline' : 'eye-off-outline'} size={18} color={t.sub} /></Pressable>
        ) : null}
        {right}
      </View>
      {error ? <T size={11.5} color={t.red}>{error}</T> : null}
    </View>
  );
}

export type Opt = { label: string; value: string; icon?: string; color?: string };
export function Select({ label, value, options, onChange, icon, placeholder = 'Tanlang', style, compact }: {
  label?: string; value: string; options: Opt[]; onChange: (v: string) => void; icon?: string; placeholder?: string; style?: StyleProp<ViewStyle>; compact?: boolean;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const cur = options.find((o) => o.value === value);
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? <T size={12.5} sub w="500">{label}</T> : null}
      <Pressable onPress={() => setOpen(true)} style={{
        flexDirection: 'row', alignItems: 'center', gap: 8, height: compact ? 38 : 44, paddingHorizontal: 12, borderRadius: 11,
        backgroundColor: t.input, borderWidth: 1, borderColor: t.border,
      }}>
        {(cur?.icon || icon) ? <Icon name={cur?.icon || icon} size={17} color={cur?.color || t.sub} /> : null}
        <T size={13.5} numberOfLines={1} style={{ flex: 1 }} color={cur ? t.text : t.muted}>{cur?.label || placeholder}</T>
        <Icon name="chevron-down" size={18} color={t.sub} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label || placeholder} width={420}>
        <ScrollView style={{ maxHeight: 420 }}>
          {options.map((o) => (
            <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }}
              style={({ hovered }: any) => ({
                flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 10,
                backgroundColor: o.value === value ? alpha(t.primary, 0.18) : hovered ? alpha(t.primary, 0.08) : 'transparent',
              })}>
              {o.icon ? <Icon name={o.icon} size={18} color={o.color || t.sub} /> : null}
              <T size={14} style={{ flex: 1 }}>{o.label}</T>
              {o.value === value ? <Icon name="check" size={18} color={t.primary2} /> : null}
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}

export function Toggle({ value, onChange, color }: { value: boolean; onChange: (v: boolean) => void; color?: string }) {
  const t = useTheme();
  const anim = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: value ? 1 : 0, duration: 160, useNativeDriver: false }).start();
  }, [value]);
  return (
    <Pressable onPress={() => onChange(!value)} hitSlop={6}>
      <View style={{ width: 44, height: 24, borderRadius: 12, backgroundColor: value ? color || t.primary : t.dark ? '#2E2D5E' : '#D6D3E8', justifyContent: 'center' }}>
        <Animated.View style={{
          width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', position: 'absolute',
          left: anim.interpolate({ inputRange: [0, 1], outputRange: [3, 23] }),
        }} />
      </View>
    </Pressable>
  );
}

export function Pills({ items, value, onChange, style }: { items: { key: string; label: string; color?: string }[]; value: string; onChange: (k: string) => void; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ flexGrow: 0 }, style]} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable key={it.key} onPress={() => onChange(it.key)} style={{ borderRadius: 11, overflow: 'hidden' }}>
            {on ? (
              <LinearGradient colors={[t.primary, t.primary2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ paddingHorizontal: 16, height: 36, justifyContent: 'center' }}>
                <T size={13} w="600" color="#fff">{it.label}</T>
              </LinearGradient>
            ) : (
              <View style={{ paddingHorizontal: 16, height: 36, justifyContent: 'center', backgroundColor: t.dark ? t.card2 : t.card, borderWidth: 1, borderColor: t.border, borderRadius: 11 }}>
                <T size={13} w="500" color={it.color || t.sub}>{it.label}</T>
              </View>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Progress({ value, color, height = 8, track }: { value: number; color?: string; height?: number; track?: string }) {
  const t = useTheme();
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track || (t.dark ? '#25245A' : '#ECE9F6'), overflow: 'hidden' }}>
      <View style={{ width: `${v * 100}%`, height, borderRadius: height, backgroundColor: color || t.primary }} />
    </View>
  );
}

const AV_COLORS = ['#3B82F6', '#06B6D4', '#94A3B8', '#22C55E', '#14B8A6', '#EC4899', '#F59E0B', '#8B5CF6', '#EF4444'];
export function Avatar({ name, size = 34, color }: { name: string; size?: number; color?: string }) {
  const ini = name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const c = color || AV_COLORS[h % AV_COLORS.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2.6, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.38 }}>{ini}</Text>
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ height: 1, backgroundColor: t.border, marginVertical: 8 }, style]} />;
}

export function Empty({ text = "Ma'lumot yo'q", icon = 'inbox-outline' }: { text?: string; icon?: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: 24, gap: 8 }}>
      <Icon name={icon} size={36} color={t.muted} />
      <T sub size={13}>{text}</T>
    </View>
  );
}

export function KV({ k, v, icon, color, bold }: { k: string; v: React.ReactNode; icon?: string; color?: string; bold?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 10 }}>
      {icon ? <IconBox icon={icon} color={color || t.primary} size={30} radius={9} solid={false} /> : null}
      <T sub size={13} style={{ flex: 1 }}>{k}</T>
      {typeof v === 'string' ? <T size={13.5} w={bold ? '800' : '700'} color={color && bold ? color : undefined}>{v}</T> : v}
    </View>
  );
}

export function RankDot({ n }: { n: number }) {
  const colors = ['#F59E0B', '#94A3B8', '#B45309'];
  const c = colors[n - 1] || '#6366F1';
  return (
    <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: alpha(c, 0.25), borderWidth: 1, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c, fontWeight: '800', fontSize: 12 }}>{n}</Text>
    </View>
  );
}

// ================= Jadval =================
export type Col<R> = { key: string; title: string; flex?: number; width?: number; align?: 'left' | 'right' | 'center'; render?: (r: R, i: number) => React.ReactNode };
export function Table<R>({ columns, data, onRowPress, minWidth = 700, selectedKey, rowKey, empty, startIndex = 0, highlight }: {
  columns: Col<R>[]; data: R[]; onRowPress?: (r: R) => void; minWidth?: number; selectedKey?: string; rowKey?: (r: R, i: number) => string; empty?: string; startIndex?: number;
  highlight?: (r: R) => string | undefined;
}) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const { phone } = useWide();
  // Gorizontal scroll yo'q: tor joyda ustunlar siqiladi, juda tor bo'lsa kartochka ko'rinishi
  const scale = w > 0 ? Math.min(1, w / minWidth) : 1;
  if (phone || (w > 0 && scale < 0.6)) return <View onLayout={(e) => setW(e.nativeEvent.layout.width)}><TableCards columns={columns} data={data} onRowPress={onRowPress} selectedKey={selectedKey} rowKey={rowKey} empty={empty} startIndex={startIndex} highlight={highlight} /></View>;
  const tight = scale < 1;
  if (tight) columns = columns.filter((c) => c.title !== '#');
  const cell = (c: Col<R>) => ({
    flex: c.width ? undefined : c.flex ?? 1, width: c.width ? (!c.title || /^Amal/.test(c.title) ? c.width : Math.max(32, Math.round(c.width * (tight ? Math.max(scale, 0.8) : 1)))) : undefined,
    paddingHorizontal: tight ? 5 : 8, minWidth: 0, overflow: 'hidden',
    alignItems: c.align === 'right' ? 'flex-end' : c.align === 'center' ? 'center' : 'flex-start',
  }) as ViewStyle;
  const fs = tight ? 12 : 13;
  const inner = (
    <View style={{ width: '100%' }}>
      <View style={{ flexDirection: 'row', paddingVertical: 10, borderBottomWidth: 1, borderColor: t.border, backgroundColor: t.dark ? 'transparent' : t.card2, borderRadius: t.dark ? 0 : 8 }}>
        {columns.map((c) => (
          <View key={c.key} style={cell(c)}><T size={tight ? 11 : 12} sub w="600" numberOfLines={tight ? 2 : 1}>{c.title}</T></View>
        ))}
      </View>
      {data.length === 0 ? <Empty text={empty} /> : data.map((r, i) => {
        const k = rowKey ? rowKey(r, i) : String(i);
        const hl = highlight?.(r);
        return (
          <Pressable key={k} onPress={onRowPress ? () => onRowPress(r) : undefined}
            style={({ hovered }: any) => ({
              flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 6, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6),
              backgroundColor: selectedKey === k ? alpha(t.primary, 0.16) : hl ? alpha(hl, 0.08) : hovered && onRowPress ? alpha(t.primary, 0.06) : 'transparent',
              borderRadius: selectedKey === k ? 10 : 0,
            })}>
            {columns.map((c) => (
              <View key={c.key} style={cell(c)}>
                {c.render ? (() => {
                  const v = c.render(r, i + startIndex);
                  return typeof v === 'string' || typeof v === 'number' ? <T size={fs} numberOfLines={tight ? 2 : 1}>{v}</T> : v;
                })() : <T size={fs} numberOfLines={tight ? 2 : 1}>{String((r as any)[c.key] ?? '')}</T>}
              </View>
            ))}
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {inner}
    </View>
  );
}

/** Telefon uchun: har bir qator alohida kartochka (sarlavha + kalit-qiymat juftliklari) */
function TableCards<R>({ columns, data, onRowPress, selectedKey, rowKey, empty, startIndex = 0, highlight }: {
  columns: Col<R>[]; data: R[]; onRowPress?: (r: R) => void; selectedKey?: string; rowKey?: (r: R, i: number) => string; empty?: string; startIndex?: number; highlight?: (r: R) => string | undefined;
}) {
  const t = useTheme();
  const cols = columns.filter((c) => c.title !== '#');
  const isAction = (c: Col<R>) => !c.title || /^Amal/.test(c.title);
  const head = cols.find((c) => !isAction(c));
  const rest = cols.filter((c) => c !== head && !isAction(c));
  const actions = cols.filter(isAction);
  const show = (c: Col<R>, r: R, i: number) => {
    const v = c.render ? c.render(r, i + startIndex) : String((r as any)[c.key] ?? '');
    return typeof v === 'string' || typeof v === 'number' ? <T size={13} w="600" numberOfLines={2}>{v}</T> : v;
  };
  if (!data.length) return <Empty text={empty} />;
  return (
    <View style={{ gap: 8 }}>
      {data.map((r, i) => {
        const k = rowKey ? rowKey(r, i) : String(i);
        const hl = highlight?.(r);
        return (
          <Pressable key={k} onPress={onRowPress ? () => onRowPress(r) : undefined}
            style={{ padding: 12, borderRadius: 12, borderWidth: 1, gap: 8, borderColor: selectedKey === k ? t.primary2 : hl ? alpha(hl, 0.5) : t.border, backgroundColor: selectedKey === k ? alpha(t.primary, 0.12) : hl ? alpha(hl, 0.06) : t.dark ? t.card2 : t.card }}>
            {head && <View>{show(head, r, i)}</View>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, columnGap: 10 }}>
              {rest.map((c) => (
                <View key={c.key} style={{ flexBasis: '46%', flexGrow: 1, minWidth: 0, gap: 2 }}>
                  <T size={11} sub numberOfLines={1}>{c.title}</T>
                  {show(c, r, i)}
                </View>
              ))}
            </View>
            {actions.length > 0 && <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>{actions.map((c) => <View key={c.key}>{show(c, r, i)}</View>)}</View>}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  const t = useTheme();
  if (pages <= 1) return null;
  const nums: (number | '…')[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i <= 3 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  }
  const B = ({ label, on, onPress }: { label: React.ReactNode; on?: boolean; onPress?: () => void }) => (
    <Pressable onPress={onPress} style={{
      minWidth: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6,
      backgroundColor: on ? t.primary : t.dark ? t.card2 : t.card, borderWidth: 1, borderColor: on ? t.primary : t.border,
    }}>
      {typeof label === 'string' || typeof label === 'number' ? <T size={12.5} w="600" color={on ? '#fff' : t.text}>{label}</T> : label}
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <B label={<Icon name="chevron-left" size={18} />} onPress={() => onChange(Math.max(1, page - 1))} />
      {nums.map((n, i) => n === '…' ? <T key={`e${i}`} sub>…</T> : <B key={n} label={n} on={n === page} onPress={() => onChange(n)} />)}
      <B label={<Icon name="chevron-right" size={18} />} onPress={() => onChange(Math.min(pages, page + 1))} />
    </View>
  );
}

export function usePaged<R>(rows: R[], per: number) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / per));
  const p = Math.min(page, pages);
  return { page: p, pages, setPage, slice: rows.slice((p - 1) * per, p * per), offset: (p - 1) * per };
}

// ================= Modal =================
export function Sheet({ visible, onClose, title, children, width = 520, footer, subtitle }: {
  visible: boolean; onClose: () => void; title?: string; children: React.ReactNode; width?: number; footer?: React.ReactNode; subtitle?: string;
}) {
  const t = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const full = W < 600;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.overlay, alignItems: 'center', justifyContent: full ? 'flex-end' : 'center', padding: full ? 0 : 20 }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={{
          width: full ? '100%' : Math.min(width, W - 40), maxHeight: full ? H * 0.92 : H - 60, backgroundColor: t.card, borderRadius: 20,
          borderBottomLeftRadius: full ? 0 : 20, borderBottomRightRadius: full ? 0 : 20, borderWidth: 1, borderColor: t.border, overflow: 'hidden',
        }}>
          {title ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', padding: 18, paddingBottom: 12, gap: 10 }}>
              <View style={{ flex: 1 }}>
                <T size={17} w="700">{title}</T>
                {subtitle ? <T size={12.5} sub style={{ marginTop: 2 }}>{subtitle}</T> : null}
              </View>
              <Pressable onPress={onClose} hitSlop={10} style={{ padding: 4, borderRadius: 8, backgroundColor: t.card2 }}><Icon name="close" size={20} color={t.sub} /></Pressable>
            </View>
          ) : null}
          <ScrollView contentContainerStyle={{ padding: full ? 16 : 18, paddingTop: title ? 4 : 18, paddingBottom: full ? 28 : 18 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {footer ? <View style={{ padding: 14, borderTopWidth: 1, borderColor: t.border, flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>{footer}</View> : null}
        </View>
      </View>
      {/* oyna ochiq bo'lsa ham xabarlar ko'rinsin */}
      <ToastLayer />
    </Modal>
  );
}

export type Field = {
  key: string; label: string; type?: 'text' | 'number' | 'money' | 'select' | 'date' | 'phone' | 'toggle' | 'multiline' | 'password' | 'email';
  options?: Opt[]; placeholder?: string; required?: boolean; half?: boolean; icon?: string;
};

/** Umumiy forma modali — maydonlar ro'yxatidan avtomatik forma */
export function FormModal({ visible, title, subtitle, fields, initial, onSubmit, onClose, submitLabel = 'Saqlash', width = 560, children }: {
  visible: boolean; title: string; subtitle?: string; fields: Field[]; initial?: Record<string, any>; onSubmit: (v: Record<string, any>) => string | void | null | Promise<string | void | null>;
  onClose: () => void; submitLabel?: string; width?: number; children?: React.ReactNode;
}) {
  const t = useTheme();
  const [vals, setVals] = useState<Record<string, any>>({});
  const [err, setErr] = useState<Record<string, string>>({});
  const [gErr, setGErr] = useState('');
  useEffect(() => {
    if (!visible) return;
    const v: Record<string, any> = {};
    fields.forEach((f) => {
      let x = initial?.[f.key];
      if (f.type === 'date') x = typeof x === 'number' ? fmtISO(x) : x || fmtISO(Date.now());
      else if (f.type === 'money' || f.type === 'number') x = x === undefined || x === null ? '' : String(x);
      else if (f.type === 'toggle') x = !!x;
      else if (f.type === 'select') x = x ?? f.options?.[0]?.value ?? '';
      else x = x ?? '';
      v[f.key] = x;
    });
    setVals(v);
    setErr({});
    setGErr('');
  }, [visible]);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const e: Record<string, string> = {};
    const out: Record<string, any> = {};
    fields.forEach((f) => {
      const x = vals[f.key];
      if (f.type === 'money' || f.type === 'number') {
        const n = Number(String(x).replace(/[\s,]/g, '').replace(',', '.'));
        if (f.required && (x === '' || isNaN(n))) e[f.key] = 'Raqam kiriting';
        out[f.key] = isNaN(n) ? 0 : n;
      } else if (f.type === 'date') {
        const d = parseDate(String(x));
        if (f.required !== false && !d) e[f.key] = 'Sana formati: YYYY-MM-DD';
        out[f.key] = d;
      } else {
        if (f.required && !String(x ?? '').trim()) e[f.key] = "To'ldirilishi shart";
        out[f.key] = typeof x === 'string' ? x.trim() : x;
      }
    });
    setErr(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const res = await onSubmit(out);
      if (typeof res === 'string') setGErr(res);
    } finally { setBusy(false); }
  };
  const set = (k: string, v: any) => setVals((p) => ({ ...p, [k]: v }));
  return (
    <Sheet visible={visible} onClose={onClose} title={title} subtitle={subtitle} width={width}
      footer={<><Btn title="Bekor qilish" variant="ghost" onPress={onClose} /><Btn title={submitLabel} icon="check" onPress={submit} loading={busy} /></>}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {fields.map((f) => {
          const st = { flexBasis: f.half ? 200 : '100%', flexGrow: 1 } as ViewStyle;
          if (f.type === 'select') return <Select key={f.key} label={f.label} value={vals[f.key] ?? ''} options={f.options || []} onChange={(v) => set(f.key, v)} style={st} icon={f.icon} />;
          if (f.type === 'toggle') return (
            <View key={f.key} style={[st, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }]}>
              <T size={13.5}>{f.label}</T><Toggle value={!!vals[f.key]} onChange={(v) => set(f.key, v)} />
            </View>
          );
          const money = f.type === 'money';
          const raw = String(vals[f.key] ?? '');
          return (
            <Input key={f.key} label={f.label + (f.required ? ' *' : '')} style={st} icon={f.icon}
              value={money ? (raw ? fmt(Number(raw.replace(/\s/g, '')) || 0) : '') : raw}
              onChangeText={(s) => set(f.key, money ? s.replace(/[^\d]/g, '') : s)}
              placeholder={f.placeholder || (f.type === 'date' ? 'YYYY-MM-DD' : undefined)}
              keyboardType={money || f.type === 'number' ? 'numeric' : f.type === 'phone' ? 'phone-pad' : f.type === 'email' ? 'email-address' : 'default'}
              multiline={f.type === 'multiline'} error={err[f.key]} secure={f.type === 'password'}
              right={money ? <T sub size={12}>so'm</T> : undefined} />
          );
        })}
      </View>
      {children}
      {gErr ? <T color={t.red} size={13} style={{ marginTop: 10 }}>{gErr}</T> : null}
    </Sheet>
  );
}

// ================= Toast / Confirm =================
type ToastItem = { id: number; msg: string; kind: string };
const ToastsCtx = createContext<ToastItem[]>([]);
function ToastLayer() {
  const t = useTheme();
  const toasts = useContext(ToastsCtx);
  if (!toasts.length) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 16, left: 0, right: 0, alignItems: 'center', gap: 8, zIndex: 9999 }}>
      {toasts.map((x) => {
        const c = x.kind === 'err' ? t.red : x.kind === 'info' ? t.blue : t.green;
        return (
          <View key={x.id} style={{
            flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12, maxWidth: 440,
            backgroundColor: t.dark ? '#1C1B4A' : '#fff', borderWidth: 1, borderColor: alpha(c, 0.6),
            shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, elevation: 6,
          }}>
            <Icon name={x.kind === 'err' ? 'alert-circle' : x.kind === 'info' ? 'information' : 'check-circle'} size={20} color={c} />
            <T size={13.5} w="500" style={{ flexShrink: 1 }}>{x.msg}</T>
          </View>
        );
      })}
    </View>
  );
}

type UICtx = { toast: (msg: string, kind?: 'ok' | 'err' | 'info') => void; confirm: (msg: string, onYes: () => void, opts?: { title?: string; yes?: string; danger?: boolean }) => void };
const UIContext = createContext<UICtx>({ toast: () => {}, confirm: () => {} });
export const useUI = () => useContext(UIContext);

export function UIProvider({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: string }[]>([]);
  const [conf, setConf] = useState<{ msg: string; onYes: () => void; title?: string; yes?: string; danger?: boolean } | null>(null);
  const value = useMemo<UICtx>(() => ({
    toast: (msg, kind = 'ok') => {
      const id = Date.now() + Math.random();
      setToasts((p) => [...p, { id, msg, kind }]);
      setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 2800);
    },
    confirm: (msg, onYes, opts) => setConf({ msg, onYes, ...opts }),
  }), []);
  return (
    <UIContext.Provider value={value}><ToastsCtx.Provider value={toasts}>
      {children}
      <ToastLayer />
      {/* tasdiqlash oynasi faqat kerak bo'lganda yaratiladi — shunda u boshqa ochiq oynalar ustida chiqadi */}
      {conf && <Sheet visible onClose={() => setConf(null)} title={conf?.title || 'Tasdiqlash'} width={420}
        footer={<>
          <Btn title="Bekor qilish" variant="ghost" onPress={() => setConf(null)} />
          <Btn title={conf?.yes || 'Ha'} variant={conf?.danger ? 'danger' : 'primary'} onPress={() => { conf?.onYes(); setConf(null); }} />
        </>}>
        <T size={14}>{conf?.msg}</T>
      </Sheet>}
    </ToastsCtx.Provider></UIContext.Provider>
  );
}

// ================= Sahifa =================
export function PageHeader({ icon, title, subtitle, actions }: { icon: string; title: string; subtitle?: string; actions?: React.ReactNode }) {
  const { phone } = useWide();
  return (
    <View style={{ flexDirection: phone ? 'column' : 'row', alignItems: phone ? 'flex-start' : 'center', gap: phone ? 12 : 14, marginBottom: phone ? 4 : 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: phone ? undefined : 1 }}>
        <IconBox icon={icon} color="#8B5CF6" size={phone ? 42 : 50} radius={14} />
        <View style={{ flexShrink: 1 }}>
          <T size={phone ? 20 : 24} w="800">{title}</T>
          {subtitle ? <T size={13} sub style={{ marginTop: 2 }}>{subtitle}</T> : null}
        </View>
      </View>
      {actions ? (phone ? (
        <BtnSmall.Provider value>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, alignSelf: 'stretch', marginHorizontal: -12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>{actions}</ScrollView>
        </BtnSmall.Provider>
      ) : <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{actions}</View>) : null}
    </View>
  );
}

export function Screen({ children }: { children: React.ReactNode }) {
  const { phone } = useWide();
  return (
    <ScrollView contentContainerStyle={{ padding: phone ? 12 : 20, paddingBottom: 40, gap: 14 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Tip({ title = 'Tavsiya (AI)', text, icon = 'lightbulb-on-outline', color, action }: { title?: string; text: string; icon?: string; color?: string; action?: React.ReactNode }) {
  const t = useTheme();
  const c = color || t.primary2;
  return (
    <View style={{
      flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: alpha(c, 0.5),
      backgroundColor: alpha(c, t.dark ? 0.14 : 0.07), flexWrap: 'wrap',
    }}>
      <IconBox icon={icon} color={c} size={44} />
      <View style={{ flex: 1, minWidth: 200 }}>
        <T w="700" size={15} color={t.dark ? t.text : c}>{title}</T>
        <T size={13} sub style={{ marginTop: 4, lineHeight: 19 }}>{text}</T>
      </View>
      {action}
    </View>
  );
}

export function ListRow({ icon, color, title, sub, right, rightSub, onPress }: { icon?: string; color?: string; title: string; sub?: string; right?: React.ReactNode; rightSub?: string; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9 }}>
      {icon ? <IconBox icon={icon} color={color || t.primary} size={38} solid={false} radius={11} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={13.5} w="600" numberOfLines={1}>{title}</T>
        {sub ? <T size={12} sub numberOfLines={1} style={{ marginTop: 2 }}>{sub}</T> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        {typeof right === 'string' ? <T size={13.5} w="700">{right}</T> : right}
        {rightSub ? <T size={11.5} sub style={{ marginTop: 2 }}>{rightSub}</T> : null}
      </View>
    </Pressable>
  );
}
