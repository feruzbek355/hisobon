import { useMemo } from 'react';
import { usePersonal } from '../../store';
import { useNav } from '../../nav';
import { P_EXP_CATS, P_INC_CATS } from '../../seed';
import { PExpense, PIncome } from '../../types';
import { lastMonths, startOfMonth, sumBy } from '../../utils';

export const expCat = (k: string) => P_EXP_CATS.find((c) => c.key === k) || P_EXP_CATS[P_EXP_CATS.length - 1];
export const incCat = (k: string) => P_INC_CATS.find((c) => c.key === k) || P_INC_CATS[P_INC_CATS.length - 1];

export function usePM() {
  const { d, set } = usePersonal();
  const nav = useNav();
  const p = nav.period;
  const inIn = (from: number, to: number) => d.incomes.filter((x) => x.t >= from && x.t <= to);
  const exIn = (from: number, to: number) => d.expenses.filter((x) => x.t >= from && x.t <= to);
  const sum = (a: (PIncome | PExpense)[]) => sumBy(a, (x) => x.amount);
  const len = p.to - p.from + 1;
  const prevFrom = p.key === 'month' || p.key === 'lastMonth' ? startOfMonth(p.from, -1) : p.from - len;
  const prevTo = p.key === 'month' || p.key === 'lastMonth' ? Math.min(prevFrom + (Math.min(Date.now(), p.to) - p.from), startOfMonth(p.from) - 1) : p.from - 1;
  const cur = useMemo(() => ({ inc: sum(inIn(p.from, p.to)), exp: sum(exIn(p.from, p.to)) }), [d, p]);
  const prev = useMemo(() => ({ inc: sum(inIn(prevFrom, prevTo)), exp: sum(exIn(prevFrom, prevTo)) }), [d, p]);
  const months = useMemo(() => {
    const bs = lastMonths(6);
    return { labels: bs.map((b) => b.label), inc: bs.map((b) => sum(inIn(b.from, b.to))), exp: bs.map((b) => sum(exIn(b.from, b.to))), bs };
  }, [d]);
  return { d, set, nav, period: p, inIn, exIn, sum, cur, prev, months, prevFrom, prevTo };
}
