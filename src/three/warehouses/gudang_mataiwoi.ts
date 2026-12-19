/**
 * gudang_mataiwoi.ts
 * ---------------------------------------------------------------------------
 * Standalone, zero-external-asset 3D Rice Warehouse Complex module for GD MATAIWOI.
 * Faithful architectural 3D recreation of the Mataiwoi warehouse compound
 * matching the same interactive `Complex3DInstance` contract as SRG Pemda Konawe:
 * every building/facility is individually clickable, highlightable, and focusable,
 * with animated roll-up doors, swinging gate + boom barrier, liftable roofs, and night lighting.
 */
import * as THREE from 'three';
import type { Complex3DInstance, Complex3DOptions, ComplexZoneFocus } from './warehouseComplexRegistry';

export type MataiwoiZoneId =
  | 'drying_court_west'
  | 'drying_court_east'
  | 'warehouse_nw'
  | 'rice_mill'
  | 'weigh_shelter'
  | 'warehouse_sw'
  | 'warehouse_red'
  | 'mushola'
  | 'toilet_block'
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

function createMataiwoiTextures(maxAnisotropy: number) {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Silver-White Corrugated Roof
  const [roofColCanvas, roofColCtx] = makeCanvas(512, 512);
  const [roofBumpCanvas, roofBumpCtx] = makeCanvas(512, 512);
  const ribs = 32;
  const ribW = 512 / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const grad = roofColCtx.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#cdd5df');
    grad.addColorStop(0.28, '#eef2f7');
    grad.addColorStop(0.55, '#ffffff');
    grad.addColorStop(0.85, '#d5dde7');
    grad.addColorStop(1, '#c2ccd6');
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

  // 2. Burgundy Red Corrugated Roof (Mid-East Warehouse & Shed)
  const [redRoofCanvas, redRoofCtx] = makeCanvas(512, 512);
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const grad = redRoofCtx.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#6e1d30');
    grad.addColorStop(0.3, '#9d2b45');
    grad.addColorStop(0.55, '#b23652');
    grad.addColorStop(0.85, '#822238');
    grad.addColorStop(1, '#63192a');
    redRoofCtx.fillStyle = grad;
    redRoofCtx.fillRect(x, 0, ribW + 0.5, 512);
  }
  const burgundyCorrugatedMap = track(finalizeTexture(redRoofCanvas, true, aniso, 4, 3));

  // 3. Corrugated Wall
  const [wallColCanvas, wallColCtx] = makeCanvas(512, 512);
  const [wallBumpCanvas, wallBumpCtx] = makeCanvas(512, 512);
  const wallRibs = 28;
  const wRibW = 512 / wallRibs;
  for (let i = 0; i < wallRibs; i++) {
    const x = i * wRibW;
    const grad = wallColCtx.createLinearGradient(x, 0, x + wRibW, 0);
    grad.addColorStop(0, '#c2cad4');
    grad.addColorStop(0.3, '#e2e7ee');
    grad.addColorStop(0.55, '#eff3f7');
    grad.addColorStop(0.85, '#ced5df');
    grad.addColorStop(1, '#b8c1cc');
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

  // 4. Terracotta Genteng Tiles (Office, Mushola, Pos Satpam)
  const [tileCanvas, tileCtx] = makeCanvas(512, 512);
  const [tileBumpCanvas, tileBumpCtx] = makeCanvas(512, 512);
  const randTile = seededRandom(81);
  const tCols = 18;
  const tRows = 16;
  const cw = 512 / tCols;
  const rh = 512 / tRows;
  for (let r = 0; r < tRows; r++) {
    for (let c = 0; c < tCols; c++) {
      const x = c * cw;
      const y = r * rh;
      const shade = Math.floor((randTile() - 0.5) * 14);
      const baseR = 152 + shade;
      const baseG = 72 + Math.floor(shade * 0.45);
      const baseB = 54 + Math.floor(shade * 0.4);
      const g = tileCtx.createLinearGradient(x, y, x + cw, y);
      g.addColorStop(0, `rgb(${baseR - 22},${baseG - 10},${baseB - 10})`);
      g.addColorStop(0.45, `rgb(${baseR + 14},${baseG + 8},${baseB + 6})`);
      g.addColorStop(1, `rgb(${baseR - 26},${baseG - 12},${baseB - 10})`);
      tileCtx.fillStyle = g;
      tileCtx.fillRect(x, y, cw + 0.5, rh + 0.5);
      tileCtx.fillStyle = 'rgba(40, 14, 10, 0.35)';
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

  // 5. Asphalt Courtyard & Road Texture
  const [asphCanvas, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#535861';
  asphCtx.fillRect(0, 0, 512, 512);
  const randAsph = seededRandom(204);
  for (let i = 0; i < 20000; i++) {
    const ax = randAsph() * 512;
    const ay = randAsph() * 512;
    const v = 68 + Math.floor(randAsph() * 34);
    asphCtx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 6}, 0.35)`;
    asphCtx.fillRect(ax, ay, 2, 2);
  }
  const asphaltMap = track(finalizeTexture(asphCanvas, true, aniso, 6, 10));

  // 6. Central Road With Dashed Center Line
  const [roadCanvas, roadCtx] = makeCanvas(256, 512);
  roadCtx.fillStyle = '#4e545d';
  roadCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 9000; i++) {
    const rx = randAsph() * 256;
    const ry = randAsph() * 512;
    const v = 64 + Math.floor(randAsph() * 30);
    roadCtx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 6}, 0.32)`;
    roadCtx.fillRect(rx, ry, 2, 2);
  }
  roadCtx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  roadCtx.fillRect(10, 0, 6, 512);
  roadCtx.fillRect(240, 0, 6, 512);
  roadCtx.fillStyle = '#e5e7eb';
  for (let y = 20; y < 512; y += 96) {
    roadCtx.fillRect(124, y, 8, 48);
  }
  const roadLaneMap = track(finalizeTexture(roadCanvas, true, aniso, 1, 7));

  // 7. Lawn Grass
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

  // 8. Golden Drying Paddy Grain
  const [paddyCanvas, paddyCtx] = makeCanvas(512, 512);
  paddyCtx.fillStyle = '#d9b571';
  paddyCtx.fillRect(0, 0, 512, 512);
  const randPaddy = seededRandom(888);
  for (let row = 0; row < 4; row++) {
    paddyCtx.fillStyle = 'rgba(222, 198, 152, 0.55)';
    paddyCtx.fillRect(0, row * 128 + 112, 512, 14);
  }
  for (let i = 0; i < 12000; i++) {
    const px = randPaddy() * 512;
    const py = randPaddy() * 512;
    paddyCtx.fillStyle =
      randPaddy() > 0.5 ? 'rgba(244, 214, 140, 0.68)' : 'rgba(176, 134, 62, 0.52)';
    paddyCtx.save();
    paddyCtx.translate(px, py);
    paddyCtx.rotate(randPaddy() * Math.PI);
    paddyCtx.fillRect(-3, -1, 6, 2);
    paddyCtx.restore();
  }
  const paddyGrainMap = track(finalizeTexture(paddyCanvas, true, aniso, 2, 2));

  // 9. Weathered Concrete Drying Court (North-East Yard)
  const [weathCanvas, weathCtx] = makeCanvas(512, 512);
  weathCtx.fillStyle = '#c9bdb0';
  weathCtx.fillRect(0, 0, 512, 512);
  const randWeath = seededRandom(612);
  for (let i = 0; i < 16000; i++) {
    const wx = randWeath() * 512;
    const wy = randWeath() * 512;
    const sz = 2 + randWeath() * 5;
    const dark = randWeath() > 0.62;
    weathCtx.fillStyle = dark ? 'rgba(98, 86, 74, 0.25)' : 'rgba(218, 208, 194, 0.28)';
    weathCtx.fillRect(wx, wy, sz, sz);
  }
  weathCtx.strokeStyle = 'rgba(110, 96, 82, 0.35)';
  weathCtx.lineWidth = 3;
  for (let i = 1; i < 4; i++) {
    weathCtx.beginPath();
    weathCtx.moveTo(i * 128, 0);
    weathCtx.lineTo(i * 128, 512);
    weathCtx.moveTo(0, i * 128);
    weathCtx.lineTo(512, i * 128);
    weathCtx.stroke();
  }
  const weatheredConcreteMap = track(finalizeTexture(weathCanvas, true, aniso, 1, 1));

  // 10. Burlap Rice Sack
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
  const burlapSackMap = track(finalizeTexture(sackCanvas, true, aniso, 1, 1));

  // 11. Boom Barrier Red/White Stripes
  const [boomCanvas, boomCtx] = makeCanvas(256, 32);
  for (let i = 0; i < 8; i++) {
    boomCtx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
    boomCtx.fillRect(i * 32, 0, 32, 32);
  }
  const boomStripeMap = track(finalizeTexture(boomCanvas, true, aniso, 1, 1));

  // 12. POS SATPAM Sign Texture
  const [satpamCanvas, satpamCtx] = makeCanvas(512, 128);
  satpamCtx.fillStyle = '#1f2937';
  satpamCtx.fillRect(0, 0, 512, 128);
  satpamCtx.strokeStyle = '#f8fafc';
  satpamCtx.lineWidth = 6;
  satpamCtx.strokeRect(6, 6, 500, 116);
  satpamCtx.fillStyle = '#ffffff';
  satpamCtx.textAlign = 'center';
  satpamCtx.textBaseline = 'middle';
  satpamCtx.font = '900 56px "Plus Jakarta Sans", system-ui, sans-serif';
  satpamCtx.fillText('POS SATPAM', 256, 66);
  const posSatpamSignMap = track(finalizeTexture(satpamCanvas, true, aniso, 1, 1));

  // 13. Toilet Gender Icon Texture
  const makeToiletSign = (isMale: boolean) => {
    const [tc, tctx] = makeCanvas(128, 128);
    tctx.fillStyle = '#1d4ed8';
    tctx.fillRect(0, 0, 128, 128);
    tctx.strokeStyle = '#ffffff';
    tctx.lineWidth = 6;
    tctx.strokeRect(6, 6, 116, 116);
    tctx.fillStyle = '#ffffff';
    tctx.beginPath();
    tctx.arc(64, 34, 12, 0, Math.PI * 2);
    tctx.fill();
    if (isMale) {
      tctx.fillRect(48, 50, 32, 34);
      tctx.fillRect(50, 84, 11, 24);
      tctx.fillRect(67, 84, 11, 24);
    } else {
      tctx.beginPath();
      tctx.moveTo(52, 50);
      tctx.lineTo(76, 50);
      tctx.lineTo(86, 88);
      tctx.lineTo(42, 88);
      tctx.closePath();
      tctx.fill();
      tctx.fillRect(52, 88, 9, 20);
      tctx.fillRect(67, 88, 9, 20);
    }
    return track(finalizeTexture(tc, true, aniso, 1, 1));
  };
  const toiletMaleMap = makeToiletSign(true);
  const toiletFemaleMap = makeToiletSign(false);

  // 14. Radial Contact Shadow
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
    burgundyCorrugatedMap,
    corrugatedWallMap,
    corrugatedWallBump,
    terracottaTileMap,
    terracottaTileBump,
    asphaltMap,
    roadLaneMap,
    lawnMap,
    paddyGrainMap,
    weatheredConcreteMap,
    burlapSackMap,
    boomStripeMap,
    posSatpamSignMap,
    toiletMaleMap,
    toiletFemaleMap,
    radialShadowMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

// ============================================================================
// PBR MATERIAL LIBRARY
// ============================================================================

function createMataiwoiMaterials(
  tex: ReturnType<typeof createMataiwoiTextures>,
  isSoftwareGl: boolean,
) {
  const all: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const plinthStone = reg(
    new THREE.MeshStandardMaterial({ color: 0x3f434a, roughness: 0.88, metalness: 0.05 }),
  );
  const concreteCurb = reg(
    new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.8, metalness: 0.04 }),
  );
  const concreteLight = reg(
    new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.78, metalness: 0.04 }),
  );
  const concreteApron = reg(
    new THREE.MeshStandardMaterial({ color: 0xcbc7be, roughness: 0.86, metalness: 0.02 }),
  );
  const fencePanelMat = reg(
    new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.85, metalness: 0.04 }),
  );
  const asphalt = reg(
    new THREE.MeshStandardMaterial({ map: tex.asphaltMap, roughness: 0.9, metalness: 0.04 }),
  );
  const roadLane = reg(
    new THREE.MeshStandardMaterial({ map: tex.roadLaneMap, roughness: 0.88, metalness: 0.04 }),
  );
  const lawn = reg(
    new THREE.MeshStandardMaterial({ map: tex.lawnMap, roughness: 0.94, metalness: 0.0 }),
  );
  const paddyGrain = reg(
    new THREE.MeshStandardMaterial({ map: tex.paddyGrainMap, roughness: 0.92, metalness: 0.0 }),
  );
  const weatheredConcrete = reg(
    new THREE.MeshStandardMaterial({
      map: tex.weatheredConcreteMap,
      roughness: 0.9,
      metalness: 0.02,
    }),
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
  const burgundyRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.burgundyCorrugatedMap,
      bumpMap: tex.corrugatedRoofBump,
      bumpScale: 0.075,
      roughness: 0.42,
      metalness: 0.34,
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
  const warehouseOrangeWall = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      map: tex.corrugatedWallMap,
      bumpMap: tex.corrugatedWallBump,
      bumpScale: 0.055,
      roughness: 0.45,
      metalness: 0.3,
    }),
  );
  const darkBaseWall = reg(
    new THREE.MeshStandardMaterial({ color: 0x2b313a, roughness: 0.72, metalness: 0.15 }),
  );
  const rollShutter = reg(
    new THREE.MeshStandardMaterial({
      color: 0x7b8491,
      bumpMap: tex.corrugatedWallBump,
      bumpScale: 0.07,
      roughness: 0.38,
      metalness: 0.62,
    }),
  );
  const steelSilver = reg(
    new THREE.MeshStandardMaterial({ color: 0xd1d7e0, roughness: 0.24, metalness: 0.85 }),
  );
  const domeSilver = reg(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.9 }),
  );
  const goldAccent = reg(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.88 }),
  );
  const houseWall = reg(
    new THREE.MeshStandardMaterial({ color: 0xefe7d3, roughness: 0.84, metalness: 0.02 }),
  );
  const terracottaRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.terracottaTileMap,
      bumpMap: tex.terracottaTileBump,
      bumpScale: 0.085,
      roughness: 0.54,
      metalness: 0.08,
    }),
  );
  const fasciaWhite = reg(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7, metalness: 0.05 }),
  );
  const darkWoodDoor = reg(
    new THREE.MeshStandardMaterial({ color: 0x4a3121, roughness: 0.52, metalness: 0.08 }),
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
    new THREE.MeshStandardMaterial({ color: 0x1e232a, roughness: 0.32, metalness: 0.82 }),
  );
  const boomStripe = reg(
    new THREE.MeshStandardMaterial({ map: tex.boomStripeMap, roughness: 0.4, metalness: 0.15 }),
  );
  const posSatpamSign = reg(
    new THREE.MeshStandardMaterial({ map: tex.posSatpamSignMap, roughness: 0.45, metalness: 0.05 }),
  );
  const toiletMaleSign = reg(
    new THREE.MeshStandardMaterial({ map: tex.toiletMaleMap, roughness: 0.4, metalness: 0.05 }),
  );
  const toiletFemaleSign = reg(
    new THREE.MeshStandardMaterial({ map: tex.toiletFemaleMap, roughness: 0.4, metalness: 0.05 }),
  );
  const waterTankBlue = reg(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.32, metalness: 0.15 }),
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
  const carWhite = reg(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: isSoftwareGl ? 0.35 : 0.22,
      metalness: 0.35,
    }),
  );
  const carDark = reg(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: isSoftwareGl ? 0.35 : 0.22,
      metalness: 0.45,
    }),
  );
  const carCream = reg(
    new THREE.MeshStandardMaterial({
      color: 0xdccbb2,
      roughness: isSoftwareGl ? 0.35 : 0.25,
      metalness: 0.3,
    }),
  );
  const truckCab = reg(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.35 }),
  );
  const forkliftYellow = reg(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.35 }),
  );
  const tireRubber = reg(
    new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.85, metalness: 0.05 }),
  );
  const yellowSafety = reg(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.2 }),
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
      opacity: 0.46,
    }),
  );

  return {
    plinthStone,
    concreteCurb,
    concreteLight,
    concreteApron,
    fencePanelMat,
    asphalt,
    roadLane,
    lawn,
    paddyGrain,
    weatheredConcrete,
    warehouseRoof,
    burgundyRoof,
    warehouseWall,
    warehouseOrangeWall,
    darkBaseWall,
    rollShutter,
    steelSilver,
    domeSilver,
    goldAccent,
    houseWall,
    terracottaRoof,
    fasciaWhite,
    darkWoodDoor,
    windowFrame,
    windowGlass,
    wroughtIron,
    boomStripe,
    posSatpamSign,
    toiletMaleSign,
    toiletFemaleSign,
    waterTankBlue,
    burlapSack,
    woodPallet,
    warehouseFloor,
    treeTrunk,
    treeCanopy,
    shrubFoliage,
    carWhite,
    carDark,
    carCream,
    truckCab,
    forkliftYellow,
    tireRubber,
    yellowSafety,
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

function tagZone(obj: THREE.Object3D, zoneId: MataiwoiZoneId) {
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
// MAIN GD MATAIWOI COMPLEX FACTORY
// ============================================================================

export function createMataiwoi3D(options: Complex3DOptions = {}): Complex3DInstance {
  const {
    maxAnisotropy = 4,
    isSoftwareGl = false,
    includeOuterGround = true,
    initialGateOpen = false,
    initialDoorsOpen = false,
    initialPaddyVisible = true,
  } = options;

  const textures = createMataiwoiTextures(maxAnisotropy);
  const mats = createMataiwoiMaterials(textures, isSoftwareGl);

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
  group.name = 'KompleksGudangMataiwoi3D';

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
  // 1. BASE PLINTH, EXTERIOR FRONT ROAD, CENTRAL ROADWAY & LAWN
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
    trackGeo(new THREE.PlaneGeometry(62, 108)),
    mats.contactShadow,
  );
  plinthShadow.userData.excludeFromFit = true;
  plinthShadow.rotation.x = -Math.PI / 2;
  plinthShadow.position.set(0, -1.08, 3.0);
  group.add(plinthShadow);

  // Dark stone base plinth covering compound + exterior front road strip
  const plinthMesh = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(50.2, 1.1, 96.4)),
    mats.plinthStone,
    false,
    true,
  );
  plinthMesh.position.set(0, -0.55, 2.8);
  group.add(plinthMesh);

  // Exterior South Asphalt Street in front of main gate
  const frontRoad = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(50.2, 0.14, 6.4)),
    mats.asphalt,
    false,
    true,
  );
  frontRoad.position.set(0, 0.07, 47.6);
  const frontSidewalk = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(50.2, 0.16, 1.8)),
    mats.concreteCurb,
    false,
    true,
  );
  frontSidewalk.position.set(0, 0.08, 43.6);
  group.add(frontRoad, frontSidewalk);

  // Base green grass ground inside compound
  const baseLawn = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(48.8, 0.06, 86.2)),
    mats.lawn,
    false,
    true,
  );
  baseLawn.position.set(0, 0.03, -0.2);
  group.add(baseLawn);

  // Central North-South Asphalt Roadway (x = +3.0)
  const mainAxisRoad = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(5.6, 0.1, 86.0)),
    mats.roadLane,
    false,
    true,
  );
  mainAxisRoad.position.set(3.0, 0.065, 1.5);
  group.add(mainAxisRoad);

  // Concrete road curbs flanking central road
  for (const cx of [-0.05, 6.05]) {
    const cStrip = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.42, 0.12, 82.0)),
      mats.concreteCurb,
      false,
      true,
    );
    cStrip.position.set(cx, 0.08, 0.0);
    group.add(cStrip);
  }

  // West Paved Asphalt Yard (serving Warehouse NW, Weigh Shelter & Warehouse SW)
  const westAsphaltYard = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(23.6, 0.08, 42.5)),
    mats.asphalt,
    false,
    true,
  );
  westAsphaltYard.position.set(-11.8, 0.055, -5.2);
  group.add(westAsphaltYard);

  // East Paved Asphalt Forecourts (for Rice Mill, Red Warehouse, Mushola/Toilet, Office Parking)
  const eastMillYard = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(17.5, 0.08, 17.0)),
    mats.asphalt,
    false,
    true,
  );
  eastMillYard.position.set(14.5, 0.055, -20.5);
  const eastMidYard = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(17.5, 0.08, 14.5)),
    mats.asphalt,
    false,
    true,
  );
  eastMidYard.position.set(14.5, 0.055, -3.5);
  const eastParkingYard = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(16.8, 0.08, 8.2)),
    mats.asphalt,
    false,
    true,
  );
  eastParkingYard.position.set(14.0, 0.055, 25.8);
  group.add(eastMillYard, eastMidYard, eastParkingYard);

  // ============================================================================
  // 2. NORTH-WEST DRYING COURT + RED-ROOFED CORRIDOR SHED (drying_court_west)
  // ============================================================================

  const dryWestGroup = new THREE.Group();
  const dwRim = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(18.0, 0.12, 12.8)),
    mats.concreteApron,
    false,
    true,
  );
  dwRim.position.set(-12.2, 0.08, -34.5);
  const dwPad = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(17.0, 0.14, 11.8)),
    mats.weatheredConcrete,
    false,
    true,
  );
  dwPad.position.set(-12.2, 0.09, -34.5);
  const dwPaddy = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(16.2, 0.08, 11.0)),
    mats.paddyGrain,
    true,
    true,
  );
  dwPaddy.position.set(-12.2, 0.17, -34.5);
  dwPaddy.visible = initialPaddyVisible;
  dryWestGroup.add(dwRim, dwPad, dwPaddy);

  // Long Burgundy-Red Roofed Corridor Shed along East edge of NW Drying Court
  const shedX = -1.6;
  const shedZ = -34.5;
  const shedSlab = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.5, 0.14, 12.8)),
    mats.concreteApron,
    false,
    true,
  );
  shedSlab.position.set(shedX, 0.09, shedZ);
  dryWestGroup.add(shedSlab);
  for (let sz = -40.2; sz <= -28.8; sz += 2.85) {
    for (const sx of [shedX - 0.95, shedX + 0.95]) {
      const post = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(0.16, 2.3, 0.16)),
        mats.darkBaseWall,
      );
      post.position.set(sx, 1.25, sz);
      dryWestGroup.add(post);
    }
  }
  const shedRoof = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.8, 0.18, 13.2)),
    mats.burgundyRoof,
  );
  shedRoof.position.set(shedX, 2.55, shedZ);
  shedRoof.rotation.z = -0.14;
  dryWestGroup.add(shedRoof);

  tagZone(dryWestGroup, 'drying_court_west');
  interactiveTargets.push(dryWestGroup);
  group.add(dryWestGroup);

  // ============================================================================
  // 3. NORTH-EAST WEATHERED CONCRETE DRYING COURT (drying_court_east)
  // ============================================================================

  const dryEastGroup = new THREE.Group();
  const deRim = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(16.2, 0.12, 12.6)),
    mats.concreteApron,
    false,
    true,
  );
  deRim.position.set(14.5, 0.08, -34.5);
  const deSlab = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(15.2, 0.14, 11.6)),
    mats.weatheredConcrete,
    false,
    true,
  );
  deSlab.position.set(14.5, 0.09, -34.5);
  dryEastGroup.add(deRim, deSlab);

  tagZone(dryEastGroup, 'drying_court_east');
  interactiveTargets.push(dryEastGroup);
  group.add(dryEastGroup);

  // ============================================================================
  // HELPER: INDUSTRIAL GABLE WAREHOUSE BUILDER (East-West Ridge)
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

  // ============================================================================
  // 4. NORTH-WEST WAREHOUSE 1 + TRUCK & FORKLIFT (warehouse_nw)
  // ============================================================================

  const wh1Group = new THREE.Group();
  const wh1X = -10.8;
  const wh1Z = -21.2;
  const wh1W = 16.8;
  const wh1D = 10.6;
  const wh1H = 4.6;
  const wh1Ridge = 2.2;

  const wh1Apron = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wh1W + 1.8, 0.18, wh1D + 2.0)),
    mats.concreteApron,
    false,
    true,
  );
  wh1Apron.position.set(wh1X, 0.12, wh1Z);
  const wh1Floor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wh1W - 0.3, 0.1, wh1D - 0.3)),
    mats.warehouseFloor,
    false,
    true,
  );
  wh1Floor.position.set(wh1X, 0.24, wh1Z);
  wh1Group.add(wh1Apron, wh1Floor);

  // Walls (East-West orientation)
  const wT = 0.28;
  const wh1North = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wh1W, wh1H, wT)),
    mats.warehouseOrangeWall,
  );
  wh1North.position.set(wh1X, 0.22 + wh1H / 2, wh1Z - wh1D / 2 + wT / 2);
  const wh1West = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wT, wh1H, wh1D)),
    mats.warehouseOrangeWall,
  );
  wh1West.position.set(wh1X - wh1W / 2 + wT / 2, 0.22 + wh1H / 2, wh1Z);
  const wh1East = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wT, wh1H, wh1D)),
    mats.warehouseOrangeWall,
  );
  wh1East.position.set(wh1X + wh1W / 2 - wT / 2, 0.22 + wh1H / 2, wh1Z);
  wh1Group.add(wh1North, wh1West, wh1East);

  // South front wall with 2 roll-up door bays
  const wh1FrontZ = wh1Z + wh1D / 2 - wT / 2;
  const wh1FrontLeft = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.0, wh1H, wT)),
    mats.warehouseOrangeWall,
  );
  wh1FrontLeft.position.set(wh1X - wh1W / 2 + 1.5, 0.22 + wh1H / 2, wh1FrontZ);
  const wh1FrontMid = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(4.4, wh1H, wT)),
    mats.warehouseOrangeWall,
  );
  wh1FrontMid.position.set(wh1X + 0.1, 0.22 + wh1H / 2, wh1FrontZ);
  const wh1FrontRight = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.6, wh1H, wT)),
    mats.warehouseOrangeWall,
  );
  wh1FrontRight.position.set(wh1X + wh1W / 2 - 1.3, 0.22 + wh1H / 2, wh1FrontZ);
  const wh1Lintel1 = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.6, 1.5, wT)),
    mats.warehouseOrangeWall,
  );
  wh1Lintel1.position.set(wh1X - 3.9, 0.22 + wh1H - 0.75, wh1FrontZ);
  const wh1Lintel2 = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.4, 1.5, wT)),
    mats.warehouseOrangeWall,
  );
  wh1Lintel2.position.set(wh1X + 4.0, 0.22 + wh1H - 0.75, wh1FrontZ);
  wh1Group.add(wh1FrontLeft, wh1FrontMid, wh1FrontRight, wh1Lintel1, wh1Lintel2);

  // Dark base band on front wall
  const wh1BandL = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.05, 0.8, 0.34)),
    mats.darkBaseWall,
  );
  wh1BandL.position.set(wh1X - wh1W / 2 + 1.5, 0.62, wh1FrontZ);
  const wh1BandM = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(4.45, 0.8, 0.34)),
    mats.darkBaseWall,
  );
  wh1BandM.position.set(wh1X + 0.1, 0.62, wh1FrontZ);
  const wh1BandR = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.65, 0.8, 0.34)),
    mats.darkBaseWall,
  );
  wh1BandR.position.set(wh1X + wh1W / 2 - 1.3, 0.62, wh1FrontZ);
  wh1Group.add(wh1BandL, wh1BandM, wh1BandR);

  // Animated Roll Doors for Warehouse 1
  for (const [dx, dw] of [
    [wh1X - 3.9, 3.3],
    [wh1X + 4.0, 3.1],
  ]) {
    const rdH = 3.1;
    const rd = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(dw, rdH, 0.16)),
      mats.rollShutter,
    );
    rd.position.set(dx, 0.22 + rdH / 2, wh1FrontZ + 0.04);
    wh1Group.add(rd);
    rollDoors.push({
      mesh: rd,
      closedY: 0.22 + rdH / 2,
      openY: 0.22 + rdH - 0.18,
      closedScaleY: 1,
    });
  }

  // West side awning
  const wh1SideAwning = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.7, 0.14, 8.6)),
    mats.terracottaRoof,
  );
  wh1SideAwning.position.set(wh1X - wh1W / 2 - 0.85, 3.85, wh1Z);
  wh1SideAwning.rotation.z = 0.2;
  wh1Group.add(wh1SideAwning);

  // Interior Rice Sacks (visible when roof lifts)
  addRiceSackStack(wh1Group, wh1X - 4.5, 0.28, wh1Z - 1.5, 2, 3, 4);
  addRiceSackStack(wh1Group, wh1X + 3.5, 0.28, wh1Z - 1.5, 2, 3, 4);

  // Liftable Gable Roof (ridge East-West along X) + 3 Turbine Vents
  const wh1RoofGroup = new THREE.Group();
  wh1RoofGroup.position.set(wh1X, 0.22 + wh1H, wh1Z);
  const gable1 = addShadowMesh(
    trackGeo(createGablePrismGeometry(wh1D, wh1Ridge, wh1W - 0.1)),
    mats.warehouseOrangeWall,
  );
  gable1.rotation.y = Math.PI / 2;
  wh1RoofGroup.add(gable1);

  const sLen1 = Math.hypot(wh1D / 2 + 0.55, wh1Ridge);
  const sAng1 = Math.atan2(wh1Ridge, wh1D / 2 + 0.55);
  const rPanel1 = trackGeo(new THREE.BoxGeometry(wh1W + 0.9, 0.16, sLen1));
  const rNorth1 = addShadowMesh(rPanel1, mats.terracottaRoof);
  rNorth1.position.set(0, wh1Ridge / 2 + 0.08, -(wh1D / 2 + 0.55) / 2);
  rNorth1.rotation.x = -sAng1;
  const rSouth1 = addShadowMesh(rPanel1, mats.terracottaRoof);
  rSouth1.position.set(0, wh1Ridge / 2 + 0.08, (wh1D / 2 + 0.55) / 2);
  rSouth1.rotation.x = sAng1;
  wh1RoofGroup.add(rNorth1, rSouth1);

  for (const vx of [-4.8, 0, 4.8]) {
    const vent = addShadowMesh(
      trackGeo(new THREE.CylinderGeometry(0.4, 0.45, 0.55, 12)),
      mats.steelSilver,
    );
    vent.position.set(vx, wh1Ridge + 0.32, 0);
    wh1RoofGroup.add(vent);
  }
  wh1RoofGroup.userData.isRoof = true;
  wh1Group.add(wh1RoofGroup);
  roofLiftGroups.push({ group: wh1RoofGroup, baseY: 0.22 + wh1H, liftAmount: 5.2 });

  // White Box Truck backed up to East bay & Yellow Forklift beside it
  const truckGroup = new THREE.Group();
  const tBox = addShadowMesh(trackGeo(new THREE.BoxGeometry(2.1, 2.2, 4.0)), mats.carWhite);
  tBox.position.set(0, 1.55, -0.5);
  const tCab = addShadowMesh(trackGeo(new THREE.BoxGeometry(1.95, 1.7, 1.5)), mats.truckCab);
  tCab.position.set(0, 1.28, 2.35);
  const tWind = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.75, 0.72, 0.1)),
    mats.windowGlass,
  );
  tWind.position.set(0, 1.52, 3.08);
  truckGroup.add(tBox, tCab, tWind);
  const tWheelGeo = trackGeo(new THREE.CylinderGeometry(0.38, 0.38, 0.25, 14));
  tWheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-0.95, 2.2],
    [0.95, 2.2],
    [-0.95, -1.6],
    [0.95, -1.6],
  ]) {
    const tw = addShadowMesh(tWheelGeo, mats.tireRubber);
    tw.position.set(wx, 0.38, wz);
    truckGroup.add(tw);
  }
  truckGroup.position.set(wh1X + 4.0, 0.1, wh1FrontZ + 3.1);
  wh1Group.add(truckGroup);

  const forkGroup = new THREE.Group();
  const flBody = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.95, 0.75, 1.45)),
    mats.forkliftYellow,
  );
  flBody.position.set(0, 0.56, 0);
  const flCage = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.86, 0.85, 0.9)),
    mats.wroughtIron,
  );
  flCage.position.set(0, 1.32, -0.1);
  const flMast = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.65, 1.75, 0.12)),
    mats.wroughtIron,
  );
  flMast.position.set(0, 1.05, 0.8);
  forkGroup.add(flBody, flCage, flMast);
  forkGroup.position.set(wh1X + 6.9, 0.1, wh1FrontZ + 2.2);
  forkGroup.rotation.y = -Math.PI * 0.42;
  wh1Group.add(forkGroup);

  const wh1Light = new THREE.PointLight(0xffd28e, 0, 22, 1.5);
  wh1Light.position.set(wh1X, 4.0, wh1Z);
  wh1Group.add(wh1Light);
  nightPointLights.push(wh1Light);

  wh1Group.userData.floorY = .29;
  wh1Group.userData.floorPlan = [[wh1X, wh1Z, wh1W, wh1D]];
  tagZone(wh1Group, 'warehouse_nw');
  interactiveTargets.push(wh1Group);
  group.add(wh1Group);

  // ============================================================================
  // 5. WEST PERIMETER WEIGH SHELTER + CREAM SEDAN (weigh_shelter)
  // ============================================================================

  const weighGroup = new THREE.Group();
  const wsX = -21.2;
  const wsZ = -10.5;
  const wsPad = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.0, 0.18, 3.8)),
    mats.concreteApron,
    false,
    true,
  );
  wsPad.position.set(wsX, 0.12, wsZ);
  weighGroup.add(wsPad);
  for (const [px, pz] of [
    [-1.15, -1.5],
    [1.15, -1.5],
    [-1.15, 1.5],
    [1.15, 1.5],
  ]) {
    const pCol = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.18, 2.3, 0.18)),
      mats.concreteLight,
    );
    pCol.position.set(wsX + px, 1.35, wsZ + pz);
    weighGroup.add(pCol);
  }
  const wsRoof = addShadowMesh(
    trackGeo(createHippedRoofGeometry(2.8, 3.6, 1.0, 0.45)),
    mats.warehouseRoof,
  );
  wsRoof.position.set(wsX, 2.5, wsZ);
  weighGroup.add(wsRoof);

  // Small cream sedan parked south of weigh shelter
  const buildSedan = (mat: THREE.Material) => {
    const car = new THREE.Group();
    const chassis = addShadowMesh(trackGeo(new THREE.BoxGeometry(1.7, 0.58, 3.8)), mat);
    chassis.position.set(0, 0.48, 0);
    const cabin = addShadowMesh(trackGeo(new THREE.BoxGeometry(1.48, 0.52, 2.0)), mat);
    cabin.position.set(0, 0.98, -0.15);
    const glass = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.5, 0.42, 1.88)),
      mats.windowGlass,
    );
    glass.position.set(0, 0.96, -0.15);
    car.add(chassis, cabin, glass);
    const cWGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12));
    cWGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.82, 1.15],
      [0.82, 1.15],
      [-0.82, -1.15],
      [0.82, -1.15],
    ]) {
      const cwMesh = addShadowMesh(cWGeo, mats.tireRubber);
      cwMesh.position.set(wx, 0.28, wz);
      car.add(cwMesh);
    }
    return car;
  };
  const westCar = buildSedan(mats.carCream);
  westCar.position.set(-20.8, 0.09, -5.8);
  weighGroup.add(westCar);

  tagZone(weighGroup, 'weigh_shelter');
  interactiveTargets.push(weighGroup);
  group.add(weighGroup);

  // ============================================================================
  // 6. SOUTH-WEST WAREHOUSE 2 + STACKED RICE SACKS (warehouse_sw)
  // ============================================================================

  const wh2Group = new THREE.Group();
  const wh2X = -10.5;
  const wh2Z = -1.5;
  const wh2W = 16.8;
  const wh2D = 11.4;
  const wh2H = 4.6;
  const wh2Ridge = 2.2;

  const wh2Apron = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wh2W + 2.2, 0.18, wh2D + 2.6)),
    mats.concreteApron,
    false,
    true,
  );
  wh2Apron.position.set(wh2X, 0.12, wh2Z);
  const wh2Floor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wh2W - 0.3, 0.1, wh2D - 0.3)),
    mats.warehouseFloor,
    false,
    true,
  );
  wh2Floor.position.set(wh2X, 0.24, wh2Z);
  wh2Group.add(wh2Apron, wh2Floor);

  const wh2North = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wh2W, wh2H, wT)),
    mats.warehouseOrangeWall,
  );
  wh2North.position.set(wh2X, 0.22 + wh2H / 2, wh2Z - wh2D / 2 + wT / 2);
  const wh2West = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wT, wh2H, wh2D)),
    mats.warehouseOrangeWall,
  );
  wh2West.position.set(wh2X - wh2W / 2 + wT / 2, 0.22 + wh2H / 2, wh2Z);
  const wh2East = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wT, wh2H, wh2D)),
    mats.warehouseOrangeWall,
  );
  wh2East.position.set(wh2X + wh2W / 2 - wT / 2, 0.22 + wh2H / 2, wh2Z);
  wh2Group.add(wh2North, wh2West, wh2East);

  const wh2FrontZ = wh2Z + wh2D / 2 - wT / 2;
  const wh2FrontWall = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wh2W, wh2H, wT)),
    mats.warehouseOrangeWall,
  );
  wh2FrontWall.position.set(wh2X, 0.22 + wh2H / 2, wh2FrontZ);
  const wh2FrontBand = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wh2W + 0.1, 0.78, 0.34)),
    mats.darkBaseWall,
  );
  wh2FrontBand.position.set(wh2X, 0.61, wh2FrontZ);
  wh2Group.add(wh2FrontWall, wh2FrontBand);

  // Two Protruding Loading Bays with Roll-Up Doors & Awning Canopies
  for (const bx of [wh2X - 4.2, wh2X + 3.8]) {
    const bayCanopy = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(4.4, 0.14, 2.2)),
      mats.terracottaRoof,
    );
    bayCanopy.position.set(bx, 3.65, wh2FrontZ + 1.05);
    bayCanopy.rotation.x = 0.15;
    wh2Group.add(bayCanopy);

    for (const px of [bx - 1.9, bx + 1.9]) {
      const bPost = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(0.18, 3.4, 0.18)),
        mats.darkBaseWall,
      );
      bPost.position.set(px, 1.9, wh2FrontZ + 1.9);
      const bollard = addShadowMesh(
        trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.75, 10)),
        mats.yellowSafety,
      );
      bollard.position.set(px + (px < bx ? -0.25 : 0.25), 0.55, wh2FrontZ + 2.1);
      wh2Group.add(bPost, bollard);
    }

    const rdH = 3.0;
    const rd = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(3.2, rdH, 0.16)),
      mats.rollShutter,
    );
    rd.position.set(bx, 0.22 + rdH / 2, wh2FrontZ + 0.1);
    wh2Group.add(rd);
    rollDoors.push({
      mesh: rd,
      closedY: 0.22 + rdH / 2,
      openY: 0.22 + rdH - 0.18,
      closedScaleY: 1,
    });
  }

  // Interior rice sacks
  addRiceSackStack(wh2Group, wh2X - 4.2, 0.28, wh2Z - 1.4, 2, 3, 4);
  addRiceSackStack(wh2Group, wh2X + 3.8, 0.28, wh2Z - 1.4, 2, 3, 4);

  // Exterior long row of palletized rice sack stacks along West edge of Warehouse 2
  for (let i = 0; i < 4; i++) {
    addRiceSackStack(wh2Group, wh2X - wh2W / 2 - 2.6, 0.09, wh2Z - 4.2 + i * 2.9, 3, 2, 3);
  }

  // Liftable Roof for Warehouse 2
  const wh2RoofGroup = new THREE.Group();
  wh2RoofGroup.position.set(wh2X, 0.22 + wh2H, wh2Z);
  const gable2 = addShadowMesh(
    trackGeo(createGablePrismGeometry(wh2D, wh2Ridge, wh2W - 0.1)),
    mats.warehouseOrangeWall,
  );
  gable2.rotation.y = Math.PI / 2;
  wh2RoofGroup.add(gable2);
  const sLen2 = Math.hypot(wh2D / 2 + 0.55, wh2Ridge);
  const sAng2 = Math.atan2(wh2Ridge, wh2D / 2 + 0.55);
  const rPanel2 = trackGeo(new THREE.BoxGeometry(wh2W + 0.9, 0.16, sLen2));
  const rNorth2 = addShadowMesh(rPanel2, mats.terracottaRoof);
  rNorth2.position.set(0, wh2Ridge / 2 + 0.08, -(wh2D / 2 + 0.55) / 2);
  rNorth2.rotation.x = -sAng2;
  const rSouth2 = addShadowMesh(rPanel2, mats.terracottaRoof);
  rSouth2.position.set(0, wh2Ridge / 2 + 0.08, (wh2D / 2 + 0.55) / 2);
  rSouth2.rotation.x = sAng2;
  wh2RoofGroup.add(rNorth2, rSouth2);
  wh2RoofGroup.userData.isRoof = true;
  wh2Group.add(wh2RoofGroup);
  roofLiftGroups.push({ group: wh2RoofGroup, baseY: 0.22 + wh2H, liftAmount: 5.2 });

  const wh2Light = new THREE.PointLight(0xffd28e, 0, 22, 1.5);
  wh2Light.position.set(wh2X, 4.0, wh2Z);
  wh2Group.add(wh2Light);
  nightPointLights.push(wh2Light);

  wh2Group.userData.floorY = .29;
  wh2Group.userData.floorPlan = [[wh2X, wh2Z, wh2W, wh2D]];
  tagZone(wh2Group, 'warehouse_sw');
  interactiveTargets.push(wh2Group);
  group.add(wh2Group);

  // ============================================================================
  // 7. NORTH-EAST RICE MILL & SILO PLANT (rice_mill)
  // ============================================================================

  const millGroup = new THREE.Group();
  const millX = 16.0;
  const millZ = -21.2;
  const millW = 12.2;
  const millD = 10.6;
  const millH = 5.4;

  const millApron = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(17.2, 0.18, 12.4)),
    mats.concreteApron,
    false,
    true,
  );
  millApron.position.set(14.0, 0.12, millZ);
  const millBody = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(millW, millH, millD)),
    mats.warehouseWall,
  );
  millBody.position.set(millX, 0.21 + millH / 2, millZ);
  millGroup.add(millApron, millBody);

  // Front loading bay canopy + truck cab peeking out
  const millBayCanopy = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(6.8, 0.14, 3.2)),
    mats.warehouseRoof,
  );
  millBayCanopy.position.set(millX - 1.5, 4.2, millZ + millD / 2 + 1.5);
  millBayCanopy.rotation.x = 0.14;
  const millDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.4, 3.2, 0.16)),
    mats.rollShutter,
  );
  millDoor.position.set(millX - 1.5, 1.8, millZ + millD / 2 + 0.08);
  millGroup.add(millBayCanopy, millDoor);
  rollDoors.push({
    mesh: millDoor,
    closedY: 1.8,
    openY: 3.2,
    closedScaleY: 1,
  });

  // Liftable Stepped Mill Roof
  const millRoofGroup = new THREE.Group();
  millRoofGroup.position.set(millX, 0.21 + millH, millZ);
  const millRoofSlope = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(millW + 0.8, 0.22, millD + 0.8)),
    mats.warehouseRoof,
  );
  millRoofSlope.position.y = 0.5;
  const millClerestory = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(millW * 0.65, 1.15, millD * 0.65)),
    mats.warehouseWall,
  );
  millClerestory.position.y = 1.05;
  const millClerestoryRoof = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(millW * 0.68, 0.18, millD * 0.68)),
    mats.warehouseRoof,
  );
  millClerestoryRoof.position.y = 1.72;
  millRoofGroup.add(millRoofSlope, millClerestory, millClerestoryRoof);
  millGroup.add(millRoofGroup);
  roofLiftGroups.push({ group: millRoofGroup, baseY: 0.21 + millH, liftAmount: 5.0 });

  // Tall Stainless-Steel Grain Silos & Elevator Tower (West side of Mill)
  for (const [sx, sz, h, r] of [
    [8.8, -22.8, 7.8, 1.15],
    [8.8, -19.2, 8.2, 1.2],
  ]) {
    const legStand = addShadowMesh(
      trackGeo(new THREE.CylinderGeometry(r * 0.9, r * 0.9, 1.2, 12)),
      mats.darkBaseWall,
    );
    legStand.position.set(sx, 0.8, sz);
    const siloCyl = addShadowMesh(
      trackGeo(new THREE.CylinderGeometry(r, r, h - 2.2, 18)),
      mats.steelSilver,
    );
    siloCyl.position.set(sx, 1.4 + (h - 2.2) / 2, sz);
    const siloCone = addShadowMesh(
      trackGeo(new THREE.ConeGeometry(r + 0.05, 1.1, 18)),
      mats.steelSilver,
    );
    siloCone.position.set(sx, 1.4 + (h - 2.2) + 0.55, sz);
    millGroup.add(legStand, siloCyl, siloCone);
  }
  const elevTower = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.1, 9.5, 1.1)),
    mats.steelSilver,
  );
  elevTower.position.set(8.8, 4.95, -24.8);
  const chutePipe = addShadowMesh(
    trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 4.8, 8)),
    mats.steelSilver,
  );
  chutePipe.rotation.z = Math.PI / 2 - 0.2;
  chutePipe.position.set(10.6, 7.8, -22.5);
  // Corrugated Side Awning Shed next to silos
  const siloAwning = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.6, 0.14, 9.6)),
    mats.warehouseRoof,
  );
  siloAwning.position.set(7.1, 3.8, -21.2);
  siloAwning.rotation.z = 0.16;
  millGroup.add(elevTower, chutePipe, siloAwning);

  tagZone(millGroup, 'rice_mill');
  interactiveTargets.push(millGroup);
  group.add(millGroup);

  // ============================================================================
  // 8. MID-EAST RED-ROOFED WAREHOUSE (warehouse_red)
  // ============================================================================

  const whRedGroup = new THREE.Group();
  const wrX = 14.5;
  const wrZ = -7.2;
  const wrW = 14.0;
  const wrD = 8.8;
  const wrH = 3.8;
  const wrRidge = 1.9;

  const wrApron = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wrW + 1.4, 0.18, wrD + 1.6)),
    mats.concreteApron,
    false,
    true,
  );
  wrApron.position.set(wrX, 0.12, wrZ);
  const wrBody = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(wrW, wrH, wrD)),
    mats.warehouseOrangeWall,
  );
  wrBody.position.set(wrX, 0.21 + wrH / 2, wrZ);
  const wrDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.4, 2.8, 0.18)),
    mats.rollShutter,
  );
  wrDoor.position.set(wrX - 1.5, 1.6, wrZ + wrD / 2 + 0.05);
  whRedGroup.add(wrApron, wrBody, wrDoor);
  rollDoors.push({
    mesh: wrDoor,
    closedY: 1.6,
    openY: 2.9,
    closedScaleY: 1,
  });

  const wrRoofGroup = new THREE.Group();
  wrRoofGroup.position.set(wrX, 0.21 + wrH, wrZ);
  const wrGable = addShadowMesh(
    trackGeo(createGablePrismGeometry(wrD, wrRidge, wrW - 0.1)),
    mats.warehouseOrangeWall,
  );
  wrGable.rotation.y = Math.PI / 2;
  const wrSLen = Math.hypot(wrD / 2 + 0.5, wrRidge);
  const wrSAng = Math.atan2(wrRidge, wrD / 2 + 0.5);
  const wrPanel = trackGeo(new THREE.BoxGeometry(wrW + 0.85, 0.16, wrSLen));
  const wrN = addShadowMesh(wrPanel, mats.terracottaRoof);
  wrN.position.set(0, wrRidge / 2 + 0.08, -(wrD / 2 + 0.5) / 2);
  wrN.rotation.x = -wrSAng;
  const wrS = addShadowMesh(wrPanel, mats.terracottaRoof);
  wrS.position.set(0, wrRidge / 2 + 0.08, (wrD / 2 + 0.5) / 2);
  wrS.rotation.x = wrSAng;
  wrRoofGroup.add(wrGable, wrN, wrS);
  wrRoofGroup.userData.isRoof = true;
  whRedGroup.add(wrRoofGroup);
  roofLiftGroups.push({ group: wrRoofGroup, baseY: 0.21 + wrH, liftAmount: 4.5 });

  whRedGroup.userData.floorY = .29;
  whRedGroup.userData.floorPlan = [[wrX, wrZ, wrW, wrD]];
  tagZone(whRedGroup, 'warehouse_red');
  interactiveTargets.push(whRedGroup);
  group.add(whRedGroup);

  // ============================================================================
  // 9. MUSHOLA WITH SILVER DOME (mushola) & TOILET BLOCK (toilet_block)
  // ============================================================================

  const musholaGroup = new THREE.Group();
  const muX = 9.8;
  const muZ = 4.6;
  const muCurb = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(6.8, 0.12, 6.8)),
    mats.concreteCurb,
    false,
    true,
  );
  muCurb.position.set(muX, 0.08, muZ);
  const muBase = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(5.0, 0.34, 5.0)),
    mats.concreteApron,
  );
  muBase.position.set(muX, 0.22, muZ);
  const muBody = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(4.4, 2.75, 4.4)),
    mats.houseWall,
  );
  muBody.position.set(muX, 0.39 + 1.375, muZ);
  musholaGroup.add(muCurb, muBase, muBody);

  // Three front doorway arches
  for (const ax of [-1.25, 0, 1.25]) {
    const archDoor = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.85, 1.85, 0.16)),
      mats.darkWoodDoor,
    );
    archDoor.position.set(muX + ax, 0.39 + 0.92, muZ + 2.22);
    musholaGroup.add(archDoor);
  }

  // Terracotta Hipped Roof + Lantern + Silver Dome + Crescent Finial
  const muRoofGroup = new THREE.Group();
  muRoofGroup.position.set(muX, 0.39 + 2.75, muZ);
  const muFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(5.3, 0.14, 5.3)),
    mats.fasciaWhite,
  );
  const muHip = addShadowMesh(
    trackGeo(createHippedRoofGeometry(4.4, 4.4, 1.65, 0.5)),
    mats.terracottaRoof,
  );
  const muLantern = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.5, 0.75, 1.5)),
    mats.houseWall,
  );
  muLantern.position.y = 1.55;
  const muDome = addShadowMesh(
    trackGeo(new THREE.SphereGeometry(0.9, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.65)),
    mats.domeSilver,
  );
  muDome.position.y = 1.95;
  const muFinial = addShadowMesh(
    trackGeo(new THREE.CylinderGeometry(0.04, 0.06, 0.65, 8)),
    mats.goldAccent,
  );
  muFinial.position.y = 3.0;
  muRoofGroup.add(muFascia, muHip, muLantern, muDome, muFinial);
  musholaGroup.add(muRoofGroup);
  roofLiftGroups.push({ group: muRoofGroup, baseY: 0.39 + 2.75, liftAmount: 3.4 });

  const muLight = new THREE.PointLight(0xffcb7d, 0, 10, 1.8);
  muLight.position.set(muX, 2.5, muZ + 2.6);
  musholaGroup.add(muLight);
  nightPointLights.push(muLight);

  tagZone(musholaGroup, 'mushola');
  interactiveTargets.push(musholaGroup);
  group.add(musholaGroup);

  // Restroom / Toilet Block with Blue Rooftop Water Tank
  const toiletGroup = new THREE.Group();
  const tbX = 18.2;
  const tbZ = 4.6;
  const tbBase = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(5.8, 0.25, 4.6)),
    mats.concreteApron,
  );
  tbBase.position.set(tbX, 0.15, tbZ);
  const tbBody = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(5.2, 2.6, 4.0)),
    mats.concreteLight,
  );
  tbBody.position.set(tbX, 0.27 + 1.3, tbZ);
  const tbRoof = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(5.6, 0.2, 4.4)),
    mats.concreteApron,
  );
  tbRoof.position.set(tbX, 2.95, tbZ);
  toiletGroup.add(tbBase, tbBody, tbRoof);

  // Male & Female doors & signs
  for (const [dx, signMat] of [
    [tbX - 1.25, mats.toiletMaleSign],
    [tbX + 1.25, mats.toiletFemaleSign],
  ] as const) {
    const tDoor = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.95, 1.95, 0.12)),
      mats.darkBaseWall,
    );
    tDoor.position.set(dx, 1.25, tbZ + 2.02);
    const tSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.58, 0.58)), signMat);
    tSign.position.set(dx, 1.45, tbZ + 2.09);
    toiletGroup.add(tDoor, tSign);
  }

  // Blue Rooftop Water Tank (Toren)
  const tankStand = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.4, 0.5, 1.4)),
    mats.darkBaseWall,
  );
  tankStand.position.set(tbX + 1.1, 3.3, tbZ - 0.5);
  const tankCyl = addShadowMesh(
    trackGeo(new THREE.CylinderGeometry(0.72, 0.72, 1.35, 16)),
    mats.waterTankBlue,
  );
  tankCyl.position.set(tbX + 1.1, 4.2, tbZ - 0.5);
  toiletGroup.add(tankStand, tankCyl);

  tagZone(toiletGroup, 'toilet_block');
  interactiveTargets.push(toiletGroup);
  group.add(toiletGroup);

  // ============================================================================
  // 10. MAIN ADMINISTRATION OFFICE + 3 PARKED CARS (office_main)
  // ============================================================================

  const officeGroup = new THREE.Group();
  const ofX = 14.2;
  const ofZ = 17.8;
  const ofW = 14.2;
  const ofD = 8.2;
  const ofH = 3.2;

  const ofIslandCurb = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(16.2, 0.12, 10.4)),
    mats.concreteCurb,
    false,
    true,
  );
  ofIslandCurb.position.set(ofX, 0.08, ofZ);
  const ofPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ofW + 0.5, 0.34, ofD + 0.5)),
    mats.concreteApron,
  );
  ofPlinth.position.set(ofX, 0.22, ofZ);
  const ofBody = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ofW, ofH, ofD)),
    mats.houseWall,
  );
  ofBody.position.set(ofX, 0.39 + ofH / 2, ofZ);
  officeGroup.add(ofIslandCurb, ofPlinth, ofBody);

  // Front Portico & Steps
  const ofPorch = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.34, 1.6)),
    mats.concreteLight,
  );
  ofPorch.position.set(ofX, 0.22, ofZ + ofD / 2 + 0.75);
  const ofCanopy = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(4.0, 0.22, 1.75)),
    mats.fasciaWhite,
  );
  ofCanopy.position.set(ofX, 3.25, ofZ + ofD / 2 + 0.75);
  const ofDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(1.8, 2.2, 0.14)),
    mats.darkWoodDoor,
  );
  ofDoor.position.set(ofX, 1.5, ofZ + ofD / 2 + 0.04);
  officeGroup.add(ofPorch, ofCanopy, ofDoor);
  for (const cx of [-1.65, 1.65]) {
    const pCol = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.24, 2.85, 0.24)),
      mats.fasciaWhite,
    );
    pCol.position.set(ofX + cx, 1.8, ofZ + ofD / 2 + 1.4);
    officeGroup.add(pCol);
  }

  // Wide Front Windows across both wings
  for (const wx of [-5.2, -3.3, 3.3, 5.2]) {
    const wf = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(1.45, 1.25, 0.1)),
      mats.windowFrame,
    );
    wf.position.set(ofX + wx, 1.85, ofZ + ofD / 2 + 0.04);
    const wg = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.25, 1.05, 0.12)),
      mats.windowGlass,
    );
    wg.position.set(ofX + wx, 1.85, ofZ + ofD / 2 + 0.05);
    officeGroup.add(wf, wg);
  }

  // Liftable Terracotta Hipped Roof
  const ofRoofGroup = new THREE.Group();
  ofRoofGroup.position.set(ofX, 0.39 + ofH, ofZ);
  const ofFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ofW + 1.2, 0.18, ofD + 1.2)),
    mats.fasciaWhite,
  );
  const ofHip = addShadowMesh(
    trackGeo(createHippedRoofGeometry(ofW, ofD, 2.55, 0.6)),
    mats.terracottaRoof,
  );
  ofHip.position.y = 0.08;
  ofRoofGroup.add(ofFascia, ofHip);
  officeGroup.add(ofRoofGroup);
  roofLiftGroups.push({ group: ofRoofGroup, baseY: 0.39 + ofH, liftAmount: 4.0 });

  // Parking bay lines & 3 parked sedans in front of office
  for (const lx of [7.8, 11.4, 15.0, 18.6, 21.8]) {
    const pLine = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.12, 0.02, 4.4)),
      mats.fasciaWhite,
    );
    pLine.position.set(lx, 0.11, 25.8);
    officeGroup.add(pLine);
  }
  const car1 = buildSedan(mats.carWhite);
  car1.position.set(9.6, 0.1, 25.8);
  const car2 = buildSedan(mats.carDark);
  car2.position.set(16.8, 0.1, 25.8);
  const car3 = buildSedan(mats.carWhite);
  car3.position.set(20.2, 0.1, 25.8);
  officeGroup.add(car1, car2, car3);

  const ofLight = new THREE.PointLight(0xffcb7d, 0, 14, 1.8);
  ofLight.position.set(ofX, 2.8, ofZ + ofD / 2 + 1.0);
  officeGroup.add(ofLight);
  nightPointLights.push(ofLight);

  tagZone(officeGroup, 'office_main');
  interactiveTargets.push(officeGroup);
  group.add(officeGroup);

  // ============================================================================
  // 11. SOUTH-EAST POS SATPAM (pos_satpam)
  // ============================================================================

  const satpamGroup = new THREE.Group();
  const spX = 13.6;
  const spZ = 37.5;
  const spW = 6.2;
  const spD = 4.0;
  const spH = 2.65;

  const spPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW + 0.6, 0.25, spD + 0.6)),
    mats.concreteApron,
  );
  spPlinth.position.set(spX, 0.15, spZ);
  const spBody = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW, spH, spD)),
    mats.houseWall,
  );
  spBody.position.set(spX, 0.27 + spH / 2, spZ);
  const spWinFrame = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.4, 1.15, 0.12)),
    mats.windowFrame,
  );
  spWinFrame.position.set(spX, 1.55, spZ + spD / 2 + 0.04);
  const spWinGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.2, 0.95, 0.14)),
    mats.windowGlass,
  );
  spWinGlass.position.set(spX, 1.55, spZ + spD / 2 + 0.05);
  const spSignBoard = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.6, 0.85)),
    mats.posSatpamSign,
  );
  spSignBoard.position.set(spX, 2.65, spZ + spD / 2 + 0.08);
  satpamGroup.add(spPlinth, spBody, spWinFrame, spWinGlass, spSignBoard);

  const spRoofGroup = new THREE.Group();
  spRoofGroup.position.set(spX, 0.27 + spH, spZ);
  const spFascia = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW + 0.9, 0.14, spD + 0.9)),
    mats.fasciaWhite,
  );
  const spHip = addShadowMesh(
    trackGeo(createHippedRoofGeometry(spW, spD, 1.5, 0.48)),
    mats.terracottaRoof,
  );
  spHip.position.y = 0.06;
  spRoofGroup.add(spFascia, spHip);
  satpamGroup.add(spRoofGroup);
  roofLiftGroups.push({ group: spRoofGroup, baseY: 0.27 + spH, liftAmount: 3.0 });

  const spLight = new THREE.PointLight(0xffcb7d, 0, 10, 1.8);
  spLight.position.set(spX, 2.3, spZ + spD / 2 + 0.5);
  satpamGroup.add(spLight);
  nightPointLights.push(spLight);

  tagZone(satpamGroup, 'pos_satpam');
  interactiveTargets.push(satpamGroup);
  group.add(satpamGroup);

  // ============================================================================
  // 12. PERIMETER CONCRETE PANEL FENCE & MAIN GATE + BOOM BARRIER (main_gate)
  // ============================================================================

  const fenceGroup = new THREE.Group();
  const wallH = 2.05;
  const addSolidFenceWall = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const wall = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.28, wallH, len)),
      mats.fencePanelMat,
    );
    wall.position.set((x1 + x2) / 2, wallH / 2, (z1 + z2) / 2);
    wall.rotation.y = angle;
    fenceGroup.add(wall);

    const posts = Math.max(2, Math.round(len / 4.2));
    const postGeo = trackGeo(new THREE.BoxGeometry(0.38, wallH + 0.18, 0.38));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const post = addShadowMesh(postGeo, mats.concreteCurb);
      post.position.set(x1 + dx * t, (wallH + 0.18) / 2, z1 + dz * t);
      fenceGroup.add(post);
    }
  };

  addSolidFenceWall(-24.2, -43.0, 24.2, -43.0);
  addSolidFenceWall(-24.2, -43.0, -24.2, 42.5);
  addSolidFenceWall(24.2, -43.0, 24.2, 42.5);
  addSolidFenceWall(-24.2, 42.5, -0.4, 42.5);
  addSolidFenceWall(6.4, 42.5, 24.2, 42.5);
  group.add(fenceGroup);

  // Main Gate (x = +3.0, z = +42.5) with Pillars, Iron Leaves & Red-White Boom Barrier
  const gateGroup = new THREE.Group();
  for (const gx of [-0.4, 6.4]) {
    const gPil = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.95, 2.75, 0.95)),
      mats.concreteLight,
    );
    gPil.position.set(gx, 1.375, 42.5);
    const gCap = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(1.15, 0.22, 1.15)),
      mats.concreteLight,
    );
    gCap.position.set(gx, 2.86, 42.5);
    gateGroup.add(gPil, gCap);
  }

  const gateLeafW = 2.95;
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
    for (let i = 1; i <= 11; i++) {
      const b = addShadowMesh(barGeo, mats.wroughtIron);
      b.position.set(dir * gateLeafW * (i / 12), 1.05, 0);
      leaf.add(b);
    }
    return leaf;
  };
  const leftGatePivot = new THREE.Group();
  leftGatePivot.position.set(0.0, 0, 42.5);
  leftGatePivot.add(createGateLeaf(false));
  const rightGatePivot = new THREE.Group();
  rightGatePivot.position.set(6.0, 0, 42.5);
  rightGatePivot.add(createGateLeaf(true));

  // Red-white Boom Barrier Arm mounted on right pillar
  const boomPivot = new THREE.Group();
  boomPivot.position.set(5.85, 2.15, 42.85);
  const boomArm = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(5.8, 0.14, 0.14)),
    mats.boomStripe,
  );
  boomArm.position.set(-2.9, 0, 0);
  boomPivot.add(boomArm);

  const gateHitBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.2, 2.8, 2.2)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  gateHitBox.position.set(3.0, 1.4, 42.5);
  gateGroup.add(leftGatePivot, rightGatePivot, boomPivot, gateHitBox);

  tagZone(gateGroup, 'main_gate');
  interactiveTargets.push(gateGroup);
  group.add(gateGroup);

  // ============================================================================
  // 13. STREETLAMP POLES & INSTANCED TROPICAL TREES / SHRUBS
  // ============================================================================

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.09, 4.6, 8));
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.18, 10, 8));
  for (const [lx, lz] of [
    [-0.1, 34.0],
    [-0.1, 20.0],
    [-0.1, 6.0],
    [-0.1, -8.0],
    [-23.2, 8.0],
    [-23.2, -3.0],
    [14.0, 0.2],
  ]) {
    const pole = addShadowMesh(poleGeo, mats.steelSilver);
    pole.position.set(lx, 2.3, lz);
    const bulb = new THREE.Mesh(bulbGeo, mats.lampBulb);
    bulb.position.set(lx + (lx < 0 ? 0.3 : -0.3), 4.65, lz);
    group.add(pole, bulb);
  }

  // Instanced Trees (Perimeter, South-West Lawn, Courtyard Palms & Shade Trees)
  const treeCoords: [number, number, number][] = [
    // North perimeter
    [-22.5, -40.8, 1.2],
    [-16.5, -41.0, 1.1],
    [-10.5, -41.2, 1.0],
    [-4.5, -41.0, 1.15],
    [6.5, -41.0, 1.1],
    [13.5, -41.0, 1.2],
    [20.5, -40.8, 1.15],
    // West border
    [-22.6, -34.0, 1.15],
    [-22.6, -27.5, 1.1],
    [-22.6, -21.0, 1.2],
    [-22.6, 15.0, 1.1],
    [-22.6, 22.0, 1.15],
    [-22.6, 29.0, 1.25],
    [-22.6, 36.0, 1.2],
    [-22.4, 41.0, 1.15],
    // East border
    [22.6, -35.0, 1.15],
    [22.6, -28.0, 1.1],
    [22.6, -14.0, 1.2],
    [22.6, -2.0, 1.15],
    [22.6, 10.0, 1.1],
    [22.6, 20.0, 1.2],
    [22.6, 30.0, 1.25],
    [22.4, 39.0, 1.15],
    // South-West Open Green Lawn (2 large center shade trees + borders)
    [-14.5, 27.5, 1.65],
    [-7.2, 32.0, 1.55],
    [-16.5, 17.5, 1.25],
    [-10.5, 17.2, 1.15],
    [-4.8, 17.5, 1.2],
    [-16.5, 40.5, 1.2],
    [-9.5, 40.5, 1.1],
    [-2.5, 40.5, 1.15],
    // Courtyard trees around Mushola, Mill & Pos Satpam
    [13.6, 4.4, 1.1],
    [7.2, -13.0, 1.05],
    [19.5, -13.0, 1.1],
    [8.4, 32.5, 1.15],
    [18.8, 34.5, 1.2],
    // Exterior South Curb Trees
    [-18.0, 44.0, 1.0],
    [-8.0, 44.0, 0.95],
    [11.0, 44.0, 0.95],
    [19.5, 44.0, 1.05],
  ];

  const treeCount = treeCoords.length;
  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.3, 2.2, 7));
  trunkGeo.translate(0, 1.1, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.treeTrunk, treeCount);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;

  const puffsPerTree = 4;
  const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(1.18, 1));
  const canopyInst = new THREE.InstancedMesh(
    canopyGeo,
    mats.treeCanopy,
    treeCount * puffsPerTree,
  );
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  const treeData: TreeInstanceData[] = [];
  const dummy = new THREE.Object3D();
  const tRand = seededRandom(909);
  const leafPalette = [
    new THREE.Color(0x4b7b21),
    new THREE.Color(0x5b8e28),
    new THREE.Color(0x6da131),
    new THREE.Color(0x3f6b1b),
  ];
  const puffOffsets: [number, number, number, number][] = [
    [0, 2.85, 0, 1.18],
    [-0.65, 2.35, 0.45, 0.9],
    [0.65, 2.4, 0.35, 0.88],
    [0.05, 2.45, -0.62, 0.92],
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

  // Landscaped border shrubs along Central Roadway, Office, Mushola & Front Gate
  const shrubSpots: [number, number, number][] = [
    [0.15, 20.0, 0.55],
    [0.15, 24.0, 0.55],
    [0.15, 28.0, 0.55],
    [0.15, 32.0, 0.55],
    [0.15, 36.0, 0.55],
    [6.8, 12.6, 0.65],
    [9.4, 12.6, 0.68],
    [19.0, 12.6, 0.68],
    [21.4, 12.6, 0.65],
    [7.2, 22.8, 0.62],
    [10.2, 22.8, 0.64],
    [18.2, 22.8, 0.64],
    [21.2, 22.8, 0.62],
    [8.2, 41.0, 0.65],
    [11.8, 41.0, 0.68],
    [15.4, 41.0, 0.68],
    [19.0, 41.0, 0.65],
  ];
  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.62, 1));
  const shrubInst = new THREE.InstancedMesh(shrubGeo, mats.shrubFoliage, shrubSpots.length);
  shrubInst.castShadow = true;
  shrubInst.receiveShadow = true;
  shrubSpots.forEach(([sx, sz, ss], i) => {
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
  // 14. INTERACTIVE ZONE BOUNDS & 3D HIGHLIGHT FRAMES
  // ============================================================================

  const zoneBounds: Record<MataiwoiZoneId, ComplexZoneFocus> = {
    drying_court_west: {
      zoneId: 'drying_court_west',
      center: new THREE.Vector3(-11.0, 0.5, -34.5),
      size: new THREE.Vector3(21.4, 0.1, 13.8),
      cameraOffset: [16, 15, 18],
    },
    drying_court_east: {
      zoneId: 'drying_court_east',
      center: new THREE.Vector3(14.5, 0.2, -34.5),
      size: new THREE.Vector3(16.8, 0.1, 13.2),
      cameraOffset: [-14, 15, 18],
    },
    warehouse_nw: {
      zoneId: 'warehouse_nw',
      center: new THREE.Vector3(-10.8, 2.8, -20.5),
      size: new THREE.Vector3(19.6, 0.1, 14.5),
      cameraOffset: [18, 15, 20],
    },
    rice_mill: {
      zoneId: 'rice_mill',
      center: new THREE.Vector3(13.8, 3.2, -21.2),
      size: new THREE.Vector3(18.2, 0.1, 13.5),
      cameraOffset: [-16, 15, 20],
    },
    weigh_shelter: {
      zoneId: 'weigh_shelter',
      center: new THREE.Vector3(-21.0, 1.5, -8.5),
      size: new THREE.Vector3(4.6, 0.1, 10.2),
      cameraOffset: [12, 9, 12],
    },
    warehouse_sw: {
      zoneId: 'warehouse_sw',
      center: new THREE.Vector3(-11.4, 2.8, -1.5),
      size: new THREE.Vector3(21.8, 0.1, 14.8),
      cameraOffset: [18, 15, 20],
    },
    warehouse_red: {
      zoneId: 'warehouse_red',
      center: new THREE.Vector3(14.5, 2.4, -7.2),
      size: new THREE.Vector3(16.0, 0.1, 11.0),
      cameraOffset: [-15, 12, 16],
    },
    mushola: {
      zoneId: 'mushola',
      center: new THREE.Vector3(9.8, 2.2, 4.6),
      size: new THREE.Vector3(7.4, 0.1, 7.4),
      cameraOffset: [-11, 9, 12],
    },
    toilet_block: {
      zoneId: 'toilet_block',
      center: new THREE.Vector3(18.2, 1.8, 4.6),
      size: new THREE.Vector3(6.6, 0.1, 5.4),
      cameraOffset: [-11, 9, 12],
    },
    office_main: {
      zoneId: 'office_main',
      center: new THREE.Vector3(14.2, 2.2, 19.8),
      size: new THREE.Vector3(17.2, 0.1, 16.5),
      cameraOffset: [-16, 14, 18],
    },
    pos_satpam: {
      zoneId: 'pos_satpam',
      center: new THREE.Vector3(13.6, 1.6, 37.5),
      size: new THREE.Vector3(7.4, 0.1, 5.2),
      cameraOffset: [-10, 8, 13],
    },
    main_gate: {
      zoneId: 'main_gate',
      center: new THREE.Vector3(3.0, 1.4, 42.5),
      size: new THREE.Vector3(8.2, 0.1, 3.2),
      cameraOffset: [0, 9, 16],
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
    const b = zoneBounds[zoneId as MataiwoiZoneId];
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
  let boomAngle = initialGateOpen ? -Math.PI * 0.42 : 0;
  let doorOpenAmt = initialDoorsOpen ? 1 : 0;
  let roofLiftAmt = 0;

  leftGatePivot.rotation.y = gateAngle;
  rightGatePivot.rotation.y = -gateAngle;
  boomPivot.rotation.z = boomAngle;

  const _windDummy = new THREE.Object3D();
  const _cosCache = { c: 1, s: 0 };

  function update(elapsedSeconds: number, deltaSeconds: number) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.08);

    gateAngle = THREE.MathUtils.damp(gateAngle, targetGateOpen ? Math.PI * 0.48 : 0, 6.5, dt);
    boomAngle = THREE.MathUtils.damp(boomAngle, targetGateOpen ? -Math.PI * 0.42 : 0, 7.0, dt);
    leftGatePivot.rotation.y = gateAngle;
    rightGatePivot.rotation.y = -gateAngle;
    boomPivot.rotation.z = boomAngle;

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
      dwPaddy.visible = visible;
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
