import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useState } from 'react';

/** new — yangi o'zbek lotin alifbosi (sh → ş, ch → ç, o' → ō, g' → ḡ) */
export type Lang = 'new' | 'latn' | 'cyrl';
export const DEFAULT_LANG: Lang = 'new';
export const LANGS: { value: Lang; label: string }[] = [
  { value: 'new', label: '🇺🇿 Ōzbekça (yangi alifbo)' },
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

const KEEP = /^(HISOBON|AI|SMS|PDF|Excel|CSV|QR|POS|INN|QQS|ROI|API|SLA|GB|TB|Click|Payme|Uzcard|Humo|Visa|Mastercard|Telegram|Google|Eskiz|Storm|Coca|Cola|Pepsi|Alpen|Gold|Bottlers|Market|Group)$/;
const SKIP = /@|:\/\/|^[A-Z0-9-]{4,}$|\(lotin\)|\(кирилл\)|\(yangi alifbo\)/;

/** Joriy lotin yozuvini yangi alifboga o'girish: sh → ş, ch → ç, o' → ō, g' → ḡ (email, havola, kod va brendlar o'zgarmaydi) */
export function toNewLatin(s: string) {
  if (!s || SKIP.test(s)) return s;
  return s.replace(/[A-Za-z][A-Za-z'ʻ‘’`]*/g, (w) => (KEEP.test(w) ? w : w
    .replace(/o['ʻ‘’`]/g, 'ō').replace(/O['ʻ‘’`]/g, 'Ō')
    .replace(/g['ʻ‘’`]/g, 'ḡ').replace(/G['ʻ‘’`]/g, 'Ḡ')
    .replace(/sh/g, 'ş').replace(/S[hH]/g, 'Ş')
    .replace(/ch/g, 'ç').replace(/C[hH]/g, 'Ç')));
}

/** O'zbek lotin yozuvini kirillga o'girish (email, havola va kodlar o'zgarmaydi) */
export function toCyrillic(s: string) {
  if (!s || SKIP.test(s)) return s;
  return s.replace(/[A-Za-z][A-Za-z'ʻ‘’`]*/g, (w) => (KEEP.test(w) ? w : word(w)));
}

type LangCtxT = { lang: Lang; setLang: (l: Lang) => void; tr: (s: string) => string };
const LangCtx = createContext<LangCtxT>({ lang: DEFAULT_LANG, setLang: () => {}, tr: toNewLatin });
export const useLang = () => useContext(LangCtx);

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(DEFAULT_LANG);
  useEffect(() => {
    (async () => {
      let v = await AsyncStorage.getItem('hisobon:lang');
      // bir martalik o'tish: yangi alifbo standart bo'lgunga qadar saqlangan eski lotin tanlovi yangi alifboga o'tkaziladi
      if (v === 'latn' && (await AsyncStorage.getItem('hisobon:lang-v')) !== '2') {
        v = 'new';
        await AsyncStorage.setItem('hisobon:lang', v);
      }
      await AsyncStorage.setItem('hisobon:lang-v', '2');
      if (v === 'cyrl' || v === 'latn' || v === 'new') setLangState(v);
    })();
  }, []);
  const setLang = (l: Lang) => { setLangState(l); AsyncStorage.setItem('hisobon:lang', l); };
  const tr = (s: string) => (lang === 'cyrl' ? toCyrillic(s) : lang === 'new' ? toNewLatin(s) : s);
  return <LangCtx.Provider value={{ lang, setLang, tr }}>{children}</LangCtx.Provider>;
}
