import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Latin } from '../components/Brand.tsx';
import { DepthImage } from '../components/DepthImage.tsx';
import { Status } from '../components/Status.tsx';
import { projectNumber, projects } from '../data.ts';
import { asset, href, keepPlace, useRoute } from '../lib/router.tsx';

const DEMOS: Record<string, () => Promise<{ default: ComponentType }>> = {
  campusworld: () => import('../demos/Campus.tsx'),
  'smart-parking-escape': () => import('../demos/Parking.tsx'),
  'mimo-ber-simulation': () => import('../demos/Mimo.tsx'),
  'depth-parallax': () => import('../demos/Depth.tsx'),
  'virus-propagation': () => import('../demos/Virus.tsx'),
};
const TALL = { name: 'campus-tall', widths: [1200, 800] };

export function ProjectPage({ slug }: { slug: string }) {
  const { lang, t } = useRoute();
  const index = projects.findIndex((p) => p.slug === slug);
  const p = projects[index]!;
  const next = projects[(index + 1) % projects.length]!;
  const campus = p.image === 'campus';

  return (
    <article className="project">
      <header className="project-head wrap" data-living={slug}>
        <a className="link back" href={href(lang, undefined, '#projects')}>{t.allProjects}</a>
        <h1><span className="num">{projectNumber(slug)}</span><Latin>{p.name}</Latin></h1>
        <p className="lead">{p.summary[lang]}</p>
        <dl className="facts">
          <div><dt>{t.statusLabel}</dt><dd><Status kind={p.status} /></dd></div>
          <div><dt>{t.category}</dt><dd>{p.category[lang]}</dd></div>
          <div><dt>{t.credit}</dt><dd>{p.credit[lang]}</dd></div>
        </dl>
      </header>
      <figure className="project-visual" data-image={p.image} data-exhibit="">
        <DepthImage
          name={p.image} alt={p.imageAlt[lang]} sizes="100vw" priority
          {...(campus && { widths: [2400, 1600, 960], tall: TALL })}
        />
        <figcaption className="wrap">{t.illustration}</figcaption>
      </figure>

      <div className="story wrap" data-living="story">
        <section><h2>{t.overview}</h2><p className="lead">{p.overview[lang]}</p></section>
        <section><h2>{t.problem}</h2><p>{p.problem[lang]}</p></section>
        <section><h2>{t.solution}</h2><p>{p.solution[lang]}</p></section>
        <section><h2>{t.features}</h2><ul className="ticks">{p.features[lang].map((f) => <li key={f}>{f}</li>)}</ul></section>
        <section><h2>{t.technologies}</h2><p className="tech tech-large">{p.tech.map((x) => <Latin key={x}>{x}</Latin>)}</p></section>
        {p.gallery && p.gallery.length > 0 && (
          <section>
            <h2>{t.gallery}</h2>
            <div className="gallery">
              {p.gallery.map((g) => <img key={g.src} src={asset(g.src)} alt={g.alt[lang]} width={g.width} height={g.height} loading="lazy" />)}
            </div>
          </section>
        )}
        {(p.repo || p.demo) && (
          <section>
            <h2>{t.links}</h2>
            <p className="actions">
              {p.repo && <a className="btn btn-line" href={p.repo} target="_blank" rel="noopener">{t.repo}</a>}
              {p.demo && <a className="btn" href={p.demo} target="_blank" rel="noopener">{t.liveDemo}</a>}
            </p>
          </section>
        )}
      </div>

      <DemoSlot slug={slug} />

      <nav className="next" aria-label={t.nextProject} data-exhibit="">
        <DepthImage
          key={next.slug} name={next.image} alt="" sizes="100vw"
          {...(next.image === 'campus' && { widths: [2400, 1600, 960], tall: TALL })}
        />
        <a href={href(lang, { kind: 'project', slug: next.slug })}>
          <span>{t.nextProject}</span>
          <Latin>{next.name}</Latin>
        </a>
      </nav>
    </article>
  );
}

/** Has the site been published anew since this page was opened? Its old files are gone then. */
async function outdated() {
  const script = document.querySelector('script[type="module"]')!.getAttribute('src')!;
  const page = await fetch(location.href, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : ''), () => '');
  return page !== '' && !page.includes(script);
}

/** Loads the interactive model when the reader gets close to it. */
function DemoSlot({ slug }: { slug: string }) {
  const { t } = useRoute();
  const box = useRef<HTMLElement>(null);
  const [Demo, setDemo] = useState<ComponentType | null>(null);

  useEffect(() => {
    const load = DEMOS[slug];
    if (!load) return;
    let gone = false;
    let timer = 0;
    const failed = async () => {
      const old = await outdated();
      if (gone) return;
      if (old) {
        keepPlace();
        location.reload();
      } else timer = window.setTimeout(() => watcher.observe(box.current!), 4000); // a weak connection: once more
    };
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return;
      watcher.disconnect();
      load().then((m) => !gone && setDemo(() => m.default), failed);
    }, { rootMargin: '700px' });
    watcher.observe(box.current!);
    return () => {
      gone = true;
      clearTimeout(timer);
      watcher.disconnect();
    };
  }, [slug]);

  if (!DEMOS[slug]) return null;
  return (
    <section className="try wrap section" data-living="try" ref={box} aria-labelledby="try-title">
      <header>
        <h2 id="try-title">{t.tryTitle}</h2>
        <p className="muted">{t.tryNote}</p>
      </header>
      <div className="demo" data-demo={slug}>{Demo && <Demo />}</div>
    </section>
  );
}
