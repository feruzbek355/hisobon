import React, { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { alpha, useTheme } from '../theme';
import { Avatar, Btn, Icon, Select, Sheet, T, Toggle, useWide } from './ui';
import { HelpCenter } from './Connect';
import { LANGS, Lang, useLang } from '../i18n';
import { useNav } from '../nav';
import { useStore } from '../store';
import { PERIOD_KEYS, PeriodKey, getPeriod } from '../utils';

export type NavItem = { key: string; label: string; icon: string; badge?: string; badgeNew?: boolean };
export type Notice = { icon: string; color: string; title: string; text: string; route?: string };

export const BRAND = 'HISOBON';
export const BRAND_BLUE = '#1E8BFF';
const MARK = require('../../assets/logo-mark.png');

/** "HISOBON" yozuvi: HISO — oq, BON — ko'k (logotipdagidek) */
export function BrandText({ size = 20, color = '#fff' }: { size?: number; color?: string }) {
  return (
    <Text style={{ fontSize: size, fontWeight: '900', letterSpacing: size * 0.02 }}>
      <Text style={{ color }}>HISO</Text>
      <Text style={{ color: BRAND_BLUE }}>BON</Text>
    </Text>
  );
}

export function Logo({ sub = 'Moliyaviy texnologiyalar platformasi', size = 42 }: { sub?: string; size?: number; title?: string; icon?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.22 }}>
      <Image source={MARK} style={{ width: size * 1.05, height: size * 1.05 }} resizeMode="contain" />
      <View>
        <BrandText size={size * 0.52} />
        {sub ? <T size={Math.max(10, size * 0.25)} color="#B9C3E6">{sub}</T> : null}
      </View>
    </View>
  );
}

function Sidebar({ items, brand, plan, onNavigate }: { items: NavItem[]; brand: { title: string; sub: string; icon: string }; plan: { title: string; sub: string; cta: string; route: string; perks?: string[] }; onNavigate?: () => void }) {
  const t = useTheme();
  const nav = useNav();
  const go = (k: string) => { nav.navigate(k); onNavigate?.(); };
  return (
    <LinearGradient colors={t.dark ? ['#0D0C2B', '#09091F'] : ['#211C55', '#17133F']} style={{ width: 250, height: '100%', paddingVertical: 18, borderRightWidth: 1, borderColor: t.dark ? t.border : 'transparent' }}>
      <View style={{ paddingHorizontal: 18, marginBottom: 18 }}><Logo title={brand.title} sub={brand.sub} icon={brand.icon} /></View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 12, gap: 3 }}>
        {items.map((it) => {
          const on = nav.route === it.key;
          const inner = (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, paddingHorizontal: 14 }}>
              <Icon name={it.icon} size={21} color={on ? '#fff' : t.sidebarText} />
              <T size={14} w={on ? '700' : '500'} color={on ? '#fff' : t.sidebarText} style={{ flex: 1 }} numberOfLines={1}>{it.label}</T>
              {it.badge ? (
                <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: it.badgeNew ? '#7C3AED' : alpha('#8B5CF6', 0.35) }}>
                  <T size={10.5} w="700" color="#fff">{it.badge}</T>
                </View>
              ) : null}
            </View>
          );
          return (
            <Pressable key={it.key} onPress={() => go(it.key)} style={({ hovered }: any) => ({ borderRadius: 12, overflow: 'hidden', backgroundColor: !on && hovered ? 'rgba(255,255,255,0.06)' : 'transparent' })}>
              {on ? <LinearGradient colors={['#7C3AED', '#A855F7']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 12, shadowColor: '#8B5CF6', shadowOpacity: 0.6, shadowRadius: 12 }}>{inner}</LinearGradient> : inner}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ margin: 14, padding: 14, borderRadius: 16, backgroundColor: 'rgba(139,92,246,0.16)', borderWidth: 1, borderColor: 'rgba(139,92,246,0.4)', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="crown" size={22} color="#FBBF24" />
          <View style={{ flex: 1 }}>
            <T size={14.5} w="800" color="#fff">{plan.title}</T>
            <T size={11} color="#C4C1EA">{plan.sub}</T>
          </View>
        </View>
        {plan.perks?.map((p) => (
          <View key={p} style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Icon name="check" size={14} color="#FBBF24" /><T size={12} color="#DDDBF5">{p}</T>
          </View>
        ))}
        <Btn title={plan.cta} iconRight="arrow-right" small onPress={() => go(plan.route)} />
      </View>
    </LinearGradient>
  );
}

