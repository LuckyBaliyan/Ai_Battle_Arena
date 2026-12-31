export type SkyVariant =
  | "blocks"
  | "push"
  | "swirl"
  | "ripple"
  | "fluid"
  | "ascii"
  | "drift"
  | "halftone";

const VERSION_MAP: Record<number, SkyVariant> = {
  3: "blocks",
  4: "ripple",
  5: "fluid",
  6: "swirl",
  7: "push",
  8: "ascii",
  9: "drift",
  10: "halftone",
};

// Resolves a numeric HeroSection version (3-10) to its SkyVariant, falling back to 9 ("drift").
export function resolveHeroVariant(version?: number): SkyVariant {
  if (typeof version === "number" && Number.isInteger(version) && VERSION_MAP[version]) {
    return VERSION_MAP[version];
  }
  return "drift";
}

export const SKY_VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() { vUv = aPosition * 0.5 + 0.5; gl_Position = vec4(aPosition, 0.0, 1.0); }`;

export const SKY_COMPOSITE_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uLightSky, uDarkSky, uField;
uniform vec2 uGrid, uSize;
uniform float uLightAspect, uDarkAspect;
uniform float uMix, uReveal, uCalm, uSoft, uStyle, uTime;
in vec2 vUv;
out vec4 outColor;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// Maps viewport UV to texture UV with object-fit: cover behavior so skies never stretch.
vec2 coverUv(vec2 uv, float texAspect) {
  float viewAspect = uSize.x / max(1.0, uSize.y);
  vec2 scale = viewAspect > texAspect
    ? vec2(1.0, texAspect / viewAspect)
    : vec2(viewAspect / texAspect, 1.0);
  return (uv - 0.5) * scale + 0.5;
}

// Samples a texture with seamless horizontal wrap when drifting so no seam is visible.
vec3 sampleSeamless(sampler2D tex, vec2 uv, float texAspect) {
  vec2 c = coverUv(uv, texAspect);
  c.y = clamp(c.y, 0.0, 1.0);
  return texture(tex, c).rgb;
}

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  ivec2 cell = clamp(ivec2(floor(uv * uGrid)), ivec2(0), ivec2(uGrid) - 1);
  vec2 g = uv * uGrid - 0.5;
  ivec2 a = ivec2(floor(g)), top = ivec2(uGrid) - 1;
  vec2 f = fract(g);
  vec2 soft = mix(
    mix(texelFetch(uField, clamp(a, ivec2(0), top), 0).rg, texelFetch(uField, clamp(a + ivec2(1, 0), ivec2(0), top), 0).rg, f.x),
    mix(texelFetch(uField, clamp(a + ivec2(0, 1), ivec2(0), top), 0).rg, texelFetch(uField, clamp(a + 1, ivec2(0), top), 0).rg, f.x), f.y);
  vec2 p = uv - mix(texelFetch(uField, cell, 0).rg, soft, uSoft);

  vec3 light = sampleSeamless(uLightSky, p, uLightAspect);
  vec3 dark = sampleSeamless(uDarkSky, p, uDarkAspect);

  if (uStyle > 0.5) {
    vec2 size = uStyle < 1.5 ? vec2(10.0, 14.0) : uStyle < 2.5 ? vec2(3.0) : vec2(9.0);
    vec2 at = uv * uSize;
    vec2 id = floor(at / size), local = fract(at / size);
    vec2 q = uStyle > 1.5 && uStyle < 2.5 ? uv : (id + 0.5) * size / uSize;
    q.x += uTime * 0.008;
    q += vec2(sin(q.y * 14.0 + uTime * 0.45), cos(q.x * 11.0 + uTime * 0.35)) * 0.004;

    vec3 dayTex = sampleSeamless(uLightSky, q, uLightAspect);
    vec3 nightTex = sampleSeamless(uDarkSky, q, uDarkAspect);
    float tDay = dot(dayTex, vec3(0.299, 0.587, 0.114));
    float tNight = dot(nightTex, vec3(0.299, 0.587, 0.114));

    if (uStyle < 1.5) {
      // ASCII: denser glyph for brighter sky regions.
      float v = clamp(tDay + (hash(id + floor(uTime * 3.0 + hash(id) * 9.0)) - 0.5) * 0.07, 0.0, 1.0);
      int glyph = v < 0.12 ? 4096 : v < 0.25 ? 65600 : v < 0.4 ? 14336 : v < 0.55 ? 145536 : v < 0.68 ? 332772 : v < 0.8 ? 15255086 : v < 0.9 ? 11512810 : 13199452;
      ivec2 b = ivec2(floor(local * vec2(6.0, 7.0))) - ivec2(0, 1);
      float ink = b.x < 5 && b.y >= 0 && b.y < 5 ? float((glyph >> (b.x + b.y * 5)) & 1) : 0.0;
      light = mix(dayTex * 0.92, vec3(1.0), ink * (0.25 + 0.75 * tDay));
      dark = mix(nightTex * 0.78, vec3(0.62, 0.72, 0.96), ink * (0.2 + 0.75 * tNight));
    } else if (uStyle < 2.5) {
      // Drift: webp sky carried gently by wind.
      light = dayTex;
      dark = nightTex;
    } else {
      // Halftone: round dots swelling in a diagonal wave.
      float wave = sin((id.x + id.y) * 0.22 - uTime * 1.6) * 0.07;
      float dotDay = 1.0 - smoothstep(-0.08, 0.08, length(local - 0.5) - clamp(tDay * 0.6 + wave, 0.05, 0.7));
      float dotNight = 1.0 - smoothstep(-0.08, 0.08, length(local - 0.5) - clamp(tNight * 0.6 + wave, 0.05, 0.7));
      light = mix(dayTex * 0.85, vec3(0.96, 0.97, 1.0), dotDay * 0.55);
      dark = mix(nightTex * 0.8, vec3(0.55, 0.66, 0.92), dotNight * 0.55);
    }
  }

  float dist = length((uv - vec2(1.0, 0.0)) * uSize) / length(uSize);
  float order = dist * 0.75 + hash(floor(uv * uSize / 5.0)) * 0.25;
  float dissolve = smoothstep(order - 0.06, order + 0.06, uMix * 1.12 - 0.06);
  float m = mix(dissolve, uMix, uCalm);
  outColor = vec4(mix(light, dark, m) * uReveal, uReveal);
}`;
