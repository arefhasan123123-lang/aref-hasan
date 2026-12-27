/**
 * Depth-map parallax in one small WebGL quad: every pixel follows its line of sight from
 * near to far until it meets something in the depth map. The light of the project's
 * animation is added on top, and the same map hides it behind whatever is nearer.
 */
import { Paint, QUADS, WORDS, type Act } from '../acts/paint.ts';
import { build } from './shaders.ts';
import { fit, type Surface, type View } from './surface.ts';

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
/* A picture can dissolve towards its lower and upper end; `ends` tells where it is fully there, and how much it is dimmed. */
const FADE = `uniform vec3 ends;
float ramp(float t){t=clamp(t,0.,1.);return t*t*(2.-t);}
float fade(float up){return ramp(up/ends.x)*ramp((1.-up)/ends.y);}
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
  float a=fade(v.y);
  gl_FragColor=vec4(mix(mix(color,vec3(.86,.92,1.)*near,map),vec3(.016,.024,.047),ends.z)*a,a);
}`;
const PLAIN = 'vec3 dress(vec3 color,float near,vec2 at){return color;}\n';
const LIGHT_VERTEX = `attribute vec2 p;attribute vec3 place;attribute vec3 shape;attribute vec4 ink;
varying vec3 at;varying vec4 form;varying vec3 light;
void main(){at=place;form=vec4(shape,p.y*.5+.5);light=ink.rgb;gl_Position=vec4(p,0.,1.);}`;
const LIGHT_FRAGMENT = `varying vec3 at;varying vec4 form;varying vec3 light;
void main(){
  float r=form.z<0.?max(abs(form.x),abs(form.y)):length(form.xy);
  float f=1.-smoothstep(1.-abs(form.z),1.,r);
  float covered=smoothstep(.022,.04,exact(at.xy)-at.z); // the map is good to about .02
  gl_FragColor=vec4(light*f*f*(1.-covered)*fade(form.w)*(1.-ends.z),1.);
}`;

/** How a picture blends into the page: it is fully there between `low` and `high` (0 at its lower edge), and `dim` darkens it. */
export interface Blend {
  low: number;
  high: number;
  dim: number;
}

export interface Parallax {
  /** Draws one frame: camera shift, how much of the depth map shows, and the seconds since the last frame. */
  draw(x: number, y: number, map: number, dt: number): void;
  poke(x: number, y: number): void;
  resize(view: View): void;
  destroy(): void;
}

/** The picture and its depth map, with the file name by which an act knows the camera. */
export interface Scene {
  file: string;
  image: ImageBitmap | HTMLImageElement;
  depth: ImageBitmap | HTMLImageElement;
  act: Act | null;
  blend: Blend;
}

export async function createParallax(canvas: Surface, { file, image, depth, act, blend }: Scene, view: View): Promise<Parallax | null> {
  fit(canvas, view);
  const gl = canvas.getContext('webgl', {
    alpha: blend.low > 0 || blend.high < 1, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true,
  }) as WebGLRenderingContext | null;
  if (!gl) return null;

  const camera = act?.cameras[file];
  const paint = act && camera ? new Paint(camera) : null;
  const dress = paint ? act!.dress : undefined;
  const shape = image.width / image.height;
  const head = PRECISION + DEPTH + FADE;
  const programs = await build(gl, {
    picture: { vertex: PICTURE_VERTEX, fragment: head + (dress?.code ?? PLAIN) + PICTURE_FRAGMENT, attributes: ['p'] },
    light: { vertex: LIGHT_VERTEX, fragment: head + LIGHT_FRAGMENT, attributes: ['p', 'place', 'shape', 'ink'] },
  });
  if (!programs) return null;
  const { picture, light } = programs;

  [image, depth].forEach((source, unit) => {
    const format = unit ? gl.LUMINANCE : gl.RGB;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    ] as const) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, format, gl.UNSIGNED_BYTE, source);
    if ('close' in source) source.close();
  });
  const at = (name: string) => gl.getUniformLocation(picture, name);
  gl.useProgram(picture);
  gl.uniform1i(at('image'), 0);
  gl.uniform1i(at('depth'), 1);
  const [cover, tilt, map] = [at('cover'), at('tilt'), at('map')];
  const ends = [Math.max(blend.low, 1e-4), Math.max(1 - blend.high, 1e-4), blend.dim] as const;
  gl.uniform3f(at('ends'), ...ends);
  const extra = dress ? Object.entries(dress.values).map(([key, value]) => [at(key), value] as const) : [];
  gl.useProgram(light);
  gl.uniform1i(gl.getUniformLocation(light, 'depth'), 1);
  gl.uniform3f(gl.getUniformLocation(light, 'ends'), ...ends);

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
  gl.blendFuncSeparate(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ZERO, gl.ONE); // like two slide projectors: bright parts never burn out
  gl.enableVertexAttribArray(0);

  const frame = { width: 1, height: 1, cover: [1, 1] as [number, number], tilt: [0, 0] as [number, number] };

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

  const resize = (view: View) => {
    fit(canvas, view);
    [frame.width, frame.height] = [canvas.width, canvas.height];
    gl.viewport(0, 0, frame.width, frame.height);
    const box = view.width / view.height || shape;
    const zoom = 0.965; // a little overscan so moving never shows an edge
    frame.cover = [zoom * Math.min(1, box / shape), zoom * Math.min(1, shape / box)];
  };
  resize(view);

  return {
    resize,
    draw(x, y, m, dt) {
      frame.tilt = [x, y * shape];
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
