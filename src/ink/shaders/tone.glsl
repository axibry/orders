// How dark each point should be: x = share of the paper to cover, y = 1 in shadow, z = how deep it lies between things.
uniform sampler2D tShadow; // how near the light things are
uniform sampler2D tNear;   // how near the viewer they are, for the whole capital, coarsely
uniform vec4 whole;        // the area that covers: its lower left corner and its size
uniform mat4 toLightView;
uniform mat4 lightProjection;
uniform float far;
uniform vec3 toLight;
uniform vec2 origin;
uniform float unitsPerPixel;
uniform float ground, halftone, shade, recess;
out vec4 tone;

const float WHITE = .7; // a surface that faces the light more squarely than this stays white

float inShadow(vec3 point, vec3 normal) {
  vec4 seen = toLightView * vec4(point + normal * .003, 1.);
  vec2 at = (lightProjection * seen).xy * .5 + .5;
  vec2 texel = 1.5 / vec2(textureSize(tShadow, 0));
  float covered = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    covered += step(seen.z + far + .0015, texture(tShadow, at + vec2(x, y) * texel).r);
  }
  return covered / 9.;
}

float depthBetween(vec3 point) {
  float nearer = 0.;
  for (int k = 0; k < 24; k++) {
    float angle = float(k) * 2.39996; // golden angle: spreads the samples evenly
    float radius = .16 * sqrt((float(k) + .5) / 24.);
    float there = texture(tNear, (point.xy + radius * vec2(cos(angle), sin(angle)) - whole.xy) / whole.zw).r;
    if (there > 0.) nearer += smoothstep(.03, .1, there - far - point.z);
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
  float dark = max(inShadow(point, normal), 1. - smoothstep(-.02, .06, light));

  // What lies behind gets an even tone at least, so that the leaves in front of it stand out.
  float bright = max(ground * partOf(here).z, halftone * clamp(1. - light / WHITE, 0., 1.));
  // Shadow is darkest where it begins. Beyond that, light thrown back from behind keeps the shape of things readable.
  float deep = depthBetween(point);
  float shaded = shade * (.7 + .3 * smoothstep(-.9, -.1, light)) + recess * deep;
  tone = vec4(mix(bright, shaded, dark), dark, deep, 1.);
}
