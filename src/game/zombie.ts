import * as THREE from 'three';
import { TextureLibrary } from './textures';

export type ZombieKind = 'shambler' | 'stalker' | 'brute';

export interface ZombieActor {
  id: number;
  kind: ZombieKind;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  hitMeshes: THREE.Mesh[];
  eyeMat: THREE.MeshBasicMaterial;
  eyeHalos: THREE.Sprite[];
  flashMeshes: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  eyeLight: THREE.PointLight | null;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  state: 'chase' | 'windup' | 'recover' | 'dead';
  stateTimer: number;
  hitFlash: number;
  staggerTimer: number;
  walkPhase: number;
  groanTimer: number;
  deathTimer: number;
  deathSide: number;
}

let nextZombieId = 1;

export function createZombie(
  kind: ZombieKind,
  x: number,
  z: number,
  wave: number,
  tex: TextureLibrary,
  withEyeLight: boolean,
): ZombieActor {
  const id = nextZombieId++;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const scale = kind === 'brute' ? 1.24 : kind === 'stalker' ? 0.94 : 1.0 + (Math.random() - 0.5) * 0.1;
  group.scale.setScalar(scale);

  // Per-zombie materials so hit flashes & death fade don't leak across zombies
  const skinColor =
    kind === 'brute' ? 0x827d70 : kind === 'stalker' ? 0x5c6066 : 0x767c6e;
  const clothTex = kind === 'stalker' ? tex.zombieClothDark : tex.zombieCloth;

  const skinMat = new THREE.MeshStandardMaterial({
    map: tex.zombieSkin,
    color: skinColor,
    roughness: 0.78,
    metalness: 0.04,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    map: clothTex,
    color: kind === 'brute' ? 0x4b2f28 : kind === 'stalker' ? 0x1e2024 : 0x44423b,
    roughness: 0.92,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: kind === 'brute' ? 0x1f1d1b : 0x202226,
    roughness: 0.95,
    metalness: 0.02,
  });
  const bloodMat = new THREE.MeshStandardMaterial({
    color: 0x4c0b0b,
    roughness: 0.42,
    metalness: 0.08,
  });

  // Glowing red eyes — fog: false so they BURN through the pitch-black darkness!
  const eyeColor = kind === 'brute' ? 0xff2b0a : kind === 'stalker' ? 0xff0d2e : 0xff1111;
  const eyeMat = new THREE.MeshBasicMaterial({
    color: eyeColor,
    fog: false,
  });

  const flashMeshes = [skinMat, clothMat, pantsMat];
  const baseColors = flashMeshes.map((m) => m.color.clone());

  // Root tilt pivot for death fall & stagger
  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Legs (pivoted at hip y = 0.88)
  const legL = new THREE.Group();
  legL.position.set(-0.14, 0.88, 0);
  const thighL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.46, 0.2), pantsMat);
  thighL.position.y = -0.22;
  const shinL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.16), pantsMat);
  shinL.position.set(0, -0.64, 0.02);
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.26), bloodMat);
  bootL.position.set(0, -0.84, 0.06);
  legL.add(thighL, shinL, bootL);

  const legR = new THREE.Group();
  legR.position.set(0.14, 0.88, 0);
  const thighR = thighL.clone();
  const shinR = shinL.clone();
  const bootR = bootL.clone();
  legR.add(thighR, shinR, bootR);
  bodyPivot.add(legL, legR);

  // Torso (slightly hunched forward!)
  const torsoWidth = kind === 'brute' ? 0.56 : 0.44;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoWidth, 0.66, 0.28), clothMat);
  torso.position.set(0, 1.2, 0.04);
  torso.rotation.x = kind === 'stalker' ? 0.28 : 0.14;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // Bloodied chest gash accent
  const chestGash = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.06), bloodMat);
  chestGash.position.set(0.04, 1.26, 0.18);
  chestGash.rotation.z = -0.25;
  bodyPivot.add(chestGash);

  // Shoulders / tattered collar
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(torsoWidth + 0.12, 0.16, 0.3), clothMat);
  shoulder.position.set(0, 1.48, 0.06);
  bodyPivot.add(shoulder);

  // Arms (raised outward toward the player)
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * (torsoWidth * 0.5 + 0.1), 1.44, 0.06);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.36, 0.13), clothMat);
    upper.position.set(0, -0.16, 0.04);
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.38, 0.11), skinMat);
    forearm.position.set(0, -0.46, 0.16);
    forearm.rotation.x = -0.58;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.09), bloodMat);
    hand.position.set(0, -0.62, 0.28);
    arm.add(upper, forearm, hand);
    arm.rotation.x = -1.18 + side * 0.08;
    arm.rotation.z = side * -0.12;
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  bodyPivot.add(armL, armR);

  // Head Group (pivoted at neck)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.56, 0.1);
  headGroup.rotation.z = (Math.random() - 0.5) * 0.22; // creepy cocked head

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.16, 8), skinMat);
  neck.position.y = 0.04;
  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.32, 0.3), skinMat);
  cranium.position.set(0, 0.22, 0.02);
  cranium.castShadow = true;

  // Protruding slack jaw / bloodied mouth
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.18), bloodMat);
  jaw.position.set(0, 0.09, 0.11);
  jaw.rotation.x = 0.24;

  // Dark wispy hair cap
  const hair = new THREE.Mesh(
    new THREE.BoxGeometry(0.31, 0.1, 0.31),
    new THREE.MeshStandardMaterial({ color: 0x11100f, roughness: 0.98 }),
  );
  hair.position.set(0, 0.36, 0.01);

  // Recessed brow ridge so eyes look terrifying & sunken
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.055, 0.08), skinMat);
  brow.position.set(0, 0.29, 0.16);

  // GLOWING RED EYES (distinct orbs + soft additive glow sprites with fog: false)
  const eyeGeo = new THREE.SphereGeometry(kind === 'brute' ? 0.036 : 0.03, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.072, 0.235, 0.175);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.072, 0.235, 0.175);

  const eyeHaloMat = new THREE.SpriteMaterial({
    map: tex.redEyeGlow,
    color: eyeColor,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const haloL = new THREE.Sprite(eyeHaloMat);
  haloL.position.set(-0.072, 0.235, 0.195);
  haloL.scale.setScalar(kind === 'brute' ? 0.26 : 0.22);
  const haloR = new THREE.Sprite(eyeHaloMat);
  haloR.position.set(0.072, 0.235, 0.195);
  haloR.scale.setScalar(kind === 'brute' ? 0.26 : 0.22);

  headGroup.add(neck, cranium, jaw, hair, brow, eyeL, eyeR, haloL, haloR);
  bodyPivot.add(headGroup);

  // Optional tiny crimson point light so nearby zombies stain their own face & walls red!
  let eyeLight: THREE.PointLight | null = null;
  if (withEyeLight) {
    eyeLight = new THREE.PointLight(0xff1818, kind === 'brute' ? 1.15 : 0.78, 3.8, 2.0);
    eyeLight.position.set(0, 0.24, 0.34);
    headGroup.add(eyeLight);
  }

  // Dedicated invisible hitboxes for accurate, generous FPS shooting!
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const headHit = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.46), hitMat);
  headHit.position.set(0, 0.22, 0.04);
  headHit.userData = { zombieId: id, part: 'head' };
  headGroup.add(headHit);

  const bodyHit = new THREE.Mesh(new THREE.BoxGeometry(torsoWidth + 0.22, 1.38, 0.5), hitMat);
  bodyHit.position.set(0, 0.78, 0.04);
  bodyHit.userData = { zombieId: id, part: 'body' };
  bodyPivot.add(bodyHit);

  // Wave-scaled stats
  const waveMult = 1 + (wave - 1) * 0.14;
  const maxHp = Math.round(
    (kind === 'brute' ? 150 : kind === 'stalker' ? 52 : 76) * waveMult,
  );
  const speed =
    (kind === 'stalker' ? 3.55 : kind === 'brute' ? 1.65 : 2.15) *
    (1 + Math.min(0.45, (wave - 1) * 0.06));
  const damage = kind === 'brute' ? 28 : kind === 'stalker' ? 15 : 18;

  return {
    id,
    kind,
    group,
    bodyPivot,
    headGroup,
    armL,
    armR,
    legL,
    legR,
    hitMeshes: [headHit, bodyHit],
    eyeMat,
    eyeHalos: [haloL, haloR],
    flashMeshes,
    baseColors,
    eyeLight,
    x,
    z,
    yaw: 0,
    vx: 0,
    vz: 0,
    hp: maxHp,
    maxHp,
    speed,
    damage,
    radius: kind === 'brute' ? 0.52 : 0.4,
    state: 'chase',
    stateTimer: 0,
    hitFlash: 0,
    staggerTimer: 0,
    walkPhase: Math.random() * Math.PI * 2,
    groanTimer: 2 + Math.random() * 5,
    deathTimer: 0,
    deathSide: Math.random() > 0.5 ? 1 : -1,
  };
}

export function disposeZombie(z: ZombieActor) {
  z.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material.dispose();
    } else if (obj instanceof THREE.Sprite) {
      obj.material.dispose();
    }
  });
}
