import * as THREE from 'three';
import type {
  CabinConfig,
  CabinFurnitureItem,
  CompanionProfile,
  KeepsakeKind,
  MemoryEntry,
  PersonalSite,
  RoomLighting,
} from '../types.ts';
import {
  createFloorTexture,
  createNotebookTexture,
  createPolaroidTexture,
  createRetroMonitorTexture,
  createRugTexture,
  createWallTexture,
  createWindowViewTexture,
} from './materials.ts';

export interface InteractablePayload {
  interactType:
    | 'diary-desk'
    | 'private-drawer'
    | 'website'
    | 'telephone'
    | 'lamp'
    | 'furniture'
    | 'keepsake'
    | 'companion';
  label: string;
  furnitureId?: string;
  entryId?: string;
}

export interface RoomAnimatedRefs {
  petGroup: THREE.Group;
  petHead: THREE.Object3D;
  petTail?: THREE.Object3D;
  petBasePos: THREE.Vector3;
  vinylPlatter?: THREE.Object3D;
  hearthFlame?: THREE.Object3D;
  hearthLight?: THREE.PointLight;
  lampLight?: THREE.PointLight;
  phoneBeaconMat?: THREE.MeshStandardMaterial;
  fairyBulbs: THREE.MeshStandardMaterial[];
  rainGroup?: THREE.Group;
  monsteraLeaves: THREE.Object3D[];
}

export const ROOM_W = 9.2;
export const ROOM_D = 7.6;
export const WALL_H = 4.1;

export function pctToWorldX(xPct: number): number {
  return ((xPct - 50) / 100) * 7.8;
}

export function pctToWorldZ(yPct: number): number {
  return ((yPct - 58) / 56) * 5.8;
}

export function worldToPctX(worldX: number): number {
  return Math.max(7, Math.min(92, (worldX / 7.8) * 100 + 50));
}

export function worldToPctY(worldZ: number): number {
  return Math.max(30, Math.min(86, (worldZ / 5.8) * 56 + 58));
}

