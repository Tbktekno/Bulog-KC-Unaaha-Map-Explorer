/**
 * gudang_srg_pemda.ts
 * ---------------------------------------------------------------------------
 * Standalone, zero-external-asset 3D Rice Warehouse Compound module for Three.js.
 * Faithful architectural 3D recreation of the SRG Pemda Konawe complex
 * with per-building interactive picking, hover/selection highlights,
 * animated roll-up doors, swinging main gate, cutaway roof lift, and night mode.
 */
import * as THREE from 'three';
import type { Complex3DInstance, Complex3DOptions, ComplexZoneFocus } from './warehouseComplexRegistry';

export type KompleksZoneId =
  | 'warehouse'
  | 'drying_court'
  | 'pavilion'
  | 'house_north'
  | 'house_mid'
  | 'house_south'
  | 'main_gate';

export type Kompleks3DOptions = Complex3DOptions;
export type KompleksZoneHighlightTarget = ComplexZoneFocus;
export type Kompleks3DInstance = Complex3DInstance;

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

function createCompoundTextures(maxAnisotropy: number) {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Corrugated Roof (bright silver-white steel)
  const [roofColCanvas, roofColCtx] = makeCanvas(512, 512);
  const [roofBumpCanvas, roofBumpCtx] = makeCanvas(512, 512);
  const ribs = 32;
  const ribW = 512 / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const grad = roofColCtx.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#cfd6df');
    grad.addColorStop(0.28, '#eef2f7');
    grad.addColorStop(0.55, '#ffffff');
    grad.addColorStop(0.85, '#d8dfe8');
    grad.addColorStop(1, '#c5ced8');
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
  roofColCtx.strokeStyle = 'rgba(100, 116, 139, 0.2)';
  roofColCtx.lineWidth = 2;
  for (let y = 128; y < 512; y += 128) {
    roofColCtx.beginPath();
    roofColCtx.moveTo(0, y);
    roofColCtx.lineTo(512, y);
    roofColCtx.stroke();
  }
  const corrugatedRoofMap = track(finalizeTexture(roofColCanvas, true, aniso, 4, 4));
  const corrugatedRoofBump = track(finalizeTexture(roofBumpCanvas, false, aniso, 4, 4));

  // 2. Corrugated Wall
  const [wallColCanvas, wallColCtx] = makeCanvas(512, 512);
  const [wallBumpCanvas, wallBumpCtx] = makeCanvas(512, 512);
  const wallRibs = 28;
  const wRibW = 512 / wallRibs;
  for (let i = 0; i < wallRibs; i++) {
    const x = i * wRibW;
    const grad = wallColCtx.createLinearGradient(x, 0, x + wRibW, 0);
    grad.addColorStop(0, '#c8cfd9');
    grad.addColorStop(0.3, '#e5e9f0');
    grad.addColorStop(0.55, '#f1f4f8');
    grad.addColorStop(0.85, '#d2d8e2');
    grad.addColorStop(1, '#bec6d1');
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

  // 3. Burgundy / Terracotta Genteng Roof Tiles
  const [tileCanvas, tileCtx] = makeCanvas(512, 512);
  const [tileBumpCanvas, tileBumpCtx] = makeCanvas(512, 512);
  const randTile = seededRandom(42);
  const cols = 18;
  const rows = 16;
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * rh;
      const shade = Math.floor((randTile() - 0.5) * 14);
      const baseR = 114 + shade;
      const baseG = 42 + Math.floor(shade * 0.4);
      const baseB = 40 + Math.floor(shade * 0.4);
      const g = tileCtx.createLinearGradient(x, y, x + cw, y);
      g.addColorStop(0, `rgb(${baseR - 22},${baseG - 10},${baseB - 10})`);
      g.addColorStop(0.42, `rgb(${baseR + 12},${baseG + 6},${baseB + 6})`);
      g.addColorStop(0.75, `rgb(${baseR},${baseG},${baseB})`);
      g.addColorStop(1, `rgb(${baseR - 28},${baseG - 12},${baseB - 12})`);
      tileCtx.fillStyle = g;
      tileCtx.fillRect(x, y, cw + 0.5, rh + 0.5);

      tileCtx.fillStyle = 'rgba(28, 10, 10, 0.38)';
      tileCtx.fillRect(x, y + rh - 3, cw, 3);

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
  const terracottaTileMap = track(finalizeTexture(tileCanvas, true, aniso, 2.5, 2.5));
  const terracottaTileBump = track(finalizeTexture(tileBumpCanvas, false, aniso, 2.5, 2.5));

  // 4. Warm Light-Beige Courtyard Concrete Paving (matches reference image driveway)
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
    const v = 210 + Math.floor(randPave() * 32);
    paverCtx.fillStyle = `rgba(${v}, ${v - 9}, ${v - 20}, 0.22)`;
    paverCtx.fillRect(px, py, sz, sz);
  }
  paverCtx.strokeStyle = 'rgba(138, 124, 106, 0.34)';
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
  const courtyardConcreteMap = track(finalizeTexture(paverCanvas, true, aniso, 5, 8));
  const courtyardConcreteBump = track(finalizeTexture(paverBumpCanvas, false, aniso, 5, 8));

  // 5. Drying Court Segmented Concrete Bays (matches asymmetric grid in reference)
  const [dryCanvas, dryCtx] = makeCanvas(1024, 1024);
  const [dryBumpCanvas, dryBumpCtx] = makeCanvas(1024, 1024);
  dryCtx.fillStyle = '#e7dfd1';
  dryCtx.fillRect(0, 0, 1024, 1024);
  dryBumpCtx.fillStyle = '#dcdcdc';
  dryBumpCtx.fillRect(0, 0, 1024, 1024);

  const randDry = seededRandom(307);
  for (let i = 0; i < 14000; i++) {
    const px = randDry() * 1024;
    const py = randDry() * 1024;
    const sz = 1 + randDry() * 3.2;
    const v = 205 + Math.floor(randDry() * 32);
    dryCtx.fillStyle = `rgba(${v}, ${v - 9}, ${v - 20}, 0.24)`;
    dryCtx.fillRect(px, py, sz, sz);
  }
  const drawGroove = (x1: number, y1: number, x2: number, y2: number) => {
    dryCtx.strokeStyle = '#927e66';
    dryCtx.lineWidth = 7;
    dryCtx.beginPath();
    dryCtx.moveTo(x1 * 1024, y1 * 1024);
    dryCtx.lineTo(x2 * 1024, y2 * 1024);
    dryCtx.stroke();

    dryBumpCtx.strokeStyle = '#383838';
    dryBumpCtx.lineWidth = 9;
    dryBumpCtx.beginPath();
    dryBumpCtx.moveTo(x1 * 1024, y1 * 1024);
    dryBumpCtx.lineTo(x2 * 1024, y2 * 1024);
    dryBumpCtx.stroke();
  };
  for (const vx of [0.22, 0.52, 0.8]) {
    drawGroove(vx, 0, vx, 1);
  }
  drawGroove(0, 0.34, 0.22, 0.34);
  drawGroove(0, 0.67, 0.22, 0.67);
  drawGroove(0.22, 0.24, 0.52, 0.24);
  drawGroove(0.22, 0.48, 0.52, 0.48);
  drawGroove(0.52, 0.16, 0.8, 0.16);
  drawGroove(0.52, 0.42, 0.8, 0.42);
  drawGroove(0.8, 0.3, 1.0, 0.3);
  drawGroove(0.8, 0.65, 1.0, 0.65);

  const dryingCourtMap = track(finalizeTexture(dryCanvas, true, aniso, 1, 1));
  const dryingCourtBump = track(finalizeTexture(dryBumpCanvas, false, aniso, 1, 1));

  // 6. Hazard Stripe (yellow & black dock bumpers)
  const [hazCanvas, hazCtx] = makeCanvas(256, 256);
  hazCtx.fillStyle = '#eab308';
  hazCtx.fillRect(0, 0, 256, 256);
  hazCtx.fillStyle = '#18181b';
  for (let i = -256; i < 512; i += 64) {
    hazCtx.beginPath();
    hazCtx.moveTo(i, 0);
    hazCtx.lineTo(i + 32, 0);
    hazCtx.lineTo(i - 224, 256);
    hazCtx.lineTo(i - 256, 256);
    hazCtx.closePath();
    hazCtx.fill();
  }
  const hazardStripeMap = track(finalizeTexture(hazCanvas, true, aniso, 4, 1));

  // 7. Lawn Grass
  const [lawnCanvas, lawnCtx] = makeCanvas(512, 512);
  lawnCtx.fillStyle = '#537a2b';
  lawnCtx.fillRect(0, 0, 512, 512);
  const randLawn = seededRandom(777);
  for (let i = 0; i < 18000; i++) {
    const gx = randLawn() * 512;
    const gy = randLawn() * 512;
    const tone = randLawn();
    lawnCtx.fillStyle =
      tone < 0.33
        ? 'rgba(108, 152, 50, 0.45)'
        : tone < 0.66
          ? 'rgba(68, 106, 32, 0.45)'
          : 'rgba(138, 174, 60, 0.35)';
    lawnCtx.fillRect(gx, gy, 2 + randLawn() * 3, 2 + randLawn() * 3);
  }
  const lawnMap = track(finalizeTexture(lawnCanvas, true, aniso, 6, 6));

  // 8. Golden Paddy Grain (optional toggle)
  const [paddyCanvas, paddyCtx] = makeCanvas(256, 256);
  paddyCtx.fillStyle = '#d4a338';
  paddyCtx.fillRect(0, 0, 256, 256);
  const randPaddy = seededRandom(888);
  for (let i = 0; i < 5500; i++) {
    const px = randPaddy() * 256;
    const py = randPaddy() * 256;
    paddyCtx.fillStyle =
      randPaddy() > 0.5 ? 'rgba(245, 206, 94, 0.65)' : 'rgba(168, 118, 28, 0.55)';
    paddyCtx.save();
    paddyCtx.translate(px, py);
    paddyCtx.rotate(randPaddy() * Math.PI);
    paddyCtx.fillRect(-2, -0.8, 4, 1.6);
    paddyCtx.restore();
  }
  const paddyGrainMap = track(finalizeTexture(paddyCanvas, true, aniso, 3, 3));

  // 9. Burlap Rice Sack
  const [sackCanvas, sackCtx] = makeCanvas(128, 128);
  sackCtx.fillStyle = '#d9c49e';
  sackCtx.fillRect(0, 0, 128, 128);
  sackCtx.strokeStyle = 'rgba(135, 108, 68, 0.28)';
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
  sackCtx.fillRect(18, 46, 92, 12);
  sackCtx.fillStyle = '#b91c1c';
  sackCtx.fillRect(18, 66, 92, 6);
  const burlapSackMap = track(finalizeTexture(sackCanvas, true, aniso, 1, 1));

  // 10. Radial Contact Shadow
  const [shadCanvas, shadCtx] = makeCanvas(256, 256);
  const radGrad = shadCtx.createRadialGradient(128, 128, 12, 128, 128, 126);
  radGrad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  radGrad.addColorStop(0.6, 'rgba(15, 23, 42, 0.16)');
  radGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shadCtx.fillStyle = radGrad;
  shadCtx.fillRect(0, 0, 256, 256);
  const radialShadowMap = new THREE.CanvasTexture(shadCanvas);
  radialShadowMap.colorSpace = THREE.SRGBColorSpace;
  radialShadowMap.needsUpdate = true;
  created.push(radialShadowMap);

  return {
    corrugatedRoofMap,
    corrugatedRoofBump,
    corrugatedWallMap,
    corrugatedWallBump,
    terracottaTileMap,
    terracottaTileBump,
    courtyardConcreteMap,
    courtyardConcreteBump,
    dryingCourtMap,
    dryingCourtBump,
    hazardStripeMap,
    lawnMap,
    paddyGrainMap,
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

function createCompoundMaterials(tex: ReturnType<typeof createCompoundTextures>) {
  const all: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const plinthWhite = reg(
    new THREE.MeshStandardMaterial({ color: 0xf6f7f9, roughness: 0.78, metalness: 0.03 }),
  );
  const concreteDark = reg(
    new THREE.MeshStandardMaterial({ color: 0x7c838d, roughness: 0.86, metalness: 0.05 }),
  );
  const concreteCurb = reg(
    new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.8, metalness: 0.04 }),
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
  const dryingCourt = reg(
    new THREE.MeshStandardMaterial({
      map: tex.dryingCourtMap,
      bumpMap: tex.dryingCourtBump,
      bumpScale: 0.055,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const drainGrate = reg(
    new THREE.MeshStandardMaterial({ color: 0x3b414a, roughness: 0.42, metalness: 0.72 }),
  );
  const lawn = reg(
    new THREE.MeshStandardMaterial({ map: tex.lawnMap, roughness: 0.94, metalness: 0.0 }),
  );
  const outerGroundMat = reg(
    new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.96, metalness: 0.0 }),
  );
  const wroughtIron = reg(
    new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.32, metalness: 0.82 }),
  );
  const fencePillarWhite = reg(
    new THREE.MeshStandardMaterial({ color: 0xedf0f4, roughness: 0.74, metalness: 0.04 }),
  );
  const fenceBaseDark = reg(
    new THREE.MeshStandardMaterial({ color: 0x363b42, roughness: 0.82, metalness: 0.08 }),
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
  const warehouseBlueTrim = reg(
    new THREE.MeshStandardMaterial({ color: 0x1e4e8c, roughness: 0.28, metalness: 0.62 }),
  );
  const rollShutter = reg(
    new THREE.MeshStandardMaterial({
      color: 0x262b33,
      bumpMap: tex.corrugatedWallBump,
      bumpScale: 0.07,
      roughness: 0.34,
      metalness: 0.68,
    }),
  );
  const hazardBumper = reg(
    new THREE.MeshStandardMaterial({ map: tex.hazardStripeMap, roughness: 0.45, metalness: 0.12 }),
  );
  const houseWall = reg(
    new THREE.MeshStandardMaterial({ color: 0xf1ebd9, roughness: 0.84, metalness: 0.02 }),
  );
  const houseRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.terracottaTileMap,
      bumpMap: tex.terracottaTileBump,
      bumpScale: 0.085,
      roughness: 0.54,
      metalness: 0.08,
    }),
  );
  const houseFascia = reg(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7, metalness: 0.05 }),
  );
  const darkWoodDoor = reg(
    new THREE.MeshStandardMaterial({ color: 0x3d281c, roughness: 0.52, metalness: 0.08 }),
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
  const pavilionRoof = reg(
    new THREE.MeshStandardMaterial({
      color: 0x4b93f7,
      bumpMap: tex.corrugatedRoofBump,
      bumpScale: 0.065,
      roughness: 0.35,
      metalness: 0.38,
    }),
  );
  const pavilionBeam = reg(
    new THREE.MeshStandardMaterial({ color: 0xeeeadc, roughness: 0.74, metalness: 0.08 }),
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
  const hedgeFoliage = reg(
    new THREE.MeshStandardMaterial({ color: 0x6b912b, roughness: 0.88, metalness: 0.0 }),
  );
  const paddyGrain = reg(
    new THREE.MeshStandardMaterial({ map: tex.paddyGrainMap, roughness: 0.9, metalness: 0.0 }),
  );
  const riceSack = reg(
    new THREE.MeshStandardMaterial({ map: tex.burlapSackMap, roughness: 0.9, metalness: 0.0 }),
  );
  const woodPallet = reg(
    new THREE.MeshStandardMaterial({ color: 0x9c7344, roughness: 0.85, metalness: 0.0 }),
  );
  const warehouseFloor = reg(
    new THREE.MeshStandardMaterial({ color: 0x525a65, roughness: 0.72, metalness: 0.12 }),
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
    plinthWhite,
    concreteDark,
    concreteCurb,
    courtyardFloor,
    dryingCourt,
    drainGrate,
    lawn,
    outerGroundMat,
    wroughtIron,
    fencePillarWhite,
    fenceBaseDark,
    warehouseRoof,
    warehouseWall,
    warehouseBlueTrim,
    rollShutter,
    hazardBumper,
    houseWall,
    houseRoof,
    houseFascia,
    darkWoodDoor,
    windowFrame,
    windowGlass,
    pavilionRoof,
    pavilionBeam,
    treeTrunk,
    treeCanopy,
    shrubFoliage,
    hedgeFoliage,
    paddyGrain,
    riceSack,
    woodPallet,
    warehouseFloor,
    contactShadow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}

// ============================================================================
// GEOMETRY HELPERS
// ============================================================================

function tagZone(obj: THREE.Object3D, zoneId: KompleksZoneId) {
  obj.userData.zoneId = zoneId;
  obj.traverse((child) => {
    child.userData.zoneId = zoneId;
  });
}

function createHippedRoofGeometry(
  width: number,
  depth: number,
  height: number,
  overhang = 0.55,
): THREE.BufferGeometry {
  const hw = width / 2 + overhang;
  const hd = depth / 2 + overhang;
  const ridgeHalf = Math.max(0.4, Math.abs(width - depth) * 0.5 + 0.6);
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
// MAIN SRG PEMDA COMPLEX FACTORY
// ============================================================================

export function createKompleks3D(options: Kompleks3DOptions = {}): Kompleks3DInstance {
  const {
    maxAnisotropy = 4,
    includeOuterGround = true,
    initialGateOpen = false,
    initialDoorsOpen = false,
    initialPaddyVisible = false,
  } = options;

  const textures = createCompoundTextures(maxAnisotropy);
  const mats = createCompoundMaterials(textures);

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
  group.name = 'KompleksSRGPemda3D';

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

  // 1. White Architectural Base Plinth & Inner Lawn
  if (includeOuterGround) {
    const outerGround = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(150, 64)),
      mats.outerGroundMat,
    );
    outerGround.userData.excludeFromFit = true;
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.86;
    outerGround.receiveShadow = true;
    group.add(outerGround);
  }

  const plinthShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(58, 60)),
    mats.contactShadow,
  );
  plinthShadow.userData.excludeFromFit = true;
  plinthShadow.rotation.x = -Math.PI / 2;
  plinthShadow.position.set(0, -0.83, 1);
  group.add(plinthShadow);

  const plinthMesh = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(48.4, 0.82, 50.4)),
    mats.plinthWhite,
    false,
    true,
  );
  plinthMesh.position.set(0, -0.41, 1);
  group.add(plinthMesh);

  const innerLawn = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(45.8, 0.04, 45.8)),
    mats.lawn,
    false,
    true,
  );
  innerLawn.position.set(0, 0.02, 0);
  group.add(innerLawn);

  // 2. Light-Beige Concrete Courtyard & Driveway (matches reference image)
  const yardGroup = new THREE.Group();
  const addYardSlab = (x: number, z: number, w: number, d: number) => {
    const mesh = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(w, 0.04, d)),
      mats.courtyardFloor,
      false,
      true,
    );
    mesh.position.set(x, 0.055, z);
    yardGroup.add(mesh);
  };
  // Central vertical driveway & eastern courtyard branches
  addYardSlab(8.0, 0.0, 21.0, 41.2);
  addYardSlab(2.25, 23.3, 6.6, 5.6);
  addYardSlab(-10.2, -1.2, 16.6, 4.6);
  addYardSlab(-1.5, -10.5, 3.0, 19.0);
  group.add(yardGroup);

  const addCurb = (x: number, z: number, w: number, d: number, h = 0.09) => {
    const m = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(w, h, d)),
      mats.concreteCurb,
      true,
      true,
    );
    m.position.set(x, h / 2 + 0.03, z);
    group.add(m);
  };
  addCurb(8.0, -20.6, 21.2, 0.28);
  addCurb(18.6, 0.0, 0.28, 41.2);

  // 3. Rice Drying Court (Lantai Jemur Padi - South-West)
  const dryingGroup = new THREE.Group();
  const dryCenterX = -10.2;
  const dryCenterZ = 9.0;
  const dryW = 16.4;
  const dryD = 15.6;

  const rimOuter = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(dryW + 1.25, 0.04, dryD + 1.25)),
    mats.concreteCurb,
    false,
    true,
  );
  rimOuter.position.set(dryCenterX, 0.04, dryCenterZ);
  dryingGroup.add(rimOuter);

  const grateFrame = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(dryW + 0.9, 0.05, dryD + 0.9)),
    mats.drainGrate,
    false,
    true,
  );
  grateFrame.position.set(dryCenterX, 0.055, dryCenterZ);
  dryingGroup.add(grateFrame);

  const dryingSlab = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(dryW, 0.06, dryD)),
    mats.dryingCourt,
    false,
    true,
  );
  dryingSlab.position.set(dryCenterX, 0.075, dryCenterZ);
  dryingGroup.add(dryingSlab);

  const paddyGroup = new THREE.Group();
  const paddyPatches: [number, number, number, number][] = [
    [-16.4, 4.2, 3.0, 4.2],
    [-16.4, 9.2, 3.0, 4.2],
    [-12.1, 13.0, 4.2, 6.8],
    [-7.3, 6.2, 3.9, 3.5],
    [-3.7, 11.4, 2.6, 4.4],
  ];
  for (const [px, pz, pw, pd] of paddyPatches) {
    const patch = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(pw, 0.06, pd)),
      mats.paddyGrain,
      true,
      true,
    );
    patch.position.set(px, 0.13, pz);
    const ridge = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(pw * 0.72, 0.05, pd * 0.72)),
      mats.paddyGrain,
      true,
      true,
    );
    ridge.position.set(px, 0.16, pz);
    paddyGroup.add(patch, ridge);
  }
  dryingGroup.add(paddyGroup);
  tagZone(dryingGroup, 'drying_court');
  interactiveTargets.push(dryingGroup);
  group.add(dryingGroup);

  // 4. Main Rice Warehouse (North-West)
  const warehouseGroup = new THREE.Group();
  const whX = -10.2;
  const whZ = -12.1;
  const whW = 14.8;
  const whD = 16.0;
  const whWallH = 5.0;
  const whRidgeH = 2.4;

  const whPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(whW + 0.6, 0.45, whD + 0.6)),
    mats.concreteDark,
    true,
    true,
  );
  whPlinth.position.set(whX, 0.225, whZ);
  warehouseGroup.add(whPlinth);

  const whFloor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(whW - 0.3, 0.08, whD - 0.3)),
    mats.warehouseFloor,
    false,
    true,
  );
  whFloor.position.set(whX, 0.47, whZ);
  warehouseGroup.add(whFloor);

  const wallT = 0.28;
  const whWestWall = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wallT, whWallH, whD)),
    mats.warehouseWall,
  );
  whWestWall.position.set(whX - whW / 2 + wallT / 2, 0.45 + whWallH / 2, whZ);
  warehouseGroup.add(whWestWall);

  const whNorthWall = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(whW, whWallH, wallT)),
    mats.warehouseWall,
  );
  whNorthWall.position.set(whX, 0.45 + whWallH / 2, whZ - whD / 2 + wallT / 2);
  warehouseGroup.add(whNorthWall);

  const eastWallX = whX + whW / 2 - wallT / 2;
  for (const [sz, sd] of [
    [-19.2, 2.0],
    [-12.2, 3.6],
    [-5.0, 1.8],
  ]) {
    const seg = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(wallT, whWallH, sd)),
      mats.warehouseWall,
    );
    seg.position.set(eastWallX, 0.45 + whWallH / 2, sz);
    warehouseGroup.add(seg);
  }
  for (const dz of [-16.1, -8.15]) {
    const lintel = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(wallT, 1.8, 4.4)),
      mats.warehouseWall,
    );
    lintel.position.set(eastWallX, 0.45 + whWallH - 0.9, dz);
    warehouseGroup.add(lintel);
  }

  const southWallZ = whZ + whD / 2 - wallT / 2;
  const whSouthLeft = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(8.2, whWallH, wallT)),
    mats.warehouseWall,
  );
  whSouthLeft.position.set(whX - 3.3, 0.45 + whWallH / 2, southWallZ);
  const whSouthRightPillar = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.6, whWallH, wallT)),
    mats.warehouseWall,
  );
  whSouthRightPillar.position.set(whX + whW / 2 - 0.8, 0.45 + whWallH / 2, southWallZ);
  const whSouthLintel = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(5.2, 1.7, wallT)),
    mats.warehouseWall,
  );
  whSouthLintel.position.set(whX + 3.4, 0.45 + whWallH - 0.85, southWallZ);
  warehouseGroup.add(whSouthLeft, whSouthRightPillar, whSouthLintel);

  for (const px of [whX - whW / 2, whX + whW / 2]) {
    for (let pz = whZ - whD / 2; pz <= whZ + whD / 2 + 0.1; pz += whD / 4) {
      const pilaster = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(0.24, whWallH + 0.1, 0.24)),
        mats.warehouseBlueTrim,
      );
      pilaster.position.set(px, 0.45 + whWallH / 2, pz);
      warehouseGroup.add(pilaster);
    }
  }

  // Interior rice sacks on wooden pallets (inspectable when roof lifts)
  const sackGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.36, 0.62));
  const palletGeo = trackGeo(new THREE.BoxGeometry(2.3, 0.14, 2.2));
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const px = whX - 3.2 + col * 5.2;
      const pz = whZ - 4.8 + row * 4.6;
      const pallet = addShadowMesh(palletGeo, mats.woodPallet, true, true);
      pallet.position.set(px, 0.58, pz);
      pallet.userData.staticCargo = true;
      warehouseGroup.add(pallet);

      for (let layer = 0; layer < 4; layer++) {
        for (let sx = -1; sx <= 1; sx += 2) {
          for (let sz = -1; sz <= 1; sz += 2) {
            const sack = addShadowMesh(sackGeo, mats.riceSack, true, true);
            sack.position.set(px + sx * 0.54, 0.82 + layer * 0.36, pz + sz * 0.42);
            sack.rotation.y = (layer % 2) * 0.12;
            sack.userData.staticCargo = true;
            warehouseGroup.add(sack);
          }
        }
      }
    }
  }

  const whInteriorLight = new THREE.PointLight(0xffd28e, 0, 22, 1.5);
  whInteriorLight.position.set(whX, 4.4, whZ);
  warehouseGroup.add(whInteriorLight);
  nightPointLights.push(whInteriorLight);

  const whRoofGroup = new THREE.Group();
  whRoofGroup.position.set(whX, 0.45 + whWallH, whZ);
  const gableInfill = addShadowMesh(
    trackGeo(createGablePrismGeometry(whW, whRidgeH, whD - 0.1)),
    mats.warehouseWall,
  );
  whRoofGroup.add(gableInfill);

  const slopeLen = Math.hypot(whW / 2 + 0.55, whRidgeH);
  const slopeAngle = Math.atan2(whRidgeH, whW / 2 + 0.55);
  const roofPanelGeo = trackGeo(new THREE.BoxGeometry(slopeLen, 0.16, whD + 0.9));

  const leftSlope = addShadowMesh(roofPanelGeo, mats.warehouseRoof);
  leftSlope.position.set(-(whW / 2 + 0.55) / 2, whRidgeH / 2 + 0.08, 0);
  leftSlope.rotation.z = slopeAngle;
  const rightSlope = addShadowMesh(roofPanelGeo, mats.warehouseRoof);
  rightSlope.position.set((whW / 2 + 0.55) / 2, whRidgeH / 2 + 0.08, 0);
  rightSlope.rotation.z = -slopeAngle;
  whRoofGroup.add(leftSlope, rightSlope);

  const ridgeCap = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.45, 0.18, whD + 0.95)),
    mats.warehouseBlueTrim,
  );
  ridgeCap.position.set(0, whRidgeH + 0.14, 0);
  whRoofGroup.add(ridgeCap);

  const eaveTrimGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.26, whD + 0.95));
  const leftEave = addShadowMesh(eaveTrimGeo, mats.warehouseBlueTrim);
  leftEave.position.set(-whW / 2 - 0.52, -0.02, 0);
  const rightEave = addShadowMesh(eaveTrimGeo, mats.warehouseBlueTrim);
  rightEave.position.set(whW / 2 + 0.52, -0.02, 0);
  whRoofGroup.add(leftEave, rightEave);

  for (const rz of [-(whD / 2 + 0.45), whD / 2 + 0.45]) {
    const rakeL = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(slopeLen + 0.1, 0.22, 0.12)),
      mats.warehouseBlueTrim,
    );
    rakeL.position.set(-(whW / 2 + 0.55) / 2, whRidgeH / 2 + 0.08, rz);
    rakeL.rotation.z = slopeAngle;
    const rakeR = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(slopeLen + 0.1, 0.22, 0.12)),
      mats.warehouseBlueTrim,
    );
    rakeR.position.set((whW / 2 + 0.55) / 2, whRidgeH / 2 + 0.08, rz);
    rakeR.rotation.z = -slopeAngle;
    whRoofGroup.add(rakeL, rakeR);
  }

  whRoofGroup.userData.isRoof = true;
  warehouseGroup.add(whRoofGroup);
  roofLiftGroups.push({ group: whRoofGroup, baseY: 0.45 + whWallH, liftAmount: 5.5 });

  // Front-Left Vestibule
  const vestX = -13.6;
  const vestZ = -2.2;
  const vestW = 7.4;
  const vestD = 3.8;
  const vestH = 3.2;

  const vestPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(vestW + 0.6, 0.45, vestD + 0.5)),
    mats.concreteDark,
  );
  vestPlinth.position.set(vestX, 0.225, vestZ);
  const vestHazardFront = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(vestW + 0.68, 0.26, 0.14)),
    mats.hazardBumper,
  );
  vestHazardFront.position.set(vestX, 0.22, vestZ + vestD / 2 + 0.26);
  const vestHazardLeft = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.26, vestD + 0.58)),
    mats.hazardBumper,
  );
  vestHazardLeft.position.set(vestX - vestW / 2 - 0.3, 0.22, vestZ);
  const vestBody = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(vestW, vestH, vestD)),
    mats.warehouseWall,
  );
  vestBody.position.set(vestX, 0.45 + vestH / 2, vestZ);
  const vestWinFrame = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.95, 0.85, 0.12)),
    mats.windowFrame,
  );
  vestWinFrame.position.set(vestX, 1.85, vestZ + vestD / 2 + 0.04);
  const vestWinGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.75, 0.65, 0.14)),
    mats.windowGlass,
  );
  vestWinGlass.position.set(vestX, 1.85, vestZ + vestD / 2 + 0.05);
  warehouseGroup.add(
    vestPlinth,
    vestHazardFront,
    vestHazardLeft,
    vestBody,
    vestWinFrame,
    vestWinGlass,
  );

  const vestRoofGroup = new THREE.Group();
  vestRoofGroup.position.set(vestX, 0.45 + vestH, vestZ);
  const vRidgeH = 1.25;
  const vSlopeLen = Math.hypot(vestW / 2 + 0.4, vRidgeH);
  const vSlopeAng = Math.atan2(vRidgeH, vestW / 2 + 0.4);
  const vGable = addShadowMesh(
    trackGeo(createGablePrismGeometry(vestW, vRidgeH, vestD)),
    mats.warehouseWall,
  );
  const vLeft = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(vSlopeLen, 0.12, vestD + 0.6)),
    mats.warehouseRoof,
  );
  vLeft.position.set(-(vestW / 2 + 0.4) / 2, vRidgeH / 2 + 0.05, 0);
  vLeft.rotation.z = vSlopeAng;
  const vRight = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(vSlopeLen, 0.12, vestD + 0.6)),
    mats.warehouseRoof,
  );
  vRight.position.set((vestW / 2 + 0.4) / 2, vRidgeH / 2 + 0.05, 0);
  vRight.rotation.z = -vSlopeAng;
  const vBlueEdge = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.14, vestD + 0.65)),
    mats.warehouseBlueTrim,
  );
  vBlueEdge.position.set(0, vRidgeH + 0.09, 0);
  vestRoofGroup.add(vGable, vLeft, vRight, vBlueEdge);
  vestRoofGroup.userData.isRoof = true;
  warehouseGroup.add(vestRoofGroup);
  roofLiftGroups.push({ group: vestRoofGroup, baseY: 0.45 + vestH, liftAmount: 4.5 });

  // Front-Right Loading Porch
  const fBayX = -6.2;
  const fBayZ = -2.4;
  const fBayDeck = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(6.8, 0.45, 3.6)),
    mats.concreteDark,
  );
  fBayDeck.position.set(fBayX, 0.225, fBayZ);
  const fBayHaz = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(6.85, 0.24, 0.12)),
    mats.hazardBumper,
  );
  fBayHaz.position.set(fBayX, 0.22, fBayZ + 1.82);
  const fCanopy = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(6.8, 0.14, 3.6)),
    mats.warehouseRoof,
  );
  fCanopy.position.set(fBayX, 3.9, fBayZ);
  fCanopy.rotation.x = 0.14;
  warehouseGroup.add(fBayDeck, fBayHaz, fCanopy);

  const fDoorH = 3.1;
  const fDoorMesh = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.9, fDoorH, 0.14)),
    mats.rollShutter,
  );
  fDoorMesh.position.set(-6.4, 0.45 + fDoorH / 2, southWallZ + 0.04);
  warehouseGroup.add(fDoorMesh);
  rollDoors.push({
    mesh: fDoorMesh,
    closedY: 0.45 + fDoorH / 2,
    openY: 0.45 + fDoorH - 0.18,
    closedScaleY: 1,
  });

  const pedDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.0, 2.2, 0.12)),
    mats.darkWoodDoor,
  );
  pedDoor.position.set(-8.7, 0.45 + 1.1, southWallZ + 0.04);
  warehouseGroup.add(pedDoor);

  // East Loading Docks (2 bays)
  for (const dockZ of [-16.1, -8.15]) {
    const dockX = -1.6;
    const dockPlat = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(2.5, 0.65, 5.2)),
      mats.concreteDark,
    );
    dockPlat.position.set(dockX, 0.325, dockZ);
    const dockHaz = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.12, 0.28, 5.25)),
      mats.hazardBumper,
    );
    dockHaz.position.set(dockX + 1.26, 0.45, dockZ);
    warehouseGroup.add(dockPlat, dockHaz);

    for (let st = 0; st < 3; st++) {
      const step = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(0.95, 0.22, 0.38)),
        mats.concreteCurb,
      );
      step.position.set(dockX + 0.65, 0.11 + st * 0.2, dockZ + 2.8 + (2 - st) * 0.36);
      warehouseGroup.add(step);
    }

    const dockCanopy = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(2.7, 0.14, 5.4)),
      mats.warehouseRoof,
    );
    dockCanopy.position.set(dockX, 4.35, dockZ);
    dockCanopy.rotation.z = -0.16;
    warehouseGroup.add(dockCanopy);

    for (const cz of [dockZ - 2.3, dockZ + 2.3]) {
      const col = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(0.18, 3.6, 0.18)),
        mats.warehouseBlueTrim,
      );
      col.position.set(dockX + 1.1, 2.4, cz);
      warehouseGroup.add(col);
    }

    const eDoorH = 3.1;
    const eDoor = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.14, eDoorH, 3.2)),
      mats.rollShutter,
    );
    eDoor.position.set(eastWallX + 0.04, 0.65 + eDoorH / 2, dockZ);
    warehouseGroup.add(eDoor);
    rollDoors.push({
      mesh: eDoor,
      closedY: 0.65 + eDoorH / 2,
      openY: 0.65 + eDoorH - 0.18,
      closedScaleY: 1,
    });
  }

  warehouseGroup.userData.floorY = .51;
  warehouseGroup.userData.floorPlan = [[whX, whZ, whW, whD], [vestX, vestZ, vestW, vestD]];
  tagZone(warehouseGroup, 'warehouse');
  interactiveTargets.push(warehouseGroup);
  group.add(warehouseGroup);

  // 5. Three Residential / Office Houses (East Side)
  const buildHouse = (
    zoneId: KompleksZoneId,
    cx: number,
    cz: number,
    w: number,
    d: number,
    wallH: number,
  ) => {
    const houseGroup = new THREE.Group();
    const islandW = w + 3.2;
    const islandD = d + 3.0;
    const curbBox = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(islandW + 0.35, 0.08, islandD + 0.35)),
      mats.concreteCurb,
      false,
      true,
    );
    curbBox.position.set(cx, 0.06, cz);
    const islandLawn = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(islandW, 0.09, islandD)),
      mats.lawn,
      false,
      true,
    );
    islandLawn.position.set(cx, 0.07, cz);
    houseGroup.add(curbBox, islandLawn);

    const hPlinth = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(w + 0.3, 0.32, d + 0.3)),
      mats.concreteDark,
    );
    hPlinth.position.set(cx, 0.22, cz);
    const hBody = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(w, wallH, d)),
      mats.houseWall,
    );
    hBody.position.set(cx, 0.38 + wallH / 2, cz);
    houseGroup.add(hPlinth, hBody);

    const porchZ = cz + d / 2 + 0.55;
    const porchFloor = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(3.0, 0.32, 1.3)),
      mats.concreteCurb,
    );
    porchFloor.position.set(cx, 0.22, porchZ);
    const porchStep = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(2.6, 0.16, 0.6)),
      mats.concreteCurb,
    );
    porchStep.position.set(cx, 0.12, porchZ + 0.82);
    const porchCanopy = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(3.2, 0.22, 1.45)),
      mats.houseFascia,
    );
    porchCanopy.position.set(cx, 0.38 + wallH - 0.35, porchZ);
    houseGroup.add(porchFloor, porchStep, porchCanopy);

    for (const colOffset of [-1.25, 1.25]) {
      const pCol = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(0.24, wallH - 0.45, 0.24)),
        mats.houseFascia,
      );
      pCol.position.set(cx + colOffset, 0.38 + (wallH - 0.45) / 2, porchZ + 0.45);
      houseGroup.add(pCol);
    }

    const frontDoor = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(1.5, 2.0, 0.12)),
      mats.darkWoodDoor,
    );
    frontDoor.position.set(cx, 0.38 + 1.0, cz + d / 2 + 0.02);
    houseGroup.add(frontDoor);

    for (const wx of [-w * 0.3, w * 0.3]) {
      const wFrame = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(1.45, 1.15, 0.1)),
        mats.windowFrame,
      );
      wFrame.position.set(cx + wx, 0.38 + 1.35, cz + d / 2 + 0.02);
      const wGlass = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(1.25, 0.95, 0.12)),
        mats.windowGlass,
      );
      wGlass.position.set(cx + wx, 0.38 + 1.35, cz + d / 2 + 0.03);
      const mullion = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.06, 0.98, 0.13)),
        mats.windowFrame,
      );
      mullion.position.set(cx + wx, 0.38 + 1.35, cz + d / 2 + 0.03);
      houseGroup.add(wFrame, wGlass, mullion);
    }

    const sideWFrame = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.1, 1.1, 1.5)),
      mats.windowFrame,
    );
    sideWFrame.position.set(cx - w / 2 - 0.02, 0.38 + 1.35, cz);
    const sideWGlass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.12, 0.9, 1.3)),
      mats.windowGlass,
    );
    sideWGlass.position.set(cx - w / 2 - 0.03, 0.38 + 1.35, cz);
    houseGroup.add(sideWFrame, sideWGlass);

    const hRoofGroup = new THREE.Group();
    hRoofGroup.position.set(cx, 0.38 + wallH, cz);
    const fasciaBox = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(w + 1.12, 0.16, d + 1.12)),
      mats.houseFascia,
    );
    fasciaBox.position.y = 0.02;
    const hipMesh = addShadowMesh(
      trackGeo(createHippedRoofGeometry(w, d, 2.25, 0.58)),
      mats.houseRoof,
    );
    hipMesh.position.y = 0.08;
    const ridgeLen = Math.max(0.8, Math.abs(w - d) + 1.25);
    const ridgeBar = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(w >= d ? ridgeLen : 0.22, 0.16, w >= d ? 0.22 : ridgeLen)),
      mats.houseRoof,
    );
    ridgeBar.position.y = 2.34;
    hRoofGroup.add(fasciaBox, hipMesh, ridgeBar);

    houseGroup.add(hRoofGroup);
    roofLiftGroups.push({ group: hRoofGroup, baseY: 0.38 + wallH, liftAmount: 3.4 });

    const porchLight = new THREE.PointLight(0xffcb7d, 0, 10, 1.8);
    porchLight.position.set(cx, 0.38 + wallH - 0.55, porchZ + 0.1);
    houseGroup.add(porchLight);
    nightPointLights.push(porchLight);

    tagZone(houseGroup, zoneId);
    interactiveTargets.push(houseGroup);
    group.add(houseGroup);
  };

  buildHouse('house_north', 13.6, -16.4, 7.6, 5.2, 2.55);
  buildHouse('house_mid', 13.6, 4.8, 8.2, 5.6, 2.7);
  buildHouse('house_south', 13.6, 16.4, 8.0, 5.4, 2.65);

  // 6. Blue-Roofed Utility Pavilion / Weighbridge
  const pavGroup = new THREE.Group();
  const pavX = 15.2;
  const pavZ = -4.8;

  const pavCurb = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(6.6, 0.08, 6.2)),
    mats.concreteCurb,
    false,
    true,
  );
  pavCurb.position.set(pavX - 0.5, 0.06, pavZ);
  const pavLawn = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(6.2, 0.09, 5.8)),
    mats.lawn,
    false,
    true,
  );
  pavLawn.position.set(pavX - 0.5, 0.07, pavZ);
  const pavPad = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(4.4, 0.22, 4.2)),
    mats.concreteDark,
  );
  pavPad.position.set(pavX, 0.18, pavZ);
  pavGroup.add(pavCurb, pavLawn, pavPad);

  for (const [px, pz] of [
    [-1.85, -1.75],
    [1.85, -1.75],
    [-1.85, 1.75],
    [1.85, 1.75],
  ]) {
    const col = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.28, 2.45, 0.28)),
      mats.pavilionBeam,
    );
    col.position.set(pavX + px, 0.29 + 1.225, pavZ + pz);
    pavGroup.add(col);
  }

  const pavUtilWall = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.22, 2.2, 2.3)),
    mats.houseWall,
  );
  pavUtilWall.position.set(pavX - 1.55, 1.39, pavZ + 0.1);
  const pavDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.75, 1.85, 0.14)),
    mats.darkWoodDoor,
  );
  pavDoor.position.set(pavX - 1.15, 1.21, pavZ + 1.2);
  pavGroup.add(pavUtilWall, pavDoor);

  const pavRoofGroup = new THREE.Group();
  pavRoofGroup.position.set(pavX, 2.74, pavZ);
  const pavFrame = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(4.6, 0.2, 4.4)),
    mats.pavilionBeam,
  );
  const pavTop = addShadowMesh(
    trackGeo(createHippedRoofGeometry(4.5, 4.3, 1.25, 0.48)),
    mats.pavilionRoof,
  );
  pavTop.position.y = 0.1;
  pavRoofGroup.add(pavFrame, pavTop);
  pavGroup.add(pavRoofGroup);
  roofLiftGroups.push({ group: pavRoofGroup, baseY: 2.74, liftAmount: 2.8 });

  const pavLight = new THREE.PointLight(0xffe1a8, 0, 9, 1.8);
  pavLight.position.set(pavX, 2.5, pavZ);
  pavGroup.add(pavLight);
  nightPointLights.push(pavLight);

  tagZone(pavGroup, 'pavilion');
  interactiveTargets.push(pavGroup);
  group.add(pavGroup);

  // 7. Perimeter Concrete-Pillar & Black Iron Fence + South Main Gate
  const fenceGroup = new THREE.Group();
  const fHalfW = 22.9;
  const fHalfD = 22.9;

  const addFenceSegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    picketCount: number,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const segGroup = new THREE.Group();
    segGroup.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    segGroup.rotation.y = angle;

    const baseWall = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.28, 0.45, len)),
      mats.fenceBaseDark,
    );
    baseWall.position.y = 0.225;
    const lowBar = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.06, len)),
      mats.wroughtIron,
    );
    lowBar.position.y = 0.62;
    const topBar = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.06, len)),
      mats.wroughtIron,
    );
    topBar.position.y = 1.48;
    segGroup.add(baseWall, lowBar, topBar);

    const picketGeo = trackGeo(new THREE.BoxGeometry(0.035, 1.05, 0.035));
    for (let i = 1; i < picketCount; i++) {
      const pz = -len / 2 + (len * i) / picketCount;
      const pk = new THREE.Mesh(picketGeo, mats.wroughtIron);
      pk.position.set(0, 1.05, pz);
      pk.castShadow = true;
      segGroup.add(pk);
    }
    fenceGroup.add(segGroup);
  };

  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.46, 1.75, 0.46));
  const pillarCapGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.14, 0.56));
  const addPillar = (px: number, pz: number, tall = false) => {
    const p = addShadowMesh(pillarGeo, mats.fencePillarWhite);
    p.scale.y = tall ? 1.15 : 1.0;
    p.position.set(px, (1.75 * p.scale.y) / 2, pz);
    const cap = addShadowMesh(pillarCapGeo, mats.fencePillarWhite);
    cap.position.set(px, 1.75 * p.scale.y + 0.07, pz);
    fenceGroup.add(p, cap);
  };

  const nCols = 8;
  for (let i = 0; i <= nCols; i++) {
    const x = -fHalfW + (i / nCols) * (fHalfW * 2);
    addPillar(x, -fHalfD);
    if (i < nCols) {
      const nx = -fHalfW + ((i + 1) / nCols) * (fHalfW * 2);
      addFenceSegment(x, -fHalfD, nx, -fHalfD, 14);
    }
  }

  for (let i = 0; i <= nCols; i++) {
    const z = -fHalfD + (i / nCols) * (fHalfD * 2);
    if (i > 0 && i < nCols) {
      addPillar(-fHalfW, z);
      addPillar(fHalfW, z);
    }
    if (i < nCols) {
      const nz = -fHalfD + ((i + 1) / nCols) * (fHalfD * 2);
      addFenceSegment(-fHalfW, z, -fHalfW, nz, 14);
      addFenceSegment(fHalfW, z, fHalfW, nz, 14);
    }
  }

  // South fence with Gate opening at x in [-0.7, 5.2]
  const southLeftPillars = [-22.9, -17.35, -11.8, -6.25, -0.7];
  southLeftPillars.forEach((px, idx) => {
    addPillar(px, fHalfD, idx === southLeftPillars.length - 1);
    if (idx < southLeftPillars.length - 1) {
      addFenceSegment(px, fHalfD, southLeftPillars[idx + 1], fHalfD, 13);
    }
  });
  const southRightPillars = [5.2, 11.1, 17.0, 22.9];
  southRightPillars.forEach((px, idx) => {
    addPillar(px, fHalfD, idx === 0);
    if (idx < southRightPillars.length - 1) {
      addFenceSegment(px, fHalfD, southRightPillars[idx + 1], fHalfD, 13);
    }
  });
  group.add(fenceGroup);

  // Double Wrought-Iron Main Gate (Clickable & Animated)
  const gateGroup = new THREE.Group();
  const gateLeafW = 2.85;
  const createGateLeaf = (isRight: boolean) => {
    const leaf = new THREE.Group();
    const dir = isRight ? -1 : 1;
    const topRail = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(gateLeafW, 0.08, 0.07)),
      mats.wroughtIron,
    );
    topRail.position.set((dir * gateLeafW) / 2, 1.55, 0);
    const botRail = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(gateLeafW, 0.08, 0.07)),
      mats.wroughtIron,
    );
    botRail.position.set((dir * gateLeafW) / 2, 0.28, 0);
    const sidePost = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.09, 1.5, 0.09)),
      mats.wroughtIron,
    );
    sidePost.position.set(dir * gateLeafW, 0.92, 0);
    leaf.add(topRail, botRail, sidePost);

    const barGeo = trackGeo(new THREE.BoxGeometry(0.035, 1.28, 0.035));
    for (let i = 1; i <= 11; i++) {
      const bx = dir * (gateLeafW * (i / 12));
      const bar = addShadowMesh(barGeo, mats.wroughtIron);
      bar.position.set(bx, 0.92, 0);
      leaf.add(bar);
    }
    return leaf;
  };

  const leftGatePivot = new THREE.Group();
  leftGatePivot.position.set(-0.55, 0, fHalfD);
  leftGatePivot.add(createGateLeaf(false));

  const rightGatePivot = new THREE.Group();
  rightGatePivot.position.set(5.05, 0, fHalfD);
  rightGatePivot.add(createGateLeaf(true));

  gateGroup.add(leftGatePivot, rightGatePivot);

  // Invisible click box covering the gate entrance so clicking between pickets always hits
  const gateHitBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.4, 2.2, 1.6)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  gateHitBox.position.set(2.25, 1.1, fHalfD);
  gateGroup.add(gateHitBox);

  tagZone(gateGroup, 'main_gate');
  interactiveTargets.push(gateGroup);
  group.add(gateGroup);

  // Outer South Hedges (left and right of gate)
  for (const [hx, hw] of [
    [-11.8, 22.0],
    [14.1, 17.6],
  ]) {
    const hedgeBox = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(hw, 0.72, 1.15)),
      mats.hedgeFoliage,
    );
    hedgeBox.position.set(hx, 0.36, 24.15);
    group.add(hedgeBox);
  }

  // 8. Instanced Trees & Ornamental Shrubs (matches reference placement)
  const treeCoords: [number, number, number][] = [
    // West border
    [-20.6, -20.5, 1.15],
    [-20.6, -15.5, 1.05],
    [-20.6, -10.5, 1.1],
    [-20.6, -5.5, 1.0],
    [-20.6, 0.5, 1.15],
    [-20.6, 6.0, 1.05],
    [-20.6, 11.5, 1.1],
    [-20.6, 16.5, 1.0],
    // North border
    [-16.0, -21.2, 1.05],
    [-10.2, -21.3, 1.1],
    [-4.5, -21.3, 1.0],
    [0.5, -21.3, 1.05],
    [5.0, -21.3, 1.15],
    [13.6, -21.2, 1.0],
    [18.8, -21.2, 1.1],
    // East border
    [20.6, -16.5, 1.1],
    [20.6, -11.0, 1.05],
    [20.6, -5.0, 1.15],
    [20.6, 1.0, 1.05],
    [20.6, 7.0, 1.1],
    [20.6, 13.0, 1.0],
    [20.6, 19.0, 1.15],
    // South-West lawn in front of drying court
    [-20.0, 19.8, 1.12],
    [-15.4, 20.0, 1.05],
    [-10.8, 20.0, 1.1],
    [-6.2, 20.0, 1.0],
    [-2.0, 20.0, 1.08],
    // Courtyard trees around pavilion & middle house
    [12.2, -10.0, 1.08],
    [10.8, -5.0, 1.02],
    [9.4, 0.4, 1.05],
    [13.4, 0.3, 0.95],
    [17.4, 0.2, 1.08],
  ];

  const treeCount = treeCoords.length;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.29, 2.2, 7));
  trunkGeo.translate(0, 1.1, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.treeTrunk, treeCount);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;

  const puffsPerTree = 4;
  const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(1.15, 1));
  const canopyInst = new THREE.InstancedMesh(
    canopyGeo,
    mats.treeCanopy,
    treeCount * puffsPerTree,
  );
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  const treeData: TreeInstanceData[] = [];
  const dummy = new THREE.Object3D();
  const tRand = seededRandom(505);
  const leafPalette = [
    new THREE.Color(0x4c7c22),
    new THREE.Color(0x5c8f29),
    new THREE.Color(0x6da131),
    new THREE.Color(0x3f6b1b),
  ];
  const puffOffsets: [number, number, number, number][] = [
    [0, 2.85, 0, 1.15],
    [-0.65, 2.35, 0.45, 0.88],
    [0.65, 2.4, 0.35, 0.86],
    [0.05, 2.45, -0.62, 0.9],
  ];

  treeCoords.forEach(([tx, tz, sc], idx) => {
    const rotY = tRand() * Math.PI * 2;
    const phase = tRand() * Math.PI * 2;
    treeData.push({ basePos: new THREE.Vector3(tx, 0.04, tz), scale: sc, phase, rotY });

    dummy.position.set(tx, 0.04, tz);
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
      dummy.position.set(wx, 0.04 + oy * sc, wz);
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

  // Ornamental shrubs around houses & pavilion
  const shrubCoords: [number, number, number][] = [
    [9.2, -13.2, 0.65],
    [10.8, -13.2, 0.72],
    [16.4, -13.2, 0.7],
    [17.8, -13.2, 0.65],
    [9.2, -16.2, 0.62],
    [9.2, -18.5, 0.68],
    [18.2, -16.2, 0.62],
    [11.3, -6.5, 0.65],
    [11.3, -3.5, 0.62],
    [12.4, -2.5, 0.58],
    [9.0, 8.2, 0.7],
    [10.7, 8.2, 0.72],
    [16.6, 8.2, 0.7],
    [18.1, 8.2, 0.66],
    [9.0, 5.2, 0.62],
    [9.0, 2.8, 0.66],
    [18.5, 5.2, 0.65],
    [9.1, 19.6, 0.68],
    [10.8, 19.6, 0.72],
    [16.5, 19.6, 0.7],
    [18.1, 19.6, 0.65],
    [9.1, 16.5, 0.62],
    [18.4, 16.5, 0.64],
  ];
  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.65, 1));
  const shrubInst = new THREE.InstancedMesh(shrubGeo, mats.shrubFoliage, shrubCoords.length);
  shrubInst.castShadow = true;
  shrubInst.receiveShadow = true;
  shrubCoords.forEach(([sx, sz, ss], i) => {
    dummy.position.set(sx, 0.08 + 0.35 * ss, sz);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.set(ss, ss * 0.85, ss);
    dummy.updateMatrix();
    shrubInst.setMatrixAt(i, dummy.matrix);
    shrubInst.setColorAt(i, leafPalette[(i + 1) % leafPalette.length]);
  });
  shrubInst.instanceMatrix.needsUpdate = true;
  if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
  shrubInst.computeBoundingSphere();
  group.add(shrubInst);

  // ============================================================================
  // INTERACTIVE ZONE BOUNDS & 3D SELECTION / HOVER HIGHLIGHT FRAMES
  // ============================================================================

  const zoneBounds: Record<KompleksZoneId, ComplexZoneFocus> = {
    warehouse: {
      zoneId: 'warehouse',
      center: new THREE.Vector3(-9.5, 3.4, -10.5),
      size: new THREE.Vector3(18.8, 0.1, 21.5),
      cameraOffset: [20, 16, 22],
    },
    drying_court: {
      zoneId: 'drying_court',
      center: new THREE.Vector3(-10.2, 0.15, 9.0),
      size: new THREE.Vector3(18.2, 0.1, 17.4),
      cameraOffset: [16, 15, 18],
    },
    pavilion: {
      zoneId: 'pavilion',
      center: new THREE.Vector3(15.2, 1.8, -4.8),
      size: new THREE.Vector3(6.2, 0.1, 6.0),
      cameraOffset: [-12, 9, 13],
    },
    house_north: {
      zoneId: 'house_north',
      center: new THREE.Vector3(13.6, 2.0, -16.4),
      size: new THREE.Vector3(10.6, 0.1, 8.2),
      cameraOffset: [-14, 10, 14],
    },
    house_mid: {
      zoneId: 'house_mid',
      center: new THREE.Vector3(13.6, 2.0, 4.8),
      size: new THREE.Vector3(11.2, 0.1, 8.6),
      cameraOffset: [-14, 10, 14],
    },
    house_south: {
      zoneId: 'house_south',
      center: new THREE.Vector3(13.6, 2.0, 16.4),
      size: new THREE.Vector3(11.0, 0.1, 8.4),
      cameraOffset: [-14, 10, 14],
    },
    main_gate: {
      zoneId: 'main_gate',
      center: new THREE.Vector3(2.25, 1.0, 22.9),
      size: new THREE.Vector3(7.2, 0.1, 2.6),
      cameraOffset: [0, 8, 16],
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

    const borderGeo = trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.12, 1)));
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
    const b = zoneBounds[zoneId as KompleksZoneId];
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
  let targetPaddyVisible = initialPaddyVisible;

  let gateAngle = initialGateOpen ? Math.PI * 0.48 : 0;
  let doorOpenAmt = initialDoorsOpen ? 1 : 0;
  let roofLiftAmt = 0;
  let paddyScale = initialPaddyVisible ? 1 : 0.001;

  leftGatePivot.rotation.y = gateAngle;
  rightGatePivot.rotation.y = -gateAngle;
  paddyGroup.visible = initialPaddyVisible;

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

    paddyScale = THREE.MathUtils.damp(paddyScale, targetPaddyVisible ? 1 : 0.001, 7.0, dt);
    paddyGroup.scale.y = paddyScale;
    paddyGroup.visible = paddyScale > 0.02;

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
    setPaddyVisible: (visible: boolean) => {
      targetPaddyVisible = visible;
    },
    setNightFactor: (factor: number) => {
      const nf = THREE.MathUtils.clamp(factor, 0, 1);
      mats.windowGlass.emissiveIntensity = nf * 1.4;
      for (const pl of nightPointLights) {
        pl.intensity = nf * 3.8;
      }
    },
    setHighlightedZones: (hovered: string | null, selected: string | null) => {
      placeFrame(hoverFrame, hovered && hovered !== selected ? hovered : null, 0.14);
      placeFrame(selectedFrame, selected, 0.16);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
      mats.dispose();
      textures.dispose();
    },
  };
}
