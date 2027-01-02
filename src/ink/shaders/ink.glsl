// Put the ink on the plate: lines first, then shading. Also draws the debug views.
uniform sampler2D tSeeds, tTone;
uniform float unitsPerPixel, mmPerUnit, pixelsPerMm;
uniform float pitch, finest, white;
uniform int show;
out vec4 color;

float lines(ivec2 p) {
  vec4 seed = texelFetch(tSeeds, p, 0);
  return seed.w == 0. ? 0. : clamp(seed.z - length(seed.xy) + .5, 0., 1.);
}

const int LOOKS = 5;    // to either side along a line, to find how wide it can be. With fewer, it flickers beside an edge that runs almost the same way
const float STEP = .12; // mm between looks
const int FAR = 3;      // the same, to average the tone there
const float STRIDE = .27;
const float CLOSER = 1.; // how much closer than a pitch lines may draw together before some of them end, in powers of 2. On bodies they end at once
const float WIDER = .6; // the same for how far they may draw apart before others begin between them, as on a hollow seen from below
const float ALONE = .5; // up to this tone, lines in one direction carry all of it even where others may cross them
const float MOST = .86; // share of the paper that lines in one direction may cover, so that shadows never clot

// Only flat faces are ever crossed, as on the plates of Stuart and Revett. On all others, lines just swell until little white is left.
bool mayCross(vec4 place) { return place.y > -99.; }
bool onBody(vec4 place) { return place.y < -107.5; } // the last one in `lays`

// Do two places share one set of lines?
bool sameLines(vec4 a, vec4 b) { return mayCross(a) ? mayCross(b) : abs(a.y - b.y) < .5; }

// The tone near a point, averaged over some mm.
float toneAt(vec2 pixel, float mm) {
  vec4 near = textureLod(tTone, pixel / vec2(textureSize(tTone, 0)), max(0., log2(mm * pixelsPerMm)));
  return near.x / max(near.a, .001);
}

// The tone near a point, averaged along the line that is ruled `at` some mm across a lobe, as far as it goes. Or the line would
// swell and thin again for every small shadow, and look like a string of beads.
float toneAlong(vec2 pixel, vec2 along, float at, vec4 here, float mm) {
  float sum = 0., count = 0., lobe = partOf(here).x;
  for (int i = -FAR; i <= FAR; i++) {
    vec2 step = STRIDE * pixelsPerMm * along;
    // Keep clear of the end of the line, or the tone of what lies beyond it gets mixed in.
    vec4 beyond = place(ivec2(pixel + (float(i) + .5 * sign(float(i))) * step));
    if (i != 0 && !(partOf(beyond).x == lobe && sameLines(beyond, here) && abs(beyond.x * mmPerUnit - at) < .5 * pitch)) continue;
    sum += toneAt(pixel + float(i) * step, mm);
    count++;
  }
  return sum / count;
}

// What part of a tone the lines carry, or the lines that cross them.
float share(float tone, bool crossed, bool crossing) {
  float first = crossed ? min(tone, ALONE + .4 * max(0., tone - ALONE)) : tone;
  return crossing ? 1. - (1. - tone) / (1. - first) : first;
}

// How wide a shading line can be whose middle is at p, in mm. It gives way to the outlines and seams of its own lobe, the
// more so the heavier they are, and leaves some white beside them. Under a lobe that stands in front it just goes on.
float widest(ivec2 p, float lobe) {
  vec4 seed = texelFetch(tSeeds, onPlate(p), 0);
  if (seed.w == 0. || (fract(seed.w) == 0. && partOf(place(p + ivec2(seed.xy))).x != lobe)) return 1e3;
  if (partOf(place(p)).x != lobe) return 0.;
  float room = 2. / pixelsPerMm * (length(seed.xy) - seed.z);
  // Between two seams that run close together there is no line at all: they are shading enough.
  return (room - 2. * clamp(1.4 * seed.z / pixelsPerMm, finest, white)) * smoothstep(.4 * pitch, .9 * pitch, room);
}

// How long a shading line is that runs through a point, in pitches, as far as that matters. It ends where its surface does, or at a contour.
float stretch(vec2 pixel, vec2 along, vec4 here) {
  float lobe = partOf(here).x, length = 0.;
  for (int way = -1; way <= 1; way += 2) {
    float reach = 0., step = .25;
    for (int i = 0; i < 9 && reach < 1.5; i++) {
      ivec2 look = ivec2(pixel + float(way) * (reach + step) * pitch * pixelsPerMm * along);
      vec4 there = place(look);
      if (there.w == here.w && sameLines(there, here) && widest(look, lobe) > 0.) reach += step;
      else step *= .5; // it ends before that, so look closer
    }
    length += reach;
  }
  return length;
}

// How much the rulings change from one pixel to the next. They jump where a surface ends, so look both ways and trust
// the smaller change.
vec2 change(ivec2 p, ivec2 step) {
  vec4 here = place(p), next = place(p + step), last = place(p - step);
  vec2 a = next.w == here.w ? next.xy - here.xy : vec2(1e3), b = last.w == here.w ? here.xy - last.xy : vec2(1e3);
  return mix(a, b, lessThan(abs(b), abs(a)));
}

