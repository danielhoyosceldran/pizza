// Reference object to check the shared light, scale and shadows.
import { Group, Mesh, MeshPhysicalMaterial, SphereGeometry, type Material } from 'three';
import { createContactShadow } from '../../src/three/shared/contactShadow';
import type { ElementModule } from '../../src/three/types';

export default function createProbe(): ElementModule<'ambient' | 'cold' | 'fire'> {
  const root = new Group();
  const geometry = new SphereGeometry(0.1, 96, 64).scale(1, 0.62, 1).translate(0, 0.06, 0);
  const materials: Material[] = [];
  return {
    id: 'probe', acts: ['ambient', 'cold', 'fire'], root, live: false,
    async init(ctx) {
      [0.9, 0.25].forEach((roughness, i) => {
        const material = new MeshPhysicalMaterial({ color: '#efe0c2', roughness });
        const mesh = new Mesh(geometry, material);
        mesh.position.set(i * 0.24 - 0.12, 0, 0);
        mesh.castShadow = mesh.receiveShadow = true;
        materials.push(material);
        const contact = createContactShadow(ctx.uniforms);
        contact.position.x = mesh.position.x;
        contact.scale.setScalar(0.14);
        materials.push(contact.material);
        root.add(mesh, contact);
      });
    },
    setProgress(progress) { root.rotation.y = progress * Math.PI; },
    resize() {}, setTheme() {}, setQuality() {},
    dispose() { geometry.dispose(); materials.forEach((material) => material.dispose()); },
    framing: (_progress, _act, viewport) => ({ position: [0, 0.2, 1.2], target: [0, 0.05, 0], focal: viewport.portrait ? 60 : 85 }),
    lighting: (_progress, act) => ({ mood: act }),
  };
}