export function tagHierarchy(obj: THREE.Object3D, payload: InteractablePayload): void {
  obj.userData.interact = payload;
  obj.traverse((child) => {
    child.userData.interact = payload;
  });
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

export function buildRoomShell(
  cabin: CabinConfig,
  anisotropy: number,
  isSoftwareGl: boolean
): {
  group: THREE.Group;
  floorMesh: THREE.Mesh;
  fairyBulbs: THREE.MeshStandardMaterial[];
  rainGroup?: THREE.Group;
} {
  const group = new THREE.Group();
  const isNight = cabin.lighting === 'night-lamp';
  const isRain = cabin.lighting === 'rainy-afternoon';

  // Outer diorama plinth (clay/oak base tray so it feels like a collectible miniature)
  const plinthMat = new THREE.MeshStandardMaterial({
    color: cabin.wallpaper === 'midnight-ink' ? 0x262932 : 0xc6a887,
    roughness: 0.72,
    metalness: 0.04,
  });
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM_W + 0.56, 0.42, ROOM_D + 0.56),
    plinthMat
  );
  plinth.position.set(0, -0.23, 0);
  group.add(plinth);

  // Subtle brass corner nameplate on plinth front
  const plaqueMat = new THREE.MeshStandardMaterial({
    color: 0xd4a957,
    roughness: 0.32,
    metalness: 0.75,
  });
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.06), plaqueMat);
  plaque.position.set(0, -0.23, (ROOM_D + 0.56) / 2 + 0.01);
  group.add(plaque);

  // Floor slab (y = 0 top surface)
  const floorTex = createFloorTexture(cabin.floor, anisotropy);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: cabin.floor === 'stone-tile' ? 0.55 : 0.74,
    metalness: 0.02,
  });
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM_W, 0.12, ROOM_D),
    floorMat
  );
  floorMesh.position.set(0, -0.06, 0);
  floorMesh.receiveShadow = true;
  floorMesh.userData.isFloorPlane = true;
  group.add(floorMesh);

  // Woven area rug sitting cleanly >= 0.024 above floor (zero z-fighting)
  const rugTex = createRugTexture(anisotropy);
  const rugMat = new THREE.MeshStandardMaterial({
    map: rugTex,
    roughness: 0.94,
    metalness: 0.0,
  });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.028, 3.0), rugMat);
  rug.position.set(0.15, 0.015, 0.45);
  rug.receiveShadow = true;
  group.add(rug);

  // Welcome doormat near front-left entrance
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.026, 0.72),
    new THREE.MeshStandardMaterial({ color: 0x8f5b3a, roughness: 0.92 })
  );
  matMesh.position.set(-2.65, 0.014, 2.75);
  matMesh.receiveShadow = true;
  group.add(matMesh);

  // Back wall (-Z) & Left wall (-X) with wooden diorama top caps
  const wallTex = createWallTexture(cabin.wallpaper, anisotropy);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.88,
    metalness: 0.0,
  });
  const wallThick = 0.24;

  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM_W + wallThick, WALL_H, wallThick),
    wallMat
  );
  backWall.position.set(-wallThick / 2, WALL_H / 2 - 0.02, -ROOM_D / 2 - wallThick / 2);
  group.add(backWall);

  const leftWall = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick, WALL_H, ROOM_D),
    wallMat
  );
  leftWall.position.set(-ROOM_W / 2 - wallThick / 2, WALL_H / 2 - 0.02, 0);
  group.add(leftWall);

  // Top wood beams capping both cutaway walls (inspired by diorama screenshot 1)
  const beamMat = new THREE.MeshStandardMaterial({
    color: cabin.wallpaper === 'midnight-ink' ? 0x454c5c : 0xbd956e,
    roughness: 0.62,
    metalness: 0.04,
  });
  const backBeam = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM_W + wallThick + 0.1, 0.18, wallThick + 0.14),
    beamMat
  );
  backBeam.position.set(-wallThick / 2, WALL_H + 0.06, -ROOM_D / 2 - wallThick / 2);
  group.add(backBeam);

  const leftBeam = new THREE.Mesh(
    new THREE.BoxGeometry(wallThick + 0.14, 0.18, ROOM_D + 0.08),
    beamMat
  );
  leftBeam.position.set(-ROOM_W / 2 - wallThick / 2, WALL_H + 0.06, 0);
  group.add(leftBeam);

  // Baseboards
  const trimMat = new THREE.MeshStandardMaterial({
    color: cabin.wallpaper === 'midnight-ink' ? 0x3b4252 : 0x7b5c42,
    roughness: 0.68,
  });
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.16, 0.05), trimMat);
  backTrim.position.set(0, 0.08, -ROOM_D / 2 + 0.025);
  group.add(backTrim);

  const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, ROOM_D), trimMat);
  leftTrim.position.set(-ROOM_W / 2 + 0.025, 0.08, 0);
  group.add(leftTrim);

  // Architectural Window mounted on Left Wall (visible right at 3/4 isometric angle!)
  const winGroup = new THREE.Group();
  winGroup.position.set(-ROOM_W / 2 + 0.04, 2.25, -0.35);

  const winW = cabin.houseStyle === 'courtyard' ? 2.9 : cabin.houseStyle === 'villa' ? 2.6 : 2.3;
  const winH = cabin.houseStyle === 'courtyard' ? 2.2 : 1.75;

  const skyTex = createWindowViewTexture(cabin.houseStyle, cabin.lighting, anisotropy);
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(winW, winH),
    new THREE.MeshBasicMaterial({ map: skyTex })
  );
  skyPlane.rotation.y = Math.PI / 2;
  skyPlane.position.x = 0.02;
  winGroup.add(skyPlane);

  // Window frame + mullions + rolled shade
  const frameMat = new THREE.MeshStandardMaterial({
    color: cabin.houseStyle === 'cabin' ? 0x6b4b32 : 0xf4eee4,
    roughness: 0.55,
  });
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, winW + 0.2), frameMat);
  topBar.position.set(0.04, winH / 2 + 0.04, 0);
  const botSill = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, winW + 0.28), frameMat);
  botSill.position.set(0.08, -winH / 2 - 0.04, 0);
  const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, winH + 0.1, 0.1), frameMat);
  leftPost.position.set(0.04, 0, -winW / 2 - 0.04);
  const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, winH + 0.1, 0.1), frameMat);
  rightPost.position.set(0.04, 0, winW / 2 + 0.04);
  const midV = new THREE.Mesh(new THREE.BoxGeometry(0.08, winH, 0.05), frameMat);
  midV.position.set(0.04, 0, 0);
  const midH = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, winW), frameMat);
  midH.position.set(0.04, 0.1, 0);
  winGroup.add(topBar, botSill, leftPost, rightPost, midV, midH);

  // Rolled fabric Roman blind at top of window (matching screenshot 1!)
  const blind = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, winW - 0.06, 14),
    new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: 0.9 })
  );
  blind.rotation.x = Math.PI / 2;
  blind.position.set(0.12, winH / 2 - 0.12, 0);
  winGroup.add(blind);
  group.add(winGroup);

  // Warm fairy string lights draped along top of back wall (inspired by storyboard 01!)
  const fairyBulbs: THREE.MeshStandardMaterial[] = [];
  const wirePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = -4.0 + t * 8.0;
    const sag = Math.sin(t * Math.PI * 3) * 0.14;
    wirePoints.push(new THREE.Vector3(x, WALL_H - 0.24 - Math.abs(sag), -ROOM_D / 2 + 0.08));
  }
  const wireCurve = new THREE.CatmullRomCurve3(wirePoints);
  const wireGeo = new THREE.TubeGeometry(wireCurve, 32, 0.012, 6, false);
  const wireMesh = new THREE.Mesh(
    wireGeo,
    new THREE.MeshStandardMaterial({ color: 0x3b332c, roughness: 0.8 })
  );
  group.add(wireMesh);

  for (let i = 1; i < 10; i++) {
    const pt = wireCurve.getPoint(i / 10);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff1c4,
      emissive: new THREE.Color(isNight ? 0xffbe5c : 0xffd88c),
      emissiveIntensity: isNight ? 1.8 : 0.65,
      roughness: 0.25,
    });
    fairyBulbs.push(bulbMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), bulbMat);
    bulb.position.copy(pt).add(new THREE.Vector3(0, -0.05, 0.02));
    group.add(bulb);
  }

  // Subtle animated rain streaks outside window when rainy-afternoon
  let rainGroup: THREE.Group | undefined;
  if (isRain && !isSoftwareGl) {
    rainGroup = new THREE.Group();
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xdcebf2,
      transparent: true,
      opacity: 0.55,
    });
    const dropGeo = new THREE.BoxGeometry(0.015, 0.22, 0.015);
    for (let i = 0; i < 14; i++) {
      const drop = new THREE.Mesh(dropGeo, dropMat);
      drop.position.set(
        -ROOM_W / 2 + 0.09,
        1.5 + ((i * 0.37) % 1.5),
        -1.3 + ((i * 0.43) % 1.9)
      );
      drop.rotation.x = 0.16;
      rainGroup.add(drop);
    }
    group.add(rainGroup);
  }

  enableShadows(group, false, true);
  return { group, floorMesh, fairyBulbs, rainGroup };
}

