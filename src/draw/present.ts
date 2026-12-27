/**
 * The page's side of everything that is drawn: gives each part a canvas, runs it in the
 * drawing thread, and finds another way where that is not possible.
 */
import type { FromThread, Kind, Loader, News, Parts, ToThread } from './parts.ts';

type Calls<K extends Kind> = Omit<Parts[K]['part'], 'stop'>;
type Method = (...args: never[]) => void;
type Call<K extends Kind> = <C extends keyof Calls<K>>(call: C, ...args: Calls<K>[C] extends Method ? Parameters<Calls<K>[C]> : never) => void;
export interface Drawing<K extends Kind> {
  /** Tells the part something. Nothing happens while it is not there. */
  call: Call<K>;
  stop(): void;
}
/** One way to run a part. */
export interface Way<K extends Kind> {
  thread: 'worker' | 'page';
  options: () => Parts[K]['options'];
}
interface Listener<K extends Kind> {
  /** The first picture has been drawn. */
  ready(): void;
  /** The canvas is gone again, for a moment or for good. */
  gone(): void;
  tell(status: Parts[K]['status'], canvas: HTMLCanvasElement): void;
}
type Hear = (news: News) => void;

/* ── In the drawing thread ──────────────────────────────────────────────── */
/** The thread is asked every so many milliseconds whether it is still there, and may miss so many calls. */
const PULSE = 2500;
const PATIENCE = 4;
const listening = new Map<number, Hear>();
let thread: Worker | null = null;
let impossible = false;
let silent = false;
let last = 0;

function open(): Worker {
  if (thread) return thread;
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const all = (news: News) => [...listening.values()].forEach((hear) => hear(news));
  let answered = false;
  let missed = 0;
  worker.onmessage = ({ data }: MessageEvent<FromThread>) => {
    answered = true;
    missed = 0;
    if (silent) {
      silent = false;
      all('lost');
    } else if (data !== 'here') listening.get(data.id)?.(data.news);
  };
  worker.onerror = () => {
    if (answered) return all('lost');
    clearInterval(pulse);
    worker.terminate();
    impossible = true;
    all('cannot');
  };
  /* A browser under heavy load can lose track of its graphics chip; the thread then waits for ever.
     Nothing else is asked of the chip after that, a second thread would lock up the page as well:
     the still pictures come back, and everything starts again if the thread ever answers. */
  const pulse = setInterval(() => {
    if (document.hidden || !answered) missed = 0;
    else if (++missed < PATIENCE) worker.postMessage('there?' satisfies ToThread);
    else if (missed === PATIENCE) {
      silent = true;
      all('silent');
    }
  }, PULSE);
  return (thread = worker);
}

function inThread<K extends Kind>(canvas: HTMLCanvasElement, kind: K, options: Parts[K]['options'], hear: Hear): Drawing<K> {
  const id = ++last;
  let worker: Worker;
  try {
    worker = open();
  } catch {
    impossible = true; // the browser forbids workers here
    queueMicrotask(() => hear('cannot'));
    return { call: () => {}, stop: () => {} };
  }
  const surface = canvas.transferControlToOffscreen();
  const send = (message: ToThread, transfer: Transferable[] = []) => worker.postMessage(message, transfer);
  listening.set(id, hear);
  if (!silent) send({ id, start: kind, canvas: surface, options }, [surface]);
  return {
    call: (call, ...args) => silent || send({ id, call: call as string, args }),
    stop() {
      listening.delete(id);
      send({ id, call: 'stop', args: [] });
    },
  };
}

/* ── On the page itself ─────────────────────────────────────────────────── */
/* For browsers that cannot draw in a worker. The 3D mark would be too much for the page; its still picture stays. */
const HERE: { [K in Kind]?: Loader<K> } = {
  network: async (options) => {
    const { createEngine } = await import('../living/engine.ts');
    return (canvas, tell) => createEngine(canvas, options, tell);
  },
  picture: async (options) => (await import('../acts/picture.ts')).loadPicture(options),
};

function onPage<K extends Kind>(canvas: HTMLCanvasElement, kind: K, options: Parts[K]['options'], hear: Hear): Drawing<K> {
  let gone = false;
  const tell: Hear = (news) => gone || hear(news);
  const loading = (HERE[kind] as Loader<K> | undefined)?.(options);
  const part = Promise.resolve(loading).then((create) => (create && !gone ? create(canvas, tell) : null)).catch(() => null);
  canvas.addEventListener('webglcontextlost', () => tell('lost'));
  void part.then((made) => tell(made ? 'ready' : 'cannot'));
  return {
    call: (call, ...args) => void part.then((made) => !gone && (made as Record<keyof Calls<K>, Method> | null)?.[call](...args)),
    stop() {
      gone = true;
      void part.then((made) => made?.stop());
    },
  };
}

/* ── Either way ─────────────────────────────────────────────────────────── */
const can = ({ thread }: Way<Kind>) =>
  thread === 'page' || (!impossible && typeof Worker !== 'undefined' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype);

/** Puts a part into a box, the first way that works, and starts it again if the browser takes it away. */
export function present<K extends Kind>(box: HTMLElement, kind: K, ways: Way<K>[], listener: Listener<K>): Drawing<K> {
  let way = 0;
  let setbacks = 0;
  let timer = 0;
  let over = false;
  let now: Drawing<K> | null = null;

  const attempt = () => {
    if (over) return;
    // A page in the background waits. It would only take the graphics chip from the one on screen.
    if (document.hidden) return document.addEventListener('visibilitychange', attempt, { once: true });
    while (ways[way] && !can(ways[way]!)) way++;
    const mine = ways[way];
    if (!mine) return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    box.append(canvas);
    const run = (mine.thread === 'worker' ? inThread : onPage)(canvas, kind, mine.options(), (news) => {
      if (over) return;
      if (news === 'ready') listener.ready();
      else if (news === 'silent') listener.gone();
      else if (typeof news === 'object') listener.tell(news, canvas);
      else {
        now?.stop();
        if (news === 'cannot') way++;
        else if (++setbacks > 3) return; // the still page is better than one that keeps blinking
        timer = window.setTimeout(attempt, news === 'cannot' ? 0 : 1200);
      }
    });
    now = {
      call: run.call,
      stop() {
        now = null;
        run.stop();
        canvas.remove();
        listener.gone();
      },
    };
  };
  attempt();

  return {
    call: (call, ...args) => now?.call(call, ...args),
    stop() {
      over = true;
      clearTimeout(timer);
      now?.stop();
    },
  };
}
