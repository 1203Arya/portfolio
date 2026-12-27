// The picture holds three greys on top of each other: light on the photo, rim light, and where the figure is.
const shared = /* glsl */ `
precision highp float;
uniform sampler2D photo;
uniform vec4 box;
uniform vec2 size;
uniform float dpr, time, develop, away, sweep, sway, dim, edge;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float part(vec2 uv, float n) { return texture2D(photo, vec2(uv.x, (clamp(uv.y, .003, .997) + n) / 3.)).r; }
// It lets go everywhere at once, so the whole figure stays readable until it is gone.
float gone(vec2 uv) { return away * 2.1 - (noise(uv * 26.) * .6 + noise(uv * 110.) * .4); }`;

const pictureVertex = `attribute vec2 at; void main() { gl_Position = vec4(at, 0., 1.); }`;
const pictureFragment = /* glsl */ `${shared}
// Short dark strokes on a slanted, wavy grid, like a print. Darker tones get longer ones.
float strokes(vec2 q, vec2 uv, float s, float l, out vec2 g, out float one) {
  g = mat2(.93, -.36, .36, .93) * q / vec2(s * 1.35, s);
  g.y += (noise(uv * vec2(24., 37.)) - .5) * 1.8;
  g.x += .5 * mod(floor(g.y), 2.);
  one = hash(floor(g));
  vec2 d = fract(g) - .5 + (vec2(one, hash(floor(g) + 5.)) - .5) * .3;
  float r = mix(.5, .2, sqrt(l)) + (one - .5) * .16;
  return mix(1.1, .4, 1. - smoothstep(r - .13, r + .13, length(d * vec2(.72, 1.25))));
}
void main() {
  vec2 px = vec2(gl_FragCoord.x, size.y * dpr - gl_FragCoord.y) / dpr, uv = (px - box.xy) / box.zw;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) { gl_FragColor = vec4(0.); return; }
  float l = part(uv, 0.), body = part(uv, 2.);
  // Finer strokes on the face, and gentler ones around the eye, so brow, lid and lash line stay apart.
  float face = smoothstep(1., .6, length((uv - vec2(.79, .21)) / vec2(.17, .23)));
  float eye = smoothstep(1., .45, length((uv - vec2(.735, .225)) / vec2(.05, .07)));
  float s = clamp(box.w / 330., 1.8, 2.7), one;
  vec2 q = px - box.xy, g;
  float ink = strokes(q, uv, s, l, g, one);
  if (face > 0.) { vec2 g2; float one2; ink = mix(ink, mix(strokes(q, uv, max(s * .58, 1.9 / dpr), l, g2, one2), .86, .25 + eye * .4), face); }
  float grain = hash(floor(px * 1.4) + floor(time * 12.) * 7.);
  // Developing: the brightest parts come up first, unevenly.
  float front = 1.05 - develop * 1.5, n = noise(uv * vec2(7., 9.)) * .3 + hash(floor(g)) * .16;
  float up = smoothstep(front, front + .28, l * .75 + n);
  // It opens outwards from the face.
  up *= smoothstep(0., .3, develop * 1.35 - length((uv - vec2(.78, .3)) * vec2(.9, .8)));
  vec3 c = vec3(1., .975, .94) * l * .92 * ink * up * mix(mix(.76, .92, face), mix(1.2, 1.06, face), grain);
  c += vec3(.035) * body * up * grain;
  // The rim breaks into sparks, some of them just outside the outline.
  vec2 at = px / 1.8, cell = floor(at);
  float round = smoothstep(.55, .2, length(fract(at) - .5));
  vec2 loose = (vec2(hash(cell), hash(cell + 9.)) - .5) * vec2(.022, .014);
  float rim = part(uv, 1.) * mix(.25, 1., hash(cell + 4.)) * mix(.6, 1., round) + part(uv + loose, 1.) * step(.55, hash(cell + 2.)) * round * 1.1;
  float edge = smoothstep(uv.y - .25, uv.y, sweep * 1.3);
  c += mix(vec3(.85, .34, .1), vec3(1., .66, .34), clamp(rim, 0., 1.)) * rim * edge * (.92 + .14 * sin(time * .7 + uv.y * 5.) + sway * .35);
  // The photo ends at the back. In the middle of the screen that side falls into shadow instead of stopping at a line.
  float back = smoothstep(0., .17, 1. - .08 * pow(abs(uv.y - .62) * 2.2, 2.) - uv.x + (noise(uv * 30.) - .5) * .05);
  float here = (1. - smoothstep(0., .5, gone(uv))) * mix(1., back, edge);
  c = min(c * here * dim, 1.);
  // Solid where the body is, so the name can stand behind it.
  gl_FragColor = vec4(c, max(max(c.r, max(c.g, c.b)), smoothstep(.3, .8, body) * up * here));
}`;

