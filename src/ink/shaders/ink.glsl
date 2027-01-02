// Put the ink on the plate: lines first, then shading. Also draws the debug views.
uniform sampler2D tSeeds, tTone;
uniform vec2 origin;
uniform vec3 toLight;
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
const float EVEN = .05; // how unevenly plain surfaces are ruled, in pitches: hardly at all, or the white between broad lines would vary
const float RIM = .1; // mm that stay light along the edge of a lobe, however dark the shadow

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
float cut(float width, float apart, vec2 pixel, float line) {
  vec2 mm = (origin / unitsPerPixel + pixel) / pixelsPerMm;
  float off = .8 * drift(mm / 9., 0.) + .8 * drift(mm / 6., line) + drift(mm / 2., line) + drift(mm / .6, line) + .6 * drift(mm / .2, line);
  return width + .3 * (chance(line + .7) - .5) * min(width, apart - width) + LIFE * off * clamp(2. * width / finest, 0., 1.);
}

// How much of the paper lines should cover near a point, averaged over some mm.
float toneAt(vec2 pixel, float mm) {
  vec2 near = textureLod(tTone, pixel / vec2(textureSize(tTone, 0)), max(0., log2(mm * pixelsPerMm))).xw;
  return near.x / max(near.y, .001);
}

// In deep shadow, strokes do not give way to an outline but run right up to it, and only a thin rim stays light along the edge of what is in front.
float inDeep(float share) { return smoothstep(.45, .7, share); }

float lines(ivec2 p) {
  vec4 seed = texelFetch(tSeeds, p, 0);
  if (seed.w == 0. || length(seed.xy) > 1.5 * seed.z + 2.) return 0.;
  vec2 middle = vec2(p) + .5 + seed.xy;
  float width = pixelsPerMm * cut(2. * seed.z / pixelsPerMm, 1e3, middle, face(ivec2(middle)).w);
  return clamp(.5 * width - length(seed.xy) + .5, 0., 1.);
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
    sum += toneAt(pixel + float(i) * step, mm);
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
  return (room - 2. * clamp(1.4 * seed.z / pixelsPerMm, finest, white)) * smoothstep(.8 * pitch, 1.1 * pitch, room);
}

// Is there a stroke at p in deep shadow, or does it lie on a rim? The edge of what is in front catches some light, the more so if it faces that.
// A seam or a crease catches it only there. So engravers cut a groove: a dark line, with a light one along it.
float withinRim(ivec2 p, float lobe) {
  vec4 seed = texelFetch(tSeeds, onPlate(p), 0);
  if (seed.w == 0. || (fract(seed.w) == 0. && partOf(place(p + ivec2(seed.xy))).x != lobe)) return 1.;
  float off = length(seed.xy), rim = RIM * pixelsPerMm, facing = smoothstep(-.4, .4, dot(seed.xy, toLight.xy) / max(off * length(toLight.xy), .01));
  rim *= fract(seed.w) > 0. || int(seed.w) == CREASE ? facing : mix(.5, 1., facing);
  if (int(seed.w) == FOLD) { // the same thing lies on both sides, so look which of them is in front
    vec2 past = seed.xy * (1. + max(1., .1 * pixelsPerMm / max(off, .01)));
    rim *= smoothstep(0., .08, place(p).z - place(p + ivec2(round(past))).z);
  }
  return clamp(off - seed.z - rim + .5, 0., 1.);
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
  float ink = 0., rim = withinRim(p, lobe);
  for (int k = 0; k < 2; k++) { // the nearest that goes on, then the nearest that ends
    float n = 2. * round((at / spacing - float(k)) / 2.) + float(k);
    float off = (at - n * spacing) / crowd; // on paper
    float room = spacing / crowd * (k == 0 ? 1. + ending : 1. - ending);
    if (abs(off) > .5 * max(1.15 * MOST * room, finest) + 1. / pixelsPerMm) continue; // no stroke can be as wide as that
    // Look along the middle of the stroke, so that it narrows and ends cleanly instead of being cut on a slant.
    vec2 middle = here - off * pixelsPerMm * across;
    float share = strokesAlong(middle, along, n * spacing, spot, STEP, mix(.6, 1.5, chance(n))), width = 0.;
    share -= .1 * chance(n + .5) * (1. - smoothstep(.15, .4, share)); // in a light tone that fades away, no two end side by side
    share *= smoothstep(.03, .09, share); // where the tone is as light as that all over, a stray hair here and there would look like a scratch
    for (int i = -LOOKS; i <= LOOKS; i++) {
      vec2 look = middle + float(i) * STEP * pixelsPerMm * along;
      width += min(room * share, widest(ivec2(look), lobe)) / float(2 * LOOKS + 1);
    }
    float deep = inDeep(share);
    width = mix(width, room * share, deep);
    // Slivers and stubs look like dirt, so a stroke is never much finer than the finest line, nor very short.
    width = cut(width * smoothstep(.2, .6, width / finest), room, middle, n * spacing);
    if (width <= 0.) continue;
    if (deep < 1.) width *= mix(smoothstep(.9, 1.5, stretch(place(ivec2(middle)).w == spot.w ? middle : here, along, spot)), 1., deep);
    // Under a pixel wide, a line covers only that much of it.
    ink = max(ink, mix(1., rim, deep) * min(1., width * pixelsPerMm) * clamp((.5 * width - abs(off)) * pixelsPerMm + .5, 0., 1.));
  }
  return ink;
}

