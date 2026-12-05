/** GLSL sources. All colour outputs are linear; the post chain handles tone mapping and sRGB. */

export const noiseChunk = /* glsl */ `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), u.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0; float a = 0.5; for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + 17.1; a *= 0.5; } return s; }
`;

/* ------------------------------ painted layer ------------------------------ */

export const paintedVertex = /* glsl */ `
uniform float uTime;
uniform float uSway;
uniform float uSwayFreq;
uniform float uDrift;
uniform float uSeed;
uniform vec2 uPointerLayer;
uniform float uParallax;
varying vec2 vUv;
void main(){
  vUv = uv;
  vec3 p = position;
  float mask = uv.y * uv.y;
  float t = uTime * uSwayFreq + uSeed;
  float gust = 0.6 + 0.4 * sin(uTime * 0.23 + uSeed);
  p.x += (sin(t + p.y * 0.7) * 0.6 + sin(t * 1.9 + p.x * 0.9) * 0.4) * uSway * 0.09 * mask * gust;
  p.y += sin(t * 1.3 + p.x * 1.1) * uSway * 0.02 * mask;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  mv.xy += vec2(sin(uTime * 0.13 + uSeed), cos(uTime * 0.11 + uSeed * 1.7)) * uDrift;
  gl_Position = projectionMatrix * mv;
  gl_Position.xy += uPointerLayer * uParallax * gl_Position.w;
}
`;

export const paintedFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform vec3 uHazeColor;
uniform float uHaze;
uniform vec3 uSunColor;
uniform float uLightWrap;
uniform vec2 uRimDir;
uniform vec2 uTexel;
uniform vec3 uAmbient;
uniform float uAmbientAmt;
uniform vec3 uKeyColor;
uniform float uKeyLight;
uniform float uKeyAffect;
uniform float uSeed;
varying vec2 vUv;
${noiseChunk}
void main(){
  vec4 c = texture2D(uMap, vUv);
  if (c.a < 0.03) discard;
  float n = fbm(vUv * 22.0 + uSeed);
  c.rgb *= 0.94 + 0.12 * n;
  float aSun = texture2D(uMap, vUv + uRimDir * uTexel * 2.0).a;
  float edge = c.a * (1.0 - aSun);
  c.rgb += uSunColor * edge * uLightWrap;
  c.rgb *= mix(vec3(1.0), uAmbient, uAmbientAmt);
  float key = uKeyAffect;
  c.rgb *= mix(vec3(1.0), mix(vec3(0.62, 0.6, 0.66), uKeyColor * 1.12, uKeyLight), key);
  c.rgb = mix(c.rgb, uHazeColor, uHaze);
  gl_FragColor = vec4(c.rgb, c.a * uOpacity);
}
`;

/* ------------------------------ avatar sprite ------------------------------ */

export const avatarVertex = /* glsl */ `
uniform vec2 uPointerLayer;
uniform float uParallax;
varying vec2 vUv;
void main(){
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.xy += uPointerLayer * uParallax * gl_Position.w;
}
`;

export const avatarFragment = /* glsl */ `
uniform sampler2D uMapA;
uniform sampler2D uMapB;
uniform vec4 uRectA;
uniform vec4 uRectB;
uniform float uFlipA;
uniform float uFlipB;
uniform float uMix;
uniform float uAnchorX;
uniform vec2 uTexel;
uniform vec2 uRimDir;
uniform vec3 uRimColor;
uniform float uRimIntensity;
uniform float uRimWidth;
uniform vec3 uAmbient;
uniform vec3 uWrapColor;
uniform float uWrap;
uniform vec3 uHazeColor;
uniform float uHaze;
uniform float uTime;
uniform float uGrain;
uniform float uOpacity;
varying vec2 vUv;
${noiseChunk}
vec2 cellUv(vec2 uv, float flip){ return vec2(flip > 0.5 ? 2.0 * uAnchorX - uv.x : uv.x, uv.y); }
float inCell(vec2 c){ return step(0.0, c.x) * step(c.x, 1.0) * step(0.0, c.y) * step(c.y, 1.0); }
vec4 sampleSlot(sampler2D map, vec4 rect, vec2 c){
  vec2 cc = clamp(c, vec2(0.0), vec2(1.0));
  return texture2D(map, rect.xy + cc * rect.zw) * inCell(c);
}
vec4 sampleBoth(vec2 uv){
  vec2 ca = cellUv(uv, uFlipA);
  vec2 cb = cellUv(uv, uFlipB);
  vec4 a = sampleSlot(uMapA, uRectA, ca);
  vec4 b = sampleSlot(uMapB, uRectB, cb);
  return mix(a, b, uMix);
}
void main(){
  vec4 c = sampleBoth(vUv);
  if (c.a < 0.04) discard;
  // Premultiplied-safe un-mix of colour
  vec3 col = c.rgb;
  // Colour match: multiply by scene ambient.
  col *= uAmbient;
  // Rim: edge facing the sun (alpha-edge detection, width in texels).
  float aSun = sampleBoth(vUv + uRimDir * uTexel * uRimWidth).a;
  float rim = c.a * (1.0 - aSun);
  col += uRimColor * rim * uRimIntensity;
  // Light wrap: background colour bleeding onto every edge.
  float aAvg = 0.25 * (sampleBoth(vUv + vec2(uTexel.x, 0.0) * 2.0).a + sampleBoth(vUv - vec2(uTexel.x, 0.0) * 2.0).a
    + sampleBoth(vUv + vec2(0.0, uTexel.y) * 2.0).a + sampleBoth(vUv - vec2(0.0, uTexel.y) * 2.0).a);
  col = mix(col, uWrapColor, (1.0 - aAvg) * uWrap);
  col = mix(col, uHazeColor, uHaze);
  float g = hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0) - 0.5;
  col += g * uGrain;
  gl_FragColor = vec4(col, c.a * uOpacity);
}
`;

/* ------------------------------ contact shadow ------------------------------ */

export const shadowVertex = /* glsl */ `
varying vec2 vP;
void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/** Ground shadow in metres: feet at (0,0), cast along +x for uLength, width uWidth; plus a tight occlusion core. */
export const shadowFragment = /* glsl */ `
uniform float uOpacity;
uniform float uOcclusion;
uniform float uLength;
uniform float uWidth;
varying vec2 vP;
void main(){
  float rx = vP.x > 0.0 ? uLength : uWidth * 0.5;
  float d = length(vec2(vP.x / rx, vP.y / (uWidth * 0.5)));
  float castA = smoothstep(1.0, 0.15, d) * (1.0 - 0.55 * clamp(vP.x / uLength, 0.0, 1.0));
  float core = smoothstep(1.0, 0.0, length(vec2(vP.x / 0.28, vP.y / 0.13)));
  float a = max(castA * uOpacity, core * uOcclusion);
  if (a < 0.003) discard;
  gl_FragColor = vec4(vec3(0.17, 0.11, 0.08), a);
}
`;

