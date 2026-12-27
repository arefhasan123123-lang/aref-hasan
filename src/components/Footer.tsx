import { profile } from '../data.ts';
import { useRoute } from '../lib/router.tsx';
import { Wordmark } from './Brand.tsx';
import { LangSwitch } from './LangSwitch.tsx';
import { MotionSwitch } from './MotionSwitch.tsx';

export function Footer() {
  const { lang, t } = useRoute();
  return (
    <footer className="footer wrap">
      <Wordmark />
      <p suppressHydrationWarning>© {new Date().getFullYear()} {profile.name[lang]}</p>
      <MotionSwitch labelled />
      <LangSwitch />
      <a className="link" href="#main">{t.backToTop}</a>
    </footer>
  );
}
