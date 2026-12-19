/**
 * gudang_jr_perkasa.ts
 * ---------------------------------------------------------------------------
 * Standalone, zero-external-asset 3D Rice Warehouse Complex module for JR PERKASA.
 * Faithful architectural 3D recreation of the JR Perkasa warehouse diorama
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

export type JrPerkasaZoneId =
  | 'warehouse_main'
  | 'office_south'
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

function createJrPerkasaTextures(maxAnisotropy: number) {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Galvanized Grey-Silver Corrugated Zinc Roof (Seng Abu-Abu Silver)
  const [roofColCanvas, roofColCtx] = makeCanvas(512, 512);
  const [roofBumpCanvas, roofBumpCtx] = makeCanvas(512, 512);
  const ribs = 32;
  const ribW = 512 / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    const grad = roofColCtx.createLinearGradient(x, 0, x + ribW, 0);
    grad.addColorStop(0, '#78808b');
    grad.addColorStop(0.28, '#9ca5b0');
    grad.addColorStop(0.55, '#bac2cc');
    grad.addColorStop(0.85, '#8e97a3');
    grad.addColorStop(1, '#717984');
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
  const corrugatedRoofMap = track(finalizeTexture(roofColCanvas, true, aniso, 5, 5));
  const corrugatedRoofBump = track(finalizeTexture(roofBumpCanvas, false, aniso, 5, 5));

  // 2. Light-Grey Corrugated Cladding Wall
  const [wallColCanvas, wallColCtx] = makeCanvas(512, 512);
  const [wallBumpCanvas, wallBumpCtx] = makeCanvas(512, 512);
  const wallRibs = 28;
  const wRibW = 512 / wallRibs;
  for (let i = 0; i < wallRibs; i++) {
    const x = i * wRibW;
    const grad = wallColCtx.createLinearGradient(x, 0, x + wRibW, 0);
    grad.addColorStop(0, '#c0c7d1');
    grad.addColorStop(0.3, '#dce2ea');
    grad.addColorStop(0.55, '#ebeff4');
    grad.addColorStop(0.85, '#cbd2dc');
    grad.addColorStop(1, '#b6bec9');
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
  const corrugatedWallMap = track(finalizeTexture(wallColCanvas, true, aniso, 4, 1));
  const corrugatedWallBump = track(finalizeTexture(wallBumpCanvas, false, aniso, 4, 1));

  // 3. Light Concrete Driveway & Apron Paving
  const [paverCanvas, paverCtx] = makeCanvas(512, 512);
  const [paverBumpCanvas, paverBumpCtx] = makeCanvas(512, 512);
  paverCtx.fillStyle = '#e5ded2';
  paverCtx.fillRect(0, 0, 512, 512);
  paverBumpCtx.fillStyle = '#dcdcdc';
  paverBumpCtx.fillRect(0, 0, 512, 512);
  const randPave = seededRandom(141);
  for (let i = 0; i < 9000; i++) {
    const px = randPave() * 512;
    const py = randPave() * 512;
    const sz = 1 + randPave() * 2.4;
    const v = 208 + Math.floor(randPave() * 32);
    paverCtx.fillStyle = `rgba(${v}, ${v - 7}, ${v - 16}, 0.22)`;
    paverCtx.fillRect(px, py, sz, sz);
  }
  paverCtx.strokeStyle = 'rgba(138, 128, 114, 0.28)';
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
  const concretePaverMap = track(finalizeTexture(paverCanvas, true, aniso, 5, 5));
  const concretePaverBump = track(finalizeTexture(paverBumpCanvas, false, aniso, 5, 5));

  // 4. Dark Asphalt Parking Pad (Behind Guard House)
  const [asphCanvas, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#535760';
  asphCtx.fillRect(0, 0, 512, 512);
  const randAsph = seededRandom(227);
  for (let i = 0; i < 16000; i++) {
    const ax = randAsph() * 512;
    const ay = randAsph() * 512;
    const v = 66 + Math.floor(randAsph() * 34);
    asphCtx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 5}, 0.34)`;
    asphCtx.fillRect(ax, ay, 2, 2);
  }
  const asphaltMap = track(finalizeTexture(asphCanvas, true, aniso, 2, 2));

  // 5. Lush Meadow Lawn Grass
  const [lawnCanvas, lawnCtx] = makeCanvas(512, 512);
  lawnCtx.fillStyle = '#5d882f';
  lawnCtx.fillRect(0, 0, 512, 512);
  const randLawn = seededRandom(719);
  for (let i = 0; i < 24000; i++) {
    const gx = randLawn() * 512;
    const gy = randLawn() * 512;
    const tone = randLawn();
    lawnCtx.fillStyle =
      tone < 0.34
        ? 'rgba(122, 168, 56, 0.45)'
        : tone < 0.68
          ? 'rgba(74, 116, 36, 0.45)'
          : 'rgba(154, 188, 66, 0.35)';
    lawnCtx.fillRect(gx, gy, 2 + randLawn() * 3, 2 + randLawn() * 3);
  }
  const lawnMap = track(finalizeTexture(lawnCanvas, true, aniso, 7, 7));

  // 6. Yellow-Black Dock Hazard Bumper Stripe
  const [hazCanvas, hazCtx] = makeCanvas(256, 64);
  hazCtx.fillStyle = '#facc15';
  hazCtx.fillRect(0, 0, 256, 64);
  hazCtx.fillStyle = '#18181b';
  for (let i = -64; i < 320; i += 64) {
    hazCtx.fillRect(i, 0, 32, 64);
  }
  const hazardStripeMap = track(finalizeTexture(hazCanvas, true, aniso, 4, 1));

  // 7. Burlap Rice Sack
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
    corrugatedWallMap,
    corrugatedWallBump,
    concretePaverMap,
    concretePaverBump,
    asphaltMap,
    lawnMap,
    hazardStripeMap,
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

function createJrPerkasaMaterials(tex: ReturnType<typeof createJrPerkasaTextures>) {
  const all: THREE.Material[] = [];
  const reg = <T extends THREE.Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const plinthCharcoal = reg(
    new THREE.MeshStandardMaterial({ color: 0x34383f, roughness: 0.88, metalness: 0.06 }),
  );
  const concreteCurb = reg(
    new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.8, metalness: 0.04 }),
  );
  const fencePanelMat = reg(
    new THREE.MeshStandardMaterial({ color: 0xd2d7de, roughness: 0.84, metalness: 0.04 }),
  );
  const concreteDark = reg(
    new THREE.MeshStandardMaterial({ color: 0x626973, roughness: 0.84, metalness: 0.06 }),
  );
  const concreteDrive = reg(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.concretePaverMap,
      bumpMap: tex.concretePaverBump,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const asphalt = reg(
    new THREE.MeshStandardMaterial({ map: tex.asphaltMap, roughness: 0.9, metalness: 0.04 }),
  );
  const lawn = reg(
    new THREE.MeshStandardMaterial({ map: tex.lawnMap, roughness: 0.94, metalness: 0.0 }),
  );
  const warehouseRoof = reg(
    new THREE.MeshStandardMaterial({
      color: 0xe2e7ee,
      map: tex.corrugatedRoofMap,
      bumpMap: tex.corrugatedRoofBump,
      bumpScale: 0.085,
      roughness: 0.32,
      metalness: 0.58,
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
  const wallWhite = reg(
    new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.78, metalness: 0.03 }),
  );
  const lowerDadoGrey = reg(
    new THREE.MeshStandardMaterial({ color: 0xadb4bf, roughness: 0.8, metalness: 0.05 }),
  );
  const roofVentWhite = reg(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.15 }),
  );
  const rollShutter = reg(
    new THREE.MeshStandardMaterial({
      color: 0x262c35,
      bumpMap: tex.corrugatedWallBump,
      bumpScale: 0.07,
      roughness: 0.36,
      metalness: 0.65,
    }),
  );
  const hazardBumper = reg(
    new THREE.MeshStandardMaterial({ map: tex.hazardStripeMap, roughness: 0.45, metalness: 0.12 }),
  );
  const yellowSafety = reg(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.25 }),
  );
  const windowFrame = reg(
    new THREE.MeshStandardMaterial({ color: 0x252b34, roughness: 0.35, metalness: 0.65 }),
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
    new THREE.MeshStandardMaterial({ color: 0xd1d7e0, roughness: 0.26, metalness: 0.84 }),
  );
  const burlapSack = reg(
    new THREE.MeshStandardMaterial({ map: tex.burlapSackMap, roughness: 0.92, metalness: 0.0 }),
  );
  const woodPallet = reg(
    new THREE.MeshStandardMaterial({ color: 0xd9a75c, roughness: 0.82, metalness: 0.0 }),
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
    plinthCharcoal,
    concreteCurb,
    fencePanelMat,
    concreteDark,
    concreteDrive,
    asphalt,
    lawn,
    warehouseRoof,
    warehouseWall,
    wallWhite,
    lowerDadoGrey,
    roofVentWhite,
    rollShutter,
    hazardBumper,
    yellowSafety,
    windowFrame,
    windowGlass,
    wroughtIron,
    steelSilver,
    burlapSack,
    woodPallet,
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
// GEOMETRY HELPERS
// ============================================================================

function tagZone(obj: THREE.Object3D, zoneId: JrPerkasaZoneId) {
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
// MAIN GD JR PERKASA COMPLEX FACTORY
// ============================================================================

export function createJrPerkasa3D(options: Complex3DOptions = {}): Complex3DInstance {
  const {
    maxAnisotropy = 4,
    includeOuterGround = true,
    initialGateOpen = false,
    initialDoorsOpen = false,
  } = options;

  const textures = createJrPerkasaTextures(maxAnisotropy);
  const mats = createJrPerkasaMaterials(textures);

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
  group.name = 'KompleksGudangJrPerkasa3D';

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
  // 1. CHARCOAL PLINTH, GREEN MEADOW & SW ENTRANCE FORECOURT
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
    outerGround.position.y = -1.22;
    outerGround.receiveShadow = true;
    group.add(outerGround);
  }

  const plinthShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(82, 90)),
    mats.contactShadow,
  );
  plinthShadow.userData.excludeFromFit = true;
  plinthShadow.rotation.x = -Math.PI / 2;
  plinthShadow.position.set(-1.8, -1.18, 0);
  group.add(plinthShadow);

  // Dark charcoal architectural plinth (closed rectangular perimeter + West entrance margin)
  const plinthMesh = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(68.0, 1.2, 74.4)),
    mats.plinthCharcoal,
    false,
    true,
  );
  plinthMesh.position.set(-1.8, -0.6, 0);
  group.add(plinthMesh);

  // Full green lawn surface inside the closed 4-sided perimeter
  const mainLawn = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(61.4, 0.06, 70.0)),
    mats.lawn,
    false,
    true,
  );
  mainLawn.position.set(0, 0.03, -0.4);
  group.add(mainLawn);

  // West Exterior Entrance Concrete Apron (outside West gate, flush with rectangular plinth)
  const westGateApron = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(4.8, 0.09, 10.4)),
    mats.concreteDrive,
    false,
    true,
  );
  westGateApron.position.set(-32.9, 0.065, 22.2);
  group.add(westGateApron);

  // ============================================================================
  // 2. CURVED CONCRETE DRIVEWAY, ASPHALT PARKING PAD & WAREHOUSE LOADING APRON
  // ============================================================================

  // Warehouse West & South concrete loading apron
  const whApronWest = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(8.8, 0.08, 49.0)),
    mats.concreteDrive,
    false,
    true,
  );
  whApronWest.position.set(6.8, 0.065, -7.2);
  const whApronSouth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(16.0, 0.08, 6.2)),
    mats.concreteDrive,
    false,
    true,
  );
  whApronSouth.position.set(10.5, 0.065, 14.2);
  const officeApron = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(10.2, 0.08, 8.2)),
    mats.concreteDrive,
    false,
    true,
  );
  officeApron.position.set(7.2, 0.065, 24.4);
  group.add(whApronWest, whApronSouth, officeApron);

  // Smooth curved concrete driveway linking SW Gate -> Turnaround -> Warehouse & Office
  // Helper builds extruded flat ribbon between parallel offsets along a 2D curve
  const buildCurvedRoad = (
    points: [number, number][],
    halfWidth: number,
    yTop: number,
    mat: THREE.Material,
  ) => {
    const curve = new THREE.SplineCurve(points.map(([x, z]) => new THREE.Vector2(x, -z)));
    const samples = 48;
    const pts = curve.getPoints(samples);
    const leftPts: THREE.Vector2[] = [];
    const rightPts: THREE.Vector2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const tangent = curve.getTangent(i / samples).normalize();
      const normal = new THREE.Vector2(-tangent.y, tangent.x);
      leftPts.push(pts[i].clone().addScaledVector(normal, halfWidth));
      rightPts.push(pts[i].clone().addScaledVector(normal, -halfWidth));
    }
    const shape = new THREE.Shape();
    shape.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i < leftPts.length; i++) shape.lineTo(leftPts[i].x, leftPts[i].y);
    for (let i = rightPts.length - 1; i >= 0; i--) shape.lineTo(rightPts[i].x, rightPts[i].y);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    // Recompute planar world UVs for clean concrete tiling
    const pos = geo.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.06;
      uvs[i * 2 + 1] = pos.getZ(i) * 0.06;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    trackGeo(geo);
    const mesh = addShadowMesh(geo, mat, false, true);
    mesh.position.y = yTop - 0.08;
    return mesh;
  };

  // Main curved access road entering from West Gate (-30.5, 22.2) -> East toward Office & Warehouse Apron
  const mainDriveRoad = buildCurvedRoad(
    [
      [-30.5, 22.2],
      [-24.8, 22.0],
      [-16.2, 20.0],
      [-7.5, 16.8],
      [0.5, 19.6],
      [5.5, 17.8],
      [6.2, 12.0],
    ],
    2.45,
    0.105,
    mats.concreteDrive,
  );
  group.add(mainDriveRoad);

  // Secondary loop branch passing North of the green island near entrance
  const northLoopRoad = buildCurvedRoad(
    [
      [-25.5, 21.2],
      [-23.8, 13.0],
      [-15.5, 13.0],
      [-9.5, 17.0],
    ],
    1.75,
    0.102,
    mats.concreteDrive,
  );
  group.add(northLoopRoad);

  // Dark Semi-Oval Asphalt Parking Pad South of entrance road & East of Guard House
  const asphaltShape = new THREE.Shape();
  asphaltShape.moveTo(-23.0, -24.8);
  asphaltShape.lineTo(-14.2, -24.8);
  asphaltShape.quadraticCurveTo(-13.6, -29.6, -18.6, -29.8);
  asphaltShape.quadraticCurveTo(-23.6, -29.6, -23.0, -24.8);
  const asphaltGeo = trackGeo(
    new THREE.ExtrudeGeometry(asphaltShape, { depth: 0.08, bevelEnabled: false }),
  );
  asphaltGeo.rotateX(-Math.PI / 2);
  const asphaltPad = addShadowMesh(asphaltGeo, mats.asphalt, false, true);
  asphaltPad.position.y = 0.032;
  group.add(asphaltPad);

  // Stacked Golden Wood Pallets in front of SW corner of Warehouse 1 (matches image)
  const palletStack = new THREE.Group();
  for (let l = 0; l < 4; l++) {
    const pal = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(2.4, 0.22, 1.85)),
      mats.woodPallet,
    );
    pal.position.set(5.4, 0.2 + l * 0.24, 15.2);
    palletStack.add(pal);
  }
  group.add(palletStack);

  // ============================================================================
  // 3. MAIN LARGE EAST WAREHOUSE - BUILDING 1 (warehouse_main)
  // ============================================================================

  const whGroup = new THREE.Group();
  const whX = 19.6;
  const whZ = -9.2;
  const whW = 16.4;
  const whD = 41.0;
  const whH = 5.8;
  const whRidge = 2.65;

  const whFloor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(whW - 0.3, 0.14, whD - 0.3)),
    mats.warehouseFloor,
    false,
    true,
  );
  whFloor.position.set(whX, 0.14, whZ);
  whGroup.add(whFloor);

  // Smooth concrete dado lower wall + corrugated upper cladding
  const wT = 0.28;
  const dadoH = 1.85;
  const upperH = whH - dadoH;

  const buildCompositeWall = (
    wx: number,
    wz: number,
    bw: number,
    bd: number,
    addUpper = true,
  ) => {
    const low = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(bw, dadoH, bd)),
      mats.lowerDadoGrey,
    );
    low.position.set(wx, 0.14 + dadoH / 2, wz);
    whGroup.add(low);
    if (addUpper) {
      const up = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(bw, upperH, bd)),
        mats.warehouseWall,
      );
      up.position.set(wx, 0.14 + dadoH + upperH / 2, wz);
      whGroup.add(up);
    }
  };

  // East, North & South walls
  buildCompositeWall(whX + whW / 2 - wT / 2, whZ, wT, whD);
  buildCompositeWall(whX, whZ - whD / 2 + wT / 2, whW, wT);
  buildCompositeWall(whX, whZ + whD / 2 - wT / 2, whW, wT);

  // South Gable End Entrance (pedestrian door + small office windows)
  const whSouthZ = whZ + whD / 2 + 0.04;
  const sEntryFrame = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.8, 2.0, 0.12)),
    mats.windowFrame,
  );
  sEntryFrame.position.set(whX - 4.8, 1.15, whSouthZ);
  const sEntryGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.5, 1.75, 0.14)),
    mats.windowGlass,
  );
  sEntryGlass.position.set(whX - 4.8, 1.15, whSouthZ + 0.01);
  const sSideWin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.4, 0.65, 0.12)),
    mats.windowGlass,
  );
  sSideWin.position.set(whX + 5.6, 1.5, whSouthZ);
  whGroup.add(sEntryFrame, sEntryGlass, sSideWin);

  // West Wall with 4 Recessed Loading Dock Bays
  const westWallX = whX - whW / 2 + wT / 2;
  const dockZList = [-23.5, -14.0, -4.5, 5.0];
  const wallRuns: [number, number][] = [
    [-29.7, -25.4],
    [-21.6, -15.9],
    [-12.1, -6.4],
    [-2.6, 3.1],
    [6.9, 11.3],
  ];
  for (const [zStart, zEnd] of wallRuns) {
    const len = zEnd - zStart;
    buildCompositeWall(westWallX, (zStart + zEnd) / 2, wT, len);
  }
  for (const dz of dockZList) {
    const lintel = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(wT, 2.0, 3.8)),
      mats.warehouseWall,
    );
    lintel.position.set(westWallX, 0.14 + whH - 1.0, dz);
    whGroup.add(lintel);

    // Protruding Elevated Dock Platform + Hazard Bumper + Canopy + Roll-up Door
    const dockX = westWallX - 1.25;
    const dockPlat = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(2.5, 0.65, 5.0)),
      mats.concreteDark,
    );
    dockPlat.position.set(dockX, 0.36, dz);
    const dockHaz = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.28, 5.05)),
      mats.hazardBumper,
    );
    dockHaz.position.set(dockX - 1.26, 0.5, dz);
    whGroup.add(dockPlat, dockHaz);

    // Concrete access steps on south end of dock
    for (let st = 0; st < 3; st++) {
      const step = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(0.9, 0.22, 0.36)),
        mats.concreteCurb,
      );
      step.position.set(dockX - 0.65, 0.14 + st * 0.2, dz + 2.65 + (2 - st) * 0.34);
      whGroup.add(step);
    }

    // Yellow safety bollard
    const bollard = addShadowMesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.85, 10)),
      mats.yellowSafety,
    );
    bollard.position.set(dockX - 1.1, 0.9, dz - 2.3);
    whGroup.add(bollard);

    // Slanted canopy & columns
    const canopy = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(2.8, 0.14, 5.2)),
      mats.warehouseRoof,
    );
    canopy.position.set(dockX - 0.1, 4.45, dz);
    canopy.rotation.z = 0.16;
    whGroup.add(canopy);
    for (const cz of [dz - 2.2, dz + 2.2]) {
      const col = addShadowMesh(
        trackGeo(new THREE.BoxGeometry(0.16, 3.6, 0.16)),
        mats.steelSilver,
      );
      col.position.set(dockX - 1.15, 2.45, cz);
      whGroup.add(col);
    }

    // Animated Roll-up Door
    const dH = 3.2;
    const door = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.16, dH, 3.3)),
      mats.rollShutter,
    );
    door.position.set(westWallX - 0.05, 0.68 + dH / 2, dz);
    whGroup.add(door);
    rollDoors.push({
      mesh: door,
      closedY: 0.68 + dH / 2,
      openY: 0.68 + dH - 0.18,
      closedScaleY: 1,
    });
  }

  // Interior Stacked Rice Sacks on Wooden Pallets (inspectable when roof lifts)
  const sackGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.35, 0.64));
  const palGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.14, 2.2));
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 2; col++) {
      const px = whX - 3.6 + col * 6.8;
      const pz = whZ - 14.5 + row * 5.8;
      const pallet = addShadowMesh(palGeo, mats.woodPallet, true, true);
      pallet.position.set(px, 0.28, pz);
      pallet.userData.staticCargo = true;
      whGroup.add(pallet);
      for (let layer = 0; layer < 4; layer++) {
        for (let sx = -1; sx <= 1; sx += 2) {
          for (let sz = -1; sz <= 1; sz += 2) {
            const sack = addShadowMesh(sackGeo, mats.burlapSack, true, true);
            sack.position.set(px + sx * 0.56, 0.52 + layer * 0.35, pz + sz * 0.44);
            sack.rotation.y = (layer % 2) * 0.1;
            sack.userData.staticCargo = true;
            whGroup.add(sack);
          }
        }
      }
    }
  }

  // Liftable Silver-White Gable Roof + 6 White Roof Ridge Vents
  const whRoofGroup = new THREE.Group();
  whRoofGroup.position.set(whX, 0.14 + whH, whZ);
  const gable = addShadowMesh(
    trackGeo(createGablePrismGeometry(whW, whRidge, whD - 0.1)),
    mats.warehouseWall,
  );
  whRoofGroup.add(gable);

  const sLen = Math.hypot(whW / 2 + 0.6, whRidge);
  const sAng = Math.atan2(whRidge, whW / 2 + 0.6);
  const panelGeo = trackGeo(new THREE.BoxGeometry(sLen, 0.16, whD + 1.0));
  const leftSlope = addShadowMesh(panelGeo, mats.warehouseRoof);
  leftSlope.position.set(-(whW / 2 + 0.6) / 2, whRidge / 2 + 0.08, 0);
  leftSlope.rotation.z = sAng;
  const rightSlope = addShadowMesh(panelGeo, mats.warehouseRoof);
  rightSlope.position.set((whW / 2 + 0.6) / 2, whRidge / 2 + 0.08, 0);
  rightSlope.rotation.z = -sAng;
  whRoofGroup.add(leftSlope, rightSlope);

  // 6 White Roof Vent Hoods along West slope near ridge (matches image)
  const rVentGeo = trackGeo(new THREE.BoxGeometry(1.7, 0.36, 0.72));
  for (let i = 0; i < 6; i++) {
    const vz = -15.5 + i * 6.2;
    const rv = addShadowMesh(rVentGeo, mats.roofVentWhite);
    rv.position.set(-2.3, whRidge * 0.76 + 0.18, vz);
    rv.rotation.z = sAng * 0.4;
    whRoofGroup.add(rv);
  }

  whRoofGroup.userData.isRoof = true;
  whGroup.add(whRoofGroup);
  roofLiftGroups.push({ group: whRoofGroup, baseY: 0.14 + whH, liftAmount: 6.0 });

  const whLight = new THREE.PointLight(0xffd28e, 0, 32, 1.4);
  whLight.position.set(whX, 4.8, whZ);
  whGroup.add(whLight);
  nightPointLights.push(whLight);

  whGroup.userData.floorY = .23;
  whGroup.userData.floorPlan = [[whX, whZ, whW, whD]];
  tagZone(whGroup, 'warehouse_main');
  interactiveTargets.push(whGroup);
  group.add(whGroup);

  // ============================================================================
  // 4. WHITE OFFICE / UTILITY BUILDING - BUILDING 2 (office_south)
  // ============================================================================

  const offGroup = new THREE.Group();
  const ofX = 7.2;
  const ofZ = 24.4;
  const ofW = 8.4;
  const ofD = 6.2;
  const ofH = 2.8;

  const ofPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ofW + 0.6, 0.24, ofD + 0.6)),
    mats.concreteCurb,
  );
  ofPlinth.position.set(ofX, 0.18, ofZ);
  const ofBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(ofW, ofH, ofD)), mats.wallWhite);
  ofBody.position.set(ofX, 0.3 + ofH / 2, ofZ);
  offGroup.add(ofPlinth, ofBody);

  // Wide Dark-Framed Storefront Windows across South & West Facades
  const frontWFrame = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(5.6, 1.35, 0.12)),
    mats.windowFrame,
  );
  frontWFrame.position.set(ofX + 0.5, 1.5, ofZ + ofD / 2 + 0.04);
  const frontWGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.35, 1.15, 0.14)),
    mats.windowGlass,
  );
  frontWGlass.position.set(ofX + 0.5, 1.5, ofZ + ofD / 2 + 0.05);
  offGroup.add(frontWFrame, frontWGlass);
  for (const mx of [-1.2, 0.5, 2.2]) {
    const mullion = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.07, 1.2, 0.16)),
      mats.windowFrame,
    );
    mullion.position.set(ofX + mx, 1.5, ofZ + ofD / 2 + 0.05);
    offGroup.add(mullion);
  }
  const sideDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.12, 2.0, 1.1)),
    mats.windowFrame,
  );
  sideDoor.position.set(ofX - ofW / 2 - 0.04, 1.3, ofZ + 1.2);
  offGroup.add(sideDoor);

  // Sloped Mono-Pitch White Roof (higher at North-West edge, clean fascia rim)
  const ofRoofGroup = new THREE.Group();
  ofRoofGroup.position.set(ofX, 0.3 + ofH, ofZ);
  const ofRoofSlab = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ofW + 0.9, 0.2, ofD + 0.9)),
    mats.warehouseRoof,
  );
  ofRoofSlab.position.y = 0.32;
  ofRoofSlab.rotation.x = 0.09;
  ofRoofSlab.rotation.z = -0.04;
  const ofRoofRim = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(ofW + 0.95, 0.24, ofD + 0.95)),
    mats.wallWhite,
  );
  ofRoofRim.position.y = 0.26;
  ofRoofRim.rotation.x = 0.09;
  ofRoofRim.rotation.z = -0.04;
  ofRoofGroup.add(ofRoofRim, ofRoofSlab);
  offGroup.add(ofRoofGroup);
  roofLiftGroups.push({ group: ofRoofGroup, baseY: 0.3 + ofH, liftAmount: 3.4 });

  const ofLight = new THREE.PointLight(0xffcb7d, 0, 12, 1.8);
  ofLight.position.set(ofX, 2.4, ofZ + ofD / 2 + 0.6);
  offGroup.add(ofLight);
  nightPointLights.push(ofLight);

  tagZone(offGroup, 'office_south');
  interactiveTargets.push(offGroup);
  group.add(offGroup);

  // ============================================================================
  // 5. SOUTH-WEST GUARD HOUSE - BUILDING 3 (pos_satpam, rotated 90 deg CW)
  // ============================================================================

  const satpamGroup = new THREE.Group();
  const spX = -27.2;
  const spZ = 30.0;
  const spW = 4.2;
  const spD = 3.6;
  const spH = 2.75;

  satpamGroup.position.set(spX, 0, spZ);
  // 90 degrees clockwise from +Y top-down: front (+Z) rotates to West/Left (-X), side (+X) to South (+Z)
  satpamGroup.rotation.y = -Math.PI / 2;

  const spPlinth = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW + 0.4, 0.22, spD + 0.4)),
    mats.concreteCurb,
  );
  spPlinth.position.set(0, 0.14, 0);
  const spBody = addShadowMesh(trackGeo(new THREE.BoxGeometry(spW, spH, spD)), mats.wallWhite);
  spBody.position.set(0, 0.25 + spH / 2, 0);
  const spWinFront = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(2.1, 1.25, 0.12)),
    mats.windowFrame,
  );
  spWinFront.position.set(0.35, 1.6, spD / 2 + 0.04);
  const spGlassFront = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.9, 1.05, 0.14)),
    mats.windowGlass,
  );
  spGlassFront.position.set(0.35, 1.6, spD / 2 + 0.05);
  const spDoor = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(0.9, 2.0, 0.12)),
    mats.windowFrame,
  );
  spDoor.position.set(-1.2, 1.25, spD / 2 + 0.04);
  const spSideGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 1.05, 1.6)),
    mats.windowGlass,
  );
  spSideGlass.position.set(spW / 2 + 0.04, 1.6, 0);
  satpamGroup.add(spPlinth, spBody, spWinFront, spGlassFront, spDoor, spSideGlass);

  const spRoofGroup = new THREE.Group();
  spRoofGroup.position.set(0, 0.25 + spH, 0);
  const spRoofSlab = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW + 0.7, 0.22, spD + 0.7)),
    mats.wallWhite,
  );
  spRoofSlab.position.y = 0.12;
  const spRoofCap = addShadowMesh(
    trackGeo(new THREE.BoxGeometry(spW + 0.35, 0.14, spD + 0.35)),
    mats.warehouseRoof,
  );
  spRoofCap.position.y = 0.25;
  spRoofGroup.add(spRoofSlab, spRoofCap);
  satpamGroup.add(spRoofGroup);
  roofLiftGroups.push({ group: spRoofGroup, baseY: 0.25 + spH, liftAmount: 3.0 });

  const spLight = new THREE.PointLight(0xffcb7d, 0, 10, 1.8);
  spLight.position.set(0, 2.3, spD / 2 + 0.5);
  satpamGroup.add(spLight);
  nightPointLights.push(spLight);

  tagZone(satpamGroup, 'pos_satpam');
  interactiveTargets.push(satpamGroup);
  group.add(satpamGroup);

  // ============================================================================
  // 6. PERIMETER CONCRETE WALLS (CLOSED SQUARE/RECTANGLE) & WEST MAIN GATE
  // ============================================================================

  const fenceGroup = new THREE.Group();
  const wallH = 2.0;
  const addFenceWall = (x1: number, z1: number, x2: number, z2: number) => {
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

    const posts = Math.max(2, Math.round(len / 4.0));
    const postGeo = trackGeo(new THREE.BoxGeometry(0.38, wallH + 0.16, 0.38));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const post = addShadowMesh(postGeo, mats.concreteCurb);
      post.position.set(x1 + dx * t, (wallH + 0.16) / 2, z1 + dz * t);
      fenceGroup.add(post);
    }
  };

  addFenceWall(-30.5, -35.2, 30.5, -35.2); // North
  addFenceWall(30.5, -35.2, 30.5, 34.4); // East
  addFenceWall(-30.5, 34.4, 30.5, 34.4); // South (continuous closed rectangle)
  addFenceWall(-30.5, -35.2, -30.5, 17.2); // West North of Gate
  addFenceWall(-30.5, 27.2, -30.5, 34.4); // West South of Gate
  group.add(fenceGroup);

  // Main Gate on West Fence (-X facing Left), right beside Pos Satpam
  const gateGroup = new THREE.Group();
  for (const gz of [17.4, 22.2, 27.0]) {
    const pil = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.62, 2.35, 0.62)),
      mats.yellowSafety,
    );
    pil.position.set(-30.5, 1.18, gz);
    const cap = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.74, 0.2, 0.74)),
      mats.plinthCharcoal,
    );
    cap.position.set(-30.5, 2.42, gz);
    gateGroup.add(pil, cap);
  }

  const createWestGateLeaf = (leafLen: number, dirZ: number) => {
    const leaf = new THREE.Group();
    const topR = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.1, leafLen)),
      mats.wroughtIron,
    );
    topR.position.set(0, 1.85, (dirZ * leafLen) / 2);
    const botR = addShadowMesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.1, leafLen)),
      mats.wroughtIron,
    );
    botR.position.set(0, 0.35, (dirZ * leafLen) / 2);
    leaf.add(topR, botR);
    const barGeo = trackGeo(new THREE.BoxGeometry(0.04, 1.5, 0.04));
    const bars = 16;
    for (let i = 1; i < bars; i++) {
      const b = addShadowMesh(barGeo, mats.wroughtIron);
      b.position.set(0, 1.1, dirZ * leafLen * (i / bars));
      leaf.add(b);
    }
    return leaf;
  };
  const leftGatePivot = new THREE.Group();
  leftGatePivot.position.set(-30.5, 0, 17.7);
  leftGatePivot.add(createWestGateLeaf(4.2, 1));
  const rightGatePivot = new THREE.Group();
  rightGatePivot.position.set(-30.5, 0, 26.7);
  rightGatePivot.add(createWestGateLeaf(4.2, -1));

  const gateHitBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.4, 2.5, 10.6)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  gateHitBox.position.set(-30.5, 1.25, 22.2);
  gateGroup.add(leftGatePivot, rightGatePivot, gateHitBox);

  tagZone(gateGroup, 'main_gate');
  interactiveTargets.push(gateGroup);
  group.add(gateGroup);

  // ============================================================================
  // 7. STREETLAMP POLES & INSTANCED TREES / PERIMETER GROVE / SHRUBS
  // ============================================================================

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 8));
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.16, 10, 8));
  for (const [lx, lz] of [
    [-19.5, 10.8],
    [-12.0, 11.8],
    [-4.2, 13.5],
    [2.8, 15.2],
  ]) {
    const pole = addShadowMesh(poleGeo, mats.steelSilver);
    pole.position.set(lx, 2.2, lz);
    const bulb = new THREE.Mesh(bulbGeo, mats.lampBulb);
    bulb.position.set(lx, 4.45, lz + 0.25);
    group.add(pole, bulb);
  }

  // Dense NW Tree Grove, Scattered Field Trees & Driveway Ornamental Trees
  const treeCoords: [number, number, number][] = [
    // Dense West & North-West forest grove
    [-28.0, -32.0, 1.35],
    [-24.0, -32.5, 1.3],
    [-19.5, -31.8, 1.4],
    [-15.0, -32.5, 1.25],
    [-10.0, -32.8, 1.15],
    [-4.5, -33.2, 1.2],
    [1.0, -33.2, 1.15],
    [7.5, -33.0, 1.2],
    [-27.5, -26.5, 1.4],
    [-23.5, -27.2, 1.35],
    [-27.8, -20.5, 1.45],
    [-24.2, -21.0, 1.25],
    [-27.5, -14.5, 1.35],
    [-23.8, -14.8, 1.3],
    [-27.5, -8.5, 1.45],
    [-23.8, -8.2, 1.25],
    [-27.8, -2.0, 1.4],
    [-24.0, -2.5, 1.25],
    [-27.5, 4.5, 1.45],
    [-24.0, 5.2, 1.3],
    [-27.8, 10.2, 1.35],
    [-24.2, 9.6, 1.2],
    // Open meadow center scatter trees
    [-14.5, -17.5, 1.35],
    [-5.5, -24.5, 1.2],
    [-2.5, -11.5, 1.3],
    [-6.8, -2.0, 1.25],
    [-18.0, -2.5, 1.2],
    // Driveway & island trees
    [-20.8, 16.5, 0.95],
    [-17.8, 16.5, 0.95],
    [-14.8, 16.2, 0.95],
    [-10.2, 22.8, 1.0],
    [-6.5, 22.8, 0.95],
    [-3.0, 23.2, 1.0],
    [0.5, 21.8, 0.95],
    [2.5, 12.2, 0.95],
    [2.2, 6.5, 0.95],
    [1.8, 0.8, 0.95],
    // South-West, South-East lawn & East perimeter
    [-21.5, 32.2, 1.05],
    [-15.5, 32.2, 1.1],
    [-9.5, 31.8, 1.15],
    [-3.5, 31.8, 1.1],
    [13.8, 31.6, 1.05],
    [22.5, 26.5, 1.45],
    [28.5, 31.2, 1.2],
    [28.8, 22.0, 1.15],
    [28.8, 13.0, 1.2],
    [28.8, 3.0, 1.15],
    [28.8, -7.0, 1.2],
    [28.8, -17.0, 1.15],
    [28.8, -27.0, 1.2],
    [26.5, -33.0, 1.15],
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
  const tRand = seededRandom(614);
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

  // Ornamental Shrubs along Buildings, Perimeter Grove & Fence
  const shrubCoords: [number, number, number][] = [
    [13.0, 12.2, 0.68],
    [15.6, 12.2, 0.7],
    [18.2, 12.2, 0.68],
    [20.8, 12.2, 0.7],
    [23.4, 12.2, 0.68],
    [26.0, 12.2, 0.68],
    [4.5, 28.0, 0.62],
    [7.2, 28.0, 0.65],
    [9.8, 28.0, 0.62],
    [-28.2, 32.5, 0.55],
    [-26.2, 32.5, 0.55],
    [-24.6, 29.0, 0.55],
    [-24.6, 31.0, 0.55],
    [17.2, 32.5, 0.72],
    [19.5, 32.5, 0.75],
    [-19.5, -28.2, 0.9],
    [-16.2, -29.0, 0.85],
    [-12.0, -29.5, 0.8],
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

  // ============================================================================
  // 8. INTERACTIVE ZONE BOUNDS & 3D SELECTION / HOVER HIGHLIGHT FRAMES
  // ============================================================================

  const zoneBounds: Record<JrPerkasaZoneId, ComplexZoneFocus> = {
    warehouse_main: {
      zoneId: 'warehouse_main',
      center: new THREE.Vector3(19.0, 3.4, -9.2),
      size: new THREE.Vector3(20.8, 0.1, 43.2),
      cameraOffset: [-26, 20, 26],
    },
    office_south: {
      zoneId: 'office_south',
      center: new THREE.Vector3(7.2, 1.8, 24.4),
      size: new THREE.Vector3(10.2, 0.1, 7.8),
      cameraOffset: [-12, 10, 14],
    },
    pos_satpam: {
      zoneId: 'pos_satpam',
      center: new THREE.Vector3(-27.2, 1.6, 30.0),
      size: new THREE.Vector3(4.8, 0.1, 5.6),
      cameraOffset: [-12, 9, 12],
    },
    main_gate: {
      zoneId: 'main_gate',
      center: new THREE.Vector3(-30.5, 1.4, 22.2),
      size: new THREE.Vector3(2.8, 0.1, 10.8),
      cameraOffset: [-16, 10, 10],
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
    const b = zoneBounds[zoneId as JrPerkasaZoneId];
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
      // JR Perkasa complex does not have an open paddy drying court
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
