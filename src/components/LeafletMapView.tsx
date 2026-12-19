import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  KONAWE_POIS,
  type GeoPoi,
} from '../data/konaweGeoData';
import {
  landmarkToGeoPoi,
  type KonaweBuildingLandmark,
  type LandmarkBuildingType,
} from '../data/konaweLandmarks';
import { landmarkIcon } from './landmarkIcon';
import {
  buildLeafletInvertedMaskLatLngs,
  computePolygonsBbox,
  kmPerPxToLeafletZoom,
  LEAFLET_BASEMAPS,
  leafletZoomToKmPerPx,
  type LeafletBasemapId,
} from '../three/leafletTileBridge';
import type {
  CameraFlyRequest,
  CameraTelemetry,
  HoverTelemetry,
  LayerVisibility,
  MeasurePoint,
  SharedCameraView,
} from '../three/KonaweViewport';
import { isPointInKonawe, latLonToUtm51S } from '../utils/geoProjection';

import {
  formatRouteDistance,
  formatRouteDuration,
  type LandmarkPairMetric,
  type LeafletRoutePathResult,
} from '../utils/leafletRoadRouting';

interface LeafletMapViewProps {
  basemapId: LeafletBasemapId;
  boundaryPolygons: [number, number][][];
  layers: LayerVisibility;
  initialView: SharedCameraView;
  flyRequest: CameraFlyRequest | null;
  measureMode: boolean;
  measurePoints: MeasurePoint[];
  landmarks: KonaweBuildingLandmark[];
  landmarksLocked: boolean;
  lockedLandmarkLabels: string[];
  customPolygons: [number, number][][];
  selectedPoi: GeoPoi | null;
  googleOriginLabel?: string | null;
  googleDestinationLabel?: string | null;
  googleMetricsFromOrigin?: Record<string, LandmarkPairMetric>;
  activeGoogleRoutePath?: LeafletRoutePathResult | null;
  onHoverTelemetry?: (data: HoverTelemetry | null) => void;
  onSelectPoi: (poi: GeoPoi | null) => void;
  onAddMeasurePoint: (pt: Omit<MeasurePoint, 'id'>) => void;
  onMoveLandmark: (label: string, lat: number, lon: number) => void;
  onCameraUpdate?: (telemetry: CameraTelemetry) => void;
  onFlyComplete?: (flyId: number) => void;
}

const METERS_PER_CSS_PX = 0.0254 / 96;

function distanceKmToLeafletZoom(distanceKm: number, lat: number, viewportH: number, fovDeg: number): number {
  const visibleHeightKm = 2 * distanceKm * Math.tan((fovDeg * Math.PI) / 360);
  const kmPerPx = visibleHeightKm / Math.max(1, viewportH);
  return kmPerPxToLeafletZoom(kmPerPx, lat);
}

function compute2dBuildingPx(zoom: number): number {
  return Math.round(zoom <= 15
    ? Math.max(23, 23 + (zoom - 9) * 3.5)
    : Math.min(88, 44 + (zoom - 15) * 9));
}

function buildCartoonBuildingDivIcon(
  bType: LandmarkBuildingType,
  isSelected: boolean,
  pxSize: number
): L.DivIcon {
  return L.divIcon({
    className: 'cartoon-building-marker',
    iconSize: [pxSize, pxSize],
    iconAnchor: [pxSize / 2, pxSize * 0.86],
    html: landmarkIcon(bType, isSelected, pxSize),
  });
}

