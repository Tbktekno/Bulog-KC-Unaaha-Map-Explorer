/**
 * gudang_mowanggu_toroala.ts
 * ---------------------------------------------------------------------------
 * Standalone, zero-external-asset 3D Rice Warehouse Complex module for
 * GD MOWANGGU TOROALA (Wowanggu Toroala).
 * Faithful architectural 3D recreation of the reference diorama matching the
 * exact `Complex3DInstance` contract used by SRG Pemda Konawe:
 * L-shaped royal-blue-roofed warehouse, 5-bay golden paddy drying court,
 * dark hip-roofed security post (Pos Satpam), and front gate with boom barrier
 * — all individually clickable, hover-highlightable, and camera-focusable.
 */
import * as THREE from 'three';
import type {
  Complex3DInstance,
  Complex3DOptions,
  ComplexZoneFocus,
} from './warehouseComplexRegistry';

export type MowangguZoneId =
  | 'warehouse_main'
  | 'drying_court'
  | 'pos_satpam'
  | 'main_gate';

interface AnimatedRollDoor {
  mesh: THREE.Mesh;
  closedY: number;
  openY: number;
  closedScaleY: number;
}

interface TreeInstanceData {
  basePos: THREE.Vector3;
  scale: number;
  phase: number;
  rotY: number;
}

