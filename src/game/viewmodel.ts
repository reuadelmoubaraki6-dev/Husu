import * as THREE from 'three';
import { TextureLibrary } from './textures';

export interface ViewmodelRig {
  root: THREE.Group;
  gunGroup: THREE.Group;
  slideMesh: THREE.Mesh;
  muzzleFlash: THREE.Group;
  muzzleLight: THREE.PointLight;
  flashlight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  bounceLight: THREE.PointLight;
  triggerShot: () => void;
  setFlashlight: (on: boolean) => void;
  update: (
    dt: number,
    moveSpeed: number,
    sprinting: boolean,
    aiming: boolean,
    reloading: boolean,
    reloadProgress: number,
    lookDeltaX: number,
    lookDeltaY: number,
    dangerFlicker: number,
  ) => void;
  dispose: () => void;
}

export function createViewmodel(camera: THREE.PerspectiveCamera, tex: TextureLibrary): ViewmodelRig {
  const root = new THREE.Group();
  camera.add(root);

  const gunGroup = new THREE.Group();
  root.add(gunGroup);

  const disposables: { dispose: () => void }[] = [];
  const tGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Realistic PBR blued-steel slide & matte polymer grip
  const steelMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4046,
      roughness: 0.28,
      metalness: 0.92,
    }),
  );
  const darkSteelMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2124,
      roughness: 0.42,
      metalness: 0.82,
    }),
  );
  const polymerMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x171718,
      roughness: 0.86,
      metalness: 0.08,
    }),
  );
  const sightGlowMat = tMat(
    new THREE.MeshBasicMaterial({
      color: 0x7aff9a, // tritium green night-sight dots!
      fog: false,
    }),
  );
  const gloveMat = tMat(
    new THREE.MeshStandardMaterial({
      color: 0x26211d,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );

  // Lower polymer frame
  const frame = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.052, 0.052, 0.28)), polymerMat);
  frame.position.set(0, -0.012, -0.08);
  gunGroup.add(frame);

  // Grip (angled)
  const grip = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.048, 0.16, 0.072)), polymerMat);
  grip.position.set(0, -0.095, 0.03);
  grip.rotation.x = 0.24;
  gunGroup.add(grip);

  // Trigger guard
  const tGuard = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.018, 0.035, 0.075)), polymerMat);
  tGuard.position.set(0, -0.055, -0.032);
  gunGroup.add(tGuard);

  // Moving metallic slide
  const slideMesh = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.054, 0.058, 0.265)), steelMat);
  slideMesh.position.set(0, 0.036, -0.085);
  gunGroup.add(slideMesh);

  // Barrel tip extending slightly forward
  const barrel = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 10)), darkSteelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.034, -0.22);
  gunGroup.add(barrel);

  // Ejection port accent
  const port = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.057, 0.02, 0.058)), darkSteelMat);
  port.position.set(0.002, 0.046, -0.04);
  gunGroup.add(port);

  // Tritium glowing rear & front sights (huge help in pitch darkness!)
  const rearL = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.008, 0.008, 0.008)), sightGlowMat);
  rearL.position.set(-0.015, 0.07, 0.03);
  const rearR = rearL.clone();
  rearR.position.x = 0.015;
  const frontSight = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.007, 0.009, 0.007)), sightGlowMat);
  frontSight.position.set(0, 0.07, -0.2);
  gunGroup.add(rearL, rearR, frontSight);

  // Under-barrel tactical flashlight housing
  const railLight = new THREE.Mesh(tGeo(new THREE.CylinderGeometry(0.019, 0.016, 0.11, 10)), darkSteelMat);
  railLight.rotation.x = Math.PI / 2;
  railLight.position.set(0, -0.036, -0.175);
  const lensMat = tMat(new THREE.MeshBasicMaterial({ color: 0xfff5dc, fog: false }));
  const lens = new THREE.Mesh(tGeo(new THREE.CircleGeometry(0.016, 10)), lensMat);
  lens.position.set(0, -0.036, -0.232);
  lens.rotation.y = Math.PI;
  gunGroup.add(railLight, lens);

  // Right gloved hand gripping pistol
  const handR = new THREE.Mesh(tGeo(new THREE.BoxGeometry(0.075, 0.09, 0.12)), gloveMat);
  handR.position.set(0.01, -0.11, 0.035);
  handR.rotation.x = 0.18;
  gunGroup.add(handR);

  // Muzzle Flash burst group
  const muzzleFlash = new THREE.Group();
  muzzleFlash.position.set(0, 0.034, -0.32);
  muzzleFlash.visible = false;
  const flashMat = tMat(
    new THREE.SpriteMaterial({
      map: tex.muzzleGlow,
      color: 0xffd27a,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  const flashSprite = new THREE.Sprite(flashMat);
  flashSprite.scale.set(0.32, 0.32, 1);
  muzzleFlash.add(flashSprite);
  const flashCone = new THREE.Mesh(
    tGeo(new THREE.ConeGeometry(0.06, 0.24, 6)),
    tMat(new THREE.MeshBasicMaterial({ color: 0xffb84a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })),
  );
  flashCone.rotation.x = -Math.PI / 2;
  flashCone.position.z = -0.1;
  muzzleFlash.add(flashCone);
  gunGroup.add(muzzleFlash);

  // Dynamic muzzle blast PointLight (illuminates the entire dark house briefly on fire!)
  const muzzleLight = new THREE.PointLight(0xffb852, 0, 18, 1.4);
  muzzleLight.position.set(0, 0.06, -0.45);
  gunGroup.add(muzzleLight);

  // Powerful Tactical Flashlight SpotLight
  const flashlight = new THREE.SpotLight(0xfff2d6, 44, 34, 0.5, 0.58, 1.22);
  flashlight.position.set(0.08, -0.08, -0.12);
  flashlight.castShadow = true;
  flashlight.shadow.mapSize.set(1024, 1024);
  flashlight.shadow.bias = -0.0006;
  flashlight.shadow.normalBias = 0.02;
  flashlight.shadow.camera.near = 0.15;
  flashlight.shadow.camera.far = 34;
  camera.add(flashlight);

  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0.04, -0.05, -10);
  camera.add(flashlightTarget);
  flashlight.target = flashlightTarget;

  // Close-range indirect bounce light when flashlight is ON (makes dark walls around beam feel realistic!)
  const bounceLight = new THREE.PointLight(0xffedd2, 2.9, 7.5, 1.8);
  bounceLight.position.set(0, 0, -0.6);
  camera.add(bounceLight);

  // Animation state
  let recoilKick = 0;
  let slideKick = 0;
  let flashTimer = 0;
  let bobPhase = 0;
  let swayX = 0;
  let swayY = 0;
  let flashlightOn = true;

  const hipPos = new THREE.Vector3(0.24, -0.22, -0.4);
  const adsPos = new THREE.Vector3(0, -0.072, -0.34);
  const currentPos = hipPos.clone();

  const triggerShot = () => {
    recoilKick = Math.min(1.4, recoilKick + 1.0);
    slideKick = 1.0;
    flashTimer = 0.055;
    muzzleFlash.visible = true;
    muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    const s = 0.85 + Math.random() * 0.4;
    muzzleFlash.scale.setScalar(s);
    muzzleLight.intensity = 14.5;
  };

  const setFlashlight = (on: boolean) => {
    flashlightOn = on;
    lensMat.color.setHex(on ? 0xfff5dc : 0x202224);
  };

  const update = (
    dt: number,
    moveSpeed: number,
    sprinting: boolean,
    aiming: boolean,
    reloading: boolean,
    reloadProgress: number,
    lookDeltaX: number,
    lookDeltaY: number,
    dangerFlicker: number,
  ) => {
    // Muzzle flash decay
    if (flashTimer > 0) {
      flashTimer -= dt;
      muzzleLight.intensity = Math.max(0, (flashTimer / 0.055) * 14.5);
      if (flashTimer <= 0) {
        muzzleFlash.visible = false;
        muzzleLight.intensity = 0;
      }
    }

    // Recoil spring recovery
    recoilKick = THREE.MathUtils.damp(recoilKick, 0, 14, dt);
    slideKick = THREE.MathUtils.damp(slideKick, 0, 22, dt);
    slideMesh.position.z = -0.085 + slideKick * 0.055;

    // Weapon sway from camera turning
    swayX = THREE.MathUtils.damp(swayX, THREE.MathUtils.clamp(-lookDeltaX * 0.0022, -0.04, 0.04), 10, dt);
    swayY = THREE.MathUtils.damp(swayY, THREE.MathUtils.clamp(lookDeltaY * 0.0022, -0.035, 0.035), 10, dt);

    // Walk bobbing
    const bobRate = sprinting ? 11.5 : 7.8;
    const bobAmt = Math.min(1, moveSpeed / 3.8) * (aiming ? 0.25 : 1.0);
    bobPhase += dt * bobRate * (bobAmt > 0.05 ? 1 : 0.2);
    const bobX = Math.cos(bobPhase) * 0.012 * bobAmt;
    const bobY = Math.abs(Math.sin(bobPhase)) * 0.014 * bobAmt;

    const target = aiming && !reloading ? adsPos : hipPos;
    currentPos.x = THREE.MathUtils.damp(currentPos.x, target.x, 14, dt);
    currentPos.y = THREE.MathUtils.damp(currentPos.y, target.y, 14, dt);
    currentPos.z = THREE.MathUtils.damp(currentPos.z, target.z, 14, dt);

    // Reload dip & cant
    let reloadY = 0;
    let reloadRotX = 0;
    let reloadRotZ = 0;
    if (reloading) {
      const arc = Math.sin(reloadProgress * Math.PI);
      reloadY = -arc * 0.22;
      reloadRotX = -arc * 0.55;
      reloadRotZ = arc * 0.32;
    }

    gunGroup.position.set(
      currentPos.x + bobX + swayX,
      currentPos.y - bobY + swayY + reloadY + recoilKick * 0.025,
      currentPos.z + recoilKick * 0.068,
    );
    gunGroup.rotation.set(
      recoilKick * 0.26 + reloadRotX - (sprinting && !aiming ? 0.14 : 0),
      swayX * 0.8 + (aiming ? 0 : 0.03),
      reloadRotZ + bobX * 0.8,
    );

    // Flashlight subtle horror flicker when damaged/stalked
    const flick = dangerFlicker > 0 && Math.random() < dangerFlicker * 0.55 ? 0.22 : 1.0;
    flashlight.intensity = flashlightOn ? 44 * flick : 0;
    bounceLight.intensity = flashlightOn ? 2.9 * flick : 0.18; // very tiny eyes-adjusted darkness glow when off
    flashlightTarget.position.x = THREE.MathUtils.damp(
      flashlightTarget.position.x,
      0.04 + swayX * 4.5,
      10,
      dt,
    );
    flashlightTarget.position.y = THREE.MathUtils.damp(
      flashlightTarget.position.y,
      -0.05 + swayY * 4.5,
      10,
      dt,
    );
  };

  return {
    root,
    gunGroup,
    slideMesh,
    muzzleFlash,
    muzzleLight,
    flashlight,
    flashlightTarget,
    bounceLight,
    triggerShot,
    setFlashlight,
    update,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