export const LeafletMapView: React.FC<LeafletMapViewProps> = ({
  basemapId,
  boundaryPolygons,
  layers,
  initialView,
  flyRequest,
  measureMode,
  measurePoints,
  landmarks,
  landmarksLocked,
  lockedLandmarkLabels,
  customPolygons,
  selectedPoi,
  googleOriginLabel = null,
  googleDestinationLabel = null,
  googleMetricsFromOrigin,
  activeGoogleRoutePath = null,
  onHoverTelemetry,
  onSelectPoi,
  onAddMeasurePoint,
  onMoveLandmark,
  onCameraUpdate,
  onFlyComplete,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const maskLayerRef = useRef<L.LayerGroup | null>(null);
  const googleRouteLayerRef = useRef<L.LayerGroup | null>(null);
  const poiLayerRef = useRef<L.LayerGroup | null>(null);
  const poiMarkersRef = useRef<Array<{ poi: GeoPoi; marker: L.CircleMarker; isSelected: boolean }>>([]);
  const landmarkLayerRef = useRef<L.LayerGroup | null>(null);
  const landmarkMarkersRef = useRef<
    Array<{
      bType: LandmarkBuildingType;
      poi: GeoPoi;
      marker: L.Marker;
      isSelected: boolean;
    }>
  >([]);
  const customPolyLayerRef = useRef<L.LayerGroup | null>(null);
  const measureLayerRef = useRef<L.LayerGroup | null>(null);
  const isInitialBoundaryRef = useRef(true);
  const [showLandmarkLabels2D, setShowLandmarkLabels2D] = useState(false);

  const propsRef = useRef({
    measureMode,
    fovDeg: initialView.fovDeg,
    landmarks,
    selectedPoi,
    layers,
    onHoverTelemetry,
    onSelectPoi,
    onAddMeasurePoint,
    onMoveLandmark,
    onCameraUpdate,
    onFlyComplete,
  });
  propsRef.current = {
    measureMode,
    fovDeg: initialView.fovDeg,
    landmarks,
    selectedPoi,
    layers,
    onHoverTelemetry,
    onSelectPoi,
    onAddMeasurePoint,
    onMoveLandmark,
    onCameraUpdate,
    onFlyComplete,
  };

  const drawGoogleRoute2D = (
    route: LeafletRoutePathResult | null,
    landmarksVisible: boolean
  ) => {
    const gGrp = googleRouteLayerRef.current;
    if (!gGrp) return;
    gGrp.clearLayers();
    if (!landmarksVisible || !route || route.pathLatLng.length < 2) return;

    const latLngs: L.LatLngExpression[] = route.pathLatLng.map((p) => [p.lat, p.lon]);
    L.polyline(latLngs, {
      color: '#1e3a8a',
      weight: 8.5,
      opacity: 0.94,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }).addTo(gGrp);
    L.polyline(latLngs, {
      color: '#38bdf8',
      weight: 5,
      opacity: 0.98,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }).addTo(gGrp);
    L.polyline(latLngs, {
      color: '#eff6ff',
      weight: 1.4,
      opacity: 0.9,
      dashArray: '6 8',
      interactive: false,
    }).addTo(gGrp);

    const midIdx = Math.floor(route.pathLatLng.length / 2);
    const mid = route.pathLatLng[midIdx];
    L.circleMarker([mid.lat, mid.lon], {
      radius: 5,
      color: '#1e3a8a',
      weight: 2,
      fillColor: '#38bdf8',
      fillOpacity: 1,
      interactive: false,
    })
      .bindTooltip(
        `Rute Leaflet · ${formatRouteDistance(route.distanceMeters)} · ${formatRouteDuration(
          route.durationMillis
        )}`,
        {
          className: 'cartoon-poi-tooltip',
          direction: 'top',
          offset: [0, -8],
          permanent: true,
        }
      )
      .addTo(gGrp);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const bbox = computePolygonsBbox(boundaryPolygons);
    const bounds = L.latLngBounds([bbox.minLat, bbox.minLon], [bbox.maxLat, bbox.maxLon]);

    const h = el.clientHeight || window.innerHeight;
    const startZoom = distanceKmToLeafletZoom(
      initialView.distanceKm,
      initialView.lat,
      h,
      initialView.fovDeg
    );

    const map = L.map(el, {
      center: [initialView.lat, initialView.lon],
      zoom: startZoom,
      minZoom: 8,
      maxZoom: 20,
      maxBounds: bounds.pad(0.18),
      maxBoundsViscosity: 0.9,
      zoomControl: false,
      attributionControl: true,
    });
    mapRef.current = map;

    L.control.zoom({ position: 'topright' }).addTo(map);
    L.control.scale({ position: 'bottomleft', metric: true, imperial: false, maxWidth: 160 }).addTo(map);

    tileGroupRef.current = L.layerGroup().addTo(map);
    const spec = LEAFLET_BASEMAPS[basemapId];
    spec.layers.forEach((lSpec) => {
      L.tileLayer(lSpec.urlTemplate, {
        attribution: spec.attribution,
        subdomains: lSpec.subdomains ?? [],
        crossOrigin: 'anonymous',
        maxNativeZoom: basemapId === 'osm' ? 19 : 18,
        maxZoom: 20,
      }).addTo(tileGroupRef.current!);
    });

    maskLayerRef.current = L.layerGroup().addTo(map);
    googleRouteLayerRef.current = L.layerGroup().addTo(map);
    customPolyLayerRef.current = L.layerGroup().addTo(map);
    measureLayerRef.current = L.layerGroup().addTo(map);
    poiLayerRef.current = L.layerGroup().addTo(map);
    landmarkLayerRef.current = L.layerGroup().addTo(map);

    const emitScale = () => {
      if (!propsRef.current.onCameraUpdate) return;
      const center = map.getCenter();
      const z = map.getZoom();
      setShowLandmarkLabels2D(z >= 13);
      const kmPerPx = leafletZoomToKmPerPx(z, center.lat);
      const metersPerPx = kmPerPx * 1000;
      const scaleRatio = Math.max(100, Math.round(metersPerPx / METERS_PER_CSS_PX));
      const viewH = el.clientHeight || window.innerHeight;
      const approxDistKm = Number(
        ((kmPerPx * viewH) / (2 * Math.tan((propsRef.current.fovDeg * Math.PI) / 360))).toFixed(1)
      );
      propsRef.current.onCameraUpdate({
        headingDeg: 0,
        distanceKm: approxDistKm,
        pitchDeg: 0,
        kmPerPx,
        scaleRatio,
        centerLat: center.lat,
        centerLon: center.lng,
        leafletZoom: z,
      });
    };

    const updatePoiMarkerSizes = () => {
      const z = map.getZoom();
      const zFactor = Math.max(0.65, Math.min(1.85, 0.65 + ((z - 9) / 7) * 1.2));
      const strokeScale = Math.max(0.8, Math.min(1.3, zFactor));
      for (const item of poiMarkersRef.current) {
        const baseR = item.poi.kind === 'capital' ? 8 : 6;
        item.marker.setRadius(Number((baseR * zFactor).toFixed(2)));
        item.marker.setStyle({
          weight: Number(((item.isSelected ? 3.5 : 2.5) * strokeScale).toFixed(2)),
        });
      }

      const bldgPx = compute2dBuildingPx(z);
      for (const lm of landmarkMarkersRef.current) {
        lm.marker.setIcon(buildCartoonBuildingDivIcon(lm.bType, lm.isSelected, bldgPx));
      }
    };

    map.on('zoom', updatePoiMarkerSizes);
    map.on('zoomend moveend', emitScale);
    emitScale();

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      if (!propsRef.current.onHoverTelemetry) return;
      const { lat, lng } = e.latlng;
      const utm = latLonToUtm51S(lat, lng);
      propsRef.current.onHoverTelemetry({
        lat,
        lon: lng,
        utmE: utm.easting,
        utmN: utm.northing,
        insideKonawe: isPointInKonawe(lng, lat),
      });
    });

    map.on('mouseout', () => {
      propsRef.current.onHoverTelemetry?.(null);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (propsRef.current.measureMode) {
        propsRef.current.onAddMeasurePoint({
          lat: e.latlng.lat,
          lon: e.latlng.lng,
        });
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update Leaflet Basemap
  useEffect(() => {
    const map = mapRef.current;
    const grp = tileGroupRef.current;
    if (!map || !grp) return;
    grp.clearLayers();
    const spec = LEAFLET_BASEMAPS[basemapId];
    spec.layers.forEach((lSpec) => {
      const tl = L.tileLayer(lSpec.urlTemplate, {
        attribution: spec.attribution,
        subdomains: lSpec.subdomains ?? [],
        crossOrigin: 'anonymous',
        maxNativeZoom: basemapId === 'osm' ? 19 : 18,
        maxZoom: 20,
      });
      tl.addTo(grp);
    });
  }, [basemapId]);

  // Update Inverted Cartoon Sky-Ocean Mask
  useEffect(() => {
    const map = mapRef.current;
    const maskGrp = maskLayerRef.current;
    if (!map || !maskGrp) return;

    maskGrp.clearLayers();

    const maskLatLngs = buildLeafletInvertedMaskLatLngs(boundaryPolygons);
    L.polygon(maskLatLngs, {
      stroke: true,
      color: '#0f172a',
      weight: 2.5,
      fillColor: '#7dd3fc',
      fillOpacity: 0.94,
      interactive: false,
    }).addTo(maskGrp);

    const bbox = computePolygonsBbox(boundaryPolygons);
    const bounds = L.latLngBounds([bbox.minLat, bbox.minLon], [bbox.maxLat, bbox.maxLon]);
    map.setMaxBounds(bounds.pad(0.18));

    if (isInitialBoundaryRef.current) {
      isInitialBoundaryRef.current = false;
    } else {
      map.fitBounds(bounds, { padding: [36, 36] });
    }
  }, [boundaryPolygons]);

  // Update Cartoon POI Markers with Zoom-Adaptive Size
  useEffect(() => {
    const map = mapRef.current;
    const poiGrp = poiLayerRef.current;
    if (!map || !poiGrp) return;
    poiGrp.clearLayers();
    poiMarkersRef.current = [];
    if (!layers.pois) return;

    const z = map.getZoom();
    const zFactor = Math.max(0.65, Math.min(1.85, 0.65 + ((z - 9) / 7) * 1.2));
    const strokeScale = Math.max(0.8, Math.min(1.3, zFactor));

    KONAWE_POIS.forEach((poi) => {
      const isSelected = selectedPoi?.label === poi.label;
      const fillColor =
        poi.kind === 'capital'
          ? '#10b981'
          : poi.kind === 'coastal' || poi.kind === 'landmark'
          ? '#f43f5e'
          : '#0ea5e9';
      const baseR = poi.kind === 'capital' ? 8 : 6;

      const marker = L.circleMarker([poi.lat, poi.lon], {
        radius: Number((baseR * zFactor).toFixed(2)),
        color: isSelected ? '#ffffff' : '#0f172a',
        weight: Number(((isSelected ? 3.5 : 2.5) * strokeScale).toFixed(2)),
        fillColor,
        fillOpacity: 1,
      });

      if (layers.labels) {
        marker.bindTooltip(poi.label, {
          className: 'cartoon-poi-tooltip',
          direction: 'top',
          offset: [0, -8],
          permanent: poi.kind === 'capital' || isSelected,
        });
      }

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        propsRef.current.onSelectPoi(poi);
      });

      marker.addTo(poiGrp);
      poiMarkersRef.current.push({ poi, marker, isSelected });
    });
  }, [layers.pois, layers.labels, selectedPoi]);

  // Update Cartoon Building Landmarks with Zoom-Adaptive Size, Tooltips & Cursor Drag
  useEffect(() => {
    const map = mapRef.current;
    const lmGrp = landmarkLayerRef.current;
    if (!map || !lmGrp) return;
    lmGrp.clearLayers();
    landmarkMarkersRef.current = [];
    if (!layers.landmarks) return;

    const z = map.getZoom();
    const bldgPx = compute2dBuildingPx(z);
    const routeFocusSet = activeGoogleRoutePath
      ? new Set([activeGoogleRoutePath.originLabel, activeGoogleRoutePath.destinationLabel])
      : null;

    landmarks.forEach((lm) => {
      if (routeFocusSet && !routeFocusSet.has(lm.label)) return;
      const poi = landmarkToGeoPoi(lm);
      const isSelected = selectedPoi?.label === lm.label;
      const isGoogleOrigin = googleOriginLabel === lm.label;
      const isGoogleDest = googleDestinationLabel === lm.label;
      const gMetric = googleMetricsFromOrigin?.[lm.label];
      const hasGoogleMetric =
        !isGoogleOrigin &&
        gMetric &&
        gMetric.condition === 'ROUTE_EXISTS' &&
        gMetric.distanceMeters != null &&
        gMetric.durationMillis != null;
      const isLocked = lockedLandmarkLabels.includes(lm.label);
      const isDraggable = !landmarksLocked && !isLocked;
      const marker = L.marker([lm.lat, lm.lon], {
        icon: buildCartoonBuildingDivIcon(lm.buildingType, isSelected || isGoogleOrigin || isGoogleDest, bldgPx),
        draggable: isDraggable,
      });

      if (layers.labels) {
        const baseTooltipLabel = isGoogleOrigin
          ? `${lm.label} · ASAL`
          : hasGoogleMetric
          ? `${lm.label} · ${formatRouteDistance(gMetric.distanceMeters)} · ${formatRouteDuration(
              gMetric.durationMillis
            )}`
          : isGoogleDest
          ? `${lm.label} · TUJUAN`
          : lm.label;
        const tooltipLabel = isLocked ? `🔒 ${baseTooltipLabel}` : baseTooltipLabel;
        marker.bindTooltip(tooltipLabel, {
          className: 'cartoon-poi-tooltip',
          direction: 'top',
          offset: [0, -Math.round(bldgPx * 0.7)],
          permanent: isSelected || isGoogleOrigin || isGoogleDest || showLandmarkLabels2D,
        });
      }

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        propsRef.current.onSelectPoi(poi);
      });

      if (isDraggable) {
        marker.on('drag', (e) => {
          if (!propsRef.current.onHoverTelemetry) return;
          const pos = (e.target as L.Marker).getLatLng();
          const utm = latLonToUtm51S(pos.lat, pos.lng);
          propsRef.current.onHoverTelemetry({
            lat: pos.lat,
            lon: pos.lng,
            utmE: utm.easting,
            utmN: utm.northing,
            insideKonawe: isPointInKonawe(pos.lng, pos.lat),
          });
        });

        marker.on('dragend', (e) => {
          const pos = (e.target as L.Marker).getLatLng();
          propsRef.current.onMoveLandmark(lm.label, pos.lat, pos.lng);
        });
      }

      marker.addTo(lmGrp);
      landmarkMarkersRef.current.push({
        bType: lm.buildingType,
        poi,
        marker,
        isSelected: isSelected || isGoogleOrigin || isGoogleDest,
      });
    });
  }, [
    landmarks,
    landmarksLocked,
    lockedLandmarkLabels,
    layers.landmarks,
    layers.labels,
    selectedPoi,
    showLandmarkLabels2D,
    googleOriginLabel,
    googleDestinationLabel,
    googleMetricsFromOrigin,
    activeGoogleRoutePath,
  ]);

  // Update Active Leaflet Origin -> Destination Route Polyline
  useEffect(() => {
    drawGoogleRoute2D(activeGoogleRoutePath ?? null, layers.landmarks);
  }, [activeGoogleRoutePath, layers.landmarks]);

  // Update Custom Polygons
  useEffect(() => {
    const grp = customPolyLayerRef.current;
    if (!grp) return;
    grp.clearLayers();
    customPolygons.forEach((ring) => {
      L.polygon(
        ring.map(([lon, lat]) => [lat, lon] as L.LatLngExpression),
        {
          color: '#0f172a',
          weight: 2.5,
          fillColor: '#38bdf8',
          fillOpacity: 0.25,
        }
      ).addTo(grp);
    });
  }, [customPolygons]);

  // Update Distance Measure Line & Pins
  useEffect(() => {
    const grp = measureLayerRef.current;
    if (!grp) return;
    grp.clearLayers();
    if (measurePoints.length === 0) return;

    const latLngs: L.LatLngExpression[] = measurePoints.map((p) => [p.lat, p.lon]);
    if (latLngs.length >= 2) {
      L.polyline(latLngs, { color: '#e11d48', weight: 4 }).addTo(grp);
    }
    measurePoints.forEach((p) => {
      L.circleMarker([p.lat, p.lon], {
        radius: 6,
        color: '#0f172a',
        weight: 2.5,
        fillColor: '#f43f5e',
        fillOpacity: 1,
      }).addTo(grp);
    });
  }, [measurePoints]);

  // Handle Camera Fly-To Requests (interactive POI jump only — NOT video animation)
  useEffect(() => {
    const map = mapRef.current;
    const el = containerRef.current;
    if (!map || !el || !flyRequest) return;
    const flyId = flyRequest.id;
    const targetZ = distanceKmToLeafletZoom(
      flyRequest.distanceKm,
      flyRequest.lat,
      el.clientHeight || window.innerHeight,
      flyRequest.fovDeg
    );

    const curCenter = map.getCenter();
    const curZ = map.getZoom();
    const alreadyAtTarget =
      Math.abs(curZ - targetZ) < 0.15 &&
      Math.abs(curCenter.lat - flyRequest.lat) < 0.00015 &&
      Math.abs(curCenter.lng - flyRequest.lon) < 0.00015;

    if (alreadyAtTarget) {
      const t = window.setTimeout(() => propsRef.current.onFlyComplete?.(flyId), 120);
      return () => window.clearTimeout(t);
    }

    let settled = false;
    const onEnd = () => {
      if (settled) return;
      settled = true;
      map.off('moveend', onEnd);
      propsRef.current.onFlyComplete?.(flyId);
    };
    map.once('moveend', onEnd);
    const destination = L.latLng(flyRequest.lat, flyRequest.lon);
    // Leaflet flyTo already follows a zoom-out / zoom-in curve.
    const duration = flyRequest.overview
      ? Math.min(3.4, 1.65 + 0.36 * Math.log1p(curCenter.distanceTo(destination) / 1000))
      : 0.85;
    map.flyTo(destination, targetZ, { duration });

    return () => {
      settled = true;
      map.off('moveend', onEnd);
    };
  }, [flyRequest]);

  return (
    <div
      ref={containerRef}
      className={`leaflet-cartoon-map h-full w-full ${measureMode ? 'cursor-crosshair' : ''}`}
    />
  );
};
