// How near the light the closest surface is. 0 where there is none.
precision highp float;
in vec3 vPlace;
uniform float far;
out vec4 nearness;

void main() { nearness = vec4(vPlace.z + far); }
