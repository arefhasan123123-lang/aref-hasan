type GL = WebGLRenderingContext | WebGL2RenderingContext;

export interface Source {
  vertex: string;
  fragment: string;
  /** Names of the attributes, in the order of their places. */
  attributes?: string[];
  /** Results of the vertex shader that are written into buffers. */
  feedback?: string[];
}

const pause = () => new Promise((done) => setTimeout(done, 16));

/**
 * Builds graphics programs side by side and waits until the driver is done with them, without
 * holding up the thread it runs in. Returns null if one of them did not turn out well.
 */
export async function build<K extends string>(gl: GL, sources: Record<K, Source>): Promise<Record<K, WebGLProgram> | null> {
  // Has to be asked for first: only programs made after it tell how far they are without a wait.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const programs = Object.fromEntries(Object.entries<Source>(sources).map(([name, { vertex, fragment, attributes, feedback }]) => {
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    attributes?.forEach((attribute, i) => gl.bindAttribLocation(program, i, attribute));
    if (feedback && 'SEPARATE_ATTRIBS' in gl) gl.transformFeedbackVaryings(program, feedback, gl.SEPARATE_ATTRIBS);
    gl.linkProgram(program);
    return [name, program];
  })) as Record<K, WebGLProgram>;

  gl.flush(); // asking how far they are does not send them off
  const all = Object.values<WebGLProgram>(programs);
  const busy = () => !all.every((p) => gl.getProgramParameter(p, parallel!.COMPLETION_STATUS_KHR));
  while (parallel && !gl.isContextLost() && busy()) await pause();
  const good = all.every((p) => {
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) return true;
    if (!gl.isContextLost()) console.warn(gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s)));
    return false;
  });
  return good ? programs : null;
}
