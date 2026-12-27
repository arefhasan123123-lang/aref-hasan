/** The brushed-silver AH mark, lit by its own blue dot and circled by two lights. No DOM in here: it runs inside a worker. */
import {
  AdditiveBlending, CanvasTexture, Color, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NeutralToneMapping, Path, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, RepeatWrapping, Scene, ShaderMaterial, Shape,
  SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, Vector2, WebGLRenderer, DoubleSide,
} from 'three';
import type { Moving } from '../draw/parts.ts';
import { COUNTER, DOT, OUTLINE } from '../lib/monogram.ts';
import { createPace } from '../lib/pace.ts';
import { fit, type Surface, type View } from '../lib/surface.ts';
import { simplex } from '../living/noise.ts';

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

/** A fine ring with a light running along it. The mark hides it where it passes behind. */
function orbit(radius: number, side: 1 | -1, glow: ReturnType<typeof halo>) {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { head: { value: 0 }, side: { value: side }, level: { value: 0 } },
    vertexShader: `varying float along;varying float front;
      void main(){along=uv.x;vec4 p=modelViewMatrix*vec4(position,1.);front=smoothstep(-660.,-460.,p.z);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform float head,side,level;varying float along;varying float front;
      void main(){
        float trail=pow(1.-fract((head-along)*side),7.);
        float a=(.16+.9*trail)*mix(.3,1.,front)*level;
        gl_FragColor=vec4(mix(vec3(.50,.64,.95),vec3(.42,.62,1.),trail),a);
      }`,
  });
  const ring = new Group();
  ring.add(new Mesh(new TorusGeometry(radius, 0.26, 5, 220), material));
  const light = new Group();
  const core = new MeshBasicMaterial({ color: 0xdfe9ff, transparent: true });
  const shine = new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
  const halo = new Sprite(shine);
  halo.scale.setScalar(17);
  light.add(new Mesh(new SphereGeometry(1.25, 16, 12), core), halo);
  ring.add(light);
  return {
    ring, light,
    at(turn: number, level: number) {
      material.uniforms.head!.value = turn - Math.floor(turn);
      material.uniforms.level!.value = level;
      core.opacity = shine.opacity = level; // hiding it instead would switch a lamp off, and three then rebuilds the metal
      light.position.set(Math.cos(turn * Math.PI * 2) * radius, Math.sin(turn * Math.PI * 2) * radius, 0);
    },
  };
}

export interface Options extends View {
  /** Draws one frame for the still image and stops there. */
  still?: boolean;
  running?: boolean;
}

