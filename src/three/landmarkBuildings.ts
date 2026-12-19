import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bake architectural details into one vertex-coloured mesh shared by all copies.
export function buildLandmarkBuilding(office: boolean, signMaterial: THREE.Material) {
  const parts: THREE.BufferGeometry[] = [];
  const navy = 0x123967, blue = 0x1976cb, gold = 0xffab18, cream = 0xfff7e4;
  const glass = 0x42bce2, steel = 0x8597ab;
  function add(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    geo.translate(x, y, z);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    const tint = new THREE.Color(color);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geo.index ? geo.toNonIndexed() : geo);
  }
  function box(color: number, w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) {
    add(new THREE.BoxGeometry(w, h, d).rotateZ(tilt), color, x, y, z);
  }

  box(steel, 1.18, .055, 1, 0, .028, 0);
  if (office) {
    box(cream, .92, .64, .59, 0, .375, -.09);
    for (const y of [.23, .53]) {
      box(navy, .94, .19, .6, 0, y, -.09);
      box(glass, .85, .15, .61, 0, y, -.09);
      for (const x of [-.31, -.16, 0, .16, .31]) box(navy, .02, .17, .62, x, y, -.09);
      for (const x of [-.47, .47]) box(glass, .012, .14, .45, x, y, -.09);
    }
    box(navy, 1.02, .09, .69, 0, .72, -.09);
    box(blue, .95, .015, .62, 0, .77, -.09);
    box(cream, .5, .06, .25, 0, .08, .32);
    box(navy, .23, .23, .04, 0, .22, .23);
    for (const x of [-.19, .19]) box(cream, .047, .27, .047, x, .24, .38);
    box(gold, .53, .045, .24, 0, .37, .32);
    box(cream, .019, .98, .019, .44, .55, .4);
    box(0xe31d35, .28, .085, .015, .30, .98, .4);
    box(0xffffff, .28, .085, .015, .30, .895, .4);
  } else {
    box(cream, .96, .46, .72, 0, .285, -.105);
    const gable = new THREE.Shape();
    gable.moveTo(-.48, 0);
    gable.lineTo(0, .24);
    gable.lineTo(.48, 0);
    add(new THREE.ExtrudeGeometry(gable, {depth: .72, bevelEnabled: false}), cream, 0, .515, -.465);
    for (const side of [-1, 1]) {
      const tilt = -side * Math.atan(.5);
      box(blue, .6, .042, .81, side * .26, .625, -.105, tilt);
      for (const z of [-.4, -.17, .06, .23]) box(0x63b8ed, .59, .015, .024, side * .27, .65, z, tilt);
      box(gold, .02, .07, .72, side * .48, .39, -.105);
      box(navy, .34, .31, .02, side * .21, .215, .26);
      for (let i = 0; i < 4; i++) box(steel, .3, .032, .02, side * .21, .34 - i * .038, .275);
    }
    box(navy, .055, .055, .83, 0, .76, -.105);
    box(gold, .95, .035, .16, 0, .395, .33);
    for (const [x,y] of [[.27,.12],[.41,.12],[.34,.255]]) {
      box(0xca7836, .13, .13, .13, x, y, .37);
      box(0xffcf79, .025, .132, .132, x, y, .37);
    }
  }

  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({vertexColors: true}));
  mesh.castShadow = mesh.receiveShadow = true;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(.42, .105), signMaterial);
  sign.position.set(0, office ? .72 : .49, office ? .26 : .27);
  mesh.add(sign);
  return mesh;
}
