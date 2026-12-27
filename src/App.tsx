import { useEffect } from 'react';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { describe } from './lib/head.ts';
import { Living } from './living/Living.tsx';
import { Router, useRoute, type Route } from './lib/router.tsx';
import { Home } from './pages/Home.tsx';
import { Missing } from './pages/Missing.tsx';
import { ProjectPage } from './pages/ProjectPage.tsx';

function Shell() {
  const { lang, page, t } = useRoute();
  useEffect(() => {
    const { title, description } = describe({ lang, page });
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [lang, page]);

  return (
    <>
      <a className="skip" href="#main">{t.skip}</a>
      <Living />
      <Header />
      <main id="main" tabIndex={-1}>
        {page.kind === 'home' && <Home />}
        {page.kind === 'project' && <ProjectPage key={page.slug} slug={page.slug} />}
        {page.kind === 'missing' && <Missing />}
      </main>
      <Footer />
    </>
  );
}

export const App = ({ route }: { route: Route }) => (
  <Router initial={route}>
    <Shell />
  </Router>
);
