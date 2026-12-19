/**
 * gudang_cv_sinar_permai.ts
 * ---------------------------------------------------------------------------
 * Standalone, zero-external-asset 3D Rice Warehouse Complex module for
 * CV. SINAR PERMAI.
 * Faithful architectural 3D recreation of the reference diorama matching the
 * exact `Complex3DInstance` contract used by SRG Pemda Konawe:
 * both buildings (Main Warehouse & Public Toilet Pavilion) are individually
 * clickable, hover-highlightable, and camera-focusable, with animated roll-up
 * shutter & swing doors, liftable roofs revealing interior cargo, and night mode.
 */
import * as THREE from 'three';
import type {
  Complex3DInstance,
  Complex3DOptions,
  ComplexZoneFocus,
} from './warehouseComplexRegistry';

export type SinarPermaiZoneId = 'warehouse_main' | 'public_toilet';

interface AnimatedRollDoor {
  mesh: THREE.Mesh;
  closedY: number;
  openY: number;
  closedScaleY: number;
}

interface AnimatedSwingDoor {
  pivot: THREE.Group;
  closedAngle: number;
  openAngle: number;
}

interface ShrubInstanceData {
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

function createSinarPermaiTextures(maxAnisotropy: number) {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Slate Steel-Blue Corrugated Metal Roof
  const [roofColCanvas, roofColCtx] = makeCanvas(512, 512);
  const [roofBumpCanvas, roofBumpCtx] = makeCanvas(512, 512);
  const roofRibs = 32;
  const rRibW = 512 / roofRibs;
  for (let i = 0; i < roofRibs; i++) {
    const x = i * rRibW;
    const grad = roofColCtx.createLinearGradient(x, 0, x + rRibW, 0);
    grad.addColorStop(0, '#5f6c7b');
    grad.addColorStop(0.28, '#7e8c9c');
    grad.addColorStop(0.54, '#95a3b3');
    grad.addColorStop(0.84, '#6e7c8c');
    grad.addColorStop(1, '#586473');
    roofColCtx.fillStyle = grad;
    roofColCtx.fillRect(x, 0, rRibW + 0.5, 512);

    const bGrad = roofBumpCtx.createLinearGradient(x, 0, x + rRibW, 0);
    bGrad.addColorStop(0, '#404040');
    bGrad.addColorStop(0.32, '#d0d0d0');
    bGrad.addColorStop(0.5, '#ffffff');
    bGrad.addColorStop(0.68, '#d0d0d0');
    bGrad.addColorStop(1, '#404040');
    roofBumpCtx.fillStyle = bGrad;
    roofBumpCtx.fillRect(x, 0, rRibW + 0.5, 512);
  }
  // Subtle cross-sheet seam lines
  roofColCtx.strokeStyle = 'rgba(42, 50, 60, 0.28)';
  roofColCtx.lineWidth = 2;
  for (const sy of [170, 340]) {
    roofColCtx.beginPath();
    roofColCtx.moveTo(0, sy);
    roofColCtx.lineTo(512, sy);
    roofColCtx.stroke();
  }
  const corrugatedRoofMap = track(finalizeTexture(roofColCanvas, true, aniso, 5, 4));
  const corrugatedRoofBump = track(finalizeTexture(roofBumpCanvas, false, aniso, 5, 4));

  // 2. Off-White Vertical Architectural Wall Cladding
  const [wallColCanvas, wallColCtx] = makeCanvas(512, 512);
  const [wallBumpCanvas, wallBumpCtx] = makeCanvas(512, 512);
  const wallPanels = 16;
  const wpW = 512 / wallPanels;
  for (let i = 0; i < wallPanels; i++) {
    const x = i * wpW;
    const grad = wallColCtx.createLinearGradient(x, 0, x + wpW, 0);
    grad.addColorStop(0, '#d0d5dc');
    grad.addColorStop(0.08, '#eceff3');
    grad.addColorStop(0.5, '#e5e8ed');
    grad.addColorStop(0.92, '#dfe3e8');
    grad.addColorStop(1, '#c6ccd4');
    wallColCtx.fillStyle = grad;
    wallColCtx.fillRect(x, 0, wpW + 0.5, 512);

    const bGrad = wallBumpCtx.createLinearGradient(x, 0, x + wpW, 0);
    bGrad.addColorStop(0, '#484848');
    bGrad.addColorStop(0.08, '#eaeaea');
    bGrad.addColorStop(0.92, '#e2e2e2');
    bGrad.addColorStop(1, '#484848');
    wallBumpCtx.fillStyle = bGrad;
    wallBumpCtx.fillRect(x, 0, wpW + 0.5, 512);
  }
  const wallCladdingMap = track(finalizeTexture(wallColCanvas, true, aniso, 4, 1));
  const wallCladdingBump = track(finalizeTexture(wallBumpCanvas, false, aniso, 4, 1));

  // 3. Horizontal Corrugated Dark Charcoal Roll-Up Shutter
  const [shutCanvas, shutCtx] = makeCanvas(256, 256);
  const [shutBumpCanvas, shutBumpCtx] = makeCanvas(256, 256);
  const slats = 28;
  const slatH = 256 / slats;
  for (let i = 0; i < slats; i++) {
    const y = i * slatH;
    const g = shutCtx.createLinearGradient(0, y, 0, y + slatH);
    g.addColorStop(0, '#2e343d');
    g.addColorStop(0.35, '#4c5460');
    g.addColorStop(0.65, '#3e4651');
    g.addColorStop(1, '#262b33');
    shutCtx.fillStyle = g;
    shutCtx.fillRect(0, y, 256, slatH + 0.5);

    const bg = shutBumpCtx.createLinearGradient(0, y, 0, y + slatH);
    bg.addColorStop(0, '#383838');
    bg.addColorStop(0.45, '#ffffff');
    bg.addColorStop(1, '#303030');
    shutBumpCtx.fillStyle = bg;
    shutBumpCtx.fillRect(0, y, 256, slatH + 0.5);
  }
  const shutterMap = track(finalizeTexture(shutCanvas, true, aniso, 1, 2));
  const shutterBump = track(finalizeTexture(shutBumpCanvas, false, aniso, 1, 2));

  // 4. Organic Rural Earth, Gravel Yard & Patchy Meadow Terrain (matches full plot 40 x 48)
  // Note: Top-down UV (u = x/40 + 0.5, v = 1 - (z/48 + 0.5)) -> canvas y=0 is -Z (North), y=1024 is +Z (South)
  const [terrCanvas, terrCtx] = makeCanvas(1024, 1024);
  terrCtx.fillStyle = '#8b835f';
  terrCtx.fillRect(0, 0, 1024, 1024);

  const randTerr = seededRandom(517);
  // Soft organic green meadow & sandy earth patches
  for (let i = 0; i < 420; i++) {
    const px = randTerr() * 1024;
    const py = randTerr() * 1024;
    const rx = 24 + randTerr() * 72;
    const ry = 18 + randTerr() * 58;
    const isGrass = randTerr() < 0.56;
    const g = terrCtx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    if (isGrass) {
      g.addColorStop(0, 'rgba(98, 122, 48, 0.52)');
      g.addColorStop(0.6, 'rgba(110, 128, 54, 0.28)');
      g.addColorStop(1, 'rgba(110, 128, 54, 0)');
    } else {
      g.addColorStop(0, 'rgba(162, 146, 114, 0.48)');
      g.addColorStop(0.6, 'rgba(148, 134, 102, 0.24)');
      g.addColorStop(1, 'rgba(148, 134, 102, 0)');
    }
    terrCtx.fillStyle = g;
    terrCtx.beginPath();
    terrCtx.ellipse(px, py, rx, ry, randTerr() * Math.PI, 0, Math.PI * 2);
    terrCtx.fill();
  }

  // Gravel & packed-dirt courtyard from warehouse front apron (+Z) across 20m yard to WC Umum & outer track
  const paintDirtLane = (x1: number, y1: number, x2: number, y2: number, radius: number, alpha: number) => {
    const steps = 36;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x1 + (x2 - x1) * t + (randTerr() - 0.5) * 20;
      const cy = y1 + (y2 - y1) * t + (randTerr() - 0.5) * 20;
      const gr = terrCtx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius);
      gr.addColorStop(0, `rgba(176, 162, 136, ${alpha})`);
      gr.addColorStop(0.55, `rgba(160, 148, 124, ${alpha * 0.65})`);
      gr.addColorStop(1, 'rgba(160, 148, 124, 0)');
      terrCtx.fillStyle = gr;
      terrCtx.beginPath();
      terrCtx.arc(cx, cy, radius, 0, Math.PI * 2);
      terrCtx.fill();
    }
  };
  // Central 20m gravel yard from warehouse apron (u~0.48, v~0.55) out toward front access (v~0.96)
  paintDirtLane(490, 560, 520, 740, 128, 0.56);
  paintDirtLane(520, 740, 560, 985, 108, 0.54);
  // Spur branching right to WC Umum front steps in front-right corner (x~+9.5, z~+21.5 -> u~0.82, v~0.84)
  paintDirtLane(520, 755, 810, 845, 78, 0.5);
  // Subtle perimeter wear along warehouse sides
  paintDirtLane(210, 110, 210, 520, 45, 0.22);
  paintDirtLane(750, 110, 750, 520, 45, 0.2);

  // Fine gravel pebbles & grass tuft speckles
  for (let i = 0; i < 36000; i++) {
    const gx = randTerr() * 1024;
    const gy = randTerr() * 1024;
    const sz = 1 + randTerr() * 2.6;
    const pick = randTerr();
    terrCtx.fillStyle =
      pick < 0.34
        ? 'rgba(84, 108, 40, 0.36)'
        : pick < 0.64
          ? 'rgba(130, 144, 62, 0.3)'
          : pick < 0.86
            ? 'rgba(182, 170, 146, 0.35)'
            : 'rgba(108, 96, 74, 0.3)';
    terrCtx.fillRect(gx, gy, sz, sz);
  }
  const terrainMap = track(finalizeTexture(terrCanvas, true, aniso, 1, 1));
  terrainMap.wrapS = THREE.ClampToEdgeWrapping;
  terrainMap.wrapT = THREE.ClampToEdgeWrapping;

  // 5. Smooth Poured Concrete Apron
  const [concCanvas, concCtx] = makeCanvas(256, 256);
  concCtx.fillStyle = '#cdd2d7';
  concCtx.fillRect(0, 0, 256, 256);
  const randConc = seededRandom(831);
  for (let i = 0; i < 4200; i++) {
    const cx = randConc() * 256;
    const cy = randConc() * 256;
    const v = 186 + Math.floor(randConc() * 32);
    concCtx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 4}, 0.26)`;
    concCtx.fillRect(cx, cy, 2, 2);
  }
  const concreteApronMap = track(finalizeTexture(concCanvas, true, aniso, 3, 2));

  // 6. Male & Female Restroom Door Pictograms
  const buildRestroomDoorTex = (isFemale: boolean) => {
    const [dc, dctx] = makeCanvas(128, 256);
    dctx.fillStyle = '#3c434d';
    dctx.fillRect(0, 0, 128, 256);
    dctx.strokeStyle = '#252a31';
    dctx.lineWidth = 4;
    dctx.strokeRect(4, 4, 120, 248);

    // White icon plaque
    dctx.fillStyle = '#f8fafc';
    dctx.beginPath();
    dctx.arc(64, 66, 7, 0, Math.PI * 2);
    dctx.fill();
    if (!isFemale) {
      dctx.fillRect(54, 76, 20, 22);
      dctx.fillRect(55, 98, 7, 20);
      dctx.fillRect(66, 98, 7, 20);
    } else {
      dctx.beginPath();
      dctx.moveTo(57, 76);
      dctx.lineTo(71, 76);
      dctx.lineTo(78, 102);
      dctx.lineTo(50, 102);
      dctx.closePath();
      dctx.fill();
      dctx.fillRect(57, 102, 5, 16);
      dctx.fillRect(66, 102, 5, 16);
    }
    // Silver lever handle
    dctx.fillStyle = '#cbd5e1';
    dctx.fillRect(102, 134, 12, 4);
    dctx.fillRect(110, 132, 5, 9);
    return track(finalizeTexture(dc, true, aniso, 1, 1));
  };
  const maleDoorMap = buildRestroomDoorTex(false);
  const femaleDoorMap = buildRestroomDoorTex(true);

  // 7. Burlap Rice Sack (interior inspectable cargo)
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

  // 8. Radial Contact Shadow
  const [shadCanvas, shadCtx] = makeCanvas(256, 256);
  const radGrad = shadCtx.createRadialGradient(128, 128, 14, 128, 128, 126);
  radGrad.addColorStop(0, 'rgba(15, 23, 42, 0.36)');
  radGrad.addColorStop(0.62, 'rgba(15, 23, 42, 0.14)');
  radGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shadCtx.fillStyle = radGrad;
  shadCtx.fillRect(0, 0, 256, 256);
  const radialShadowMap = track(finalizeTexture(shadCanvas, true, aniso, 1, 1));

  return {
    corrugatedRoofMap,
    corrugatedRoofBump,
    wallCladdingMap,
    wallCladdingBump,
    shutterMap,
    shutterBump,
    terrainMap,
    concreteApronMap,
    maleDoorMap,
    femaleDoorMap,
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

function createSinarPermaiMaterials(tex: ReturnType<typeof createSinarPermaiTextures>) {
  const all: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const soilPlinthEdge = reg(
    new THREE.MeshStandardMaterial({ color: 0x6f6048, roughness: 0.94, metalness: 0.02 }),
  );
  const terrainTop = reg(
    new THREE.MeshStandardMaterial({ map: tex.terrainMap, roughness: 0.94, metalness: 0.0 }),
  );
  const concreteApron = reg(
    new THREE.MeshStandardMaterial({ map: tex.concreteApronMap, roughness: 0.84, metalness: 0.03 }),
  );
  const concreteCurb = reg(
    new THREE.MeshStandardMaterial({ color: 0xb7bec6, roughness: 0.84, metalness: 0.04 }),
  );
  const warehouseRoof = reg(
    new THREE.MeshStandardMaterial({
      map: tex.corrugatedRoofMap,
      bumpMap: tex.corrugatedRoofBump,
      bumpScale: 0.08,
      roughness: 0.36,
      metalness: 0.48,
    }),
  );
  const wallCladding = reg(
    new THREE.MeshStandardMaterial({
      map: tex.wallCladdingMap,
      bumpMap: tex.wallCladdingBump,
      bumpScale: 0.035,
      roughness: 0.62,
      metalness: 0.14,
    }),
  );
  const trimCharcoal = reg(
    new THREE.MeshStandardMaterial({ color: 0x2f3640, roughness: 0.44, metalness: 0.45 }),
  );
  const rollShutter = reg(
    new THREE.MeshStandardMaterial({
      map: tex.shutterMap,
      bumpMap: tex.shutterBump,
      bumpScale: 0.065,
      roughness: 0.42,
      metalness: 0.52,
    }),
  );
  const pedestrianDoor = reg(
    new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.46, metalness: 0.35 }),
  );
  const maleDoorMat = reg(
    new THREE.MeshStandardMaterial({ map: tex.maleDoorMap, roughness: 0.48, metalness: 0.28 }),
  );
  const femaleDoorMat = reg(
    new THREE.MeshStandardMaterial({ map: tex.femaleDoorMap, roughness: 0.48, metalness: 0.28 }),
  );
  const steelHandle = reg(
    new THREE.MeshStandardMaterial({ color: 0xcfd6df, roughness: 0.28, metalness: 0.82 }),
  );
  const windowGlass = reg(
    new THREE.MeshPhysicalMaterial({
      color: 0x22303e,
      roughness: 0.14,
      metalness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      emissive: new THREE.Color(0xffc978),
      emissiveIntensity: 0.0,
    }),
  );
  const warehouseFloor = reg(
    new THREE.MeshStandardMaterial({ color: 0x626973, roughness: 0.78, metalness: 0.08 }),
  );
  const burlapSack = reg(
    new THREE.MeshStandardMaterial({ map: tex.burlapSackMap, roughness: 0.92, metalness: 0.0 }),
  );
  const woodPallet = reg(
    new THREE.MeshStandardMaterial({ color: 0xd4a156, roughness: 0.82, metalness: 0.0 }),
  );
  const shrubFoliage = reg(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0 }),
  );
  const lampBulb = reg(
    new THREE.MeshStandardMaterial({
      color: 0xeff6ff,
      emissive: new THREE.Color(0xffcf70),
      emissiveIntensity: 0.12,
      roughness: 0.25,
      metalness: 0.1,
    }),
  );
  const contactShadow = reg(
    new THREE.MeshBasicMaterial({
      map: tex.radialShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.42,
    }),
  );

  return {
    soilPlinthEdge,
    terrainTop,
    concreteApron,
    concreteCurb,
    warehouseRoof,
    wallCladding,
    trimCharcoal,
    rollShutter,
    pedestrianDoor,
    maleDoorMat,
    femaleDoorMat,
    steelHandle,
    windowGlass,
    warehouseFloor,
    burlapSack,
    woodPallet,
    shrubFoliage,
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

function tagZone(obj: THREE.Object3D, zoneId: SinarPermaiZoneId) {
  obj.userData.zoneId = zoneId;
  obj.traverse((child) => {
    child.userData.zoneId = zoneId;
  });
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
// MAIN CV. SINAR PERMAI COMPLEX FACTORY
// ============================================================================

export function createCvSinarPermai3D(options: Complex3DOptions = {}): Complex3DInstance {
  const {
    maxAnisotropy = 4,
    includeOuterGround = true,
    initialDoorsOpen = false,
  } = options;

  const textures = createSinarPermaiTextures(maxAnisotropy);
  const mats = createSinarPermaiMaterials(textures);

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
  group.name = 'KompleksGudangCvSinarPermai3D';

  const rollDoors: AnimatedRollDoor[] = [];
  const swingDoors: AnimatedSwingDoor[] = [];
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
  // 1. EARTH-EDGE DIORAMA SLAB & ORGANIC GRASS/GRAVEL GROUND
  // ============================================================================

  if (includeOuterGround) {
    const outerGround = new THREE.Mesh(
      trackGeo(new THREE.CircleGeometry(150, 64)),
      trackMat(
        new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.96, metalness: 0.0 }),
      ),
    );
    outerGround.userData.excludeFromFit = true;
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.92;
    outerGround.receiveShadow = true;
    group.add(outerGround);
  }

  const plotW = 30.0;
  const plotD = 66.0;

  const plinthShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(plotW + 8, plotD + 8)),
    mats.contactShadow,
  );
  plinthShadow.userData.excludeFromFit = true;
  plinthShadow.rotation.x = -Math.PI / 2;
  plinthShadow.position.set(0, -0.88, 0);
  group.add(plinthShadow);

  // Earth/soil slab base matching diorama slice
  const plinthSlab = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(plotW, 0.9, plotD)),
    mats.soilPlinthEdge,
    false,
    true,
  );
  plinthSlab.position.set(0, -0.45, 0);
  group.add(plinthSlab);

  // Textured rural earth, patchy meadow & gravel yard surface
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(plotW, plotD));
  terrainGeo.rotateX(-Math.PI / 2);
  const terrainMesh = addShadowMesh(terrainGeo, mats.terrainTop, false, true);
  terrainMesh.position.set(0, 0.005, 0);
  group.add(terrainMesh);

  // ============================================================================
  // 2. MAIN STEEL-BLUE ROOF WAREHOUSE (warehouse_main)
  // ============================================================================

  const whGroup = new THREE.Group();
  const whX = -1.0;
  const whZ = -14.2;
  const whW = 16.4;
  const whD = 29.6;
  const whH = 4.9;
  const whRidge = 2.35;

  // Perimeter concrete footing & front roll-up concrete loading apron
  const whSkirt = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(whW + 0.9, 0.14, whD + 0.9)),
    mats.concreteCurb,
    false,
    true,
  );
  whSkirt.position.set(whX, 0.07, whZ);
  whGroup.add(whSkirt);

  const whFrontApron = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(9.6, 0.08, 4.8)),
    mats.concreteApron,
    false,
    true,
  );
  whFrontApron.position.set(whX + 0.3, 0.045, whZ + whD / 2 + 2.4);
  whGroup.add(whFrontApron);

  const whFloor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(whW - 0.3, 0.14, whD - 0.3)),
    mats.warehouseFloor,
    false,
    true,
  );
  whFloor.position.set(whX, 0.12, whZ);
  whGroup.add(whFloor);

  // Side walls (West, East) & North back wall
  const wT = 0.28;
  const westWall = addShadowMesh(trackGeo(new THREE.BoxGeometry(wT, whH, whD)), mats.wallCladding);
  westWall.position.set(whX - whW / 2 + wT / 2, 0.14 + whH / 2, whZ);
  const eastWall = addShadowMesh(trackGeo(new THREE.BoxGeometry(wT, whH, whD)), mats.wallCladding);
  eastWall.position.set(whX + whW / 2 - wT / 2, 0.14 + whH / 2, whZ);
  const northWall = addShadowMesh(trackGeo(new THREE.BoxGeometry(whW, whH, wT)), mats.wallCladding);
  northWall.position.set(whX, 0.14 + whH / 2, whZ - whD / 2 + wT / 2);
  whGroup.add(westWall, eastWall, northWall);

  // South Gable Wall (with wide dark roll-up shutter door + right-side pedestrian door)
  const frontZ = whZ + whD / 2 - wT / 2;
  const rollW = 5.8;
  const rollH = 3.7;
  const rollCenterX = whX - 0.35; // Slightly left-of-center matching reference image
  const pedW = 1.02;
  const pedH = 2.15;
  const pedCenterX = whX + 4.35;

  // Left wall segment of South facade
  const sLeftSpan = rollCenterX - rollW / 2 - (whX - whW / 2);
  if (sLeftSpan > 0.1) {
    const sLeft = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(sLeftSpan, whH, wT)),
      mats.wallCladding,
    );
    sLeft.position.set(whX - whW / 2 + sLeftSpan / 2, 0.14 + whH / 2, frontZ);
    whGroup.add(sLeft);
  }
  // Pier between roll-up door and pedestrian door
  const pierStart = rollCenterX + rollW / 2;
  const pierEnd = pedCenterX - pedW / 2;
  const pierW = pierEnd - pierStart;
  if (pierW > 0.05) {
    const sPier = addShadowMesh(trackGeo(new THREE.BoxGeometry(pierW, whH, wT)), mats.wallCladding);
    sPier.position.set((pierStart + pierEnd) / 2, 0.14 + whH / 2, frontZ);
    whGroup.add(sPier);
  }
  // Right wall segment of South facade
  const sRightStart = pedCenterX + pedW / 2;
  const sRightSpan = whX + whW / 2 - sRightStart;
  if (sRightSpan > 0.1) {
    const sRight = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(sRightSpan, whH, wT)),
      mats.wallCladding,
    );
    sRight.position.set(sRightStart + sRightSpan / 2, 0.14 + whH / 2, frontZ);
    whGroup.add(sRight);
  }
  // Lintel above roll-up door & above pedestrian door
  const rollLintelH = whH - rollH;
  const rollLintel = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(rollW, rollLintelH, wT)),
    mats.wallCladding,
  );
  rollLintel.position.set(rollCenterX, 0.14 + rollH + rollLintelH / 2, frontZ);
  const pedLintelH = whH - pedH;
  const pedLintel = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(pedW, pedLintelH, wT)),
    mats.wallCladding,
  );
  pedLintel.position.set(pedCenterX, 0.14 + pedH + pedLintelH / 2, frontZ);
  whGroup.add(rollLintel, pedLintel);

  // Dark steel frame around roll-up shutter
  const frameDepth = 0.34;
  const leftPost = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.18, rollH + 0.1, frameDepth)),
    mats.trimCharcoal,
  );
  leftPost.position.set(rollCenterX - rollW / 2 - 0.05, 0.14 + rollH / 2, frontZ + 0.02);
  const rightPost = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.18, rollH + 0.1, frameDepth)),
    mats.trimCharcoal,
  );
  rightPost.position.set(rollCenterX + rollW / 2 + 0.05, 0.14 + rollH / 2, frontZ + 0.02);
  const topHeader = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(rollW + 0.28, 0.2, frameDepth)),
    mats.trimCharcoal,
  );
  topHeader.position.set(rollCenterX, 0.14 + rollH + 0.06, frontZ + 0.02);
  whGroup.add(leftPost, rightPost, topHeader);

  // Animated Roll-Up Shutter Door
  const shutterMesh = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(rollW - 0.06, rollH, 0.14)),
    mats.rollShutter,
  );
  shutterMesh.position.set(rollCenterX, 0.14 + rollH / 2, frontZ + 0.01);
  whGroup.add(shutterMesh);
  rollDoors.push({
    mesh: shutterMesh,
    closedY: 0.14 + rollH / 2,
    openY: 0.14 + rollH - 0.15,
    closedScaleY: 1,
  });

  // Right-side Pedestrian Access Door (animated swing)
  const pedPivot = new THREE.Group();
  pedPivot.position.set(pedCenterX + pedW / 2, 0.14, frontZ + 0.05);
  const pedPanel = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(pedW, pedH, 0.1)),
    mats.pedestrianDoor,
  );
  pedPanel.position.set(-pedW / 2, pedH / 2, 0);
  const pedHandle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.12, 0.04, 0.14)),
    mats.steelHandle,
  );
  pedHandle.position.set(-pedW + 0.16, 1.0, 0.04);
  pedPivot.add(pedPanel, pedHandle);
  whGroup.add(pedPivot);
  swingDoors.push({ pivot: pedPivot, closedAngle: 0, openAngle: Math.PI * 0.48 });

  // Vertical Dark Downspouts & Wall-Mounted Sconce Lights along West & East Walls + Front
  const dsGeo = trackGeo(new THREE.BoxGeometry(0.14, whH + 0.15, 0.14));
  const sconceHousingGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.14, 0.36));
  const sconceLensGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.05, 0.3));
  const downspoutZ = [-14.2, -5.0, 4.2, 12.2];
  for (const dz of downspoutZ) {
    const dsW = addShadowMesh(dsGeo, mats.trimCharcoal);
    dsW.position.set(whX - whW / 2 - 0.06, 0.14 + whH / 2, whZ + dz);
    const dsE = addShadowMesh(dsGeo, mats.trimCharcoal);
    dsE.position.set(whX + whW / 2 + 0.06, 0.14 + whH / 2, whZ + dz);
    whGroup.add(dsW, dsE);
  }
  const lightZ = [-9.6, -0.4, 8.2];
  for (const lz of lightZ) {
    const hW = addShadowMesh(sconceHousingGeo, mats.trimCharcoal);
    hW.position.set(whX - whW / 2 - 0.1, 4.35, whZ + lz);
    const bW = new THREE.Mesh(sconceLensGeo, mats.lampBulb);
    bW.position.set(whX - whW / 2 - 0.12, 4.27, whZ + lz);
    whGroup.add(hW, bW);

    const wallPl = new THREE.PointLight(0xffcb78, 0, 11, 1.8);
    wallPl.position.set(whX - whW / 2 - 0.7, 4.1, whZ + lz);
    whGroup.add(wallPl);
    nightPointLights.push(wallPl);
  }
  // Front sconce centered above roll-up shutter
  const frontSconce = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.18)),
    mats.trimCharcoal,
  );
  frontSconce.position.set(rollCenterX, 4.42, frontZ + 0.22);
  const frontBulb = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.36, 0.06, 0.15)),
    mats.lampBulb,
  );
  frontBulb.position.set(rollCenterX, 4.33, frontZ + 0.23);
  whGroup.add(frontSconce, frontBulb);

  const frontPl = new THREE.PointLight(0xffcb78, 0, 16, 1.6);
  frontPl.position.set(rollCenterX, 4.0, frontZ + 1.1);
  whGroup.add(frontPl);
  nightPointLights.push(frontPl);

  // Interior Stacked Rice Sacks on Wooden Pallets (inspectable when roof lifts)
  const sackGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.35, 0.64));
  const palGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.14, 2.2));
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const px = whX - 3.6 + col * 6.8;
      const pz = whZ - 9.2 + row * 5.6;
      const pallet = addShadowMesh(palGeo, mats.woodPallet, true, true);
      pallet.position.set(px, 0.26, pz);
      pallet.userData.staticCargo = true;
      whGroup.add(pallet);
      for (let layer = 0; layer < 4; layer++) {
        for (let sx = -1; sx <= 1; sx += 2) {
          for (let sz = -1; sz <= 1; sz += 2) {
            const sack = addShadowMesh(sackGeo, mats.burlapSack, true, true);
            sack.position.set(px + sx * 0.56, 0.5 + layer * 0.35, pz + sz * 0.44);
            sack.rotation.y = (layer % 2) * 0.1;
            sack.userData.staticCargo = true;
            whGroup.add(sack);
          }
        }
      }
    }
  }

  // Liftable Slate-Blue Corrugated Gable Roof + Dark Gutter Trim + Ridge Cap
  const whRoofGroup = new THREE.Group();
  whRoofGroup.position.set(whX, 0.14 + whH, whZ);
  const gable = addShadowMesh(
    trackGeo(createGablePrismGeometry(whW, whRidge, whD - 0.1)),
    mats.wallCladding,
  );
  whRoofGroup.add(gable);

  const overhang = 0.65;
  const sLen = Math.hypot(whW / 2 + overhang, whRidge);
  const sAng = Math.atan2(whRidge, whW / 2 + overhang);
  const roofPanelGeo = trackGeo(new THREE.BoxGeometry(sLen, 0.15, whD + 1.1));
  const leftSlope = addShadowMesh(roofPanelGeo, mats.warehouseRoof);
  leftSlope.position.set(-(whW / 2 + overhang) / 2, whRidge / 2 + 0.06, 0);
  leftSlope.rotation.z = sAng;
  const rightSlope = addShadowMesh(roofPanelGeo, mats.warehouseRoof);
  rightSlope.position.set((whW / 2 + overhang) / 2, whRidge / 2 + 0.06, 0);
  rightSlope.rotation.z = -sAng;
  whRoofGroup.add(leftSlope, rightSlope);

  // Dark ridge flashing & side gutters
  const ridgeCap = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.45, 0.18, whD + 1.15)),
    mats.trimCharcoal,
  );
  ridgeCap.position.set(0, whRidge + 0.1, 0);
  const gutterGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.18, whD + 1.15));
  const leftGutter = addShadowMesh(gutterGeo, mats.trimCharcoal);
  leftGutter.position.set(-(whW / 2 + overhang), -0.05, 0);
  const rightGutter = addShadowMesh(gutterGeo, mats.trimCharcoal);
  rightGutter.position.set(whW / 2 + overhang, -0.05, 0);
  whRoofGroup.add(ridgeCap, leftGutter, rightGutter);

  whRoofGroup.userData.isRoof = true;
  whGroup.add(whRoofGroup);
  roofLiftGroups.push({ group: whRoofGroup, baseY: 0.14 + whH, liftAmount: 5.5 });

  const whInteriorLight = new THREE.PointLight(0xffd28e, 0, 28, 1.4);
  whInteriorLight.position.set(whX, 4.2, whZ);
  whGroup.add(whInteriorLight);
  nightPointLights.push(whInteriorLight);

  whGroup.userData.floorY = .2;
  whGroup.userData.floorPlan = [[whX, whZ, whW, whD]];
  tagZone(whGroup, 'warehouse_main');
  interactiveTargets.push(whGroup);
  group.add(whGroup);

  // ============================================================================
  // 3. PUBLIC TOILET PAVILION (public_toilet) - Front-Right Corner (~20m ahead)
  // ============================================================================

  const toiletGroup = new THREE.Group();
  const ptX = 10.2; // Front-right corner (pojok kanan depan)
  const ptZ = 24.8; // ~20m ahead of warehouse entrance (front at z=22.5 vs warehouse z=0.6)
  const ptW = 4.8; // East-West width (parallel to warehouse front)
  const ptD = 4.6; // North-South depth
  const ptH = 2.65;

  // Clean concrete apron + twin front step pads on -Z side (facing warehouse yard)
  const ptPad = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ptW + 1.6, 0.12, ptD + 2.2)),
    mats.concreteApron,
    false,
    true,
  );
  ptPad.position.set(ptX, 0.06, ptZ - 0.3);
  toiletGroup.add(ptPad);

  for (const stepX of [ptX - 1.05, ptX + 1.05]) {
    const step = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(1.2, 0.12, 0.65)),
      mats.concreteCurb,
      false,
      true,
    );
    step.position.set(stepX, 0.14, ptZ - ptD / 2 - 0.34);
    toiletGroup.add(step);
  }

  // Main restroom box walls & interior floor/divider
  const ptFloor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ptW - 0.25, 0.1, ptD - 0.25)),
    mats.warehouseFloor,
    false,
    true,
  );
  ptFloor.position.set(ptX, 0.14, ptZ);
  const ptDivider = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.14, ptH - 0.2, ptD - 0.4)),
    mats.wallCladding,
  );
  ptDivider.position.set(ptX, 0.14 + (ptH - 0.2) / 2, ptZ);
  toiletGroup.add(ptFloor, ptDivider);

  // North, East, South, West walls
  const ptT = 0.2;
  const ptEastWall = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ptT, ptH, ptD)),
    mats.wallCladding,
  );
  ptEastWall.position.set(ptX + ptW / 2 - ptT / 2, 0.14 + ptH / 2, ptZ);
  const ptNorthWall = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ptW, ptH, ptT)),
    mats.wallCladding,
  );
  ptNorthWall.position.set(ptX, 0.14 + ptH / 2, ptZ - ptD / 2 + ptT / 2);
  const ptSouthWall = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ptW, ptH, ptT)),
    mats.wallCladding,
  );
  ptSouthWall.position.set(ptX, 0.14 + ptH / 2, ptZ + ptD / 2 - ptT / 2);
  const ptWestWall = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ptT, ptH, ptD)),
    mats.wallCladding,
  );
  ptWestWall.position.set(ptX - ptW / 2 + ptT / 2, 0.14 + ptH / 2, ptZ);
  toiletGroup.add(ptEastWall, ptNorthWall, ptSouthWall, ptWestWall);

  // Twin Restroom Doors (Men & Women icons) on North (-Z) Facade facing the warehouse entrance
  const buildRestroomDoor = (xPos: number, mat: THREE.Material) => {
    const doorPivot = new THREE.Group();
    doorPivot.position.set(xPos - 0.48, 0.16, ptZ - ptD / 2 - 0.01);
    const doorLeaf = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.96, 2.02, 0.08)),
      mat,
    );
    doorLeaf.position.set(0.48, 1.01, 0);
    doorPivot.add(doorLeaf);
    toiletGroup.add(doorPivot);
    swingDoors.push({ pivot: doorPivot, closedAngle: 0, openAngle: Math.PI * 0.46 });
  };
  buildRestroomDoor(ptX - 1.05, mats.maleDoorMat);
  buildRestroomDoor(ptX + 1.05, mats.femaleDoorMat);

  // Center front sconce light between the two restroom doors
  const ptSconce = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.34, 0.14, 0.18)),
    mats.trimCharcoal,
  );
  ptSconce.position.set(ptX, 2.38, ptZ - ptD / 2 - 0.1);
  const ptBulb = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 0.05, 0.15)),
    mats.lampBulb,
  );
  ptBulb.position.set(ptX, 2.3, ptZ - ptD / 2 - 0.11);
  toiletGroup.add(ptSconce, ptBulb);

  const ptLight = new THREE.PointLight(0xffcb78, 0, 12, 1.8);
  ptLight.position.set(ptX, 2.25, ptZ - ptD / 2 - 0.7);
  toiletGroup.add(ptLight);
  nightPointLights.push(ptLight);

  // Two small high ventilation windows on West (-X) side wall + back-left downspout
  for (const wz of [ptZ - 0.9, ptZ + 0.9]) {
    const winFrame = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.38, 0.56)),
      mats.trimCharcoal,
    );
    winFrame.position.set(ptX - ptW / 2 - 0.02, 2.1, wz);
    const winPane = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.09, 0.28, 0.46)),
      mats.windowGlass,
    );
    winPane.position.set(ptX - ptW / 2 - 0.03, 2.1, wz);
    toiletGroup.add(winFrame, winPane);
  }
  const ptDownspout = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.1, ptH, 0.1)),
    mats.trimCharcoal,
  );
  ptDownspout.position.set(ptX - ptW / 2 + 0.18, 0.14 + ptH / 2, ptZ + ptD / 2 + 0.04);
  toiletGroup.add(ptDownspout);

  // Liftable Mono-Pitch Slate-Blue Corrugated Roof (higher toward -Z front facing warehouse)
  const ptRoofGroup = new THREE.Group();
  ptRoofGroup.position.set(ptX, 0.14 + ptH, ptZ);
  const ptFrontHeader = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ptW - 0.04, 0.24, ptT + 0.04)),
    mats.wallCladding,
  );
  ptFrontHeader.position.set(0, 0.06, -ptD / 2 + ptT / 2);
  const ptRoofSlab = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ptW + 0.9, 0.16, ptD + 0.9)),
    mats.warehouseRoof,
  );
  ptRoofSlab.position.y = 0.14;
  ptRoofSlab.rotation.x = 0.065;
  const ptRoofTrim = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ptW + 0.96, 0.14, ptD + 0.96)),
    mats.trimCharcoal,
  );
  ptRoofTrim.position.y = 0.06;
  ptRoofTrim.rotation.x = 0.065;
  ptRoofGroup.add(ptFrontHeader, ptRoofTrim, ptRoofSlab);
  toiletGroup.add(ptRoofGroup);
  roofLiftGroups.push({ group: ptRoofGroup, baseY: 0.14 + ptH, liftAmount: 3.0 });

  tagZone(toiletGroup, 'public_toilet');
  interactiveTargets.push(toiletGroup);
  group.add(toiletGroup);

  // ============================================================================
  // 4. SCATTERED WILD RURAL SHRUBS & GRASS TUFTS
  // ============================================================================

  const shrubCoords: [number, number, number][] = [
    [-12.8, -26.5, 0.74],
    [-12.4, -15.0, 0.85],
    [-13.0, -3.5, 0.76],
    [-12.2, 8.0, 0.82],
    [-12.6, 19.5, 0.74],
    [-11.8, 28.5, 0.86],
    [-6.8, 29.8, 0.72],
    [5.2, 29.6, 0.74],
    [13.6, 30.4, 0.76],
    [13.2, 18.2, 0.72],
    [12.2, 10.5, 0.84],
    [11.5, 0.5, 0.75],
    [12.4, -12.0, 0.82],
    [11.8, -24.0, 0.72],
    [-6.5, -31.0, 0.76],
    [5.8, -30.8, 0.72],
  ];

  const shrubData: ShrubInstanceData[] = [];
  const shrubCount = shrubCoords.length;
  const puffsPerShrub = 3;
  const shrubGeo = trackGeo(new THREE.DodecahedronGeometry(0.62, 1));
  const shrubInst = new THREE.InstancedMesh(
    shrubGeo,
    mats.shrubFoliage,
    shrubCount * puffsPerShrub,
  );
  shrubInst.castShadow = true;
  shrubInst.receiveShadow = true;

  const sRand = seededRandom(409);
  const shrubPalette = [
    new THREE.Color(0x5b762a),
    new THREE.Color(0x6c8736),
    new THREE.Color(0x4d6622),
    new THREE.Color(0x78923e),
  ];
  const puffOffsets: [number, number, number, number][] = [
    [0, 0.42, 0, 1.0],
    [-0.36, 0.28, 0.22, 0.76],
    [0.34, 0.3, -0.2, 0.78],
  ];
  const dummy = new THREE.Object3D();

  shrubCoords.forEach(([sx, sz, sc], idx) => {
    const rotY = sRand() * Math.PI * 2;
    const phase = sRand() * Math.PI * 2;
    shrubData.push({ basePos: new THREE.Vector3(sx, 0.02, sz), scale: sc, phase, rotY });

    const cR = Math.cos(rotY);
    const sR = Math.sin(rotY);
    for (let p = 0; p < puffsPerShrub; p++) {
      const [ox, oy, oz, pScale] = puffOffsets[p];
      dummy.position.set(
        sx + (ox * cR - oz * sR) * sc,
        0.02 + oy * sc,
        sz + (ox * sR + oz * cR) * sc,
      );
      dummy.rotation.set(p * 0.4, rotY + p, 0);
      dummy.scale.set(sc * pScale, sc * pScale * 0.82, sc * pScale);
      dummy.updateMatrix();
      const instIdx = idx * puffsPerShrub + p;
      shrubInst.setMatrixAt(instIdx, dummy.matrix);
      shrubInst.setColorAt(instIdx, shrubPalette[(idx + p) % shrubPalette.length]);
    }
  });
  shrubInst.instanceMatrix.needsUpdate = true;
  if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
  shrubInst.computeBoundingSphere();
  group.add(shrubInst);

  // ============================================================================
  // 5. INTERACTIVE ZONE BOUNDS & 3D SELECTION / HOVER HIGHLIGHT FRAMES
  // ============================================================================

  const zoneBounds: Record<SinarPermaiZoneId, ComplexZoneFocus> = {
    warehouse_main: {
      zoneId: 'warehouse_main',
      center: new THREE.Vector3(whX, 2.8, whZ),
      size: new THREE.Vector3(whW + 2.4, 0.1, whD + 2.4),
      cameraOffset: [-22, 18, 24],
    },
    public_toilet: {
      zoneId: 'public_toilet',
      center: new THREE.Vector3(ptX, 1.5, ptZ),
      size: new THREE.Vector3(ptW + 2.2, 0.1, ptD + 2.8),
      cameraOffset: [-11, 8, -11],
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
    const b = zoneBounds[zoneId as SinarPermaiZoneId];
    frame.visible = true;
    frame.position.set(b.center.x, yOffset, b.center.z);
    frame.scale.set(b.size.x, 1, b.size.z);
  };

  // ============================================================================
  // ANIMATION STATE & LOOP
  // ============================================================================

  let targetDoorsOpen = initialDoorsOpen;
  let targetRoofLift = 0;

  let doorOpenAmt = initialDoorsOpen ? 1 : 0;
  let roofLiftAmt = 0;

  const _windDummy = new THREE.Object3D();

  function update(elapsedSeconds: number, deltaSeconds: number) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.08);

    doorOpenAmt = THREE.MathUtils.damp(doorOpenAmt, targetDoorsOpen ? 1 : 0, 6.0, dt);
    for (const rd of rollDoors) {
      rd.mesh.scale.y = THREE.MathUtils.lerp(rd.closedScaleY, 0.08, doorOpenAmt);
      rd.mesh.position.y = THREE.MathUtils.lerp(rd.closedY, rd.openY, doorOpenAmt);
    }
    for (const sd of swingDoors) {
      sd.pivot.rotation.y = THREE.MathUtils.lerp(sd.closedAngle, sd.openAngle, doorOpenAmt);
    }

    roofLiftAmt = THREE.MathUtils.damp(roofLiftAmt, targetRoofLift, 5.5, dt);
    for (const rl of roofLiftGroups) {
      rl.group.position.y = rl.baseY + roofLiftAmt * rl.liftAmount;
    }

    for (let i = 0; i < shrubCount; i++) {
      const sd = shrubData[i];
      const swayX = Math.sin(elapsedSeconds * 1.4 + sd.phase) * 0.018;
      const swayZ = Math.cos(elapsedSeconds * 1.1 + sd.phase) * 0.016;
      const cR = Math.cos(sd.rotY);
      const sR = Math.sin(sd.rotY);

      for (let p = 0; p < puffsPerShrub; p++) {
        const [ox, oy, oz, pScale] = puffOffsets[p];
        _windDummy.position.set(
          sd.basePos.x + (ox * cR - oz * sR) * sd.scale + swayX,
          sd.basePos.y + oy * sd.scale,
          sd.basePos.z + (ox * sR + oz * cR) * sd.scale + swayZ,
        );
        _windDummy.rotation.set(p * 0.4 + swayZ * 0.3, sd.rotY + p, swayX * 0.3);
        _windDummy.scale.set(
          sd.scale * pScale,
          sd.scale * pScale * 0.82,
          sd.scale * pScale,
        );
        _windDummy.updateMatrix();
        shrubInst.setMatrixAt(i * puffsPerShrub + p, _windDummy.matrix);
      }
    }
    shrubInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    interactiveTargets,
    zoneBounds,
    update,
    setDoorsOpen: (open: boolean) => {
      targetDoorsOpen = open;
    },
    setGateOpen: () => {
      // CV. Sinar Permai compound has an open rural forecourt without a perimeter gate
    },
    setRoofLift: (amount: number) => {
      targetRoofLift = THREE.MathUtils.clamp(amount, 0, 1);
    },
    setPaddyVisible: () => {
      // No open paddy drying court on this complex
    },
    setNightFactor: (factor: number) => {
      const nf = THREE.MathUtils.clamp(factor, 0, 1);
      mats.windowGlass.emissiveIntensity = nf * 1.3;
      mats.lampBulb.emissiveIntensity = 0.12 + nf * 2.5;
      for (const pl of nightPointLights) {
        pl.intensity = nf * 3.8;
      }
    },
    setHighlightedZones: (hovered: string | null, selected: string | null) => {
      placeFrame(hoverFrame, hovered && hovered !== selected ? hovered : null, 0.16);
      placeFrame(selectedFrame, selected, 0.18);
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
      mats.dispose();
      textures.dispose();
    },
  };
}
