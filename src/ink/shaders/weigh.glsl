// Give each line its weight: heavier toward the lower right, lighter in a crowd.
uniform sampler2D tLines;
uniform float pixelsPerMm;
uniform float weight, thinning, finest;
out vec4 seed; // x, y = way to the line, z = half its width in pixels, w = kind

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 here = texelFetch(tLines, p, 0);
  seed = vec4(0.);
  if (here.z == 0.) return;
  float group = face(p).w;

  // Average along the line, so that its weight changes smoothly.
  vec2 outward = vec2(0.);
  float width = 0., count = 0.;
  for (int y = -6; y <= 6; y++) for (int x = -6; x <= 6; x++) {
    ivec2 q = onPlate(p + ivec2(x, y));
    vec4 there = texelFetch(tLines, q, 0);
    if (there.z == 0. || face(q).w != group || abs(floor(there.w) - floor(here.w)) > 1.) continue;
    outward += there.xy;
    width += fract(there.w);
    count++;
  }
  if (count < 8.) return; // a stray dot, not a line
  width /= count;

  float away = dot(outward, vec2(.7071, -.7071)) / max(length(outward), 1e-4);
  width *= 1. + weight * smoothstep(-1., 1., away) * 1.6 - weight * .5;

  // How many lines run through the half millimetre around this one?
  float level = max(0., log2(.5 * pixelsPerMm));
  float crowd = textureLod(tLines, (vec2(p) + .5) / vec2(textureSize(tLines, 0)), level).z * exp2(level) / .75;
  width *= pow(max(1., crowd), -thinning);

  seed = vec4(0., 0., .5 * max(width, finest) * pixelsPerMm, floor(here.w));
}
