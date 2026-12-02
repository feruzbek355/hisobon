import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { alpha, useTheme } from '../theme';
import { Badge, Btn, Icon, Input, Select, Sheet, T, useUI } from './ui';
import { api, errMsg } from '../api';
import { useStore } from '../store';
import { AppData } from '../types';
import { fmt, fmtDate, fmtTime, som } from '../utils';

export type Invoice = { id: string; plan: string; months: number; amount: number; method: string; status: 'pending' | 'paid' | 'cancelled'; created_at: number; paid_at?: number };
export const PLAN_LABEL: Record<string, string> = { start: 'Start', standard: 'Standard', business: 'Business', enterprise: 'Enterprise', free: 'Bepul', premium: 'Premium', pro: 'Pro' };
export const PAY_METHODS = ['Click', 'Payme', 'Uzcard', 'Humo', 'Visa / Mastercard'];

/** Tarif xaridi: serverda invoys yaratiladi → to'lov → tarif faollashadi */
export function CheckoutSheet({ order, onClose }: { order: { plan: string; months: number; method?: string } | null; onClose: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const { applyServerData } = useStore();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [method, setMethod] = useState('Click');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (order) { setInv(null); setErr(''); setMethod(order.method || 'Click'); } }, [order]);
  if (!order) return null;
  const create = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api<{ invoice: Invoice | null; data?: AppData }>('/billing/checkout', { body: { ...order, method } });
      if (!r.invoice && r.data) { applyServerData(r.data); ui.toast('Tarif faollashtirildi'); onClose(); }
      else setInv(r.invoice);
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const confirm = async () => {
    if (!inv) return;
    setBusy(true); setErr('');
    try {
      const r = await api<{ data: AppData }>('/billing/confirm', { body: { invoiceId: inv.id } });
      applyServerData(r.data);
      ui.toast(`${PLAN_LABEL[inv.plan]} tarifi faollashtirildi 🎉`);
      onClose();
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const cancel = async () => { if (inv) await api('/billing/cancel', { body: { invoiceId: inv.id } }).catch(() => {}); onClose(); };
  return (
    <Sheet visible onClose={inv ? cancel : onClose} title={inv ? `Invoys ${inv.id}` : "Tarif xaridi"} subtitle={`${PLAN_LABEL[order.plan]} · ${order.months} oy`} width={460}>
      {!inv ? (
        <View style={{ gap: 12 }}>
          <Select label="To'lov usuli" value={method} onChange={setMethod} icon="credit-card-outline" options={PAY_METHODS.map((m) => ({ value: m, label: m }))} />
          <T sub size={12.5}>To'lov summasi server tomonidan hisoblanadi (3 oyga −10%, 12 oyga −20%, 24 oyga −30%).</T>
          <Btn title="Invoys yaratish" icon="file-document-outline" onPress={create} loading={busy} />
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <View style={{ padding: 14, borderRadius: 14, backgroundColor: alpha(t.primary, 0.12), gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T sub>Tarif</T><T w="700">{PLAN_LABEL[inv.plan]} · {inv.months} oy</T></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T sub>To'lov usuli</T><T w="700">{inv.method}</T></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T sub>Summa</T><T w="800" size={18} color={t.primary2}>{som(inv.amount)}</T></View>
          </View>
          <View style={{ padding: 10, borderRadius: 10, backgroundColor: alpha(t.blue, 0.12), borderWidth: 1, borderColor: alpha(t.blue, 0.4), flexDirection: 'row', gap: 8 }}>
            <Icon name="information-outline" size={18} color={t.blue} />
            <T size={12.5} style={{ flex: 1 }}>{inv.method} to'lov tizimi hali ulanmagan — server test rejimida. Pastdagi "to'lash" tugmasi test to'lovini amalga oshiradi va tarifni serverda faollashtiradi.</T>
          </View>
          <Btn title={`${som(inv.amount)} to'lash`} icon="check" variant="success" onPress={confirm} loading={busy} />
          <Btn title="Bekor qilish" variant="ghost" onPress={cancel} />
        </View>
      )}
      {err ? <T color={t.red} size={13} style={{ marginTop: 10 }}>{err}</T> : null}
    </Sheet>
  );
}

export function InvoicesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const [list, setList] = useState<Invoice[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { if (visible) { setList(null); api<{ invoices: Invoice[] }>('/billing/invoices').then((r) => setList(r.invoices)).catch((e) => setErr(errMsg(e))); } }, [visible]);
  const st = { paid: ["To'langan", t.green], pending: ['Kutilmoqda', t.yellow], cancelled: ['Bekor qilingan', t.muted] } as const;
  return (
    <Sheet visible={visible} onClose={onClose} title="To'lovlar tarixi" width={520}>
      {err ? <T color={t.red}>{err}</T> : !list ? <T sub>Yuklanmoqda...</T> : list.length === 0 ? <T sub>Hali to'lovlar yo'q</T> : list.map((i) => (
        <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderColor: t.border }}>
          <Icon name="receipt-text-outline" size={20} color={t.primary2} />
          <View style={{ flex: 1 }}><T w="600" size={13.5}>{i.id} · {PLAN_LABEL[i.plan]} ({i.months} oy)</T><T sub size={12}>{fmtDate(i.created_at)} {fmtTime(i.created_at)} · {i.method}</T></View>
          <T w="700" size={13}>{fmt(i.amount)}</T>
          <Badge text={st[i.status][0]} color={st[i.status][1]} />
        </View>
      ))}
    </Sheet>
  );
}

