import { useState } from 'react';
import { Latin } from '../components/Brand.tsx';
import { projects, skills, type Level, type Skill } from '../data.ts';
import { useRoute } from '../lib/router.tsx';

const LEVELS: Level[] = ['practice', 'concept', 'learning'];

export function Skills() {
  const { lang, t } = useRoute();
  const [filter, setFilter] = useState('');
  const present = LEVELS.filter((l) => skills.some((g) => g.items.some((s) => s.level === l)));
  const label = (s: Skill) => (lang === 'ar' && s.ar ? s.ar : <Latin>{s.name}</Latin>);

  return (
    <section id="skills" data-living="skills" className="skills wrap section" aria-labelledby="skills-title">
      <header>
        <h2 id="skills-title">{t.skillsTitle}</h2>
        <p className="muted">{t.skillsIntro}</p>
      </header>
      <div className="filter" role="group" aria-label={t.usedIn}>
        <button type="button" aria-pressed={filter === ''} onClick={() => setFilter('')}>{t.allSkills}</button>
        {projects.map((p) => (
          <button key={p.slug} type="button" aria-pressed={filter === p.slug} onClick={() => setFilter(filter === p.slug ? '' : p.slug)}>
            <Latin>{p.name}</Latin>
          </button>
        ))}
      </div>
      <dl className="groups" data-filtered={filter !== ''}>
        {skills.map(({ group, items }) => (
          <div key={group.en} className="rise">
            <dt>{group[lang]}</dt>
            <dd>
              <ul>
                {items.map((s) => (
                  <li key={s.name} data-level={s.level} data-on={filter === '' || s.in?.includes(filter) === true}>
                    {label(s)}
                    {s.level !== 'practice' && <span className="sr"> ({t.levels[s.level]})</span>}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
      <ul className="legend" aria-hidden="true">
        {present.map((l) => <li key={l} data-level={l}>{t.levels[l]}</li>)}
      </ul>
    </section>
  );
}
