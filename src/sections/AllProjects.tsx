import { useEffect, useRef, useState } from 'react';
import { Latin } from '../components/Brand.tsx';
import { DepthImage } from '../components/DepthImage.tsx';
import { Status } from '../components/Status.tsx';
import { projectNumber, projects } from '../data.ts';
import { href, useRoute } from '../lib/router.tsx';

export function AllProjects() {
  const { lang, t } = useRoute();
  const list = useRef<HTMLOListElement>(null);
  const [current, setCurrent] = useState(projects[1]!.slug);

  useEffect(() => {
    const watcher = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setCurrent((e.target as HTMLElement).dataset.slug!)),
      { rootMargin: '-45% 0px -50% 0px' },
    );
    list.current!.querySelectorAll('[data-slug]').forEach((el) => watcher.observe(el));
    return () => watcher.disconnect();
  }, []);

  return (
    <section id="projects" data-living="projects" className="all wrap section" aria-labelledby="projects-title">
      <div className="all-side">
        <h2 id="projects-title">{t.projectsTitle}</h2>
        <p className="muted">{t.projectsIntro}</p>
        <nav aria-label={t.projectIndex}>
          <ol className="index">
            {projects.map((p) => (
              <li key={p.slug} data-current={p.slug === current}>
                <a href={href(lang, { kind: 'project', slug: p.slug })}>
                  <span>{projectNumber(p.slug)}</span>
                  <Latin>{p.name}</Latin>
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>
      <ol className="exhibits" ref={list} start={2}>
        {projects.slice(1).map((p) => (
          <li key={p.slug} className="exhibit" data-slug={p.slug} data-exhibit="">
            <DepthImage name={p.image} alt={p.imageAlt[lang]} sizes="(max-width: 1023px) 100vw, 64vw" />
            <div className="exhibit-text">
              <div>
                <h3>
                  <a href={href(lang, { kind: 'project', slug: p.slug })}><Latin>{p.name}</Latin></a>
                </h3>
                <p className="exhibit-meta"><Status kind={p.status} /><span>{p.category[lang]}</span></p>
              </div>
              <div>
                <p className="exhibit-sum">{p.summary[lang]}</p>
                <p className="tech">{p.tech.map((x) => <Latin key={x}>{x}</Latin>)}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