export function Shell({ items, brand, plan, children, stores, notices, title }: {
  items: NavItem[]; brand: { title: string; sub: string; icon: string }; plan: { title: string; sub: string; cta: string; route: string; perks?: string[] };
  children: React.ReactNode; stores?: { id: string; name: string; sub: string }[]; notices: Notice[]; title: string;
}) {
  const t = useTheme();
  const { wide, phone, width } = useWide();
  const nav = useNav();
  const { account, logout, data, setData, sync } = useStore();
  const { lang, setLang } = useLang();
  const [help, setHelp] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const periodOpts = PERIOD_KEYS.map((k) => ({ value: k, label: getPeriod(k).label }));
  const theme = data?.settings.theme || 'dark';

  const storeSel = stores ? (
    <Select compact value={nav.storeId} onChange={nav.setStoreId} icon="storefront-outline" style={{ minWidth: phone ? 0 : 210, flex: phone ? 1 : undefined }}
      options={[{ value: 'all', label: "Barcha do'konlar", icon: 'store-cog-outline' }, ...stores.map((s) => ({ value: s.id, label: s.name, icon: 'storefront-outline' }))]} />
  ) : null;
  const periodSel = (
    <Select compact value={nav.period.key} onChange={(k) => nav.setPeriodKey(k as PeriodKey)} icon="calendar-month-outline" options={periodOpts}
      style={{ minWidth: phone ? 0 : 230, flex: phone ? 1 : undefined }} />
  );
  const IconBtn = ({ icon, onPress, badge }: { icon: string; onPress: () => void; badge?: number }) => (
    <Pressable onPress={onPress} style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dark ? t.card2 : t.card, borderWidth: 1, borderColor: t.border }}>
      <Icon name={icon} size={20} color={t.text} />
      {badge ? (
        <View style={{ position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: t.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <T size={10} w="800" color="#fff">{badge}</T>
        </View>
      ) : null}
    </Pressable>
  );

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: t.bg }}>
      {wide && <Sidebar items={items} brand={brand} plan={plan} />}
      <View style={{ flex: 1 }}>
        {/* Header */}
        <View style={{ paddingHorizontal: phone ? 12 : 20, paddingTop: 12, paddingBottom: 10, gap: 10, borderBottomWidth: 1, borderColor: t.border, backgroundColor: t.dark ? alpha(t.bg, 0.9) : t.card }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {!wide && <Pressable testID="menu" onPress={() => setDrawer(true)} style={{ padding: 6 }}><Icon name="menu" size={26} /></Pressable>}
            {!wide && <T size={17} w="800" style={{ flex: 1 }} numberOfLines={1}>{title}</T>}
            {wide && storeSel}
            {wide && <View style={{ flex: 1 }} />}
            {!phone && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 34, borderRadius: 17, backgroundColor: alpha(sync === 'offline' ? t.red : sync === 'saving' ? t.yellow : t.green, 0.14) }}>
                <Icon name={sync === 'offline' ? 'cloud-off-outline' : sync === 'saving' ? 'cloud-upload-outline' : 'cloud-check-outline'} size={17} color={sync === 'offline' ? t.red : sync === 'saving' ? t.yellow : t.green} />
                {width >= 1250 && <T size={12} w="600" color={sync === 'offline' ? t.red : sync === 'saving' ? t.yellow : t.green}>{sync === 'offline' ? 'Oflayn' : sync === 'saving' ? 'Saqlanmoqda' : 'Saqlandi'}</T>}
              </View>
            )}
            {!phone && periodSel}
            <IconBtn icon="bell-outline" onPress={() => setBell(true)} badge={notices.length || undefined} />
            {!phone && <IconBtn icon="help-circle-outline" onPress={() => setHelp(true)} />}
            <Pressable testID="profile" onPress={() => setMenu(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Avatar name={account?.name || 'U'} size={38} color="#7C3AED" />
              {!phone && (
                <View>
                  <T size={13.5} w="700" numberOfLines={1}>{account?.name}</T>
                  <T size={11.5} sub>{data?.kind === 'agent' ? 'Agent' : data?.kind === 'personal' ? 'Jismoniy shaxs' : (data as any)?.variant === 'small' ? 'Tadbirkor' : 'Korporativ mijoz'}</T>
                </View>
              )}
              {!phone && <Icon name="chevron-down" size={18} color={t.sub} />}
            </Pressable>
          </View>
          {phone && <View style={{ flexDirection: 'row', gap: 8 }}>{storeSel}{periodSel}</View>}
          {!phone && !wide && stores && <View style={{ flexDirection: 'row' }}>{storeSel}</View>}
        </View>
        <View style={{ flex: 1 }}>{children}</View>
      </View>

      {/* Mobil menyu */}
      {!wide && drawer && (
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row', zIndex: 50 }}>
          <View style={{ width: 250 }}><Sidebar items={items} brand={brand} plan={plan} onNavigate={() => setDrawer(false)} /></View>
          <Pressable style={{ flex: 1, backgroundColor: t.overlay }} onPress={() => setDrawer(false)} />
        </View>
      )}

      {/* Bildirishnomalar */}
      <Sheet visible={bell} onClose={() => setBell(false)} title="Bildirishnomalar" subtitle={`${notices.length} ta yangi xabar`} width={460}>
        {notices.length === 0 ? <T sub>Hozircha bildirishnoma yo'q</T> : notices.map((n, i) => (
          <Pressable key={i} onPress={() => { if (n.route) nav.navigate(n.route); setBell(false); }}
            style={{ flexDirection: 'row', gap: 12, padding: 12, borderRadius: 12, backgroundColor: alpha(n.color, 0.1), marginBottom: 8, borderWidth: 1, borderColor: alpha(n.color, 0.3) }}>
            <Icon name={n.icon} size={22} color={n.color} />
            <View style={{ flex: 1 }}>
              <T w="700" size={13.5}>{n.title}</T>
              <T sub size={12.5} style={{ marginTop: 2 }}>{n.text}</T>
            </View>
            {n.route ? <Icon name="chevron-right" size={20} color={t.sub} /> : null}
          </Pressable>
        ))}
      </Sheet>

      {/* Profil menyusi */}
      <Sheet visible={menu} onClose={() => setMenu(false)} width={380}>
        <View style={{ alignItems: 'center', gap: 6, marginBottom: 14 }}>
          <Avatar name={account?.name || 'U'} size={64} color="#7C3AED" />
          <T size={17} w="800">{account?.name}</T>
          <T sub size={12.5}>{account?.phone}{account?.email ? ` · ${account.email}` : ''}</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Icon name={t.dark ? 'weather-night' : 'white-balance-sunny'} size={20} />
            <T>Qorong'i rejim</T>
          </View>
          <Toggle value={theme === 'dark' || (theme === 'system' && t.dark)} onChange={(v) => setData((d) => ({ ...d, settings: { ...d.settings, theme: v ? 'dark' : 'light' } } as any))} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Icon name="translate" size={20} /><T>Til</T></View>
          <Select compact value={lang} onChange={(v) => setLang(v as Lang)} options={LANGS} style={{ width: 210 }} />
        </View>
        <Btn title="Sozlamalar" icon="cog-outline" variant="ghost" onPress={() => { setMenu(false); nav.navigate('settings'); }} style={{ marginTop: 8 }} />
        <Btn title="Yordam markazi" icon="help-circle-outline" variant="ghost" onPress={() => { setMenu(false); setHelp(true); }} style={{ marginTop: 8 }} />
        <Btn title="Chiqish" icon="logout" variant="soft" color={t.red} onPress={() => { setMenu(false); logout(); }} style={{ marginTop: 8 }} />
      </Sheet>
      <HelpCenter visible={help} onClose={() => setHelp(false)} />
    </View>
  );
}
