/**
 * Depth-map parallax in one small WebGL quad: each pixel slides by an amount
 * that depends on how near it is. Draws only when something changes.
 */
const VERTEX = `attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
const FRAGMENT = `precision mediump float;varying vec2 v;
uniform sampler2D image,depth;uniform vec2 cover,tilt;uniform float map;
void main(){
  vec2 uv=(vec2(v.x,1.-v.y)-.5)*cover+.5;
  vec2 at=uv;
  for(int i=0;i<5;i++){at=uv+tilt*(texture2D(depth,at).r-.45);}
  vec3 color=mix(texture2D(image,at).rgb,texture2D(depth,at).rrr*vec3(.86,.92,1.),map);
  gl_FragColor=vec4(color,1.);
}`;

export interface Parallax {
  draw(x: number, y: number, map: number): void;
  resize(): void;
  destroy(): void;
}

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

export async function createParallax(canvas: HTMLCanvasElement, image: HTMLImageElement, depthSrc: string): Promise<Parallax | null> {
  await image.decode().catch(() => undefined);
  const depth = await load(depthSrc);
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true });
  if (!gl) return null;

  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);

  [image, depth].forEach((source, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [key, value] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    ] as const) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
  });
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform1i(at('image'), 0);
  gl.uniform1i(at('depth'), 1);
  const [cover, tilt, map] = [at('cover'), at('tilt'), at('map')];
  const ratio = image.naturalWidth / image.naturalHeight;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const box = w / h;
    const zoom = 0.965; // a little overscan so moving never shows an edge
    gl.uniform2f(cover, zoom * Math.min(1, box / ratio), zoom * Math.min(1, ratio / box));
  };
  resize();

  return {
    resize,
    draw(x, y, m) {
      gl.uniform2f(tilt, x, y * ratio);
      gl.uniform1f(map, m);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
