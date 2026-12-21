'use client';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import dictionary from './en.json';
const terms: Record<string, string> = dictionary;
const key = 'managesac.locale';
const Language = createContext({ english: false, toggle: () => {} });
export function useEnglish() {
  return useContext(Language).english;
}
function savedLanguage() {
  try {
    return localStorage.getItem(key) === 'en';
  } catch {
    return false;
  }
}
function subscribe(update: () => void) {
  window.addEventListener('storage', update);
  return () => window.removeEventListener('storage', update);
}
export function LanguageProvider({ children }: { children: ReactNode }) {
  const saved = useSyncExternalStore(subscribe, savedLanguage, () => false);
  const [choice, setEnglish] = useState<boolean>();
  const english = choice ?? saved;
  useEffect(() => {
    document.documentElement.lang = english ? 'en' : 'zh-CN';
    document.title = english ? 'ManageSac · Campus dashboard' : 'ManageSac · 校园工作台';
  }, [english]);
  function toggle() {
    setEnglish(!english);
    try {
      localStorage.setItem(key, english ? 'zh' : 'en');
    } catch {
      /* Continue in memory. */
    }
  }
  return <Language.Provider value={{ english, toggle }}>{children}</Language.Provider>;
}
export function LanguageSwitch() {
  const { english, toggle } = useContext(Language);
  return (
    <button
      type="button"
      onClick={toggle}
      lang={english ? 'zh' : 'en'}
      aria-label={english ? '切換至中文' : 'Switch to English'}
      className="shrink-0 rounded-lg border border-line px-2 py-2 text-sm font-medium text-primary hover:bg-primary-light"
    >
      {english ? '中文' : 'English'}
    </button>
  );
}
const fragments = new RegExp(
  Object.keys(terms)
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|'),
  'g',
);
export function translate<T>(value: T, english: boolean): T {
  if (!english || typeof value !== 'string') return value;
  if (value === 'zh-TW') return 'en-GB' as T;
  if (value === '会话 1 小时') return '1-hour session' as T;
  if (Object.hasOwn(terms, value)) return terms[value] as T;
  return value
    .replace(fragments, (text) => terms[text])
    .replaceAll('（', ' (')
    .replaceAll('）', ')')
    .replaceAll('、', ', ')
    .replaceAll('？', '?') as T;
}
export function useTranslation() {
  const { english } = useContext(Language);
  return <T,>(value: T) => translate(value, english);
}
export function demoName(name: string, t: (x: string) => string) {
  return /^示例(学生|教师|家长|管理员|门岗|宿管|协调员|校长)( [A-Z])?$/.test(name) ? t(name) : name;
}
