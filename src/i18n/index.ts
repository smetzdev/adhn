import { locales } from '../../i18n.config.mjs';

type Dict = Record<string, string>;

// Loads every src/i18n/<code>.json automatically.
const files = import.meta.glob<Dict>('./*.json', { eager: true, import: 'default' });
const dicts: Record<string, Dict> = {};
for (const [path, dict] of Object.entries(files)) {
  dicts[path.slice(2, -5)] = dict;
}

for (const code of locales) {
  if (!dicts[code]) throw new Error(`Missing translation file src/i18n/${code}.json`);
}

/** Returns a translate function for a language. Falls back to English for missing keys. */
export function useT(lang: string) {
  const dict = dicts[lang];
  const plural = new Intl.PluralRules(lang);
  return (key: string, vars: Record<string, string | number> = {}) => {
    if (typeof vars.n === 'number') {
      const pluralKey = `${key}_${plural.select(vars.n)}`;
      if (dict[pluralKey] ?? dicts.en[pluralKey]) key = pluralKey;
      else if (dict[`${key}_other`]) key = `${key}_other`;
    }
    const text = dict[key] ?? dicts.en[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
  };
}

export function languageName(lang: string) {
  return dicts[lang]?.languageName ?? lang;
}
