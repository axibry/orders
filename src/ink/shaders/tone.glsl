// How dark each point should be. Every surface has a single set of lines, and it carries light and shadow alike: the lines are fine in the light,
// and swell in shadow until hardly any paper is left between them. On the plates of Stuart and Revett, no others take over at the edge of a shadow.
uniform sampler2D tShadow; // how near the light things are
uniform sampler2D tNear;   // how near the viewer they are, for the whole capital, coarsely
uniform vec4 whole;        // the area that covers: its lower left corner and its size
uniform mat4 toLightView;
uniform mat4 lightProjection;
uniform float far;
uniform vec3 toLight;
uniform vec3 aside, ahead; // the capital's own x and z, as the viewer sees them
uniform vec2 origin;
uniform float unitsPerPixel;
uniform float halftone, ground, shade, darkest;
out vec4 tone; // x = share of the paper that lines should cover, y = 1 in shadow, z = how deep it lies between things. w = 1 on the capital

const float ROOT = .3; // what strokes cover at the root of what grows, even where that faces the light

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

// How far a point lies in shadow. Where a body turns from the light, it gets darker little by little. A shadow that something else throws on it has an edge.
float inShade(float light, vec2 shadow) {
  float other = max(smoothstep(-.02, .02, light), smoothstep(.1, .3, shadow.y + 3. * light));
  return max(shadow.x * other, 1. - smoothstep(-.15, .12, light));
}

// Plain surfaces show best what light does to a form.
float onPlain(float light, vec2 shadow, float deep, bool behind) {
  // What lies behind ornament gets an even tone at least, so that the ornament in front of it stands out as bare paper.
  float lit = max(behind ? ground : 0., halftone * clamp(1. - light, 0., 1.));
  // In shadow, it is darkest beside what throws that. A surface that turns from the light is not quite as dark, and further round, light thrown back
  // from everywhere lifts it again.
  float turned = .84 - .3 * smoothstep(.1, .8, -light), thrown = 1. - .2 * smoothstep(.15, 1., shadow.y);
  float shaded = darkest * mix(mix(turned, thrown, smoothstep(-.05, .2, light)), 1., deep);
  return mix(lit, shaded, inShade(light, shadow));
}

// A leaf that turns from the light is dark as a whole, even where a lobe of it still catches some. Or it would fall apart into specks.
float turnedAway(vec4 here) {
  float way = partOf(here).w;
  return way > 0. ? 1. - smoothstep(-.35, .25, dot(sin(way) * aside + cos(way) * ahead, toLight)) : 0.;
}

// Ornament stays lighter than the ground it lies on, or it would sink into that.
float onOrnament(float light, vec2 shadow, float deep, float back, float grown, float turned) {
  // Strokes are thickest where a thing leaves what it grows out of, and end well before its tip.
  float root = ROOT * smoothstep(0., .06, grown) * (1. - smoothstep(.06, .5, grown)), fades = mix(1., .15, smoothstep(.25, .8, grown));
  float away = clamp(1. - light / .56, 0., 1.), dark = max(turned, inShade(light, shadow));
  float catches = smoothstep(.75, .98, light); // where it faces the light, its tone breaks off
  float lit = max(ground * back * (1. - catches), .6 * halftone * away * fades + root);
  // In shadow, what would face the light stays a little lighter, and so does what light thrown back reaches from behind.
  float shaded = shade * (mix(.8, 1., away) - .15 * smoothstep(.3, .9, -light)) + .2 * root;
  // Beside what throws the shadow, and deep between things, strokes do all they can.
  float beside = shadow.x * smoothstep(0., .25, light) * mix(1., .3, smoothstep(.2, .9, shadow.y));
  return min(mix(lit, mix(shaded, max(shaded, shade), max(deep, beside)), dark), MOST);
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 here = place(p);
  tone = vec4(0.);
  if (here.w == 0.) return;
  vec3 normal = face(p).xyz, point = vec3(origin + gl_FragCoord.xy * unitsPerPixel, here.z);
  float light = dot(normal, toLight), deep = depthBetween(point), back = partOf(here).y;
  vec2 shadow = inShadow(point, normal);
  float all = isPlain(p) ? onPlain(light, shadow, deep, back >= 1.) : onOrnament(light, shadow, deep, back, grownOf(here), turnedAway(here));
  tone = vec4(all, max(shadow.x, 1. - smoothstep(-.02, .06, light)), deep, 1.);
}
