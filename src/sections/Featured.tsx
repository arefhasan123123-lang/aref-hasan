import { Latin } from '../components/Brand.tsx';
import { DepthImage } from '../components/DepthImage.tsx';
import { Status } from '../components/Status.tsx';
import { projects } from '../data.ts';
import { href, useRoute } from '../lib/router.tsx';

const TALL = { name: 'campus-tall', widths: [1200, 800] };

export function Featured() {
  const { lang, t } = useRoute();
  const p = projects[0]!;
  const link = href(lang, { kind: 'project', slug: p.slug });
  return (
    <section id="work" data-living="work" className="featured" aria-labelledby="work-title">
      <div className="featured-visual" data-exhibit="">
        <DepthImage name={p.image} alt={p.imageAlt[lang]} sizes="100vw" widths={[2400, 1600, 960]} tall={TALL} strength={1.15} />
        <div className="featured-head wrap">
          <p className="featured-kicker">{t.featuredTitle}</p>
          <h2 id="work-title"><a href={link}><Latin>{p.name}</Latin></a></h2>
          <p className="featured-meta"><Status kind={p.status} /><span>{p.category[lang]}</span></p>
        </div>
      </div>
      <div className="featured-body wrap">
        <div className="rise">
          <p className="lead">{p.overview[lang]}</p>
          <a className="btn" href={link}>{t.viewProject}</a>
        </div>
        <div className="rise">
          <h3>{t.features}</h3>
          <ul className="ticks">{p.features[lang].map((f) => <li key={f}>{f}</li>)}</ul>
          <h3>{t.technologies}</h3>
          <p className="tech">{p.tech.map((x) => <Latin key={x}>{x}</Latin>)}</p>
        </div>
      </div>
      <Tested />
    </section>
  );
}

/** The verified two-network test, drawn as the path a packet takes. */
function Tested() {
  const { t } = useRoute();
  return (
    <div className="tested wrap rise">
      <div>
        <h3>{t.testedTitle}</h3>
        <p>{t.tested}</p>
      </div>
      <ol className="wire">
        <li><b>{t.deviceA}</b><span>{t.networkA}</span></li>
        <li><b><Latin>Playit.gg</Latin></b><span><Latin>UDP</Latin></span></li>
        <li><b>{t.deviceB}</b><span>{t.networkB}</span></li>
      </ol>
    </div>
  );
}
