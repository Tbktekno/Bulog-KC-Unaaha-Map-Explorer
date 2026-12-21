import type { Session } from './access';
import { StaffLogin, DashboardLayout } from "./components/Dashboard";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudTransitionOverlay } from './components/CloudTransitionOverlay';
import { ControlDock, type AppViewMode } from './components/ControlDock';
import { LandmarkDistancePanel } from './components/LandmarkDistancePanel';
import { LandmarkLockPanel } from './components/LandmarkLockPanel';
import { LeafletMapView } from './components/LeafletMapView';
import { MillInfoDialog } from './components/MillInfoDialog';
import {
  GOOGLE_EARTH_SOURCE,
  KONAWE_BOUNDARY_POLYGONS,
  type GeoPoi,
} from './data/konaweGeoData';
import {
  KONAWE_LANDMARKS,
  landmarkToGeoPoi,
  type KonaweBuildingLandmark,
} from './data/konaweLandmarks';
import type { LeafletBasemapId } from './three/leafletTileBridge';
import { EmptyLandscapeScene } from './three/EmptyLandscapeScene';
import { WarehouseComplexScene } from './three/warehouses/WarehouseComplexScene';
import { getWarehouseSceneDefinition } from './three/warehouses/warehouseComplexRegistry';
import {
  KonaweViewport,
  type CameraFlyRequest,
  type CameraTelemetry,
  type LayerVisibility,
  type MeasurePoint,
  type SharedCameraView,
} from './three/KonaweViewport';
import {
  computeLeafletFullMatrix,
  computeLeafletMetricsFromOrigin,
  computeLeafletRouteBetweenLandmarks,
  type LandmarkPairMetric,
  type LeafletRoutePathResult,
  type LeafletTravelMode,
} from './utils/leafletRoadRouting';
import {
  downloadLandmarksJson,
  downloadLandmarksTxt,
  fetchServerLandmarksDefault,
  getLocalSnapshotUpdatedAt,
  LANDMARK_LOCKED_KEY,
  LANDMARK_POSITIONS_KEY,
  loadSavedLandmarkPositions,
  loadSavedLockedLabels,
  parseLandmarksFileText,
  persistLiveLandmarkState,
  saveLandmarksAsDefault,
  type LandmarkPositionMap,
} from './utils/landmarkStorage';

const WAREHOUSE_TRANSITION_LABELS = new Set([
  'JR PERKASA',
  'SRG PEMDA KONAWE',
  'GD MATAIWOI',
  'CV. SINAR PERMAI',
  'GD MOWANGGU TOROALA',
  'GD TUOY',
]);

const CARDINAL_DIRS = ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'] as const;

function getCardinalLabel(headingDeg: number): string {
  const norm = ((headingDeg % 360) + 360) % 360;
  return CARDINAL_DIRS[Math.round(norm / 45) % 8];
}

export default function App() {
  const internal = /^\/(login|dashboard)(\/|$)/.test(window.location.pathname);
  return internal
    ? <StaffLogin>{session => <MapExplorer session={session} />}</StaffLogin>
    : <MapExplorer />;
}

