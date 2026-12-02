import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../theme';
import { Icon, T } from './ui';
import { MONTHS, startOfDay } from '../utils';

const WD = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

/** Oylik kalendar: marks — sana kaliti (YYYY-M-D) bo'yicha nuqta ranglari */
export function Calendar({ marks, onPick, selected }: { marks: Record<string, string[]>; onPick?: (t: number) => void; selected?: number }) {
  const t = useTheme();
  const [base, setBase] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const y = base.getFullYear(), m = base.getMonth();
  const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const start = new Date(y, m, 1 - first);
  const today = startOfDay(Date.now());
  const cells = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const rows = cells[35].getMonth() !== m ? 5 : 6;
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <Pressable onPress={() => setBase(new Date(y, m - 1, 1))} style={{ padding: 6 }}><Icon name="chevron-left" size={22} /></Pressable>
        <T w="700" size={15}>{MONTHS[m]} {y}</T>
        <Pressable onPress={() => setBase(new Date(y, m + 1, 1))} style={{ padding: 6 }}><Icon name="chevron-right" size={22} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {WD.map((w) => <T key={w} sub size={11.5} w="600" center style={{ flex: 1 }}>{w}</T>)}
      </View>
      {Array.from({ length: rows }).map((_, r) => (
        <View key={r} style={{ flexDirection: 'row', marginTop: 4 }}>
          {cells.slice(r * 7, r * 7 + 7).map((c) => {
            const ts = c.getTime();
            const key = `${c.getFullYear()}-${c.getMonth()}-${c.getDate()}`;
            const dots = marks[key] || [];
            const isToday = ts === today;
            const isSel = selected !== undefined && startOfDay(selected) === ts;
            const out = c.getMonth() !== m;
            return (
              <Pressable key={key} onPress={() => onPick?.(ts)} style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}>
                <View style={{
                  width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: isToday ? t.primary : isSel ? alpha(t.primary, 0.25) : dots.length ? alpha(dots[0], 0.15) : 'transparent',
                  borderWidth: dots.length && !isToday ? 1 : 0, borderColor: alpha(dots[0] || t.primary, 0.6),
                }}>
                  <T size={12.5} w={isToday ? '800' : '500'} color={isToday ? '#fff' : out ? t.muted : t.text}>{c.getDate()}</T>
                </View>
                <View style={{ flexDirection: 'row', gap: 2, height: 5, marginTop: 1 }}>
                  {dots.slice(0, 3).map((d, i) => <View key={i} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: d }} />)}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