export function buildFurnitureGroup(
  item: CabinFurnitureItem,
  site: PersonalSite,
  lighting: RoomLighting,
  petJustGreeted: boolean,
  anisotropy: number,
  isSoftwareGl: boolean
): {
  group: THREE.Group;
  vinylPlatter?: THREE.Object3D;
  hearthFlame?: THREE.Object3D;
  hearthLight?: THREE.PointLight;
  lampLight?: THREE.PointLight;
  phoneBeaconMat?: THREE.MeshStandardMaterial;
  monsteraLeaves: THREE.Object3D[];
} {
  const group = new THREE.Group();
  const isNight = lighting === 'night-lamp';
  const oakMat = new THREE.MeshStandardMaterial({ color: 0x9c6e49, roughness: 0.65 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x62442c, roughness: 0.68 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd8ad56,
    roughness: 0.28,
    metalness: 0.78,
  });

  let vinylPlatter: THREE.Object3D | undefined;
  let hearthFlame: THREE.Object3D | undefined;
  let hearthLight: THREE.PointLight | undefined;
  let lampLight: THREE.PointLight | undefined;
  let phoneBeaconMat: THREE.MeshStandardMaterial | undefined;
  const monsteraLeaves: THREE.Object3D[] = [];

  const wx = pctToWorldX(item.x);
  const wz = pctToWorldZ(item.y);

  switch (item.kind) {
    case 'bookshelf': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 2.25, 0.56), oakMat);
      frame.position.y = 1.125;
      group.add(frame);

      // Recessed dark bays
      for (const sy of [0.42, 1.05, 1.68]) {
        const bay = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 0.44), darkWoodMat);
        bay.position.set(0, sy, 0.08);
        group.add(bay);
      }

      // Colorful books on shelves
      const bookColors = [0x2f6b4f, 0xc25934, 0xd9a441, 0x4e687b, 0xdfd3c3, 0x849b87];
      for (let row = 0; row < 3; row++) {
        const baseY = 0.22 + row * 0.63;
        for (let b = 0; b < 7; b++) {
          const bh = 0.34 + ((b + row) % 3) * 0.05;
          const book = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, bh, 0.32),
            new THREE.MeshStandardMaterial({
              color: bookColors[(b + row * 2) % bookColors.length],
              roughness: 0.72,
            })
          );
          book.position.set(-0.58 + b * 0.145, baseY + bh / 2, 0.14);
          if (b === 6 && row === 1) book.rotation.z = -0.22;
          group.add(book);
        }
      }

      // Tiny potted succulent on top of shelf
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.09, 0.18, 12),
        new THREE.MeshStandardMaterial({ color: 0xc26a4a, roughness: 0.78 })
      );
      pot.position.set(-0.48, 2.34, 0.05);
      const plant = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x4b875f, roughness: 0.8 })
      );
      plant.position.set(-0.48, 2.48, 0.05);
      group.add(pot, plant);

      group.position.set(Math.max(-3.3, wx), 0, Math.max(-3.1, wz));
      tagHierarchy(group, {
        interactType: 'furniture',
        furnitureId: item.id,
        label: item.label,
      });
      break;
    }

    case 'corkboard': {
      // Mounted flush on the back wall!
      const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.32, 0.08), oakMat);
      const cork = new THREE.Mesh(
        new THREE.BoxGeometry(2.15, 1.12, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xd3a776, roughness: 0.92 })
      );
      cork.position.z = 0.03;
      group.add(boardFrame, cork);

      // Pinned polaroid snapshots (inspired by screenshot 2!)
      for (let i = 0; i < 4; i++) {
        const pTex = createPolaroidTexture(i, anisotropy);
        const card = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.42, 0.02),
          new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.65 })
        );
        card.position.set(-0.74 + i * 0.49, (i % 2 === 0 ? 0.14 : -0.1), 0.075);
        card.rotation.z = (i % 2 === 0 ? -1 : 1) * 0.09;
        // Little wooden clothespin
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.04), darkWoodMat);
        clip.position.set(card.position.x, card.position.y + 0.21, 0.09);
        group.add(card, clip);
      }

      group.position.set(wx, 2.22, -ROOM_D / 2 + 0.06);
      tagHierarchy(group, {
        interactType: 'furniture',
        furnitureId: item.id,
        label: 'Wall Memory Board',
      });
      break;
    }

    case 'writing-desk': {
      // Tabletop
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.1, 1.1), oakMat);
      top.position.y = 0.82;
      group.add(top);

      // Left legs
      for (const lz of [-0.42, 0.42]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 0.1), darkWoodMat);
        leg.position.set(-0.88, 0.39, lz);
        group.add(leg);
      }

      // Right Private Drawer Pedestal (clickable directly in Owner mode!)
      const drawerGroup = new THREE.Group();
      const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.76, 0.96), oakMat);
      cabinet.position.set(0.62, 0.38, 0);
      drawerGroup.add(cabinet);

      for (const dy of [0.22, 0.54]) {
        const face = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, 0.06), darkWoodMat);
        face.position.set(0.62, dy, 0.49);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), brassMat);
        knob.position.set(0.62, dy, 0.54);
        drawerGroup.add(face, knob);
      }
      group.add(drawerGroup);

      // Desk Chair tucked in front
      const seat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.09, 16),
        new THREE.MeshStandardMaterial({ color: 0xe2d6c5, roughness: 0.88 })
      );
      seat.position.set(-0.22, 0.48, 0.72);
      const backRest = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.46, 0.09),
        new THREE.MeshStandardMaterial({ color: 0xd4c5b2, roughness: 0.88 })
      );
      backRest.position.set(-0.22, 0.78, 0.98);
      const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.45, 10), brassMat);
      chairStem.position.set(-0.22, 0.22, 0.72);
      const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 14), darkWoodMat);
      chairBase.position.set(-0.22, 0.02, 0.72);
      group.add(seat, backRest, chairStem, chairBase);

      // Open Diary Notebook on the desk (inspired by screenshot 2 & storyboard 02!)
      const diaryGroup = new THREE.Group();
      const nbTex = createNotebookTexture(anisotropy);
      const cover = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.03, 0.44),
        new THREE.MeshStandardMaterial({ color: 0xc25934, roughness: 0.7 })
      );
      const pages = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.035, 0.4),
        new THREE.MeshStandardMaterial({ map: nbTex, roughness: 0.82 })
      );
      pages.position.y = 0.015;
      const pen = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.012, 0.34, 8),
        brassMat
      );
      pen.rotation.z = Math.PI / 2;
      pen.rotation.y = 0.45;
      pen.position.set(0.36, 0.03, 0.14);
      diaryGroup.add(cover, pages, pen);
      diaryGroup.position.set(-0.26, 0.885, 0.08);
      diaryGroup.rotation.y = -0.15;
      group.add(diaryGroup);

      // Vintage Rotary Telephone / Answering Machine on right corner of desk (storyboard 04!)
      const phoneGroup = new THREE.Group();
      const phoneBody = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.16, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x355f4b, roughness: 0.42, metalness: 0.08 })
      );
      phoneBody.position.y = 0.08;
      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14),
        new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.35 })
      );
      dial.rotation.x = 0.35;
      dial.position.set(0, 0.15, 0.07);
      const handset = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.07, 0.09),
        new THREE.MeshStandardMaterial({ color: 0x264838, roughness: 0.38 })
      );
      handset.position.set(0, 0.2, -0.05);
      phoneBeaconMat = new THREE.MeshStandardMaterial({
        color: petJustGreeted ? 0xff7b54 : 0xe5c165,
        emissive: new THREE.Color(petJustGreeted ? 0xe45a35 : 0x553b12),
        emissiveIntensity: petJustGreeted ? 1.8 : 0.4,
        roughness: 0.3,
      });
      const phoneBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), phoneBeaconMat);
      phoneBeacon.position.set(0.11, 0.17, 0.08);
      phoneGroup.add(phoneBody, dial, handset, phoneBeacon);
      phoneGroup.position.set(0.68, 0.87, -0.22);
      phoneGroup.rotation.y = -0.25;
      group.add(phoneGroup);

      group.position.set(Math.min(3.0, wx), 0, wz);
      // Tag overall desk as diary-desk, then override drawer & telephone sub-groups!
      tagHierarchy(group, {
        interactType: 'diary-desk',
        furnitureId: item.id,
        label: 'Diary Desk · Click to write memory',
      });
      tagHierarchy(drawerGroup, {
        interactType: 'private-drawer',
        furnitureId: item.id,
        label: 'Private Desk Drawer (Owner Only)',
      });
      tagHierarchy(phoneGroup, {
        interactType: 'telephone',
        furnitureId: item.id,
        label: petJustGreeted
          ? 'Telephone · Play host voice greeting'
          : 'Vintage Telephone & Tape',
      });
      break;
    }

    case 'retro-pc': {
      // Desk stand
      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.95), oakMat);
      deskTop.position.y = 0.78;
      group.add(deskTop);
      for (const lx of [-0.62, 0.62]) {
        for (const lz of [-0.36, 0.36]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.08), darkWoodMat);
          leg.position.set(lx, 0.37, lz);
          group.add(leg);
        }
      }

      // Beige CRT Monitor (storyboard 05!)
      const beigeMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.52 });
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.76, 0.46), beigeMat);
      bezel.position.set(0, 1.24, -0.08);
      const crtBack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.56, 0.34), beigeMat);
      crtBack.position.set(0, 1.22, -0.35);
      const screenTex = createRetroMonitorTexture(site.title, site.handle, anisotropy);
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.6),
        new THREE.MeshStandardMaterial({
          map: screenTex,
          emissiveMap: screenTex,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: isNight ? 0.85 : 0.45,
          roughness: 0.18,
        })
      );
      screen.position.set(0, 1.25, 0.155);

      // Mechanical keyboard + mouse
      const keyboard = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.05, 0.25),
        new THREE.MeshStandardMaterial({ color: 0xd9cfbf, roughness: 0.65 })
      );
      keyboard.position.set(-0.08, 0.85, 0.26);
      const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.15), beigeMat);
      mouse.position.set(0.42, 0.845, 0.26);
      group.add(bezel, crtBack, screen, keyboard, mouse);

      group.position.set(wx, 0, wz);
      group.rotation.y = 0.22;
      tagHierarchy(group, {
        interactType: 'website',
        furnitureId: item.id,
        label: 'Personal Website Terminal · Click to enter',
      });
      break;
    }

    case 'sofa': {
      const fabricMat = new THREE.MeshStandardMaterial({ color: 0xd9cab6, roughness: 0.92 });
      const armMat = new THREE.MeshStandardMaterial({ color: 0xc9b8a1, roughness: 0.9 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.32, 1.05), armMat);
      base.position.y = 0.24;
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 0.92), fabricMat);
      cushion.position.set(0, 0.48, 0.04);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 0.26), armMat);
      back.position.set(0, 0.72, -0.4);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 1.02), armMat);
      armL.position.set(-0.96, 0.56, 0);
      const armR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.48, 1.02), armMat);
      armR.position.set(0.96, 0.56, 0);

      // Two accent throw pillows
      const pillow1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.34, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x2f6b4f, roughness: 0.9 })
      );
      pillow1.position.set(-0.56, 0.68, -0.18);
      pillow1.rotation.set(-0.25, 0.2, 0.14);
      const pillow2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.32, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xc25934, roughness: 0.9 })
      );
      pillow2.position.set(0.56, 0.67, -0.18);
      pillow2.rotation.set(-0.22, -0.25, -0.12);

      // Wooden feet
      for (const fx of [-0.88, 0.88]) {
        for (const fz of [-0.4, 0.4]) {
          const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.12, 8), darkWoodMat);
          foot.position.set(fx, 0.06, fz);
          group.add(foot);
        }
      }
      group.add(base, cushion, back, armL, armR, pillow1, pillow2);
      group.position.set(wx, 0, wz);
      tagHierarchy(group, {
        interactType: 'furniture',
        furnitureId: item.id,
        label: item.label,
      });
      break;
    }

    case 'lamp': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.06, 18), darkWoodMat);
      base.position.y = 0.03;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.95, 10), brassMat);
      pole.position.y = 1.0;
      const shadeMat = new THREE.MeshStandardMaterial({
        color: isNight ? 0xfce7ac : 0xe9e1d2,
        emissive: new THREE.Color(isNight ? 0xffbd59 : 0x44351e),
        emissiveIntensity: isNight ? 1.15 : 0.15,
        roughness: 0.6,
        side: THREE.DoubleSide,
      });
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.42, 0.44, 20, 1, true),
        shadeMat
      );
      shade.position.y = 2.02;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0xfff5d6,
          emissive: new THREE.Color(0xffcc66),
          emissiveIntensity: isNight ? 2.5 : 0.4,
        })
      );
      bulb.position.y = 1.95;

      if (!isSoftwareGl || isNight) {
        lampLight = new THREE.PointLight(
          0xffc978,
          isNight ? 4.2 : 0.7,
          7.5,
          1.6
        );
        lampLight.position.set(0, 1.85, 0);
        group.add(lampLight);
      }

      group.add(base, pole, shade, bulb);
      group.position.set(wx, 0, wz);
      tagHierarchy(group, {
        interactType: 'lamp',
        furnitureId: item.id,
        label: `${item.label} · Click to toggle lamp`,
      });
      break;
    }

    case 'monstera': {
      const potMat = new THREE.MeshStandardMaterial({ color: 0xc26a4a, roughness: 0.76 });
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.46, 16), potMat);
      pot.position.y = 0.23;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.34, 0.08, 16), potMat);
      rim.position.y = 0.44;
      const soil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.29, 0.29, 0.04, 14),
        new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.95 })
      );
      soil.position.y = 0.45;
      group.add(pot, rim, soil);

      const leafMat = new THREE.MeshStandardMaterial({ color: 0x326e4f, roughness: 0.58 });
      const angles = [0.2, 1.6, 3.0, 4.4, 5.5];
      angles.forEach((ang, idx) => {
        const stemPivot = new THREE.Group();
        stemPivot.position.set(0, 0.45, 0);
        stemPivot.rotation.y = ang;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.028, 0.6 + (idx % 2) * 0.2, 8), leafMat);
        stem.position.set(0.14, 0.32, 0);
        stem.rotation.z = -0.35;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), leafMat);
        leaf.scale.set(1.25, 0.16, 0.9);
        leaf.position.set(0.32, 0.56 + (idx % 2) * 0.14, 0);
        leaf.rotation.z = -0.35;
        stemPivot.add(stem, leaf);
        monsteraLeaves.push(stemPivot);
        group.add(stemPivot);
      });

      group.position.set(wx, 0, wz);
      tagHierarchy(group, {
        interactType: 'furniture',
        furnitureId: item.id,
        label: item.label,
      });
      break;
    }

    case 'fireplace': {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.85 });
      const surround = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.65, 0.65), stoneMat);
      surround.position.y = 0.825;
      const mantel = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.14, 0.78), oakMat);
      mantel.position.y = 1.68;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(1.05, 0.85, 0.36),
        new THREE.MeshStandardMaterial({ color: 0x26221f, roughness: 0.9 })
      );
      box.position.set(0, 0.45, 0.18);
      const flameGroup = new THREE.Group();
      const flame1 = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.48, 8),
        new THREE.MeshStandardMaterial({
          color: 0xf48b36,
          emissive: new THREE.Color(0xe86b24),
          emissiveIntensity: 1.8,
        })
      );
      flame1.position.y = 0.22;
      const flame2 = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.32, 8),
        new THREE.MeshStandardMaterial({
          color: 0xffe074,
          emissive: new THREE.Color(0xffc845),
          emissiveIntensity: 2.0,
        })
      );
      flame2.position.set(0.1, 0.18, 0.05);
      flameGroup.add(flame1, flame2);
      flameGroup.position.set(0, 0.12, 0.24);
      hearthFlame = flameGroup;

      if (!isSoftwareGl) {
        hearthLight = new THREE.PointLight(0xff8e3c, 2.2, 5.5, 1.8);
        hearthLight.position.set(0, 0.55, 0.55);
        group.add(hearthLight);
      }

      group.add(surround, mantel, box, flameGroup);
      group.position.set(wx, 0, Math.max(-3.1, wz));
      tagHierarchy(group, {
        interactType: 'furniture',
        furnitureId: item.id,
        label: item.label,
      });
      break;
    }

    case 'tea-table': {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.72, 0.07, 22), oakMat);
      top.position.y = 0.48;
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + 0.4;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.46, 8), darkWoodMat);
        leg.position.set(Math.cos(ang) * 0.46, 0.23, Math.sin(ang) * 0.46);
        group.add(leg);
      }
      // Teapot & tray
      const pot = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xf9f5ee, roughness: 0.25 })
      );
      pot.position.set(-0.12, 0.62, 0);
      group.add(top, pot);
      group.position.set(wx, 0, wz);
      tagHierarchy(group, {
        interactType: 'furniture',
        furnitureId: item.id,
        label: item.label,
      });
      break;
    }

    case 'vinyl-desk': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.78, 0.72), oakMat);
      body.position.y = 0.48;
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.12, 0.52),
        new THREE.MeshStandardMaterial({ color: 0x2b2623, roughness: 0.45 })
      );
      plinth.position.set(-0.28, 0.93, 0);
      const platter = new THREE.Group();
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.21, 0.02, 20),
        new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.3 })
      );
      const labelDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.024, 14),
        new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.5 })
      );
      platter.add(disc, labelDisc);
      platter.position.set(-0.28, 1.0, 0);
      vinylPlatter = platter;

      const speaker = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.42, 0.34),
        new THREE.MeshStandardMaterial({ color: 0x463930, roughness: 0.65 })
      );
      speaker.position.set(0.48, 1.08, 0);
      group.add(body, plinth, platter, speaker);
      group.position.set(wx, 0, wz);
      tagHierarchy(group, {
        interactType: 'furniture',
        furnitureId: item.id,
        label: item.label,
      });
      break;
    }

    case 'piano': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.48, 0.62), darkWoodMat);
      body.position.y = 0.74;
      const keybed = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.14, 0.34),
        new THREE.MeshStandardMaterial({ color: 0xfbf8f1, roughness: 0.32 })
      );
      keybed.position.set(0, 0.84, 0.34);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.38), oakMat);
      bench.position.set(0, 0.46, 0.82);
      group.add(body, keybed, bench);
      group.position.set(wx, 0, wz);
      tagHierarchy(group, {
        interactType: 'furniture',
        furnitureId: item.id,
        label: item.label,
      });
      break;
    }

    case 'telescope': {
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 1.15, 8), darkWoodMat);
        leg.position.set(Math.cos(ang) * 0.24, 0.52, Math.sin(ang) * 0.24);
        leg.rotation.z = Math.cos(ang) * 0.25;
        leg.rotation.x = -Math.sin(ang) * 0.25;
        group.add(leg);
      }
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.065, 0.95, 14), brassMat);
      barrel.position.set(0, 1.18, 0);
      barrel.rotation.z = 1.15;
      group.add(barrel);
      group.position.set(wx, 0, wz);
      tagHierarchy(group, {
        interactType: 'furniture',
        furnitureId: item.id,
        label: item.label,
      });
      break;
    }
  }

  enableShadows(group, !isSoftwareGl, true);
  return {
    group,
    vinylPlatter,
    hearthFlame,
    hearthLight,
    lampLight,
    phoneBeaconMat,
    monsteraLeaves,
  };
}

