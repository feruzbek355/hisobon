// Agent portali: agent SMS/Telegram'dagi havola orqali kiradi (login talab qilinmaydi),
// kam qolgan mahsulotlarni ko'radi va qancha olib kelishini tasdiqlaydi yoki rad etadi.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme';
import { alpha } from '../../theme';
import { Badge, Btn, Card, Icon, Input, Pills, T, useUI } from '../../components/ui';
import { Logo } from '../../components/Shell';
import { api, errMsg } from '../../api';
import { fmt, fmtDate, fmtTime } from '../../utils';
import { AGENT_STATUS } from '../biz/agentLogic';

type PItem = { p: string; s: string; name: string; unit: string; store?: string; stock: number; min: number; avgDaily: number; avgPurchase: number; suggested: number };
type POrder = { id: string; company: string; agent: { name: string; supplier?: string }; items: PItem[]; status: string; createdAt: number; response: { items: { p: string; s: string; confirmed: number }[]; deliveryDate: string; note: string; at: number } | null };

const WHEN = ['Bugun', 'Ertaga', '2 kun ichida', 'Shu hafta'];

export function AgentPortal({ token }: { token: string }) {
  const t = useTheme();
  const ui = useUI();
  const [o, setO] = useState<POrder | null>(null);
  const [err, setErr] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [when, setWhen] = useState('Ertaga');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = await api<POrder>(`/agent-portal?token=${encodeURIComponent(token)}`);
      setO(r);
      const conf: Record<string, number> = {};
      (r.response?.items || []).forEach((i) => (conf[`${i.p}|${i.s}`] = i.confirmed));
      setQty(Object.fromEntries(r.items.map((i) => [`${i.p}|${i.s}`, String(conf[`${i.p}|${i.s}`] ?? i.suggested)])));
      if (r.response?.deliveryDate) setWhen(r.response.deliveryDate);
      if (r.response?.note) setNote(r.response.note);
    } catch (e) { setErr(errMsg(e)); }
  };
  useEffect(() => { load(); }, [token]);

  const respond = async (status: 'tasdiqlandi' | 'rad') => {
    if (!o) return;
    setBusy(true);
    try {
      await api('/agent-portal/respond', { body: { token, status, deliveryDate: when, note, items: o.items.map((i) => ({ p: i.p, s: i.s, confirmed: Number(qty[`${i.p}|${i.s}`]) || 0 })) } });
      ui.toast(status === 'rad' ? 'Buyurtma rad etildi' : "Rahmat! Buyurtma tasdiqlandi, do'kon egasiga xabar berildi");
      await load();
    } catch (e) { ui.toast(errMsg(e), 'err'); }
    setBusy(false);
  };

  const editable = o && (o.status === 'yuborildi' || o.status === 'tasdiqlandi');
  const meta = o ? AGENT_STATUS[o.status] : null;
  return (
    <LinearGradient colors={t.dark ? ['#0A0A24', '#150F3D', '#0A0A24'] : ['#F4F3FF', '#FFFFFF']} style={{ flex: 1, overflow: 'hidden' }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 720, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <Logo sub="Agent portali" size={34} />
            <Badge text="Agent" color={t.primary2} icon="account-tie" solid />
          </View>
          {err ? (
            <Card><View style={{ alignItems: 'center', gap: 10, padding: 20 }}><Icon name="link-off" size={44} color={t.red} /><T w="800" size={16}>Havola ishlamayapti</T><T sub center>{err}</T></View></Card>
          ) : !o ? (
            <View style={{ padding: 40 }}><ActivityIndicator color={t.primary2} size="large" /></View>
          ) : <>
            <Card>
              <T sub size={12.5}>Hurmatli {o.agent.name}{o.agent.supplier ? ` (${o.agent.supplier})` : ''},</T>
              <T w="800" size={18} style={{ marginTop: 4 }}>"{o.company}" omborida mahsulotlar kamaydi</T>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 10, alignItems: 'center' }}>
                {meta && <Badge text={meta.label} color={meta.color} icon={meta.icon} />}
                <T sub size={12}>So'rov: {fmtDate(o.createdAt)} {fmtTime(o.createdAt)}</T>
              </View>
              <T sub size={12.5} style={{ marginTop: 10 }}>Har bir mahsulot uchun qancha olib kelishingizni kiriting. Tavsiya oxirgi 30 kunlik o'rtacha sotuv asosida hisoblangan.</T>
            </Card>
            <Card title={`Mahsulotlar (${o.items.length})`} icon="package-variant">
              {o.items.map((i) => {
                const k = `${i.p}|${i.s}`;
                return (
                  <View key={k} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: alpha(t.border, 0.6), gap: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <View style={{ flex: 1, minWidth: 180 }}>
                        <T w="700" size={14}>{i.name}</T>
                        {i.store ? <T sub size={11.5}>{i.store}</T> : null}
                      </View>
                      <Badge text={i.stock <= 0 ? 'Tugagan' : 'Kam qoldi'} color={i.stock <= 0 ? t.red : t.yellow} />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <Stat k="Qoldiq" v={`${fmt(i.stock)} ${i.unit}`} />
                      <Stat k="Kunlik sotuv" v={`${i.avgDaily} ${i.unit}`} />
                      <Stat k="O'rtacha olib kelish" v={i.avgPurchase ? `${fmt(i.avgPurchase)} ${i.unit}` : '—'} />
                      <Stat k="Tavsiya" v={`${fmt(i.suggested)} ${i.unit}`} hl />
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
                        <Input value={qty[k] || ''} onChangeText={(v) => setQty({ ...qty, [k]: v.replace(/\D/g, '') })} keyboardType="numeric" editable={!!editable} style={{ width: 96 }} />
                        <T sub size={12}>{i.unit}</T>
                      </View>
                    </View>
                  </View>
                );
              })}
            </Card>
            {editable ? (
              <Card title="Yetkazib berish" icon="truck-fast-outline">
                <T sub size={12.5} style={{ marginBottom: 8 }}>Qachon olib kelasiz?</T>
                <Pills value={when} onChange={setWhen} items={WHEN.map((w) => ({ key: w, label: w }))} />
                <Input label="Izoh (ixtiyoriy)" value={note} onChangeText={setNote} placeholder="Masalan: ertaga soat 10:00 da" style={{ marginTop: 12 }} />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
                  <Btn title={o.status === 'tasdiqlandi' ? 'Tasdiqni yangilash' : 'Tasdiqlash'} icon="check" variant="success" loading={busy} onPress={() => respond('tasdiqlandi')} style={{ flexGrow: 1 }} />
                  <Btn title="Rad etish" icon="close" variant="ghost" disabled={busy} onPress={() => ui.confirm("Buyurtmani rad etasizmi? Do'kon egasi boshqa yetkazib beruvchini tanlaydi.", () => respond('rad'), { danger: true, yes: 'Rad etish' })} />
                </View>
              </Card>
            ) : (
              <Card><View style={{ alignItems: 'center', gap: 8, padding: 12 }}>
                <Icon name={meta?.icon || 'information-outline'} size={36} color={meta?.color} />
                <T w="700">{o.status === 'rad' ? 'Siz bu buyurtmani rad etgansiz' : o.status === 'yetkazildi' ? "Buyurtma yetkazildi va omborga qabul qilindi. Rahmat!" : 'Bu buyurtma yopilgan'}</T>
              </View></Card>
            )}
          </>}
          <T sub size={11} center>HISOBON · Moliyaviy texnologiyalar platformasi</T>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

function Stat({ k, v, hl }: { k: string; v: string; hl?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ minWidth: 92 }}>
      <T sub size={11}>{k}</T>
      <T w={hl ? '800' : '600'} size={13} color={hl ? t.primary2 : undefined}>{v}</T>
    </View>
  );
}
