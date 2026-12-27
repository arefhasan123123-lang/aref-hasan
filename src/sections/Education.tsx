import { Latin } from '../components/Brand.tsx';
import { education, projects } from '../data.ts';
import { href, useRoute } from '../lib/router.tsx';

export function Education() {
  const { lang, t } = useRoute();
  return (
    <section id="education" data-living="education" className="education wrap section" aria-labelledby="education-title">
      <h2 id="education-title" className="quiet">{t.educationTitle}</h2>
      <div className="degree rise">
        <p className="degree-name">{education.field[lang]}</p>
        {education.university[lang] && <p>{education.university[lang]}</p>}
        <p className="muted">{education.status[lang]}</p>
      </div>
      <div className="subjects rise">
        <h3>{t.subjectsTitle}</h3>
        <ul>
          {education.subjects.map((s) => (
            <li key={s.project}>
              <span>{s.name[lang]}</span>
              <a className="link" href={href(lang, { kind: 'project', slug: s.project })}>
                <Latin>{projects.find((p) => p.slug === s.project)!.name}</Latin>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
