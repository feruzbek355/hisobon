import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useState } from 'react';

export type Lang = 'latn' | 'cyrl';
export const LANGS: { value: Lang; label: string }[] = [
  { value: 'latn', label: "🇺🇿 O'zbekcha (lotin)" },
  { value: 'cyrl', label: '🇺🇿 Ўзбекча (кирилл)' },
];

const MAP: Record<string, string> = {
  a: 'а', b: 'б', c: 'ц', d: 'д', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п',
  q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', w: 'в', x: 'х', y: 'й', z: 'з',
};
const isAp = (ch?: string) => !!ch && /['ʻ‘’`]/.test(ch);

function word(w: string) {
  let out = '';
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const lc = c.toLowerCase();
    const n = (w[i + 1] || '').toLowerCase();
    const up = c !== lc;
    let r: string;
    let skip = 0;
    if ((lc === 'o' || lc === 'g') && isAp(w[i + 1])) { r = lc === 'o' ? 'ў' : 'ғ'; skip = 1; }
    else if (lc === 's' && n === 'h') { r = 'ш'; skip = 1; }
    else if (lc === 'c' && n === 'h') { r = 'ч'; skip = 1; }
    else if (lc === 'y' && n === 'o') { r = 'ё'; skip = 1; }
    else if (lc === 'y' && n === 'u') { r = 'ю'; skip = 1; }
    else if (lc === 'y' && n === 'a') { r = 'я'; skip = 1; }
    else if (lc === 'y' && n === 'e') { r = 'е'; skip = 1; }
    else if (lc === 'e') r = i === 0 ? 'э' : 'е';
    else if (isAp(c)) r = i === 0 ? c : 'ъ';
    else r = MAP[lc] ?? c;
    out += up ? r.toUpperCase() : r;
    i += skip;
  }
  return out;
}

/** O'zbek lotin yozuvini kirillga o'girish (email, havola va kodlar o'zgarmaydi) */
export function toCyrillic(s: string) {
  if (!s || /@|:\/\/|^[A-Z0-9-]{4,}$|\(lotin\)|\(кирилл\)/.test(s)) return s;
  return s.replace(/[A-Za-z][A-Za-z'ʻ‘’`]*/g, (w) => (/^(HISOBON|AI|SMS|PDF|Excel|CSV|QR|POS|INN|QQS|ROI|API|SLA|GB|TB|Click|Payme|Uzcard|Humo|Visa|Mastercard|Telegram|Google|Eskiz|Storm)$/.test(w) ? w : word(w)));
}

type LangCtxT = { lang: Lang; setLang: (l: Lang) => void; tr: (s: string) => string };
const LangCtx = createContext<LangCtxT>({ lang: 'latn', setLang: () => {}, tr: (s) => s });
export const useLang = () => useContext(LangCtx);

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('latn');
  useEffect(() => { AsyncStorage.getItem('hisobon:lang').then((v) => { if (v === 'cyrl' || v === 'latn') setLangState(v); }); }, []);
  const setLang = (l: Lang) => { setLangState(l); AsyncStorage.setItem('hisobon:lang', l); };
  const tr = (s: string) => (lang === 'cyrl' ? toCyrillic(s) : s);
  return <LangCtx.Provider value={{ lang, setLang, tr }}>{children}</LangCtx.Provider>;
}
