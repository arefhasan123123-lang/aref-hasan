import { About } from '../sections/About.tsx';
import { AllProjects } from '../sections/AllProjects.tsx';
import { Contact } from '../sections/Contact.tsx';
import { Education } from '../sections/Education.tsx';
import { Featured } from '../sections/Featured.tsx';
import { Hero } from '../sections/Hero.tsx';
import { Skills } from '../sections/Skills.tsx';

export const Home = () => (
  <>
    <Hero />
    <About />
    <Featured />
    <AllProjects />
    <Skills />
    <Education />
    <Contact />
  </>
);
