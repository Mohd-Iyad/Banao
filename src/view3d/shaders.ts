// Flat three-tone colour with ink lines. The first pass writes colour, direction and item number; the second draws a line wherever those change.
// In a model's colours the alpha byte is not see-through-ness: top two bits are the shading kind, the other six the item number.
export const PART_VERT = `
in vec3 position; in vec3 normal; in vec4 color;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix, uShadowMatrix;
out vec3 vNormal; flat out vec4 vColor; out vec3 vShadow;
void main() {
  vNormal = mat3(modelMatrix) * normal; vColor = color;
  vec4 w = modelMatrix * vec4(position, 1.);
  vShadow = (uShadowMatrix * vec4(w.xyz + normalize(vNormal) * .07, 1.)).xyz * .5 + .5;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
export const PART_FRAG = `
precision highp float; precision highp sampler2DShadow;
in vec3 vNormal; flat in vec4 vColor; in vec3 vShadow;
uniform vec3 uTone, uLook; uniform vec4 uTint, uLit; uniform float uBurn, uId; uniform sampler2DShadow uShadow;
layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outInfo;
float sun() {
  vec2 px = 1.3 / vec2(textureSize(uShadow, 0)); float s = 0.;
  for (int i = 0; i < 9; i++) s += textureLod(uShadow, vec3(vShadow.xy + px * vec2(float(i % 3) - 1., float(i / 3) - 1.), vShadow.z), 0.);
  return any(lessThan(vShadow.xy, vec2(0.))) || any(greaterThan(vShadow.xy, vec2(1.))) ? 1. : s / 9.;
}
void main() {
  int bits = int(vColor.a * 255. + .5), kind = bits >> 6;
  vec3 n = normalize(vNormal), c = mix(vColor.rgb, uTint.rgb, uTint.a), tone = vec3(1.);
  float d = dot(n, uTone), lit = sun(); int step_ = d > .66 ? 0 : d > .2 ? 1 : 2;
  if (kind == 1) tone = step_ == 0 ? vec3(1.3, 1.29, 1.27) : step_ == 1 ? vec3(1.02) : vec3(.76, .76, .8);
  else if (kind != 2) tone = step_ == 0 ? vec3(1.) : step_ == 1 ? vec3(.885, .87, .85) : vec3(.755, .725, .7);
  c = mix(c, vec3(.17, .13, .11), uBurn * .72);
  c *= mix(tone * mix(vec3(.8, .78, .79), vec3(1.), step_ == 2 ? max(lit, .6) : lit), vec3(1.), uLit.a * .85);
  c = mix(c, uLit.rgb, uLit.a);
  if (kind == 3 && uBurn < .5) c = mix(c, vec3(1.), smoothstep(.972, .976, dot(n, normalize(uTone * vec3(1.7, 1., .2) - uLook))) * .8);
  outColor = vec4(c, 1.);
  outInfo = vec4(n * .5 + .5, (mod(uId * 41. + float(bits & 63) * 13., 254.) + 1.) / 255.);
}`
/** The table: plain, with soft shadows */
export const TABLE_FRAG = `
precision highp float; precision highp sampler2DShadow;
in vec3 vShadow; uniform vec3 uCanvas; uniform sampler2DShadow uShadow;
layout(location = 0) out vec4 outColor; layout(location = 1) out vec4 outInfo;
void main() {
  vec2 px = 1.7 / vec2(textureSize(uShadow, 0)); float s = 0.;
  for (int i = 0; i < 16; i++) s += textureLod(uShadow, vec3(vShadow.xy + px * (vec2(float(i % 4), float(i / 4)) - 1.5), vShadow.z), 0.);
  if (any(lessThan(vShadow.xy, vec2(0.))) || any(greaterThan(vShadow.xy, vec2(1.)))) s = 16.;
  outColor = vec4(mix(vec3(.357, .275, .188), uCanvas, .78 + .22 * s / 16.), 1.); outInfo = vec4(.5, 1., .5, 0.);
}`
export const SHADOW_VERT = `
in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`
export const SHADOW_FRAG = `precision highp float; out vec4 c; void main() { c = vec4(1.); }`

export const QUAD_VERT = `in vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }`
export const INK_FRAG = `
precision highp float; precision highp int;
uniform sampler2D uColor, uInfo, uDepth; uniform vec3 uCanvas, uInk; uniform float uFar; uniform int uFine;
out vec4 result;
const ivec2 AT[4] = ivec2[4](ivec2(1, 0), ivec2(0, 1), ivec2(-1, 0), ivec2(0, -1));
vec3 inked(ivec2 p, ivec2 last) {
  vec4 g = texelFetch(uInfo, p, 0); float z = texelFetch(uDepth, p, 0).r * uFar, around[4], ink = 0.;
  for (int i = 0; i < 4; i++) {
    ivec2 q = clamp(p + AT[i], ivec2(0), last); vec4 o = texelFetch(uInfo, q, 0); around[i] = texelFetch(uDepth, q, 0).r * uFar;
    if (abs(o.a - g.a) > .002) ink = 1.;
    else if (i < 2 && dot(o.xyz * 2. - 1., g.xyz * 2. - 1.) < .8) ink = max(ink, .75);
  }
  if (g.a > 0. && max(abs(around[0] + around[2] - 2. * z), abs(around[1] + around[3] - 2. * z)) > .35) ink = 1.;
  if (ink < 1. && uFine > 1) for (int i = 0; i < 4; i++) {      // a heavier line round the outside
    float o = texelFetch(uInfo, clamp(p + AT[i] * 2, ivec2(0), last), 0).a; if ((o == 0.) != (g.a == 0.)) ink = 1.;
  }
  return mix(texelFetch(uColor, p, 0).rgb, uInk, ink);
}
void main() {
  ivec2 last = textureSize(uInfo, 0) - 1, p = ivec2(gl_FragCoord.xy) * uFine; vec3 sum = vec3(0.);
  for (int y = 0; y < uFine; y++) for (int x = 0; x < uFine; x++) sum += inked(min(p + ivec2(x, y), last), last);
  result = vec4(sum / float(uFine * uFine), 1.);
}`

/** Soft light round something that glows. It fades when the lamp is hidden behind something. */
export const GLOW_VERT = `
precision highp float; precision highp int;
in vec3 position; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uAt; uniform float uSize; uniform sampler2D uDepth;
out vec2 vAt; out float vSeen;
void main() {
  vec4 c = projectionMatrix * viewMatrix * vec4(uAt, 1.); vSeen = 0.; vAt = position.xy * 2.;
  for (int i = 0; i < 5; i++) {
    vec2 o = i == 0 ? vec2(0.) : vec2(i < 3 ? float(i * 2 - 3) : 0., i < 3 ? 0. : float(i * 2 - 7)) * uSize * .2;
    vec2 s = (c.xy + vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * o) * .5 + .5;
    vSeen += step(c.z * .5 + .5 - .003, texture(uDepth, s).r) / 5.;
  }
  vSeen = mix(.25, 1., vSeen);
  gl_Position = vec4(c.xy + position.xy * 2. * uSize * vec2(projectionMatrix[0][0], projectionMatrix[1][1]), 0., 1.);
}`
export const GLOW_FRAG = `
precision highp float;
in vec2 vAt; in float vSeen; uniform vec3 uColor; uniform float uAmount; out vec4 result;
void main() { float r = 1. - min(1., length(vAt)); result = vec4(mix(uColor, vec3(1.), smoothstep(.55, 1., r) * .75), uAmount * vSeen * (1. - pow(1. - r, 1.7)) * .85); }`
