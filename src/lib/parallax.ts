/**
 * Depth-map parallax in one small WebGL quad: every pixel follows its line of sight from
 * near to far until it meets something in the depth map. The light of the project's
 * animation is added on top, and the same map hides it behind whatever is nearer.
 */
import { Paint, QUADS, WORDS, type Act } from '../acts/paint.ts';

const PRECISION = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
const PICTURE_VERTEX = `attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
/* The file holds two depth maps, see scripts/assets.mjs: the exact one, and one in which near things are a little larger. */
const DEPTH = `uniform sampler2D depth;
float exact(vec2 p){return texture2D(depth,vec2(p.x,clamp(p.y,.004,.996)*.5)).r;}
float grown(vec2 p){return texture2D(depth,vec2(p.x,clamp(p.y,.004,.996)*.5+.5)).r;}
`;
const PICTURE_FRAGMENT = `varying vec2 v;uniform sampler2D image;uniform vec2 cover,tilt;uniform float map;
void main(){
  vec2 uv=(vec2(v.x,1.-v.y)-.5)*cover+.5-tilt*.45;
  float hit=1.,miss=1.;
  for(int i=0;i<16;i++){
    if(grown(uv+tilt*hit)>=hit)break;
    miss=hit;hit-=.0667;
  }
  for(int i=0;i<4;i++){
    float middle=(hit+miss)*.5;
    if(grown(uv+tilt*middle)>=middle)hit=middle;else miss=middle;
  }
  vec2 at=uv+tilt*max(hit,0.);
  float near=exact(at);
  vec3 color=dress(texture2D(image,at).rgb,near,at);
  gl_FragColor=vec4(mix(color,vec3(.86,.92,1.)*near,map),1.);
}`;
const PLAIN = 'vec3 dress(vec3 color,float near,vec2 at){return color;}\n';
const LIGHT_VERTEX = `attribute vec2 p;attribute vec3 place;attribute vec3 shape;attribute vec4 ink;
varying vec3 at;varying vec3 form;varying vec3 light;
void main(){at=place;form=shape;light=ink.rgb;gl_Position=vec4(p,0.,1.);}`;
const LIGHT_FRAGMENT = `varying vec3 at;varying vec3 form;varying vec3 light;
void main(){
  float r=form.z<0.?max(abs(form.x),abs(form.y)):length(form.xy);
  float f=1.-smoothstep(1.-abs(form.z),1.,r);
  float covered=smoothstep(.022,.04,exact(at.xy)-at.z); // the map is good to about .02
  gl_FragColor=vec4(light*f*f*(1.-covered),1.);
}`;

export interface Parallax {
  /** Draws one frame: camera shift, how much of the depth map shows, and the seconds since the last frame. */
  draw(x: number, y: number, map: number, dt: number): void;
  poke(x: number, y: number): void;
  /** `scale` is the number of drawn pixels per CSS pixel. */
  resize(scale: number): void;
  destroy(): void;
}

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

export async function createParallax(canvas: HTMLCanvasElement, image: HTMLImageElement, depthSrc: string, name: string, act: Act | null): Promise<Parallax | null> {
  await image.decode().catch(() => undefined);
  const depth = await load(depthSrc);
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return null;

  const build = (vertex: string, fragment: string, attributes: string[]) => {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    attributes.forEach((attribute, i) => gl.bindAttribLocation(program, i, attribute));
    gl.linkProgram(program);
    return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
  };
  const camera = act?.cameras[name];
  const paint = act && camera ? new Paint(camera) : null;
  const dress = paint ? act!.dress : undefined;
  const ratio = image.naturalWidth / image.naturalHeight;
  const head = PRECISION + DEPTH;
  const picture = build(PICTURE_VERTEX, head + (dress?.code ?? PLAIN) + PICTURE_FRAGMENT, ['p']);
  const light = paint && build(LIGHT_VERTEX, head + LIGHT_FRAGMENT, ['p', 'place', 'shape', 'ink']);
  if (!picture || (paint && !light)) return null;

  [image, depth].forEach((source, unit) => {
    const format = unit ? gl.LUMINANCE : gl.RGB;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    ] as const) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, format, gl.UNSIGNED_BYTE, source);
  });
  const at = (name: string) => gl.getUniformLocation(picture, name);
  gl.useProgram(picture);
  gl.uniform1i(at('image'), 0);
  gl.uniform1i(at('depth'), 1);
  const [cover, tilt, map] = [at('cover'), at('tilt'), at('map')];
  const extra = dress ? Object.entries(dress.values).map(([key, value]) => [at(key), value] as const) : [];
  if (light) {
    gl.useProgram(light);
    gl.uniform1i(gl.getUniformLocation(light, 'depth'), 1);
  }

  const screen = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, screen);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const strokes = gl.createBuffer();
  if (paint) {
    gl.bindBuffer(gl.ARRAY_BUFFER, strokes);
    gl.bufferData(gl.ARRAY_BUFFER, paint.floats.byteLength, gl.DYNAMIC_DRAW);
    const order = new Uint16Array(QUADS * 6);
    for (let i = 0; i < QUADS; i++) order.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
  }
  gl.blendFunc(gl.ONE_MINUS_DST_COLOR, gl.ONE); // like two slide projectors: bright parts never burn out
  gl.enableVertexAttribArray(0);

  const frame = { width: 1, height: 1, cover: [1, 1] as [number, number], tilt: [0, 0] as [number, number] };
  const resize = (scale: number) => {
    const { clientWidth: w, clientHeight: h } = canvas;
    canvas.width = frame.width = Math.max(1, Math.round(w * scale));
    canvas.height = frame.height = Math.max(1, Math.round(h * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    const box = w / h || ratio;
    const zoom = 0.965; // a little overscan so moving never shows an edge
    frame.cover = [zoom * Math.min(1, box / ratio), zoom * Math.min(1, ratio / box)];
  };
  resize(Math.min(devicePixelRatio, 2));

  const FLOAT = 4;
  const LAYOUT = [[2, 0], [3, 2], [3, 5]] as const;
  const paintLight = (floats: Float32Array, quads: number) => {
    gl.useProgram(light);
    gl.enable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, strokes);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, floats.subarray(0, quads * 4 * WORDS));
    LAYOUT.forEach(([size, offset], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, WORDS * FLOAT, offset * FLOAT);
    });
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, WORDS * FLOAT, 8 * FLOAT);
    gl.drawElements(gl.TRIANGLES, quads * 6, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND);
    for (const i of [1, 2, 3]) gl.disableVertexAttribArray(i);
  };

  return {
    resize,
    draw(x, y, m, dt) {
      frame.tilt = [x, y * ratio];
      paint?.begin(frame);
      if (paint && dt) act!.play(paint, dt);

      gl.useProgram(picture);
      gl.bindBuffer(gl.ARRAY_BUFFER, screen);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(cover, ...frame.cover);
      gl.uniform2f(tilt, ...frame.tilt);
      gl.uniform1f(map, m);
      for (const [place, value] of extra) gl[`uniform${value.length as 2 | 3 | 4}fv`](place, value);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (paint?.quads) paintLight(paint.floats, paint.quads);
    },
    /** Where the visitor touched the frame, from 0 to 1. */
    poke(x, y) {
      if (paint) act!.poke?.((x - 0.5) * frame.cover[0] + 0.5, (y - 0.5) * frame.cover[1] + 0.5, paint);
    },
    destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
