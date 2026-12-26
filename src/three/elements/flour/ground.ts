import { Mesh, PlaneGeometry, Vector4, type ShaderMaterial } from 'three';
import type { SharedUniforms } from '../../types';
import { createDustMaterial, FINISH_GLSL, LIGHT_GLSL, OUTPUT_GLSL, type FlourUniforms } from './light';

/** What the flour does to the floor: the shade of the cloud and the film it leaves. */
export class Ground {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  /** x: film of flour, y: shade, z: radius it has reached in metres. */
  readonly state = { value: new Vector4() };

  constructor(shared: SharedUniforms, flour: FlourUniforms) {
    const material = createDustMaterial('flour-ground', shared, flour, { uState: this.state }, /* glsl */ `
      #include <common>
      ${LIGHT_GLSL}
      varying vec2 vAt; varying vec3 vLight; varying float vSpare;
      void main() {
        vSpare = 0.0; vAt = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vLight = skyLight(1.0) + KEY_COLOR * max(0.0, dot(KEY_DIR, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))) + RIM_COLOR * 0.4;
      }`, /* glsl */ `
      #include <common>
      ${OUTPUT_GLSL}
      uniform sampler2D uVeil; uniform vec4 uState; uniform vec3 uShadowColor;
      varying vec2 vAt; varying vec3 vLight;
      void main() {
        float r = length(vAt) / uState.z, angle = atan(vAt.y, vAt.x);
        // Thrown outwards: streaks along the radius, thicker next to the dough.
        float streak = texture2D(uVeil, vec2(angle * 2.38732, r * 0.16)).a, patchy = texture2D(uVeil, vAt * 5.0).a, grain = texture2D(uVeil, vAt.yx * 17.0).a;
        float film = smoothstep(1.0, 0.2, r + 0.45 * (0.5 - streak)) * (0.35 + 0.65 * smoothstep(0.2, 0.75, 0.5 * patchy + 0.5 * grain + 0.3 * (1.0 - r))) * uState.x;
        float shade = exp(-r * r * 2.6) * (0.55 + 0.6 * patchy) * uState.y;
        float a = film + shade * (1.0 - film);
        if (a < 0.003) discard;
        gl_FragColor = vec4(mix(uShadowColor, vLight, film / a), a);
        ${FINISH_GLSL}
      }`);
    this.mesh = new Mesh(new PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), material);
    this.mesh.position.y = 0.0004;
    this.mesh.renderOrder = -2;
    this.mesh.name = 'flour-ground';
  }

  set(film: number, shade: number, radius: number): void {
    this.state.value.set(film, shade, Math.max(radius, 0.01), 0);
    this.mesh.visible = film > 0.005 || shade > 0.005;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
