import { profile, site } from '../data.ts';
import { Stage } from '../hero/Stage.tsx';
import { asset, useRoute } from '../lib/router.tsx';

export function Hero() {
  const { lang, t } = useRoute();
  const [first, last] = profile.name[lang].split(' ');
  return (
    <section id="home" className="hero" data-living="hero">
      <div className="stage-slot"><Stage /></div>
      <div className="hero-text wrap">
        <h1 aria-label={profile.name[lang]}>
          <span>{first}</span> <span>{last}<i className="period" /></span>
        </h1>
        <div className="hero-row">
          <p className="hero-title">{profile.title[lang]}</p>
          <p className="hero-tag">{profile.tagline[lang]}</p>
          <div className="actions">
            <a className="btn" href="#work">{t.exploreWork}</a>
            <a className="btn btn-line" href={asset(site.cv[lang])} download>{t.downloadCv}</a>
            <a className="link" href="#contact">{t.getInTouch}</a>
          </div>
        </div>
      </div>
    </section>
  );
}
