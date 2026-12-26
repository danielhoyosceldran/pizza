import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { SharedUniforms } from '../types';

/**
 * Soft dark patch where a body touches the floor. One draw call, no texture.
 * Scale the mesh to the footprint: 1 unit = the full width and depth of the body.
 */
export function createContactShadow(uniforms: SharedUniforms): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uShadowColor: uniforms.uShadowColor, uStrength: { value: 0.85 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 uShadowColor; uniform float uStrength; varying vec2 vUv;
      void main() {
        float d = length(vUv) * 1.45;
        float a = 0.62 * exp(-pow(max(d - 0.55, 0.0) * 4.2, 2.0)) + 0.24 * exp(-d * d * 1.6);
        gl_FragColor = vec4(uShadowColor, a * uStrength * smoothstep(1.45, 1.05, d));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(1.45, 1.45).rotateX(-Math.PI / 2), material);
  mesh.position.y = 0.0006;
  mesh.renderOrder = -1;
  return mesh;
}
