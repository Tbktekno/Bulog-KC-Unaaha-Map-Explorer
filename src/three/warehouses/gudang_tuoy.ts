/**
 * gudang_tuoy.ts
 * ---------------------------------------------------------------------------
 * Standalone, zero-external-asset 3D Rice Warehouse Complex module for GD TUOY.
 * Faithful architectural 3D recreation of the Gudang Tuoy diorama complex
 * matching the same interactive `Complex3DInstance` contract as SRG Pemda Konawe:
 * every building/facility is individually clickable, highlightable, and focusable,
 * with animated roll-up doors, swinging main gate, liftable roofs, and night mode.
 */
import * as THREE from 'three';
import type {
  Complex3DInstance,
  Complex3DOptions,
  ComplexZoneFocus,
} from './warehouseComplexRegistry';

export type TuoyZoneId =
  | 'warehouse_nw'
  | 'warehouse_sw'
  | 'warehouse_ne'
  | 'shed_nw'
  | 'toilet_block'
  | 'mushola'
  | 'office_main'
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

function createTuoyTextures(maxAnisotropy: number) {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Silver-White Corrugated Roof (SW & NE Warehouses)
  const [roofColCanvas, roofColCtx] = makeCanvas(512, 512);
  const [roofBumpCanvas, roofBumpCtx] = makeCanvas(512, 512);
  const ribs = 32;
  const ribW = 512 / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const grad = roofColCtx.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#cbd3dd');
    grad.addColorStop(0.28, '#edf1f6');
    grad.addColorStop(0.55, '#ffffff');
    grad.addColorStop(0.85, '#d5dde7');
    grad.addColorStop(1, '#c1cbd6');
    roofColCtx.fillStyle = grad;
    roofColCtx.fillRect(x, 0, ribW + 0.5, 512);

    const bGrad = roofBumpCtx.createLinearGradient(x, 0, x + ribW, 0);
    bGrad.addColorStop(0, '#404040');
    bGrad.addColorStop(0.3, '#c8c8c8');
    bGrad.addColorStop(0.5, '#ffffff');
    bGrad.addColorStop(0.7, '#c8c8c8');
    bGrad.addColorStop(1, '#404040');
    roofBumpCtx.fillStyle = bGrad;
    roofBumpCtx.fillRect(x, 0, ribW + 0.5, 512);
  }
  const corrugatedRoofMap = track(finalizeTexture(roofColCanvas, true, aniso, 4, 4));
  const corrugatedRoofBump = track(finalizeTexture(roofBumpCanvas, false, aniso, 4, 4));

  // 2. Maroon-Brown Corrugated Roof & Wall Texture (NW Warehouse)
  const [marRoofCanvas, marRoofCtx] = makeCanvas(512, 512);
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const grad = marRoofCtx.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#5a2323');
    grad.addColorStop(0.3, '#7b3434');
    grad.addColorStop(0.55, '#8c3f3f');
    grad.addColorStop(0.85, '#682a2a');
    grad.addColorStop(1, '#521f1f');
    marRoofCtx.fillStyle = grad;
    marRoofCtx.fillRect(x, 0, ribW + 0.5, 512);
  }
  const maroonCorrugatedMap = track(finalizeTexture(marRoofCanvas, true, aniso, 4, 4));

  // 3. Light-Grey Corrugated Wall (SW & NE Warehouses)
  const [wallColCanvas, wallColCtx] = makeCanvas(512, 512);
  const [wallBumpCanvas, wallBumpCtx] = makeCanvas(512, 512);
  const wallRibs = 28;
  const wRibW = 512 / wallRibs;
  for (let i = 0; i < wallRibs; i++) {
    const x = i * wRibW;
    const grad = wallColCtx.createLinearGradient(x, 0, x + wRibW, 0);
    grad.addColorStop(0, '#b9c1cc');
    grad.addColorStop(0.3, '#d6dde6');
    grad.addColorStop(0.55, '#e5eaf0');
    grad.addColorStop(0.85, '#c6ced9');
    grad.addColorStop(1, '#b1bac6');
    wallColCtx.fillStyle = grad;
    wallColCtx.fillRect(x, 0, wRibW + 0.5, 512);

    const bGrad = wallBumpCtx.createLinearGradient(x, 0, x + wRibW, 0);
    bGrad.addColorStop(0, '#505050');
    bGrad.addColorStop(0.35, '#d4d4d4');
    bGrad.addColorStop(0.5, '#ffffff');
    bGrad.addColorStop(0.65, '#d4d4d4');
    bGrad.addColorStop(1, '#505050');
    wallBumpCtx.fillStyle = bGrad;
    wallBumpCtx.fillRect(x, 0, wRibW + 0.5, 512);
  }
  const corrugatedWallMap = track(finalizeTexture(wallColCanvas, true, aniso, 3, 1));
  const corrugatedWallBump = track(finalizeTexture(wallBumpCanvas, false, aniso, 3, 1));

  // 4. Genteng Tile Generator (shared bump + dark terracotta + warm orange terracotta)
  const makeTileMap = (baseRGB: [number, number, number], seed: number) => {
    const [canvas, ctx] = makeCanvas(512, 512);
    const rand = seededRandom(seed);
    const cols = 18;
    const rows = 16;
    const cw = 512 / cols;
    const rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        const shade = Math.floor((rand() - 0.5) * 14);
        const br = baseRGB[0] + shade;
        const bg = baseRGB[1] + Math.floor(shade * 0.45);
        const bb = baseRGB[2] + Math.floor(shade * 0.4);
        const g = ctx.createLinearGradient(x, y, x + cw, y);
        g.addColorStop(0, `rgb(${Math.max(0, br - 20)},${Math.max(0, bg - 10)},${Math.max(0, bb - 10)})`);
        g.addColorStop(0.45, `rgb(${Math.min(255, br + 14)},${Math.min(255, bg + 8)},${Math.min(255, bb + 6)})`);
        g.addColorStop(1, `rgb(${Math.max(0, br - 24)},${Math.max(0, bg - 12)},${Math.max(0, bb - 10)})`);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, cw + 0.5, rh + 0.5);
        ctx.fillStyle = 'rgba(34, 12, 10, 0.34)';
        ctx.fillRect(x, y + rh - 3, cw, 3);
      }
    }
    return track(finalizeTexture(canvas, true, aniso, 2.5, 2.5));
  };

  const [tileBumpCanvas, tileBumpCtx] = makeCanvas(512, 512);
  const tCols = 18;
  const tRows = 16;
  const cw = 512 / tCols;
  const rh = 512 / tRows;
  for (let r = 0; r < tRows; r++) {
    for (let c = 0; c < tCols; c++) {
      const x = c * cw;
      const y = r * rh;
      const bg = tileBumpCtx.createLinearGradient(x, y, x + cw, y);
      bg.addColorStop(0, '#555555');
      bg.addColorStop(0.45, '#f0f0f0');
      bg.addColorStop(1, '#444444');
      tileBumpCtx.fillStyle = bg;
      tileBumpCtx.fillRect(x, y, cw + 0.5, rh + 0.5);
      tileBumpCtx.fillStyle = '#222222';
      tileBumpCtx.fillRect(x, y + rh - 3, cw, 3);
    }
  }
  const tileBumpMap = track(finalizeTexture(tileBumpCanvas, false, aniso, 2.5, 2.5));
  const officeTerracottaMap = makeTileMap([196, 100, 68], 42); // Bright warm terracotta (Office)
  const darkTerracottaMap = makeTileMap([126, 56, 48], 84); // Deeper burgundy-brown tile (Mushola, Toilet, Satpam, Shed)

  // 5. Light-Beige Courtyard Concrete Paving
  const [paverCanvas, paverCtx] = makeCanvas(512, 512);
  const [paverBumpCanvas, paverBumpCtx] = makeCanvas(512, 512);
  paverCtx.fillStyle = '#e5dccd';
  paverCtx.fillRect(0, 0, 512, 512);
  paverBumpCtx.fillStyle = '#dcdcdc';
  paverBumpCtx.fillRect(0, 0, 512, 512);
  const randPave = seededRandom(123);
  for (let i = 0; i < 9000; i++) {
    const px = randPave() * 512;
    const py = randPave() * 512;
    const sz = 1 + randPave() * 2.5;
    const v = 208 + Math.floor(randPave() * 32);
    paverCtx.fillStyle = `rgba(${v}, ${v - 9}, ${v - 20}, 0.22)`;
    paverCtx.fillRect(px, py, sz, sz);
  }
  paverCtx.strokeStyle = 'rgba(138, 124, 106, 0.32)';
  paverCtx.lineWidth = 2;
  paverBumpCtx.strokeStyle = '#7a7a7a';
  paverBumpCtx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    paverCtx.beginPath();
    paverCtx.moveTo(p, 0);
    paverCtx.lineTo(p, 512);
    paverCtx.moveTo(0, p);
    paverCtx.lineTo(512, p);
    paverCtx.stroke();

    paverBumpCtx.beginPath();
    paverBumpCtx.moveTo(p, 0);
    paverBumpCtx.lineTo(p, 512);
    paverBumpCtx.moveTo(0, p);
    paverBumpCtx.lineTo(512, p);
    paverBumpCtx.stroke();
  }
  const courtyardConcreteMap = track(finalizeTexture(paverCanvas, true, aniso, 6, 9));
  const courtyardConcreteBump = track(finalizeTexture(paverBumpCanvas, false, aniso, 6, 9));

  // 6. Dark Asphalt (Front Street & Parking Lot)
  const [asphCanvas, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#535861';
  asphCtx.fillRect(0, 0, 512, 512);
  const randAsph = seededRandom(209);
  for (let i = 0; i < 18000; i++) {
    const ax = randAsph() * 512;
    const ay = randAsph() * 512;
    const v = 68 + Math.floor(randAsph() * 34);
    asphCtx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 6}, 0.35)`;
    asphCtx.fillRect(ax, ay, 2, 2);
  }
  const asphaltMap = track(finalizeTexture(asphCanvas, true, aniso, 4, 4));

  // 7. Yellow-Black Hazard Curb Stripe
  const [hazCanvas, hazCtx] = makeCanvas(256, 64);
  hazCtx.fillStyle = '#facc15';
  hazCtx.fillRect(0, 0, 256, 64);
  hazCtx.fillStyle = '#18181b';
  for (let i = -64; i < 320; i += 64) {
    hazCtx.fillRect(i, 0, 32, 64);
  }
  const hazardStripeMap = track(finalizeTexture(hazCanvas, true, aniso, 8, 1));

  // 8. Lawn Grass
  const [lawnCanvas, lawnCtx] = makeCanvas(512, 512);
  lawnCtx.fillStyle = '#5a832e';
  lawnCtx.fillRect(0, 0, 512, 512);
  const randLawn = seededRandom(777);
  for (let i = 0; i < 20000; i++) {
    const gx = randLawn() * 512;
    const gy = randLawn() * 512;
    const tone = randLawn();
    lawnCtx.fillStyle =
      tone < 0.33
        ? 'rgba(116, 162, 54, 0.45)'
        : tone < 0.66
          ? 'rgba(72, 112, 34, 0.45)'
          : 'rgba(148, 184, 64, 0.35)';
    lawnCtx.fillRect(gx, gy, 2 + randLawn() * 3, 2 + randLawn() * 3);
  }
  const lawnMap = track(finalizeTexture(lawnCanvas, true, aniso, 5, 5));

  // 9. Burlap Rice Sack
  const [sackCanvas, sackCtx] = makeCanvas(128, 128);
  sackCtx.fillStyle = '#dec9a4';
  sackCtx.fillRect(0, 0, 128, 128);
  sackCtx.strokeStyle = 'rgba(135, 108, 68, 0.3)';
  sackCtx.lineWidth = 1;
  for (let i = 0; i < 128; i += 4) {
    sackCtx.beginPath();
    sackCtx.moveTo(i, 0);
    sackCtx.lineTo(i, 128);
    sackCtx.moveTo(0, i);
    sackCtx.lineTo(128, i);
    sackCtx.stroke();
  }
  sackCtx.fillStyle = '#15803d';
  sackCtx.fillRect(18, 48, 92, 12);
  const burlapSackMap = track(finalizeTexture(sackCanvas, true, aniso, 1, 1));

  // 10. Indonesian Red-White Flag (Merah Putih)
  const [flagCanvas, flagCtx] = makeCanvas(256, 128);
  flagCtx.fillStyle = '#dc2626';
  flagCtx.fillRect(0, 0, 256, 64);
  flagCtx.fillStyle = '#ffffff';
  flagCtx.fillRect(0, 64, 256, 64);
  const flagMap = track(finalizeTexture(flagCanvas, true, aniso, 1, 1));

  // 11. Radial Contact Shadow
  const [shadCanvas, shadCtx] = makeCanvas(256, 256);
  const radGrad = shadCtx.createRadialGradient(128, 128, 12, 128, 128, 126);
  radGrad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  radGrad.addColorStop(0.6, 'rgba(15, 23, 42, 0.16)');
  radGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shadCtx.fillStyle = radGrad;
  shadCtx.fillRect(0, 0, 256, 256);
  const radialShadowMap = track(finalizeTexture(shadCanvas, true, aniso, 1, 1));

  return {
    corrugatedRoofMap,
    corrugatedRoofBump,
    maroonCorrugatedMap,
    corrugatedWallMap,
    corrugatedWallBump,
    tileBumpMap,
    officeTerracottaMap,
    darkTerracottaMap,
    courtyardConcreteMap,
    courtyardConcreteBump,
    asphaltMap,
    hazardStripeMap,
    lawnMap,
    burlapSackMap,
    flagMap,
    radialShadowMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

// ============================================================================
// PBR MATERIAL LIBRARY
// ============================================================================

function createTuoyMaterials(tex: ReturnType<typeof createTuoyTextures>) {
  const all: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const plinthStone = reg(
    new THREE.MeshStandardMaterial({ color: 0x4b3f35, roughness: 0.88, metalness: 0.05 }),
  );
  const concreteCurb = reg(
    new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.8, metalness: 0.04 }),
  );
  const concreteLight = reg(
    new THREE.MeshStandardMaterial({ color: 0xebe9e2, roughness: 0.78, metalness: 0.04 }),
  );
  const concreteDark = reg(
    new THREE.MeshStandardMaterial({ color: 0x676f7a, roughness: 0.84, metalness: 0.06 }),
  );
  const courtyardFloor = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.courtyardConcreteMap,
      bumpMap: tex.courtyardConcreteBump,
      bumpScale: 0.035,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const asphalt = reg(
    new THREE.MeshStandardMaterial({ map: tex.asphaltMap, roughness: 0.9, metalness: 0.04 }),
  );
  const hazardCurb = reg(
    new THREE.MeshStandardMaterial({ map: tex.hazardStripeMap, roughness: 0.45, metalness: 0.12 }),
  );
  const lawn = reg(
    new THREE.MeshStandardMaterial({ map: tex.lawnMap, roughness: 0.94, metalness: 0.0 }),
  );
  const warehouseRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.corrugatedRoofMap,
      bumpMap: tex.corrugatedRoofBump,
      bumpScale: 0.075,
      roughness: 0.34,
      metalness: 0.46,
    }),
  );
  const warehouseWall = reg(
    new THREE.MeshStandardMaterial({
      map: tex.corrugatedWallMap,
      bumpMap: tex.corrugatedWallBump,
      bumpScale: 0.055,
      roughness: 0.42,
      metalness: 0.4,
    }),
  );
  const maroonRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.maroonCorrugatedMap,
      bumpMap: tex.corrugatedRoofBump,
      bumpScale: 0.075,
      roughness: 0.45,
      metalness: 0.3,
    }),
  );
  const maroonWall = reg(
    new THREE.MeshStandardMaterial({
      map: tex.maroonCorrugatedMap,
      bumpMap: tex.corrugatedWallBump,
      bumpScale: 0.055,
      roughness: 0.5,
      metalness: 0.25,
    }),
  );
  const louverVent = reg(
    new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.45, metalness: 0.55 }),
  );
  const rollShutter = reg(
    new THREE.MeshStandardMaterial({
      color: 0x2a3038,
      bumpMap: tex.corrugatedWallBump,
      bumpScale: 0.07,
      roughness: 0.36,
      metalness: 0.65,
    }),
  );
  const houseWall = reg(
    new THREE.MeshStandardMaterial({ color: 0xefe7d3, roughness: 0.84, metalness: 0.02 }),
  );
  const officeTerracottaRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.officeTerracottaMap,
      bumpMap: tex.tileBumpMap,
      bumpScale: 0.085,
      roughness: 0.52,
      metalness: 0.08,
    }),
  );
  const darkTerracottaRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.darkTerracottaMap,
      bumpMap: tex.tileBumpMap,
      bumpScale: 0.085,
      roughness: 0.54,
      metalness: 0.08,
    }),
  );
  const fasciaWhite = reg(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7, metalness: 0.05 }),
  );
  const darkWoodDoor = reg(
    new THREE.MeshStandardMaterial({ color: 0x452d1f, roughness: 0.52, metalness: 0.08 }),
  );
  const windowFrame = reg(
    new THREE.MeshStandardMaterial({ color: 0x272d36, roughness: 0.35, metalness: 0.65 }),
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
    new THREE.MeshStandardMaterial({ color: 0xdce2ea, roughness: 0.24, metalness: 0.85 }),
  );
  const redWhiteFlag = reg(
    new THREE.MeshStandardMaterial({
      map: tex.flagMap,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );
  const burlapSack = reg(
    new THREE.MeshStandardMaterial({ map: tex.burlapSackMap, roughness: 0.92, metalness: 0.0 }),
  );
  const woodPallet = reg(
    new THREE.MeshStandardMaterial({ color: 0x9c7344, roughness: 0.86, metalness: 0.0 }),
  );
  const warehouseFloor = reg(
    new THREE.MeshStandardMaterial({ color: 0x525a65, roughness: 0.75, metalness: 0.1 }),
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
  const flowerAccent = reg(
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.8, metalness: 0.0 }),
  );
  const lampBulb = reg(
    new THREE.MeshStandardMaterial({
      color: 0xfff3d1,
      emissive: new THREE.Color(0xffc966),
      emissiveIntensity: 0.1,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );
  const contactShadow = reg(
    new THREE.MeshBasicMaterial({
      map: tex.radialShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );

  return {
    plinthStone,
    concreteCurb,
    concreteLight,
    concreteDark,
    courtyardFloor,
    asphalt,
    hazardCurb,
    lawn,
    warehouseRoof,
    warehouseWall,
    maroonRoof,
    maroonWall,
    louverVent,
    rollShutter,
    houseWall,
    officeTerracottaRoof,
    darkTerracottaRoof,
    fasciaWhite,
    darkWoodDoor,
    windowFrame,
    windowGlass,
    wroughtIron,
    steelSilver,
    redWhiteFlag,
    burlapSack,
    woodPallet,
    warehouseFloor,
    treeTrunk,
    treeCanopy,
    shrubFoliage,
    flowerAccent,
    lampBulb,
    contactShadow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}

// ============================================================================
// GEOMETRY HELPERS
// ============================================================================

function tagZone(obj: THREE.Object3D, zoneId: TuoyZoneId) {
  obj.userData.zoneId = zoneId;
  obj.traverse((child) => {
    child.userData.zoneId = zoneId;
  });
}

function createHippedRoofGeometry(
  width: number,
  depth: number,
  height: number,
  overhang = 0.5,
): THREE.BufferGeometry {
  const hw = width / 2 + overhang;
  const hd = depth / 2 + overhang;
  const ridgeHalf = Math.max(0.25, Math.abs(width - depth) * 0.5 + 0.35);
  const rx = width >= depth ? ridgeHalf : 0;
  const rz = width >= depth ? 0 : ridgeHalf;

  const fl = [-hw, 0, hd];
  const fr = [hw, 0, hd];
  const br = [hw, 0, -hd];
  const bl = [-hw, 0, -hd];

  const r1 = width >= depth ? [-rx, height, 0] : [0, height, -rz];
  const r2 = width >= depth ? [rx, height, 0] : [0, height, rz];

  const positions: number[] = [];
  const uvs: number[] = [];

  const addTri = (a: number[], b: number[], c: number[]) => {
    positions.push(...a, ...b, ...c);
    uvs.push(a[0] * 0.25, a[2] * 0.25, b[0] * 0.25, b[2] * 0.25, c[0] * 0.25, c[2] * 0.25);
  };

  if (width >= depth) {
    addTri(fl, fr, r2);
    addTri(fl, r2, r1);
    addTri(br, bl, r1);
    addTri(br, r1, r2);
    addTri(bl, fl, r1);
    addTri(fr, br, r2);
  } else {
    addTri(fr, br, r1);
    addTri(fr, r1, r2);
    addTri(bl, fl, r2);
    addTri(bl, r2, r1);
    addTri(br, bl, r1);
    addTri(fl, fr, r2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createGablePrismGeometry(
  width: number,
  ridgeHeight: number,
  length: number,
): THREE.BufferGeometry {
  const hw = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(0, ridgeHeight);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -length / 2);
  return geo;
}

// ============================================================================
// MAIN GD TUOY COMPLEX FACTORY
// ============================================================================

export function createTuoy3D(options: Complex3DOptions = {}): Complex3DInstance {
  const {
    maxAnisotropy = 4,
    includeOuterGround = true,
    initialGateOpen = false,
    initialDoorsOpen = false,
  } = options;

  const textures = createTuoyTextures(maxAnisotropy);
  const mats = createTuoyMaterials(textures);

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
  group.name = 'KompleksGudangTuoy3D';

  const rollDoors: AnimatedRollDoor[] = [];
  const roofLiftGroups: { group: THREE.Object3D; baseY: number; liftAmount: number }[] = [];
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
  // 1. BASE PLINTH, EXTERIOR SOUTH STREET, COURTYARD CONCRETE & PARKING LOT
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
    outerGround.position.y = -1.12;
    outerGround.receiveShadow = true;
    group.add(outerGround);
  }

  const plinthShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(64, 92)),
    mats.contactShadow,
  );
  plinthShadow.userData.excludeFromFit = true;
  plinthShadow.rotation.x = -Math.PI / 2;
  plinthShadow.position.set(0, -1.08, 2.0);
  group.add(plinthShadow);

  // Dark brown stone base plinth
  const plinthMesh = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(51.6, 1.1, 79.4)),
    mats.plinthStone,
    false,
    true,
  );
  plinthMesh.position.set(0, -0.55, 2.5);
  group.add(plinthMesh);

  // Exterior South Asphalt Street & Concrete Sidewalk
  const frontRoad = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(51.6, 0.14, 5.6)),
    mats.asphalt,
    false,
    true,
  );
  frontRoad.position.set(0, 0.07, 39.4);
  const frontSidewalk = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(51.6, 0.16, 1.8)),
    mats.concreteCurb,
    false,
    true,
  );
  frontSidewalk.position.set(0, 0.08, 35.7);
  group.add(frontRoad, frontSidewalk);

  // Inner Grass Ground
  const innerLawn = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(50.2, 0.06, 70.2)),
    mats.lawn,
    false,
    true,
  );
  innerLawn.position.set(0, 0.03, -0.5);
  group.add(innerLawn);

  // Concrete Courtyard Paving covering main driving lanes & warehouse apron
  const addYardSlab = (x: number, z: number, w: number, d: number) => {
    const mesh = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(w, 0.06, d)),
      mats.courtyardFloor,
      false,
      true,
    );
    mesh.position.set(x, 0.065, z);
    group.add(mesh);
  };
  // West & Central warehouse concrete deck
  addYardSlab(-1.2, -4.5, 42.4, 60.5);
  // Gate entry driveway apron connecting south street to courtyard
  addYardSlab(4.6, 30.2, 5.8, 11.4);
  // East apron serving Toilet Block & NE Warehouse south flank
  addYardSlab(13.5, -5.0, 16.5, 7.6);
  // North aisle behind warehouses
  addYardSlab(-3.0, -32.2, 38.0, 5.2);

  // Dark Asphalt Parking Lot (East side, North of Main Office)
  const parkX = 9.8;
  const parkZ = 4.2;
  const parkW = 9.4;
  const parkD = 9.2;
  const parkPad = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(parkW, 0.08, parkD)),
    mats.asphalt,
    false,
    true,
  );
  parkPad.position.set(parkX, 0.08, parkZ);
  group.add(parkPad);

  // Hazard-striped curb borders around asphalt parking lot
  const addHazardBorder = (cx: number, cz: number, bw: number, bd: number) => {
    const t = 0.28;
    const h = 0.14;
    const nC = addShadowMesh(trackGeo(new THREE.BoxGeometry(bw + t * 2, h, t)), mats.hazardCurb);
    nC.position.set(cx, 0.09, cz - bd / 2 - t / 2);
    const sC = addShadowMesh(trackGeo(new THREE.BoxGeometry(bw + t * 2, h, t)), mats.hazardCurb);
    sC.position.set(cx, 0.09, cz + bd / 2 + t / 2);
    const wC = addShadowMesh(trackGeo(new THREE.BoxGeometry(t, h, bd)), mats.hazardCurb);
    wC.position.set(cx - bw / 2 - t / 2, 0.09, cz);
    const eC = addShadowMesh(trackGeo(new THREE.BoxGeometry(t, h, bd)), mats.hazardCurb);
    eC.position.set(cx + bw / 2 + t / 2, 0.09, cz);
    group.add(nC, sC, wC, eC);
  };
  addHazardBorder(parkX, parkZ, parkW, parkD);

  // White parking stall markings inside parking lot
  for (const px of [6.4, 8.6, 10.8, 13.0]) {
    const markTop = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 0.02, 2.8)),
      mats.fasciaWhite,
    );
    markTop.position.set(px, 0.13, parkZ - 2.6);
    const markBot = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 0.02, 2.8)),
      mats.fasciaWhite,
    );
    markBot.position.set(px, 0.13, parkZ + 2.6);
    group.add(markTop, markBot);
  }

  // ============================================================================
  // HELPER: RICE SACK STACKS & GABLE WAREHOUSE BUILDER
  // ============================================================================

  const addRiceSackStack = (
    parent: THREE.Group,
    px: number,
    py: number,
    pz: number,
    rows: number,
    cols: number,
    layers: number,
  ) => {
    const pallet = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(cols * 1.15 + 0.25, 0.12, rows * 0.8 + 0.25)),
      mats.woodPallet,
    );
    pallet.position.set(px, py + 0.06, pz);
    pallet.userData.staticCargo = true;
    parent.add(pallet);
    const sackGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.34, 0.65));
    for (let l = 0; l < layers; l++) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const sack = addShadowMesh(sackGeo, mats.burlapSack);
          sack.position.set(
            px + (c - (cols - 1) / 2) * 1.08,
            py + 0.29 + l * 0.34,
            pz + (r - (rows - 1) / 2) * 0.75,
          );
          sack.userData.staticCargo = true;
          parent.add(sack);
        }
      }
    }
  };

  const buildMainWarehouse = (cfg: {
    zoneId: TuoyZoneId;
    cx: number;
    cz: number;
    width: number;
    depth: number;
    wallH: number;
    ridgeH: number;
    wallMat: THREE.Material;
    roofMat: THREE.Material;
    hasRoofVents: boolean;
    doorOnWest: boolean;
    doorOnEast: boolean;
  }) => {
    const {
      zoneId,
      cx,
      cz,
      width,
      depth,
      wallH,
      ridgeH,
      wallMat,
      roofMat,
      hasRoofVents,
      doorOnWest,
      doorOnEast,
    } = cfg;
    const whGroup = new THREE.Group();

    // Raised concrete plinth + hazard curb border around warehouse footprint
    const plinth = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(width + 0.9, 0.22, depth + 0.9)),
      mats.concreteDark,
      true,
      true,
    );
    plinth.position.set(cx, 0.16, cz);
    const floor = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(width - 0.3, 0.08, depth - 0.3)),
      mats.warehouseFloor,
      false,
      true,
    );
    floor.position.set(cx, 0.28, cz);
    whGroup.add(plinth, floor);

    // Hazard-striped curb perimeter
    const cbT = 0.26;
    const cbH = 0.14;
    const cN = addShadowMesh(trackGeo(new THREE.BoxGeometry(width + 1.5, cbH, cbT)), mats.hazardCurb);
    cN.position.set(cx, 0.12, cz - depth / 2 - 0.62);
    const cS = addShadowMesh(trackGeo(new THREE.BoxGeometry(width + 1.5, cbH, cbT)), mats.hazardCurb);
    cS.position.set(cx, 0.12, cz + depth / 2 + 0.62);
    const cW = addShadowMesh(trackGeo(new THREE.BoxGeometry(cbT, cbH, depth + 1.0)), mats.hazardCurb);
    cW.position.set(cx - width / 2 - 0.62, 0.12, cz);
    const cE = addShadowMesh(trackGeo(new THREE.BoxGeometry(cbT, cbH, depth + 1.0)), mats.hazardCurb);
    cE.position.set(cx + width / 2 + 0.62, 0.12, cz);
    whGroup.add(cN, cS, cW, cE);

    // North & South Gable Walls (facing South & North along Z)
    const wT = 0.28;
    const wallN = addShadowMesh(trackGeo(new THREE.BoxGeometry(width, wallH, wT)), wallMat);
    wallN.position.set(cx, 0.27 + wallH / 2, cz - depth / 2 + wT / 2);
    const wallS = addShadowMesh(trackGeo(new THREE.BoxGeometry(width, wallH, wT)), wallMat);
    wallS.position.set(cx, 0.27 + wallH / 2, cz + depth / 2 - wT / 2);
    whGroup.add(wallN, wallS);

    // Horizontal Dark Louver Vent Grilles on South & North facades
    for (const lx of [-width * 0.28, 0, width * 0.28]) {
      const ventS = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(2.3, 0.55, 0.1)),
        mats.louverVent,
      );
      ventS.position.set(cx + lx, 1.55, cz + depth / 2 + 0.04);
      const ventN = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(2.3, 0.55, 0.1)),
        mats.louverVent,
      );
      ventN.position.set(cx + lx, 1.55, cz - depth / 2 - 0.04);
      whGroup.add(ventS, ventN);
    }

    // West & East Side Walls (with roll-up door cutouts on side bays)
    const buildSideWall = (sideX: number, isWest: boolean, hasDoors: boolean) => {
      if (!hasDoors) {
        const solid = addShadowMesh(trackGeo(new THREE.BoxGeometry(wT, wallH, depth)), wallMat);
        solid.position.set(sideX, 0.27 + wallH / 2, cz);
        whGroup.add(solid);
        return;
      }
      // Segmented wall with 2 loading doors
      const bayOffsets = [-depth * 0.24, depth * 0.24];
      const segs: [number, number][] = [
        [cz - depth / 2 + (depth * 0.26 - 1.5) / 2, depth * 0.26 - 1.5],
        [cz, depth * 0.48 - 3.0],
        [cz + depth / 2 - (depth * 0.26 - 1.5) / 2, depth * 0.26 - 1.5],
      ];
      for (const [sz, sd] of segs) {
        if (sd <= 0.2) continue;
        const seg = addShadowMesh(trackGeo(new THREE.BoxGeometry(wT, wallH, sd)), wallMat);
        seg.position.set(sideX, 0.27 + wallH / 2, sz);
        whGroup.add(seg);
      }
      for (const bo of bayOffsets) {
        const bz = cz + bo;
        const lintel = addShadowMesh(trackGeo(new THREE.BoxGeometry(wT, 1.5, 3.2)), wallMat);
        lintel.position.set(sideX, 0.27 + wallH - 0.75, bz);
        const dir = isWest ? -1 : 1;
        const canopy = addShadowMesh(
          trackGeo(new THREE.BoxGeometry(1.5, 0.14, 3.8)),
          roofMat,
        );
        canopy.position.set(sideX + dir * 0.78, 3.7, bz);
        canopy.rotation.z = isWest ? 0.18 : -0.18;

        const rdH = 3.05;
        const rd = addShadowMesh(
          trackGeo(new THREE.BoxGeometry(0.16, rdH, 2.9)),
          mats.rollShutter,
        );
        rd.position.set(sideX + dir * 0.04, 0.27 + rdH / 2, bz);
        whGroup.add(lintel, canopy, rd);
        rollDoors.push({
          mesh: rd,
          closedY: 0.27 + rdH / 2,
          openY: 0.27 + rdH - 0.18,
          closedScaleY: 1,
        });
      }
    };

    buildSideWall(cx - width / 2 + wT / 2, true, doorOnWest);
    buildSideWall(cx + width / 2 - wT / 2, false, doorOnEast);

    // Interior rice sacks on wooden pallets (visible when roof lifts)
    for (let r = -1; r <= 1; r++) {
      addRiceSackStack(whGroup, cx - width * 0.22, 0.3, cz + r * (depth * 0.27), 2, 3, 4);
      addRiceSackStack(whGroup, cx + width * 0.22, 0.3, cz + r * (depth * 0.27), 2, 3, 4);
    }

    // Liftable North-South Gable Roof (ridge runs North-South along Z)
    const roofGroup = new THREE.Group();
    roofGroup.position.set(cx, 0.27 + wallH, cz);
    const gable = addShadowMesh(
      trackGeo(createGablePrismGeometry(width, ridgeH, depth - 0.1)),
      wallMat,
    );
    roofGroup.add(gable);

    const slopeLen = Math.hypot(width / 2 + 0.55, ridgeH);
    const slopeAngle = Math.atan2(ridgeH, width / 2 + 0.55);
    const panelGeo = trackGeo(new THREE.BoxGeometry(slopeLen, 0.16, depth + 0.9));

    const leftSlope = addShadowMesh(panelGeo, roofMat);
    leftSlope.position.set(-(width / 2 + 0.55) / 2, ridgeH / 2 + 0.08, 0);
    leftSlope.rotation.z = slopeAngle;
    const rightSlope = addShadowMesh(panelGeo, roofMat);
    rightSlope.position.set((width / 2 + 0.55) / 2, ridgeH / 2 + 0.08, 0);
    rightSlope.rotation.z = -slopeAngle;
    roofGroup.add(leftSlope, rightSlope);

    // Dark rectangular skylight / roof vent strips (7 per slope on silver warehouses)
    if (hasRoofVents) {
      const ventGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.08, 0.55));
      for (let i = -3; i <= 3; i++) {
        const vz = i * (depth * 0.125);
        const vL = addShadowMesh(ventGeo, mats.louverVent);
        vL.position.set(-width * 0.22, ridgeH * 0.56 + 0.12, vz);
        vL.rotation.z = slopeAngle;
        const vR = addShadowMesh(ventGeo, mats.louverVent);
        vR.position.set(width * 0.22, ridgeH * 0.56 + 0.12, vz);
        vR.rotation.z = -slopeAngle;
        roofGroup.add(vL, vR);
      }
    }

    roofGroup.userData.isRoof = true;
    whGroup.add(roofGroup);
    roofLiftGroups.push({ group: roofGroup, baseY: 0.27 + wallH, liftAmount: 5.4 });

    const whLight = new THREE.PointLight(0xffd28e, 0, 24, 1.5);
    whLight.position.set(cx, 4.4, cz);
    whGroup.add(whLight);
    nightPointLights.push(whLight);

    whGroup.userData.floorY = .32;
    whGroup.userData.floorPlan = [[cx, cz, width, depth]];
    tagZone(whGroup, zoneId);
    interactiveTargets.push(whGroup);
    group.add(whGroup);
  };

  // ============================================================================
  // 2. THREE MAIN WAREHOUSES (NW Maroon, SW Silver-White, NE Silver-White)
  // ============================================================================

  buildMainWarehouse({
    zoneId: 'warehouse_nw',
    cx: -9.8,
    cz: -18.5,
    width: 12.6,
    depth: 17.6,
    wallH: 4.5,
    ridgeH: 2.3,
    wallMat: mats.maroonWall,
    roofMat: mats.maroonRoof,
    hasRoofVents: false,
    doorOnWest: true,
    doorOnEast: true,
  });

  buildMainWarehouse({
    zoneId: 'warehouse_sw',
    cx: -9.8,
    cz: 6.8,
    width: 13.4,
    depth: 22.0,
    wallH: 4.9,
    ridgeH: 2.5,
    wallMat: mats.warehouseWall,
    roofMat: mats.warehouseRoof,
    hasRoofVents: true,
    doorOnWest: true,
    doorOnEast: true,
  });

  buildMainWarehouse({
    zoneId: 'warehouse_ne',
    cx: 12.6,
    cz: -20.8,
    width: 13.4,
    depth: 20.6,
    wallH: 4.9,
    ridgeH: 2.5,
    wallMat: mats.warehouseWall,
    roofMat: mats.warehouseRoof,
    hasRoofVents: true,
    doorOnWest: true,
    doorOnEast: false,
  });

  // ============================================================================
  // 3. NORTH-WEST AUXILIARY SHED (shed_nw) & EAST TOILET BLOCK (toilet_block)
  // ============================================================================

  const shedGroup = new THREE.Group();
  const shX = -17.2;
  const shZ = -31.8;
  const shW = 5.0;
  const shD = 3.6;
  const shH = 2.4;

  const shPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(shW + 0.4, 0.2, shD + 0.4)),
    mats.concreteCurb,
  );
  shPlinth.position.set(shX, 0.14, shZ);
  const shBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(shW, shH, shD)), mats.houseWall);
  shBody.position.set(shX, 0.24 + shH / 2, shZ);
  const shDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.1, 1.85, 0.12)),
    mats.darkWoodDoor,
  );
  shDoor.position.set(shX, 1.18, shZ + shD / 2 + 0.04);
  shedGroup.add(shPlinth, shBody, shDoor);

  const shRoofGroup = new THREE.Group();
  shRoofGroup.position.set(shX, 0.24 + shH, shZ);
  const shFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(shW + 0.85, 0.14, shD + 0.85)),
    mats.fasciaWhite,
  );
  const shHip = addShadowMesh(
    trackGeo(createHippedRoofGeometry(shW, shD, 1.4, 0.45)),
    mats.darkTerracottaRoof,
  );
  shHip.position.y = 0.06;
  shRoofGroup.add(shFascia, shHip);
  shedGroup.add(shRoofGroup);
  roofLiftGroups.push({ group: shRoofGroup, baseY: 0.24 + shH, liftAmount: 3.0 });

  tagZone(shedGroup, 'shed_nw');
  interactiveTargets.push(shedGroup);
  group.add(shedGroup);

  // East Toilet / Utility Block (South of NE Warehouse)
  const toiletGroup = new THREE.Group();
  const tbX = 18.0;
  const tbZ = -5.4;
  const tbW = 4.8;
  const tbD = 3.8;
  const tbH = 2.5;

  const tbBase = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(tbW + 0.5, 0.24, tbD + 0.5)),
    mats.concreteDark,
  );
  tbBase.position.set(tbX, 0.15, tbZ);
  const tbBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(tbW, tbH, tbD)), mats.houseWall);
  tbBody.position.set(tbX, 0.27 + tbH / 2, tbZ);
  toiletGroup.add(tbBase, tbBody);

  for (const dx of [-1.1, 1.1]) {
    const td = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.9, 1.85, 0.12)),
      mats.darkWoodDoor,
    );
    td.position.set(tbX + dx, 1.2, tbZ + tbD / 2 + 0.04);
    toiletGroup.add(td);
  }

  const tbRoofGroup = new THREE.Group();
  tbRoofGroup.position.set(tbX, 0.27 + tbH, tbZ);
  const tbFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(tbW + 0.85, 0.14, tbD + 0.85)),
    mats.fasciaWhite,
  );
  const tbHip = addShadowMesh(
    trackGeo(createHippedRoofGeometry(tbW, tbD, 1.45, 0.45)),
    mats.darkTerracottaRoof,
  );
  tbHip.position.y = 0.06;
  tbRoofGroup.add(tbFascia, tbHip);
  toiletGroup.add(tbRoofGroup);
  roofLiftGroups.push({ group: tbRoofGroup, baseY: 0.27 + tbH, liftAmount: 3.0 });

  tagZone(toiletGroup, 'toilet_block');
  interactiveTargets.push(toiletGroup);
  group.add(toiletGroup);

  // ============================================================================
  // 4. EAST MUSHOLA (mushola) BESIDE PARKING LOT
  // ============================================================================

  const musholaGroup = new THREE.Group();
  const muX = 18.0;
  const muZ = 4.2;
  const muW = 4.6;
  const muD = 4.6;
  const muH = 2.8;

  const muCurb = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(6.4, 0.12, 6.4)),
    mats.concreteCurb,
    false,
    true,
  );
  muCurb.position.set(muX, 0.08, muZ);
  const muPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(muW + 0.5, 0.3, muD + 0.5)),
    mats.concreteLight,
  );
  muPlinth.position.set(muX, 0.2, muZ);
  const muBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(muW, muH, muD)), mats.houseWall);
  muBody.position.set(muX, 0.35 + muH / 2, muZ);
  const muDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.15, 1.9, 0.14)),
    mats.darkWoodDoor,
  );
  muDoor.position.set(muX - muW / 2 - 0.04, 1.3, muZ);
  muDoor.rotation.y = Math.PI / 2;
  const muWin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.2, 1.0, 0.12)),
    mats.windowGlass,
  );
  muWin.position.set(muX, 1.65, muZ + muD / 2 + 0.04);
  musholaGroup.add(muCurb, muPlinth, muBody, muDoor, muWin);

  const muRoofGroup = new THREE.Group();
  muRoofGroup.position.set(muX, 0.35 + muH, muZ);
  const muFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(muW + 1.0, 0.14, muD + 1.0)),
    mats.fasciaWhite,
  );
  const muHip1 = addShadowMesh(
    trackGeo(createHippedRoofGeometry(muW, muD, 1.65, 0.55)),
    mats.darkTerracottaRoof,
  );
  muHip1.position.y = 0.06;
  const muHip2 = addShadowMesh(
    trackGeo(createHippedRoofGeometry(2.1, 2.1, 0.95, 0.25)),
    mats.darkTerracottaRoof,
  );
  muHip2.position.y = 1.45;
  const muFinial = addShadowMesh(
    trackGeo(new THREE.SphereGeometry(0.24, 12, 10)),
    mats.steelSilver,
  );
  muFinial.position.y = 2.55;
  muRoofGroup.add(muFascia, muHip1, muHip2, muFinial);
  musholaGroup.add(muRoofGroup);
  roofLiftGroups.push({ group: muRoofGroup, baseY: 0.35 + muH, liftAmount: 3.4 });

  const muLight = new THREE.PointLight(0xffcb7d, 0, 10, 1.8);
  muLight.position.set(muX - 2.4, 2.4, muZ);
  musholaGroup.add(muLight);
  nightPointLights.push(muLight);

  tagZone(musholaGroup, 'mushola');
  interactiveTargets.push(musholaGroup);
  group.add(musholaGroup);

  // ============================================================================
  // 5. MAIN L-SHAPED ADMINISTRATION OFFICE (office_main) + FLAGPOLE MONUMENT
  // ============================================================================

  const officeGroup = new THREE.Group();
  const ofX = 15.2;
  const ofZ = 16.5;
  const ofW = 11.4;
  const ofD = 6.2;
  const ofH = 3.1;

  // Raised garden bed island under Office
  const ofBed = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(16.6, 0.14, 11.8)),
    mats.concreteCurb,
    false,
    true,
  );
  ofBed.position.set(14.0, 0.09, 17.2);
  officeGroup.add(ofBed);

  // Main Office Block
  const ofPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ofW + 0.5, 0.34, ofD + 0.5)),
    mats.concreteDark,
  );
  ofPlinth.position.set(ofX, 0.22, ofZ);
  const ofBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(ofW, ofH, ofD)), mats.houseWall);
  ofBody.position.set(ofX, 0.39 + ofH / 2, ofZ);
  officeGroup.add(ofPlinth, ofBody);

  // West Wing Projection (matches left-side wing in reference image)
  const wgX = 8.4;
  const wgZ = 16.2;
  const wgW = 3.8;
  const wgD = 4.2;
  const wgPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wgW + 0.4, 0.34, wgD + 0.4)),
    mats.concreteDark,
  );
  wgPlinth.position.set(wgX, 0.22, wgZ);
  const wgBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(wgW, ofH, wgD)), mats.houseWall);
  wgBody.position.set(wgX, 0.39 + ofH / 2, wgZ);
  officeGroup.add(wgPlinth, wgBody);

  // Front Entrance Portico & Steps
  const prX = 13.5;
  const prZ = ofZ + ofD / 2 + 1.5;
  const prFloor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.34, 3.0)),
    mats.concreteLight,
  );
  prFloor.position.set(prX, 0.22, prZ);
  const prStep = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.2, 0.16, 0.7)),
    mats.concreteCurb,
  );
  prStep.position.set(prX, 0.12, prZ + 1.75);
  const prDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.75, 2.2, 0.14)),
    mats.darkWoodDoor,
  );
  prDoor.position.set(prX, 1.5, ofZ + ofD / 2 + 0.04);
  officeGroup.add(prFloor, prStep, prDoor);
  for (const cx of [-1.55, 1.55]) {
    const col = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.24, ofH - 0.1, 0.24)),
      mats.fasciaWhite,
    );
    col.position.set(prX + cx, 0.39 + (ofH - 0.1) / 2, prZ + 1.2);
    officeGroup.add(col);
  }

  // Front & West Wing Windows
  for (const wx of [10.8, 16.5, 18.4, 20.0]) {
    const wf = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(1.25, 1.2, 0.1)),
      mats.windowFrame,
    );
    wf.position.set(wx, 1.85, ofZ + ofD / 2 + 0.04);
    const wg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.05, 1.0, 0.12)),
      mats.windowGlass,
    );
    wg.position.set(wx, 1.85, ofZ + ofD / 2 + 0.05);
    officeGroup.add(wf, wg);
  }
  const wingWin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.4, 1.05, 0.12)),
    mats.windowGlass,
  );
  wingWin.position.set(wgX, 1.85, wgZ + wgD / 2 + 0.05);
  officeGroup.add(wingWin);

  // Liftable Multi-Section Orange-Terracotta Office Roof
  const ofRoofGroup = new THREE.Group();
  ofRoofGroup.position.set(0, 0.39 + ofH, 0);

  const mainFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ofW + 1.15, 0.16, ofD + 1.15)),
    mats.fasciaWhite,
  );
  mainFascia.position.set(ofX, 0, ofZ);
  const mainHip = addShadowMesh(
    trackGeo(createHippedRoofGeometry(ofW, ofD, 2.6, 0.6)),
    mats.officeTerracottaRoof,
  );
  mainHip.position.set(ofX, 0.08, ofZ);

  const wingFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wgW + 0.9, 0.16, wgD + 0.9)),
    mats.fasciaWhite,
  );
  wingFascia.position.set(wgX, -0.05, wgZ);
  const wingHip = addShadowMesh(
    trackGeo(createHippedRoofGeometry(wgW, wgD, 1.75, 0.48)),
    mats.officeTerracottaRoof,
  );
  wingHip.position.set(wgX, 0.03, wgZ);

  const porticoFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(4.2, 0.16, 3.6)),
    mats.fasciaWhite,
  );
  porticoFascia.position.set(prX, -0.05, prZ);
  const porticoHip = addShadowMesh(
    trackGeo(createHippedRoofGeometry(3.8, 3.2, 1.85, 0.45)),
    mats.officeTerracottaRoof,
  );
  porticoHip.position.set(prX, 0.03, prZ);

  ofRoofGroup.add(mainFascia, mainHip, wingFascia, wingHip, porticoFascia, porticoHip);
  officeGroup.add(ofRoofGroup);
  roofLiftGroups.push({ group: ofRoofGroup, baseY: 0.39 + ofH, liftAmount: 4.0 });

  const ofLight = new THREE.PointLight(0xffcb7d, 0, 14, 1.8);
  ofLight.position.set(prX, 2.7, prZ);
  officeGroup.add(ofLight);
  nightPointLights.push(ofLight);

  tagZone(officeGroup, 'office_main');
  interactiveTargets.push(officeGroup);
  group.add(officeGroup);

  // Flagpole Monument (South-East Front Lawn in front of Office)
  const flagX = 16.8;
  const flagZ = 28.6;
  const flagCurb = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.6, 0.22, 2.6)),
    mats.concreteCurb,
  );
  flagCurb.position.set(flagX, 0.14, flagZ);
  const flagSoil = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.0, 0.25, 2.0)),
    mats.lawn,
  );
  flagSoil.position.set(flagX, 0.16, flagZ);
  const flagPole = addShadowMesh(
    trackGeo(new THREE.CylinderGeometry(0.05, 0.08, 7.2, 10)),
    mats.steelSilver,
  );
  flagPole.position.set(flagX, 3.75, flagZ);
  const flagClothGeo = trackGeo(new THREE.PlaneGeometry(1.75, 1.0, 8, 2));
  const flagCloth = addShadowMesh(flagClothGeo, mats.redWhiteFlag);
  flagCloth.position.set(flagX + 0.9, 6.75, flagZ);
  group.add(flagCurb, flagSoil, flagPole, flagCloth);

  // ============================================================================
  // 6. SOUTH POS SATPAM (pos_satpam) & PERIMETER FENCE + MAIN GATE (main_gate)
  // ============================================================================

  const satpamGroup = new THREE.Group();
  const spX = -0.3;
  const spZ = 33.1;
  const spW = 3.8;
  const spD = 3.0;
  const spH = 2.45;

  const spPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW + 0.4, 0.22, spD + 0.4)),
    mats.concreteCurb,
  );
  spPlinth.position.set(spX, 0.14, spZ);
  const spBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(spW, spH, spD)), mats.houseWall);
  spBody.position.set(spX, 0.25 + spH / 2, spZ);
  const spWinFrame = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.8, 1.05, 0.12)),
    mats.windowFrame,
  );
  spWinFrame.position.set(spX, 1.5, spZ + spD / 2 + 0.04);
  const spWinGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.6, 0.85, 0.14)),
    mats.windowGlass,
  );
  spWinGlass.position.set(spX, 1.5, spZ + spD / 2 + 0.05);
  satpamGroup.add(spPlinth, spBody, spWinFrame, spWinGlass);

  const spRoofGroup = new THREE.Group();
  spRoofGroup.position.set(spX, 0.25 + spH, spZ);
  const spFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW + 0.8, 0.14, spD + 0.8)),
    mats.fasciaWhite,
  );
  const spHip = addShadowMesh(
    trackGeo(createHippedRoofGeometry(spW, spD, 1.35, 0.45)),
    mats.darkTerracottaRoof,
  );
  spHip.position.y = 0.06;
  spRoofGroup.add(spFascia, spHip);
  satpamGroup.add(spRoofGroup);
  roofLiftGroups.push({ group: spRoofGroup, baseY: 0.25 + spH, liftAmount: 3.0 });

  const spLight = new THREE.PointLight(0xffcb7d, 0, 9, 1.8);
  spLight.position.set(spX, 2.2, spZ + spD / 2 + 0.5);
  satpamGroup.add(spLight);
  nightPointLights.push(spLight);

  tagZone(satpamGroup, 'pos_satpam');
  interactiveTargets.push(satpamGroup);
  group.add(satpamGroup);

  // Perimeter Walls & South Iron Picket Fence
  const fenceGroup = new THREE.Group();
  const wallH = 2.05;
  const addSolidWall = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const wall = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.28, wallH, len)),
      mats.concreteCurb,
    );
    wall.position.set((x1 + x2) / 2, wallH / 2, (z1 + z2) / 2);
    wall.rotation.y = angle;
    fenceGroup.add(wall);

    const posts = Math.max(2, Math.round(len / 4.2));
    const postGeo = trackGeo(new THREE.BoxGeometry(0.38, wallH + 0.18, 0.38));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const post = addShadowMesh(postGeo, mats.concreteLight);
      post.position.set(x1 + dx * t, (wallH + 0.18) / 2, z1 + dz * t);
      fenceGroup.add(post);
    }
  };
  addSolidWall(-24.8, -35.5, 24.8, -35.5);
  addSolidWall(-24.8, -35.5, -24.8, 34.4);
  addSolidWall(24.8, -35.5, 24.8, 34.4);

  // South front picket fence sections
  const addFrontFenceSection = (xStart: number, xEnd: number) => {
    const len = Math.abs(xEnd - xStart);
    const cx = (xStart + xEnd) / 2;
    const baseWall = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(len, 0.65, 0.26)),
      mats.concreteLight,
    );
    baseWall.position.set(cx, 0.35, 34.4);
    const topRail = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(len, 0.06, 0.06)),
      mats.wroughtIron,
    );
    topRail.position.set(cx, 1.8, 34.4);
    fenceGroup.add(baseWall, topRail);

    const spans = Math.max(1, Math.round(len / 3.4));
    const pGeo = trackGeo(new THREE.BoxGeometry(0.36, 2.0, 0.36));
    for (let i = 0; i <= spans; i++) {
      const px = xStart + (xEnd - xStart) * (i / spans);
      const pillar = addShadowMesh(pGeo, mats.concreteLight);
      pillar.position.set(px, 1.0, 34.4);
      fenceGroup.add(pillar);
    }

    const barCount = Math.floor(len / 0.24);
    const barGeo = trackGeo(new THREE.BoxGeometry(0.03, 1.2, 0.03));
    const barInst = new THREE.InstancedMesh(barGeo, mats.wroughtIron, barCount);
    barInst.castShadow = true;
    const dObj = new THREE.Object3D();
    for (let i = 0; i < barCount; i++) {
      dObj.position.set(xStart + 0.14 + i * (len / barCount), 1.25, 34.4);
      dObj.updateMatrix();
      barInst.setMatrixAt(i, dObj.matrix);
    }
    barInst.instanceMatrix.needsUpdate = true;
    barInst.computeBoundingSphere();
    fenceGroup.add(barInst);
  };

  addFrontFenceSection(-24.8, -2.3);
  addFrontFenceSection(7.5, 24.8);
  group.add(fenceGroup);

  // Main Gate (x = +4.6, z = +34.4)
  const gateGroup = new THREE.Group();
  for (const gx of [1.7, 7.5]) {
    const gPil = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.85, 2.5, 0.85)),
      mats.concreteLight,
    );
    gPil.position.set(gx, 1.25, 34.4);
    const gCap = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(1.05, 0.2, 1.05)),
      mats.concreteCurb,
    );
    gCap.position.set(gx, 2.6, 34.4);
    gateGroup.add(gPil, gCap);
  }

  const gateLeafW = 2.65;
  const createGateLeaf = (isRight: boolean) => {
    const leaf = new THREE.Group();
    const dir = isRight ? -1 : 1;
    const topR = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(gateLeafW, 0.08, 0.07)),
      mats.wroughtIron,
    );
    topR.position.set((dir * gateLeafW) / 2, 1.75, 0);
    const botR = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(gateLeafW, 0.08, 0.07)),
      mats.wroughtIron,
    );
    botR.position.set((dir * gateLeafW) / 2, 0.35, 0);
    leaf.add(topR, botR);
    const barGeo = trackGeo(new THREE.BoxGeometry(0.035, 1.4, 0.035));
    for (let i = 1; i <= 10; i++) {
      const b = addShadowMesh(barGeo, mats.wroughtIron);
      b.position.set(dir * gateLeafW * (i / 11), 1.05, 0);
      leaf.add(b);
    }
    return leaf;
  };
  const leftGatePivot = new THREE.Group();
  leftGatePivot.position.set(1.95, 0, 34.4);
  leftGatePivot.add(createGateLeaf(false));
  const rightGatePivot = new THREE.Group();
  rightGatePivot.position.set(7.25, 0, 34.4);
  rightGatePivot.add(createGateLeaf(true));

  const gateHitBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.8, 2.6, 2.2)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  gateHitBox.position.set(4.6, 1.3, 34.4);
  gateGroup.add(leftGatePivot, rightGatePivot, gateHitBox);

  tagZone(gateGroup, 'main_gate');
  interactiveTargets.push(gateGroup);
  group.add(gateGroup);

  // ============================================================================
  // 7. STREETLAMPS, TROPICAL PALMS & INSTANCED SHADE TREES / SHRUBS
  // ============================================================================

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8));
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.16, 10, 8));
  for (const [lx, lz] of [
    [-2.0, 22.0],
    [-2.0, 6.0],
    [-2.0, -10.0],
    [-2.0, -24.0],
    [5.0, 12.0],
    [5.0, -6.0],
  ]) {
    const pole = addShadowMesh(poleGeo, mats.steelSilver);
    pole.position.set(lx, 2.2, lz);
    const bulb = new THREE.Mesh(bulbGeo, mats.lampBulb);
    bulb.position.set(lx + (lx < 0 ? 0.25 : -0.25), 4.45, lz);
    group.add(pole, bulb);
  }

  // Tropical Palm Trees (visible along West border, NW corner, Toilet & SE Flagpole Garden)
  const addPalmTree = (px: number, pz: number, height: number) => {
    const palm = new THREE.Group();
    const trunk = addShadowMesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.2, height, 7)),
      mats.treeTrunk,
    );
    trunk.position.y = height / 2;
    palm.add(trunk);

    const frondGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.06, 2.1));
    for (let i = 0; i < 7; i++) {
      const frond = addShadowMesh(frondGeo, mats.lawn);
      const ang = (i / 7) * Math.PI * 2;
      frond.position.set(Math.sin(ang) * 0.95, height - 0.1, Math.cos(ang) * 0.95);
      frond.rotation.y = ang;
      frond.rotation.x = -0.35;
      palm.add(frond);
    }
    palm.position.set(px, 0.05, pz);
    group.add(palm);
  };
  addPalmTree(-22.2, -29.0, 4.8);
  addPalmTree(-22.2, -16.5, 4.4);
  addPalmTree(-22.4, 10.5, 4.5);
  addPalmTree(22.2, -9.5, 4.2);
  addPalmTree(11.8, 28.8, 3.8);
  addPalmTree(20.2, 26.2, 4.2);

  // Instanced Canopy Trees around perimeter & garden beds
  const treeCoords: [number, number, number][] = [
    // North perimeter
    [-22.6, -33.5, 1.15],
    [-11.5, -33.6, 1.1],
    [-5.5, -33.6, 1.05],
    [1.5, -33.6, 1.15],
    [10.5, -33.6, 1.1],
    [18.5, -33.6, 1.2],
    [22.8, -33.0, 1.15],
    // West border
    [-22.8, -24.5, 1.15],
    [-22.8, -20.5, 1.1],
    [-22.8, -12.0, 1.2],
    [-22.8, -6.5, 1.1],
    [-22.8, -1.0, 1.15],
    [-22.8, 4.5, 1.1],
    [-22.8, 15.5, 1.15],
    [-22.8, 21.5, 1.2],
    [-22.6, 27.5, 1.2],
    // East border
    [22.8, -28.0, 1.15],
    [22.8, -22.0, 1.1],
    [22.8, -16.0, 1.2],
    [22.8, -3.5, 1.1],
    [22.8, 3.0, 1.15],
    [22.8, 9.5, 1.1],
    [22.8, 16.5, 1.2],
    [22.8, 22.5, 1.15],
    [22.8, 30.5, 1.2],
    // South-West lawn
    [-20.5, 31.5, 1.25],
    [-15.0, 31.8, 1.2],
    [-9.5, 31.5, 1.1],
    [-4.5, 31.5, 1.15],
    // South-East garden & around parking lot
    [8.2, -2.0, 1.05],
    [12.2, -2.0, 1.0],
    [9.4, 26.2, 1.1],
    [14.2, 26.5, 0.95],
    [20.5, 30.8, 1.1],
  ];

  const treeCount = treeCoords.length;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.29, 2.2, 7));
  trunkGeo.translate(0, 1.1, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.treeTrunk, treeCount);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;

  const puffsPerTree = 4;
  const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(1.16, 1));
  const canopyInst = new THREE.InstancedMesh(
    canopyGeo,
    mats.treeCanopy,
    treeCount * puffsPerTree,
  );
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  const treeData: TreeInstanceData[] = [];
  const dummy = new THREE.Object3D();
  const tRand = seededRandom(507);
  const leafPalette = [
    new THREE.Color(0x4b7b21),
    new THREE.Color(0x5b8e28),
    new THREE.Color(0x6da131),
    new THREE.Color(0x3f6b1b),
  ];
  const puffOffsets: [number, number, number, number][] = [
    [0, 2.85, 0, 1.16],
    [-0.65, 2.35, 0.45, 0.88],
    [0.65, 2.4, 0.35, 0.86],
    [0.05, 2.45, -0.62, 0.9],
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

  // Ornamental Shrubs along warehouse skirts, south fence & office garden
  const shrubCoords: [number, number, number][] = [
    [-14.5, 18.2, 0.6],
    [-11.5, 18.2, 0.62],
    [-8.5, 18.2, 0.62],
    [-5.5, 18.2, 0.6],
    [8.2, -9.8, 0.62],
    [11.5, -9.8, 0.65],
    [14.8, -9.8, 0.62],
    [7.2, 22.8, 0.65],
    [10.2, 22.8, 0.68],
    [16.8, 22.8, 0.65],
    [19.8, 22.8, 0.65],
    [10.5, 32.8, 0.62],
    [14.0, 32.8, 0.65],
    [18.5, 32.8, 0.62],
    [21.8, 32.8, 0.6],
  ];
  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.62, 1));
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

  // Small flowering garden accent bushes in SE lawn
  for (const [fx, fz] of [
    [12.0, 27.6],
    [20.8, 28.8],
  ]) {
    const fl = addShadowMesh(trackGeo(new THREE.DodecahedronGeometry(0.55, 1)), mats.flowerAccent);
    fl.position.set(fx, 0.38, fz);
    group.add(fl);
  }

  // ============================================================================
  // 8. INTERACTIVE ZONE BOUNDS & 3D SELECTION / HOVER HIGHLIGHT FRAMES
  // ============================================================================

  const zoneBounds: Record<TuoyZoneId, ComplexZoneFocus> = {
    shed_nw: {
      zoneId: 'shed_nw',
      center: new THREE.Vector3(-17.2, 1.5, -31.8),
      size: new THREE.Vector3(6.4, 0.1, 5.0),
      cameraOffset: [10, 9, 12],
    },
    warehouse_nw: {
      zoneId: 'warehouse_nw',
      center: new THREE.Vector3(-9.8, 2.8, -18.5),
      size: new THREE.Vector3(14.8, 0.1, 19.6),
      cameraOffset: [18, 16, 22],
    },
    warehouse_sw: {
      zoneId: 'warehouse_sw',
      center: new THREE.Vector3(-9.8, 3.0, 6.8),
      size: new THREE.Vector3(15.6, 0.1, 24.0),
      cameraOffset: [19, 17, 24],
    },
    warehouse_ne: {
      zoneId: 'warehouse_ne',
      center: new THREE.Vector3(12.6, 3.0, -20.8),
      size: new THREE.Vector3(15.6, 0.1, 22.6),
      cameraOffset: [-18, 17, 23],
    },
    toilet_block: {
      zoneId: 'toilet_block',
      center: new THREE.Vector3(18.0, 1.6, -5.4),
      size: new THREE.Vector3(6.4, 0.1, 5.2),
      cameraOffset: [-11, 9, 12],
    },
    mushola: {
      zoneId: 'mushola',
      center: new THREE.Vector3(18.0, 2.2, 4.2),
      size: new THREE.Vector3(6.8, 0.1, 6.8),
      cameraOffset: [-11, 10, 12],
    },
    office_main: {
      zoneId: 'office_main',
      center: new THREE.Vector3(14.0, 2.4, 17.2),
      size: new THREE.Vector3(17.2, 0.1, 12.6),
      cameraOffset: [-16, 14, 18],
    },
    pos_satpam: {
      zoneId: 'pos_satpam',
      center: new THREE.Vector3(-0.3, 1.5, 33.1),
      size: new THREE.Vector3(5.0, 0.1, 4.2),
      cameraOffset: [8, 8, 12],
    },
    main_gate: {
      zoneId: 'main_gate',
      center: new THREE.Vector3(4.6, 1.4, 34.4),
      size: new THREE.Vector3(7.4, 0.1, 2.8),
      cameraOffset: [0, 8, 15],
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
    const b = zoneBounds[zoneId as TuoyZoneId];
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

  let gateAngle = initialGateOpen ? Math.PI * 0.48 : 0;
  let doorOpenAmt = initialDoorsOpen ? 1 : 0;
  let roofLiftAmt = 0;

  leftGatePivot.rotation.y = gateAngle;
  rightGatePivot.rotation.y = -gateAngle;

  const _windDummy = new THREE.Object3D();
  const _cosCache = { c: 1, s: 0 };

  function update(elapsedSeconds: number, deltaSeconds: number) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.08);

    gateAngle = THREE.MathUtils.damp(gateAngle, targetGateOpen ? Math.PI * 0.48 : 0, 6.5, dt);
    leftGatePivot.rotation.y = gateAngle;
    rightGatePivot.rotation.y = -gateAngle;

    doorOpenAmt = THREE.MathUtils.damp(doorOpenAmt, targetDoorsOpen ? 1 : 0, 6.0, dt);
    for (const rd of rollDoors) {
      rd.mesh.scale.y = THREE.MathUtils.lerp(rd.closedScaleY, 0.08, doorOpenAmt);
      rd.mesh.position.y = THREE.MathUtils.lerp(rd.closedY, rd.openY, doorOpenAmt);
    }

    roofLiftAmt = THREE.MathUtils.damp(roofLiftAmt, targetRoofLift, 5.5, dt);
    for (const rl of roofLiftGroups) {
      rl.group.position.y = rl.baseY + roofLiftAmt * rl.liftAmount;
    }

    // Gentle flag flutter in breeze
    flagCloth.rotation.y = Math.sin(elapsedSeconds * 2.8) * 0.14;

    // Gentle tree foliage sway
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
    setPaddyVisible: () => {
      // GD Tuoy complex does not have an open paddy drying court
    },
    setNightFactor: (factor: number) => {
      const nf = THREE.MathUtils.clamp(factor, 0, 1);
      mats.windowGlass.emissiveIntensity = nf * 1.4;
      mats.lampBulb.emissiveIntensity = 0.1 + nf * 2.4;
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
