// Put the ink on the plate: lines first, then shading. Also draws the debug views.
uniform sampler2D tSeeds, tShares, tTone;
uniform vec2 origin;
uniform float unitsPerPixel, mmPerUnit, pixelsPerMm;
uniform float pitch, finest, white, around;
uniform int show;
out vec4 color;

const int LOOKS = 5;    // to either side along a stroke, to find how wide it can be. With fewer, it flickers beside an edge that runs almost the same way
const float STEP = .12; // mm between looks
const int FAR = 3;      // the same, to find how much it has to cover there
const float STRIDE = .27;
const float LIFE = .02; // mm by which a line may be broader or finer in some places than it was meant to be. On the plates, it is as much for fine lines as for broad ones
const float CLOSER = .7; // how much closer than a pitch strokes may draw together before some of them end, in powers of 2. On bodies they end at once
const float WIDER = .6; // the same for how far they may draw apart before others begin between them, as on a hollow seen from below

bool isGround(vec4 place) { return partOf(place).y >= 1.; }
bool sameLines(vec4 a, vec4 b) { return layOf(a) == layOf(b); }

// Something between 0 and 1 that is different for each line of a set, and always the same for the same one.
float chance(float n) { return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }

// The same for a place on a grid and a line. Worked out in whole numbers, so that it is the same on every graphics card.
float chanceAt(vec2 cell, float line) {
  uvec3 q = uvec3(ivec3(cell, round(256. * line))) * uvec3(1597334677u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334677u;
  return float(n ^ (n >> 16)) / 4294967295.;
}

// Something between -1 and 1 that changes smoothly from place to place, over about 1.
float drift(vec2 at, float line) {
  vec2 cell = floor(at), t = at - cell;
  t *= t * (3. - 2. * t);
  return 2. * mix(mix(chanceAt(cell, line), chanceAt(cell + vec2(1., 0.), line), t.x), mix(chanceAt(cell + vec2(0., 1.), line), chanceAt(cell + 1., line), t.x), t.y) - 1.;
}

// How wide a line is once it has been cut and printed. No two come out quite the same, and each is broader in some places than in others, down to
// specks of ink. So fine lines break up where they fade out, while broad ones hardly change. Neighbours have a little of it in common. In mm.
float cut(float width, vec2 pixel, float line) {
  vec2 mm = (origin / unitsPerPixel + pixel) / pixelsPerMm;
  float off = .8 * drift(mm / 9., 0.) + .8 * drift(mm / 6., line) + drift(mm / 2., line) + drift(mm / .6, line) + .6 * drift(mm / .2, line);
  return width * (1. + .3 * (chance(line + .7) - .5)) + LIFE * off * clamp(2. * width / finest, 0., 1.);
}

float lines(ivec2 p) {
  vec4 seed = texelFetch(tSeeds, p, 0);
  if (seed.w == 0. || length(seed.xy) > 1.5 * seed.z + 2.) return 0.;
  vec2 middle = vec2(p) + .5 + seed.xy;
  float width = pixelsPerMm * cut(2. * seed.z / pixelsPerMm, middle, face(ivec2(middle)).w);
  return clamp(.5 * width - length(seed.xy) + .5, 0., 1.);
}

vec3 average(sampler2D of, vec2 pixel, float mm) {
  vec4 near = textureLod(of, pixel / vec2(textureSize(of, 0)), max(0., log2(mm * pixelsPerMm)));
  return near.xyz / max(near.w, .001);
}

// What the sets of lines should cover near a point, averaged over some mm.
vec3 sharesAt(vec2 pixel, float mm) {
  vec3 all = average(tShares, pixel, mm);
  return vec3(min(all.x, 1.15 * MOST), all.yz);
}

// The same for strokes, averaged along the one that is ruled `at` some mm across a lobe, as far as it goes. Or it would swell and thin
// again for every small shadow, and look like a string of beads. Where a shadow ends in the open, this also brings it to a point.
float strokesAlong(vec2 pixel, vec2 along, float at, vec4 here, float mm, float reach) {
  float sum = 0., count = 0., lobe = partOf(here).x;
  for (int i = -FAR; i <= FAR; i++) {
    vec2 step = reach * STRIDE * pixelsPerMm * along;
    // Keep clear of the end of the line, or what lies beyond it gets mixed in.
    vec4 beyond = place(ivec2(pixel + (float(i) + .5 * sign(float(i))) * step));
    if (i != 0 && !(partOf(beyond).x == lobe && sameLines(beyond, here) && abs(beyond.x * mmPerUnit - at) < .5 * pitch)) continue;
    sum += sharesAt(pixel + float(i) * step, mm).x;
    count++;
  }
  return sum / count;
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

// Strokes that run over the surface, a pitch apart where it is widest and faces the viewer.
float stroke(ivec2 p) {
  // mm on the surface for each mm on paper, across the strokes: how much closer they look than they are ruled.
  vec2 steep = acrossStrokes(p) / unitsPerPixel;
  float crowd = max(length(steep), .01);
  vec2 across = steep / crowd, along = vec2(-across.y, across.x);
  vec4 spot = place(p);
  float at = spot.x * mmPerUnit, lobe = partOf(spot).x;

  vec2 here = vec2(p) + .5;
  float carried = strokesAlong(here, along, at, spot, pitch, 1.);
  if (carried < .05) return 0.; // strokes end before the light, which is bare paper. Closer to it, one would be left over here and there

  // Where strokes draw together, or are too many for a light tone, every second one ends, and the others swell to make up for it.
  float closer = max(0., log2(crowd) - (layOf(spot) == BODY ? 0. : CLOSER)), wider = min(0., log2(crowd) + WIDER);
  float level = max(closer + wider, log2(finest * crowd / (pitch * carried)));
  float spacing = pitch * exp2(floor(level)), ending = smoothstep(.1, .9, fract(level));
  float ink = 0.;
  for (int k = 0; k < 2; k++) { // the nearest that goes on, then the nearest that ends
    float n = 2. * round((at / spacing - float(k)) / 2.) + float(k);
    float off = (at - n * spacing) / crowd; // on paper
    float room = spacing / crowd * (k == 0 ? 1. + ending : 1. - ending);
    if (abs(off) > .5 * max(1.15 * room * MOST, finest) + 1. / pixelsPerMm) continue; // no stroke can be as wide as that
    // Look along the middle of the stroke, so that it narrows and ends cleanly instead of being cut on a slant.
    vec2 middle = here - off * pixelsPerMm * across;
    float share = strokesAlong(middle, along, n * spacing, spot, STEP, mix(.6, 1.5, chance(n))), width = 0.;
    share -= .1 * chance(n + .5) * (1. - smoothstep(.15, .4, share)); // in a light tone that fades away, no two end side by side
    share *= smoothstep(.03, .09, share); // where the tone is as light as that all over, a stray hair here and there would look like a scratch
    for (int i = -LOOKS; i <= LOOKS; i++) {
      vec2 look = middle + float(i) * STEP * pixelsPerMm * along;
      width += min(room * share, widest(ivec2(look), lobe)) / float(2 * LOOKS + 1);
    }
    // Slivers and stubs look like dirt, so a stroke is never much finer than the finest line, nor very short.
    width = cut(width * smoothstep(.2, .6, width / finest), middle, n * spacing);
    if (width <= 0.) continue;
    width *= smoothstep(.9, 1.5, stretch(place(ivec2(middle)).w == spot.w ? middle : here, along, spot));
    // Under a pixel wide, a line covers only that much of it.
    ink = max(ink, min(1., width * pixelsPerMm) * clamp((.5 * width - abs(off)) * pixelsPerMm + .5, 0., 1.));
  }
  return ink;
}

// Straight lines ruled on the paper, `apart` by some mm, whatever lies under them. They give way to outlines that run the same way, and
// run into all others. `set` is the one whose share they carry.
float laid(ivec2 p, vec2 across, float apart, int set) {
  vec2 here = vec2(p) + .5, along = vec2(-across.y, across.x);
  float at = (dot(origin / unitsPerPixel + here, across)) / pixelsPerMm + (isGround(place(p)) ? 0. : chance(face(p).w) * apart);
  float n = round(at / apart), off = at - (n + .14 * (chance(n + 70. * float(set)) - .5)) * apart; // ruled by hand, so never quite evenly
  if (abs(off) > .5 * MOST * apart + 1. / pixelsPerMm) return 0.;
  vec2 middle = here - off * pixelsPerMm * across;
  float lobe = partOf(place(p)).x, sum = 0., count = 0., reach = mix(.08, .4, pow(chance(n + 100. * float(set)), 2.));
  bool under = isGround(place(p));
  for (int i = -FAR; i <= FAR; i++) {
    vec2 look = middle + float(i) * reach * pixelsPerMm * along;
    vec4 there = place(ivec2(look));
    // On ornament, a line that only just fits would look like a scratch.
    bool off = there.w == 0. || (under ? partOf(there).x != lobe : face(ivec2(look)).w != face(p).w);
    if (i != 0 && off && under) continue;
    sum += off ? 0. : sharesAt(look, under ? STEP : 1.2)[set];
    count++;
  }
  float share = sum / count, width = apart * min(under ? share : share * smoothstep(.05, .11, share), MOST);
  vec4 seed = texelFetch(tSeeds, onPlate(ivec2(middle)), 0);
  if (seed.w > 0. && length(seed.xy) - seed.z < pitch * pixelsPerMm) {
    // On the plate, the edge of an outline has steps. So look at several of them, or the line would give way at one and not at the next.
    vec2 way = vec2(0.);
    float room = 0.;
    for (int i = -4; i <= 4; i++) {
      ivec2 look = ivec2(middle + float(i) * along);
      vec2 there = texelFetch(tSeeds, onPlate(look), 0).xy;
      way += abs(vec2(dot(there, across), dot(there, along))) / max(length(there), 1.);
      room += min(width, widest(look, lobe)) / 9.;
    }
    width = mix(room, width, smoothstep(.4, .6, way.y / max(length(way), 1e-3)));
  }
  width = max(0., cut(width * smoothstep(.2, .6, width / finest), middle, n + 1000. * float(set)));
  return min(1., width * pixelsPerMm) * clamp((.5 * width - abs(off)) * pixelsPerMm + .5, 0., 1.);
}

const vec2 UPWARD = vec2(1., 0.), SIDEWAYS = vec2(0., 1.); // what points across upright lines, and across level ones
const vec2 SLANTED = vec2(.6, .8);

float shading(ivec2 p) {
  vec4 spot = place(p);
  bool under = isGround(spot);
  vec3 some = average(tShares, vec2(p) + .5, around); // to save time where there are none
  float ink = 0.;
  if (some.x + some.y > .004) ink = under ? laid(p, UPWARD, 1.2 * pitch, 0) : stroke(p);
  if (some.y > .004 && ink < 1. && (under || layOf(spot) == LEVEL)) ink = max(ink, laid(p, under ? SIDEWAYS : UPWARD, pitch, 1));
  if (texelFetch(tShares, p, 0).z > 0. && ink < 1.) ink = max(ink, laid(p, under || layOf(spot) == LEVEL ? SLANTED : acrossSecond(p), 1.2 * pitch, 2));
  return ink;
}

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
  if (show == 11) return hue(float(layOf(here) + 1)) * step(.4, 2. * abs(fract(here.x * mmPerUnit / pitch) - .5)); // how strokes would run if there were as many everywhere
  if (show == 12) { // how much each set of lines covers
    vec3 share = sharesAt(vec2(p) + .5, STEP) / MOST;
    return (1. - share.x * vec3(0., .8, .8)) * (1. - share.y * vec3(.8, .5, 0.)) * (1. - share.z * vec3(.8, 0., .8));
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
