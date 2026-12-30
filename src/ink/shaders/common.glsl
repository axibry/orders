// Shared by every full-screen pass. The plate is the drawing at high resolution, before it is scaled down to the page.
precision highp float;
precision highp sampler2D;

uniform sampler2D tPlace; // x = how far across the shading lines, y = how far along them, z = how near; all in neck radii. w = part, or 0 for paper
                          // Where no other lines may cross them, y is below -99, and says instead which set of lines this is
uniform sampler2D tFace;  // normal as seen by the viewer; w = group
uniform sampler2D tParts; // one point for each part: x = lobe, y = how far behind the others it lies, from 0 to 1, z = the first guide of its leaf

const int CREASE = 1, SEAM = 2, LOBE = 3, FOLD = 4, EDGE = 5, OUTLINE = 6;

ivec2 onPlate(ivec2 p) { return clamp(p, ivec2(0), textureSize(tPlace, 0) - 1); }
vec4 place(ivec2 p) { return texelFetch(tPlace, onPlate(p), 0); }
vec4 face(ivec2 p) { return texelFetch(tFace, onPlate(p), 0); }
vec4 partOf(vec4 place) {
  int i = int(place.w) - 1, across = textureSize(tParts, 0).x;
  return texelFetch(tParts, ivec2(i % across, i / across), 0);
}