export function buildKeepsakeGroup(
  entry: MemoryEntry,
  deskCenter: THREE.Vector3 | null,
  shelfCenter: THREE.Vector3 | null,
  slotIdx: number
): THREE.Group {
  const ks = entry.keepsake!;
  const group = new THREE.Group();
  const kind: KeepsakeKind = ks.kind;

  // Coaster pedestal for crisp visibility
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.19, 0.025, 16),
    new THREE.MeshStandardMaterial({ color: 0xf7f1e6, roughness: 0.75 })
  );
  basePlate.position.y = 0.0125;
  group.add(basePlate);

  if (kind === 'seashell') {
    const shellMat = new THREE.MeshStandardMaterial({ color: 0xf5e2cd, roughness: 0.45 });
    const fan = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.22, 8), shellMat);
    fan.rotation.x = Math.PI / 2.2;
    fan.scale.set(1.2, 1, 0.55);
    fan.position.y = 0.1;
    const ridge = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), shellMat);
    ridge.position.set(0, 0.09, -0.06);
    group.add(fan, ridge);
  } else if (kind === 'postcard') {
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.2, 0.025),
      new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.7 })
    );
    card.position.y = 0.12;
    card.rotation.x = -0.25;
    const art = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xc25934, roughness: 0.65 })
    );
    art.position.copy(card.position);
    art.rotation.copy(card.rotation);
    group.add(card, art);
  } else if (kind === 'teacup') {
    const cupMat = new THREE.MeshStandardMaterial({ color: 0xf9f5ee, roughness: 0.22 });
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.03, 14), cupMat);
    saucer.position.y = 0.04;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.14, 14), cupMat);
    cup.position.y = 0.12;
    const tea = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.02, 14),
      new THREE.MeshStandardMaterial({ color: 0x5d8a66, roughness: 0.2 })
    );
    tea.position.y = 0.18;
    group.add(saucer, cup, tea);
  } else if (kind === 'film-roll') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.2, 14),
      new THREE.MeshStandardMaterial({ color: 0x2b2724, roughness: 0.42 })
    );
    body.position.y = 0.12;
    const label = new THREE.Mesh(
      new THREE.CylinderGeometry(0.083, 0.083, 0.11, 14),
      new THREE.MeshStandardMaterial({ color: 0x2f6b4f, roughness: 0.55 })
    );
    label.position.y = 0.12;
    const spool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: 0xb7aea2, metalness: 0.6, roughness: 0.3 })
    );
    spool.position.y = 0.24;
    group.add(body, label, spool);
  } else if (kind === 'pressed-leaf') {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.26, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x8b6244, roughness: 0.65 })
    );
    frame.position.y = 0.15;
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x629663, roughness: 0.72 })
    );
    leaf.scale.set(0.8, 1.35, 0.2);
    leaf.position.set(0, 0.15, 0.02);
    group.add(frame, leaf);
  } else if (kind === 'pocket-book') {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.07, 0.26),
      new THREE.MeshStandardMaterial({ color: 0xc25934, roughness: 0.68 })
    );
    book.position.y = 0.06;
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.075, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xfaf8f4, roughness: 0.75 })
    );
    badge.position.y = 0.065;
    group.add(book, badge);
  } else if (kind === 'vinyl') {
    const sleeve = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.26, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.65 })
    );
    sleeve.position.y = 0.15;
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.28 })
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0.07, 0.15, 0.02);
    group.add(sleeve, disc);
  } else {
    // snowglobe
    const wood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.08, 14),
      new THREE.MeshStandardMaterial({ color: 0x7d5a40, roughness: 0.62 })
    );
    wood.position.y = 0.06;
    const pine = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.13, 8),
      new THREE.MeshStandardMaterial({ color: 0x2f6b4f, roughness: 0.7 })
    );
    pine.position.y = 0.16;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xdceef8,
        transparent: true,
        opacity: 0.55,
        roughness: 0.12,
      })
    );
    dome.position.y = 0.18;
    group.add(wood, pine, dome);
  }

  // Position keepsake on its chosen surface anchor (or custom coordinates)
  const wx = pctToWorldX(ks.x);
  const wz = pctToWorldZ(ks.y);
  if (ks.placement === 'wall') {
    group.position.set(wx, 2.25, -ROOM_D / 2 + 0.18);
  } else if (ks.placement === 'desk' && deskCenter) {
    const dx = -0.58 + (slotIdx % 3) * 0.38;
    const dz = -0.32 + Math.floor(slotIdx / 3) * 0.34;
    group.position.set(deskCenter.x + dx, 0.87, deskCenter.z + dz);
  } else if (ks.placement === 'bookshelf' && shelfCenter) {
    const sx = -0.35 + (slotIdx % 3) * 0.4;
    group.position.set(shelfCenter.x + sx, 2.25, shelfCenter.z);
  } else {
    group.position.set(wx, 0.02, wz);
  }

  tagHierarchy(group, {
    interactType: 'keepsake',
    entryId: entry.id,
    label: `${ks.label} · ${entry.title}`,
  });
  return group;
}

