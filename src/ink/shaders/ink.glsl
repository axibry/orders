// Put the ink on the plate: lines first, then hatching. Also draws the debug views.
uniform sampler2D tSeeds, tTone;
uniform vec2 origin; // lower left corner of the plate, in neck radii from the foot of the bell on the axis
uniform float unitsPerPixel, mmPerUnit, pixelsPerMm;
uniform float pitch, finest;
uniform int show;
out vec4 color;

vec2 mmAt(vec2 pixel) { return (origin + pixel * unitsPerPixel) * mmPerUnit; }
ivec2 pixelAt(vec2 mm) { return ivec2(floor((mm / mmPerUnit - origin) / unitsPerPixel)); }

float lines(ivec2 p) {
  vec4 seed = texelFetch(tSeeds, p, 0);
  return seed.w == 0. ? 0. : clamp(seed.z - length(seed.xy) + .5, 0., 1.);
}

const float STEP = .05; // mm between looks along a hatch line
const float MOST = .52; // share of the paper that lines in one direction may cover, so that shadows never clot

// Read the tone averaged over one step, or some looks would fall into a narrow gap that others miss, and break the line
// into dashes. Shadow edges are just as risky: they run along the hatch lines, because the light falls at the same angle.
float toneAt(vec2 mm) {
  return textureLod(tTone, (mm / mmPerUnit - origin) / unitsPerPixel / vec2(textureSize(tTone, 0)), max(0., log2(STEP * pixelsPerMm))).x;
}

// How wide a hatch line should be at a point, in mm. Below 0 outside the group it was drawn for.
// `crossing` lines only carry the tone that the main ones have no room for.
float wanted(vec2 mm, float group, bool crossing) {
  if (face(pixelAt(mm)).w != group) return -1.;
  float tone = toneAt(mm);
  return pitch * min(MOST, crossing ? 1. - (1. - tone) / (1. - MOST) : tone);
}

// Ruled lines across `across`. Each point looks along the middle of its own line. That way a line narrows and ends
// cleanly instead of being cut on a slant, and strokes too short to read as hatching can be left out whole.
float ruled(ivec2 p, vec2 across, bool crossing) {
  vec2 mm = mmAt(vec2(p) + .5);
  float line = floor(dot(mm, across) / pitch);
  float off = dot(mm, across) - (line + .5) * pitch;
  if (abs(off) > .5 * MOST * pitch + 1. / pixelsPerMm) return 0.; // no line is ever that wide
  vec2 middle = mm - off * across, along = vec2(-across.y, across.x);
  float group = face(p).w;
  // A stroke lasts as long as it wants at least this. The limit differs from line to line, as it would by hand,
  // so that hatching does not begin along a ruled edge.
  float least = finest * (crossing ? .5 : mix(.35, .7, fract(sin(line * 12.9898) * 43758.5453)));
  float width = wanted(middle, group, crossing);
  if (width < least) return 0.;

  // Look both ways to learn how long the stroke is, and to average its width.
  const int NEAR = 6;
  float enough = crossing ? 1.4 : .8, run = 0.;
  for (int way = -1; way <= 1; way += 2) {
    bool going = true;
    for (int k = 1; k <= NEAR || (going && run < enough); k++) {
      vec2 there = middle + float(way * k) * STEP * along;
      float next = wanted(there, group, crossing);
      if (k <= NEAR) width += max(next, 0.);
      if (going && next >= least) run += STEP;
      else if (going) {
        // Close in on the end, so that every point of a stroke measures the same length.
        going = false;
        float inside = 0., outside = 1.;
        for (int i = 0; i < 4; i++) {
          float between = (inside + outside) / 2.;
          if (wanted(there - float(way) * (1. - between) * STEP * along, group, crossing) >= least) inside = between;
          else outside = between;
        }
        run += STEP * inside;
      }
    }
  }
  width = max(width / float(2 * NEAR + 1), finest) * smoothstep(enough - .2, enough, run);
  return width < finest * .5 ? 0. : clamp((.5 * max(width, finest) - abs(off)) * pixelsPerMm + .5, 0., 1.);
}

float hatching(ivec2 p) { return max(ruled(p, vec2(.7071, .7071), false), ruled(p, vec2(.7071, -.7071), true)); }

vec3 hue(float n) { return .55 + .45 * cos(6.2832 * (n * .618034 + vec3(0., .33, .67))); }

vec3 debug(ivec2 p) {
  vec4 here = place(p), facing = face(p), seed = texelFetch(tSeeds, p, 0), tone = texelFetch(tTone, p, 0);
  if (show == 9) { // why there is a line
    vec3 why = vec3[](vec3(1.), vec3(.95, .6, 0.), vec3(.1, .65, .2), vec3(.85, .1, .1), vec3(.1, .3, .9), vec3(0.))[int(seed.w)];
    return mix(here.w == 0. ? vec3(1.) : vec3(.88), why, lines(p));
  }
  if (here.w == 0.) return vec3(1.);
  if (show == 3) return vec3(1. - tone.x);
  if (show == 4) return vec3(1. - .7 * tone.y - .3 * tone.z);
  if (show == 5) return hue(here.w) * (.8 + .2 * facing.z);
  if (show == 6) return hue(facing.w) * (.8 + .2 * facing.z);
  if (show == 7) return facing.xyz * .5 + .5;
  return vec3(clamp(.5 + here.z * .35, 0., 1.)); // 8: depth
}

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (show > 2) { color = vec4(debug(p), 1.); return; }
  float ink = show == 2 ? 0. : lines(p);
  if (show != 1 && place(p).w > 0.) ink = max(ink, hatching(p));
  color = vec4(vec3(1. - ink), 1.);
}
