import { profile } from '../data.ts';
import { useRoute } from '../lib/router.tsx';

export function About() {
  const { lang, t } = useRoute();
  const [lead, ...rest] = profile.about[lang];
  return (
    <section id="about" data-living="about" className="about wrap section" aria-labelledby="about-title">
      <h2 id="about-title" className="quiet">{t.aboutTitle}</h2>
      <div className="about-text">
        <p className="lead rise">{lead}</p>
        <div className="about-rest rise">{rest.map((p) => <p key={p}>{p}</p>)}</div>
      </div>
      <div className="interests rise">
        <h3>{t.interestsTitle}</h3>
        <ul>{profile.interests.map((i) => <li key={i.en}>{i[lang]}</li>)}</ul>
      </div>
    </section>
  );
}
