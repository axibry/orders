// Scale one tile of the plate down to its place on the page. Each point of the page is a plain average of the plate under it.
// Averaging light instead of ink would be truer to a print seen from afar, but thin lines would look uneven on a screen.
precision highp float;
uniform sampler2D tPlate;
uniform int ratio, rim; // pixels of the plate: for each pixel of the page, and around the tile
uniform ivec2 corner;    // where the tile starts on the page
uniform bool inked;
uniform vec3 ink;
out vec4 color;

void main() {
  ivec2 under = (ivec2(gl_FragCoord.xy) - corner) * ratio + rim;
  vec3 sum = vec3(0.);
  for (int y = 0; y < ratio; y++) for (int x = 0; x < ratio; x++) sum += texelFetch(tPlate, under + ivec2(x, y), 0).rgb;
  vec3 mean = sum / float(ratio * ratio);
  color = vec4(inked ? mix(ink, vec3(1.), mean.r) : mean, 1.);
}
