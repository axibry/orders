// Give each line its weight: heavier on the side away from the light, thinner where another line runs close beside it.
uniform sampler2D tLines;
uniform float pixelsPerMm;
uniform float weight, white, finest;
uniform vec3 toLight;
out vec4 seed; // x, y = way to the line, z = half its width in pixels, w = kind, plus .5 where neither side is in front

// How far is the next line on one side, in mm? Only lines that run the same way count, not those that end here,
// and only those of at least the same kind: a rib gives way to an outline, never the reverse.
float nextLine(ivec2 p, vec2 across, float kind) {
  ivec2 beside = abs(across.x) > abs(across.y) ? ivec2(0, 1) : ivec2(1, 0); // or the walk could slip through a slanted line
  bool away = false;
  for (float k = 1.; k <= .7 * pixelsPerMm; k++) {
    ivec2 q = p + ivec2(round(k * across));
    vec4 there = texelFetch(tLines, onPlate(q), 0);
    if (there.z == 0.) there = texelFetch(tLines, onPlate(q + beside), 0);
    bool hit = there.w >= kind && fract(there.w) > 0. && abs(dot(there.xy, across)) > .5 * length(there.xy);
    if (hit && away) return k / pixelsPerMm;
    if (!hit) away = true;
  }
  return 1e3;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 here = texelFetch(tLines, p, 0);
  seed = vec4(0.);
  if (here.z == 0.) return;
  float group = face(p).w;

  // Average along the line, so that its weight changes smoothly.
  vec2 outward = vec2(0.);
  float width = 0., between = 0., count = 0., sharp = 0.;
  for (int y = -8; y <= 8; y++) for (int x = -8; x <= 8; x++) {
    ivec2 q = onPlate(p + ivec2(x, y));
    vec4 there = texelFetch(tLines, q, 0);
    bool mine = face(q).w == group, shared = min(here.z, there.z) > 1.5; // between two leaves that touch, it is one line, whichever of them it lies on
    float kinds = floor(there.w) + floor(here.w), differ = abs(floor(there.w) - floor(here.w));
    bool same = differ <= 1. || (kinds == float(CREASE + FOLD) && differ == float(FOLD - CREASE)); // a border is a fold where it hides some of its hollow
    if (there.z == 0. || !(mine || shared) || !same) continue;
    outward += mine || dot(there.xy, here.xy) > 0. ? there.xy : -there.xy;
    width += fract(there.w);
    between += there.z - 1.;
    sharp += sign(fract(there.w));
    count++;
  }
  if (count < 12. || sharp < .5 * count) return; // a stray dot, or a joint too smooth for a line
  width /= sharp;
  outward /= max(length(outward), 1e-4);
  float open = 1. - between / count; // how much of it has an outside
  width *= 1. + weight * (1.6 * smoothstep(-1., 1., open * dot(outward, -toLight.xy / max(length(toLight.xy), .01))) - .5);

  // Two lines side by side thin to keep some white between them. Closer than that, together they make up one line.
  float kind = floor(here.w), apart = min(nextLine(p, outward, kind), nextLine(p, -outward, kind));
  width = max(finest, min(width, max(apart - white, width - apart)));
  // Beside anything more than itself, a crease soon gives up, or it would flicker between one line and two.
  if (kind == float(CREASE)) width *= smoothstep(1.5 * white, 2.5 * white, min(nextLine(p, outward, kind + 1.), nextLine(p, -outward, kind + 1.)));
  seed = vec4(0., 0., .5 * width * pixelsPerMm, kind + (open > .5 ? 0. : .5));
}
