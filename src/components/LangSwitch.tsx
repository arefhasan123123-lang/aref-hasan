import type { Lang } from '../data.ts';
import { href, rememberLang, useRoute } from '../lib/router.tsx';

export function LangSwitch() {
  const { lang, page, t } = useRoute();
  const other: Lang = lang === 'en' ? 'ar' : 'en';
  return (
    <a
      className="lang"
      href={href(other, page.kind === 'missing' ? undefined : page)}
      hrefLang={other}
      lang={other}
      data-lang-switch=""
      aria-label={t.switchLangLabel}
      onClick={() => rememberLang(other)}
    >
      {t.switchLang}
    </a>
  );
}
