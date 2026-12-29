// Shared by every full-screen pass. The plate is the drawing at high resolution, before it is scaled down to the page.
precision highp float;
precision highp sampler2D;

uniform sampler2D tPlace; // position as seen by the viewer, in neck radii; w = part, or 0 for paper
uniform sampler2D tFace;  // normal as seen by the viewer; w = group

const int CREASE = 1, SEAM = 2, FOLD = 3, EDGE = 4, OUTLINE = 5;

ivec2 onPlate(ivec2 p) { return clamp(p, ivec2(0), textureSize(tPlace, 0) - 1); }
vec4 place(ivec2 p) { return texelFetch(tPlace, onPlate(p), 0); }
vec4 face(ivec2 p) { return texelFetch(tFace, onPlate(p), 0); }
