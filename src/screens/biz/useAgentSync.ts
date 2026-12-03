// Fon jarayoni: mahsulot kamayganda agentga avtomatik xabar + agent javoblarini serverdan olish
import { useEffect, useRef } from 'react';
import { api } from '../../api';
import { useBiz } from '../../store';
import { useUI } from '../../components/ui';
import { applyDemoCatalogs, demoAgents } from '../../seed';
import { OPEN_STATUSES, avgPurchaseQty, dailySales, lowItemsFor, mergeServerOrders, sendAgentOrder } from './agentLogic';

export function useAgentSync() {
  const { d, sales, set } = useBiz();
  const ui = useUI();
  const sending = useRef(false);
  const failedAt = useRef(0);

  // eski demo ma'lumotlarida agentlar bo'lmasa — qo'shib qo'yamiz
  useEffect(() => {
    if (d.demo && !d.agents) set((x) => ({ ...x, agents: demoAgents(), agentOrders: x.agentOrders || [] }));
  }, [d.demo, !!d.agents]);
  // eski demo ma'lumotlarida yetkazib beruvchi kataloglari bo'lmasa — qo'shib qo'yamiz
  useEffect(() => {
    if (d.demo && d.suppliers.length && d.suppliers.every((s) => !s.catalog)) set((x) => ({ ...x, suppliers: applyDemoCatalogs(x.suppliers.map((s) => ({ ...s })), x.products) }));
  }, [d.demo, d.suppliers.length]);

  // Avtomatik xabar: qoldiq o'zgarganidan keyin (sotuv, ombor amali) 2 soniya kutib tekshiradi
  useEffect(() => {
    if (d.settings.notif.agentAuto === false) return;
    const agents = (d.agents || []).filter((a) => a.active && a.auto);
    if (!agents.length) return;
    const tm = setTimeout(async () => {
      if (sending.current || Date.now() - failedAt.current < 60000) return;
      sending.current = true;
      try {
        const daily = dailySales(sales);
        const avgP = avgPurchaseQty(d);
        for (const a of agents) {
          const items = lowItemsFor(d, sales, a, { skipOpen: true, daily, avgP });
          if (!items.length) continue;
          const o = await sendAgentOrder(d, a, items, true);
          set((x) => ({ ...x, agentOrders: [o, ...(x.agentOrders || [])] }));
          ui.toast(`Agent ${a.name} ga avtomatik xabar yuborildi: ${items.length} ta mahsulot kam qoldi`, 'info');
        }
      } catch {
        failedAt.current = Date.now(); // server yo'q — 1 daqiqadan keyin qayta urinadi
      }
      sending.current = false;
    }, 2000);
    return () => clearTimeout(tm);
  }, [d.products, d.agents, d.settings.notif.agentAuto, d.settings.agentCoverDays]);

  // Ochiq so'rovlar bo'lsa, agent javoblarini har 15 soniyada tekshiradi
  const hasOpen = (d.agentOrders || []).some((o) => OPEN_STATUSES.includes(o.status));
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await api<{ orders: any[] }>('/agents/orders');
        if (stop) return;
        let confirmedNow: string[] = [];
        set((x) => {
          const m = mergeServerOrders(x.agentOrders || [], r.orders, x.agents || []);
          if (!m) return x;
          const before = new Map((x.agentOrders || []).map((o) => [o.id, o.status]));
          confirmedNow = m.filter((o) => before.get(o.id) !== o.status && (o.status === 'tasdiqlandi' || o.status === 'rad')).map((o) => `${(x.agents || []).find((a) => a.id === o.agentId)?.name || 'Agent'}: ${o.status === 'rad' ? 'rad etdi' : 'tasdiqladi'}`);
          return { ...x, agentOrders: m };
        });
        setTimeout(() => confirmedNow.forEach((s) => ui.toast(`Agent javobi — ${s}`, 'info')), 0);
      } catch { /* oflayn */ }
    };
    tick();
    const iv = setInterval(tick, hasOpen ? 15000 : 60000);
    return () => { stop = true; clearInterval(iv); };
  }, [hasOpen]);
}
