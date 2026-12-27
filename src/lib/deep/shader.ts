export const vertex = /* glsl */ `
precision highp float;
attribute vec4 from;
attribute vec4 to;
attribute vec4 strand; // place along it, random, trace, random
uniform mat4 fromPlace, toPlace;
uniform vec4 fromLife, toLife; // pulse, waves, glint speed, brightness
uniform float k, time, born, leave, dpr, energy, rush;
uniform vec3 pointer; // x, y, strength
uniform vec2 view;
varying float light;
varying float glint;
varying float gold;
varying float far;

vec3 sway(vec3 p, float s) {
  return vec3(
    sin(p.y * 1.7 + time * .62 + s * 6.) + .5 * sin(p.y * 3.9 - time * .8 + s * 11.),
    .35 * sin(p.x * 2.1 + time * .5 + s * 9.),
    cos(p.y * 1.5 + time * .55 + s * 8.) + .5 * cos(p.y * 3.3 + time * .7 + s * 5.)
  );
}
vec3 live(vec4 raw, vec4 life) {
  vec3 p = raw.xyz;
  float beat = sin(time * 1.25 + p.y * 1.15);
  p.xz *= 1. + life.x * (.09 * beat + .03 * sin(time * 2.5 + p.y * 1.15));
  p.y += life.x * .05 * sin(time * 1.25 - .8);
  float w = life.y * raw.w * (.35 + energy);
  p.y += w * (.16 * sin(p.x * 1.6 + time * .9 + p.z * .8) + .09 * sin(p.x * 3.7 - time * 1.3 + p.z * 2.4) + .05 * sin(p.z * 6. + time * 1.7 + p.x));
  p += (1. - step(.5, life.y)) * sway(p, strand.y) * raw.w * .16;
  return p;
}
void main() {
  float turn = smoothstep(0., 1., clamp(k * 1.7 - strand.w * .7, 0., 1.));
  vec3 a = (fromPlace * vec4(live(from, fromLife), 1.)).xyz;
  vec3 b = (toPlace * vec4(live(to, toLife), 1.)).xyz;
  vec3 p = mix(a, b, turn);
  float mid = sin(turn * 3.14159);
  p += mid * vec3(sin(strand.y * 40. + p.y * 2.) * .22, cos(strand.w * 30. + p.x * 2.) * .22, sin(strand.w * 50. + strand.x * 5.) * .7);

  // The first moment: everything opens out of one falling drop.
  float open = smoothstep(0., 1., clamp(born * 1.5 - strand.x * .5, 0., 1.));
  p = mix(vec3(p.x * .03, p.y + (1. - open) * 1.2, p.z * .03), p, open);
  p.z += leave * (1.5 + strand.y * 5.);
  p.xy *= 1. + leave * strand.w * 1.6;

  vec4 seen = viewMatrix * vec4(p, 1.);
  vec2 onScreen = seen.xy / -seen.z;
  vec2 away = onScreen - pointer.xy;
  float near = exp(-dot(away, away) * 60.) * pointer.z;
  seen.xy += normalize(away + 1e-4) * near * .18;
  gl_Position = projectionMatrix * seen;

  float depth = -seen.z;
  far = clamp((depth - 3.6) / 5., 0., 1.);
  float ends = smoothstep(0., .02, strand.x) * smoothstep(1., .8, strand.x);
  float speed = mix(fromLife.z, toLife.z, turn) * (.6 + strand.y * .8);
  float run = fract(strand.x * 1.4 - time * speed * .16 + strand.y * 17.);
  glint = pow(run, 26.) + near * .35;
  gold = strand.z;
  light = ends * mix(fromLife.w, toLife.w, turn) * mix(1.25, .1, far) * (.45 + .55 * strand.w) * open * (1. - leave);
  gl_PointSize = dpr * mix(1.2, 2.7, strand.w) * (1. + glint * 1.7) * 5. / depth * (1. + gold * .5);
}`;

const tint = /* glsl */ `
precision highp float;
varying float light;
varying float glint;
varying float gold;
varying float far;
uniform float strength;
vec3 colour() {
  vec3 cold = mix(vec3(.945, .9, .83), vec3(.43, .33, .25), far);
  vec3 warm = vec3(1., .5, .27);
  return mix(cold, warm, gold) * (1. + glint * 1.6);
}`;

export const lineFragment = /* glsl */ `${tint}
void main() {
  float a = light * strength * (.55 + gold * 1.5 + glint * 2.6);
  gl_FragColor = vec4(colour() * a, a);
}`;

export const pointFragment = /* glsl */ `${tint}
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float a = light * strength * smoothstep(1., .1, d) * (.5 + gold + glint * 3.);
  gl_FragColor = vec4(colour() * a, a);
}`;

export const snowVertex = /* glsl */ `
precision highp float;
attribute vec3 position3;
uniform float time, dpr, drift;
varying float a;
void main() {
  vec3 p = position3;
  p.y = mod(p.y + time * .05 * (.4 + fract(p.x * 7.)) + drift * (1. + fract(p.z * 9.)), 8.) - 4.;
  p.x += sin(time * .2 + p.y) * .1;
  vec4 seen = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * seen;
  float near = smoothstep(5., 2., -seen.z);
  gl_PointSize = dpr * mix(1.6, 13., near * near);
  a = mix(.3, .07, near) * (.6 + .4 * sin(time + p.x * 20.));
}`;
export const snowFragment = /* glsl */ `
precision highp float;
varying float a;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float v = a * smoothstep(1., .2, d);
  gl_FragColor = vec4(vec3(.77, .72, .65) * v, v);
}`;