export async function createHero(canvas: Surface, { still, running: on = false, ...view }: Options, tell: (status: Moving) => void = () => {}) {
  fit(canvas, view);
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
  // A band of light that now and then slides across the metal, on top of the normal lighting.
  const sweep = { value: -400 };
  metal.onBeforeCompile = (shader) => {
    shader.uniforms.sweep = sweep;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal=position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;uniform float sweep;')
      .replace('#include <opaque_fragment>', `
        float slide=(vLocal.x+vLocal.y*.55-sweep)/11.;
        float facing=max(0.,dot(normal,normalize(vViewPosition)));
        outgoingLight+=vec3(.52,.68,1.)*exp(-slide*slide)*(.07+.34*facing*facing)*(1.25-roughnessFactor);
        #include <opaque_fragment>`);
  };
  // Close to the faces on purpose: it leaves a gradient across the flat metal.
  const key = new PointLight(0xe6eeff, 100000, 0, 2);
  key.position.set(-190, 95, 128);
  scene.add(key);

  const mark = new Group();
  mark.add(new Mesh(geometry, metal));
  const dot = new Group();
  const home = { x: DOT.x - 79, y: DOT.y - 50, z: 0 };
  const ball = new MeshStandardMaterial({ color: BLUE, emissive: BLUE, emissiveIntensity: 0.82, roughness: 0.5 });
  dot.add(new Mesh(new SphereGeometry(DOT.r, 48, 32), ball));
  const light = halo();
  const glow = new Sprite(new SpriteMaterial({ map: light, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  glow.scale.setScalar(118);
  dot.add(glow);
  const lamp = new PointLight(0x2a62ff, 26000, 230, 1.9);
  dot.add(lamp);
  mark.add(dot);
  scene.add(mark);

  const orbits = still ? [] : [orbit(93, 1, light), orbit(80, -1, light)];
  const spark = new PointLight(0x7fa6ff, 0, 120, 1.7); // travels with the first light, so it brushes the letters as it passes
  orbits.forEach(({ ring }) => scene.add(ring));
  orbits[0]?.light.add(spark);

  /** The mark hangs on a spring: it follows the pointer, overshoots a little and settles. */
  const pointer = { x: 0, y: 0 };
  const now = { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, flare: 0 };
  const follow = (dt: number) => {
    now.vx += ((pointer.x - now.x) * 17 - now.vx * 5.2) * dt;
    now.vy += ((pointer.y - now.y) * 17 - now.vy * 5.2) * dt;
    now.vz += (-now.z * 60 - now.vz * 8) * dt;
    now.x += now.vx * dt;
    now.y += now.vy * dt;
    now.z += now.vz * dt;
    now.flare *= Math.exp(-dt * 2.2);
  };
  const next = { sweep: 2.2, length: 2.4 };
  const pose = (t: number) => {
    mark.rotation.y = REST.yaw + now.x * 0.42 + Math.sin(t * 0.45) * 0.1 + (still ? 0 : simplex(t * 0.08, 3, 0) * 0.12);
    mark.rotation.x = REST.pitch + now.y * 0.2 + Math.sin(t * 0.31) * 0.025;
    mark.position.z = now.z;
    dot.position.set(
      home.x + now.x * 6,
      home.y - now.y * 13 + Math.sin(t * 0.9) * 2.4,
      home.z + 4 + Math.hypot(now.x, now.y) * 20,
    );
    if (still) return;

    // Reflections wander over the metal because the studio around it turns, never twice the same way.
    scene.environmentRotation.set(simplex(t * 0.07, 0, 4) * 0.22, simplex(t * 0.09, 7, 0) * 0.5, 0);
    key.position.set(-190 + Math.sin(t * 0.23) * 48, 95 + Math.sin(t * 0.17 + 1) * 34, 128 + Math.sin(t * 0.29) * 16);
    const beat = 0.5 + 0.5 * simplex(t * 0.5, 0, 0) + now.flare;
    ball.emissiveIntensity = 0.74 + beat * 0.2;
    lamp.intensity = 23000 + beat * 8000;
    glow.scale.setScalar(112 + beat * 16);

    const slide = (t - next.sweep) / next.length;
    sweep.value = slide < 0 || slide > 1 ? -400 : -150 + 300 * (slide * slide * (3 - 2 * slide));
    if (slide > 1) Object.assign(next, { sweep: t + 3.5 + Math.random() * 6, length: 1.9 + Math.random() * 1.6 });

    const level = Math.min(1, t / 1.6);
    orbits.forEach(({ ring, at }, i) => {
      const side = i ? -1 : 1;
      ring.rotation.set(-1.27 + i * 0.16 + 0.13 * Math.sin(t * (0.11 + i * 0.03)) + now.y * 0.12, 0.2 * Math.sin(t * 0.083 + i * 2) + now.x * 0.2, side * (0.3 + i * 0.22) + 0.16 * Math.sin(t * 0.067 + i));
      at(side * (t * (0.062 - i * 0.012) + 0.03 * Math.sin(t * 0.21 + i * 3)) + 0.18 + i * 0.4, level);
    });
    spark.intensity = 5200 * level;
  };

  const resize = ({ width, height, ratio }: View) => {
    renderer.setDrawingBufferSize(width, height, ratio);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize(view);
  pose(0);
  await renderer.compileAsync(scene, camera);
  renderer.render(scene, camera);

  /* The loop never sleeps while the mark is on screen. If frames come slowly it gives up sharpness first, then frame rate. */
  let running = false;
  let frame = 0;
  let time = 0;
  let size = view;
  let sharpness = 1;
  const sharpen = (to: number) => {
    sharpness = to;
    resize({ ...size, ratio: Math.max(1, size.ratio * to) });
  };
  const pace = createPace(
    () => size.ratio * sharpness > 1 && (sharpen(sharpness * 0.78), true),
    () => sharpen(sharpness / 0.78),
  );
  const tick = (ms: number) => {
    frame = requestAnimationFrame(tick);
    const dt = pace.step(ms);
    if (!dt) return;
    time += dt;
    follow(dt);
    pose(time);
    renderer.render(scene, camera);
  };

  const run = (on: boolean) => {
    if (still || on === running) return;
    running = on;
    tell({ state: on ? 'moving' : 'resting' });
    if (!on) return cancelAnimationFrame(frame);
    pace.start();
    frame = requestAnimationFrame(tick);
  };
  run(on);

  return {
    /** Where the pointer is, from -1 to 1 on each axis. */
    point(x: number, y: number) {
      pointer.x = x;
      pointer.y = y;
    },
    /** A tap or a click: the mark recoils, its dot flares and a band of light runs over the metal. */
    hit(x: number, y: number) {
      now.vz -= 150;
      now.vx += x * 1.6;
      now.vy += y * 1.6;
      now.flare = 1.4;
      Object.assign(next, { sweep: time, length: 1.3 });
    },
    run,
    resize(next: View) {
      size = next;
      sharpen(sharpness);
      renderer.render(scene, camera);
    },
    stop() {
      run(false);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
export type Hero = Awaited<ReturnType<typeof createHero>>;
