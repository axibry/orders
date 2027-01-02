// Find where lines start: every point whose neighbour belongs to something else.
// Of two neighbours, the nearer one gets the line, because the line is its outline.
uniform float unitsPerPixel, pixelsPerMm;
uniform float outline, edge, lobe, seam, finest; // line widths in mm
layout(location = 0) out vec4 line;        // x, y = across the line, outward if there is an outside; z = 1, or up to 2 the less there is one; w = kind + width
                                           // Width 0 marks a joint too smooth for a line, if it is as smooth on both sides of here

// The place a little way into the group that p belongs to. Right at an edge, depth depends on how the pixels fall.
float depthInside(ivec2 p, ivec2 step) {
  ivec2 q = p + step * int(round(.25 * pixelsPerMm));
  return face(q).w == face(p).w ? place(q).z : place(p).z;
}

// How steeply the surface falls away from the viewer along a step.
float slope(ivec2 p, ivec2 step) {
  vec3 normal = face(p).xyz;
  return abs(dot(normal.xy, vec2(step))) / max(normal.z, .02);
}

// Does a hollow with a border begin here, or the end of a leaf that is cut off square? Other strokes run there (from HOLLOW up). Its sides run
// into its end without a line.
bool isBorder(ivec2 p, ivec2 step) {
  int here = layOf(place(p)), there = layOf(place(p + step));
  return here != there && max(here, there) >= HOLLOW && min(here, there) <= HOLLOW;
}

// A hard edge: the surface bends sharply between two points, but not just before or after them. On a leaf, a sharp bend is just its rounded
// edge, seen from far away.
bool isCrease(ivec2 p, ivec2 step) {
  vec3 a = face(p - step).xyz, b = face(p).xyz, c = face(p + step).xyz, d = face(p + 2 * step).xyz;
  return face(p).w <= float(coreGroups) && dot(b, c) < .85 && dot(a, b) > .985 && dot(c, d) > .985;
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 here = place(p);
  vec4 facing = face(p);
  line = vec4(0.);
  if (here.w == 0.) return;

  int kind = 0;
  bool flush = false;
  float between = 0., gap = 0.;
  vec2 outward = vec2(0.);
  for (int k = 0; k < 4; k++) {
    ivec2 step = ivec2[](ivec2(1, 0), ivec2(0, 1), ivec2(-1, 0), ivec2(0, -1))[k];
    vec4 there = place(p + step);
    vec4 facing2 = face(p + step);
    float behind = here.z - there.z;
    bool later = here.w > there.w; // where two parts touch, the one built later is in front, because rings are built from back to front
    float level = 0.;              // 1 if neither side stands in front of the other
    int found = 0;

    if (there.w == 0.) found = OUTLINE;
    else if (facing2.w != facing.w) {
      behind = depthInside(p, -step) - depthInside(p + step, step);
      found = (abs(behind) < .03 ? later : behind > 0.) ? EDGE : 0;
      // Where two leaves touch, the line between them is the edge of one here and of the other there. So it must not matter which it is where that
      // changes. Ornament lies on the core, so it gives way to that only once it is well behind it.
      bool above = facing.w > float(coreGroups), below = facing2.w > float(coreGroups);
      level = 1. - smoothstep(0., .05, above == below ? abs(behind) - .03 : abs(behind + (above ? .03 : -.03)));
    }
    else {
      // On one smooth surface, depth changes about as fast as the surface slopes. Where it changes much faster,
      // the thing folds over itself.
      float jump = abs(behind) - 2. * unitsPerPixel * max(slope(p - step, step), slope(p + step, step));
      if (there.w != here.w) {
        bool apart = partOf(there).x != partOf(here).x;
        bool touch = jump <= (apart ? .003 : .01);
        level = float(touch);
        found = !(touch ? later : behind > 0.) ? 0 : apart ? LOBE : SEAM;
        flush = found == SEAM && facing.w > float(coreGroups) && abs(jump) <= .003 && dot(facing.xyz, facing2.xyz) >= .95;
      }
      // Where a border hides a little of the hollow behind it, it is still the same line.
      else if (jump < .03 && isBorder(p, step)) found = k < 2 ? CREASE : 0;
      else if (jump > .01) found = behind > 0. ? FOLD : 0;
      else if (k < 2 && jump < .003 && isCrease(p, step)) found = CREASE;
    }
    if (found == 0) continue;
    if (found >= kind) between = level;
    kind = max(kind, found);
    outward += vec2(step);
    gap = max(gap, there.w == 0. ? 1. : behind);
  }
  if (kind == 0) return;

  // A fold starts out as fine as can be, because it fades into the surface.
  // The line between two leaflets begins like a drop where they part, and runs out toward the root.
  float grown = grownOf(here), notch = kind == SEAM ? smoothstep(0., .15, grown) * (1. - smoothstep(.2, .6, grown)) : 0.;
  float least = kind == FOLD ? finest : kind <= SEAM ? seam * (1. + notch) : lobe;
  float width = kind == OUTLINE ? outline : mix(least, edge, smoothstep(0., .3, gap));
  line = vec4(outward, 1. + between, float(kind) + (kind == SEAM && flush ? 0. : clamp(width, finest, .99)));
}
