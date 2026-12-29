// Scale the plate down to the page. Each point of the page averages the plate under it, as the eye would.
precision highp float;
uniform sampler2D tPlate;
uniform int ratio;
uniform bool inked;
uniform vec3 paper, ink;
out vec4 color;

vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }

void main() {
  ivec2 corner = ivec2(gl_FragCoord.xy) * ratio;
  vec3 sum = vec3(0.);
  for (int y = 0; y < ratio; y++) for (int x = 0; x < ratio; x++) sum += texelFetch(tPlate, corner + ivec2(x, y), 0).rgb;
  vec3 mean = sum / float(ratio * ratio);
  color = vec4(inked ? pow(mix(toLinear(ink), toLinear(paper), mean.r), vec3(1. / 2.2)) : mean, 1.);
}
