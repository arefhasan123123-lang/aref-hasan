import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { motionOn } from './lib/motion.ts';
import { parse } from './lib/router.tsx';
import './styles.css';

const root = document.getElementById('root')!;
const route = parse(location.pathname);
document.documentElement.lang = route.lang;
document.documentElement.dir = route.lang === 'ar' ? 'rtl' : 'ltr';
document.documentElement.dataset.motion = motionOn() ? 'on' : 'off';
const app = (
  <StrictMode>
    <App route={route} />
  </StrictMode>
);

// Production pages are prerendered; the dev server starts from an empty root.
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