const dustVertex = /* glsl */ `${shared}
attribute vec2 seed;
varying float a;
varying vec3 tint;
void main() {
  float l = part(seed, 0.), rim = part(seed, 1.), r = hash(seed * 91.7), r2 = hash(seed * 37.1 + 2.);
  float g = clamp(gone(seed) * 1.6, 0., 1.6), into = smoothstep(.1, 1., g);
  vec2 from = box.xy + seed * box.zw;
  // Each dot falls into one of the threads that the next section is drawn with.
  float lane = (floor(mix(seed.x, hash(seed * 13.7), .75) * 46.) - 23.) / 46.;
  float y = from.y + g * g * size.y * (.35 + r * .9);
  float waist = .35 + .65 * pow(abs(y / size.y - .62) * 1.6, 1.3);
  vec2 to = vec2(size.x * .5 + lane * box.w * .75 * waist + sin(y * .012 + lane * 9. + time * .6) * 10., y);
  vec2 p = mix(from, to, into);
  p.x += sin(g * 6. + r * 40.) * 14. * into * (1. - into);
  gl_Position = vec4(p / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  a = smoothstep(0., .06, g) * (1. - smoothstep(1.15, 1.6, g)) * (l * 1.2 + rim * 1.2 + .1) * step(.1, part(seed, 2.));
  tint = mix(vec3(.945, .93, .9), vec3(1., .55, .27), clamp(rim * 1.6 + step(.965, r2), 0., 1.));
  gl_PointSize = dpr * mix(1.3, 2.8, r2);
}`;
const dustFragment = `precision highp float; varying float a; varying vec3 tint; void main() { gl_FragColor = vec4(tint, 1.) * min(a, 1.) * smoothstep(1., .3, length(gl_PointCoord - .5) * 2.); }`;

/** Draws the portrait where `place` says it is, on a canvas that covers the screen. */
export async function portrait(canvas: HTMLCanvasElement, src: string, place: () => { x: number; y: number; width: number; height: number }) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const gl = canvas.getContext("webgl", { antialias: false });
  if (!gl) throw new Error("No WebGL");

  const program = (vertex: string, fragment: string, attribute: string, points: Float32Array) => {
    const p = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "Shader failed");
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    const at = Object.fromEntries(["box", "size", "dpr", "time", "develop", "away", "sweep", "sway", "dim", "edge"].map((k) => [k, gl.getUniformLocation(p, k)]));
    return { p, buffer, at, attribute: gl.getAttribLocation(p, attribute), count: points.length / 2 };
  };
  const small = window.innerWidth < 1000;
  const across = small ? 160 : 240;
  const down = small ? 130 : 200;
  const seeds = new Float32Array(across * down * 2).map((_, i) => (i % 2 ? (Math.floor((i >> 1) / across) + Math.random()) / down : (((i >> 1) % across) + Math.random()) / across));
  const picture = program(pictureVertex, pictureFragment, "at", new Float32Array([-1, -1, 3, -1, -1, 3]));
  const dust = program(dustVertex, dustFragment, "seed", seeds);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);

  const state = { develop: 0, sweep: 0, away: 0, sway: 0, dim: 1, edge: 1, x: 0 };
  let clear = true;
  return {
    state,
    draw(time: number) {
      if (state.away >= 1 || !state.sweep) {
        if (!clear) gl.clear(gl.COLOR_BUFFER_BIT);
        clear = true;
        return;
      }
      clear = false;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio, small ? 3 : 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      }
      // A phone short of memory may give a smaller buffer than asked for. Measured, so the picture never magnifies.
      const scale = gl.drawingBufferHeight / h;
      gl.clear(gl.COLOR_BUFFER_BIT);
      const r = place();
      for (const { p, buffer, at, attribute, count } of state.away > 0 ? [picture, dust] : [picture]) {
        gl.useProgram(p);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(attribute);
        gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
        gl.uniform4f(at.box, r.x + state.x, r.y, r.width, r.height);
        gl.uniform2f(at.size, w, h);
        gl.uniform1f(at.dpr, scale);
        gl.uniform1f(at.time, time);
        for (const k of ["develop", "away", "sweep", "sway", "dim", "edge"] as const) gl.uniform1f(at[k], state[k]);
        gl.drawArrays(count === 3 ? gl.TRIANGLES : gl.POINTS, 0, count);
      }
    },
    stop: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
