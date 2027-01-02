// How dark each point should be, and which lines make it so. On the ground behind ornament lies a tint of fine level lines, even in the light.
// Shadows on it are upright strokes, and over the deepest places goes a third set, on a slant. Ornament has lines of its own, or it would sink
// into that ground: strokes that run along it carry light and shadow alike, and a second set crosses them only where they would get too broad.
uniform sampler2D tShadow; // how near the light things are
uniform sampler2D tNear;   // how near the viewer they are, for the whole capital, coarsely
uniform vec4 whole;        // the area that covers: its lower left corner and its size
uniform mat4 toLightView;
uniform mat4 lightProjection;
uniform float far;
uniform vec3 toLight;
uniform vec2 origin;
uniform float unitsPerPixel, mmPerUnit;
uniform float ground, halftone, shade, recess;
layout(location = 0) out vec4 shares; // of the paper that each set should cover: x = strokes, y = tint, z = slant. w = 1 on the capital
layout(location = 1) out vec4 tone;   // x = what they cover together, y = 1 in shadow, z = how deep it lies between things

const float WHITE = .56; // a surface that faces the light more squarely than this stays white
const float TINT = .24;  // share of the paper that the tint covers in shadow
const float ROOT = .3;   // the same for strokes at the root of what grows, even where that faces the light
const float DARKEST = .62; // no more than this is ink anywhere, as on the plates

// How much of the light is kept from a point (x), and how far away the thing is that does it (y).
vec2 inShadow(vec3 point, vec3 normal) {
  vec4 seen = toLightView * vec4(point + normal * .003, 1.);
  vec2 at = (lightProjection * seen).xy * .5 + .5;
  vec2 texel = 1.5 / vec2(textureSize(tShadow, 0));
  float covered = 0., off = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    float nearer = texture(tShadow, at + vec2(x, y) * texel).r - seen.z - far;
    covered += step(.0015, nearer);
    off += max(0., nearer);
  }
  return vec2(covered, off) / 9.;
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

// How much of what lies within some mm of a point is in shadow.
float shadowAround(vec3 point, float mm) {
  float dark = 0., count = 0.;
  for (int k = 0; k < 24; k++) {
    float angle = float(k) * 2.39996;
    vec2 at = point.xy + mm / mmPerUnit * sqrt((float(k) + .5) / 24.) * vec2(cos(angle), sin(angle));
    float there = texture(tNear, (at - whole.xy) / whole.zw).r;
    if (there == 0.) continue;
    vec4 seen = toLightView * vec4(at, there - far, 1.);
    dark += step(.02, texture(tShadow, (lightProjection * seen).xy * .5 + .5).r - seen.z - far); // what turns from the light lies in its own shadow
    count++;
  }
  return dark / max(count, 1.);
}

// What one set has to cover so that it makes up a tone together with what is there already.
float rest(float tone, float covered) { return clamp(1. - (1. - tone) / (1. - covered), 0., 1.); }

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 here = place(p);
  shares = tone = vec4(0.);
  if (here.w == 0.) return;
  vec3 normal = face(p).xyz;
  float light = dot(normal, toLight), away = clamp(1. - light / WHITE, 0., 1.), back = partOf(here).y;
  vec3 point = vec3(origin + gl_FragCoord.xy * unitsPerPixel, here.z);
  vec2 shadow = inShadow(point, normal);
  float thrown = shadow.x, dark = max(thrown, 1. - smoothstep(-.02, .06, light));
  float deep = depthBetween(point);
  bool behind = back >= 1.;

  // Strokes are thickest where a thing leaves what it grows out of, and end well before its tip.
  float grown = grownOf(here), root = smoothstep(0., .06, grown) * (1. - smoothstep(.06, .5, grown)), fades = mix(1., .15, smoothstep(.25, .8, grown));

  // In the light. What lies behind gets an even tone at least, so that the ornament in front of it stands out as bare paper.
  float bright = max(ground * back, halftone * away * fades + ROOT * root);
  // In shadow. It is darkest where a surface turns from the light, and beside the thing that casts it. Beyond that, light thrown back from
  // all around lifts it again, and what would face the light is not as dark as the ground it lies on.
  float shaded = shade * (1. - .25 * smoothstep(.1, 1., shadow.y) * smoothstep(0., .3, light)) * (behind ? 1. : mix(.62, 1., away) * mix(1., fades, .7 * (1. - thrown)) - .35 * smoothstep(.1, .7, -light)) + .4 * ROOT * root + recess * deep;

  float all = min(mix(bright, shaded, dark), DARKEST);
  // Where a body turns from the light, the tint comes in little by little. A shadow cast on it has an edge.
  float tinted = max(thrown * smoothstep(-.05, .1, light), 1. - smoothstep(-.15, .12, light));
  if (behind || layOf(here) == LEVEL) {
    float tint = min(all, behind ? mix(ground, TINT, dark) : TINT * tinted), strokes = min(rest(all, tint), MOST);
    shares = vec4(strokes, tint, rest(all, 1. - (1. - tint) * (1. - strokes)), 1.);
  }
  else {
    // Strokes do all they can. A second set crosses them only where that is not enough, and where all that is round it lies in shadow too:
    // a few dashes in a small one look like scratches. It cannot cross strokes that happen to run the same way.
    vec2 across = acrossStrokes(p), second = acrossSecond(p);
    float crossing = smoothstep(.2, .5, abs(across.x * second.y - across.y * second.x) / max(length(across), 1e-9));
    float more = smoothstep(.42, .5, all) * tinted * crossing * max(.12, rest(all, MOST));
    if (more > 0.) more *= smoothstep(.45, .75, shadowAround(point, 5.));
    shares = vec4(min(rest(all, more), 1.1 * MOST), 0., more, 1.);
  }
  tone = vec4(all, dark, deep, 1.);
}