export function buildCompanionGroup(
  companion: CompanionProfile,
  petJustGreeted: boolean,
  petAtDesk: boolean,
  deskCenter: THREE.Vector3 | null
): {
  group: THREE.Group;
  head: THREE.Object3D;
  tail?: THREE.Object3D;
  basePos: THREE.Vector3;
} {
  const group = new THREE.Group();
  const head = new THREE.Group();
  let tail: THREE.Object3D | undefined;

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.15 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xefa192, roughness: 0.7 });

  if (companion.species === 'cat') {
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf2dfcc, roughness: 0.78 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xe6a899, roughness: 0.8 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xc25934, roughness: 0.55 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), creamMat);
    body.scale.set(1.0, 0.92, 1.15);
    body.position.y = 0.25;

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.032, 8, 16), collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.43, 0.08);

    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), creamMat);
    head.add(headSphere);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 4), creamMat);
      ear.position.set(side * 0.14, 0.22, 0.02);
      ear.rotation.z = -side * 0.28;
      ear.rotation.y = Math.PI / 4;
      const earIn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 4), earInnerMat);
      earIn.position.set(side * 0.14, 0.21, 0.05);
      earIn.rotation.z = -side * 0.28;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
      eye.position.set(side * 0.085, 0.03, 0.21);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), cheekMat);
      cheek.position.set(side * 0.14, -0.04, 0.19);
      head.add(ear, earIn, eye, cheek);
    }
    head.position.set(0, 0.58, 0.1);

    const tailMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.24, 6, 8), creamMat);
    tailMesh.position.set(0, 0.26, -0.32);
    tailMesh.rotation.x = -0.7;
    tail = tailMesh;

    group.add(body, collar, head, tailMesh);
  } else if (companion.species === 'frog') {
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x6ca372, roughness: 0.65 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xe6ebd8, roughness: 0.78 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), greenMat);
    body.scale.set(1.1, 0.8, 1.0);
    body.position.y = 0.22;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), bellyMat);
    belly.position.set(0, 0.2, 0.1);
    const headBase = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), greenMat);
    headBase.scale.set(1.15, 0.85, 1.0);
    head.add(headBase);
    for (const side of [-1, 1]) {
      const bump = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), greenMat);
      bump.position.set(side * 0.11, 0.18, 0.08);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), eyeMat);
      eye.position.set(side * 0.11, 0.19, 0.14);
      head.add(bump, eye);
    }
    head.position.set(0, 0.45, 0.06);
    group.add(body, belly, head);
  } else if (companion.species === 'penguin') {
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x3b4d5e, roughness: 0.6 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.75 });
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xe39944, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.24, 8, 14), navyMat);
    body.position.y = 0.34;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 12), whiteMat);
    belly.scale.set(0.95, 1.2, 0.6);
    belly.position.set(0, 0.3, 0.12);
    const headBase = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), navyMat);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 6), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.02, 0.22);
    head.add(headBase, beak);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
      eye.position.set(side * 0.08, 0.04, 0.17);
      head.add(eye);
    }
    head.position.set(0, 0.58, 0.03);
    group.add(body, belly, head);
  } else {
    // lantern spirit
    const warmMat = new THREE.MeshStandardMaterial({
      color: 0xffdf99,
      emissive: new THREE.Color(0xf6b94c),
      emissiveIntensity: 0.75,
      roughness: 0.35,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2f, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 14), warmMat);
    body.position.y = 0.34;
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.07, 14), capMat);
    hat.position.y = 0.58;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
      eye.position.set(side * 0.08, 0.02, 0.23);
      head.add(eye);
    }
    head.position.y = 0.34;
    group.add(body, hat, head);
  }

  let basePos: THREE.Vector3;
  if (petJustGreeted) {
    basePos = new THREE.Vector3(-2.3, 0, 2.25);
  } else if (petAtDesk && deskCenter) {
    basePos = new THREE.Vector3(deskCenter.x - 1.25, 0, deskCenter.z + 0.65);
  } else {
    basePos = new THREE.Vector3(pctToWorldX(companion.x), 0, pctToWorldZ(companion.y));
  }
  group.position.copy(basePos);
  group.rotation.y = petJustGreeted ? 0.5 : -0.45;

  enableShadows(group, true, true);
  tagHierarchy(group, {
    interactType: 'companion',
    label: `${companion.name} · Ask memory`,
  });

  return { group, head, tail, basePos };
}

