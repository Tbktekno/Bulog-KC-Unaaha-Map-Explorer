import * as THREE from 'three';

/** Static cargo stays local to its warehouse so picking and cutaway fades still work. */
export function batchStorage(buildings: THREE.Object3D[]) {
  for (const building of buildings) {
    if (!building.userData.floorPlan) continue;
    const batches = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.Material>[]>();
    for (const child of building.children) {
      if (!(child instanceof THREE.Mesh) || !child.userData.staticCargo ||
          !(child.geometry instanceof THREE.BoxGeometry) || Array.isArray(child.material)) continue;
      const key = [child.material.uuid, JSON.stringify(child.geometry.parameters),
        child.castShadow, child.receiveShadow].join(':');
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key)!.push(child);
    }
    for (const items of batches.values()) {
      if (items.length < 2) continue;
      const [source] = items;
      const batch = new THREE.InstancedMesh(source.geometry, source.material, items.length);
      batch.castShadow = source.castShadow;
      batch.receiveShadow = source.receiveShadow;
      batch.userData.zoneId = building.userData.zoneId;
      items.forEach((item, index) => {
        item.updateMatrix();
        batch.setMatrixAt(index, item.matrix);
        building.remove(item);
      });
      building.add(batch);
    }
  }
}
