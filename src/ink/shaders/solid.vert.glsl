// Vertex shader for the capital itself, seen from the viewer or from the light.
in float part;
in float group;
out vec3 vPlace;
out vec3 vNormal;
flat out float vPart;
flat out float vGroup;

void main() {
  vec4 seen = modelViewMatrix * vec4(position, 1.);
  vPlace = seen.xyz;
  vNormal = normalMatrix * normal;
  vPart = part;
  vGroup = group;
  gl_Position = projectionMatrix * seen;
}
