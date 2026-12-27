/**
 * 3D Depth & Parallax: a sheet of light travels through the picture and lights up one
 * layer after another, while sparks drift between the layers and vanish behind them.
 */
import { ink } from '../living/batch.ts';
import { simplex } from '../living/noise.ts';
import { between, sight, type Act, type Camera } from './paint.ts';

const [WIDE, TALL, GAP, LAYERS] = [10, 6.4, 1.75, 6];
const CAMERA: Camera = { from: [-13.6, -15, 8.6], to: [0.35, 3.7, 2.55], lens: 50, size: [2000, 1250], near: 13, far: 34 };

/* The layer that the sheet has just crossed shows its depth for a moment, then turns back into the picture. */
const DRESS = `uniform vec3 sheet;uniform vec4 alongX,alongY,alongZ;uniform vec2 range;
vec3 dress(vec3 color,float near,vec2 at){
  vec3 ray=vec3(1.,at);
  float far=range.x-near*range.y;
  float x=alongX.x+far*dot(alongX.yzw,ray);
  float y=alongY.x+far*dot(alongY.yzw,ray);
  float z=alongZ.x+far*dot(alongZ.yzw,ray);
  // Every layer stands at a known distance, which is finer than the depth map can say.
  float layer=clamp(floor(y/${GAP}+.5),0.,${LAYERS - 1}.)*${GAP};
  float reach=(layer-alongY.x)/dot(alongY.yzw,ray);
  float own=(range.x-reach)/range.y;
  float part=(1.-smoothstep(.35,.6,abs(y-layer)))*smoothstep(.12,.3,z)*sheet.z;
  // Above its ridge and beside it a layer is empty. The edges of nearer frames only seem to belong to it.
  part*=1.-smoothstep(0.,.3,alongZ.x+reach*dot(alongZ.yzw,ray)-1.6-layer*.47);
  part*=1.-smoothstep(${WIDE / 2}.,${WIDE / 2 + 0.12},abs(alongX.x+reach*dot(alongX.yzw,ray)));
  part*=smoothstep(.7,.95,distance(vec3(x,y,z),vec3(1.7,6.21,4.5)))*step(.01,near); // not the moon, nor the empty sky
  float gone=(sheet.x-layer)*sheet.y;
  color=mix(color,vec3(.40,.64,1.18)*own,smoothstep(-.1,.3,gone)*exp(-max(gone,0.)*.55)*.86*part);
  return color+vec3(.14,.38,1.)*exp(-gone*gone*5.)*.6*part;
}
`;

export default function depth(): Act {
  const sparks = Array.from({ length: 64 }, () => ({
    x: between(-6.5, 7), y: between(-2.5, 11), z: between(0.3, 6.6), size: between(0.03, 0.075), seed: between(0, 900), flash: 0,
  }));
  /** Where the sheet stands, which way it moves and how strong it is. */
  const place = [0, 1, 0];
  let time = 0;
  /* The sheet moves in units of the scene, from in front of the first layer to behind the last one. */
  let sheet = -4;
  let speed = 2.4;
  let wait = 0.8;

  return {
    cameras: { depth: CAMERA },
    dress: { code: DRESS, values: { sheet: place, alongX: sight(CAMERA, 0), alongY: sight(CAMERA, 1), alongZ: sight(CAMERA, 2), range: [CAMERA.far, CAMERA.far - CAMERA.near] } },

    /** A touch sends the sheet through once more. */
    poke() {
      sheet = -3.5;
      speed = 3.4;
      wait = 0;
    },

    play(paint, dt) {
      time += dt;
      if (wait > 0) wait -= dt;
      else {
        sheet += speed * dt * (0.75 + 0.35 * Math.sin(time * 0.9));
        if (sheet > 14 || sheet < -5) {
          // Turn round or start again from the same side, never quite at the same pace.
          speed = (Math.random() < 0.45 ? -Math.sign(speed) : Math.sign(speed)) * between(1.7, 3);
          sheet = speed > 0 ? -4 : 13;
          wait = between(0.5, 2.2);
        }
      }
      const power = wait > 0 ? 0 : Math.max(0, Math.min(1, (sheet + 3.4) / 1.6, (13 - sheet) / 1.6));
      place.splice(0, 3, sheet, Math.sign(speed), power);

      // The sheet's own outline, as thin as the frames it passes.
      const edge = ink(0.85, 0.35, power * 0.85);
      const [l, r, top] = [-WIDE / 2 - 0.35, WIDE / 2 + 0.35, TALL + 0.3];
      paint.line(l, sheet, 0.05, l, sheet, top, 0.05, 0.05, edge, edge);
      paint.line(r, sheet, 0.05, r, sheet, top, 0.05, 0.05, edge, edge);
      paint.line(l, sheet, top, r, sheet, top, 0.05, 0.05, edge, edge);
      paint.line(l, sheet, 0.05, r, sheet, 0.05, 0.05, 0.05, edge, edge);
      const floor = ink(1, 0.05, power * 0.4);
      paint.line(l - 2.5, sheet, 0.03, l + 1, sheet, 0.03, 1.5, 1.5, 0, floor, 1);
      paint.line(l + 1, sheet, 0.03, r - 1, sheet, 0.03, 1.5, 1.5, floor, floor, 1);
      paint.line(r - 1, sheet, 0.03, r + 2.5, sheet, 0.03, 1.5, 1.5, floor, 0, 1);
      for (const x of [l, r]) for (const z of [0.05, top]) paint.glow(x, sheet, z, 0.3, ink(0.9, 0.4, power * 0.85));

      // The frame of each layer answers as the sheet goes through it.
      for (let i = 0; i < LAYERS; i++) {
        const y = i * GAP;
        const c = ink(0.6, 0.55, Math.max(0, 1 - Math.abs(sheet - y) / 1.5) ** 1.5 * power);
        paint.line(-WIDE / 2, y, 0.1, -WIDE / 2, y, TALL, 0.09, 0.09, c, c);
        paint.line(WIDE / 2, y, 0.1, WIDE / 2, y, TALL, 0.09, 0.09, c, c);
        paint.line(-WIDE / 2, y, TALL, WIDE / 2, y, TALL, 0.09, 0.09, c, c);
      }

      const t = time * 0.05;
      for (const s of sparks) {
        s.x += dt * (0.12 + 0.5 * simplex(s.seed, t, 0));
        s.y = Math.max(-3.5, Math.min(12, s.y + dt * 0.55 * simplex(s.seed, t, 40)));
        s.z = Math.max(0.15, Math.min(7.2, s.z + dt * 0.28 * simplex(s.seed, t, 80)));
        if (Math.abs(s.x) > 7.5) s.x = -Math.sign(s.x) * 7.4;
        s.flash = Math.max(s.flash * Math.exp(-dt * 1.8), power * Math.max(0, 1 - Math.abs(sheet - s.y) / 0.5));
        const twinkle = 0.34 + 0.22 * Math.sin(time * 1.3 + s.seed);
        paint.glow(s.x, s.y, s.z, s.size * 5 + s.flash * 0.35, ink(1, 0.05, twinkle * 0.3 + s.flash * 0.6));
        paint.glow(s.x, s.y, s.z, s.size + s.flash * 0.05, ink(0.35, 0.7, twinkle + 0.15 + s.flash), 0.8);
      }
    },
  };
}
