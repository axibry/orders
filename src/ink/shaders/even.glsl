// Even out the weight of each line along its way. Measured point by point, it flickers where two lines run close together.
// A line ends where it would get much finer than the finest.
uniform sampler2D tSeeds;
uniform float finest, pixelsPerMm;
out vec4 seed;

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  seed = texelFetch(tSeeds, p, 0);
  if (seed.w == 0.) return;
  vec2 sum = vec2(0.);
  float count = 0.;
  for (int y = -6; y <= 6; y++) for (int x = -6; x <= 6; x++) {
    vec4 there = texelFetch(tSeeds, onPlate(p + ivec2(x, y)), 0);
    if (floor(there.w) != floor(seed.w)) continue;
    sum += vec2(there.z, fract(there.w));
    count++;
  }
  seed.zw = vec2(sum.x / count, floor(seed.w) + step(.25 * count, sum.y) * .5);
  if (seed.z < .25 * finest * pixelsPerMm) seed = vec4(0.);
}
