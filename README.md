# aref.hasan

The personal portfolio and interactive CV of **Aref Hasan**, Informatics Engineering student and software developer.
English and Arabic, with a full right-to-left layout.

## What is inside

- A 3D silver AH mark lit by its own blue dot. It follows the pointer, sleeps when nobody is around, and falls back to a still image on slow devices, without WebGL, or when reduced motion is on.
- Five projects, each with its own page and a small interactive model of the idea behind it.
- Original illustrations made in Blender. They are illustrations, not screenshots of the projects.
- A one-page PDF CV in each language, generated from the same data as the site.

## Run it

Needs Node.js 22 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # http://localhost:4321
```

## Edit the content

Everything personal is in one file: [`src/data.ts`](src/data.ts). Name, bio, links, education, skills, projects.
Interface wording (buttons, headings) is in [`src/ui.ts`](src/ui.ts).

After an edit, run:

```bash
npm run update     # rebuilds both CVs, the sharing images and the site
```

- **Add a project**: copy an entry in `projects`, give it a new `slug`, and add its picture to `public/img`. Numbers, links, pages and the sitemap follow on their own.
- **Add a repository or demo link**: set `repo` or `demo` on the project. The buttons appear only when a link exists.
- **Add LinkedIn or a university**: fill the empty `linkedin` or `university` fields. Empty fields stay hidden.
- **Change the address of the site**: set `site.url`.

### تعديل المحتوى

كل المعلومات الشخصية والمشاريع والمهارات في ملف واحد: `src/data.ts`، بالعربية والإنجليزية جنبًا إلى جنب.
بعد أي تعديل شغّل `npm run update` ليُعاد بناء السيرتين الذاتيتين وصور المشاركة والموقع معًا.

## Check it

```bash
npm run check      # types and lint
npm test           # layout, links, CV, languages, keyboard, accessibility, models, motion
npm run lighthouse # phone and desktop scores
```

Tests use the installed Chrome and Edge. WebKit needs `npx playwright install webkit` once.

## How it is built

React, TypeScript and Vite. Three.js draws the mark inside a web worker, so it never holds up the page.
Every page is rendered to plain HTML at build time, and motion uses CSS and browser features instead of an animation library.

| Folder | Content |
| --- | --- |
| `src/data.ts` | All personal content |
| `src/sections`, `src/pages` | The home page sections and the project pages |
| `src/hero` | The 3D mark |
| `src/demos` | The interactive models |
| `art` | Blender scripts for the illustrations |
| `scripts` | CV, sharing images, icons, page rendering, Lighthouse |
| `tests` | Playwright tests |

## Rights

The code may be read and learned from. The name, texts, illustrations and CV belong to Aref Hasan.
