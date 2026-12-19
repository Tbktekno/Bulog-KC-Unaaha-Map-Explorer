import type * as THREE from 'three';
import type { KonaweBuildingLandmark } from '../../data/konaweLandmarks';
import { createCvSinarPermai3D } from './gudang_cv_sinar_permai';
import { createJrPerkasa3D } from './gudang_jr_perkasa';
import { createMataiwoi3D } from './gudang_mataiwoi';
import { createMowangguToroala3D } from './gudang_mowanggu_toroala';
import { createKompleks3D } from './gudang_srg_pemda';
import { createTuoy3D } from './gudang_tuoy';

/**
 * Detail-page registry for warehouse complexes.
 *
 * Every warehouse landmark can own a hand-built 3D complex. The map keeps its
 * lightweight marker, while clicking the marker opens the dedicated scene
 * registered here. Warehouses without an entry keep the generic landscape
 * fallback so the page never breaks when a new landmark is added.
 */

export interface Complex3DOptions {
  maxAnisotropy?: number;
  isSoftwareGl?: boolean;
  includeOuterGround?: boolean;
  initialGateOpen?: boolean;
  initialDoorsOpen?: boolean;
  initialPaddyVisible?: boolean;
}

export interface ComplexZoneFocus {
  zoneId: string;
  center: THREE.Vector3;
  size: THREE.Vector3;
  cameraOffset: [number, number, number];
}

export interface Complex3DInstance {
  group: THREE.Group;
  interactiveTargets: THREE.Object3D[];
  zoneBounds: Record<string, ComplexZoneFocus>;
  update: (elapsedSeconds: number, deltaSeconds: number) => void;
  setDoorsOpen: (open: boolean) => void;
  setGateOpen: (open: boolean) => void;
  setRoofLift: (amount: number) => void;
  setPaddyVisible: (visible: boolean) => void;
  setNightFactor: (factor: number) => void;
  setHighlightedZones: (hovered: string | null, selected: string | null) => void;
  dispose: () => void;
}

export interface WarehousePlotArea {
  /** Width of the existing landmark footprint on the east-west axis (metres). */
  widthM: number;
  /** Depth of the existing landmark footprint on the north-south axis (metres). */
  depthM: number;
  /** How the footprint was measured, shown on the scene info card. */
  reference: string;
}

export interface WarehouseSceneBuildContext {
  maxAnisotropy: number;
  isSoftwareGl: boolean;
}

export interface WarehouseSceneDefinition {
  /** Stable id for the registered scene. */
  id: string;
  /** Exact `label` from `KONAWE_LANDMARKS` that opens this scene. */
  landmarkLabel: string;
  /** Human-friendly complex name. */
  displayName: string;
  /** Short category shown under the title. */
  category: string;
  /** One-paragraph description for the info panel. */
  description: string;
  /** Existing landmark footprint, used to size the ground plot and 3D complex. */
  area: WarehousePlotArea;
  /**
   * Share of the plot footprint the modelled complex may occupy (0..1).
   * Keeps a visible yard margin around the buildings, like the real parcel.
   */
  plotFill: number;
  /** Rotation of the complex in radians around the Y axis. */
  rotationY: number;
  /**
   * Optional placement offset in metres from the plot centre. Used when the
   * real compound sits off-centre inside its parcel (e.g. warehouse on the
   * west edge with the loading yard on the east).
   */
  offsetX?: number;
  offsetZ?: number;
  /**
   * Main gate position in the complex's own units. The page aligns the
   * driveway with this point so the entrance never misses the access road.
   */
  entrance?: { x: number; z: number };
  /** Default overview camera position & orbit target for this complex. */
  defaultCameraPos?: [number, number, number];
  defaultTarget?: [number, number, number];
  /** Builds a fresh disposable complex instance for the scene. */
  build: (context: WarehouseSceneBuildContext) => Complex3DInstance;
}

