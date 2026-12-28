import * as THREE from 'three';

/**
 * Recursively disposes geometries, materials, and attached textures inside an Object3D subtree.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  const seenGeometries = new Set<THREE.BufferGeometry>();
  const seenMaterials = new Set<THREE.Material>();
  const seenTextures = new Set<THREE.Texture>();

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry && !seenGeometries.has(mesh.geometry)) {
      seenGeometries.add(mesh.geometry);
      mesh.geometry.dispose();
    }

    const material = mesh.material;
    if (!material) return;

    const list = Array.isArray(material) ? material : [material];
    for (const mat of list) {
      if (seenMaterials.has(mat)) continue;
      seenMaterials.add(mat);

      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture && !seenTextures.has(value)) {
          seenTextures.add(value);
          value.dispose();
        }
      }
      mat.dispose();
    }
  });
}
