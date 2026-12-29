// Scale the plate down to the page. Each point of the page is a plain average of the plate under it.
// Averaging light instead of ink would be truer to a print seen from afar, but thin lines would look uneven on a screen.
precision highp float;
uniform sampler2D tPlate;
uniform int ratio;
uniform bool inked;
uniform vec3 paper, ink;
out vec4 color;

void main() {
  ivec2 corner = ivec2(gl_FragCoord.xy) * ratio;
  vec3 sum = vec3(0.);
  for (int y = 0; y < ratio; y++) for (int x = 0; x < ratio; x++) sum += texelFetch(tPlate, corner + ivec2(x, y), 0).rgb;
  vec3 mean = sum / float(ratio * ratio);
  color = vec4(inked ? mix(ink, paper, mean.r) : mean, 1.);
}
