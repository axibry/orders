// Vertex shader for the capital itself, seen from the viewer or from the light.
precision highp sampler2D;
in float part;
in float group;
in vec3 ruling;
out vec3 vPlace;
out vec3 vNormal;
out vec2 vRuling;
flat out float vPart;
flat out float vGroup;

#ifdef RULED
uniform sampler2D tParts, tGuides; // tGuides has a row for each guide, as made in guides.ts
const int OWN = 0, LEVEL = 1, UPRIGHT = 2, FACE = 3, BACK = 4, HOLLOW = 5, END = 6, SIDE = 7, BODY = 8; // as in `lays`

// How far to the right of a guide a point on paper lies, in distances between lines times neck radii.
float beside(vec2 point, int guide) {
  vec4 last = texelFetch(tGuides, ivec2(0, guide), 0);
  vec2 way = point - last.xy;
  float before = dot(way, vec2(-last.w, last.z)), right = dot(way, last.zw);
  float nearest = before < 0. ? right : 1e9; // before its start, and past its end, a guide goes straight on
  for (int k = 1; k < textureSize(tGuides, 0).x; k++) {
    vec4 next = texelFetch(tGuides, ivec2(k, guide), 0);
    way = point - next.xy;
    float beyond = dot(way, vec2(-next.w, next.z)), there = dot(way, next.zw);
    if (before >= 0. && beyond < 0.) {
      vec4 knot = mix(last, next, before / (before - beyond));
      right = dot(point - knot.xy, knot.zw);
      if (abs(right) < abs(nearest)) nearest = right;
    }
    before = beyond;
    right = there;
    last = next;
  }
  return before >= 0. && abs(right) < abs(nearest) ? right : nearest;
}

vec2 ruled(vec2 point) {
  int lay = int(ruling.z), across = textureSize(tParts, 0).x, i = int(part) - 1;
  int first = int(texelFetch(tParts, ivec2(i % across, i / across), 0).z);
  return vec2(lay == OWN || lay == LEVEL || lay == SIDE || lay == BODY ? ruling.x : beside(point, lay == UPRIGHT || lay == END ? 0 : lay == BACK ? first + 1 : first), ruling.z + .98 * clamp(ruling.y, 0., 1.));
}
#endif

void main() {
  vec4 seen = modelViewMatrix * vec4(position, 1.);
  vPlace = seen.xyz;
  vNormal = normalMatrix * normal;
  vPart = part;
  vGroup = group;
#ifdef RULED
  vRuling = ruled(seen.xy);
#endif
  gl_Position = projectionMatrix * seen;
}
