import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BookMarked,
  ChevronDown,
  ChevronUp,
  Eye,
  Lock,
  Monitor,
  PhoneCall,
  RotateCcw,
} from 'lucide-react';
import type {
  KeepsakePlacement,
  MemoryEntry,
  PersonalSite,
} from '../types.ts';
import {
  createStudioEnvironment,
  detectSoftwareWebGL,
} from '../three/materials.ts';
import {
  buildCompanionGroup,
  buildFurnitureGroup,
  buildKeepsakeGroup,
  buildRoomShell,
  buildStandaloneTelephoneGroup,
  pctToWorldX,
  pctToWorldZ,
  worldToPctX,
  worldToPctY,
  type InteractablePayload,
  type RoomAnimatedRefs,
} from '../three/models.ts';

type CameraPreset = 'overview' | 'desk' | 'computer' | 'bookshelf' | 'top';

interface ThreeDRoomViewportProps {
  site: PersonalSite;
  canEdit: boolean;
  isDecorating: boolean;
  petJustGreeted: boolean;
  petAtDesk: boolean;
  visibleKeepsakeEntries: MemoryEntry[];
  privateDrawerCount: number;
  selectedTarget: { type: 'furniture'; id: string } | { type: 'keepsake'; id: string } | null;
  onSelectDecorTarget: (
    target: { type: 'furniture'; id: string } | { type: 'keepsake'; id: string } | null
  ) => void;
  onMoveFurniturePct: (furnitureId: string, x: number, y: number) => void;
  onMoveKeepsake: (entryId: string, x: number, y: number, placement?: KeepsakePlacement) => void;
  onSelectMemory: (entry: MemoryEntry) => void;
  onOpenWriteDesk: () => void;
  onOpenWebsite: () => void;
  onOpenCompanion: () => void;
  onOpenTelephone: () => void;
  onOpenPrivateDrawer: () => void;
  onToggleLamp: () => void;
}

function getCameraGoal(
  preset: CameraPreset,
  deskPos: THREE.Vector3 | null,
  pcPos: THREE.Vector3 | null,
  shelfPos: THREE.Vector3 | null
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  switch (preset) {
    case 'desk': {
      const d = deskPos ?? new THREE.Vector3(2.4, 0, 0.7);
      return {
        pos: new THREE.Vector3(d.x - 1.3, 2.8, d.z + 2.7),
        target: new THREE.Vector3(d.x - 0.15, 0.9, d.z),
      };
    }
    case 'computer': {
      const p = pcPos ?? new THREE.Vector3(-1.8, 0, 0.6);
      return {
        pos: new THREE.Vector3(p.x + 0.85, 2.35, p.z + 2.55),
        target: new THREE.Vector3(p.x, 1.18, p.z),
      };
    }
    case 'bookshelf': {
      const s = shelfPos ?? new THREE.Vector3(-2.8, 0, -0.4);
      return {
        pos: new THREE.Vector3(s.x + 2.7, 2.8, s.z + 3.2),
        target: new THREE.Vector3(s.x, 1.35, s.z),
      };
    }
    case 'top':
      return {
        pos: new THREE.Vector3(0.4, 11.4, 3.2),
        target: new THREE.Vector3(0, 0.4, 0),
      };
    case 'overview':
    default:
      return {
        pos: new THREE.Vector3(8.1, 6.9, 8.7),
        target: new THREE.Vector3(0, 1.1, 0),
      };
  }
}