// Lines ruled over the surface, a pitch apart where it is widest and faces the viewer. `way` points across them.
// `crossing` lines are only drawn where a whole area is dark, not in narrow grooves.
float ruled(ivec2 p, vec2 way, bool crossing) {
  // mm on the surface for each mm on paper, across the lines: how much closer they look than they are ruled.
  vec2 steep = vec2(dot(change(p, ivec2(1, 0)), way), dot(change(p, ivec2(0, 1)), way)) / unitsPerPixel;
  float crowd = max(length(steep), .01);
  vec2 across = steep / crowd, along = vec2(-across.y, across.x);
  vec4 spot = place(p);
  float at = dot(spot.xy, way) * mmPerUnit, lobe = partOf(spot).x;
  bool crossed = mayCross(spot);

  vec2 here = vec2(p) + .5;
  float carried = share(crossing ? toneAt(here, pitch) : toneAlong(here, along, at, spot, pitch), crossed, crossing);
  if (carried < .03) return 0.;

  // Where lines draw together, or are too many for a light tone, every second one ends, and the others swell to make up for it.
  float closer = max(0., log2(crowd) - (onBody(spot) ? 0. : CLOSER)), wider = min(0., log2(crowd) + WIDER);
  float level = max(closer + wider, log2(finest * crowd / (pitch * carried)));
  float spacing = pitch * exp2(floor(level)), ending = smoothstep(.1, .9, fract(level));
  float ink = 0.;
  for (int k = 0; k < 2; k++) { // the nearest line that goes on, then the nearest that ends
    float n = 2. * round((at / spacing - float(k)) / 2.) + float(k);
    float off = (at - n * spacing) / crowd; // on paper
    float room = spacing / crowd * (k == 0 ? 1. + ending : 1. - ending);
    if (abs(off) > .5 * max(room * MOST, finest) + 1. / pixelsPerMm) continue; // no line can be as wide as that
    // Look along the middle of the line, so that it narrows and ends cleanly instead of being cut on a slant.
    vec2 middle = here - off * pixelsPerMm * across;
    float tone = crossing ? toneAt(middle, 4. * pitch) : toneAlong(middle, along, n * spacing, spot, STEP), width = 0.;
    for (int i = -LOOKS; i <= LOOKS; i++) {
      vec2 look = middle + float(i) * STEP * pixelsPerMm * along;
      width += min(room * min(MOST, share(tone, crossed, crossing)), widest(ivec2(look), lobe)) / float(2 * LOOKS + 1);
    }
    // Slivers and stubs look like dirt, so a stroke is never much finer than the finest line, nor very short.
    width *= smoothstep(.2, .6, width / finest);
    if (width <= 0.) continue;
    width *= smoothstep(.9, 1.5, stretch(place(ivec2(middle)).w == spot.w ? middle : here, along, spot));
    // Under a pixel wide, a line covers only that much of it.
    ink = max(ink, min(1., width * pixelsPerMm) * clamp((.5 * width - abs(off)) * pixelsPerMm + .5, 0., 1.));
  }
  return ink;
}

float shading(ivec2 p) { return max(ruled(p, vec2(1., 0.), false), mayCross(place(p)) ? ruled(p, vec2(0., 1.), true) : 0.); }

vec3 hue(float n) { return .55 + .45 * cos(6.2832 * (n * .618034 + vec3(0., .33, .67))); }

vec3 debug(ivec2 p) {
  vec4 here = place(p), facing = face(p), seed = texelFetch(tSeeds, p, 0), tone = texelFetch(tTone, p, 0);
  if (show == 10) { // why there is a line
    vec3 why = vec3[](vec3(1.), vec3(.95, .6, 0.), vec3(.1, .65, .2), vec3(.6, .2, .8), vec3(.85, .1, .1), vec3(.1, .3, .9), vec3(0.))[int(seed.w)];
    return mix(here.w == 0. ? vec3(1.) : vec3(.88), why, lines(p));
  }
  if (here.w == 0.) return vec3(1.);
  if (show == 3) return vec3(1. - tone.x);
  if (show == 4) return vec3(1. - .7 * tone.y - .3 * tone.z);
  if (show == 5) return hue(here.w) * (.8 + .2 * facing.z);
  if (show == 6) return hue(partOf(here).x) * (.8 + .2 * facing.z);
  if (show == 7) return hue(facing.w) * (.8 + .2 * facing.z);
  if (show == 8) return facing.xyz * .5 + .5;
  if (show == 11) { // how shading lines would run if there were as many everywhere
    vec2 at = 2. * abs(fract(here.xy * mmPerUnit / pitch) - .5);
    return hue(mayCross(here) ? 1. : -99. - here.y) * step(.4, mayCross(here) ? min(at.x, at.y) : at.x);
  }
  return vec3(clamp(.5 + here.z * .25, 0., 1.)); // 9: depth
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (show > 2) { color = vec4(debug(p), 1.); return; }
  float ink = show == 2 ? 0. : lines(p);
  if (show != 1 && place(p).w > 0.) ink = max(ink, shading(p));
  color = vec4(vec3(1. - ink), 1.);
}
