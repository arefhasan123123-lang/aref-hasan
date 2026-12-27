/**
 * WebGL 2 renderer. The network arrives as a batch of lines, discs and panes; the
 * sea, the glow behind it and the dust live entirely on the graphics chip.
 */
import { LINE_WORDS, SPRITE_WORDS, TRIANGLE_WORDS, type Batch } from './batch.ts';
import type { World } from './world.ts';

export const MAX_ZONES = 10;

/** How much of each layer to draw. */
export interface Look {
  sea: number;
  haze: number;
  dust: number;
  dustCount: number;
  /** Text to keep clear: centre and half size of each box, in pixels from the middle of the screen. */
  zones: Float32Array;
  zoneCount: number;
}

export interface Renderer {
  resize(width: number, height: number, ratio: number): void;
  draw(batch: Batch, world: World, look: Look): void;
  destroy(): void;
}

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

/** Simplex noise and its slope, the twin of noise.ts. */
const NOISE = `
vec3 direction(ivec3 p){
  uvec3 q=uvec3(p)*uvec3(73856093u,19349663u,83492791u);
  uint h=q.x^q.y^q.z;h^=h>>13;h*=1540483477u;h^=h>>15;
  float a=float(h&65535u)*9.5874e-5,b=float(h>>16)*3.0518e-5-1.;
  return vec3(vec2(cos(a),sin(a))*sqrt(max(0.,1.-b*b)),b);
}
vec4 noise(vec3 x){
  vec3 i=floor(x+dot(x,vec3(1./3.))),a=x-i+dot(i,vec3(1./6.));
  vec3 g=step(a.yzx,a.xyz),l=1.-g,i1=min(g,l.zxy),i2=max(g,l.zxy);
  vec3 o[4]=vec3[4](vec3(0),i1,i2,vec3(1));
  vec4 sum=vec4(0);
  for(int c=0;c<4;c++){
    vec3 d=a-o[c]+float(c)/6.,r=direction(ivec3(i+o[c]));
    float t=max(0.,.6-dot(d,d)),k=dot(r,d),t2=t*t,t4=t2*t2;
    sum+=vec4(t4*k,t4*r-8.*t2*t*k*d);
  }
  return sum*42.;
}`;

/** The same soft clearing around text that the network uses. */
const CALM = `
uniform vec4 zones[${MAX_ZONES}];uniform int zoneCount;
float calm(vec2 p){
  float c=1.;
  for(int i=0;i<zoneCount;i++){
    vec2 q=abs(p-zones[i].xy)-zones[i].zw;
    float d=length(max(q,0.))+min(max(q.x,q.y),0.);
    c=min(c,mix(.2,1.,smoothstep(-6.,76.,d)));
  }
  return c;
}`;

const SHARED = `uniform vec2 size;uniform float ratio,focal,time;uniform vec2 lean;
vec4 screen(vec2 p){return vec4(p.x*2./size.x,-p.y*2./size.y,0.,1.);}
`;
const FADE = `in vec4 tint;in float side;in float half_;out vec4 o;
void main(){o=tint*clamp(half_+.5-abs(side),0.,1.);}`;

