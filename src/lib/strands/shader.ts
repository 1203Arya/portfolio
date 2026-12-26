export const vertex = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D uPosA, uInkA, uPosB, uInkB;
uniform float uMix, uTime, uLine, uReveal, uPointerForce, uSwing;
uniform vec2 uView, uPointer, uGrid;
uniform vec4 uA, uB;         // offset y, wave, flow, is 3D
uniform vec3 uViewA, uViewB; // centre x, centre y, turn
in vec2 aAt; // position along the strand, side
in float aId;
out float vSide, vHalf, vOpacity, vTrace, vCost, vPulse;
out vec2 vPos;

const float TILT = 0.62;

vec3 place(vec4 p, vec4 o, vec3 v) {
  if (o.w < 0.5) return vec3(p.x, p.y + o.x, 1.0);
  float c = cos(v.z), s = sin(v.z);
  vec3 q = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  float depth = q.z * cos(TILT) + q.y * sin(TILT);
  float k = 1500.0 / (1500.0 - depth);
  return vec3(v.x + q.x * k, v.y + (q.z * sin(TILT) - q.y * cos(TILT)) * k + o.x, k);
}

float blend(float delay) {
  float m = clamp(uMix * 1.7 - delay * 0.7, 0.0, 1.0);
  return m * m * (3.0 - 2.0 * m);
}

vec4 at(int j, out vec4 ink) {
  ivec2 c = ivec2(clamp(j, 0, int(uGrid.x) - 1), int(aId));
  vec4 a = texelFetch(uPosA, c, 0), b = texelFetch(uPosB, c, 0);
  vec4 ia = texelFetch(uInkA, c, 0), ib = texelFetch(uInkB, c, 0);
  float m = blend(ib.a);
  vec3 pa = place(a, uA, uViewA), pb = place(b, uB, uViewB);
  vec2 p = mix(pa.xy, pb.xy, m);
  float t = float(c.x) / (uGrid.x - 1.0);
  // Slack while a strand travels from one shape to the next.
  p += vec2(sin(aId * 0.9 + t * 4.0), cos(aId * 0.7 + t * 5.0)) * sin(3.14159 * m) * min(uSwing, distance(pa.xy, pb.xy) * 0.14);
  p.y += sin(p.x * 0.006 - uTime * 0.9 + aId * 0.11) * mix(uA.y, uB.y, m);
  vec2 d = p - uPointer;
  float near = exp(-dot(d, d) / 5200.0);
  p.y += sign(d.y + 0.01) * near * 26.0 * uPointerForce;
  vec2 line = vec2((t * 1.1 - 0.05) * uView.x, uView.y * 0.5 + (aId / uGrid.y - 0.5) * 8.0);
  float l = clamp(uLine * 1.5 - aId / uGrid.y * 0.5, 0.0, 1.0);
  l = l * l * (3.0 - 2.0 * l);
  p = mix(p, line, l);
  ink = vec4(mix(mix(ia.r, ib.r, m), 0.8, l), mix(ia.g, ib.g, m), mix(ia.b, ib.b, m) * (1.0 - l), m);
  return vec4(p, mix(mix(a.w * pa.z, b.w * pb.z, m), 1.3, l), t);
}

void main() {
  int j = int(aAt.x + 0.5);
  vec4 ink, skip;
  vec4 p = at(j, ink);
  vec2 dir = at(j + 1, skip).xy - at(j - 1, skip).xy;
  dir = dot(dir, dir) < 1e-4 ? vec2(1.0, 0.0) : normalize(dir);

  float width = p.z, t = p.w;
  float flow = mix(uA.z, uB.z, ink.a);
  float speed = 0.03 + 0.02 * fract(aId * 0.618);
  float phase = fract(t * 3.0 - uTime * speed * 3.0 + fract(aId * 0.377));
  vPulse = flow * smoothstep(0.955, 0.97, phase) * (1.0 - smoothstep(0.99, 1.0, phase)) * step(0.3, ink.r);
  width += vPulse * 2.2;

  // The opening: strands arrive from the left, then thicken into the letters.
  float front = uReveal * 1.35;
  width = mix(min(width, 1.0), width, smoothstep(0.0, 0.3, front - t - 0.05));
  vOpacity = ink.r * step(t, front);

  vHalf = max(width, 1.0) * 0.5;
  float reach = vHalf + 1.0;
  vSide = aAt.y * reach;
  vPos = p.xy + vec2(-dir.y, dir.x) * vSide;
  vTrace = ink.g;
  vCost = ink.b;
  gl_Position = vec4(vPos.x / uView.x * 2.0 - 1.0, 1.0 - vPos.y / uView.y * 2.0, 0.0, 1.0);
}`;

export const fragment = /* glsl */ `
precision highp float;
uniform vec2 uWaterline; // the top and bottom of the petrol area on screen
uniform float uPixelRatio, uDrawTo;
uniform vec4 uQuiet[12];
uniform vec3 uMist, uPetrol, uStrand, uTrace, uCost;
in float vSide, vHalf, vOpacity, vTrace, vCost, vPulse;
in vec2 vPos;
out vec4 outColor;

void main() {
  float s = abs(vSide);
  float cover = clamp((vHalf - s) * uPixelRatio + 0.5, 0.0, 1.0);
  float under = step(uWaterline.x, vPos.y) * step(vPos.y, uWaterline.y);
  vec3 c = mix(uPetrol, uStrand, under);
  // On mist, yellow is only ever seen inside a petrol edge.
  float edge = clamp((s - (vHalf - 1.4)) * uPixelRatio + 0.5, 0.0, 1.0);
  c = mix(c, uTrace, smoothstep(0.3, 0.5, vTrace) * under);
  c = mix(c, mix(uTrace, uPetrol, edge), smoothstep(0.5, 0.95, vTrace) * (1.0 - under));
  c = mix(c, uCost, vCost);
  c = mix(c, uMist, vPulse * under * (1.0 - vTrace * 0.4));
  float a = max(vOpacity, vPulse * 0.95 * step(0.02, vOpacity)) * cover;
  a *= 1.0 - smoothstep(uDrawTo - 60.0, uDrawTo, vPos.y);
  // Strands fade where they pass behind text.
  for (int i = 0; i < 12; i++) {
    vec4 q = uQuiet[i];
    vec2 o = max(q.xy - vPos, vPos - q.zw);
    a *= mix(0.05, 1.0, smoothstep(0.0, 26.0, max(o.x, o.y)));
  }
  if (a < 0.004) discard;
  outColor = vec4(c * a, a);
}`;

export const gridVertex = /* glsl */ `
precision highp float;
uniform vec2 uView;
uniform vec4 uGround; // offset y, scale, turn, opacity
uniform vec2 uCentre;
in vec2 aXZ;
out float vFade;
void main() {
  float c = cos(uGround.z), s = sin(uGround.z);
  vec2 g = aXZ * uGround.y;
  vec2 q = vec2(g.x * c + g.y * s, -g.x * s + g.y * c);
  float k = 1500.0 / max(200.0, 1500.0 - q.y * cos(0.62));
  vec2 p = uCentre + vec2(q.x, q.y * sin(0.62)) * k + vec2(0.0, uGround.x);
  vFade = 1.0 - smoothstep(0.5, 1.5, length(aXZ));
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
}`;

export const gridFragment = /* glsl */ `
precision highp float;
uniform vec4 uGround;
uniform vec3 uInk;
in float vFade;
out vec4 outColor;
void main() {
  float a = vFade * uGround.w;
  outColor = vec4(uInk * a, a);
}`;
