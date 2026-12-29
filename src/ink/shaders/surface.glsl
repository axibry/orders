// What is visible at each point: where it is, which way it faces, and which part it belongs to.
precision highp float;
in vec3 vPlace;
in vec3 vNormal;
flat in float vPart;
flat in float vGroup;
layout(location = 0) out vec4 place;
layout(location = 1) out vec4 face;

void main() {
  place = vec4(vPlace, vPart);
  face = vec4(normalize(vNormal), vGroup);
}