// Nobody lifts the burin for a sliver of light between two shadows. If a point lies in one, how dark is it on either side?
float acrossSliver(vec2 pixel, vec2 along, float lobe) {
  const float DARK = .6, STEP = .2; // mm
  float sliver = 0., least = 1.;
  for (int way = -1; way <= 1; way += 2) {
    float last = toneAt(pixel, STEP), far = last < DARK ? 1e3 : 0., most = last;
    for (int i = 1; i <= 7; i++) {
      vec2 look = pixel + float(way * i) * STEP * pixelsPerMm * along;
      vec4 there = place(ivec2(look));
      if (there.w == 0. || partOf(there).x != lobe) break;
      float dark = toneAt(look, STEP);
      if (far > 99. && dark >= DARK) far = STEP * (float(i) - (dark - DARK) / (dark - last));
      most = max(most, dark);
      last = dark;
    }
    sliver += far;
    least = min(least, most);
  }
  return least * (1. - smoothstep(1., 1.3, sliver));
}

// How wide is a gap in the ornament through which the ground shows, along its lines, in mm, as far as that matters?
float gapAt(vec2 pixel, vec2 along) {
  float wide = 0.;
  for (int way = -1; way <= 1; way += 2) {
    float reach = 0., step = .2;
    for (int i = 0; i < 9 && reach < 1.; i++) {
      vec4 there = place(ivec2(pixel + float(way) * (reach + step) * pixelsPerMm * along));
      if (there.w > 0. && isGround(there)) reach += step;
      else step *= .5; // it ends before that, so look closer
    }
    wide += reach;
  }
  return wide;
}

// Lines on what is plain. They are ruled from side to side, whatever lies on them: level on the ground behind ornament, so that they never look like
// part of that, and on everything else as its rulings say.
float ruled(ivec2 p) {
  vec4 spot = place(p);
  bool behind = isGround(spot);
  vec2 here = vec2(p) + .5, steep = behind ? vec2(0., 1.) : acrossStrokes(p) / unitsPerPixel;
  float crowd = max(length(steep), .01), lobe = partOf(spot).x, at = behind ? (origin.y / unitsPerPixel + here.y) / pixelsPerMm : spot.x * mmPerUnit;
  vec2 across = steep / crowd, along = vec2(-across.y, across.x);
  float level = max(0., log2(crowd) - CLOSER) + min(0., log2(crowd) + WIDER), spacing = pitch * exp2(floor(level)), ending = smoothstep(.1, .9, fract(level));
  // It is as dark as it should be right here, not at the middle of the line, or a shadow whose edge runs beside that would have steps.
  float share = max(toneAt(here, .06), acrossSliver(here, along, lobe)), ink = 0.;
  // In a gap that is too narrow for them, lines look like the rungs of a ladder. There, a single cut along it makes it dark, or it stays bare.
  if (behind) share = mix(smoothstep(.4, .6, share), share, smoothstep(1.5 * pitch, 2.5 * pitch, gapAt(here, along)));
  for (int k = 0; k < 2; k++) { // the nearest that goes on, then the nearest that ends
    float n = 2. * round((at / spacing - float(k)) / 2.) + float(k);
    float off = (at - (n + EVEN * (chance(n) - .5)) * spacing) / crowd; // on paper
    float room = spacing / crowd * (k == 0 ? 1. + ending : 1. - ending), width = room * share;
    if (abs(off) > .6 * room + 1. / pixelsPerMm) continue;
    vec2 middle = here - off * pixelsPerMm * across;
    // In the light, it gives way to an outline that runs beside it.
    vec4 seed = texelFetch(tSeeds, onPlate(ivec2(middle)), 0);
    if (share < .7 && seed.w > 0. && length(seed.xy) - seed.z < pitch * pixelsPerMm) {
      // On the plate, the edge of an outline has steps. So look at several of them, or the line would give way at one and not at the next.
      vec2 way = vec2(0.);
      float free = 0.;
      for (int i = -4; i <= 4; i++) {
        ivec2 look = ivec2(middle + float(i) * along);
        vec2 there = texelFetch(tSeeds, onPlate(look), 0).xy;
        way += abs(vec2(dot(there, across), dot(there, along))) / max(length(there), 1.);
        free += min(width, widest(look, lobe)) / 9.;
      }
      width = mix(free, width, max(smoothstep(.4, .6, way.y / max(length(way), 1e-3)), smoothstep(.5, .7, share)));
    }
    width = cut(width * smoothstep(.2, .6, width / finest), room, middle, n * spacing);
    if (width > 0.) ink = max(ink, min(1., width * pixelsPerMm) * clamp((.5 * width - abs(off)) * pixelsPerMm + .5, 0., 1.));
  }
  return ink;
}

float shading(ivec2 p) {
  if (toneAt(vec2(p) + .5, around) < .004) return 0.; // to save time where there is none
  return isPlain(p) ? ruled(p) : stroke(p);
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
  return vec3(clamp(.5 + here.z * .25, 0., 1.)); // 9: depth
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (show > 2) { color = vec4(debug(p), 1.); return; }
  float ink = show == 2 ? 0. : lines(p);
  if (show != 1 && place(p).w > 0.) ink = max(ink, shading(p));
  color = vec4(vec3(1. - ink), 1.);
}
