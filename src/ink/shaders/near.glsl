// How near the closest surface is, as seen from the light or by the viewer. 0 where there is none.
precision highp float;
in vec3 vPlace;
uniform float far;
out vec4 nearness;

void main() { nearness = vec4(vPlace.z + far); }