export function buildStandaloneTelephoneGroup(petJustGreeted: boolean): THREE.Group {
  const group = new THREE.Group();
  const oakMat = new THREE.MeshStandardMaterial({ color: 0x9c6e49, roughness: 0.65 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x62442c, roughness: 0.68 });

  // Small round side table
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.4, 0.06, 18), oakMat);
  top.position.y = 0.66;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.64, 10), darkWoodMat);
  stem.position.y = 0.33;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.05, 14), darkWoodMat);
  foot.position.y = 0.025;
  group.add(top, stem, foot);

  // Vintage telephone sitting on top
  const phoneBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.16, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x355f4b, roughness: 0.42 })
  );
  phoneBody.position.y = 0.77;
  const dial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14),
    new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.35 })
  );
  dial.rotation.x = 0.35;
  dial.position.set(0, 0.84, 0.07);
  const handset = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.07, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x264838, roughness: 0.38 })
  );
  handset.position.set(0, 0.89, -0.05);
  const phoneBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 10, 10),
    new THREE.MeshStandardMaterial({
      color: petJustGreeted ? 0xff7b54 : 0xe5c165,
      emissive: new THREE.Color(petJustGreeted ? 0xe45a35 : 0x553b12),
      emissiveIntensity: petJustGreeted ? 1.8 : 0.4,
      roughness: 0.3,
    })
  );
  phoneBeacon.position.set(0.11, 0.86, 0.08);
  group.add(phoneBody, dial, handset, phoneBeacon);

  group.position.set(-3.45, 0, 1.45);
  group.rotation.y = 0.45;
  enableShadows(group, true, true);
  tagHierarchy(group, {
    interactType: 'telephone',
    label: petJustGreeted
      ? 'Telephone · Play host voice greeting'
      : 'Vintage Telephone & Tape',
  });
  return group;
}