export const WAREHOUSE_SCENE_DEFINITIONS: WarehouseSceneDefinition[] = [
  {
    id: 'srg-pemda-konawe',
    landmarkLabel: 'SRG PEMDA KONAWE',
    displayName: 'Kompleks SRG Pemda Konawe',
    category: 'Gudang Beras · Bulog',
    description:
      'Model 3D interaktif Kompleks SRG Pemda Konawe: gudang utama, lantai jemur padi, tiga rumah dinas, paviliun atap biru, dan gerbang utama yang masing-masing dapat diklik.',
    area: {
      widthM: 92,
      depthM: 62,
      reference: 'Footprint landmark pada citra satelit Esri World Imagery (zoom 18)',
    },
    plotFill: 0.88,
    rotationY: 0,
    offsetX: 0,
    offsetZ: 0,
    entrance: { x: 2.25, z: 22.9 },
    defaultCameraPos: [0, 44, 52],
    defaultTarget: [0, 1.2, 0],
    build: ({ maxAnisotropy, isSoftwareGl }) =>
      createKompleks3D({
        maxAnisotropy,
        isSoftwareGl,
        includeOuterGround: false,
        initialGateOpen: false,
        initialDoorsOpen: false,
        initialPaddyVisible: false,
      }),
  },
  {
    id: 'gd-mataiwoi',
    landmarkLabel: 'GD MATAIWOI',
    displayName: 'Kompleks Gudang Mataiwoi',
    category: 'Gudang Beras · Bulog',
    description:
      'Model 3D interaktif Kompleks Gudang Mataiwoi: dua gudang utama, penggilingan padi dan silo, gudang atap merah, dua lantai jemur, kantor, mushola, pos satpam, dan gerbang utama.',
    area: {
      widthM: 54,
      depthM: 94,
      reference: 'Footprint kompleks Gudang Mataiwoi berdasarkan denah arsitektur',
    },
    plotFill: 0.9,
    rotationY: 0,
    offsetX: 0,
    offsetZ: 0,
    entrance: { x: 3.0, z: 42.5 },
    defaultCameraPos: [0, 58, 72],
    defaultTarget: [0, 1.5, 2],
    build: ({ maxAnisotropy, isSoftwareGl }) =>
      createMataiwoi3D({
        maxAnisotropy,
        isSoftwareGl,
        includeOuterGround: false,
        initialGateOpen: false,
        initialDoorsOpen: false,
        initialPaddyVisible: true,
      }),
  },
  {
    id: 'gd-tuoy',
    landmarkLabel: 'GD TUOY',
    displayName: 'Kompleks Gudang Tuoy',
    category: 'Gudang Beras · Bulog',
    description:
      'Model 3D interaktif Kompleks Gudang Tuoy: tiga gudang utama (marun dan putih perak), kantor utama berteras terakota, mushola, toilet, pos utilitas, pos satpam, dan gerbang utama.',
    area: {
      widthM: 52,
      depthM: 79,
      reference: 'Footprint kompleks Gudang Tuoy berdasarkan denah diorama',
    },
    plotFill: 0.9,
    rotationY: 0,
    offsetX: 0,
    offsetZ: 0,
    entrance: { x: 4.6, z: 34.4 },
    defaultCameraPos: [0, 52, 64],
    defaultTarget: [0, 1.5, 1],
    build: ({ maxAnisotropy, isSoftwareGl }) =>
      createTuoy3D({
        maxAnisotropy,
        isSoftwareGl,
        includeOuterGround: false,
        initialGateOpen: false,
        initialDoorsOpen: false,
        initialPaddyVisible: false,
      }),
  },
  {
    id: 'jr-perkasa',
    landmarkLabel: 'JR PERKASA',
    displayName: 'Kompleks Gudang JR Perkasa',
    category: 'Gudang Beras · Bulog',
    description:
      'Model 3D interaktif Kompleks Gudang JR Perkasa: gudang utama dengan empat dermaga muat, gedung kantor putih beratap miring, pos satpam, halaman hijau luas, dan gerbang utama.',
    area: {
      widthM: 68,
      depthM: 74,
      reference: 'Footprint kompleks Gudang JR Perkasa berdasarkan denah diorama',
    },
    plotFill: 0.9,
    rotationY: 0,
    offsetX: 0,
    offsetZ: 0,
    entrance: { x: -30.5, z: 22.2 },
    defaultCameraPos: [-8, 56, 70],
    defaultTarget: [0, 1.5, 0],
    build: ({ maxAnisotropy, isSoftwareGl }) =>
      createJrPerkasa3D({
        maxAnisotropy,
        isSoftwareGl,
        includeOuterGround: false,
        initialGateOpen: false,
        initialDoorsOpen: false,
        initialPaddyVisible: false,
      }),
  },
  {
    id: 'cv-sinar-permai',
    landmarkLabel: 'CV. SINAR PERMAI',
    displayName: 'Kompleks Gudang CV. Sinar Permai',
    category: 'Gudang Beras · Mitra Bulog',
    description:
      'Model 3D interaktif Kompleks Gudang CV. Sinar Permai: gudang utama beratap biru-abu metal dengan pintu gulung dan lantai bongkar muat, serta bangunan toilet umum di halaman terbuka.',
    area: {
      widthM: 30,
      depthM: 66,
      reference: 'Footprint kompleks Gudang CV. Sinar Permai berdasarkan denah diorama',
    },
    plotFill: 0.9,
    rotationY: 0,
    offsetX: 0,
    offsetZ: 0,
    entrance: { x: 4.5, z: 33.0 },
    defaultCameraPos: [-34, 28, 14],
    defaultTarget: [-0.5, 1.5, 4.0],
    build: ({ maxAnisotropy, isSoftwareGl }) =>
      createCvSinarPermai3D({
        maxAnisotropy,
        isSoftwareGl,
        includeOuterGround: false,
        initialGateOpen: false,
        initialDoorsOpen: false,
        initialPaddyVisible: false,
      }),
  },
  {
    id: 'gd-mowanggu-toroala',
    landmarkLabel: 'GD MOWANGGU TOROALA',
    displayName: 'Kompleks Gudang Mowanggu Toroala',
    category: 'Gudang Beras · Bulog',
    description:
      'Model 3D interaktif Kompleks Gudang Mowanggu Toroala: gudang utama berbentuk huruf L beratap biru metal dengan dermaga muat, lantai jemur padi lima petak, pos satpam, serta gerbang palang otomatis.',
    area: {
      widthM: 56,
      depthM: 70,
      reference: 'Footprint kompleks Gudang Mowanggu Toroala berdasarkan denah diorama',
    },
    plotFill: 0.9,
    rotationY: 0,
    offsetX: 0,
    offsetZ: 0,
    entrance: { x: -0.2, z: 27.2 },
    defaultCameraPos: [0, 52, 68],
    defaultTarget: [0, 1.5, 0],
    build: ({ maxAnisotropy, isSoftwareGl }) =>
      createMowangguToroala3D({
        maxAnisotropy,
        isSoftwareGl,
        includeOuterGround: false,
        initialGateOpen: false,
        initialDoorsOpen: false,
        initialPaddyVisible: true,
      }),
  },
];

const normalizeLandmarkLabel = (label: string): string => label.trim().toUpperCase();

const DEFINITIONS_BY_LABEL = new Map(
  WAREHOUSE_SCENE_DEFINITIONS.map((definition) => [
    normalizeLandmarkLabel(definition.landmarkLabel),
    definition,
  ]),
);

export function getWarehouseSceneDefinition(
  landmark: Pick<KonaweBuildingLandmark, 'label'> | string | null | undefined,
): WarehouseSceneDefinition | null {
  if (!landmark) return null;
  const label = typeof landmark === 'string' ? landmark : landmark.label;
  return DEFINITIONS_BY_LABEL.get(normalizeLandmarkLabel(label)) ?? null;
}

export function getWarehousePlotAreaM2(area: WarehousePlotArea): number {
  return area.widthM * area.depthM;
}

export function formatMeters(value: number): string {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value);
}
