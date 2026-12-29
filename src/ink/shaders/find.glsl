// Find where lines start: every point whose neighbour belongs to something else.
// Of two neighbours, the nearer one gets the line, because the line is its outline.
uniform float unitsPerPixel;
uniform float outline, edge, seam, finest; // line widths in mm
layout(location = 0) out vec4 line;        // x, y = which way is out; z = 1; w = kind + width

// A hard edge: the surface bends sharply between two points, but not just before or after them.
// Rounded edges bend by some 20 degrees from one mesh face to the next, so the limit is above that.
bool isCrease(ivec2 p, ivec2 step) {
  vec3 a = face(p - step).xyz, b = face(p).xyz, c = face(p + step).xyz, d = face(p + 2 * step).xyz;
  return dot(b, c) < .85 && dot(a, b) > .985 && dot(c, d) > .985;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 here = place(p);
  vec4 facing = face(p);
  line = vec4(0.);
  if (here.w == 0.) return;

  int kind = 0;
  float gap = 0.;
  vec2 outward = vec2(0.);
  for (int k = 0; k < 4; k++) {
    ivec2 step = ivec2[](ivec2(1, 0), ivec2(0, 1), ivec2(-1, 0), ivec2(0, -1))[k];
    vec4 there = place(p + step);
    vec4 facing2 = face(p + step);
    vec3 apart = there.xyz - here.xyz;
    float behind = -apart.z;
    bool first = k < 2; // picks one side where both are equally near
    int found = 0;

    if (there.w == 0.) found = OUTLINE;
    else if (facing2.w != facing.w) found = behind > 0. || (behind == 0. && first) ? EDGE : 0;
    else {
      // Two points on one smooth surface lie in each other's tangent plane, however steeply it is seen.
      float jump = min(abs(dot(facing.xyz, apart)), abs(dot(facing2.xyz, apart)));
      if (jump > .012 + 2. * unitsPerPixel) found = behind > 0. ? FOLD : 0;
      else if (there.w != here.w) found = first ? SEAM : 0;
      else if (first && isCrease(p, step)) found = CREASE;
    }
    if (found == 0) continue;
    kind = max(kind, found);
    outward += vec2(step);
    gap = max(gap, there.w == 0. ? 1. : behind);
  }
  if (kind == 0) return;

  float width = kind == OUTLINE ? outline : kind >= FOLD ? mix(seam, edge, smoothstep(0., .16, gap)) : seam;
  line = vec4(outward, 1., float(kind) + clamp(width, finest, .99));
}