/** Telegram bot bilan bog'lash (bildirishnomalar va kodlar uchun) */
export function TelegramSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const { account, setAccount } = useStore();
  const [chatId, setChatId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const link = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api<{ account: any; delivery: string }>('/telegram/link', { body: { chatId } });
      setAccount(r.account);
      ui.toast(r.delivery === 'sent' ? "Telegram ulandi, tekshiruv xabari yuborildi" : 'Telegram ulandi (bot token sozlanmagan — xabarlar server jurnaliga yoziladi)');
      onClose();
    } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const test = async () => {
    try { const r = await api<{ delivery: string }>('/telegram/send', { body: { text: '🔔 HISOBON: test bildirishnoma' } }); ui.toast(r.delivery === 'sent' ? 'Test xabar yuborildi' : 'Xabar server jurnaliga yozildi (bot token sozlanmagan)', 'info'); } catch (e) { ui.toast(errMsg(e), 'err'); }
  };
  const unlink = async () => {
    try { const r = await api<{ account: any }>('/telegram/unlink', { body: {} }); setAccount(r.account); ui.toast("Telegram uzildi"); onClose(); } catch (e) { ui.toast(errMsg(e), 'err'); }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Telegram bildirishnomalari" subtitle={account?.telegramLinked ? 'Holat: ulangan ✓' : 'Holat: ulanmagan'} width={460}>
      <View style={{ gap: 12 }}>
        {['1. Telegramda @hisobon_bot ni oching va /start bosing', "2. Bot yuborgan Chat ID raqamini quyiga kiriting (yoki @userinfobot orqali bilib oling)", '3. "Ulash" tugmasini bosing — tekshiruv xabari keladi'].map((s) => <T key={s} size={13}>{s}</T>)}
        <Input label="Chat ID" value={chatId} onChangeText={(v) => setChatId(v.replace(/[^\d-]/g, ''))} placeholder="123456789" icon="send" keyboardType="numeric" />
        <Btn title="Ulash" icon="link-variant" onPress={link} loading={busy} disabled={!chatId} />
        {account?.telegramLinked && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn title="Test xabar" icon="bell-ring-outline" variant="soft" onPress={test} style={{ flex: 1 }} />
            <Btn title="Uzish" icon="link-variant-off" variant="soft" color={t.red} onPress={unlink} style={{ flex: 1 }} />
          </View>
        )}
        {err ? <T color={t.red} size={13}>{err}</T> : null}
      </View>
    </Sheet>
  );
}

const HELP_FAQ = [
  ["Ma'lumotlarim qanday saqlanadi?", "Har bir o'zgarish avtomatik ravishda serverga yuboriladi. Yuqoridagi holat belgisi: \"Saqlandi\" — serverda, \"Oflayn\" — aloqa tiklanganda yuboriladi."],
  ['Yangi savdo qanday kiritiladi?', 'Savdo (Kassa) bo\'limida "Yangi savdo" tugmasini bosing, mahsulotlarni tanlang, to\'lov turini belgilab "Sotish"ni bosing.'],
  ['Hisobotni qanday yuklab olaman?', 'Hisobotlar bo\'limida kerakli hisobot turini tanlab, Excel (CSV) yoki PDF tugmasini bosing.'],
  ['Tarifni qanday o\'zgartiraman?', "Tarif bo'limida tarifni tanlang — invoys yaratiladi va to'lovdan so'ng tarif faollashadi."],
];

/** Ilova ichidagi yordam markazi: FAQ + murojaat yuborish (serverga) */
export function HelpCenter({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const [open, setOpen] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<{ id: string; text: string; created_at: number }[]>([]);
  useEffect(() => { if (visible) api<{ messages: any[] }>('/support').then((r) => setMine(r.messages)).catch(() => {}); }, [visible]);
  const send = async () => {
    setBusy(true);
    try {
      const r = await api<{ ticket: string }>('/support', { body: { text } });
      ui.toast(`Murojaat qabul qilindi (${r.ticket})`);
      setText('');
      const m = await api<{ messages: any[] }>('/support'); setMine(m.messages);
    } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(false);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Yordam markazi" subtitle="Ko'p so'raladigan savollar va texnik yordam" width={560}>
      <View style={{ gap: 8 }}>
        {HELP_FAQ.map(([q, a], i) => (
          <Pressable key={q} onPress={() => setOpen(open === i ? null : i)} style={{ padding: 12, borderRadius: 12, borderWidth: 1, borderColor: t.border, gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><T w="600" style={{ flex: 1 }}>{q}</T><Icon name={open === i ? 'chevron-up' : 'chevron-down'} size={18} color={t.sub} /></View>
            {open === i && <T sub size={13}>{a}</T>}
          </Pressable>
        ))}
        <T w="700" style={{ marginTop: 8 }}>Texnik yordamga yozish</T>
        <Input value={text} onChangeText={setText} placeholder="Savol yoki muammoni yozing..." multiline />
        <Btn title="Yuborish" icon="send" onPress={send} loading={busy} disabled={text.trim().length < 5} style={{ alignSelf: 'flex-start' }} />
        {mine.length > 0 && (
          <View style={{ marginTop: 8, gap: 6 }}>
            <T w="700">Mening murojaatlarim</T>
            {mine.map((m) => (
              <View key={m.id} style={{ flexDirection: 'row', gap: 8, paddingVertical: 6 }}>
                <Icon name="message-text-outline" size={18} color={t.primary2} />
                <T size={13} style={{ flex: 1 }} numberOfLines={2}>{m.text}</T>
                <T sub size={11.5}>{fmtDate(m.created_at)}</T>
              </View>
            ))}
          </View>
        )}
      </View>
    </Sheet>
  );
}
