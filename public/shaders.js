/** Waits until the graphics card has its programs. The browser translates them beside the page, and whoever asks for the result
 *  too early makes the page wait for it. */
export async function translated(gl, programs) {
  const beside = gl.getExtension("KHR_parallel_shader_compile");
  if (!beside) return;
  while (!gl.isContextLost() && !programs.every((program) => gl.getProgramParameter(program, beside.COMPLETION_STATUS_KHR))) {
    await new Promise((then) => setTimeout(then, 30));
  }
}
