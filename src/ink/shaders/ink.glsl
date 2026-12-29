// Put the ink on the plate: lines first, then hatching. Also draws the debug views.
uniform sampler2D tSeeds, tTone;
uniform vec2 origin; // lower left corner of the plate, in neck radii from the foot of the bell on the axis
uniform float unitsPerPixel, mmPerUnit;
uniform float pitch, finest;
uniform int show;
out vec4 color;

vec2 mmAt(vec2 pixel) { return (origin + pixel * unitsPerPixel) * mmPerUnit; }
ivec2 pixelAt(vec2 mm) { return ivec2(floor((mm / mmPerUnit - origin) / unitsPerPixel)); }

float lines(ivec2 p) {
  vec4 seed = texelFetch(tSeeds, p, 0);
  return seed.w == 0. ? 0. : clamp(seed.z - length(seed.xy) + .5, 0., 1.);
}

// Read the tone between pixels. Shadow edges run along the hatch lines, because the light falls at the same angle,
// so a line often lies right on one. Without this it would flicker along its whole length.
float toneAt(vec2 mm) { return texture(tTone, (mm / mmPerUnit - origin) / unitsPerPixel / vec2(textureSize(tTone, 0))).x; }

// How wide a hatch line should be at a point, in mm. 0 outside the group it was drawn for, or where it is too thin to print.
// `crossing` lines only carry the tone that the main ones have no room for.
float strokeAt(vec2 mm, float group, bool crossing) {
  if (face(pixelAt(mm)).w != group) return 0.;
  float tone = toneAt(mm);
  float width = pitch * (crossing ? max(0., 1. - (1. - tone) / .48) : min(tone, .52));
  return width < finest * .6 ? 0. : width;
}

// Ruled lines across `across`. Each point looks along the middle of its own line. That way a line narrows and ends
// cleanly instead of being cut on a slant, and strokes too short to read as hatching can be left out whole.
float ruled(ivec2 p, vec2 across, bool crossing) {
  vec2 mm = mmAt(vec2(p) + .5);
  float off = (fract(dot(mm, across) / pitch) - .5) * pitch;
  vec2 middle = mm - off * across, along = vec2(-across.y, across.x);
  float group = face(p).w;
  float width = strokeAt(middle, group, crossing) / 7., run = 0.;
  if (width == 0.) return 0.;

  const float STEP = .12;
  for (int way = -1; way <= 1; way += 2) {
    for (int k = 1; k <= 8; k++) {
      vec2 there = middle + float(way * k) * STEP * along;
      float wanted = strokeAt(there, group, crossing);
      if (wanted > 0.) {
        run += STEP;
        if (k <= 3) width += wanted / 7.;
        continue;
      }
      // Close in on the end, so that every point of a stroke measures the same length.
      float inside = 0., outside = 1.;
      for (int i = 0; i < 4; i++) {
        float middling = (inside + outside) / 2.;
        if (strokeAt(there - float(way) * (1. - middling) * STEP * along, group, crossing) > 0.) inside = middling;
        else outside = middling;
      }
      run += STEP * inside;
      break;
    }
  }
  return clamp((.5 * max(width, finest) - abs(off)) / (unitsPerPixel * mmPerUnit) + .5, 0., 1.) * smoothstep(.75, .85, run);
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