const PROGRAMS = {
  line: [`${SHARED}
layout(location=0) in vec4 ends;layout(location=1) in vec2 widths;layout(location=2) in vec4 a;layout(location=3) in vec4 b;
out vec4 tint;out float side;out float half_;
void main(){
  float t=float(gl_VertexID&1),s=float(gl_VertexID>>1)*2.-1.;
  vec2 d=ends.zw-ends.xy;float l=max(length(d),.001);
  half_=mix(widths.x,widths.y,t)*ratio*.5;
  side=s*(half_+1.);
  tint=mix(a,b,t);
  gl_Position=screen(mix(ends.xy,ends.zw,t)+vec2(-d.y,d.x)/l*side/ratio);
}`, FADE],

  sprite: [`${SHARED}
layout(location=0) in vec4 disc;layout(location=1) in vec4 colour;
out vec4 tint;out vec2 at;out vec2 shape;
void main(){
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  float r=disc.z*ratio;
  at=c*(r+1.);shape=vec2(r,disc.w);tint=colour;
  gl_Position=screen(disc.xy+at/ratio);
}`, `in vec4 tint;in vec2 at;in vec2 shape;out vec4 o;
void main(){
  float d=length(at),q=clamp(1.-d*d/(shape.x*shape.x),0.,1.);
  o=tint*mix(clamp(shape.x-d+.5,0.,1.),q*q*q,shape.y);
}`],

  pane: [`${SHARED}
layout(location=0) in vec2 p;layout(location=1) in vec4 colour;out vec4 tint;
void main(){tint=colour;gl_Position=screen(p);}`, `in vec4 tint;out vec4 o;void main(){o=tint;}`],

  /* A slow glow that wanders over minutes. The noise is read at the corners of a coarse mesh, so it costs next to nothing. */
  haze: [`${SHARED}${NOISE}${CALM}
uniform float level;out vec3 tint;
void main(){
  int cell=gl_VertexID/6,k=gl_VertexID%6;
  vec2 c=vec2(cell%22,cell/22)+vec2(k==1||k==2||k==4,k==2||k==4||k==5);
  vec2 p=(c/vec2(22,16)-.5)*size;
  vec3 q=vec3(p*.00125,time*.021);
  vec3 w=noise(q*.8+9.).yzw;
  float n=noise(vec3(q.xy+w.xy*.09,q.z)).x*.5+.5,m=noise(vec3(q.xy*1.7-w.yx*.06,q.z*1.4+20.)).x*.5+.5;
  float mood=.75+.25*sin(time*.043);
  tint=(vec3(.012,.034,.092)*n*n+vec3(.007,.032,.105)*pow(m*n*1.5,3.)*mood)*level*mix(.6,1.,calm(p));
  gl_Position=screen(p);
}`, `in vec3 tint;out vec4 o;
void main(){
  // A little noise hides the steps between dark shades.
  float d=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  vec3 c=max(tint+d/255.,0.);o=vec4(c,max(c.r,max(c.g,c.b)));
}`],

  /* The digital sea: rows of light in perspective, lifted by noise, with packets running along them. */
  sea: [`${SHARED}${NOISE}${CALM}
uniform float level,rows,steps;uniform vec4 waves[4];
out vec4 tint;out float side;out float half_;
vec3 surface(float s,float z,float p,out float lift){
  float x=s*size.x*.58/p;
  float a=noise(vec3(x*.0013+time*.03,z*.0019,time*.085)).x,b=noise(vec3(x*.0041-time*.05,z*.0046,time*.16+7.)).x;
  lift=a*.75+b*.25;
  return vec3(x,size.y*.40-(a*74.+b*20.)*min(1.,size.y/900.+.3),z);
}
vec2 project(vec3 v,float p){return (v.xy+lean*v.z)*p;}
void main(){
  float row=float(gl_InstanceID)/(rows-1.),t=float(gl_VertexID>>1)/steps*2.-1.,s=float(gl_VertexID&1)*2.-1.;
  float z=mix(-980.,210.,row)+18.*sin(time*.11+row*5.),p=focal/(focal-z),lift,other;
  vec2 a=project(surface(t,z,p,lift),p),b=project(surface(t+2./steps,z,p,other),p);
  float swell=0.;
  for(int i=0;i<4;i++){
    float d=length(a-waves[i].xy)-waves[i].z;
    swell+=exp(-d*d/5200.)*waves[i].w;
  }
  a.y-=swell*30.*p;b.y-=swell*30.*p;
  vec2 d=normalize(b-a);
  float seed=fract(float(gl_InstanceID)*.618034),run=fract(t*.5-time*(.028+.05*seed)*(seed>.5?1.:-1.)+seed);
  float packet=pow(seed>.5?run:1.-run,26.);
  float crest=smoothstep(-.1,.75,lift);
  float light=(.05+.34*crest*crest+packet*.9+swell*.6)*smoothstep(0.,.35,row)*smoothstep(1.05,.72,abs(t))*level*calm(a);
  half_=(.42+.35*row+packet*.7)*ratio;
  side=s*(half_+1.);
  vec3 c=mix(vec3(.36,.52,.86),vec3(.19,.44,1.),clamp(packet*1.4+crest*.5+swell,0.,1.));
  tint=vec4(c,c.b)*light;
  gl_Position=screen(a+vec2(-d.y,d.x)*side/ratio);
}`, FADE],

  /* Dust: every grain is moved here, on the graphics chip, through a curl-noise flow. */
  drift: [`${NOISE}
layout(location=0) in vec3 pos;layout(location=1) in vec3 vel;
uniform vec3 room;uniform vec4 hand,waves[4];uniform float dt,time,focal,shift,grip,reach;
out vec3 pos1;out vec3 vel1;
void main(){
  vec3 p=pos,v=vel,q=p*.00145+vec3(0,0,time*.024);
  vec3 want=cross(noise(q).yzw,noise(q+vec3(31.4,-17.3,47.9)).yzw);
  want=want/(1.+length(want))*30.+vec3(4.,-3.,0.);
  v+=(want-v)*(1.-exp(-dt*1.5));
  float s=focal/(focal-p.z);
  vec2 d=p.xy*s-hand.xy;float l=length(d)+.5,near=exp(-l*l/(reach*reach*.5))*grip;
  v.xy+=(hand.zw*.75-v.xy)*near*min(1.,dt*7.)+d/l*near*dt*900.;
  for(int i=0;i<4;i++){
    vec2 e=p.xy*s-waves[i].xy;float r=length(e)+.5,k=(r-waves[i].z)/80.;
    v+=vec3(e/r,.7)*exp(-k*k)*waves[i].w*dt*4200.;
  }
  p+=v*dt;p.y-=shift*(.10+.42*smoothstep(-700.,260.,p.z));
  p=mod(p+room,room*2.)-room;
  pos1=p;vel1=v;gl_Position=vec4(0);
}`, `out vec4 o;void main(){o=vec4(0);}`],

  dust: [`${SHARED}${CALM}
layout(location=0) in vec3 pos;layout(location=1) in vec3 vel;
uniform float level;uniform vec3 room;
out vec4 tint;out vec2 at;out vec2 shape;
void main(){
  float seed=fract(float(gl_InstanceID)*.618034),two=fract(float(gl_InstanceID)*.7548777);
  float p=focal/(focal-pos.z);
  vec2 c=(pos.xy+lean*pos.z)*p,v=vel.xy*p;
  float speed=length(v),blur=smoothstep(1.12,1.36,p);
  vec2 dir=speed>.5?v/speed:vec2(1,0);
  float r=(.45+.75*two*two)*p*(1.+blur*3.4)*ratio,stretch=clamp((speed-45.)*.07,0.,20.)*ratio*(1.-blur);
  vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  shape=vec2(r,stretch);
  at=k*vec2(r+stretch+1.,r+1.);
  float twinkle=.62+.38*sin(time*(.5+seed*1.3)+seed*40.);
  vec3 edge=smoothstep(vec3(0),vec3(.14),1.-abs(pos)/room);
  float light=level*(.22+.62*smoothstep(.62,1.2,p))*twinkle*edge.x*edge.y*edge.z/(1.+blur*7.)*mix(.25,1.,calm(c))*(1.+min(speed/160.,2.));
  vec3 tone=mix(vec3(.58,.70,.94),vec3(.20,.45,1.),step(.62,seed));
  tint=vec4(tone,tone.b)*light;
  gl_Position=screen(c+(dir*at.x+vec2(-dir.y,dir.x)*at.y)/ratio);
}`, `in vec4 tint;in vec2 at;in vec2 shape;out vec4 o;
void main(){
  vec2 q=vec2(max(abs(at.x)-shape.y,0.),at.y);
  o=tint*clamp(shape.x-length(q)+.5,0.,1.)*mix(1.,.5+.5*at.x/(shape.x+shape.y+1.),step(1.,shape.y));
}`],
} as const;

