import * as THREE from 'three';
import { TextureLibrary } from './textures';
import { BoxCollider, SpawnPoint } from './types';

export interface FlickerLight {
  light: THREE.PointLight;
  bulbMat?: THREE.MeshBasicMaterial;
  baseIntensity: number;
  phase: number;
  mode: 'buzz' | 'candle' | 'moon' | 'tv';
}

export interface HouseBuildResult {
  group: THREE.Group;
  colliders: BoxCollider[];
  raycastMeshes: THREE.Mesh[];
  spawnPoints: SpawnPoint[];
  pickupSpots: SpawnPoint[];
  flickerLights: FlickerLight[];
  updateHouse: (time: number, dt: number) => void;
  clockPendulum: THREE.Object3D;
  tvScreenMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function buildWeirdHouse(tex: TextureLibrary): HouseBuildResult {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const raycastMeshes: THREE.Mesh[] = [];
  const flickerLights: FlickerLight[] = [];
  const disposables: { dispose: () => void }[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Materials — physically balanced, dark atmospheric house surfaces
  const woodFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.woodFloor,
      bumpMap: tex.woodFloorBump,
      bumpScale: 0.04,
      roughnessMap: tex.woodFloorRough,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  tex.woodFloor.repeat.set(6, 6);
  tex.woodFloorBump.repeat.set(6, 6);
  tex.woodFloorRough.repeat.set(6, 6);

  const concreteFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.concreteFloor,
      bumpMap: tex.concreteFloorBump,
      bumpScale: 0.06,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );
  tex.concreteFloor.repeat.set(7, 3);
  tex.concreteFloorBump.repeat.set(7, 3);

  const diningTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.checkeredTile,
      roughnessMap: tex.checkeredTileRough,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  tex.checkeredTile.repeat.set(4, 6);
  tex.checkeredTileRough.repeat.set(4, 6);

  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.plasterCeiling,
      bumpMap: tex.plasterCeilingBump,
      bumpScale: 0.03,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  tex.plasterCeiling.repeat.set(8, 8);
  tex.plasterCeilingBump.repeat.set(8, 8);

  const greenWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.greenWallpaper,
      bumpMap: tex.greenWallpaperBump,
      bumpScale: 0.03,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  tex.greenWallpaper.repeat.set(2, 1);
  tex.greenWallpaperBump.repeat.set(2, 1);

  const crimsonWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.crimsonWallpaper,
      bumpMap: tex.crimsonWallpaperBump,
      bumpScale: 0.03,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  tex.crimsonWallpaper.repeat.set(2, 1);
  tex.crimsonWallpaperBump.repeat.set(2, 1);

  const concreteWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.concreteFloor,
      bumpMap: tex.concreteFloorBump,
      bumpScale: 0.04,
      roughness: 0.95,
      metalness: 0.05,
    }),
  );

  const darkWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.darkWood,
      bumpMap: tex.darkWoodBump,
      bumpScale: 0.03,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );

  const baseboardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a120d,
      roughness: 0.65,
      metalness: 0.05,
    }),
  );

  const rustedMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.rustedMetal,
      roughnessMap: tex.rustedMetalRough,
      roughness: 0.62,
      metalness: 0.78,
    }),
  );

  const sofaMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: tex.fabricSofa,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b6c39,
      roughness: 0.35,
      metalness: 0.88,
    }),
  );

  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x202a2e,
      roughness: 0.14,
      metalness: 0.9,
      transparent: true,
      opacity: 0.65,
    }),
  );

  const wallHeight = 3.7;
  const wallT = 0.36;

  // Helper: add wall segment with collider and baseboard trim
  const addWall = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    mat: THREE.Material,
    h = wallHeight,
    thick = wallT,
    collide = true,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;

    const geo = trackGeo(new THREE.BoxGeometry(thick, h, len + thick * 0.5));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, h / 2, cz);
    mesh.rotation.y = angle;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
    raycastMeshes.push(mesh);

    // Baseboard molding
    const baseGeo = trackGeo(new THREE.BoxGeometry(thick + 0.06, 0.22, len + thick * 0.5));
    const base = new THREE.Mesh(baseGeo, baseboardMat);
    base.position.set(cx, 0.11, cz);
    base.rotation.y = angle;
    base.receiveShadow = true;
    group.add(base);

    // Crown molding
    const crownGeo = trackGeo(new THREE.BoxGeometry(thick + 0.08, 0.14, len + thick * 0.5));
    const crown = new THREE.Mesh(crownGeo, baseboardMat);
    crown.position.set(cx, h - 0.07, cz);
    crown.rotation.y = angle;
    group.add(crown);

    if (collide) {
      const cos = Math.abs(Math.cos(angle));
      const sin = Math.abs(Math.sin(angle));
      const hx = (thick * cos + len * sin) / 2 + 0.04;
      const hz = (thick * sin + len * cos) / 2 + 0.04;
      colliders.push({
        minX: cx - hx,
        maxX: cx + hx,
        minZ: cz - hz,
        maxZ: cz + hz,
      });
    }
    return mesh;
  };

  // Helper: solid furniture collider
  const addSolidBox = (cx: number, cz: number, w: number, d: number, maxY = 2.0) => {
    colliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      maxY,
    });
  };

  // Helper: framed eerie painting
  const addPainting = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    paintTex: THREE.CanvasTexture,
    w = 1.15,
    h = 1.45,
    tiltZ = 0,
    upsideDown = false,
  ) => {
    const frameGroup = new THREE.Group();
    frameGroup.position.set(x, y, z);
    frameGroup.rotation.set(0, rotY, tiltZ);

    const backing = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.08)),
      darkWoodMat,
    );
    frameGroup.add(backing);

    const canvasMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: paintTex,
        roughness: 0.58,
        metalness: 0.04,
      }),
    );
    const canvasMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), canvasMat);
    canvasMesh.position.z = 0.045;
    if (upsideDown) canvasMesh.rotation.z = Math.PI;
    frameGroup.add(canvasMesh);

    group.add(frameGroup);
  };

  // Helper: crooked/closed wooden door prop
  const addDoor = (x: number, z: number, rotY: number, ajar = 0, scaleY = 1, yOffset = 0, rotZ = 0) => {
    const dGroup = new THREE.Group();
    dGroup.position.set(x, yOffset, z);
    dGroup.rotation.set(0, rotY, rotZ);

    // Outer frame
    const frameL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 2.35 * scaleY, 0.22)), baseboardMat);
    frameL.position.set(-0.56, 1.175 * scaleY, 0);
    const frameR = frameL.clone();
    frameR.position.x = 0.56;
    const frameT = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.26, 0.14, 0.22)), baseboardMat);
    frameT.position.set(0, 2.35 * scaleY, 0);
    dGroup.add(frameL, frameR, frameT);

    // Hinged panel
    const pivot = new THREE.Group();
    pivot.position.set(-0.49, 0, 0);
    pivot.rotation.y = ajar;
    const leaf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.98, 2.26 * scaleY, 0.09)), darkWoodMat);
    leaf.position.set(0.49, 1.13 * scaleY, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    const knob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 10, 8)), brassMat);
    knob.position.set(0.86, 1.0 * scaleY, 0.08);
    pivot.add(leaf, knob);
    dGroup.add(pivot);

    group.add(dGroup);
    return dGroup;
  };

  // --- FLOORS & CEILINGS ---
  // Main living & foyer hardwood floor
  const mainFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(20, 16)), woodFloorMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.position.set(0, 0, 2.5);
  mainFloor.receiveShadow = true;
  group.add(mainFloor);
  raycastMeshes.push(mainFloor);

  // West Dining Hall checkered tile floor (slight Y offset +0.015 to avoid z-fighting)
  const diningFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.2, 15.2)), diningTileMat);
  diningFloor.rotation.x = -Math.PI / 2;
  diningFloor.position.set(-9.5, 0.015, 3.0);
  diningFloor.receiveShadow = true;
  group.add(diningFloor);
  raycastMeshes.push(diningFloor);

  // North Kitchen / Basement concrete annex floor
  const northFloor = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(27.4, 9.4)), concreteFloorMat);
  northFloor.rotation.x = -Math.PI / 2;
  northFloor.position.set(0, 0.01, -9.0);
  northFloor.receiveShadow = true;
  group.add(northFloor);
  raycastMeshes.push(northFloor);

  // Ceilings across whole house
  const ceiling = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(28, 25)), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, wallHeight, -1.5);
  ceiling.receiveShadow = true;
  group.add(ceiling);
  raycastMeshes.push(ceiling);

  // Heavy exposed ceiling beams (adds silhouette & shadow depth)
  const beamGeo = trackGeo(new THREE.BoxGeometry(27.4, 0.24, 0.28));
  for (let z = -12; z <= 9; z += 3.5) {
    const beam = new THREE.Mesh(beamGeo, baseboardMat);
    beam.position.set(0, wallHeight - 0.12, z);
    group.add(beam);
  }

  // --- OUTER PERIMETER WALLS ---
  addWall(-13.5, 10.5, 13.5, 10.5, greenWallMat); // South outer
  addWall(-13.5, -13.5, 13.5, -13.5, concreteWallMat); // North outer
  addWall(-13.5, -13.5, -13.5, 10.5, greenWallMat); // West outer
  addWall(13.5, -13.5, 13.5, 10.5, crimsonWallMat); // East outer

  // --- INTERIOR WALLS (Wide doorways >= 3.2m for smooth horror combat) ---
  // North annex divider wall (z = -4.5) with 3 wide doorways:
  // West (-10.6..-7.4), Center (-2.0..2.0), East (7.4..10.6)
  addWall(-13.5, -4.5, -10.6, -4.5, concreteWallMat);
  addWall(-7.4, -4.5, -2.0, -4.5, greenWallMat);
  addWall(2.0, -4.5, 7.4, -4.5, crimsonWallMat);
  addWall(10.6, -4.5, 13.5, -4.5, crimsonWallMat);

  // West Dining Hall divider (x = -5.5) with doorway at z: -1.7..1.7 and south arch z: 6.2..9.0
  addWall(-5.5, -4.5, -5.5, -1.7, greenWallMat);
  addWall(-5.5, 1.7, -5.5, 6.2, greenWallMat);
  addWall(-5.5, 9.0, -5.5, 10.5, greenWallMat);

  // East Uncanny Hallway divider (x = 5.5) with doorway at z: -1.8..1.8 and south doorway z: 6.2..9.0
  addWall(5.5, -4.5, 5.5, -1.8, crimsonWallMat);
  addWall(5.5, 1.8, 5.5, 6.2, crimsonWallMat);
  addWall(5.5, 9.0, 5.5, 10.5, crimsonWallMat);

  // Foyer / Living room partition (z = 4.5) with wide central opening (x: -2.2..2.2)
  addWall(-5.5, 4.5, -2.2, 4.5, greenWallMat);
  addWall(2.2, 4.5, 5.5, 4.5, greenWallMat);

  // East corridor internal baffle (makes East side feel like a creepy winding hallway!)
  addWall(9.5, -1.0, 9.5, 6.5, crimsonWallMat);

  // North Annex concrete support pillars
  const pillarGeo = trackGeo(new THREE.BoxGeometry(0.55, wallHeight, 0.55));
  for (const [px, pz] of [[-5.5, -9.0], [5.5, -9.0]]) {
    const pillar = new THREE.Mesh(pillarGeo, concreteWallMat);
    pillar.position.set(px, wallHeight / 2, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
    raycastMeshes.push(pillar);
    addSolidBox(px, pz, 0.62, 0.62, wallHeight);
  }

  // --- FOYER PROPS (Spawn Room: eerie first impression!) ---
  // Boarded-up Front Door
  addDoor(0, 10.3, Math.PI, 0);
  for (const [by, rot] of [[0.7, 0.08], [1.25, -0.11], [1.82, 0.05]]) {
    const plank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 0.16, 0.06)), darkWoodMat);
    plank.position.set(0, by, 10.16);
    plank.rotation.z = rot;
    group.add(plank);
  }

  // Foyer worn rug (with subtle Y offset)
  const rugMat = trackMat(new THREE.MeshStandardMaterial({ map: tex.rugTexture, roughness: 0.96, metalness: 0 }));
  const foyerRug = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(3.2, 1.8)), rugMat);
  foyerRug.rotation.x = -Math.PI / 2;
  foyerRug.position.set(0, 0.025, 7.6);
  foyerRug.receiveShadow = true;
  group.add(foyerRug);

  // WEIRD RUG creeping halfway up the hallway wall in the East Hallway!
  const creepRug1 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.9, 5.2)), rugMat);
  creepRug1.rotation.x = -Math.PI / 2;
  creepRug1.position.set(7.5, 0.025, 2.0);
  group.add(creepRug1);
  const creepRugWall = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.9, 2.2)), rugMat);
  creepRugWall.rotation.y = Math.PI / 2;
  creepRugWall.position.set(5.72, 1.1, 2.0);
  group.add(creepRugWall);

  // Leaning Grandfather Clock (tilted 6.5° for unsettling weird-house vibe!)
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-4.65, 0, 9.6);
  clockGroup.rotation.set(0.02, Math.PI * 0.25, -0.11);
  const clockBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 0.5, 0.48)), darkWoodMat);
  clockBase.position.y = 0.25;
  const clockBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.58, 1.45, 0.36)), darkWoodMat);
  clockBody.position.y = 1.22;
  const clockHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.74, 0.62, 0.44)), darkWoodMat);
  clockHead.position.y = 2.2;
  const clockFace = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.22, 20)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xbcb098, roughness: 0.7 })),
  );
  clockFace.position.set(0, 2.2, 0.23);
  const clockGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.38, 1.05)), glassMat);
  clockGlass.position.set(0, 1.25, 0.19);
  const clockPendulum = new THREE.Group();
  clockPendulum.position.set(0, 1.72, 0.12);
  const pendRod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.7, 0.02)), brassMat);
  pendRod.position.y = -0.35;
  const pendBob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14)), brassMat);
  pendBob.rotation.x = Math.PI / 2;
  pendBob.position.y = -0.7;
  clockPendulum.add(pendRod, pendBob);
  clockGroup.add(clockBase, clockBody, clockHead, clockFace, clockGlass, clockPendulum);
  group.add(clockGroup);
  addSolidBox(-4.65, 9.6, 0.9, 0.9, 2.6);

  // Coat Rack in foyer
  const rack = new THREE.Group();
  rack.position.set(4.5, 0, 9.4);
  const rPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.05, 1.85, 8)), darkWoodMat);
  rPole.position.y = 0.925;
  const rFoot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.34, 0.14, 8)), darkWoodMat);
  rFoot.position.y = 0.07;
  const rHook1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.04, 0.04)), brassMat);
  rHook1.position.y = 1.74;
  const rHook2 = rHook1.clone();
  rHook2.rotation.y = Math.PI / 2;
  rack.add(rPole, rFoot, rHook1, rHook2);
  group.add(rack);

  // Crooked paintings in foyer & house
  addPainting(-3.8, 1.95, 4.72, 0, tex.paintingPortrait, 1.0, 1.3, 0.14);
  addPainting(3.8, 1.95, 4.72, 0, tex.paintingFigure, 1.0, 1.35, -0.09);
  addPainting(-13.28, 1.9, 1.5, Math.PI / 2, tex.paintingLandscape, 1.3, 1.05, 0.06, true); // upside down!
  addPainting(13.28, 1.85, 3.2, -Math.PI / 2, tex.paintingPortrait, 1.05, 1.35, -0.18);
  addPainting(9.28, 1.85, 2.8, -Math.PI / 2, tex.paintingFigure, 0.95, 1.25, 0.11);
  addPainting(-4.5, 2.0, -4.28, 0, tex.paintingLandscape, 1.2, 1.0, -0.08);

  // --- WEIRD LIVING ROOM (Center) ---
  // Dusty floral sofa (offset slightly crooked)
  const sofa = new THREE.Group();
  sofa.position.set(-2.9, 0, -1.8);
  sofa.rotation.y = 0.55;
  const sSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 0.42, 0.85)), sofaMat);
  sSeat.position.y = 0.34;
  sSeat.castShadow = true;
  sSeat.receiveShadow = true;
  const sBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 0.68, 0.24)), sofaMat);
  sBack.position.set(0, 0.72, -0.31);
  const sArmL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.58, 0.85)), sofaMat);
  sArmL.position.set(-0.96, 0.46, 0);
  const sArmR = sArmL.clone();
  sArmR.position.x = 0.96;
  sofa.add(sSeat, sBack, sArmL, sArmR);
  group.add(sofa);
  addSolidBox(-2.9, -1.8, 1.9, 1.4, 1.1);

  // Low coffee table near sofa (leaves wide central fighting lane!)
  const cTable = new THREE.Group();
  cTable.position.set(-2.2, 0, -0.2);
  cTable.rotation.y = 0.48;
  const ctTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.08, 0.62)), darkWoodMat);
  ctTop.position.y = 0.42;
  ctTop.castShadow = true;
  ctTop.receiveShadow = true;
  cTable.add(ctTop);
  for (const [lx, lz] of [[-0.48, -0.22], [0.48, -0.22], [-0.48, 0.22], [0.48, 0.22]]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.42, 0.08)), darkWoodMat);
    leg.position.set(lx, 0.21, lz);
    cTable.add(leg);
  }
  group.add(cTable);
  addSolidBox(-2.2, -0.2, 1.1, 0.7, 0.5);

  // Old CRT Television emitting faint cold static glow in East-North corner of Living Room
  const tvStand = new THREE.Group();
  tvStand.position.set(3.9, 0, -3.2);
  tvStand.rotation.y = -0.78;
  const tvCab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.65, 0.65)), darkWoodMat);
  tvCab.position.y = 0.325;
  const tvBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.84, 0.66, 0.6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x22201e, roughness: 0.78, metalness: 0.2 })),
  );
  tvBody.position.y = 0.98;
  const tvScreenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: tex.tvStaticTex,
      color: 0x99b8cc,
    }),
  );
  const tvScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.64, 0.48)), tvScreenMat);
  tvScreen.position.set(0, 0.98, 0.31);
  // Rabbit-ear antennas
  const antL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.55, 6)), brassMat);
  antL.position.set(-0.14, 1.52, 0);
  antL.rotation.z = 0.42;
  const antR = antL.clone();
  antR.position.x = 0.14;
  antR.rotation.z = -0.42;
  tvStand.add(tvCab, tvBody, tvScreen, antL, antR);
  group.add(tvStand);
  addSolidBox(3.9, -3.2, 1.2, 1.0, 1.4);

  const tvLight = new THREE.PointLight(0x6da4cc, 1.6, 7.5, 1.8);
  tvLight.position.set(3.4, 1.2, -2.7);
  group.add(tvLight);
  flickerLights.push({
    light: tvLight,
    baseIntensity: 1.45,
    phase: 1.7,
    mode: 'tv',
  });

  // WEIRD HIGH SIDEWAYS DOOR mounted near the Living Room ceiling!
  addDoor(-5.25, 3.6, Math.PI / 2, 0.18, 0.85, 2.35, Math.PI / 2);

  // Blocked miniature stairs rising eerie-high on Living Room South-East wall
  const stairGroup = new THREE.Group();
  stairGroup.position.set(4.1, 0, 2.9);
  for (let i = 0; i < 6; i++) {
    const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.24, 0.42)), darkWoodMat);
    step.position.set(0, 0.12 + i * 0.24, -i * 0.34);
    stairGroup.add(step);
  }
  const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.08, 2.4)), darkWoodMat);
  rail.position.set(-0.7, 1.45, -0.8);
  rail.rotation.x = 0.62;
  stairGroup.add(rail);
  group.add(stairGroup);
  addSolidBox(4.1, 2.4, 1.7, 2.1, 1.8);

  // Flickering Bare Pendant Bulb in Living Room (iconic horror shadow silhouette!)
  const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.15, 6)), baseboardMat);
  cord.position.set(0, wallHeight - 0.575, 0);
  group.add(cord);
  const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffd7a3 }));
  const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.085, 10, 8)), bulbMat);
  bulb.position.set(0, wallHeight - 1.18, 0);
  group.add(bulb);
  const livingLight = new THREE.PointLight(0xffcb88, 2.8, 12.5, 1.8);
  livingLight.position.set(0, wallHeight - 1.32, 0);
  group.add(livingLight);
  flickerLights.push({
    light: livingLight,
    bulbMat,
    baseIntensity: 2.6,
    phase: 0.4,
    mode: 'buzz',
  });

  // Dim Foyer wall sconce (gives weak silhouette on spawn so player sees the creepy room immediately)
  const foyerBulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffb878 }));
  const foyerBulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.06, 8, 6)), foyerBulbMat);
  foyerBulb.position.set(0, 2.95, 9.8);
  group.add(foyerBulb);
  const foyerLight = new THREE.PointLight(0xffb470, 1.5, 8.5, 2.0);
  foyerLight.position.set(0, 2.85, 9.2);
  group.add(foyerLight);
  flickerLights.push({
    light: foyerLight,
    bulbMat: foyerBulbMat,
    baseIntensity: 1.45,
    phase: 3.1,
    mode: 'buzz',
  });

  // --- WEST DINING HALL ---
  // Long mahogany dining table
  const dTable = new THREE.Group();
  dTable.position.set(-9.6, 0, 2.8);
  const dtTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 0.1, 4.4)), darkWoodMat);
  dtTop.position.y = 0.82;
  dtTop.castShadow = true;
  dtTop.receiveShadow = true;
  dTable.add(dtTop);
  for (const [lx, lz] of [[-0.82, -1.9], [0.82, -1.9], [-0.82, 1.9], [0.82, 1.9]]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.82, 0.14)), darkWoodMat);
    leg.position.set(lx, 0.41, lz);
    dTable.add(leg);
  }
  // Flickering candle stub on dining table
  const candle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.04, 0.045, 0.2, 8)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xc8bfa8, roughness: 0.7 })),
  );
  candle.position.set(0.15, 0.96, -0.4);
  const flameMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffaa44 }));
  const flame = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.035, 6, 6)), flameMat);
  flame.scale.set(0.8, 1.8, 0.8);
  flame.position.set(0.15, 1.1, -0.4);
  dTable.add(candle, flame);
  group.add(dTable);
  addSolidBox(-9.6, 2.8, 2.15, 4.55, 1.0);

  const candleLight = new THREE.PointLight(0xff8e36, 1.35, 7.2, 1.9);
  candleLight.position.set(-9.45, 1.35, 2.4);
  group.add(candleLight);
  flickerLights.push({
    light: candleLight,
    bulbMat: flameMat,
    baseIntensity: 1.3,
    phase: 2.2,
    mode: 'candle',
  });

  // Helper: wooden chair
  const makeChair = () => {
    const ch = new THREE.Group();
    const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.06, 0.46)), darkWoodMat);
    seat.position.y = 0.46;
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.56, 0.06)), darkWoodMat);
    back.position.set(0, 0.74, -0.2);
    ch.add(seat, back);
    for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.46, 0.05)), darkWoodMat);
      leg.position.set(lx, 0.23, lz);
      ch.add(leg);
    }
    return ch;
  };

  // Normal + overturned chairs
  const ch1 = makeChair();
  ch1.position.set(-11.0, 0, 2.0);
  ch1.rotation.y = Math.PI / 2 + 0.12;
  group.add(ch1);
  const ch2 = makeChair();
  ch2.position.set(-8.1, 0.22, 4.1);
  ch2.rotation.set(Math.PI / 2 - 0.1, 0.4, 0.9); // knocked over
  group.add(ch2);

  // WEIRD UPSIDE-DOWN CHAIR hanging from the Dining Hall ceiling!
  const weirdChair = makeChair();
  weirdChair.position.set(-9.5, wallHeight - 0.04, 1.5);
  weirdChair.rotation.set(Math.PI, 0.5, 0.08);
  group.add(weirdChair);

  // --- EAST UNCANNY HALLWAY ---
  // Repeated slightly misaligned doors along the East crimson wall
  addDoor(13.28, -2.5, -Math.PI / 2, 0.22, 1.0, 0, 0.02);
  addDoor(13.28, 1.2, -Math.PI / 2, 0.0, 1.08, 0, -0.04);
  addDoor(13.28, 5.4, -Math.PI / 2, 0.35, 0.92, 0, 0.05);
  addDoor(13.28, 8.6, -Math.PI / 2, 0.0, 1.0, 0, -0.02);

  // Faint crimson dying sconce at far end of East Hallway
  const hallBulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff5a3c }));
  const hallBulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.06, 8, 6)), hallBulbMat);
  hallBulb.position.set(11.5, 2.9, 9.9);
  group.add(hallBulb);
  const hallLight = new THREE.PointLight(0xff5232, 1.25, 8.5, 2.0);
  hallLight.position.set(11.5, 2.8, 9.2);
  group.add(hallLight);
  flickerLights.push({
    light: hallLight,
    bulbMat: hallBulbMat,
    baseIntensity: 1.2,
    phase: 4.5,
    mode: 'buzz',
  });

  // Cracked Mirror on east baffle wall
  const mirrorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 1.85, 0.95)), darkWoodMat);
  mirrorFrame.position.set(9.72, 1.55, 4.6);
  const mirrorGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.76, 1.66)), glassMat);
  mirrorGlass.rotation.y = Math.PI / 2;
  mirrorGlass.position.set(9.79, 1.55, 4.6);
  group.add(mirrorFrame, mirrorGlass);

  // --- NORTH KITCHEN / BASEMENT ANNEX ---
  // Rusted metal counter
  const counter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.95, 0.95)), rustedMetalMat);
  counter.position.set(-4.2, 0.475, -12.8);
  counter.castShadow = true;
  counter.receiveShadow = true;
  group.add(counter);
  addSolidBox(-4.2, -12.8, 4.9, 1.05, 1.0);

  // Rusted metal counter east side
  const counterE = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.95, 0.95)), rustedMetalMat);
  counterE.position.set(5.2, 0.475, -12.8);
  group.add(counterE);
  addSolidBox(5.2, -12.8, 3.9, 1.05, 1.0);

  // Old rusted refrigerator slightly ajar
  const fridge = new THREE.Group();
  fridge.position.set(-11.4, 0, -12.6);
  const fBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 2.05, 0.92)), rustedMetalMat);
  fBody.position.y = 1.025;
  const fDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.02, 1.98, 0.08)), rustedMetalMat);
  fDoor.position.set(-0.5, 1.025, 0.48);
  fDoor.rotation.y = -0.35;
  fridge.add(fBody, fDoor);
  group.add(fridge);
  addSolidBox(-11.4, -12.6, 1.2, 1.2, 2.1);

  // Boarded-up cold moonlight window in North wall (gives haunting blue silhouette across annex)
  const winGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x3f5b7a }));
  const winPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.4, 1.2)), winGlowMat);
  winPlane.position.set(0, 2.25, -13.28);
  group.add(winPlane);
  for (let b = 0; b < 4; b++) {
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.7, 0.16, 0.07)), darkWoodMat);
    board.position.set(0, 1.85 + b * 0.27, -13.18);
    board.rotation.z = (b % 2 === 0 ? 1 : -1) * 0.07;
    group.add(board);
  }
  const moonLight = new THREE.PointLight(0x4a7099, 2.1, 13.0, 1.7);
  moonLight.position.set(0, 2.2, -12.0);
  group.add(moonLight);
  flickerLights.push({
    light: moonLight,
    baseIntensity: 2.0,
    phase: 0.9,
    mode: 'moon',
  });

  // Hanging chains from ceiling in North Annex
  const chainMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.45, metalness: 0.85 }));
  for (const [cx, cz, len] of [[-2.4, -8.8, 1.4], [2.6, -9.4, 1.75], [-8.8, -10.5, 1.2]]) {
    const chain = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, len, 6)), chainMat);
    chain.position.set(cx, wallHeight - len / 2, cz);
    group.add(chain);
  }

  // Scattered debris crates (add depth without blocking corridors)
  const crateGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.65, 0.75));
  const cratePositions: [number, number, number][] = [
    [12.3, -12.2, 0.25],
    [11.4, -12.3, -0.35],
    [-12.4, 9.3, 0.4],
  ];
  for (const [cx, cz, rot] of cratePositions) {
    const crate = new THREE.Mesh(crateGeo, darkWoodMat);
    crate.position.set(cx, 0.325, cz);
    crate.rotation.y = rot;
    crate.castShadow = true;
    crate.receiveShadow = true;
    group.add(crate);
    addSolidBox(cx, cz, 0.85, 0.85, 0.7);
  }

  // --- SPAWN POINTS (dark corners far from foyer spawn) ---
  const spawnPoints: SpawnPoint[] = [
    { x: -11.8, z: -10.2 },
    { x: -9.5, z: -8.0 },
    { x: -2.0, z: -10.5 },
    { x: 2.5, z: -10.8 },
    { x: 11.4, z: -9.6 },
    { x: 11.6, z: -1.8 },
    { x: 11.8, z: 7.4 },
    { x: -11.8, z: -1.8 },
    { x: -11.6, z: 7.6 },
    { x: 7.4, z: -2.6 },
    { x: 7.4, z: 8.0 },
    { x: -7.5, z: -2.5 },
  ];

  const pickupSpots: SpawnPoint[] = [
    { x: -11.6, z: 4.8 },
    { x: -7.2, z: -11.4 },
    { x: 2.2, z: -11.0 },
    { x: 11.6, z: 3.4 },
    { x: 7.5, z: 7.5 },
    { x: -2.8, z: 2.6 },
    { x: 3.4, z: 0.8 },
  ];

  // Static TV flicker timer
  let tvTimer = 0;

  const updateHouse = (time: number, dt: number) => {
    // Tick leaning grandfather clock pendulum
    clockPendulum.rotation.z = Math.sin(time * 2.2) * 0.24;

    // Update CRT static canvas occasionally (fast & crisp pixelated snow)
    tvTimer += dt;
    if (tvTimer > 0.09) {
      tvTimer = 0;
      const ctx = tex.tvStaticCtx;
      const img = ctx.createImageData(64, 48);
      const d = img.data;
      const band = Math.floor((time * 22) % 48);
      for (let y = 0; y < 48; y++) {
        const bandBoost = Math.abs(y - band) < 3 ? 65 : 0;
        for (let x = 0; x < 64; x++) {
          const i = (y * 64 + x) * 4;
          const v = Math.min(255, Math.random() * 115 + bandBoost);
          d[i] = v * 0.72;
          d[i + 1] = v * 0.88;
          d[i + 2] = v;
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      tex.tvStaticTex.needsUpdate = true;
    }

    // Flicker house lights realistically
    for (const fl of flickerLights) {
      let mult = 1;
      if (fl.mode === 'buzz') {
        const n = Math.sin(time * 13.7 + fl.phase) * Math.sin(time * 29.3 + fl.phase * 2.1);
        const drop = Math.sin(time * 1.45 + fl.phase) > 0.82 ? 0.14 : 1.0;
        mult = drop * (n > 0.65 ? 0.35 : 0.85 + Math.sin(time * 43 + fl.phase) * 0.12);
      } else if (fl.mode === 'candle') {
        mult = 0.78 + Math.sin(time * 9.3 + fl.phase) * 0.14 + Math.sin(time * 21.1) * 0.09;
      } else if (fl.mode === 'tv') {
        mult = 0.72 + Math.random() * 0.36;
      } else if (fl.mode === 'moon') {
        mult = 0.92 + Math.sin(time * 0.6) * 0.08;
      }
      fl.light.intensity = fl.baseIntensity * mult;
      if (fl.bulbMat) {
        fl.bulbMat.color.setScalar(0.35 + mult * 0.65);
      }
    }
  };

  return {
    group,
    colliders,
    raycastMeshes,
    spawnPoints,
    pickupSpots,
    flickerLights,
    updateHouse,
    clockPendulum,
    tvScreenMat,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