export const simpleVertex = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

/* ------------------------------ clouds ------------------------------ */

export const cloudFragment = /* glsl */ `
uniform float uTime;
uniform float uDrift;
uniform float uCoverage;
uniform float uSoftness;
uniform float uOpacity;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec2 uRimDir;
uniform float uSeed;
uniform vec2 uScale;
varying vec2 vUv;
${noiseChunk}
float density(vec2 p){
  vec2 q = vec2(fbm(p + vec2(0.0, uTime * 0.02)), fbm(p + vec2(5.2, 1.3)));
  return fbm(p + 1.6 * q + vec2(uTime * uDrift, 0.0));
}
void main(){
  vec2 p = vUv * uScale + uSeed;
  float d = density(p);
  float mask = smoothstep(uCoverage, uCoverage + uSoftness, d);
  // Vertical falloff so clouds are puffy bands.
  float band = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
  mask *= mix(1.0, band, 0.6);
  if (mask < 0.01) discard;
  float dSun = density(p + uRimDir * 0.06);
  float lit = clamp((d - dSun) * 6.0 + 0.5, 0.0, 1.0);
  vec3 body = vec3(0.98, 0.95, 0.92);
  vec3 under = mix(uSkyColor * 0.85, vec3(0.62, 0.7, 0.84), 0.5);
  vec3 col = mix(under, body, smoothstep(0.2, 0.9, vUv.y * 0.5 + lit * 0.6));
  col += uSunColor * pow(lit, 3.0) * 0.55;
  gl_FragColor = vec4(col, mask * uOpacity);
}
`;

/* ------------------------------ leaves ------------------------------ */

export const leafVertex = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aRand;
uniform float uFall;
uniform float uTime;
uniform vec3 uBoxMin;
uniform vec3 uBoxSize;
uniform float uFlutter;
uniform float uSize;
uniform float uDriftAmt;
varying vec2 vUv;
varying float vShade;
mat3 rotAxis(vec3 axis, float a){ float s = sin(a); float c = cos(a); float oc = 1.0 - c;
  return mat3(oc*axis.x*axis.x + c, oc*axis.x*axis.y - axis.z*s, oc*axis.z*axis.x + axis.y*s,
              oc*axis.x*axis.y + axis.z*s, oc*axis.y*axis.y + c, oc*axis.y*axis.z - axis.x*s,
              oc*axis.z*axis.x - axis.y*s, oc*axis.y*axis.z + axis.x*s, oc*axis.z*axis.z + c); }