// ============================================================================
// PROCEDURAL TEXTURE GENERATOR (ZERO EXTERNAL ASSETS)
// ============================================================================

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createMowangguTextures(maxAnisotropy: number) {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Royal-Blue Corrugated Metal Warehouse Roof
  const [blueRoofCol, blueRoofCtx] = makeCanvas(512, 512);
  const [blueRoofBump, blueBumpCtx] = makeCanvas(512, 512);
  const roofRibs = 32;
  const rRibW = 512 / roofRibs;
  for (let i = 0; i < roofRibs; i++) {
    const x = i * rRibW;
    const grad = blueRoofCtx.createLinearGradient(x, 0, x + rRibW, 0);
    grad.addColorStop(0, '#2359ad');
    grad.addColorStop(0.28, '#3876d4');
    grad.addColorStop(0.55, '#528fe8');
    grad.addColorStop(0.84, '#2d68c4');
    grad.addColorStop(1, '#1e4e99');
    blueRoofCtx.fillStyle = grad;
    blueRoofCtx.fillRect(x, 0, rRibW + 0.5, 512);

    const bGrad = blueBumpCtx.createLinearGradient(x, 0, x + rRibW, 0);
    bGrad.addColorStop(0, '#404040');
    bGrad.addColorStop(0.3, '#d0d0d0');
    bGrad.addColorStop(0.5, '#ffffff');
    bGrad.addColorStop(0.7, '#d0d0d0');
    bGrad.addColorStop(1, '#404040');
    blueBumpCtx.fillStyle = bGrad;
    blueBumpCtx.fillRect(x, 0, rRibW + 0.5, 512);
  }
  const blueRoofMap = track(finalizeTexture(blueRoofCol, true, aniso, 1, 1));
  const blueRoofBumpMap = track(finalizeTexture(blueRoofBump, false, aniso, 1, 1));

  // 2. Dark Charcoal Hip Roof Tile (Pos Satpam)
  const [slateCol, slateCtx] = makeCanvas(256, 256);
  const [slateBump, slateBumpCtx] = makeCanvas(256, 256);
  slateCtx.fillStyle = '#38404a';
  slateCtx.fillRect(0, 0, 256, 256);
  slateBumpCtx.fillStyle = '#808080';
  slateBumpCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 12; row++) {
    const y = row * (256 / 12);
    const sg = slateCtx.createLinearGradient(0, y, 0, y + 256 / 12);
    sg.addColorStop(0, '#4a5360');
    sg.addColorStop(0.7, '#343b44');
    sg.addColorStop(1, '#232830');
    slateCtx.fillStyle = sg;
    slateCtx.fillRect(0, y, 256, 256 / 12);

    slateBumpCtx.fillStyle = '#d4d4d4';
    slateBumpCtx.fillRect(0, y + 2, 256, 256 / 12 - 4);
    slateBumpCtx.fillStyle = '#363636';
    slateBumpCtx.fillRect(0, y, 256, 3);
  }
  const slateRoofMap = track(finalizeTexture(slateCol, true, aniso, 2, 2));
  const slateRoofBump = track(finalizeTexture(slateBump, false, aniso, 2, 2));

  // 3. Light-Grey Corrugated Wall Cladding
  const [wallCol, wallCtx] = makeCanvas(512, 512);
  const [wallBump, wallBumpCtx] = makeCanvas(512, 512);
  const wRibs = 28;
  const wRibW = 512 / wRibs;
  for (let i = 0; i < wRibs; i++) {
    const x = i * wRibW;
    const grad = wallCtx.createLinearGradient(x, 0, x + wRibW, 0);
    grad.addColorStop(0, '#c8cfd8');
    grad.addColorStop(0.3, '#e2e7ee');
    grad.addColorStop(0.55, '#f1f4f8');
    grad.addColorStop(0.85, '#d2d8e0');
    grad.addColorStop(1, '#bcc4ce');
    wallCtx.fillStyle = grad;
    wallCtx.fillRect(x, 0, wRibW + 0.5, 512);

    const bg = wallBumpCtx.createLinearGradient(x, 0, x + wRibW, 0);
    bg.addColorStop(0, '#505050');
    bg.addColorStop(0.35, '#d4d4d4');
    bg.addColorStop(0.5, '#ffffff');
    bg.addColorStop(0.65, '#d4d4d4');
    bg.addColorStop(1, '#505050');
    wallBumpCtx.fillStyle = bg;
    wallBumpCtx.fillRect(x, 0, wRibW + 0.5, 512);
  }
  const wallCladdingMap = track(finalizeTexture(wallCol, true, aniso, 4, 1));
  const wallCladdingBump = track(finalizeTexture(wallBump, false, aniso, 4, 1));

  // 4. Concrete Driveway & Yard Paving (with subtle tire tracks)
  const [paveCol, paveCtx] = makeCanvas(512, 512);
  const [paveBump, paveBumpCtx] = makeCanvas(512, 512);
  paveCtx.fillStyle = '#cbc8c2';
  paveCtx.fillRect(0, 0, 512, 512);
  paveBumpCtx.fillStyle = '#d6d6d6';
  paveBumpCtx.fillRect(0, 0, 512, 512);
  const randP = seededRandom(319);
  for (let i = 0; i < 11000; i++) {
    const px = randP() * 512;
    const py = randP() * 512;
    const v = 182 + Math.floor(randP() * 34);
    paveCtx.fillStyle = `rgba(${v}, ${v - 2}, ${v - 5}, 0.22)`;
    paveCtx.fillRect(px, py, 1 + randP() * 2.5, 1 + randP() * 2.5);
  }
  paveCtx.strokeStyle = 'rgba(112, 108, 102, 0.25)';
  paveCtx.lineWidth = 2;
  paveBumpCtx.strokeStyle = '#787878';
  paveBumpCtx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    paveCtx.beginPath();
    paveCtx.moveTo(p, 0);
    paveCtx.lineTo(p, 512);
    paveCtx.moveTo(0, p);
    paveCtx.lineTo(512, p);
    paveCtx.stroke();

    paveBumpCtx.beginPath();
    paveBumpCtx.moveTo(p, 0);
    paveBumpCtx.lineTo(p, 512);
    paveBumpCtx.moveTo(0, p);
    paveBumpCtx.lineTo(512, p);
    paveBumpCtx.stroke();
  }
  const concreteYardMap = track(finalizeTexture(paveCol, true, aniso, 5, 6));
  const concreteYardBump = track(finalizeTexture(paveBump, false, aniso, 5, 6));

  // 5. Lush Lawn Grass
  const [lawnCol, lawnCtx] = makeCanvas(512, 512);
  lawnCtx.fillStyle = '#5a842c';
  lawnCtx.fillRect(0, 0, 512, 512);
  const randL = seededRandom(823);
  for (let i = 0; i < 24000; i++) {
    const gx = randL() * 512;
    const gy = randL() * 512;
    const t = randL();
    lawnCtx.fillStyle =
      t < 0.34
        ? 'rgba(118, 162, 52, 0.45)'
        : t < 0.68
          ? 'rgba(72, 112, 34, 0.45)'
          : 'rgba(148, 182, 62, 0.35)';
    lawnCtx.fillRect(gx, gy, 2 + randL() * 3, 2 + randL() * 3);
  }
  const lawnMap = track(finalizeTexture(lawnCol, true, aniso, 6, 6));

  // 6. Golden Sun-Drying Paddy Grain Surface
  const [padCol, padCtx] = makeCanvas(512, 512);
  const [padBump, padBumpCtx] = makeCanvas(512, 512);
  padCtx.fillStyle = '#d9a441';
  padCtx.fillRect(0, 0, 512, 512);
  padBumpCtx.fillStyle = '#909090';
  padBumpCtx.fillRect(0, 0, 512, 512);
  const randG = seededRandom(449);
  // Subtle raked wave furrows
  for (let y = 0; y < 512; y += 10) {
    padCtx.fillStyle = 'rgba(180, 125, 32, 0.24)';
    padCtx.fillRect(0, y, 512, 4);
    padBumpCtx.fillStyle = 'rgba(235, 235, 235, 0.42)';
    padBumpCtx.fillRect(0, y, 512, 4);
  }
  for (let i = 0; i < 16000; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    const tone = randG();
    padCtx.fillStyle =
      tone < 0.35 ? '#ecc25b' : tone < 0.7 ? '#c88e2b' : '#f2d379';
    padCtx.fillRect(x, y, 3, 2);
  }
  const paddyMap = track(finalizeTexture(padCol, true, aniso, 2, 2));
  const paddyBump = track(finalizeTexture(padBump, false, aniso, 2, 2));

  // 7. Yellow-Black Dock Hazard Bumper & Red-White Boom Barrier Stripes
  const [hazCol, hazCtx] = makeCanvas(256, 64);
  hazCtx.fillStyle = '#facc15';
  hazCtx.fillRect(0, 0, 256, 64);
  hazCtx.fillStyle = '#18181b';
  for (let i = -64; i < 320; i += 64) {
    hazCtx.fillRect(i, 0, 32, 64);
  }
  const hazardStripeMap = track(finalizeTexture(hazCol, true, aniso, 4, 1));

  const [boomCol, boomCtx] = makeCanvas(256, 32);
  boomCtx.fillStyle = '#f8fafc';
  boomCtx.fillRect(0, 0, 256, 32);
  boomCtx.fillStyle = '#dc2626';
  for (let i = 0; i < 256; i += 44) {
    boomCtx.fillRect(i, 0, 22, 32);
  }
  const boomStripeMap = track(finalizeTexture(boomCol, true, aniso, 1, 1));

  // 8. Burlap Rice Sack
  const [sackCol, sackCtx] = makeCanvas(128, 128);
  sackCtx.fillStyle = '#e7ddc8';
  sackCtx.fillRect(0, 0, 128, 128);
  sackCtx.strokeStyle = 'rgba(135, 114, 82, 0.25)';
  for (let i = 0; i < 128; i += 4) {
    sackCtx.beginPath();
    sackCtx.moveTo(i, 0);
    sackCtx.lineTo(i, 128);
    sackCtx.moveTo(0, i);
    sackCtx.lineTo(128, i);
    sackCtx.stroke();
  }
  sackCtx.fillStyle = '#1d4ed8';
  sackCtx.fillRect(18, 48, 92, 12);
  const burlapSackMap = track(finalizeTexture(sackCol, true, aniso, 1, 1));

  // 9. Radial Contact Shadow
  const [shadCol, shadCtx] = makeCanvas(256, 256);
  const radGrad = shadCtx.createRadialGradient(128, 128, 14, 128, 128, 126);
  radGrad.addColorStop(0, 'rgba(15, 23, 42, 0.4)');
  radGrad.addColorStop(0.6, 'rgba(15, 23, 42, 0.14)');
  radGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shadCtx.fillStyle = radGrad;
  shadCtx.fillRect(0, 0, 256, 256);
  const radialShadowMap = track(finalizeTexture(shadCol, true, aniso, 1, 1));

  return {
    blueRoofMap,
    blueRoofBumpMap,
    slateRoofMap,
    slateRoofBump,
    wallCladdingMap,
    wallCladdingBump,
    concreteYardMap,
    concreteYardBump,
    lawnMap,
    paddyMap,
    paddyBump,
    hazardStripeMap,
    boomStripeMap,
    burlapSackMap,
    radialShadowMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

// ============================================================================
// PBR MATERIAL LIBRARY
// ============================================================================

function createMowangguMaterials(tex: ReturnType<typeof createMowangguTextures>) {
  const all: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const plinthWhite = reg(
    new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.78, metalness: 0.03 }),
  );
  const concreteCurb = reg(
    new THREE.MeshStandardMaterial({ color: 0xd6dbe2, roughness: 0.82, metalness: 0.04 }),
  );
  const fenceWall = reg(
    new THREE.MeshStandardMaterial({ color: 0xbac2cc, roughness: 0.86, metalness: 0.04 }),
  );
  const concreteDark = reg(
    new THREE.MeshStandardMaterial({ color: 0x5c646e, roughness: 0.84, metalness: 0.06 }),
  );
  const concreteYard = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.concreteYardMap,
      bumpMap: tex.concreteYardBump,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const lawn = reg(
    new THREE.MeshStandardMaterial({ map: tex.lawnMap, roughness: 0.94, metalness: 0.0 }),
  );
  const paddy = reg(
    new THREE.MeshStandardMaterial({
      map: tex.paddyMap,
      bumpMap: tex.paddyBump,
      bumpScale: 0.055,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const blueRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.blueRoofMap,
      bumpMap: tex.blueRoofBumpMap,
      bumpScale: 0.085,
      roughness: 0.32,
      metalness: 0.42,
    }),
  );
  const slateRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.slateRoofMap,
      bumpMap: tex.slateRoofBump,
      bumpScale: 0.06,
      roughness: 0.56,
      metalness: 0.18,
    }),
  );
  const wallCladding = reg(
    new THREE.MeshStandardMaterial({
      map: tex.wallCladdingMap,
      bumpMap: tex.wallCladdingBump,
      bumpScale: 0.05,
      roughness: 0.52,
      metalness: 0.25,
    }),
  );
  const dadoGrey = reg(
    new THREE.MeshStandardMaterial({ color: 0x8b949e, roughness: 0.82, metalness: 0.06 }),
  );
  const wallWhite = reg(
    new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.78, metalness: 0.03 }),
  );
  const rollShutter = reg(
    new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      bumpMap: tex.wallCladdingBump,
      bumpScale: 0.06,
      roughness: 0.42,
      metalness: 0.55,
    }),
  );
  const hazardBumper = reg(
    new THREE.MeshStandardMaterial({ map: tex.hazardStripeMap, roughness: 0.45, metalness: 0.12 }),
  );
  const boomBarMat = reg(
    new THREE.MeshStandardMaterial({ map: tex.boomStripeMap, roughness: 0.35, metalness: 0.25 }),
  );
  const barrierOrange = reg(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.38, metalness: 0.2 }),
  );
  const yellowSafety = reg(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.25 }),
  );
  const windowFrame = reg(
    new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.35, metalness: 0.65 }),
  );
  const windowGlass = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0x1e3042,
      roughness: 0.08,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.9,
      emissive: new THREE.Color(0xffb85c),
      emissiveIntensity: 0.0,
    }),
  );
  const wroughtIron = reg(
    new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.32, metalness: 0.82 }),
  );
  const steelSilver = reg(
    new THREE.MeshStandardMaterial({ color: 0xd1d7e0, roughness: 0.28, metalness: 0.82 }),
  );
  const burlapSack = reg(
    new THREE.MeshStandardMaterial({ map: tex.burlapSackMap, roughness: 0.92, metalness: 0.0 }),
  );
  const blueTarp = reg(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.65, metalness: 0.08 }),
  );
  const woodPallet = reg(
    new THREE.MeshStandardMaterial({ color: 0xd4a156, roughness: 0.82, metalness: 0.0 }),
  );
  const truckCabWhite = reg(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.22 }),
  );
  const truckCargoSilver = reg(
    new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.42, metalness: 0.35 }),
  );
  const tireRubber = reg(
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9, metalness: 0.05 }),
  );
  const tractorGreen = reg(
    new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.45, metalness: 0.3 }),
  );
  const warehouseFloor = reg(
    new THREE.MeshStandardMaterial({ color: 0x525a65, roughness: 0.78, metalness: 0.08 }),
  );
  const treeTrunk = reg(
    new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.92, metalness: 0.0 }),
  );
  const treeCanopy = reg(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.0 }),
  );
  const shrubFoliage = reg(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0 }),
  );
  const lampBulb = reg(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: new THREE.Color(0xffc966),
      emissiveIntensity: 0.14,
      roughness: 0.22,
      metalness: 0.1,
    }),
  );
  const contactShadow = reg(
    new THREE.MeshBasicMaterial({
      map: tex.radialShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.44,
    }),
  );

  return {
    plinthWhite,
    concreteCurb,
    fenceWall,
    concreteDark,
    concreteYard,
    lawn,
    paddy,
    blueRoof,
    slateRoof,
    wallCladding,
    dadoGrey,
    wallWhite,
    rollShutter,
    hazardBumper,
    boomBarMat,
    barrierOrange,
    yellowSafety,
    windowFrame,
    windowGlass,
    wroughtIron,
    steelSilver,
    burlapSack,
    blueTarp,
    woodPallet,
    truckCabWhite,
    truckCargoSilver,
    tireRubber,
    tractorGreen,
    warehouseFloor,
    treeTrunk,
    treeCanopy,
    shrubFoliage,
    lampBulb,
    contactShadow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}