const DUST_MAX = 3200;
const SEA_STEPS = 84;
const HAZE_VERTICES = 22 * 16 * 6;

export function createRenderer(canvas: HTMLCanvasElement | OffscreenCanvas): Renderer | null {
  const gl = canvas.getContext('webgl2', {
    alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
    powerPreference: 'low-power', failIfMajorPerformanceCaveat: true,
  }) as WebGL2RenderingContext | null;
  if (!gl) return null;

  const link = (name: keyof typeof PROGRAMS) => {
    const program = gl.createProgram()!;
    PROGRAMS[name].forEach((source, i) => {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
      gl.shaderSource(shader, HEAD + source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    if (name === 'drift') gl.transformFeedbackVaryings(program, ['pos1', 'vel1'], gl.SEPARATE_ATTRIBS);
    gl.linkProgram(program);
    return program;
  };
  // Start every compile first and ask for results afterwards, so the driver can work on them side by side.
  const programs = Object.fromEntries(Object.keys(PROGRAMS).map((name) => [name, link(name as keyof typeof PROGRAMS)])) as Record<keyof typeof PROGRAMS, WebGLProgram>;
  for (const [name, program] of Object.entries(programs)) {
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) continue;
    const logs = gl.getAttachedShaders(program)!.map((s) => gl.getShaderInfoLog(s)).join('\n');
    throw new Error(`${name}: ${gl.getProgramInfoLog(program)}\n${logs}`);
  }
  const places = new Map<string, WebGLUniformLocation | null>();
  let current: keyof typeof PROGRAMS = 'line';
  const bind = (name: keyof typeof PROGRAMS) => {
    current = name;
    gl.useProgram(programs[name]);
  };
  const spot = (name: string) => {
    const key = `${current}.${name}`;
    if (!places.has(key)) places.set(key, gl.getUniformLocation(programs[current], name));
    return places.get(key)!;
  };

  /** One buffer with a layout: [size, type, offset in bytes] per attribute, read once per instance or per vertex. */
  const shapes = (stride: number, layout: [number, number, number][], divisor: number) => {
    const array = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    layout.forEach(([size, type, offset], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, type === gl.UNSIGNED_BYTE, stride, offset);
      gl.vertexAttribDivisor(i, divisor);
    });
    return { array, buffer };
  };
  const lines = shapes(LINE_WORDS * 4, [[4, gl.FLOAT, 0], [2, gl.FLOAT, 16], [4, gl.UNSIGNED_BYTE, 24], [4, gl.UNSIGNED_BYTE, 28]], 1);
  const sprites = shapes(SPRITE_WORDS * 4, [[4, gl.FLOAT, 0], [4, gl.UNSIGNED_BYTE, 16]], 1);
  const panes = shapes((TRIANGLE_WORDS / 3) * 4, [[2, gl.FLOAT, 0], [4, gl.UNSIGNED_BYTE, 8]], 0);
  const empty = gl.createVertexArray();

  /* Two copies of the dust: each frame reads one and writes the other. */
  const room = [800, 600, 620];
  const start = new Float32Array(DUST_MAX * 3);
  for (let i = 0; i < DUST_MAX; i++) {
    for (let k = 0; k < 3; k++) start[i * 3 + k] = ((0.5 + i * [0.8191725134, 0.6710436067, 0.5497004779][k]!) % 1) * 2 - 1;
  }
  const copies = [0, 1].map(() => {
    const buffers = [gl.createBuffer(), gl.createBuffer()];
    const arrays = [0, 1].map((divisor) => {
      const array = gl.createVertexArray();
      gl.bindVertexArray(array);
      buffers.forEach((buffer, i) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0);
        gl.vertexAttribDivisor(i, divisor);
      });
      return array;
    });
    const feedback = gl.createTransformFeedback();
    return { buffers, arrays, feedback };
  });
  gl.bindVertexArray(null);
  const fill = () => {
    const placed = start.map((v, i) => v * room[i % 3]!);
    for (const { buffers, feedback } of copies) {
      buffers.forEach((buffer, i) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, i ? new Float32Array(DUST_MAX * 3) : placed, gl.DYNAMIC_COPY);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feedback);
      buffers.forEach((buffer, i) => gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, i, buffer));
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    }
  };
  let turn = 0;
  let ratio = 1;
  const waves = new Float32Array(16);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  const common = (world: World) => {
    gl.uniform2f(spot('size'), world.width, world.height);
    gl.uniform1f(spot('ratio'), ratio);
    gl.uniform1f(spot('focal'), world.focal);
    gl.uniform1f(spot('time'), world.time);
    gl.uniform2f(spot('lean'), world.lean.x, world.lean.y);
  };
  const clear = (look: Look) => {
    gl.uniform4fv(spot('zones'), look.zones);
    gl.uniform1i(spot('zoneCount'), look.zoneCount);
  };
  const send = (buffer: WebGLBuffer | null, data: Float32Array) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
  };

  return {
    resize(width, height, next) {
      ratio = next;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const [w, h] = [width * 0.92, height * 0.92];
      if (Math.abs(room[0]! - w) > 40 || Math.abs(room[1]! - h) > 40) {
        room[0] = w;
        room[1] = h;
        fill();
      }
    },

    draw(batch, world, look) {
      for (let i = 0; i < 4; i++) {
        const w = world.waves[i];
        waves.set(w ? [w.x, w.y, w.radius, w.power] : [0, 0, -9999, 0], i * 4);
      }
      const count = Math.min(look.dustCount, DUST_MAX);

      if (count && world.dt) {
        const from = copies[turn]!, to = copies[1 - turn]!;
        bind('drift');
        gl.uniform3fv(spot('room'), room);
        gl.uniform4f(spot('hand'), world.hand.x, world.hand.y, world.hand.vx, world.hand.vy);
        gl.uniform4fv(spot('waves'), waves);
        for (const [name, value] of [['dt', world.dt], ['time', world.time], ['focal', world.focal], ['shift', world.shift], ['grip', world.hand.grip], ['reach', world.hand.reach]] as const) {
          gl.uniform1f(spot(name), value);
        }
        gl.bindVertexArray(from.arrays[0]!);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.enable(gl.RASTERIZER_DISCARD);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, to.feedback);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, count);
        gl.endTransformFeedback();
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        gl.disable(gl.RASTERIZER_DISCARD);
        turn = 1 - turn;
      }

      gl.clear(gl.COLOR_BUFFER_BIT);
      if (look.haze > 0.01) {
        bind('haze');
        common(world);
        clear(look);
        gl.uniform1f(spot('level'), look.haze);
        gl.bindVertexArray(empty);
        gl.drawArrays(gl.TRIANGLES, 0, HAZE_VERTICES);
      }
      if (look.sea > 0.01) {
        const rows = world.height > 700 ? 26 : 20;
        bind('sea');
        common(world);
        clear(look);
        gl.uniform1f(spot('level'), look.sea);
        gl.uniform1f(spot('rows'), rows);
        gl.uniform1f(spot('steps'), SEA_STEPS);
        gl.uniform4fv(spot('waves'), waves);
        gl.bindVertexArray(empty);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEA_STEPS + 1) * 2, rows);
      }
      if (count) {
        bind('dust');
        common(world);
        clear(look);
        gl.uniform1f(spot('level'), look.dust);
        gl.uniform3fv(spot('room'), room);
        gl.bindVertexArray(copies[turn]!.arrays[1]!);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
      if (batch.triangles) {
        bind('pane');
        common(world);
        gl.bindVertexArray(panes.array);
        send(panes.buffer, batch.triangle32.subarray(0, batch.triangles * TRIANGLE_WORDS));
        gl.drawArrays(gl.TRIANGLES, 0, batch.triangles * 3);
      }
      if (batch.lines) {
        bind('line');
        common(world);
        gl.bindVertexArray(lines.array);
        send(lines.buffer, batch.line32.subarray(0, batch.lines * LINE_WORDS));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, batch.lines);
      }
      if (batch.sprites) {
        bind('sprite');
        common(world);
        gl.bindVertexArray(sprites.array);
        send(sprites.buffer, batch.sprite32.subarray(0, batch.sprites * SPRITE_WORDS));
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, batch.sprites);
      }
    },
    destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