function MapExplorer({ session }: { session?: Session }) {
  const landing = !session;
  const canManage = session?.role === 'admin';
  useEffect(() => {
    document.title = landing ? 'Peta 3D · BULOG KC Unaaha' : 'Dashboard BULOG KC Unaaha';
  }, [landing]);
  const [viewMode, setViewMode] = useState<AppViewMode>('3d');
  const [basemapId, setBasemapId] = useState<LeafletBasemapId>('osm');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Keep the map covered until the selected warehouse has rendered.
  const [activeScene, setActiveScene] = useState<'map' | 'warehouse-terrain'>('map');
  const [activeWarehouseLandmark, setActiveWarehouseLandmark] =
    useState<KonaweBuildingLandmark | null>(null);
  const activeWarehouseDefinition = useMemo(
    () =>
      activeWarehouseLandmark ? getWarehouseSceneDefinition(activeWarehouseLandmark) : null,
    [activeWarehouseLandmark]
  );
  const [cloudTransitionActive, setCloudTransitionActive] = useState(false);
  const [cloudTransitionKey, setCloudTransitionKey] = useState(0);
  const pendingSceneTargetRef = useRef<{
    scene: 'map' | 'warehouse-terrain';
    warehouse: KonaweBuildingLandmark | null;
  } | null>(null);
  const pendingZoomWarehouseRef = useRef<{
    flyId: number;
    warehouse: KonaweBuildingLandmark;
  } | null>(null);
  const pendingZoomMillRef = useRef<{
    flyId: number;
    label: string;
  } | null>(null);
  const [activeMillLabel, setActiveMillLabel] = useState<string | null>(null);
  const postZoomTimerRef = useRef<number | null>(null);

  const [layers, setLayers] = useState<LayerVisibility>({
    pois: true,
    landmarks: true,
    labels: true,
  });

  // Draggable & individually lockable landmark positions (persisted locally + server default)
  const [landmarkPositions, setLandmarkPositions] = useState<LandmarkPositionMap>(loadSavedLandmarkPositions);
  const [lockedLandmarkLabels, setLockedLandmarkLabels] = useState<string[]>(loadSavedLockedLabels);
  const [showLockPanel, setShowLockPanel] = useState(false);
  const [savingDefault, setSavingDefault] = useState(false);
  const [saveStatusMessage, setSaveStatusMessage] = useState<string | null>(null);
  const saveStatusTimerRef = useRef<number | null>(null);

  const landmarks = useMemo(
    () =>
      KONAWE_LANDMARKS.map((lm) => {
        const override = landmarkPositions[lm.label];
        return override ? { ...lm, lat: override.lat, lon: override.lon } : lm;
      }),
    [landmarkPositions]
  );

  // Shared camera state persisted seamlessly across 3D <-> 2D mode switches
  const sharedViewRef = useRef<SharedCameraView>({
    lat: GOOGLE_EARTH_SOURCE.centerLat,
    lon: GOOGLE_EARTH_SOURCE.centerLon,
    distanceKm: Number((GOOGLE_EARTH_SOURCE.cameraDistanceM / 1000).toFixed(1)),
    headingDeg: GOOGLE_EARTH_SOURCE.headingDeg,
    pitchDeg: 34,
    fovDeg: GOOGLE_EARTH_SOURCE.fovDeg,
  });

  const [flyRequest, setFlyRequest] = useState<CameraFlyRequest | null>(null);
  const [selectedPoi, setSelectedPoi] = useState<GeoPoi | null>(null);
  const [headingDeg, setHeadingDeg] = useState(Math.round(GOOGLE_EARTH_SOURCE.headingDeg));

  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<MeasurePoint[]>([]);

  // Leaflet road-network shortest-path routing state
  const [showDistancePanel, setShowDistancePanel] = useState(false);
  const [routeOriginLabel, setRouteOriginLabel] = useState<string | null>(null);
  const [routeDestinationLabel, setRouteDestinationLabel] = useState<string | null>(null);
  const [routeTravelMode, setRouteTravelMode] = useState<LeafletTravelMode>('DRIVING');
  const [fullMatrixLoading, setFullMatrixLoading] = useState(false);
  const [fullMatrixVersion, setFullMatrixVersion] = useState(0);

  const routeMetricsFromOrigin = useMemo<Record<string, LandmarkPairMetric>>(() => {
    if (!showDistancePanel && !routeDestinationLabel) return {};
    const orig = landmarks.find((l) => l.label === routeOriginLabel) ?? null;
    if (!orig) return {};
    return computeLeafletMetricsFromOrigin(orig, landmarks, routeTravelMode);
  }, [showDistancePanel, landmarks, routeOriginLabel, routeDestinationLabel, routeTravelMode]);

  const activeLeafletRoutePath = useMemo<LeafletRoutePathResult | null>(() => {
    if (!routeOriginLabel || !routeDestinationLabel) return null;
    const orig = landmarks.find((l) => l.label === routeOriginLabel) ?? null;
    const dest = landmarks.find((l) => l.label === routeDestinationLabel) ?? null;
    if (!orig || !dest || orig.label === dest.label) return null;
    return computeLeafletRouteBetweenLandmarks(orig, dest, routeTravelMode);
  }, [landmarks, routeOriginLabel, routeDestinationLabel, routeTravelMode]);

  const showTemporaryStatus = useCallback((msg: string) => {
    setSaveStatusMessage(msg);
    if (saveStatusTimerRef.current !== null) {
      window.clearTimeout(saveStatusTimerRef.current);
    }
    saveStatusTimerRef.current = window.setTimeout(() => {
      setSaveStatusMessage(null);
      saveStatusTimerRef.current = null;
    }, 3800);
  }, []);

  useEffect(() => {
    return () => {
      if (saveStatusTimerRef.current !== null) {
        window.clearTimeout(saveStatusTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchServerLandmarksDefault().then((serverSnap) => {
      if (!active || !serverSnap) return;
      const hasLocalOverrides =
        localStorage.getItem(LANDMARK_POSITIONS_KEY) !== null ||
        localStorage.getItem(LANDMARK_LOCKED_KEY) !== null;
      const localUpdatedAt = getLocalSnapshotUpdatedAt();
      if (!canManage || !hasLocalOverrides || serverSnap.updatedAt > localUpdatedAt) {
        const nextPos: LandmarkPositionMap = {};
        for (const lm of serverSnap.landmarks) {
          nextPos[lm.label] = { lat: lm.lat, lon: lm.lon };
        }
        setLandmarkPositions(nextPos);
        setLockedLandmarkLabels(serverSnap.lockedLabels);
        if (canManage) persistLiveLandmarkState(nextPos, serverSnap.lockedLabels);
      }
    });
    return () => {
      active = false;
    };
  }, [canManage]);

  useEffect(() => {
    if (canManage) persistLiveLandmarkState(landmarkPositions, lockedLandmarkLabels);
  }, [canManage, landmarkPositions, lockedLandmarkLabels]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleLayer = useCallback((key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  useEffect(() => {
    return () => {
      if (postZoomTimerRef.current !== null) {
        window.clearTimeout(postZoomTimerRef.current);
      }
    };
  }, []);

  const handleFlyTo = useCallback((req: SharedCameraView, overview = false): number => {
    const id = Date.now() + Math.random();
    sharedViewRef.current = { ...req };
    setFlyRequest({ ...req, id, overview });
    return id;
  }, []);

  const handleAddMeasurePoint = useCallback((pt: Omit<MeasurePoint, 'id'>) => {
    setMeasurePoints((prev) => [...prev, { ...pt, id: `${Date.now()}-${prev.length}` }]);
  }, []);

  const triggerCloudSceneSwitch = useCallback(
    (scene: 'map' | 'warehouse-terrain', warehouse: KonaweBuildingLandmark | null) => {
      if (cloudTransitionActive) return;
      pendingSceneTargetRef.current = { scene, warehouse };
      setCloudTransitionKey((k) => k + 1);
      setCloudTransitionActive(true);
    },
    [cloudTransitionActive]
  );

  const waitingForWarehouse = useRef<(() => void) | null>(null);
  const handleWarehouseReady = useCallback(() => {
    waitingForWarehouse.current?.();
    waitingForWarehouse.current = null;
  }, []);

  const handleCloudFullyCovered = useCallback(async () => {
    const target = pendingSceneTargetRef.current;
    if (!target) return;
    setActiveScene(target.scene);
    setActiveWarehouseLandmark(target.warehouse);
    if (target.scene === 'warehouse-terrain' && target.warehouse && getWarehouseSceneDefinition(target.warehouse)) {
      await new Promise<void>(resolve => { waitingForWarehouse.current = resolve; });
    }
  }, []);

  const handleCloudComplete = useCallback(() => {
    waitingForWarehouse.current = null;
    setCloudTransitionActive(false);
    pendingSceneTargetRef.current = null;
  }, []);

  const handleFlyComplete = useCallback(
    (flyId: number) => {
      const pendingWarehouse = pendingZoomWarehouseRef.current;
      if (pendingWarehouse && pendingWarehouse.flyId === flyId) {
        pendingZoomWarehouseRef.current = null;
        if (postZoomTimerRef.current !== null) {
          window.clearTimeout(postZoomTimerRef.current);
        }
        postZoomTimerRef.current = window.setTimeout(() => {
          postZoomTimerRef.current = null;
          triggerCloudSceneSwitch('warehouse-terrain', pendingWarehouse.warehouse);
        }, 220);
        return;
      }

      const pendingMill = pendingZoomMillRef.current;
      if (pendingMill && pendingMill.flyId === flyId) {
        pendingZoomMillRef.current = null;
        if (postZoomTimerRef.current !== null) {
          window.clearTimeout(postZoomTimerRef.current);
        }
        postZoomTimerRef.current = window.setTimeout(() => {
          postZoomTimerRef.current = null;
          setShowDistancePanel(false);
          setShowLockPanel(false);
          setActiveMillLabel(pendingMill.label);
        }, 140);
      }
    },
    [triggerCloudSceneSwitch]
  );

  const handleFocusPairOnMap = useCallback(
    (origLabel: string, destLabel: string) => {
      const a = landmarks.find((l) => l.label === origLabel);
      const b = landmarks.find((l) => l.label === destLabel);
      if (!a || !b) return;
      const midLat = (a.lat + b.lat) / 2;
      const midLon = (a.lon + b.lon) / 2;
      const dLat = Math.abs(a.lat - b.lat);
      const dLon = Math.abs(a.lon - b.lon);
      const spanKm = Math.max(8, Math.hypot(dLat * 111, dLon * 111) * 2.1);
      handleFlyTo({
        lat: midLat,
        lon: midLon,
        distanceKm: Math.min(75, Number(spanKm.toFixed(1))),
        headingDeg: sharedViewRef.current.headingDeg,
        pitchDeg: sharedViewRef.current.pitchDeg,
        fovDeg: sharedViewRef.current.fovDeg,
      });
    },
    [landmarks, handleFlyTo]
  );

  const handleSelectPoi = useCallback(
    (poi: GeoPoi | null) => {
      if (cloudTransitionActive) return;
      if (postZoomTimerRef.current !== null) {
        window.clearTimeout(postZoomTimerRef.current);
        postZoomTimerRef.current = null;
      }
      pendingZoomWarehouseRef.current = null;
      pendingZoomMillRef.current = null;
      setActiveMillLabel(null);
      setSelectedPoi(poi);

      if (poi && poi.kind.startsWith('building-')) {
        if (showDistancePanel) {
          if (!routeOriginLabel || (routeOriginLabel && routeDestinationLabel)) {
            setRouteOriginLabel(poi.label);
            setRouteDestinationLabel(null);
          } else if (poi.label !== routeOriginLabel) {
            setRouteDestinationLabel(poi.label);
            handleFocusPairOnMap(routeOriginLabel, poi.label);
          }
          return;
        }

        const isWarehouse =
          poi.kind === 'building-warehouse' ||
          poi.kind === 'building-bulog' ||
          WAREHOUSE_TRANSITION_LABELS.has(poi.label);
        const flyId = handleFlyTo({
          lat: poi.lat,
          lon: poi.lon,
          distanceKm: isWarehouse ? 0.09 : 0.12,
          headingDeg: sharedViewRef.current.headingDeg,
          pitchDeg: Math.max(28, Math.min(48, sharedViewRef.current.pitchDeg)),
          fovDeg: sharedViewRef.current.fovDeg,
        });

        if (isWarehouse) {
          const matchedLm = landmarks.find((l) => l.label === poi.label) ?? null;
          if (matchedLm) {
            pendingZoomWarehouseRef.current = { flyId, warehouse: matchedLm };
          }
        } else if (poi.kind === 'building-mill') {
          pendingZoomMillRef.current = { flyId, label: poi.label };
        }
      }
    },
    [
      cloudTransitionActive,
      handleFlyTo,
      handleFocusPairOnMap,
      landmarks,
      routeDestinationLabel,
      routeOriginLabel,
      showDistancePanel,
    ]
  );

  const handleChangeRouteOrigin = useCallback(
    (label: string) => {
      setRouteOriginLabel(label);
      setRouteDestinationLabel((prev) => {
        const nextDest = prev === label ? null : prev;
        if (nextDest) {
          handleFocusPairOnMap(label, nextDest);
        }
        return nextDest;
      });
      const lm = landmarks.find((l) => l.label === label);
      if (lm) {
        setSelectedPoi(landmarkToGeoPoi(lm));
      }
    },
    [landmarks, handleFocusPairOnMap]
  );

  const handleSelectRouteDestination = useCallback(
    (destLabel: string | null) => {
      setRouteDestinationLabel(destLabel);
      if (destLabel && routeOriginLabel && destLabel !== routeOriginLabel) {
        handleFocusPairOnMap(routeOriginLabel, destLabel);
      }
    },
    [routeOriginLabel, handleFocusPairOnMap]
  );

  const handleSwapRouteEndpoints = useCallback(() => {
    if (!routeOriginLabel || !routeDestinationLabel) return;
    const prevOrig = routeOriginLabel;
    const prevDest = routeDestinationLabel;
    setRouteOriginLabel(prevDest);
    setRouteDestinationLabel(prevOrig);
  }, [routeOriginLabel, routeDestinationLabel]);

  const handleComputeFullMatrix = useCallback(() => {
    setFullMatrixLoading(true);
    window.setTimeout(() => {
      computeLeafletFullMatrix(landmarks, routeTravelMode);
      setFullMatrixVersion((v) => v + 1);
      setFullMatrixLoading(false);
    }, 0);
  }, [landmarks, routeTravelMode]);

  const handleToggleDistancePanel = useCallback(() => {
    setShowDistancePanel((prev) => {
      const next = !prev;
      if (next) {
        setShowLockPanel(false);
        setActiveMillLabel(null);
        setRouteOriginLabel((curr) => curr ?? landmarks[0]?.label ?? null);
      }
      return next;
    });
  }, [landmarks]);

  const handleToggleLockPanel = useCallback(() => {
    setShowLockPanel((prev) => {
      const next = !prev;
      if (next) {
        setShowDistancePanel(false);
        setRouteDestinationLabel(null);
        setActiveMillLabel(null);
      }
      return next;
    });
  }, []);

  const handleSaveLandmarksDefault = useCallback(
    async (
      nextLandmarks: KonaweBuildingLandmark[] = landmarks,
      nextLockedLabels: string[] = lockedLandmarkLabels,
      customMessage?: string
    ) => {
      setSavingDefault(true);
      const res = await saveLandmarksAsDefault(nextLandmarks, nextLockedLabels);
      setSavingDefault(false);
      if (res.ok) {
        showTemporaryStatus(
          customMessage ??
            (res.savedToServer
              ? 'Posisi & kunci landmark tersimpan sebagai default permanen (JSON/TXT).'
              : 'Posisi & kunci landmark tersimpan sebagai default di browser.')
        );
      }
    },
    [landmarks, lockedLandmarkLabels, showTemporaryStatus]
  );

  const handleMoveLandmark = useCallback(
    (label: string, lat: number, lon: number) => {
      if (lockedLandmarkLabels.includes(label)) return;
      setLandmarkPositions((prev) => ({
        ...prev,
        [label]: { lat, lon },
      }));
      const base = KONAWE_LANDMARKS.find((l) => l.label === label);
      if (base) {
        setSelectedPoi(landmarkToGeoPoi({ ...base, lat, lon }));
      }
    },
    [lockedLandmarkLabels]
  );

  const handleToggleLockLandmark = useCallback(
    (label: string) => {
      const currentlyLocked = lockedLandmarkLabels.includes(label);
      const nextLocked = currentlyLocked
        ? lockedLandmarkLabels.filter((l) => l !== label)
        : [...lockedLandmarkLabels, label];
      setLockedLandmarkLabels(nextLocked);
      if (!currentlyLocked) {
        void handleSaveLandmarksDefault(
          landmarks,
          nextLocked,
          `Titik "${label}" dikunci & disimpan sebagai posisi default.`
        );
      } else {
        showTemporaryStatus(`Kunci titik "${label}" dibuka — titik kini bisa digeser.`);
      }
    },
    [lockedLandmarkLabels, landmarks, handleSaveLandmarksDefault, showTemporaryStatus]
  );

  const handleLockAllLandmarks = useCallback(() => {
    const allLabels = landmarks.map((l) => l.label);
    setLockedLandmarkLabels(allLabels);
    void handleSaveLandmarksDefault(
      landmarks,
      allLabels,
      `Semua ${allLabels.length} landmark dikunci & disimpan sebagai default.`
    );
  }, [landmarks, handleSaveLandmarksDefault]);

  const handleUnlockAllLandmarks = useCallback(() => {
    setLockedLandmarkLabels([]);
    showTemporaryStatus('Semua kunci landmark dibuka.');
  }, [showTemporaryStatus]);

  const handleDownloadJson = useCallback(() => {
    downloadLandmarksJson(landmarks, lockedLandmarkLabels);
    showTemporaryStatus('File JSON posisi landmark berhasil diunduh.');
  }, [landmarks, lockedLandmarkLabels, showTemporaryStatus]);

  const handleDownloadTxt = useCallback(() => {
    downloadLandmarksTxt(landmarks, lockedLandmarkLabels);
    showTemporaryStatus('File TXT posisi landmark berhasil diunduh.');
  }, [landmarks, lockedLandmarkLabels, showTemporaryStatus]);

  const handleImportLandmarksFile = useCallback(
    (content: string) => {
      try {
        const parsed = parseLandmarksFileText(content, KONAWE_LANDMARKS);
        const nextPositions = { ...landmarkPositions, ...parsed.positions };
        const nextLandmarks = KONAWE_LANDMARKS.map((lm) => {
          const override = nextPositions[lm.label];
          return override ? { ...lm, lat: override.lat, lon: override.lon } : lm;
        });
        setLandmarkPositions(nextPositions);
        setLockedLandmarkLabels(parsed.lockedLabels);
        void handleSaveLandmarksDefault(
          nextLandmarks,
          parsed.lockedLabels,
          `${parsed.matchedCount} posisi landmark dimuat dari file & dijadikan default.`
        );
      } catch (err) {
        showTemporaryStatus(err instanceof Error ? err.message : 'Gagal membaca file posisi landmark.');
      }
    },
    [landmarkPositions, handleSaveLandmarksDefault, showTemporaryStatus]
  );

  const handleFocusLandmarkFromPanel = useCallback(
    (lm: KonaweBuildingLandmark, overview = false) => {
      if (overview) {
        pendingZoomWarehouseRef.current = null;
        pendingZoomMillRef.current = null;
        if (postZoomTimerRef.current !== null) window.clearTimeout(postZoomTimerRef.current);
      }
      setSelectedPoi(landmarkToGeoPoi(lm));
      handleFlyTo({
        lat: lm.lat,
        lon: lm.lon,
        distanceKm: 0.12,
        headingDeg: sharedViewRef.current.headingDeg,
        pitchDeg: Math.max(28, Math.min(48, sharedViewRef.current.pitchDeg)),
        fovDeg: sharedViewRef.current.fovDeg,
      }, overview);
    },
    [handleFlyTo]
  );

  const handleCameraUpdate = useCallback((telemetry: CameraTelemetry) => {
    setHeadingDeg(telemetry.headingDeg);
    sharedViewRef.current = {
      lat: telemetry.centerLat,
      lon: telemetry.centerLon,
      distanceKm: telemetry.distanceKm,
      headingDeg: Number.isFinite(telemetry.headingDeg)
        ? telemetry.headingDeg
        : sharedViewRef.current.headingDeg,
      pitchDeg: telemetry.pitchDeg > 2 ? telemetry.pitchDeg : sharedViewRef.current.pitchDeg,
      fovDeg: sharedViewRef.current.fovDeg,
    };
  }, []);

  const handleChangeViewMode = useCallback((nextMode: AppViewMode) => {
    pendingZoomMillRef.current = null;
    pendingZoomWarehouseRef.current = null;
    setFlyRequest(null);
    setViewMode(nextMode);
  }, []);

  const activeBoundaryVertexCount = KONAWE_BOUNDARY_POLYGONS.reduce((acc, r) => acc + r.length, 0);

  const selectedBuildingLandmark = useMemo(
    () => (selectedPoi ? landmarks.find((l) => l.label === selectedPoi.label) ?? null : null),
    [landmarks, selectedPoi]
  );

  const activeMillLandmark = useMemo(
    () =>
      activeMillLabel
        ? landmarks.find((l) => l.label === activeMillLabel && l.buildingType === 'mill') ?? null
        : null,
    [landmarks, activeMillLabel]
  );

  const mapContent = (
    <main className="relative h-full w-full overflow-hidden bg-[#cbeafe]">
      {/* Synchronized Interactive Cartoon Map Stage (3D View or Leaflet 2D) */}
      {viewMode === '3d' ? (
        <KonaweViewport
          basemapId={basemapId}
          boundaryPolygons={KONAWE_BOUNDARY_POLYGONS}
          layers={layers}
          initialView={sharedViewRef.current}
          flyRequest={flyRequest}
          measureMode={measureMode}
          measurePoints={measurePoints}
          landmarks={landmarks}
          landmarksLocked={!canManage}
          lockedLandmarkLabels={lockedLandmarkLabels}
          customPolygons={[]}
          selectedPoi={selectedPoi}
          googleOriginLabel={routeOriginLabel}
          googleDestinationLabel={routeDestinationLabel}
          googleMetricsFromOrigin={routeMetricsFromOrigin}
          activeGoogleRoutePath={activeLeafletRoutePath}
          onSelectPoi={handleSelectPoi}
          onAddMeasurePoint={handleAddMeasurePoint}
          onMoveLandmark={handleMoveLandmark}
          onCameraUpdate={handleCameraUpdate}
          onFlyComplete={handleFlyComplete}
        />
      ) : (
        <LeafletMapView
          basemapId={basemapId}
          boundaryPolygons={KONAWE_BOUNDARY_POLYGONS}
          layers={layers}
          initialView={sharedViewRef.current}
          flyRequest={flyRequest}
          measureMode={measureMode}
          measurePoints={measurePoints}
          landmarks={landmarks}
          landmarksLocked={!canManage}
          lockedLandmarkLabels={lockedLandmarkLabels}
          customPolygons={[]}
          selectedPoi={selectedPoi}
          googleOriginLabel={routeOriginLabel}
          googleDestinationLabel={routeDestinationLabel}
          googleMetricsFromOrigin={routeMetricsFromOrigin}
          activeGoogleRoutePath={activeLeafletRoutePath}
          onSelectPoi={handleSelectPoi}
          onAddMeasurePoint={handleAddMeasurePoint}
          onMoveLandmark={handleMoveLandmark}
          onCameraUpdate={handleCameraUpdate}
          onFlyComplete={handleFlyComplete}
        />
      )}

      {/* Top-Left Compass Rose synchronized with 3D View camera heading */}
      <div className="pointer-events-none fixed top-4 left-4 z-[500]">
        <button
          type="button"
          onClick={() =>
            handleFlyTo({
              ...sharedViewRef.current,
              headingDeg: 0,
            })
          }
          title={
            viewMode === '3d'
              ? `Arah pandangan 3D: ${headingDeg}° (${getCardinalLabel(
                  headingDeg
                )}). Klik untuk hadap Utara (0°)`
              : 'Peta 2D menghadap Utara (0°)'
          }
          aria-label={`Kompas arah mata angin ${headingDeg} derajat ${getCardinalLabel(
            headingDeg
          )}`}
          className="pointer-events-auto group flex flex-col items-center gap-1 rounded-2xl border-2 border-slate-900 bg-[#fffdf7] px-2.5 py-2 shadow-[4px_4px_0_#0f172a] hover:bg-amber-50 active:translate-x-[1px] active:translate-y-[1px] active:shadow-[2px_2px_0_#0f172a] transition-colors"
        >
          {/* Fixed top camera-look indicator triangle */}
          <span
            aria-hidden="true"
            className="h-0 w-0 border-x-[5px] border-x-transparent border-t-[7px] border-t-amber-500"
          />

          {/* Rotating compass dial aligned with 3D camera heading */}
          <div className="relative h-[74px] w-[74px]">
            <svg
              viewBox="0 0 100 100"
              className="h-full w-full select-none"
              style={{ transform: `rotate(${-headingDeg}deg)` }}
            >
              <circle
                cx="50"
                cy="50"
                r="45"
                fill="#fefce8"
                stroke="#0f172a"
                strokeWidth="4"
              />
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />

              {/* Degree ticks every 45° */}
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
                const isMajor = deg % 90 === 0;
                return (
                  <line
                    key={deg}
                    x1="50"
                    y1={isMajor ? 7 : 9}
                    x2="50"
                    y2={isMajor ? 14 : 13}
                    stroke={deg === 0 ? '#e11d48' : '#0f172a'}
                    strokeWidth={isMajor ? '2.5' : '1.5'}
                    strokeLinecap="round"
                    transform={`rotate(${deg}, 50, 50)`}
                  />
                );
              })}

              {/* 4-point compass star */}
              <polygon
                points="50,27 55.5,50 44.5,50"
                fill="#e11d48"
                stroke="#0f172a"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <polygon
                points="50,73 55.5,50 44.5,50"
                fill="#334155"
                stroke="#0f172a"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <polygon
                points="73,50 50,44.5 50,55.5"
                fill="#e2e8f0"
                stroke="#0f172a"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <polygon
                points="27,50 50,44.5 50,55.5"
                fill="#e2e8f0"
                stroke="#0f172a"
                strokeWidth="2"
                strokeLinejoin="round"
              />

              {/* Center pivot pin */}
              <circle
                cx="50"
                cy="50"
                r="5"
                fill="#f59e0b"
                stroke="#0f172a"
                strokeWidth="2.2"
              />

              {/* Upright cardinal letters orbiting with dial */}
              <text
                x="50"
                y="20"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#be123c"
                fontSize="12"
                fontWeight="900"
                transform={`rotate(${headingDeg}, 50, 20)`}
              >
                U
              </text>
              <text
                x="80"
                y="50"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#0f172a"
                fontSize="11.5"
                fontWeight="800"
                transform={`rotate(${headingDeg}, 80, 50)`}
              >
                T
              </text>
              <text
                x="50"
                y="80"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#0f172a"
                fontSize="11.5"
                fontWeight="800"
                transform={`rotate(${headingDeg}, 50, 80)`}
              >
                S
              </text>
              <text
                x="20"
                y="50"
                textAnchor="middle"
                dominantBaseline="central"
                fill="#0f172a"
                fontSize="11.5"
                fontWeight="800"
                transform={`rotate(${headingDeg}, 20, 50)`}
              >
                B
              </text>
            </svg>
          </div>

          <div className="font-mono-tabular rounded-lg border border-slate-900 bg-amber-200 px-2 py-0.5 text-[11px] font-extrabold text-slate-950">
            {headingDeg}° {getCardinalLabel(headingDeg)}
          </div>
        </button>
      </div>

      {/* Leaflet Road-Network Shortest Route Drawer */}
      <LandmarkDistancePanel
        open={showDistancePanel}
        onClose={() => setShowDistancePanel(false)}
        landmarks={landmarks}
        originLabel={routeOriginLabel}
        destinationLabel={routeDestinationLabel}
        travelMode={routeTravelMode}
        onChangeOrigin={handleChangeRouteOrigin}
        onSelectDestination={handleSelectRouteDestination}
        onSwapEndpoints={handleSwapRouteEndpoints}
        onChangeTravelMode={setRouteTravelMode}
        metricsFromOrigin={routeMetricsFromOrigin}
        activeRoutePath={activeLeafletRoutePath}
        fullMatrixLoading={fullMatrixLoading}
        fullMatrixVersion={fullMatrixVersion}
        onComputeFullMatrix={handleComputeFullMatrix}
        onFocusPairOnMap={handleFocusPairOnMap}
      />

      {/* Brief confirmation toast when saving/locking from quick bar while drawer is closed */}
      {saveStatusMessage && !showLockPanel && (
        <div className="pointer-events-none fixed top-4 right-4 z-[540] max-w-sm rounded-xl border-2 border-slate-900 bg-emerald-200 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-[3px_3px_0_#0f172a]">
          {saveStatusMessage}
        </div>
      )}

      {/* Landmark Per-Point Lock & JSON/TXT Default Position Drawer */}
      {canManage && <LandmarkLockPanel
        open={showLockPanel}
        onClose={() => setShowLockPanel(false)}
        landmarks={landmarks}
        lockedLabels={lockedLandmarkLabels}
        selectedLandmarkLabel={selectedBuildingLandmark?.label ?? null}
        savingDefault={savingDefault}
        saveStatusMessage={saveStatusMessage}
        onToggleLockLandmark={handleToggleLockLandmark}
        onLockAll={handleLockAllLandmarks}
        onUnlockAll={handleUnlockAllLandmarks}
        onSaveDefault={() => void handleSaveLandmarksDefault()}
        onDownloadJson={handleDownloadJson}
        onDownloadTxt={handleDownloadTxt}
        onImportFile={handleImportLandmarksFile}
        onFocusLandmark={handleFocusLandmarkFromPanel}
      />}

      {/* Right-side Rice Mill Info Dialog (opens after zoom-in finishes) */}
      {!showDistancePanel && !showLockPanel && (
        <MillInfoDialog
          landmark={activeMillLandmark}
          isLocked={
            !canManage || (!!activeMillLandmark && lockedLandmarkLabels.includes(activeMillLandmark.label))
          }
          onClose={() => setActiveMillLabel(null)}
          onFocusLocation={handleFocusLandmarkFromPanel}
          onToggleLock={!canManage ? undefined : handleToggleLockLandmark}
          canOpenReports={!landing && !!session && session.role !== 'gudang'}
        />
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
        basemapId={basemapId}
        onChangeBasemap={setBasemapId}
        activeBoundaryVertexCount={activeBoundaryVertexCount}
        activeBoundaryPolyCount={KONAWE_BOUNDARY_POLYGONS.length}
        layers={layers}
        onToggleLayer={handleToggleLayer}
        showDistancePanel={showDistancePanel}
        onToggleDistancePanel={handleToggleDistancePanel}
        showLockPanel={showLockPanel}
        onToggleLockPanel={!canManage ? undefined : handleToggleLockPanel}
        lockedLandmarkCount={lockedLandmarkLabels.length}
        totalLandmarkCount={landmarks.length}
        measureMode={measureMode}
        onToggleMeasureMode={() => setMeasureMode((prev) => !prev)}
        measurePoints={measurePoints}
        onClearMeasure={() => setMeasurePoints([])}
      />
    </main>
  );

  return (
    <>
      {activeScene === 'map' ? (
        landing ? mapContent :
        <DashboardLayout locations={landmarks} focus={lm => handleFocusLandmarkFromPanel(lm, true)} session={session}>
          {mapContent}
        </DashboardLayout>
      ) : activeWarehouseLandmark && activeWarehouseDefinition ? (
        <WarehouseComplexScene
          landmark={activeWarehouseLandmark}
          definition={activeWarehouseDefinition}
          onReady={handleWarehouseReady}
          onBackToMap={() => triggerCloudSceneSwitch('map', null)}
        />
      ) : (
        <EmptyLandscapeScene
          warehouseLandmark={activeWarehouseLandmark}
          onBackToMap={() => triggerCloudSceneSwitch('map', null)}
        />
      )}

      <CloudTransitionOverlay
        active={cloudTransitionActive}
        transitionKey={cloudTransitionKey}
        showCenterLogo
        onFullyCovered={handleCloudFullyCovered}
        onComplete={handleCloudComplete}
      />
    </>
  );
}
