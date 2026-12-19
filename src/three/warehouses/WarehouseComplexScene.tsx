import { createInterior } from './warehouseInterior';
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  DoorClosed,
  DoorOpen,
  Fence,
  Layers,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { KonaweBuildingLandmark } from '../../data/konaweLandmarks';
import { detectSoftwareGl } from '../cartoonEnvironment';
import type { Complex3DInstance, WarehouseSceneDefinition } from './warehouseComplexRegistry';

interface WarehouseComplexSceneProps {
  landmark: KonaweBuildingLandmark;
  definition: WarehouseSceneDefinition;
  onBackToMap: () => void;
}

// Reusable math objects outside animation loop
const _focusCamTarget = new THREE.Vector3();
const _focusLookTarget = new THREE.Vector3();

/**
 * Interactive 3D warehouse complex scene shared across registered complexes.
 * Warehouses open a cutaway view. Other buildings retain camera focus.
 */
export const WarehouseComplexScene: React.FC<WarehouseComplexSceneProps> = ({
  definition,
  onBackToMap,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<Complex3DInstance | null>(null);
  const resetCameraRef = useRef<(() => void) | null>(null);
  const focusZoneRef = useRef<((zoneId: string) => void) | null>(null);
  const nightTargetRef = useRef(0);
  const selectedZoneRef = useRef<string | null>(null);
  const hoveredZoneRef = useRef<string | null>(null);

  const interior = useRef<ReturnType<typeof createInterior> | null>(null);
  const [entering, setEntering] = useState(false);
  const [inside, setInside] = useState(false);
  const exitInterior = useRef<() => void>(() => {});

  const [ready, setReady] = useState(false);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [roofLift, setRoofLift] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);

  useEffect(() => {
    nightTargetRef.current = nightMode ? 1 : 0;
  }, [nightMode]);

  useEffect(() => {
    selectedZoneRef.current = selectedZone;
    instanceRef.current?.setHighlightedZones(hoveredZoneRef.current, selectedZone);
  }, [selectedZone]);

  useEffect(() => {
    instanceRef.current?.setDoorsOpen(doorsOpen);
  }, [doorsOpen, ready]);

  useEffect(() => {
    instanceRef.current?.setGateOpen(gateOpen);
  }, [gateOpen, ready]);

  useEffect(() => {
    instanceRef.current?.setRoofLift(roofLift ? 1 : 0);
  }, [roofLift, ready]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const isSoftwareGl = detectSoftwareGl();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const dayBgColor = new THREE.Color(0xeaf0f6);
    const nightBgColor = new THREE.Color(0x0b1629);
    const scene = new THREE.Scene();
    scene.background = dayBgColor.clone();
    scene.fog = new THREE.Fog(0xeaf0f6, 95, 230);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const defaultCamPos = new THREE.Vector3(...(definition.defaultCameraPos ?? [0, 44, 52]));
    const defaultTarget = new THREE.Vector3(...(definition.defaultTarget ?? [0, 1.2, 0]));

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 500);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(defaultTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 10;
    controls.maxDistance = 185;
    controls.panSpeed = 0.9;
    controls.rotateSpeed = 0.78;
    controls.update();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 3-point architectural daylight rig
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xf0f7ff, 0x94a3b8, 0.95);
    hemiLight.position.set(0, 80, 0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffaf0, 1.45);
    sunLight.position.set(-42, 74, 48);
    sunLight.target.position.set(0, 0, 0);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 220;
    sunLight.shadow.camera.left = -56;
    sunLight.shadow.camera.right = 56;
    sunLight.shadow.camera.top = 56;
    sunLight.shadow.camera.bottom = -56;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight, sunLight.target);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.42);
    rimLight.position.set(42, 32, -38);
    scene.add(rimLight);

    // Clean studio floor beneath the compound plinth
    const studioFloorGeo = new THREE.PlaneGeometry(460, 460);
    studioFloorGeo.rotateX(-Math.PI / 2);
    const studioFloorMat = new THREE.MeshStandardMaterial({
      color: 0xeaf0f6,
      roughness: 0.95,
      metalness: 0.0,
    });
    const studioFloor = new THREE.Mesh(studioFloorGeo, studioFloorMat);
    studioFloor.position.y = -0.84;
    studioFloor.receiveShadow = true;
    scene.add(studioFloor);

    // Build SRG Pemda 3D compound
    const instance = definition.build({ maxAnisotropy: maxAniso, isSoftwareGl });
    instanceRef.current = instance;
    scene.add(instance.group);

    // Night lighting interpolation helper
    const dayFloorColor = new THREE.Color(0xeaf0f6);
    const nightFloorColor = new THREE.Color(0x0f1d33);
    const applyNight = (factor: number) => {
      ambientLight.intensity = THREE.MathUtils.lerp(0.35, 0.12, factor);
      hemiLight.intensity = THREE.MathUtils.lerp(0.95, 0.25, factor);
      sunLight.intensity = THREE.MathUtils.lerp(1.45, 0.12, factor);
      rimLight.intensity = THREE.MathUtils.lerp(0.42, 0.3, factor);
      (scene.background as THREE.Color).copy(dayBgColor).lerp(nightBgColor, factor);
      (scene.fog as THREE.Fog).color.copy(dayBgColor).lerp(nightBgColor, factor);
      studioFloorMat.color.copy(dayFloorColor).lerp(nightFloorColor, factor);
      instance.setNightFactor(factor);
    };
    applyNight(0);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Camera transition state (damped reset / building focus)
    let transitionActive = false;
    _focusCamTarget.copy(defaultCamPos);
    _focusLookTarget.copy(defaultTarget);

    resetCameraRef.current = () => {
      _focusCamTarget.copy(defaultCamPos);
      _focusLookTarget.copy(defaultTarget);
      transitionActive = true;
    };

    focusZoneRef.current = (zoneId: string) => {
      const bound = instance.zoneBounds[zoneId];
      if (!bound) return;
      const offset = bound.cameraOffset;
      _focusLookTarget.copy(bound.center);
      _focusCamTarget.set(
        bound.center.x + offset[0],
        bound.center.y + offset[1],
        bound.center.z + offset[2],
      );
      transitionActive = true;
    };

    const onControlsStart = () => {
      transitionActive = false;
    };
    controls.addEventListener('start', onControlsStart);

    // Animation loop with software WebGL afterDraw pacing
    const clock = new THREE.Clock();
    let elapsed = 0;
    let nightFactor = 0;
    let frameId = 0;
    let pollTimerId = 0;
    let disposed = false;
    let firstFrame = true;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          pollTimerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          pollTimerId = window.setTimeout(cb, 80);
        }
      };
      pollTimerId = window.setTimeout(poll, 5);
    }

    // A separate camera leaves the user's orbit, pan and zoom intact on return.
    const approach = camera.clone();
    const look = new THREE.Vector3();
    const pickedPoint = new THREE.Vector3();
    let entry: {
      building: THREE.Object3D;
      zone: string;
      target: THREE.Vector3;
      destination: THREE.Vector3;
      progress: number;
    } | null = null;
    let cover: HTMLCanvasElement | null = null;

    function renderEntry(dt: number) {
      if (!entry) return;
      entry.progress = Math.min(1, entry.progress + dt / .85);
      const t = THREE.MathUtils.smootherstep(entry.progress, 0, 1);
      approach.position.lerpVectors(camera.position, entry.destination, t);
      approach.lookAt(look.lerpVectors(controls.target, entry.target, t));
      renderer.render(scene, approach);
      if (entry.progress < 1) return;

      // Capture the last exterior frame while the WebGL drawing buffer is valid.
      // Only the interior needs to render during the crossfade.
      const canvas = renderer.domElement;
      const snapshot = document.createElement('canvas');
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      snapshot.getContext('2d')?.drawImage(canvas, 0, 0);
      snapshot.className = 'absolute inset-0 z-10 h-full w-full pointer-events-none';
      container?.appendChild(snapshot);
      cover = snapshot;
      const room = createInterior(entry.building, entry.zone, canvas);
      interior.current = room;
      entry = null;
      renderer.render(room.scene, room.camera);
      const fade = snapshot.animate([
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(1.055)' },
      ], { duration: 480, easing: 'ease-in-out', fill: 'forwards' });
      fade.onfinish = () => {
        if (disposed || cover !== snapshot) return;
        snapshot.remove();
        cover = null;
        setEntering(false);
        setInside(true);
      };
    }

    function tick() {
      if (disposed) return;

      if (entry || interior.current) {
        const dt = clock.getDelta();
        if (entry) renderEntry(Math.min(.12, dt));
        else if (interior.current) {
          interior.current.update(dt);
          renderer.render(interior.current.scene, interior.current.camera);
        }
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
        return;
      }
      const rawDt = Math.min(0.08, Math.max(0.001, clock.getDelta()));
      elapsed += rawDt;

      const targetNight = nightTargetRef.current;
      nightFactor = THREE.MathUtils.damp(nightFactor, targetNight, 5.0, rawDt);
      if (Math.abs(targetNight - nightFactor) < 0.002) nightFactor = targetNight;
      applyNight(nightFactor);

      if (transitionActive) {
        const lambda = 6.2;
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _focusCamTarget.x,
          lambda,
          rawDt,
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _focusCamTarget.y,
          lambda,
          rawDt,
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _focusCamTarget.z,
          lambda,
          rawDt,
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _focusLookTarget.x,
          lambda,
          rawDt,
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _focusLookTarget.y,
          lambda,
          rawDt,
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          _focusLookTarget.z,
          lambda,
          rawDt,
        );

        if (
          camera.position.distanceTo(_focusCamTarget) < 0.06 &&
          controls.target.distanceTo(_focusLookTarget) < 0.06
        ) {
          camera.position.copy(_focusCamTarget);
          controls.target.copy(_focusLookTarget);
          transitionActive = false;
        }
      }

      controls.update();
      instance.update(elapsed, rawDt);
      renderer.render(scene, camera);

      if (firstFrame) {
        firstFrame = false;
        setReady(true);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    // Raycasting for per-building hover & click picking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const pointerDown = new THREE.Vector2();
    const pointerCurr = new THREE.Vector2();
    let pointerDragged = false;
    let lastHoverCheck = 0;

    const pickZoneAt = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(instance.interactiveTargets, true);
      const hit = hits.find((h) => typeof h.object.userData.zoneId === 'string');
      if (hit) pickedPoint.copy(hit.point);
      return (hit?.object.userData.zoneId as string | undefined) ?? null;
    };

    const onPointerDown = (event: PointerEvent) => {
      pointerDown.set(event.clientX, event.clientY);
      pointerDragged = false;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (entry || interior.current) return;
      pointerCurr.set(event.clientX, event.clientY);
      if (pointerDown.distanceTo(pointerCurr) > 6) {
        pointerDragged = true;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 35) return;
      lastHoverCheck = now;

      const zone = pickZoneAt(event.clientX, event.clientY);
      if (zone !== hoveredZoneRef.current) {
        hoveredZoneRef.current = zone;
        instance.setHighlightedZones(zone, selectedZoneRef.current);
        renderer.domElement.style.cursor = zone ? 'pointer' : 'grab';
      }
    };

    exitInterior.current = () => {
      if (!entry && !interior.current) return;
      entry = null;
      cover?.remove();
      cover = null;
      setEntering(false);
      interior.current?.dispose();
      interior.current = null;
      renderer.domElement.style.touchAction = 'none';
      controls.enabled = true;
      renderer.domElement.style.cursor = 'grab';
      setInside(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exitInterior.current();
    };
    window.addEventListener('keydown', onKey);

    const onPointerUp = (event: PointerEvent) => {
      if (entry || interior.current || pointerDragged || !event.isPrimary || event.button !== 0) return;
      const zone = pickZoneAt(event.clientX, event.clientY);
      const building = instance.interactiveTargets.find(target =>
        target.userData.zoneId === zone && target.userData.floorPlan);
      if (zone && building) {
        transitionActive = false;
        controls.enabled = false;
        hoveredZoneRef.current = null;
        instance.setHighlightedZones(null, selectedZoneRef.current);
        const canvas = renderer.domElement;
        canvas.style.cursor = 'grab';
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          interior.current = createInterior(building, zone, canvas);
          setInside(true);
          return;
        }
        const bounds = new THREE.Box3().setFromObject(building);
        const target = bounds.getCenter(new THREE.Vector3());
        // Follow the clicked wing rather than aiming into the yard of an L-shaped hall.
        target.lerp(pickedPoint, building.userData.floorPlan.length > 1 ? .8 : .25);
        const offset = camera.position.clone().sub(controls.target);
        const size = bounds.getSize(new THREE.Vector3());
        const distance = Math.min(offset.length() * .64, Math.max(size.x, size.z) * 1.18);
        offset.normalize();
        offset.y = Math.max(.65, offset.y);
        const destination = target.clone().add(offset.setLength(distance));
        approach.copy(camera);
        entry = { building, zone, target, destination, progress: 0 };
        setEntering(true);
        return;
      }
      setSelectedZone(zone);
      if (zone) {
        focusZoneRef.current?.(zone);
      } else {
        resetCameraRef.current?.();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      approach.aspect = camera.aspect;
      approach.updateProjectionMatrix();
      renderer.setSize(w, h);
      interior.current?.resize();
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cover?.remove();
      window.removeEventListener('keydown', onKey);
      interior.current?.dispose();
      interior.current = null;
      cancelAnimationFrame(frameId);
      window.clearTimeout(pollTimerId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      studioFloorGeo.dispose();
      studioFloorMat.dispose();
      instance.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      if (instanceRef.current === instance) instanceRef.current = null;
      resetCameraRef.current = null;
      focusZoneRef.current = null;
    };
  }, [definition]);

  const handleResetCamera = () => {
    setSelectedZone(null);
    resetCameraRef.current?.();
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#eaf0f6]">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {!ready && (
        <div className="pointer-events-none fixed inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-[#eaf0f6]">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-900 border-t-transparent" />
          <div className="rounded-xl border-2 border-slate-900 bg-[#fffdf7] px-4 py-2 text-xs font-extrabold text-slate-900 shadow-[3px_3px_0_#0f172a]">
            Menyiapkan model 3D...
          </div>
        </div>
      )}

      {entering ? null : inside && interior.current ? (
        <div className="pointer-events-none absolute inset-0 z-30 text-slate-900">
          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2">
            <button type="button" onClick={() => exitInterior.current()}
              className="pointer-events-auto flex items-center gap-2 rounded-xl border-2 border-slate-950 bg-amber-300 px-3 py-2 text-xs font-black shadow-[3px_3px_0_#0f172a] hover:bg-amber-200">
              <ArrowLeft size={16}/> Kembali ke kompleks
            </button>
            <div className="rounded-xl border-2 border-slate-950 bg-[#fffaed] px-4 py-2 shadow-[3px_3px_0_#0f172a]">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-600">{definition.landmarkLabel}</div>
              <h2 className="text-sm font-black">{interior.current.title}</h2>
              <p className="text-xs">Simulasi · {interior.current.count} stavel beras</p>
            </div>
          </div>
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
            <div className="whitespace-nowrap text-xs font-bold text-white">Geser untuk menjelajah · Cubit untuk zoom</div>
            <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border-2 border-slate-950 bg-[#fffaed] p-1.5 text-sm font-bold shadow-[3px_3px_0_#0f172a]">
              <button aria-label="Perkecil" className="size-9 rounded-xl bg-slate-200 text-xl" onClick={() => interior.current?.zoom(.8)}>−</button>
              <button className="flex items-center gap-2 whitespace-nowrap px-2" onClick={() => interior.current?.zoom(0)}><RotateCcw size={15}/>Atur ulang</button>
              <button aria-label="Perbesar" className="size-9 rounded-xl bg-amber-300 text-xl" onClick={() => interior.current?.zoom(1.25)}>+</button>
            </div>
          </div>
        </div>
      ) : <>
      {/* Top-left return navigation button only */}
      <div className="pointer-events-none fixed top-4 left-4 z-20">
        <button
          type="button"
          onClick={onBackToMap}
          className="pointer-events-auto flex items-center gap-2 rounded-xl border-2 border-slate-900 bg-[#fffdf7] px-3.5 py-2 text-xs font-extrabold text-slate-900 shadow-[3px_3px_0_#0f172a] transition-colors hover:bg-amber-200"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Peta</span>
        </button>
      </div>

      {/* Compact Collapsible Bottom Control Dock (essential controls only) */}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-30 flex w-[min(640px,95vw)] -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          className="pointer-events-auto mb-1.5 flex items-center gap-1 rounded-t-xl border-2 border-slate-900 bg-[#fffdf7] px-2.5 py-0.5 text-[10px] font-extrabold text-slate-900 shadow-[2px_2px_0_#0f172a] transition-colors hover:bg-amber-200"
        >
          {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          <span>{dockCollapsed ? 'Kontrol' : 'Tutup'}</span>
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-slate-900 bg-[#fffdf7] px-3 py-2 shadow-[4px_4px_0_#0f172a]">
            <button
              type="button"
              onClick={() => setDoorsOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors ${
                doorsOpen ? 'bg-emerald-300 hover:bg-emerald-200' : 'bg-white hover:bg-slate-100'
              }`}
            >
              {doorsOpen ? (
                <DoorOpen className="h-3.5 w-3.5" />
              ) : (
                <DoorClosed className="h-3.5 w-3.5" />
              )}
              <span>Pintu</span>
            </button>

            <button
              type="button"
              onClick={() => setGateOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors ${
                gateOpen ? 'bg-sky-300 hover:bg-sky-200' : 'bg-white hover:bg-slate-100'
              }`}
            >
              <Fence className="h-3.5 w-3.5" />
              <span>Gerbang</span>
            </button>

            <button
              type="button"
              onClick={() => setRoofLift((prev) => !prev)}
              className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors ${
                roofLift ? 'bg-amber-300 hover:bg-amber-200' : 'bg-white hover:bg-slate-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Atap</span>
            </button>

            <button
              type="button"
              onClick={() => setNightMode((prev) => !prev)}
              className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors ${
                nightMode ? 'bg-indigo-300 hover:bg-indigo-200' : 'bg-white hover:bg-slate-100'
              }`}
            >
              {nightMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{nightMode ? 'Siang' : 'Malam'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetCamera}
              className="flex items-center gap-1.5 rounded-xl border-2 border-slate-900 bg-amber-300 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors hover:bg-amber-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </div>
      </>}
    </main>
  );
};
