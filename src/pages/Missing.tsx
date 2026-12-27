import { Mark } from '../components/Brand.tsx';
import { href, useRoute } from '../lib/router.tsx';

export function Missing() {
  const { lang, t } = useRoute();
  return (
    <section className="missing wrap" data-living="missing">
      <Mark />
      <h1>{t.notFoundTitle}</h1>
      <p>{t.notFoundText}</p>
      <a className="btn" href={href(lang)}>{t.notFoundLink}</a>
    </section>
  );
}