export const ThreeDRoomViewport: React.FC<ThreeDRoomViewportProps> = ({
  site,
  canEdit,
  isDecorating,
  petJustGreeted,
  petAtDesk,
  visibleKeepsakeEntries,
  privateDrawerCount,
  selectedTarget,
  onSelectDecorTarget,
  onMoveFurniturePct,
  onMoveKeepsake,
  onSelectMemory,
  onOpenWriteDesk,
  onOpenWebsite,
  onOpenCompanion,
  onOpenTelephone,
  onOpenPrivateDrawer,
  onToggleLamp,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>('overview');
  const [hoverInfo, setHoverInfo] = useState<{ label: string; x: number; y: number } | null>(null);

  // Refs for latest React callbacks & state inside Three.js event handlers without recreating WebGLRenderer
  const latestPropsRef = useRef({
    site,
    canEdit,
    isDecorating,
    selectedTarget,
    visibleKeepsakeEntries,
    onSelectDecorTarget,
    onMoveFurniturePct,
    onMoveKeepsake,
    onSelectMemory,
    onOpenWriteDesk,
    onOpenWebsite,
    onOpenCompanion,
    onOpenTelephone,
    onOpenPrivateDrawer,
    onToggleLamp,
  });
  latestPropsRef.current = {
    site,
    canEdit,
    isDecorating,
    selectedTarget,
    visibleKeepsakeEntries,
    onSelectDecorTarget,
    onMoveFurniturePct,
    onMoveKeepsake,
    onSelectMemory,
    onOpenWriteDesk,
    onOpenWebsite,
    onOpenCompanion,
    onOpenTelephone,
    onOpenPrivateDrawer,
    onToggleLamp,
  };

  const sceneHandleRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    renderer: THREE.WebGLRenderer;
    roomRoot: THREE.Group;
    interactables: THREE.Object3D[];
    floorMesh: THREE.Mesh | null;
    animRefs: RoomAnimatedRefs | null;
    deskPos: THREE.Vector3 | null;
    pcPos: THREE.Vector3 | null;
    shelfPos: THREE.Vector3 | null;
    selectionRing: THREE.Mesh;
    cameraGoal: {
      pos: THREE.Vector3;
      target: THREE.Vector3;
      onArrive?: () => void;
    } | null;
    isSoftwareGl: boolean;
    needsRender: boolean;
  } | null>(null);

  const triggerCameraGoal = (preset: CameraPreset, onArrive?: () => void) => {
    const h = sceneHandleRef.current;
    if (!h) {
      onArrive?.();
      return;
    }
    setActivePreset(preset);
    const goal = getCameraGoal(preset, h.deskPos, h.pcPos, h.shelfPos);
    h.cameraGoal = { ...goal, onArrive };
    h.needsRender = true;
  };

  // Initialize WebGLRenderer, Scene, Camera, Controls once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const isSoftwareGl = detectSoftwareWebGL(renderer);
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    const scene = new THREE.Scene();
    const envTexture = createStudioEnvironment(renderer);
    scene.environment = envTexture;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 80);
    camera.position.set(8.1, 6.9, 8.7);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.1, 0);
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.minDistance = 4.0;
    controls.maxDistance = 17.5;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2.04;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.autoRotate = false;
    controls.update();

    // Base lighting rig (key sun/moon + hemisphere fill)
    const hemiLight = new THREE.HemisphereLight(0xfef7ec, 0x8d7968, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.55);
    keyLight.position.set(7.5, 11.5, 6.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -7.2;
    keyLight.shadow.camera.right = 7.2;
    keyLight.shadow.camera.top = 7.2;
    keyLight.shadow.camera.bottom = -7.2;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd9e8f5, 0.48);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    const roomRoot = new THREE.Group();
    scene.add(roomRoot);
    roomRoot.userData.lights = { hemiLight, keyLight, rimLight };

    // Highlight ring for decorate mode
    const selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.68, 28),
      new THREE.MeshBasicMaterial({
        color: 0xc25934,
        side: THREE.DoubleSide,
      })
    );
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.visible = false;
    scene.add(selectionRing);

    const handle = {
      scene,
      camera,
      controls,
      renderer,
      roomRoot,
      interactables: [] as THREE.Object3D[],
      floorMesh: null as THREE.Mesh | null,
      animRefs: null as RoomAnimatedRefs | null,
      deskPos: null as THREE.Vector3 | null,
      pcPos: null as THREE.Vector3 | null,
      shelfPos: null as THREE.Vector3 | null,
      selectionRing,
      cameraGoal: null as {
        pos: THREE.Vector3;
        target: THREE.Vector3;
        onArrive?: () => void;
      } | null,
      isSoftwareGl,
      needsRender: true,
    };
    sceneHandleRef.current = handle;

    controls.addEventListener('start', () => {
      // Immediately cancel any scripted camera glide when user grabs the scene
      handle.cameraGoal = null;
      handle.needsRender = true;
    });
    controls.addEventListener('change', () => {
      handle.needsRender = true;
    });

    // ResizeObserver for crisp responsive fitting
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
      handle.needsRender = true;
    });
    ro.observe(container);

    // Raycasting pointer interactions (click vs orbit drag check)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastHoverCheck = 0;

    const getPointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      return {
        localX: e.clientX - rect.left,
        localY: e.clientY - rect.top,
        width: rect.width,
        height: rect.height,
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      const { localX, localY, width: cw, height: ch } = getPointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(handle.interactables, true);
      const firstHit = hits.find((hit) => hit.object.userData?.interact);
      if (firstHit) {
        const info = firstHit.object.userData.interact as InteractablePayload;
        renderer.domElement.style.cursor = 'pointer';
        setHoverInfo({
          label: info.label,
          x: Math.min(Math.max(localX, 80), cw - 80),
          y: Math.max(localY - 22, 24),
        });
      } else {
        renderer.domElement.style.cursor = latestPropsRef.current.isDecorating ? 'crosshair' : 'grab';
        setHoverInfo(null);
      }
    };

    const onPointerLeave = () => {
      setHoverInfo(null);
      renderer.domElement.style.cursor = 'grab';
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return; // User was orbiting/panning

      getPointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const props = latestPropsRef.current;

      const hits = raycaster.intersectObjects(handle.interactables, true);
      const firstHit = hits.find((hit) => hit.object.userData?.interact);

      if (props.isDecorating) {
        if (firstHit) {
          const info = firstHit.object.userData.interact as InteractablePayload;
          if (info.entryId) {
            props.onSelectDecorTarget({ type: 'keepsake', id: info.entryId });
            return;
          }
          if (info.furnitureId) {
            props.onSelectDecorTarget({ type: 'furniture', id: info.furnitureId });
            return;
          }
        }
        // If an item is already selected, clicking the floor places it there!
        if (props.selectedTarget && handle.floorMesh) {
          const floorHits = raycaster.intersectObject(handle.floorMesh, false);
          if (floorHits.length > 0) {
            const pt = floorHits[0].point;
            const nx = worldToPctX(pt.x);
            const ny = worldToPctY(pt.z);
            if (props.selectedTarget.type === 'furniture') {
              props.onMoveFurniturePct(props.selectedTarget.id, nx, ny);
            } else {
              props.onMoveKeepsake(props.selectedTarget.id, nx, ny);
            }
          }
        }
        return;
      }

      if (!firstHit) return;
      const info = firstHit.object.userData.interact as InteractablePayload;

      if (info.interactType === 'keepsake' && info.entryId) {
        const entry = props.visibleKeepsakeEntries.find((en) => en.id === info.entryId);
        if (entry) props.onSelectMemory(entry);
      } else if (info.interactType === 'diary-desk') {
        if (props.canEdit) {
          triggerCameraGoal('desk', () => props.onOpenWriteDesk());
        } else {
          triggerCameraGoal('desk');
        }
      } else if (info.interactType === 'private-drawer') {
        if (props.canEdit) {
          props.onOpenPrivateDrawer();
        }
      } else if (info.interactType === 'telephone') {
        props.onOpenTelephone();
      } else if (info.interactType === 'website') {
        triggerCameraGoal('computer', () => props.onOpenWebsite());
      } else if (info.interactType === 'companion') {
        props.onOpenCompanion();
      } else if (info.interactType === 'lamp') {
        if (props.canEdit) props.onToggleLamp();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      handle.needsRender = false;
    };
    const onContextRestored = () => {
      handle.needsRender = true;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Safe animation scheduler using afterDraw fence on software GL
    let rafId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    const gl2 = renderer.getContext() as WebGL2RenderingContext;

    function afterDraw(cb: () => void) {
      if (isSoftwareGl && typeof gl2?.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          rafId = requestAnimationFrame(cb);
          return;
        }
        gl2.flush();
        const syncObj: WebGLSync = sync;
        const check = () => {
          if (disposed) return;
          const res = gl2.clientWaitSync(syncObj, 0, 0);
          if (res === gl2.TIMEOUT_EXPIRED) {
            rafId = requestAnimationFrame(check);
          } else {
            gl2.deleteSync(syncObj);
            cb();
          }
        };
        rafId = requestAnimationFrame(check);
      } else {
        rafId = requestAnimationFrame(cb);
      }
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      // Smooth damped camera preset / zoom transition
      if (handle.cameraGoal) {
        const lambda = isSoftwareGl ? 10 : 5.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, handle.cameraGoal.pos.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, handle.cameraGoal.pos.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, handle.cameraGoal.pos.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, handle.cameraGoal.target.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, handle.cameraGoal.target.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, handle.cameraGoal.target.z, lambda, dt);

        if (camera.position.distanceTo(handle.cameraGoal.pos) < 0.08) {
          const cb = handle.cameraGoal.onArrive;
          handle.cameraGoal = null;
          cb?.();
        }
        handle.needsRender = true;
      }

      if (controls.update()) {
        handle.needsRender = true;
      }

      // Subtle living diorama animations (paused/lightweight on software GL unless needed)
      const anim = handle.animRefs;
      if (anim && !isSoftwareGl) {
        anim.petGroup.position.y = anim.petBasePos.y + Math.sin(elapsed * 2.2) * 0.025;
        anim.petHead.rotation.z = Math.sin(elapsed * 1.4) * 0.06;
        if (anim.petTail) {
          anim.petTail.rotation.z = Math.sin(elapsed * 3.8) * 0.25;
        }
        if (anim.vinylPlatter) {
          anim.vinylPlatter.rotation.y += dt * 1.4;
        }
        if (anim.hearthFlame) {
          const flicker = 0.92 + Math.sin(elapsed * 11) * 0.09 + Math.cos(elapsed * 17) * 0.06;
          anim.hearthFlame.scale.set(1, flicker, 1);
          if (anim.hearthLight) {
            anim.hearthLight.intensity = 2.0 + Math.sin(elapsed * 12) * 0.35;
          }
        }
        if (anim.rainGroup) {
          anim.rainGroup.children.forEach((drop, idx) => {
            drop.position.y -= dt * (2.6 + (idx % 3) * 0.4);
            if (drop.position.y < 1.35) {
              drop.position.y = 3.05;
            }
          });
        }
        anim.monsteraLeaves.forEach((pivot, i) => {
          pivot.rotation.z = Math.sin(elapsed * 1.2 + i) * 0.03;
        });
        handle.needsRender = true;
      }

      if (!isSoftwareGl || handle.needsRender) {
        renderer.render(scene, camera);
        handle.needsRender = false;
      }

      afterDraw(tick);
    };

    afterDraw(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTexture.dispose();
      selectionRing.geometry.dispose();
      (selectionRing.material as THREE.Material).dispose();
      renderer.dispose();
      sceneHandleRef.current = null;
    };
  }, []);

  // Rebuild 3D room contents whenever cabin/entries/lighting/pet state updates
  useEffect(() => {
    const h = sceneHandleRef.current;
    if (!h) return;

    // Dispose previous room objects cleanly
    h.roomRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            (m as THREE.MeshStandardMaterial).map?.dispose();
            (m as THREE.MeshStandardMaterial).emissiveMap?.dispose();
            m.dispose();
          });
        } else if (mesh.material) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.map?.dispose();
          mat.emissiveMap?.dispose();
          mat.dispose();
        }
      }
    });
    h.roomRoot.clear();

    const lighting = site.cabin.lighting;
    const isNight = lighting === 'night-lamp';
    const isRain = lighting === 'rainy-afternoon';

    // Seamless atmosphere + fog
    const bgColor = isNight ? 0x1a202c : isRain ? 0xd8e0e4 : 0xf4ede3;
    h.scene.background = new THREE.Color(bgColor);
    h.scene.fog = new THREE.Fog(bgColor, 18, 38);

    const lights = h.roomRoot.userData.lights as {
      hemiLight: THREE.HemisphereLight;
      keyLight: THREE.DirectionalLight;
      rimLight: THREE.DirectionalLight;
    };
    if (lights) {
      lights.hemiLight.intensity = isNight ? 0.35 : isRain ? 0.62 : 0.78;
      lights.keyLight.intensity = isNight ? 0.45 : isRain ? 0.95 : 1.65;
      lights.keyLight.color.setHex(isNight ? 0x99b3d6 : isRain ? 0xdde8ef : 0xfff0d4);
      lights.rimLight.intensity = isNight ? 0.32 : 0.5;
    }

    const anisotropy = Math.min(4, h.renderer.capabilities.getMaxAnisotropy());
    const interactables: THREE.Object3D[] = [];

    // 1. Room Architecture & Shell
    const shell = buildRoomShell(site.cabin, anisotropy, h.isSoftwareGl);
    h.roomRoot.add(shell.group);
    h.floorMesh = shell.floorMesh;

    // 2. Furniture Items
    let deskCenter: THREE.Vector3 | null = null;
    let fallbackSurfaceCenter: THREE.Vector3 | null = null;
    let pcPos: THREE.Vector3 | null = null;
    let shelfCenter: THREE.Vector3 | null = null;
    let vinylPlatter: THREE.Object3D | undefined;
    let hearthFlame: THREE.Object3D | undefined;
    let hearthLight: THREE.PointLight | undefined;
    let lampLight: THREE.PointLight | undefined;
    let phoneBeaconMat: THREE.MeshStandardMaterial | undefined;
    const monsteraLeaves: THREE.Object3D[] = [];

    site.cabin.items.forEach((item) => {
      const built = buildFurnitureGroup(
        item,
        site,
        lighting,
        petJustGreeted,
        anisotropy,
        h.isSoftwareGl
      );
      h.roomRoot.add(built.group);
      interactables.push(built.group);

      if (item.kind === 'writing-desk') deskCenter = built.group.position.clone();
      if (item.kind === 'vinyl-desk' || item.kind === 'tea-table') {
        fallbackSurfaceCenter = built.group.position.clone();
      }
      if (item.kind === 'retro-pc') pcPos = built.group.position.clone();
      if (item.kind === 'bookshelf') shelfCenter = built.group.position.clone();
      if (built.vinylPlatter) vinylPlatter = built.vinylPlatter;
      if (built.hearthFlame) hearthFlame = built.hearthFlame;
      if (built.hearthLight) hearthLight = built.hearthLight;
      if (built.lampLight) lampLight = built.lampLight;
      if (built.phoneBeaconMat) phoneBeaconMat = built.phoneBeaconMat;
      monsteraLeaves.push(...built.monsteraLeaves);
    });

    if (!deskCenter) {
      const standalonePhone = buildStandaloneTelephoneGroup(petJustGreeted);
      h.roomRoot.add(standalonePhone);
      interactables.push(standalonePhone);
    }

    const keepsakeDeskAnchor = deskCenter ?? fallbackSurfaceCenter;
    h.deskPos = keepsakeDeskAnchor;
    h.pcPos = pcPos;
    h.shelfPos = shelfCenter;

    // 3. Materialized Keepsakes
    const slotCounters: Record<string, number> = {};
    visibleKeepsakeEntries.forEach((entry) => {
      if (!entry.keepsake) return;
      const key = entry.keepsake.placement;
      const idx = slotCounters[key] ?? 0;
      slotCounters[key] = idx + 1;
      const ksGroup = buildKeepsakeGroup(entry, keepsakeDeskAnchor, shelfCenter, idx);
      h.roomRoot.add(ksGroup);
      interactables.push(ksGroup);
    });

    // 4. Companion Pet
    const pet = buildCompanionGroup(
      site.companion,
      petJustGreeted,
      petAtDesk,
      deskCenter
    );
    h.roomRoot.add(pet.group);
    interactables.push(pet.group);

    // 5. Selection ring placement if decorating
    if (isDecorating && selectedTarget) {
      let targetPos: THREE.Vector3 | null = null;
      if (selectedTarget.type === 'furniture') {
        const it = site.cabin.items.find((i) => i.id === selectedTarget.id);
        if (it) targetPos = new THREE.Vector3(pctToWorldX(it.x), 0.04, pctToWorldZ(it.y));
      } else {
        const en = visibleKeepsakeEntries.find((e) => e.id === selectedTarget.id);
        if (en?.keepsake) {
          targetPos = new THREE.Vector3(
            pctToWorldX(en.keepsake.x),
            0.04,
            pctToWorldZ(en.keepsake.y)
          );
        }
      }
      if (targetPos) {
        h.selectionRing.position.copy(targetPos);
        h.selectionRing.visible = true;
      } else {
        h.selectionRing.visible = false;
      }
    } else {
      h.selectionRing.visible = false;
    }

    h.interactables = interactables;
    h.animRefs = {
      petGroup: pet.group,
      petHead: pet.head,
      petTail: pet.tail,
      petBasePos: pet.basePos,
      vinylPlatter,
      hearthFlame,
      hearthLight,
      lampLight,
      phoneBeaconMat,
      fairyBulbs: shell.fairyBulbs,
      rainGroup: shell.rainGroup,
      monsteraLeaves,
    };
    h.needsRender = true;
  }, [
    site,
    petJustGreeted,
    petAtDesk,
    visibleKeepsakeEntries,
    isDecorating,
    selectedTarget,
  ]);

  if (webglFailed) {
    return (
      <div className="rounded-2xl border border-[#E5E0D8] bg-[#FFFDF9] p-8 text-center space-y-3">
        <div className="text-sm font-semibold text-[#1C1917]">
          3D Room Preview Unavailable in This Browser Context
        </div>
        <p className="text-xs text-[#57534E]">
          Use the quick actions below to write a memory, open the telephone, or browse the personal website.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {canEdit && (
            <button
              type="button"
              onClick={onOpenWriteDesk}
              className="px-3.5 py-2 rounded-lg bg-[#2F6B4F] text-white text-xs font-medium cursor-pointer"
            >
              Open Diary Desk
            </button>
          )}
          <button
            type="button"
            onClick={onOpenTelephone}
            className="px-3.5 py-2 rounded-lg border border-[#D9D2C7] bg-white text-xs font-medium cursor-pointer"
          >
            Telephone / Tape
          </button>
          <button
            type="button"
            onClick={onOpenWebsite}
            className="px-3.5 py-2 rounded-lg border border-[#D9D2C7] bg-white text-xs font-medium cursor-pointer"
          >
            Personal Website
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[490px] sm:h-[590px] rounded-2xl border border-[#E5E0D8] overflow-hidden select-none bg-[#F4EDE3] shadow-xs">
      {/* Dedicated WebGL Mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Crisp Solid Hover Tooltip (no backdrop-filter over WebGL) */}
      {hoverInfo && (
        <div
          style={{ left: hoverInfo.x, top: hoverInfo.y }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full z-20 px-2.5 py-1 rounded-md bg-[#1C1917] text-[#FAF8F4] text-[11px] font-medium whitespace-nowrap shadow-md"
        >
          {hoverInfo.label}
        </div>
      )}

      {/* Top-Left Minimal Orbit Hint + Collapse Dock Trigger */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
        <div className="px-2.5 py-1 rounded-lg bg-[#FFFDF9] border border-[#E5E0D8] text-[11px] font-medium text-[#57534E] shadow-xs">
          Drag to orbit 360° · Scroll/pinch to zoom · Click objects inside
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (solid surfaces, zero backdrop-filter) */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-col items-stretch gap-2 pointer-events-none">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setDockCollapsed((prev) => !prev)}
            className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFDF9] border border-[#D9D2C7] text-[11px] font-medium text-[#1C1917] shadow-xs hover:bg-[#F3EFE7] cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Show Room Controls
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Hide Controls
              </>
            )}
          </button>
        </div>

        {!dockCollapsed && (
          <div className="pointer-events-auto rounded-xl bg-[#FFFDF9] border border-[#E5E0D8] px-3 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2.5">
            {/* Camera Angle Presets */}
            <div className="flex flex-wrap items-center gap-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#78716C] mr-1">
                <Eye className="w-3.5 h-3.5" />
                View
              </span>
              {(
                [
                  { id: 'overview', label: '360° Room' },
                  { id: 'desk', label: 'Diary Desk' },
                  { id: 'computer', label: 'Computer' },
                  { id: 'bookshelf', label: 'Shelf' },
                  { id: 'top', label: 'Top' },
                ] as { id: CameraPreset; label: string }[]
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => triggerCameraGoal(preset.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    activePreset === preset.id
                      ? 'bg-[#1C1917] text-[#FAF8F4]'
                      : 'bg-[#EFEAE0] text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => triggerCameraGoal('overview')}
                title="Reset 360° camera"
                className="p-1.5 rounded-md bg-[#EFEAE0] text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Interactive Room Anchors */}
            {!isDecorating && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenTelephone}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    petJustGreeted
                      ? 'bg-[#C25934] border-[#C25934] text-white'
                      : 'bg-[#FAF8F4] border-[#D9D2C7] text-[#1C1917] hover:bg-[#F3EFE7]'
                  }`}
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  {petJustGreeted ? 'Play Greeting' : 'Telephone'}
                </button>

                {canEdit && (
                  <button
                    type="button"
                    onClick={onOpenPrivateDrawer}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D9D2C7] bg-[#FAF8F4] hover:bg-[#F3EFE7] text-xs font-medium text-[#1C1917] cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#C25934]" />
                    Drawer ({privateDrawerCount})
                  </button>
                )}

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => triggerCameraGoal('desk', onOpenWriteDesk)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D9D2C7] bg-[#FAF8F4] hover:bg-[#F3EFE7] text-xs font-medium text-[#1C1917] cursor-pointer"
                  >
                    <BookMarked className="w-3.5 h-3.5 text-[#2F6B4F]" />
                    Diary Desk
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => triggerCameraGoal('computer', onOpenWebsite)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2F6B4F] hover:bg-[#265840] text-white text-xs font-medium cursor-pointer"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Personal Website
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