void main(){
  float idx = floor(aRand.w * 4.0);
  vUv = (uv + vec2(mod(idx, 2.0), floor(idx / 2.0))) * 0.5;
  float speed = 0.6 + aRand.x * 0.8;
  vec3 p = aOffset;
  p.y = uBoxMin.y + mod(aOffset.y - uBoxMin.y - uFall * speed, uBoxSize.y);
  float t = uTime * uFlutter * (0.7 + aRand.y * 0.6) + aRand.z * 6.28;
  p.x += sin(t * 0.5 + aRand.y * 9.0) * uDriftAmt + uFall * speed * 0.35;
  p.x = uBoxMin.x + mod(p.x - uBoxMin.x, uBoxSize.x);
  p.z += cos(t * 0.4) * uDriftAmt * 0.5;
  vec3 axis = normalize(vec3(sin(aRand.x * 6.0), cos(aRand.y * 6.0), 0.4));
  mat3 r = rotAxis(axis, t);
  vec3 local = r * (position * uSize * (0.7 + aRand.z * 0.6));
  vShade = 0.75 + 0.25 * abs((r * vec3(0.0, 0.0, 1.0)).z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p + local, 1.0);
}
`;

export const leafFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform vec3 uSunColor;
varying vec2 vUv;
varying float vShade;
void main(){
  vec4 c = texture2D(uMap, vUv);
  if (c.a < 0.3) discard;
  vec3 col = c.rgb * vShade + uSunColor * (1.0 - vShade) * 0.6;
  gl_FragColor = vec4(col, c.a * uOpacity);
}
`;

/* ------------------------------ light shafts & dust ------------------------------ */

export const shaftFragment = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform vec3 uColor;
uniform float uSeed;
varying vec2 vUv;
${noiseChunk}
void main(){
  float across = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
  float along = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
  float n = 0.75 + 0.25 * fbm(vec2(vUv.x * 3.0 + uSeed, vUv.y * 2.0 - uTime * 0.05));
  float a = across * along * n * uOpacity;
  gl_FragColor = vec4(uColor * a, a);
}
`;

export const dustVertex = /* glsl */ `
attribute vec4 aRand;
uniform float uTime;
uniform float uPixelRatio;
uniform float uSizeMin;
uniform float uSizeMax;
uniform vec3 uBoxMin;
uniform vec3 uBoxSize;
uniform vec3 uShaftDir;
uniform vec3 uShaftOrigins[4];
uniform float uShaftWidth;
uniform float uShaftBoost;
varying float vBright;
${noiseChunk}
void main(){
  vec3 p = position;
  float t = uTime * 0.05;
  p += vec3(vnoise(vec2(aRand.x * 10.0, t)) - 0.5, vnoise(vec2(aRand.y * 10.0, t + 3.0)) - 0.5, vnoise(vec2(aRand.z * 10.0, t + 7.0)) - 0.5) * 0.9;
  p.y += sin(uTime * 0.1 + aRand.w * 6.28) * 0.1;
  p = uBoxMin + mod(p - uBoxMin, uBoxSize);
  float inside = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 d = p - uShaftOrigins[i];
    float along = dot(d, uShaftDir);
    vec3 perp = d - uShaftDir * along;
    inside = max(inside, step(0.0, along) * smoothstep(uShaftWidth, 0.0, length(perp)));
  }
  vBright = 0.35 + inside * uShaftBoost * 0.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = mix(uSizeMin, uSizeMax, aRand.w) * uPixelRatio * (1.0 + inside);
  gl_Position = projectionMatrix * mv;
}
`;

export const dustFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vBright;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vBright * uOpacity;
  gl_FragColor = vec4(uColor * a, a);
}
`;

/* ------------------------------ card ring ------------------------------ */

export const cardFragment = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform vec3 uAmbient;
varying vec2 vUv;
${noiseChunk}
void main(){
  vec2 p = abs(vUv - 0.5) * 2.0;
  float n = fbm(vUv * 9.0) * 0.06;
  float edge = smoothstep(1.0, 0.94 - n, max(p.x, p.y));
  vec4 c = texture2D(uMap, vUv);
  vec3 col = c.rgb * mix(vec3(1.0), uAmbient, 0.25);
  float a = edge * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}
`;
