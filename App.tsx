import React from 'react';
import { ActivityIndicator, Platform, View, useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { StoreProvider, useStore } from './src/store';
import { SalesProvider } from './src/sales';
import { ThemeCtx, darkTheme, lightTheme } from './src/theme';
import { UIProvider } from './src/components/ui';
import { LangProvider } from './src/i18n';
import { setNumberFormat } from './src/utils';
import { AuthScreen } from './src/screens/auth/Auth';
import { BizApp } from './src/screens/biz/BizApp';
import { AgentPortal } from './src/screens/agent/AgentPortal';
import { AgentApp } from './src/screens/agent/AgentApp';
import { PersonalApp } from './src/screens/personal/PersonalApp';

/** ?agent=TOKEN — agent portali (tizimga kirmasdan, maxfiy havola orqali) */
const AGENT_TOKEN = Platform.OS === 'web' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('agent') : null;

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.title = 'HISOBON — Moliyaviy texnologiyalar platformasi';
  const st = document.createElement('style');
  st.textContent = `
    html, body, #root { height: 100%; width: 100%; margin: 0; overflow: hidden; overscroll-behavior: none; background: #08081D; }
    body { -webkit-text-size-adjust: 100%; touch-action: manipulation; }
    *::-webkit-scrollbar{width:8px;height:8px}
    *::-webkit-scrollbar-thumb{background:rgba(139,92,246,.35);border-radius:8px}
    *::-webkit-scrollbar-track{background:transparent}
    @media print { body { background: #fff } }`;
  document.head.appendChild(st);
  // mobil brauzerda masshtab o'zgarmasligi va ekran chetlarigacha to'g'ri chizilishi uchun
  let vp = document.querySelector('meta[name="viewport"]');
  if (!vp) { vp = document.createElement('meta'); vp.setAttribute('name', 'viewport'); document.head.appendChild(vp); }
  vp.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover');
}

function Root() {
  const { ready, account, data } = useStore();
  const scheme = useColorScheme();
  if (AGENT_TOKEN) {
    return (
      <ThemeCtx.Provider value={darkTheme}>
        <UIProvider>
          <StatusBar style="light" />
          <AgentPortal token={AGENT_TOKEN} />
        </UIProvider>
      </ThemeCtx.Provider>
    );
  }
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: '#08081D', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#A855F7" size="large" />
      </View>
    );
  }
  if (!account || !data) {
    return (
      <ThemeCtx.Provider value={darkTheme}>
        <UIProvider>
          <StatusBar style="light" />
          <AuthScreen />
        </UIProvider>
      </ThemeCtx.Provider>
    );
  }
  setNumberFormat(data.settings.numberFormat);
  const mode = data.settings.theme;
  const dark = mode === 'dark' || (mode === 'system' && scheme !== 'light');
  const theme = dark ? darkTheme : lightTheme;
  return (
    <ThemeCtx.Provider value={theme}>
      <UIProvider>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {data.kind === 'agent' ? <AgentApp key={account.id} /> : data.kind === 'personal' ? <PersonalApp key={account.id} /> : <BizApp key={account.id} />}
      </UIProvider>
    </ThemeCtx.Provider>
  );
}

export default function App() {
  return (
    <LangProvider>
      <StoreProvider>
        <SalesProvider>
          <View style={{ flex: 1 }}>
            <Root />
          </View>
        </SalesProvider>
      </StoreProvider>
    </LangProvider>
  );
}
