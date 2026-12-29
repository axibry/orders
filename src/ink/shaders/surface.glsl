// What is visible at each point: how near it is, which way it faces, which part it belongs to, and how lines run over it.
precision highp float;
in vec3 vPlace;
in vec3 vNormal;
in vec2 vRuling;
flat in float vPart;
flat in float vGroup;
layout(location = 0) out vec4 place;
layout(location = 1) out vec4 face;

void main() {
  place = vec4(vRuling, vPlace.z, vPart); // x and y are known from the point's place on the plate
  face = vec4(normalize(vNormal), vGroup);
}
