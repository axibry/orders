// Shared by every full-screen pass. The plate is the drawing at high resolution, before it is scaled down to the page.
precision highp float;
precision highp sampler2D;

uniform sampler2D tPlace; // x = how far across the strokes, z = how near, both in neck radii. y = how the strokes are laid, plus how far along them, from 0 to 1. w = part, or 0 for paper
uniform sampler2D tFace;  // normal as seen by the viewer; w = group
uniform sampler2D tParts; // one point for each part: x = lobe, y = how far behind the others it lies, from 0 to 1, z = the first guide of its leaf
uniform sampler2D tGuides; // one row for each guide that strokes run beside: x, y = where it is on paper, z, w = the way to its right
uniform int coreGroups;    // groups up to this number are the neck, the bell and the slab. All others are ornament

const int OWN = 0, LEVEL = 1, UPRIGHT = 2, FACE = 3, BACK = 4, HOLLOW = 5, END = 6, SIDE = 7, BODY = 8; // as in `lays`
const float SLANT = .65; // radians
const int CREASE = 1, SEAM = 2, LOBE = 3, FOLD = 4, EDGE = 5, OUTLINE = 6;

ivec2 onPlate(ivec2 p) { return clamp(p, ivec2(0), textureSize(tPlace, 0) - 1); }
vec4 place(ivec2 p) { return texelFetch(tPlace, onPlate(p), 0); }
vec4 face(ivec2 p) { return texelFetch(tFace, onPlate(p), 0); }
vec4 partOf(vec4 place) {
  int i = int(place.w) - 1, across = textureSize(tParts, 0).x;
  return texelFetch(tParts, ivec2(i % across, i / across), 0);
}
int layOf(vec4 place) { return int(floor(place.y + .01)); }
float grownOf(vec4 place) { return clamp((place.y - float(layOf(place))) / .98, 0., 1.); } // how far from the root to the tip of what grows. 0 on all else

// How much the rulings change from one pixel to the next. They jump where a surface ends, so look both ways and trust
// the smaller change.
float change(ivec2 p, ivec2 step) {
  vec4 here = place(p), next = place(p + step), last = place(p - step);
  float a = next.w == here.w ? next.x - here.x : 1e3, b = last.w == here.w ? here.x - last.x : 1e3;
  return abs(b) < abs(a) ? b : a;
}
vec2 acrossStrokes(ivec2 p) { return vec2(change(p, ivec2(1, 0)), change(p, ivec2(0, 1))); }

// Where strokes would get too broad, a second set crosses them. What points across its lines? On shafts, slabs and walls they are level. On ornament,
// level ones would seem to run on into those of the ground behind. So there they belong to each leaf as the strokes do, and lean further to the side to
// which it leans.
vec2 acrossSecond(ivec2 p) {
  if (face(p).w <= float(coreGroups)) return vec2(0., 1.);
  vec4 here = place(p);
  int guide = int(partOf(here).z) + (layOf(here) == BACK ? 1 : 0);
  vec2 right = normalize(texelFetch(tGuides, ivec2(textureSize(tGuides, 0).x / 2, guide), 0).zw);
  float lean = right.y > .05 ? SLANT : -SLANT;
  return vec2(right.x * cos(lean) - right.y * sin(lean), right.x * sin(lean) + right.y * cos(lean));
}

const float MOST = .44; // share of the paper that one set of lines may cover. Beyond that it looks like a screen, not like strokes of a burin
