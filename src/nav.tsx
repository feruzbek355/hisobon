import { createContext, useContext } from 'react';
import { Period, PeriodKey } from './utils';

export type NavCtx = {
  route: string;
  params: Record<string, any>;
  navigate: (route: string, params?: Record<string, any>) => void;
  period: Period;
  setPeriodKey: (k: PeriodKey) => void;
  storeId: string; // 'all' yoki do'kon id
  setStoreId: (id: string) => void;
  clearParams: () => void;
};

export const Nav = createContext<NavCtx>(null as any);
export const useNav = () => useContext(Nav);
