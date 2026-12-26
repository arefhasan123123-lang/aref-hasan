/** The brushed-silver AH mark, lit by its own blue dot. No DOM in here: it runs inside a worker. */
import {
  AdditiveBlending, CanvasTexture, Color, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NeutralToneMapping, Path, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, RepeatWrapping, Scene, Shape,
  SphereGeometry, Sprite, SpriteMaterial, Vector2, WebGLRenderer, DoubleSide,
} from 'three';
import { COUNTER, DOT, OUTLINE } from '../lib/monogram.ts';

const REST = { yaw: -0.5, pitch: 0.13 };
const BLUE = 0x2a6dff;

function studio(renderer: WebGLRenderer) {
  const room = new Scene();
  room.background = new Color(0x020409);
  const panel = (w: number, h: number, color: number, power: number, at: [number, number, number]) => {
    const material = new MeshBasicMaterial({ color, side: DoubleSide });
    material.color.multiplyScalar(power);
    const mesh = new Mesh(new PlaneGeometry(w, h), material);
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(9, 3.2, 0xe8f0ff, 7.5, [-4, 8, 5]);
  panel(5, 7, 0xc9d6f0, 1.15, [-9, 2.5, 5]); // what the front faces mirror
  panel(1.2, 8, 0xffffff, 7, [-9.5, 1, 0.5]);
  panel(3, 8, 0x8ea9e0, 0.75, [8, 0.5, -5]); // what the right-hand sides mirror
  panel(1, 9, 0xdfe9ff, 5, [9, 2, 1]);
  panel(10, 1.0, 0x9fb9ff, 2.2, [0, -7, 5]);
  const pmrem = new PMREMGenerator(renderer);
  const map = pmrem.fromScene(room, 0.12, 0.1, 40).texture;
  pmrem.dispose();
  return map;
}

/** Fine horizontal scratches, used as a roughness map. */
function brushed() {
  const size = 512;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#b0b0b0';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1500; i++) {
    const v = 130 + Math.random() * 110;
    ctx.fillStyle = `rgba(${v | 0},${v | 0},${v | 0},.28)`;
    const [x, y, w] = [Math.random() * size, Math.random() * size, 120 + Math.random() * 360];
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x - size, y, w, 1); // wraps, so the tile has no seam
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(1 / 110, 1 / 110);
  return texture;
}

function halo() {
  const size = 128;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(58,120,255,.62)');
  g.addColorStop(0.28, 'rgba(42,105,255,.24)');
  g.addColorStop(0.6, 'rgba(30,85,255,.06)');
  g.addColorStop(1, 'rgba(20,70,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new CanvasTexture(canvas);
}

export interface View { width: number; height: number; ratio: number }
interface Options extends View {
  /** Draws one frame for the still image and stops there. */
  still?: boolean;
  /** Told when the loop starts and when it goes to sleep. */
  onAwake?: (awake: boolean) => void;
}

export async function createHero(canvas: HTMLCanvasElement | OffscreenCanvas, { still, onAwake, ...view }: Options) {
  const renderer = new WebGLRenderer({
    canvas, alpha: true, antialias: true, powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: !still, preserveDrawingBuffer: still,
  });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new Scene();
  scene.environment = studio(renderer);
  const scratches = brushed();
  const camera = new PerspectiveCamera(22, 1, 10, 1200);
  camera.position.set(0, 0, 560);

  const shape = new Shape(OUTLINE.map(([x, y]) => new Vector2(x, y)));
  shape.holes.push(new Path(COUNTER.map(([x, y]) => new Vector2(x, y))));
  const geometry = new ExtrudeGeometry(shape, {
    depth: 27, bevelEnabled: true, bevelThickness: 1.7, bevelSize: 1.5, bevelOffset: -1.5, bevelSegments: 4, curveSegments: 1,
  });
  geometry.translate(-79, -50, -13.5);
  const metal = new MeshStandardMaterial({ color: 0xc3cad6, metalness: 1, roughness: 0.46, roughnessMap: scratches });
  // Close to the faces on purpose: it leaves a gradient across the flat metal.
  const key = new PointLight(0xe6eeff, 100000, 0, 2);
  key.position.set(-190, 95, 128);
  scene.add(key);

  const mark = new Group();
  mark.add(new Mesh(geometry, metal));
  const dot = new Group();
  const home = { x: DOT.x - 79, y: DOT.y - 50, z: 0 };
  dot.add(new Mesh(new SphereGeometry(DOT.r, 48, 32), new MeshStandardMaterial({ color: BLUE, emissive: BLUE, emissiveIntensity: 0.82, roughness: 0.5 })));
  const glow = new Sprite(new SpriteMaterial({ map: halo(), blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  glow.scale.setScalar(118);
  dot.add(glow);
  dot.add(new PointLight(0x2a62ff, 26000, 230, 1.9));
  mark.add(dot);
  scene.add(mark);

  const pointer = { x: 0, y: 0 };
  const now = { x: 0, y: 0 };
  const pose = (t: number) => {
    mark.rotation.y = REST.yaw + now.x * 0.42 + Math.sin(t * 0.45) * 0.1;
    mark.rotation.x = REST.pitch + now.y * 0.2 + Math.sin(t * 0.31) * 0.025;
    dot.position.set(
      home.x + now.x * 6,
      home.y - now.y * 13 + Math.sin(t * 0.9) * 2.4,
      home.z + 4 + Math.hypot(now.x, now.y) * 20,
    );
  };

  const resize = ({ width, height, ratio }: View) => {
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize(view);
  pose(0);
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);

  /* Loop: about 30 frames a second while someone is around, then it goes to sleep. */
  const STAY = 14000;
  let visible = true;
  let frame = 0;
  let last = 0;
  let time = 0;
  let awakeUntil = 0;
  const tick = (ms: number) => {
    frame = 0;
    const moving = Math.abs(pointer.x - now.x) + Math.abs(pointer.y - now.y) > 0.004;
    const step = ms - last;
    if (moving ? step > 12 : step > 30) {
      time += Math.min(step, 60) / 1000;
      last = ms;
      const ease = 1 - Math.exp(-Math.min(step, 60) / 190);
      now.x += (pointer.x - now.x) * ease;
      now.y += (pointer.y - now.y) * ease;
      pose(time);
      renderer.render(scene, camera);
    }
    if (visible && ms < awakeUntil) frame = requestAnimationFrame(tick);
    else onAwake?.(false);
  };
  const wake = () => {
    if (still || !visible) return;
    awakeUntil = performance.now() + STAY;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
    onAwake?.(true);
  };
  wake();

  return {
    /** Where the pointer is, from -1 to 1 on each axis. */
    point(x: number, y: number) {
      pointer.x = x;
      pointer.y = y;
      wake();
    },
    show(next: boolean) {
      visible = next;
      wake();
    },
    resize(next: View) {
      resize(next);
      renderer.render(scene, camera);
    },
  };
}
