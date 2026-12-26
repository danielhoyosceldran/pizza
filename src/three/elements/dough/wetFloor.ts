import { Mesh, PlaneGeometry, ShaderMaterial, type Texture } from 'three';
import type { SharedUniforms } from '../../types';

export type WetFloor = Mesh<PlaneGeometry, ShaderMaterial>;

/** Film of water under the cut: darker floor, broken edge and a low reflection of the soft box. */
export function createWetFloor(uniforms: SharedUniforms, noise: { value: Texture | null }): WetFloor {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uShadowColor: uniforms.uShadowColor, uNoise: noise, uAmount: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vAt; void main() { vUv = uv * 2.0 - 1.0; vAt = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }',
    fragmentShader: `
      uniform vec3 uShadowColor; uniform sampler2D uNoise; uniform float uAmount; varying vec2 vUv; varying vec3 vAt;
      void main() {
        vec4 a = texture2D(uNoise, vAt.xz / 0.55), b = texture2D(uNoise, vAt.xz / 0.13 + 0.4);
        float pool = 0.86 - length(vUv) + 0.75 * (a.r - 0.5);
        float film = smoothstep(0.0, 0.05, pool);
        // The raised edge of the water catches the light.
        float lip = smoothstep(0.0, 0.05, pool) * (1.0 - smoothstep(0.06, 0.16, pool));
        vec3 n = normalize(vec3((a.rg - 0.5) * 0.10, 1.0).xzy + vec3(b.r - 0.5, 0.0, b.b - 0.5) * 0.05);
        vec3 view = normalize(cameraPosition - vAt);
        vec3 half1 = normalize(view + normalize(vec3(1.0, 0.75, -1.35)));
        float gloss = pow(max(dot(n, half1), 0.0), 90.0) * 0.55;
        float sky = pow(1.0 - max(dot(n, view), 0.0), 5.0) * 0.4;
        float light = clamp(gloss + sky + lip * 0.05, 0.0, 0.8);
        float dark = 0.14;
        float alpha = light + dark * (1.0 - light);
        gl_FragColor = vec4(mix(uShadowColor, vec3(1.0, 0.95, 0.9), light / alpha), alpha * film * uAmount * 0.75);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(0.46, 0.34).rotateX(-Math.PI / 2), material);
  mesh.position.set(0.02, 0.0004, -0.01);
  mesh.renderOrder = -2;
  mesh.name = 'dough-wet-floor';
  return mesh;
}
