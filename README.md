# aref.hasan

**[arefhasan123123-lang.github.io/aref-hasan](https://arefhasan123123-lang.github.io/aref-hasan/)** &nbsp;·&nbsp; **[العربية](https://arefhasan123123-lang.github.io/aref-hasan/ar/)**

The personal portfolio and interactive CV of **Aref Hasan**, Informatics Engineering student and software developer.
English and Arabic, with a full right-to-left layout.

![Home page on a wide screen: the silver AH mark inside the living network](docs/desktop.webp)

![Six phone screens: home page in English and Arabic, CampusWorld, skills, the virus simulation and the contact part](docs/phone.webp)

## What is inside

- A living network behind the whole site: nodes on springs, links between neighbours, pulses of light, a free swarm, slowly turning solids and a digital sea. It changes figure from section to section, and by itself when the reader stays.
- It answers the pointer, a tap, a held finger, a sideways drag and scrolling, and then returns to its own movement. Touch never holds up scrolling.
- A 3D silver AH mark lit by its own blue dot, with moving reflections. It follows the pointer, the finger and the tilt of the phone.
- Five projects, each with its own page, an animated picture that shows its idea, and a small interactive model.
- Original illustrations made in Blender. They are illustrations, not screenshots of the projects.
- A switch that stops all motion. For visitors whose system asks for reduced motion, everything is still from the start.
- A one-page PDF CV in each language, generated from the same data as the site.

## Run it

Needs Node.js 22 or newer.

```bash
npm install
npm run dev        # while working on it
npm run build      # production build in dist/
npm run preview    # shows that build
```

`dev` and `preview` print the address to open.

## Edit the content

Everything personal is in one file: [`src/data.ts`](src/data.ts). Name, bio, links, education, skills, projects.
Interface wording (buttons, headings) is in [`src/ui.ts`](src/ui.ts).

The file can be edited right here on GitHub: open it, press the pencil, change it and commit to `main`.
A few minutes later the change is online, in both CVs and the sharing images too.

To see a change on your own computer first:

```bash
npm run update     # rebuilds both CVs, the sharing images and the site
npm run preview
```

- **Add a project**: copy an entry in `projects`, give it a new `slug`, and add its picture to `public/img`. Numbers, links, pages and the sitemap follow on their own.
- **Add a repository or demo link**: set `repo` or `demo` on the project. The buttons appear only when a link exists.
- **Add LinkedIn, a mail address or a university**: fill the empty `linkedin`, `email` or `university` fields. Empty fields stay hidden, on the site and in the CVs.
- **Change the address of the site**: set `site.url`. The build, the CVs, search engines and shared links follow.

### تعديل المحتوى

كل المعلومات الشخصية والمشاريع والمهارات في ملف واحد: `src/data.ts`، بالعربية والإنجليزية جنبًا إلى جنب.
يمكن تعديله من GitHub مباشرة: افتح الملف، واضغط رمز القلم، وعدّل ما تريد، ثم احفظ التغيير على `main`.
بعد دقائق يظهر التعديل على الموقع المنشور، ومعه السيرتان الذاتيتان وصور المشاركة.

## Check it

```bash
npm run check      # types and lint
npm test           # layout, links, CV, languages, keyboard, accessibility, models, motion, touch, readability
npm run lighthouse # phone and desktop scores
```

Tests use the installed Chrome and Edge. WebKit needs `npx playwright install webkit` once.
With `ONLINE=1` in the environment, the same tests run against the published site.

## Publish it

Every change on `main` is built and published on GitHub Pages on its own, by [`publish.yml`](.github/workflows/publish.yml).
The [Actions](https://github.com/arefhasan123123-lang/aref-hasan/actions) page shows how far it is.
If a change breaks the build, nothing is published and the version before it stays online.

## How it is built

React, TypeScript and Vite. Every page is rendered to plain HTML at build time, and the page itself moves with CSS and browser features instead of an animation library.

The living network, the 3D mark (Three.js) and the moving project pictures are all drawn in one web worker, so they never hold up the page.
It is one worker for everything because Chrome can lock up when several of them share a busy graphics chip.
Drawing stops when the tab is hidden, and each part stops while it is off screen.
If the drawing ever fails, the still pictures underneath are shown again.
The network measures its own frame time and adjusts the number of nodes, the sharpness and the effects to the device.
Where WebGL 2 is missing it is drawn on a plain canvas, and where workers cannot draw it runs on the page.

To change what the network does, edit [`src/living/scenes.ts`](src/living/scenes.ts): one line per section with its figures, its place on wide screens, phones and tablets, its brightness and its number of pulses.
The figures themselves are in [`src/living/shapes.ts`](src/living/shapes.ts).
Behind text everything becomes dim on its own, and the tests measure the contrast of every line while the network moves.

The animations in the project pictures are in [`src/acts`](src/acts). They use the same 3D coordinates as the Blender scenes, and a depth map hides them behind the objects.
How a picture dissolves into the page is set in the styles with `--low`, `--high` and `--dim`.

| Folder | Content |
| --- | --- |
| `src/data.ts` | All personal content |
| `src/sections`, `src/pages` | The home page sections and the project pages |
| `src/draw` | The drawing thread, and the page's side of it |
| `src/living` | The living network behind the site |
| `src/acts` | The animations in the project pictures |
| `src/hero` | The 3D mark |
| `src/demos` | The interactive models |
| `art` | Blender scripts for the illustrations; `npm run assets` turns the renders into web images and depth maps |
| `scripts` | CV, sharing images, icons, page rendering, Lighthouse |
| `tests` | Playwright tests |

## Rights

The code may be read and learned from. The name, texts, illustrations and CV belong to Aref Hasan.
