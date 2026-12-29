// How dark each point should be: x = share of the paper to cover, y = 1 in shadow, z = how deep it lies between things.
uniform sampler2D tShadow;
uniform mat4 toLightView;
uniform mat4 lightProjection;
uniform float far;
uniform vec3 toLight;
uniform vec2 origin;
uniform float unitsPerPixel;
uniform float lit, halftone, shade, recess;
out vec4 tone;

float inShadow(vec3 point, vec3 normal) {
  vec4 seen = toLightView * vec4(point + normal * .012, 1.);
  vec2 at = (lightProjection * seen).xy * .5 + .5;
  vec2 texel = 1.5 / vec2(textureSize(tShadow, 0));
  float covered = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    covered += step(seen.z + far + .008, texture(tShadow, at + vec2(x, y) * texel).r);
  }
  return covered / 9.;
}

float depthBetween(ivec2 p, float near) {
  float nearer = 0.;
  for (int k = 0; k < 24; k++) {
    float angle = float(k) * 2.39996; // golden angle: spreads the samples evenly
    float radius = .16 * sqrt((float(k) + .5) / 24.);
    vec4 there = place(p + ivec2(round(radius / unitsPerPixel * vec2(cos(angle), sin(angle)))));
    if (there.w > 0.) nearer += smoothstep(.03, .1, there.z - near);
  }
  return smoothstep(.35, .85, nearer / 24.);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 here = place(p);
  tone = vec4(0.);
  if (here.w == 0.) return;
  vec3 normal = face(p).xyz;
  float light = dot(normal, toLight);
  vec3 point = vec3(origin + gl_FragCoord.xy * unitsPerPixel, here.z);
  float dark = max(inShadow(point, normal), smoothstep(.06, -.02, light));

  // Shadow is darkest where it begins. Beyond that, light thrown back from behind keeps the shape of things readable.
  float deep = depthBetween(p, here.z);
  float shaded = shade * (1. - .3 * smoothstep(-.1, -.9, light)) + recess * deep;
  tone = vec4(mix(mix(lit, halftone, pow(1. - max(light, 0.), 2.5)), shaded, dark), dark, deep, 1.);
}