// ============================================================================
// GEOMETRY HELPERS (MITERED L-SHAPED GABLE ROOF & PRISMS)
// ============================================================================

function tagZone(obj: THREE.Object3D, zoneId: MowangguZoneId) {
  obj.userData.zoneId = zoneId;
  obj.traverse((child) => {
    child.userData.zoneId = zoneId;
  });
}

function createGableTriangleX(
  depthZ: number,
  ridgeHeight: number,
  thickness: number,
): THREE.BufferGeometry {
  const hd = depthZ / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hd, 0);
  shape.lineTo(hd, 0);
  shape.lineTo(0, ridgeHeight);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(-thickness / 2, 0, 0);
  return geo;
}

function createGableTriangleZ(
  widthX: number,
  ridgeHeight: number,
  thickness: number,
): THREE.BufferGeometry {
  const hw = widthX / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(0, ridgeHeight);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness / 2);
  return geo;
}

/**
 * Builds one thick mitered roof slope quad from 4 corner points (counter-clockwise
 * looking down from above) with planar rib UVs oriented perpendicular to the ridge.
 */
function createSlopedRoofQuadGeometry(
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  thickness: number,
  ribScaleU: number,
  alongRidgeAxis: 'x' | 'z',
): THREE.BufferGeometry {
  const pts = [p0, p1, p2, p3];
  const topVerts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushTri = (a: number, b: number, c: number) => {
    indices.push(a, b, c);
  };

  // Top face (0..3) & bottom face (4..7) offset downward in Y
  for (let i = 0; i < 4; i++) {
    const [x, y, z] = pts[i];
    topVerts.push(x, y, z);
    uvs.push(
      (alongRidgeAxis === 'x' ? x : z) * ribScaleU,
      (alongRidgeAxis === 'x' ? z : x) * ribScaleU,
    );
  }
  for (let i = 0; i < 4; i++) {
    const [x, y, z] = pts[i];
    topVerts.push(x, y - thickness, z);
    uvs.push(
      (alongRidgeAxis === 'x' ? x : z) * ribScaleU,
      (alongRidgeAxis === 'x' ? z : x) * ribScaleU,
    );
  }

  // Top face (outward +Y for clockwise top-down vertex order)
  pushTri(0, 2, 1);
  pushTri(0, 3, 2);
  // Bottom face (outward -Y)
  pushTri(4, 5, 6);
  pushTri(4, 6, 7);
  // 4 side edges (outward)
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    pushTri(i, n, n + 4);
    pushTri(i, n + 4, i + 4);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(topVerts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// MAIN GD MOWANGGU TOROALA COMPLEX FACTORY
// ============================================================================

export function createMowangguToroala3D(options: Complex3DOptions = {}): Complex3DInstance {
  const {
    maxAnisotropy = 4,
    includeOuterGround = true,
    initialGateOpen = false,
    initialDoorsOpen = false,
    initialPaddyVisible = true,
  } = options;

  const textures = createMowangguTextures(maxAnisotropy);
  const mats = createMowangguMaterials(textures);

  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const extraMaterials: THREE.Material[] = [];
  const trackMat = <T extends THREE.Material>(m: T): T => {
    extraMaterials.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.name = 'KompleksGudangMowangguToroala3D';

  const rollDoors: AnimatedRollDoor[] = [];
  const roofLiftGroups: { group: THREE.Object3D; baseY: number; liftAmount: number }[] = [];
  const paddyMeshes: THREE.Object3D[] = [];
  const nightPointLights: THREE.PointLight[] = [];
  const interactiveTargets: THREE.Object3D[] = [];

  const addShadowMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    cast = true,
    receive = true,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  };

  // ============================================================================
  // 1. ARCHITECTURAL WHITE PLINTH, GREEN LAWNS & CENTRAL CONCRETE DRIVEWAY
  // ============================================================================

  if (includeOuterGround) {
    const outerGround = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(180, 64)),
      trackMat(
        new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.96, metalness: 0.0 }),
      ),
    );
    outerGround.userData.excludeFromFit = true;
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -1.32;
    outerGround.receiveShadow = true;
    group.add(outerGround);
  }

  const plinthShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(70, 86)),
    mats.contactShadow,
  );
  plinthShadow.userData.excludeFromFit = true;
  plinthShadow.rotation.x = -Math.PI / 2;
  plinthShadow.position.set(0, -1.28, 0);
  group.add(plinthShadow);

  const plinthMesh = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(56.0, 1.3, 70.0)),
    mats.plinthWhite,
    false,
    true,
  );
  plinthMesh.position.set(0, -0.65, 0);
  group.add(plinthMesh);

  // Full perimeter green lawn bed inside plinth
  const baseLawn = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(50.2, 0.06, 65.2)),
    mats.lawn,
    false,
    true,
  );
  baseLawn.position.set(0, 0.03, 0.4);
  group.add(baseLawn);

  // Central concrete driveway & yard from Front Gate (z=32.5) to Warehouse North Dock (z=-15)
  const mainDriveYard = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(12.2, 0.08, 49.0)),
    mats.concreteYard,
    false,
    true,
  );
  mainDriveYard.position.set(-0.2, 0.055, 8.2);
  const northDockYard = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(24.0, 0.08, 12.0)),
    mats.concreteYard,
    false,
    true,
  );
  northDockYard.position.set(-4.0, 0.055, -9.8);
  const eastSouthApron = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(14.5, 0.08, 6.4)),
    mats.concreteYard,
    false,
    true,
  );
  eastSouthApron.position.set(13.2, 0.055, 11.4);
  const satpamWalkway = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(8.5, 0.08, 3.2)),
    mats.concreteYard,
    false,
    true,
  );
  satpamWalkway.position.set(9.8, 0.055, 15.6);
  group.add(mainDriveYard, northDockYard, eastSouthApron, satpamWalkway);

  // ============================================================================
  // 2. L-SHAPED ROYAL-BLUE-ROOFED RICE WAREHOUSE (warehouse_main)
  // ============================================================================

  const whGroup = new THREE.Group();
  // North Wing: x: -17.5 .. +7.0 (joins East Wing), z: -28.0 .. -15.0 (depth 13.0m)
  // East Wing:  x: +7.0 .. +20.0 (width 13.0m),  z: -28.0 .. +9.5  (length 37.5m)
  const whH = 5.4;
  const whRidge = 2.6;
  const dadoH = 1.65;
  const upperH = whH - dadoH;
  const wT = 0.28;

  // Interior concrete floor slabs for both L-wings
  const northFloor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(37.2, 0.14, 12.7)),
    mats.warehouseFloor,
    false,
    true,
  );
  northFloor.position.set(1.25, 0.12, -21.5);
  const eastFloor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(12.7, 0.14, 24.5)),
    mats.warehouseFloor,
    false,
    true,
  );
  eastFloor.position.set(13.5, 0.12, -2.75);
  whGroup.add(northFloor, eastFloor);

  // Helper to build dado + corrugated cladding wall runs
  const addWhWall = (cx: number, cz: number, bw: number, bd: number) => {
    const low = addShadowMesh(trackGeo(new THREE.BoxGeometry(bw, dadoH, bd)), mats.dadoGrey);
    low.position.set(cx, 0.12 + dadoH / 2, cz);
    const up = addShadowMesh(trackGeo(new THREE.BoxGeometry(bw, upperH, bd)), mats.wallCladding);
    up.position.set(cx, 0.12 + dadoH + upperH / 2, cz);
    whGroup.add(low, up);
  };

  // Outer L walls: North back wall, East outer wall, West gable end of North wing
  addWhWall(1.25, -28.0 + wT / 2, 37.5, wT); // Full North back wall (-17.5 .. +20.0)
  addWhWall(20.0 - wT / 2, -9.25, wT, 37.5); // Full East outer wall (-28.0 .. +9.5)
  addWhWall(-17.5 + wT / 2, -21.5, wT, 13.0); // West gable end of North wing

  // North Wing South Wall (z = -15.0) with 2 Roll-Up Loading Dock Bays + Pedestrian Door
  const nwFrontZ = -15.0 - wT / 2;
  const nwDoorX = [-4.2, 3.6];
  const nwDoorW = 3.8;
  const nwDoorH = 3.2;

  // Wall piers along North wing South facade (-17.5 .. +7.0)
  for (const [x1, x2] of [
    [-17.5, -6.1],
    [-2.3, 1.7],
    [5.5, 7.0],
  ]) {
    addWhWall((x1 + x2) / 2, nwFrontZ, x2 - x1, wT);
  }
  // Lintels & roll-up shutters + slanted blue canopies for the 2 North-wing dock bays
  for (const dx of nwDoorX) {
    const lintelH = whH - (1.05 + nwDoorH);
    const lintel = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(nwDoorW, lintelH, wT)),
      mats.wallCladding,
    );
    lintel.position.set(dx, 0.12 + 1.05 + nwDoorH + lintelH / 2, nwFrontZ);
    const sill = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(nwDoorW, 1.05, wT)),
      mats.dadoGrey,
    );
    sill.position.set(dx, 0.12 + 0.525, nwFrontZ);
    whGroup.add(lintel, sill);

    const door = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(nwDoorW - 0.12, nwDoorH, 0.14)),
      mats.rollShutter,
    );
    door.position.set(dx, 1.15 + nwDoorH / 2, nwFrontZ + 0.04);
    whGroup.add(door);
    rollDoors.push({
      mesh: door,
      closedY: 1.15 + nwDoorH / 2,
      openY: 1.15 + nwDoorH - 0.15,
      closedScaleY: 1,
    });

    const canopy = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(nwDoorW + 0.6, 0.14, 1.5)),
      mats.blueRoof,
    );
    canopy.position.set(dx, 4.65, nwFrontZ + 0.78);
    canopy.rotation.x = 0.18;
    whGroup.add(canopy);
  }

  // Pedestrian steel door on right pier of North-wing front (x=6.15)
  const nwPedDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.85, 2.0, 0.12)),
    mats.rollShutter,
  );
  nwPedDoor.position.set(6.2, 1.9, nwFrontZ + 0.08);
  whGroup.add(nwPedDoor);

  // Elevated Concrete Loading Dock along North Wing Front + Hazard Bumper + Steps
  const nwDock = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(16.6, 0.92, 2.5)),
    mats.concreteDark,
  );
  nwDock.position.set(-1.3, 0.5, -13.75);
  const nwDockHaz = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(16.6, 0.24, 0.12)),
    mats.hazardBumper,
  );
  nwDockHaz.position.set(-1.3, 0.84, -12.48);
  whGroup.add(nwDock, nwDockHaz);
  for (let st = 0; st < 4; st++) {
    const step = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(1.1, 0.22, 0.34)),
      mats.concreteCurb,
    );
    step.position.set(-0.2, 0.15 + st * 0.2, -11.4 - st * 0.32);
    whGroup.add(step);
  }

  // Lower stepped concrete platform on left side of North Wing + Rice Sacks + Blue Tarp + Tractor
  const nwLeftPlat = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(8.0, 0.55, 2.4)),
    mats.concreteCurb,
  );
  nwLeftPlat.position.set(-13.4, 0.32, -13.8);
  whGroup.add(nwLeftPlat);

  const stagePallet = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.2, 0.14, 1.8)),
    mats.woodPallet,
  );
  stagePallet.position.set(-13.8, 0.14, -10.8);
  whGroup.add(stagePallet);
  for (let s = 0; s < 6; s++) {
    const sack = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.95, 0.28, 0.65)),
      mats.burlapSack,
    );
    sack.position.set(
      -14.2 + (s % 2) * 0.92,
      0.34 + Math.floor(s / 2) * 0.28,
      -10.8 + (s % 2 === 0 ? -0.22 : 0.22),
    );
    sack.userData.staticCargo = true;
    whGroup.add(sack);
  }
  const tarpBlock = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.0, 0.85, 1.7)),
    mats.blueTarp,
  );
  tarpBlock.position.set(-11.3, 0.48, -10.8);
  whGroup.add(tarpBlock);

  // Small Green Utility Tractor parked near NW corner of Drying Court
  const tractor = new THREE.Group();
  tractor.position.set(-14.2, 0.1, -8.5);
  tractor.rotation.y = 0.25;
  const trBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(1.1, 0.75, 1.7)), mats.tractorGreen);
  trBody.position.y = 0.62;
  const trCanopy = addShadowMesh(trackGeo(new THREE.BoxGeometry(1.05, 0.08, 1.2)), mats.windowFrame);
  trCanopy.position.set(0, 1.55, -0.15);
  for (const [wx, wz, r] of [
    [-0.6, -0.5, 0.36],
    [0.6, -0.5, 0.36],
    [-0.55, 0.58, 0.24],
    [0.55, 0.58, 0.24],
  ]) {
    const wheel = addShadowMesh(
      trackGeo(new THREE.CylinderGeometry(r, r, 0.22, 14)),
      mats.tireRubber,
    );
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, r, wz);
    tractor.add(wheel);
  }
  tractor.add(trBody, trCanopy);
  whGroup.add(tractor);

  // East Wing West Wall (x = +7.0, facing courtyard z: -15.0 .. +9.5) with side dock bay
  const ewWestX = 7.0 + wT / 2;
  for (const [z1, z2] of [
    [-15.0, -7.2],
    [-3.2, 9.5],
  ]) {
    addWhWall(ewWestX, (z1 + z2) / 2, wT, z2 - z1);
  }
  const ewSideLintel = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wT, whH - 4.0, 4.0)),
    mats.wallCladding,
  );
  ewSideLintel.position.set(ewWestX, 0.12 + 4.0 + (whH - 4.0) / 2, -5.2);
  const ewSideSill = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wT, 1.0, 4.0)),
    mats.dadoGrey,
  );
  ewSideSill.position.set(ewWestX, 0.62, -5.2);
  const ewSideDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.14, 3.0, 3.85)),
    mats.rollShutter,
  );
  ewSideDoor.position.set(ewWestX - 0.04, 1.12 + 1.5, -5.2);
  rollDoors.push({
    mesh: ewSideDoor,
    closedY: 1.12 + 1.5,
    openY: 1.12 + 3.0 - 0.15,
    closedScaleY: 1,
  });
  const ewSideCanopy = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.6, 0.14, 4.6)),
    mats.blueRoof,
  );
  ewSideCanopy.position.set(ewWestX - 0.8, 4.5, -5.2);
  ewSideCanopy.rotation.z = 0.18;
  const ewSideDock = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.7, 0.85, 6.2)),
    mats.concreteDark,
  );
  ewSideDock.position.set(6.15, 0.48, -5.2);
  const ewSideHaz = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.12, 0.24, 6.22)),
    mats.hazardBumper,
  );
  ewSideHaz.position.set(5.28, 0.78, -5.2);
  whGroup.add(ewSideLintel, ewSideSill, ewSideDoor, ewSideCanopy, ewSideDock, ewSideHaz);

  // East Wing South Gable Wall (z = +9.5) with wide Roll-Up Door & Blue Canopy
  const ewSouthZ = 9.5 - wT / 2;
  const ewDoorW = 5.4;
  const ewDoorH = 3.6;
  for (const [x1, x2] of [
    [7.0, 10.8],
    [16.2, 20.0],
  ]) {
    addWhWall((x1 + x2) / 2, ewSouthZ, x2 - x1, wT);
  }
  const ewSouthLintel = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ewDoorW, whH - ewDoorH, wT)),
    mats.wallCladding,
  );
  ewSouthLintel.position.set(13.5, 0.12 + ewDoorH + (whH - ewDoorH) / 2, ewSouthZ);
  const ewSouthDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ewDoorW - 0.1, ewDoorH, 0.14)),
    mats.rollShutter,
  );
  ewSouthDoor.position.set(13.5, 0.12 + ewDoorH / 2, ewSouthZ + 0.04);
  rollDoors.push({
    mesh: ewSouthDoor,
    closedY: 0.12 + ewDoorH / 2,
    openY: 0.12 + ewDoorH - 0.15,
    closedScaleY: 1,
  });
  const ewSouthCanopy = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ewDoorW + 0.8, 0.14, 1.7)),
    mats.blueRoof,
  );
  ewSouthCanopy.position.set(13.5, 4.1, ewSouthZ + 0.88);
  ewSouthCanopy.rotation.x = 0.18;
  whGroup.add(ewSouthLintel, ewSouthDoor, ewSouthCanopy);

  // Yellow-black safety bollards flanking the South gable door
  for (const bx of [7.5, 10.4, 16.6, 19.5]) {
    const bol = addShadowMesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.85, 10)),
      mats.hazardBumper,
    );
    bol.position.set(bx, 0.5, ewSouthZ + 0.52);
    whGroup.add(bol);
  }

  // Wall Sconces on North-wing front & East-wing South gable
  const addWallSconce = (sx: number, sy: number, sz: number) => {
    const housing = addShadowMesh(
      trackGeo(new THREE.SphereGeometry(0.18, 10, 8)),
      mats.windowFrame,
    );
    housing.position.set(sx, sy, sz);
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.13, 10, 8)), mats.lampBulb);
    bulb.position.set(sx, sy - 0.08, sz);
    whGroup.add(housing, bulb);
  };
  for (const [sx, sy, sz] of [
    [-12.2, 4.8, -14.7],
    [-4.2, 4.9, -14.7],
    [3.6, 4.9, -14.7],
    [9.0, 4.8, 9.75],
    [18.0, 4.8, 9.75],
  ]) {
    addWallSconce(sx, sy, sz);
  }

  // White Box Truck backed up to the right North-wing loading bay (matches reference image)
  const truck = new THREE.Group();
  truck.position.set(4.1, 0.09, -9.2);
  const tBox = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.1, 2.1, 4.0)),
    mats.truckCargoSilver,
  );
  tBox.position.set(0, 1.55, -0.7);
  const tCab = addShadowMesh(trackGeo(new THREE.BoxGeometry(2.0, 1.7, 1.65)), mats.truckCabWhite);
  tCab.position.set(0, 1.25, 2.2);
  const tWind = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.75, 0.7, 0.08)),
    mats.windowGlass,
  );
  tWind.position.set(0, 1.55, 3.04);
  for (const [wx, wz] of [
    [-0.95, -1.7],
    [0.95, -1.7],
    [-0.95, 2.15],
    [0.95, 2.15],
  ]) {
    const wheel = addShadowMesh(
      trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 14)),
      mats.tireRubber,
    );
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.42, wz);
    truck.add(wheel);
  }
  truck.add(tBox, tCab, tWind);
  whGroup.add(truck);

  // Interior Stacked Rice Sacks inside both L-wings (inspectable when roof lifts)
  const sackGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.34, 0.64));
  const palGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.14, 2.2));
  const addInteriorStack = (px: number, pz: number) => {
    const pallet = addShadowMesh(palGeo, mats.woodPallet);
    pallet.position.set(px, 0.26, pz);
    pallet.userData.staticCargo = true;
    whGroup.add(pallet);
    for (let layer = 0; layer < 4; layer++) {
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          const sack = addShadowMesh(sackGeo, mats.burlapSack);
          sack.position.set(px + sx * 0.56, 0.5 + layer * 0.34, pz + sz * 0.44);
          sack.userData.staticCargo = true;
          whGroup.add(sack);
        }
      }
    }
  };
  for (const px of [-13.0, -6.5, 0.0, 7.0]) {
    addInteriorStack(px, -21.5);
  }
  for (const pz of [-13.5, -6.5, 0.5, 5.8]) {
    addInteriorStack(13.5, pz);
  }

  // Liftable Mitered L-Shaped Royal-Blue Gable Roof
  const whRoofGroup = new THREE.Group();
  const baseRoofY = 0.12 + whH;
  whRoofGroup.position.set(0, baseRoofY, 0);

  // Two gable end triangle walls (West end of North wing & South end of East wing)
  const westGable = addShadowMesh(
    trackGeo(createGableTriangleX(13.0, whRidge, 0.26)),
    mats.wallCladding,
  );
  westGable.position.set(-17.5 + 0.13, 0, -21.5);
  const southGable = addShadowMesh(
    trackGeo(createGableTriangleZ(13.0, whRidge, 0.26)),
    mats.wallCladding,
  );
  southGable.position.set(13.5, 0, 9.5 - 0.13);
  whRoofGroup.add(westGable, southGable);

  // 4 watertight mitered blue corrugated roof slopes meeting cleanly at apex (13.5, whRidge, -21.5)
  const ov = 0.6;
  const rSlope = whRidge / 6.5;
  const eaveY = -ov * rSlope + 0.12;
  const ridgeY = whRidge + 0.12;
  const ribScale = 0.16;

  const northSlopeGeo = trackGeo(
    createSlopedRoofQuadGeometry(
      [-17.5 - ov, eaveY, -28.0 - ov],
      [20.0 + ov, eaveY, -28.0 - ov],
      [13.5, ridgeY, -21.5],
      [-17.5 - ov, ridgeY, -21.5],
      0.16,
      ribScale,
      'x',
    ),
  );
  const northFrontSlopeGeo = trackGeo(
    createSlopedRoofQuadGeometry(
      [-17.5 - ov, ridgeY, -21.5],
      [13.5, ridgeY, -21.5],
      [7.0 - ov, eaveY, -15.0 + ov],
      [-17.5 - ov, eaveY, -15.0 + ov],
      0.16,
      ribScale,
      'x',
    ),
  );
  const eastOuterSlopeGeo = trackGeo(
    createSlopedRoofQuadGeometry(
      [13.5, ridgeY, -21.5],
      [20.0 + ov, eaveY, -28.0 - ov],
      [20.0 + ov, eaveY, 9.5 + ov],
      [13.5, ridgeY, 9.5 + ov],
      0.16,
      ribScale,
      'z',
    ),
  );
  const eastInnerSlopeGeo = trackGeo(
    createSlopedRoofQuadGeometry(
      [7.0 - ov, eaveY, -15.0 + ov],
      [13.5, ridgeY, -21.5],
      [13.5, ridgeY, 9.5 + ov],
      [7.0 - ov, eaveY, 9.5 + ov],
      0.16,
      ribScale,
      'z',
    ),
  );
  whRoofGroup.add(
    addShadowMesh(northSlopeGeo, mats.blueRoof),
    addShadowMesh(northFrontSlopeGeo, mats.blueRoof),
    addShadowMesh(eastOuterSlopeGeo, mats.blueRoof),
    addShadowMesh(eastInnerSlopeGeo, mats.blueRoof),
  );

  // Ridge flashing beams along both ridges
  const ridgeX = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(31.6, 0.14, 0.36)),
    mats.blueRoof,
  );
  ridgeX.position.set(-2.3, ridgeY + 0.04, -21.5);
  const ridgeZ = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.36, 0.14, 31.6)),
    mats.blueRoof,
  );
  ridgeZ.position.set(13.5, ridgeY + 0.04, -5.7);
  whRoofGroup.add(ridgeX, ridgeZ);

  whRoofGroup.userData.isRoof = true;
  whGroup.add(whRoofGroup);
  roofLiftGroups.push({ group: whRoofGroup, baseY: baseRoofY, liftAmount: 6.2 });

  const whLightN = new THREE.PointLight(0xffd28e, 0, 28, 1.4);
  whLightN.position.set(-2.0, 4.6, -18.0);
  const whLightE = new THREE.PointLight(0xffd28e, 0, 28, 1.4);
  whLightE.position.set(13.5, 4.6, -2.0);
  whGroup.add(whLightN, whLightE);
  nightPointLights.push(whLightN, whLightE);

  whGroup.userData.floorY = .2;
  whGroup.userData.floorPlan = [[1.25, -21.5, 37.5, 13], [13.5, -2.75, 13, 24.5]];
  tagZone(whGroup, 'warehouse_main');
  interactiveTargets.push(whGroup);
  group.add(whGroup);

  // ============================================================================
  // 3. 5-BAY GOLDEN PADDY DRYING COURT / LANTAI JEMUR (drying_court)
  // ============================================================================

  const dryingGroup = new THREE.Group();
  const dcX = -14.2;
  const dcZ = 7.6;
  const dcW = 13.0;
  const dcD = 30.0;

  const dcSlab = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(dcW, 0.18, dcD)),
    mats.concreteYard,
    false,
    true,
  );
  dcSlab.position.set(dcX, 0.11, dcZ);
  dryingGroup.add(dcSlab);

  // Low concrete perimeter retaining curbs around drying court
  const dcCurbH = 0.42;
  const dcWestCurb = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.28, dcCurbH, dcD + 0.28)),
    mats.concreteCurb,
  );
  dcWestCurb.position.set(dcX - dcW / 2 - 0.1, dcCurbH / 2 + 0.04, dcZ);
  const dcEastCurb = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.28, dcCurbH, dcD + 0.28)),
    mats.concreteCurb,
  );
  dcEastCurb.position.set(dcX + dcW / 2 + 0.1, dcCurbH / 2 + 0.04, dcZ);
  const dcNorthCurb = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(dcW + 0.4, dcCurbH, 0.28)),
    mats.concreteCurb,
  );
  dcNorthCurb.position.set(dcX, dcCurbH / 2 + 0.04, dcZ - dcD / 2 - 0.1);
  const dcSouthCurb = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(dcW + 0.4, dcCurbH, 0.28)),
    mats.concreteCurb,
  );
  dcSouthCurb.position.set(dcX, dcCurbH / 2 + 0.04, dcZ + dcD / 2 + 0.1);
  dryingGroup.add(dcWestCurb, dcEastCurb, dcNorthCurb, dcSouthCurb);

  // 5 Golden Paddy Mounds inside the 5 rectangular drying bays (toggleable via setPaddyVisible)
  const bayCount = 5;
  const baySpacing = dcD / bayCount;
  const paddyGeo = trackGeo(new THREE.BoxGeometry(dcW - 1.3, 0.08, baySpacing - 1.15));
  for (let b = 0; b < bayCount; b++) {
    const bz = dcZ - dcD / 2 + (b + 0.5) * baySpacing;
    const paddyLayer = addShadowMesh(paddyGeo, mats.paddy, false, true);
    paddyLayer.position.set(dcX, 0.22, bz);
    paddyLayer.visible = initialPaddyVisible;
    paddyMeshes.push(paddyLayer);
    dryingGroup.add(paddyLayer);

    // Subtle concrete joint divider between bays
    if (b > 0) {
      const joint = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(dcW, 0.04, 0.14)),
        mats.concreteDark,
        false,
        true,
      );
      joint.position.set(dcX, 0.2, dcZ - dcD / 2 + b * baySpacing);
      dryingGroup.add(joint);
    }
  }

  // Wooden grain rake detail resting on bay 4
  const rake = new THREE.Group();
  rake.position.set(dcX + 3.2, 0.27, dcZ + 6.5);
  rake.rotation.y = 0.2;
  const rakeHandle = addShadowMesh(
    trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 8)),
    mats.woodPallet,
  );
  rakeHandle.rotation.z = Math.PI / 2;
  const rakeHead = addShadowMesh(trackGeo(new THREE.BoxGeometry(0.16, 0.12, 1.3)), mats.woodPallet);
  rakeHead.position.set(-1.2, 0, 0);
  rake.add(rakeHandle, rakeHead);
  paddyMeshes.push(rake);
  rake.visible = initialPaddyVisible;
  dryingGroup.add(rake);

  tagZone(dryingGroup, 'drying_court');
  interactiveTargets.push(dryingGroup);
  group.add(dryingGroup);

  // ============================================================================
  // 4. POS SATPAM WITH DARK CHARCOAL HIP ROOF (pos_satpam)
  // ============================================================================

  const satpamGroup = new THREE.Group();
  const spX = 11.2;
  const spZ = 20.6;
  const spW = 4.2;
  const spD = 3.8;
  const spH = 2.75;

  const spPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW + 0.5, 0.22, spD + 0.5)),
    mats.concreteCurb,
  );
  spPlinth.position.set(spX, 0.14, spZ);
  const spBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(spW, spH, spD)), mats.wallWhite);
  spBody.position.set(spX, 0.25 + spH / 2, spZ);
  // Front South observation window (3-panel)
  const spWinFrame = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.3, 1.25, 0.12)),
    mats.windowFrame,
  );
  spWinFrame.position.set(spX, 1.65, spZ + spD / 2 + 0.04);
  const spWinGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.1, 1.05, 0.14)),
    mats.windowGlass,
  );
  spWinGlass.position.set(spX, 1.65, spZ + spD / 2 + 0.05);
  // Left West entrance glass door facing driveway
  const spDoorFrame = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.12, 2.05, 1.1)),
    mats.windowFrame,
  );
  spDoorFrame.position.set(spX - spW / 2 - 0.04, 1.28, spZ + 0.65);
  const spDoorGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 1.8, 0.88)),
    mats.windowGlass,
  );
  spDoorGlass.position.set(spX - spW / 2 - 0.05, 1.28, spZ + 0.65);
  const spStep = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.85, 0.14, 1.4)),
    mats.concreteCurb,
  );
  spStep.position.set(spX - spW / 2 - 0.55, 0.11, spZ + 0.65);
  satpamGroup.add(spPlinth, spBody, spWinFrame, spWinGlass, spDoorFrame, spDoorGlass, spStep);

  // Liftable Dark Slate Hip/Pyramid Roof with White Fascia
  const spRoofGroup = new THREE.Group();
  spRoofGroup.position.set(spX, 0.25 + spH, spZ);
  const spFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW + 0.9, 0.16, spD + 0.9)),
    mats.wallWhite,
  );
  spFascia.position.y = 0.08;
  const spHipGeo = trackGeo(new THREE.ConeGeometry(Math.hypot(spW + 0.9, spD + 0.9) * 0.5, 1.35, 4));
  spHipGeo.rotateY(Math.PI / 4);
  const spHipRoof = addShadowMesh(spHipGeo, mats.slateRoof);
  spHipRoof.position.y = 0.16 + 1.35 / 2;
  spRoofGroup.add(spFascia, spHipRoof);
  satpamGroup.add(spRoofGroup);
  roofLiftGroups.push({ group: spRoofGroup, baseY: 0.25 + spH, liftAmount: 3.2 });

  const spLight = new THREE.PointLight(0xffcb7d, 0, 11, 1.8);
  spLight.position.set(spX - 1.2, 2.3, spZ + 1.4);
  satpamGroup.add(spLight);
  nightPointLights.push(spLight);

  tagZone(satpamGroup, 'pos_satpam');
  interactiveTargets.push(satpamGroup);
  group.add(satpamGroup);

  // ============================================================================
  // 5. PERIMETER HALF-WALL WITH IRON RAILING & FRONT GATE + BOOM BARRIER
  // ============================================================================

  const fenceGroup = new THREE.Group();
  const baseWallH = 0.95;
  const railTopY = 1.9;
  const addRailedFence = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const lowWall = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.28, baseWallH, len)),
      mats.fenceWall,
    );
    lowWall.position.set((x1 + x2) / 2, baseWallH / 2, (z1 + z2) / 2);
    lowWall.rotation.y = angle;

    const topRail = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.07, len)),
      mats.wroughtIron,
    );
    topRail.position.set((x1 + x2) / 2, railTopY, (z1 + z2) / 2);
    topRail.rotation.y = angle;

    const midRail = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.07, 0.06, len)),
      mats.wroughtIron,
    );
    midRail.position.set((x1 + x2) / 2, baseWallH + 0.14, (z1 + z2) / 2);
    midRail.rotation.y = angle;
    fenceGroup.add(lowWall, topRail, midRail);

    // Pillars along run
    const spans = Math.max(2, Math.round(len / 5.5));
    const postGeo = trackGeo(new THREE.BoxGeometry(0.42, railTopY + 0.15, 0.42));
    const capLampGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.12, 0.2));
    for (let i = 0; i <= spans; i++) {
      const t = i / spans;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const post = addShadowMesh(postGeo, mats.concreteCurb);
      post.position.set(px, (railTopY + 0.15) / 2, pz);
      const lamp = new THREE.Mesh(capLampGeo, mats.lampBulb);
      lamp.position.set(px, railTopY + 0.2, pz);
      fenceGroup.add(post, lamp);
    }

    // Vertical pickets
    const pickets = Math.max(6, Math.round(len * 2.2));
    const pGeo = trackGeo(new THREE.BoxGeometry(0.035, railTopY - baseWallH, 0.035));
    for (let i = 1; i < pickets; i++) {
      const t = i / pickets;
      const p = addShadowMesh(pGeo, mats.wroughtIron);
      p.position.set(x1 + dx * t, (railTopY + baseWallH) / 2, z1 + dz * t);
      fenceGroup.add(p);
    }
  };

  addRailedFence(-24.2, -31.5, 24.2, -31.5); // North
  addRailedFence(-24.2, -31.5, -24.2, 27.2); // West
  addRailedFence(24.2, -31.5, 24.2, 27.2); // East
  addRailedFence(-24.2, 27.2, -6.5, 27.2); // South-West
  addRailedFence(6.1, 27.2, 24.2, 27.2); // South-East
  group.add(fenceGroup);

  // Main Gate (Iron Wing + Boom Barrier Arm) at z = 27.2, x = -6.5 .. +6.1
  const gateGroup = new THREE.Group();
  for (const gx of [-6.5, 6.1]) {
    const pil = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.74, 2.35, 0.74)),
      mats.concreteCurb,
    );
    pil.position.set(gx, 1.18, 27.2);
    const cap = addShadowMesh(trackGeo(new THREE.BoxGeometry(0.84, 0.16, 0.84)), mats.plinthWhite);
    cap.position.set(gx, 2.4, 27.2);
    const bulb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.24)), mats.lampBulb);
    bulb.position.set(gx, 2.54, 27.2);
    gateGroup.add(pil, cap, bulb);
  }

  // Left half dark iron gate leaf
  const leftGatePivot = new THREE.Group();
  leftGatePivot.position.set(-6.1, 0, 27.2);
  const leafW = 4.6;
  const topRail = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(leafW, 0.09, 0.08)),
    mats.wroughtIron,
  );
  topRail.position.set(leafW / 2, 1.75, 0);
  const botRail = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(leafW, 0.09, 0.08)),
    mats.wroughtIron,
  );
  botRail.position.set(leafW / 2, 0.35, 0);
  leftGatePivot.add(topRail, botRail);
  const barGeo = trackGeo(new THREE.BoxGeometry(0.04, 1.4, 0.04));
  for (let i = 1; i < 16; i++) {
    const b = addShadowMesh(barGeo, mats.wroughtIron);
    b.position.set(leafW * (i / 16), 1.05, 0);
    leftGatePivot.add(b);
  }

  // Right Boom Barrier Pedestal & Striped Barrier Arm
  const barrierPost = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.55, 1.35, 0.55)),
    mats.barrierOrange,
  );
  barrierPost.position.set(5.3, 0.68, 27.2);
  const boomPivot = new THREE.Group();
  boomPivot.position.set(5.3, 1.25, 27.2);
  const boomArm = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(10.8, 0.12, 0.12)),
    mats.boomBarMat,
  );
  boomArm.position.set(-5.4, 0, 0);
  boomPivot.add(boomArm);

  const gateHitBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(13.2, 2.6, 2.2)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  gateHitBox.position.set(-0.2, 1.3, 27.2);
  gateGroup.add(leftGatePivot, barrierPost, boomPivot, gateHitBox);

  tagZone(gateGroup, 'main_gate');
  interactiveTargets.push(gateGroup);
  group.add(gateGroup);

  // ============================================================================
  // 6. PERIMETER TREES, DRIVEWAY DIVIDER TREES & ORNAMENTAL SHRUBS
  // ============================================================================

  const treeCoords: [number, number, number][] = [
    // Line of ornamental trees between Lantai Jemur and Central Driveway
    [-6.9, -4.5, 0.92],
    [-6.9, 1.2, 0.94],
    [-6.9, 6.8, 0.92],
    [-6.9, 12.5, 0.95],
    [-6.9, 18.2, 0.92],
    // West Perimeter Trees outside Drying Court
    [-22.4, -27.5, 1.15],
    [-22.4, -21.0, 1.1],
    [-22.4, -14.0, 1.15],
    [-22.4, -7.0, 1.2],
    [-22.4, 0.0, 1.15],
    [-22.4, 7.0, 1.15],
    [-22.4, 14.0, 1.2],
    [-22.4, 21.0, 1.15],
    // East Perimeter Trees behind East Wing & around Pos Satpam
    [22.4, -27.5, 1.15],
    [22.4, -19.5, 1.1],
    [22.4, -11.5, 1.15],
    [22.4, -3.5, 1.15],
    [22.4, 4.5, 1.1],
    [22.4, 12.5, 1.15],
    [21.5, 21.5, 1.2],
    [18.8, 24.5, 1.05],
  ];

  const treeCount = treeCoords.length;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.26, 2.0, 7));
  trunkGeo.translate(0, 1.0, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.treeTrunk, treeCount);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;

  const puffsPerTree = 4;
  const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(1.1, 1));
  const canopyInst = new THREE.InstancedMesh(
    canopyGeo,
    mats.treeCanopy,
    treeCount * puffsPerTree,
  );
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  const treeData: TreeInstanceData[] = [];
  const dummy = new THREE.Object3D();
  const tRand = seededRandom(511);
  const leafPalette = [
    new THREE.Color(0x4b7b21),
    new THREE.Color(0x5b8e28),
    new THREE.Color(0x6da131),
    new THREE.Color(0x3f6b1b),
  ];
  const puffOffsets: [number, number, number, number][] = [
    [0, 2.6, 0, 1.14],
    [-0.6, 2.15, 0.42, 0.88],
    [0.6, 2.2, 0.32, 0.86],
    [0.05, 2.25, -0.58, 0.9],
  ];

  treeCoords.forEach(([tx, tz, sc], idx) => {
    const rotY = tRand() * Math.PI * 2;
    const phase = tRand() * Math.PI * 2;
    treeData.push({ basePos: new THREE.Vector3(tx, 0.05, tz), scale: sc, phase, rotY });

    dummy.position.set(tx, 0.05, tz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    for (let p = 0; p < puffsPerTree; p++) {
      const [ox, oy, oz, pScale] = puffOffsets[p];
      const wx = tx + (ox * cosR - oz * sinR) * sc;
      const wz = tz + (ox * sinR + oz * cosR) * sc;
      dummy.position.set(wx, 0.05 + oy * sc, wz);
      dummy.rotation.set(p * 0.5, rotY + p, 0);
      dummy.scale.set(sc * pScale, sc * pScale * 0.92, sc * pScale);
      dummy.updateMatrix();
      const instIdx = idx * puffsPerTree + p;
      canopyInst.setMatrixAt(instIdx, dummy.matrix);
      canopyInst.setColorAt(instIdx, leafPalette[(idx + p) % leafPalette.length]);
    }
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  group.add(trunkInst, canopyInst);

  // Shrubs along front fence, Pos Satpam garden & NW corner
  const shrubCoords: [number, number, number][] = [
    [-21.5, 25.4, 0.65],
    [-18.0, 25.4, 0.7],
    [-14.5, 25.4, 0.65],
    [-11.0, 25.4, 0.72],
    [-8.2, 25.4, 0.68],
    [8.2, 25.2, 0.72],
    [11.8, 25.2, 0.68],
    [15.4, 25.2, 0.7],
    [19.2, 25.2, 0.68],
    [14.8, 20.4, 0.72],
    [8.0, 20.8, 0.65],
    [14.5, 16.5, 0.68],
    [-17.4, -11.5, 0.66],
    [-21.5, 29.8, 0.68],
    [-14.5, 29.8, 0.7],
    [-8.8, 29.8, 0.72],
    [8.8, 29.8, 0.7],
    [15.2, 29.8, 0.68],
    [21.2, 29.8, 0.66],
  ];
  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.58, 1));
  const shrubInst = new THREE.InstancedMesh(shrubGeo, mats.shrubFoliage, shrubCoords.length);
  shrubInst.castShadow = true;
  shrubInst.receiveShadow = true;
  shrubCoords.forEach(([sx, sz, ss], i) => {
    dummy.position.set(sx, 0.08 + 0.34 * ss, sz);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.set(ss, ss * 0.85, ss);
    dummy.updateMatrix();
    shrubInst.setMatrixAt(i, dummy.matrix);
    shrubInst.setColorAt(i, leafPalette[(i + 2) % leafPalette.length]);
  });
  shrubInst.instanceMatrix.needsUpdate = true;
  if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
  shrubInst.computeBoundingSphere();
  group.add(shrubInst);

  // ============================================================================
  // 7. INTERACTIVE ZONE BOUNDS & 3D SELECTION / HOVER HIGHLIGHT FRAMES
  // ============================================================================

  const zoneBounds: Record<MowangguZoneId, ComplexZoneFocus> = {
    warehouse_main: {
      zoneId: 'warehouse_main',
      center: new THREE.Vector3(4.5, 3.2, -10.5),
      size: new THREE.Vector3(38.0, 0.1, 39.0),
      cameraOffset: [-26, 26, 30],
    },
    drying_court: {
      zoneId: 'drying_court',
      center: new THREE.Vector3(dcX, 0.5, dcZ),
      size: new THREE.Vector3(dcW + 1.8, 0.1, dcD + 1.8),
      cameraOffset: [16, 18, 22],
    },
    pos_satpam: {
      zoneId: 'pos_satpam',
      center: new THREE.Vector3(spX, 1.6, spZ),
      size: new THREE.Vector3(5.6, 0.1, 5.2),
      cameraOffset: [-10, 9, 12],
    },
    main_gate: {
      zoneId: 'main_gate',
      center: new THREE.Vector3(-0.2, 1.5, 27.2),
      size: new THREE.Vector3(14.0, 0.1, 2.8),
      cameraOffset: [0, 10, 18],
    },
  };

  const createHighlightFrame = (colorHex: number, opacity: number) => {
    const frameGroup = new THREE.Group();
    const fillMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: opacity * 0.22,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    const fillPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1, 1)), fillMat);
    fillPlane.rotation.x = -Math.PI / 2;

    const borderGeo = trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.14, 1)));
    const borderMat = trackMat(
      new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity,
      }),
    );
    const borderLines = new THREE.LineSegments(borderGeo, borderMat);
    borderLines.position.y = 0.08;

    frameGroup.add(fillPlane, borderLines);
    frameGroup.visible = false;
    frameGroup.userData.excludeFromFit = true;
    group.add(frameGroup);
    return frameGroup;
  };

  const hoverFrame = createHighlightFrame(0x0ea5e9, 0.85);
  const selectedFrame = createHighlightFrame(0xf59e0b, 0.98);

  const placeFrame = (frame: THREE.Group, zoneId: string | null, yOffset: number) => {
    if (!zoneId || !(zoneId in zoneBounds)) {
      frame.visible = false;
      return;
    }
    const b = zoneBounds[zoneId as MowangguZoneId];
    frame.visible = true;
    frame.position.set(b.center.x, yOffset, b.center.z);
    frame.scale.set(b.size.x, 1, b.size.z);
  };

  // ============================================================================
  // ANIMATION STATE & LOOP
  // ============================================================================

  let targetGateOpen = initialGateOpen;
  let targetDoorsOpen = initialDoorsOpen;
  let targetRoofLift = 0;

  let gateOpenAmt = initialGateOpen ? 1 : 0;
  let doorOpenAmt = initialDoorsOpen ? 1 : 0;
  let roofLiftAmt = 0;

  leftGatePivot.rotation.y = gateOpenAmt * Math.PI * 0.48;
  boomPivot.rotation.z = -gateOpenAmt * Math.PI * 0.44;

  const _windDummy = new THREE.Object3D();
  const _cosCache = { c: 1, s: 0 };

  function update(elapsedSeconds: number, deltaSeconds: number) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.08);

    gateOpenAmt = THREE.MathUtils.damp(gateOpenAmt, targetGateOpen ? 1 : 0, 6.2, dt);
    leftGatePivot.rotation.y = gateOpenAmt * Math.PI * 0.48;
    boomPivot.rotation.z = -gateOpenAmt * Math.PI * 0.44;

    doorOpenAmt = THREE.MathUtils.damp(doorOpenAmt, targetDoorsOpen ? 1 : 0, 6.0, dt);
    for (const rd of rollDoors) {
      rd.mesh.scale.y = THREE.MathUtils.lerp(rd.closedScaleY, 0.08, doorOpenAmt);
      rd.mesh.position.y = THREE.MathUtils.lerp(rd.closedY, rd.openY, doorOpenAmt);
    }

    roofLiftAmt = THREE.MathUtils.damp(roofLiftAmt, targetRoofLift, 5.5, dt);
    for (const rl of roofLiftGroups) {
      rl.group.position.y = rl.baseY + roofLiftAmt * rl.liftAmount;
    }

    for (let i = 0; i < treeCount; i++) {
      const td = treeData[i];
      const swayX = Math.sin(elapsedSeconds * 1.15 + td.phase) * 0.025;
      const swayZ = Math.cos(elapsedSeconds * 0.95 + td.phase * 1.2) * 0.02;
      _cosCache.c = Math.cos(td.rotY);
      _cosCache.s = Math.sin(td.rotY);

      for (let p = 0; p < puffsPerTree; p++) {
        const [ox, oy, oz, pScale] = puffOffsets[p];
        const wx = td.basePos.x + (ox * _cosCache.c - oz * _cosCache.s) * td.scale + swayX * oy;
        const wz = td.basePos.z + (ox * _cosCache.s + oz * _cosCache.c) * td.scale + swayZ * oy;
        _windDummy.position.set(wx, td.basePos.y + oy * td.scale, wz);
        _windDummy.rotation.set(p * 0.5 + swayZ * 0.4, td.rotY + p, swayX * 0.4);
        _windDummy.scale.set(td.scale * pScale, td.scale * pScale * 0.92, td.scale * pScale);
        _windDummy.updateMatrix();
        canopyInst.setMatrixAt(i * puffsPerTree + p, _windDummy.matrix);
      }
    }
    canopyInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    interactiveTargets,
    zoneBounds,
    update,
    setDoorsOpen: (open: boolean) => {
      targetDoorsOpen = open;
    },
    setGateOpen: (open: boolean) => {
      targetGateOpen = open;
    },
    setRoofLift: (amount: number) => {
      targetRoofLift = THREE.MathUtils.clamp(amount, 0, 1);
    },
    setPaddyVisible: (visible: boolean) => {
      for (const pm of paddyMeshes) {
        pm.visible = visible;
      }
    },
    setNightFactor: (factor: number) => {
      const nf = THREE.MathUtils.clamp(factor, 0, 1);
      mats.windowGlass.emissiveIntensity = nf * 1.4;
      mats.lampBulb.emissiveIntensity = 0.14 + nf * 2.5;
      for (const pl of nightPointLights) {
        pl.intensity = nf * 3.8;
      }
    },
    setHighlightedZones: (hovered: string | null, selected: string | null) => {
      placeFrame(hoverFrame, hovered && hovered !== selected ? hovered : null, 0.22);
      placeFrame(selectedFrame, selected, 0.24);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
      mats.dispose();
      textures.dispose();
    },
  };
}
