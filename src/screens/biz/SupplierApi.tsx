// Yetkazib beruvchi kompaniyaning o'z tizimi (agentlar buyurtma qabul qiladigan ilova) bilan ulanish.
// HISOBON buyurtmani shu tizimga yuboradi; tizim darhol yoki keyinroq javob qaytaradi. API bo'lmasa — buyurtma HISOBON orqali (kabinet, SMS, Telegram) boradi.
import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { alpha, useTheme } from '../../theme';
import { Badge, Btn, Input, KV, Sheet, T, Toggle, useUI } from '../../components/ui';
import { api, errMsg, getApiBase } from '../../api';
import { copyText, fmtDate, fmtTime } from '../../utils';

type SupApi = { supplierId: string; url: string; enabled: boolean; authName: string; hasAuth: boolean; lastStatus: string | null; lastAt: number | null; lastError: string | null };

export function useSupplierApis() {
  const [list, setList] = useState<SupApi[]>([]);
  const load = () => api<{ apis: SupApi[] }>('/supplier-apis').then((r) => setList(r.apis)).catch(() => {});
  useEffect(() => { load(); }, []);
  return { list, load };
}

export function SupplierApiSheet({ supplierId, name, current, onClose, onSaved }: { supplierId: string; name: string; current?: SupApi; onClose: () => void; onSaved: () => void }) {
  const t = useTheme();
  const ui = useUI();
  const [url, setUrl] = useState(current?.url || '');
  const [authName, setAuthName] = useState(current?.authName || 'Authorization');
  const [authValue, setAuthValue] = useState('');
  const [enabled, setEnabled] = useState(current?.enabled ?? true);
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const mono = { fontFamily: Platform.OS === 'web' ? 'monospace' : undefined } as any;
  const save = async (rotate = false) => {
    setBusy('save');
    try {
      const r = await api<{ secret: string | null }>('/supplier-apis', { body: { supplierId, url, authName, authValue: authValue || undefined, enabled, rotateSecret: rotate } });
      if (r.secret) setSecret(r.secret);
      ui.toast('Saqlandi');
      onSaved();
    } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(null);
  };
  const test = async () => {
    setBusy('test');
    try { await api('/supplier-apis/test', { body: { supplierId } }); ui.toast('Kompaniya tizimi javob berdi'); onSaved(); } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(null);
  };
  const example = JSON.stringify({ event: 'order.created', sentAt: '2026-12-03T09:00:00Z', data: { order: { id: 'abc123', company: "Do'kon nomi", items: [{ p: 'p1', s: 's1', name: 'Coca-Cola 1.5 l', unit: 'dona', stock: 3, min: 50, avgDaily: 9.4, suggested: 120 }] }, respond: { url: `${getApiBase()}/api/agent-portal/respond`, token: '...' } } }, null, 2);
  const reply = JSON.stringify({ status: 'tasdiqlandi', deliveryDate: 'Ertaga 10:00', items: [{ p: 'p1', s: 's1', confirmed: 120 }] }, null, 2);
  return (
    <Sheet visible onClose={onClose} title={`Kompaniya tizimi: ${name}`} subtitle="Agentlar buyurtmani o'z ilovasida qabul qilsa — HISOBON so'rovni avtomatik o'sha tizimga yuboradi" width={720}
      footer={<>
        {current && <Btn title="Ulanishni tekshirish" icon="lan-connect" variant="soft" onPress={test} loading={busy === 'test'} />}
        {current && <Btn title="O'chirish" icon="delete-outline" variant="ghost" color={t.red} onPress={() => ui.confirm("Kompaniya tizimi bilan ulanish o'chirilsinmi? Buyurtmalar faqat HISOBON orqali boradi.", async () => { await api('/supplier-apis/delete', { body: { supplierId } }); onSaved(); onClose(); }, { danger: true, yes: "O'chirish" })} />}
        <Btn title="Saqlash" icon="check" onPress={() => save()} loading={busy === 'save'} />
      </>}>
      {current && (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
          <Badge text={current.enabled ? 'Faol' : "O'chirilgan"} color={current.enabled ? t.green : t.muted} />
          {current.lastStatus && <Badge text={`Oxirgi: ${current.lastStatus === 'sent' ? 'yetkazildi' : 'xato'}${current.lastAt ? ` · ${fmtDate(current.lastAt)} ${fmtTime(current.lastAt)}` : ''}`} color={current.lastStatus === 'sent' ? t.green : t.red} />}
        </View>
      )}
      {current?.lastError ? <T size={12.5} color={t.red} style={{ marginBottom: 8 }}>{current.lastError}</T> : null}
      <Input label="Kompaniya tizimining qabul manzili (POST)" value={url} onChangeText={setUrl} placeholder="https://kompaniya.uz/api/hisobon/orders" icon="link-variant" />
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
        <Input label="Avtorizatsiya sarlavhasi" value={authName} onChangeText={setAuthName} placeholder="Authorization yoki X-Api-Key" style={{ flex: 1, minWidth: 200 }} />
        <Input label={current?.hasAuth ? 'Qiymati (o\'zgartirish uchun kiriting)' : 'Qiymati'} value={authValue} onChangeText={setAuthValue} secure placeholder={current?.hasAuth ? '••••••' : 'Bearer ...'} style={{ flex: 1, minWidth: 200 }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}><Toggle value={enabled} onChange={setEnabled} /><T size={13}>Buyurtmalarni shu tizimga yuborish</T></View>
      {secret && (
        <View style={{ padding: 12, borderRadius: 12, backgroundColor: alpha(t.green, 0.12), marginTop: 12, gap: 6 }}>
          <T size={12} sub>Imzo siri (faqat hozir ko'rsatiladi) — kompaniya tizimi X-Hisobon-Signature ni shu bilan tekshiradi:</T>
          <T w="800" size={13} style={mono}>{secret}</T>
          <Btn small title="Nusxalash" icon="content-copy" variant="soft" style={{ alignSelf: 'flex-start' }} onPress={async () => { await copyText(secret); ui.toast('Nusxalandi'); }} />
        </View>
      )}
      {current && !secret && <Btn small title="Imzo sirini yangilash" icon="key-change" variant="ghost" style={{ alignSelf: 'flex-start', marginTop: 10 }} onPress={() => save(true)} />}
      <T w="700" style={{ marginTop: 14 }}>Kompaniya tizimi uchun texnik ma'lumot</T>
      <KV k="Hodisalar (X-Hisobon-Event)" v="order.created, order.delivered, order.cancelled, ping" />
      <KV k="Imzo" v="X-Hisobon-Signature: sha256=HMAC_SHA256(body, sir)" />
      <T size={12.5} sub style={{ marginTop: 6 }}>Yuboriladigan so'rov:</T>
      <View style={{ padding: 10, borderRadius: 10, backgroundColor: t.dark ? '#0B0A20' : '#F5F3FF', marginTop: 4 }}><T size={11} style={mono}>{example}</T></View>
      <T size={12.5} sub style={{ marginTop: 8 }}>Tizim darhol shu javobni qaytarishi yoki keyinroq respond.url ga token bilan yuborishi mumkin:</T>
      <View style={{ padding: 10, borderRadius: 10, backgroundColor: t.dark ? '#0B0A20' : '#F5F3FF', marginTop: 4 }}><T size={11} style={mono}>{reply}</T></View>
    </Sheet>
  );
}
