// Tell every point which line reaches it best. Run with ever smaller steps (a jump flood).
uniform sampler2D tSeeds;
uniform int stride;
out vec4 seed;

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float nearest = 1e9;
  seed = vec4(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 step = ivec2(x, y) * stride;
    if (onPlate(p + step) != p + step) continue;
    vec4 there = texelFetch(tSeeds, p + step, 0);
    if (there.w == 0.) continue;
    vec2 way = there.xy + vec2(step);
    float distance = length(way) - there.z;
    if (distance < nearest) {
      nearest = distance;
      seed = vec4(way, there.zw);
    }
  }
}
