import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HorrorAudio } from './audio';
import { buildWeirdHouse, HouseBuildResult } from './house';
import { createTextureLibrary, TextureLibrary } from './textures';
import {
  BoxCollider,
  GamePhase,
  GameSettings,
  HudSnapshot,
  PIXEL_PRESET_WIDTHS,
} from './types';
import { createViewmodel, ViewmodelRig } from './viewmodel';
import { createZombie, disposeZombie, ZombieActor, ZombieKind } from './zombie';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  spin: number;
}

interface PickupCrate {
  kind: 'ammo' | 'health';
  group: THREE.Group;
  x: number;
  z: number;
  baseY: number;
  phase: number;
  life: number;
}

const STORAGE_BEST_SCORE = 'redeyehouse_best_score_v1';
const STORAGE_BEST_WAVE = 'redeyehouse_best_wave_v1';

// Reusable scratch math objects (zero GC in loop)
const _raycaster = new THREE.Raycaster();
const _centerNdc = new THREE.Vector2(0, 0);
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _hitColor = new THREE.Color(0xffccbb);

const PLAYER_RADIUS = 0.42;
const PLAYER_EYE_HEIGHT = 1.62;
const MAG_SIZE = 12;
const RELOAD_DURATION = 1.15;
const FIRE_COOLDOWN = 0.2;

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class HorrorGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private tex: TextureLibrary;
  private house: HouseBuildResult;
  private viewmodel: ViewmodelRig;
  private audio: HorrorAudio;
  private dustPoints: THREE.Points;

  private phase: GamePhase = 'title';
  private settings: GameSettings;

  // Player state
  private px = 0;
  private pz = 8.2;
  private yaw = 0; // 0 looks toward -Z
  private pitch = 0;
  private velX = 0;
  private velZ = 0;
  private health = 100;
  private readonly maxHealth = 100;
  private ammo = MAG_SIZE;
  private reserve = 48;
  private reloading = false;
  private reloadTimer = 0;
  private fireCooldown = 0;
  private flashlightOn = true;
  private aiming = false;
  private footstepTimer = 0;

  // Wave & progression state
  private wave = 1;
  private waveBanner: string | null = null;
  private waveBannerTimer = 0;
  private kills = 0;
  private headshots = 0;
  private score = 0;
  private bestScore = 0;
  private bestWave = 1;
  private zombiesToSpawn = 0;
  private spawnTimer = 0;
  private betweenWaveTimer = 0;

  // Actors & effects
  private zombies: ZombieActor[] = [];
  private titleZombies: ZombieActor[] = [];
  private pickups: PickupCrate[] = [];
  private particles: Particle[] = [];
  private bloodGeo: THREE.BoxGeometry;
  private sparkGeo: THREE.BoxGeometry;
  private casingGeo: THREE.CylinderGeometry;
  private bloodMat: THREE.MeshBasicMaterial;
  private sparkMat: THREE.MeshBasicMaterial;
  private casingMat: THREE.MeshStandardMaterial;

  // Juice / feedback
  private hitstopTimer = 0;
  private shakeMag = 0;
  private damageFlash = 0;
  private dangerFlicker = 0;
  private hitMarker: 'none' | 'body' | 'head' = 'none';
  private hitMarkerTimer = 0;
  private pickupNotice: string | null = null;
  private pickupNoticeTimer = 0;
  private lookDeltaX = 0;
  private lookDeltaY = 0;

  // Input state
  private held = new Set<string>();
  private pointerLocked = false;
  private draggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private rightMouseHeld = false;
  private leftMouseHeld = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchAiming = false;
  private touchSprint = false;
  private lastTouchTime = 0;

  // Loop & lifecycle
  private frameId = 0;
  private lastTime = 0;
  private elapsedTime = 0;
  private hudTimer = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    onHudUpdate: (hud: HudSnapshot) => void,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.onHudUpdate = onHudUpdate;

    // Load saved bests
    try {
      this.bestScore = Number(localStorage.getItem(STORAGE_BEST_SCORE) || 0) || 0;
      this.bestWave = Math.max(1, Number(localStorage.getItem(STORAGE_BEST_WAVE) || 1) || 1);
    } catch {
      this.bestScore = 0;
      this.bestWave = 1;
    }

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // keep pixel edges razor crisp!
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.settings.brightness;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x030305, 1);

    const canvas = this.renderer.domElement;
    canvas.className = 'pixel-canvas w-full h-full block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030305);
    this.scene.fog = new THREE.FogExp2(0x030305, 0.078);

    // Zero-dependency PMREM studio environment so gun steel, brass, and rusted metal gleam realistically
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.22; // keep overall house extremely dark!
    pmrem.dispose();

    // Very dim cool sky/ground fill so pitch-black corners still hold subtle eerie depth
    const hemi = new THREE.HemisphereLight(0x1f2b3d, 0x110c09, 0.2);
    this.scene.add(hemi);

    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.08, 45);
    this.scene.add(this.camera);

    this.tex = createTextureLibrary(this.renderer);
    this.house = buildWeirdHouse(this.tex);
    this.scene.add(this.house.group);

    this.viewmodel = createViewmodel(this.camera, this.tex);
    if (this.isSoftwareGl) {
      this.viewmodel.flashlight.castShadow = false;
    }

    this.audio = new HorrorAudio();
    this.audio.setMuted(this.settings.muted);

    // Floating dust motes caught inside the flashlight cone
    this.dustPoints = this.createDustMotes();
    this.scene.add(this.dustPoints);

    // Shared particle assets
    this.bloodGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
    this.sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
    this.casingGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.028, 6);
    this.bloodMat = new THREE.MeshBasicMaterial({ color: 0xaa0b0b });
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc978 });
    this.casingMat = new THREE.MeshStandardMaterial({ color: 0xd4a942, metalness: 0.9, roughness: 0.28 });

    // Place eerie static lurking red-eyed zombies for the live Title Screen vista
    this.setupTitleShowcase();

    this.resize();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();

    this.lastTime = performance.now();
    this.tick();
  }

  private createDustMotes(): THREE.Points {
    const count = 240;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 26;
      positions[i * 3 + 1] = 0.25 + Math.random() * 3.1;
      positions[i * 3 + 2] = -13 + Math.random() * 23;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xd8cdb8,
      size: 0.06,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  private setupTitleShowcase() {
    this.clearTitleZombies();
    // Place three menacing red-eyed silhouettes clearly visible through the foyer doorway
    const z1 = createZombie('shambler', -1.05, -2.5, 1, this.tex, true);
    z1.yaw = 0.24;
    z1.group.rotation.y = z1.yaw;
    z1.headGroup.rotation.x = 0.06;
    this.scene.add(z1.group);
    this.titleZombies.push(z1);

    const z2 = createZombie('stalker', 0.9, -6.2, 2, this.tex, true);
    z2.yaw = -0.18;
    z2.group.rotation.y = z2.yaw;
    this.scene.add(z2.group);
    this.titleZombies.push(z2);

    const z3 = createZombie('brute', 2.8, -0.4, 3, this.tex, false);
    z3.yaw = -0.48;
    z3.group.rotation.y = z3.yaw;
    this.scene.add(z3.group);
    this.titleZombies.push(z3);
  }

  private clearTitleZombies() {
    for (const z of this.titleZombies) {
      this.scene.remove(z.group);
      disposeZombie(z);
    }
    this.titleZombies = [];
  }

  private resize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / Math.max(1, h);

    const targetWidth = PIXEL_PRESET_WIDTHS[this.settings.pixelPreset];
    const internalW = Math.max(240, targetWidth);
    const internalH = Math.max(135, Math.round(internalW / aspect));

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(1); // low-res internal framebuffer for crisp pixelated vision!
    this.renderer.setSize(internalW, internalH, false);
  };

  public updateSettings(next: GameSettings) {
    const resChanged = next.pixelPreset !== this.settings.pixelPreset;
    this.settings = { ...next };
    this.renderer.toneMappingExposure = this.settings.brightness;
    this.audio.setMuted(this.settings.muted);
    if (resChanged) {
      this.resize();
    }
    this.emitHud();
  }

  public startGame() {
    this.audio.unlock();
    this.clearTitleZombies();
    this.clearActors();

    this.phase = 'playing';
    this.px = 0;
    this.pz = 8.2;
    this.yaw = 0;
    this.pitch = 0;
    this.velX = 0;
    this.velZ = 0;
    this.health = this.maxHealth;
    this.ammo = MAG_SIZE;
    this.reserve = 48;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.flashlightOn = true;
    this.viewmodel.setFlashlight(true);
    this.viewmodel.root.visible = true;
    this.aiming = false;
    this.damageFlash = 0;
    this.dangerFlicker = 0;
    this.shakeMag = 0;
    this.hitstopTimer = 0;
    this.hitMarker = 'none';
    this.pickupNotice = null;

    this.wave = 1;
    this.kills = 0;
    this.headshots = 0;
    this.score = 0;
    this.startWave(1);
    this.spawnInitialPickups();
    this.requestLock();
    this.emitHud();
  }

  public resumeGame() {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.phase = 'playing';
    this.held.clear();
    this.leftMouseHeld = false;
    this.rightMouseHeld = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchAiming = false;
    this.requestLock();
    this.emitHud();
  }

  public pauseGame() {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.held.clear();
    this.leftMouseHeld = false;
    this.rightMouseHeld = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchAiming = false;
    this.aiming = false;
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public returnToTitle() {
    this.clearActors();
    this.setupTitleShowcase();
    this.phase = 'title';
    this.viewmodel.root.visible = false;
    this.held.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchAiming = false;
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.emitHud();
  }

  public markTouchInput() {
    this.lastTouchTime = performance.now();
  }

  // Mobile / Touch control API (safe to call from isolated touch handlers without React re-renders)
  public setTouchMove(x: number, y: number) {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveY = THREE.MathUtils.clamp(y, -1, 1);
    // Auto-sprint when pushing the virtual stick cleanly near the forward rim
    this.touchSprint = y > 0.82 && Math.hypot(x, y) > 0.88;
  }

  public addTouchLook(dx: number, dy: number) {
    if (this.phase !== 'playing') return;
    this.lastTouchTime = performance.now();
    const sens = 0.0068 * this.settings.sensitivity;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * 0.88, -1.25, 1.25);
    this.lookDeltaX += dx * 1.1;
    this.lookDeltaY += dy * 1.1;
  }

  public triggerTouchShoot() {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.tryShoot();
  }

  public toggleTouchAim() {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.touchAiming = !this.touchAiming;
    this.emitHud();
  }

  public setTouchAim(aiming: boolean) {
    this.touchAiming = aiming;
  }

  public triggerTouchReload() {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.startReload();
  }

  public toggleFlashlight() {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    this.flashlightOn = !this.flashlightOn;
    this.viewmodel.setFlashlight(this.flashlightOn);
    this.audio.playFlashlightClick(this.flashlightOn);
    this.emitHud();
  }

  public requestLock() {
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            /* iframe may block pointer lock; drag + arrow fallback works seamlessly */
          });
        }
      }
    } catch {
      /* ignore lock failures */
    }
  }

  private clearActors() {
    for (const z of this.zombies) {
      this.scene.remove(z.group);
      disposeZombie(z);
    }
    this.zombies = [];

    for (const p of this.pickups) {
      this.scene.remove(p.group);
      p.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
    this.pickups = [];

    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
    }
    this.particles = [];
  }

  private spawnInitialPickups() {
    this.spawnPickup('ammo', -11.6, 4.8);
    this.spawnPickup('ammo', 11.6, 3.4);
    this.spawnPickup('health', 2.2, -11.0);
  }

  private spawnPickup(kind: 'ammo' | 'health', x: number, z: number) {
    const group = new THREE.Group();
    const isAmmo = kind === 'ammo';
    const boxMat = new THREE.MeshStandardMaterial({
      color: isAmmo ? 0x6e5c34 : 0x2a4a38,
      roughness: 0.6,
      metalness: 0.35,
    });
    const accentMat = new THREE.MeshBasicMaterial({
      color: isAmmo ? 0xffbb44 : 0x4dff88,
      fog: false,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.3), boxMat);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.08), accentMat);
    stripe.position.y = 0.125;
    group.add(body, stripe);
    if (!isAmmo) {
      const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.24), accentMat);
      cross2.position.y = 0.125;
      group.add(cross2);
    }
    group.position.set(x, 0.18, z);
    this.scene.add(group);
    this.pickups.push({
      kind,
      group,
      x,
      z,
      baseY: 0.18,
      phase: Math.random() * Math.PI * 2,
      life: 90,
    });
  }

  private startWave(w: number) {
    this.wave = w;
    this.zombiesToSpawn = 4 + w * 2;
    this.spawnTimer = 0.4;
    this.betweenWaveTimer = 0;
    this.waveBanner = `NIGHT ${w}`;
    this.waveBannerTimer = 2.6;
    this.audio.playWaveSting();
    this.audio.setAmbientIntensity(Math.min(1, 0.2 + w * 0.12));

    if (w > this.bestWave) {
      this.bestWave = w;
      try { localStorage.setItem(STORAGE_BEST_WAVE, String(this.bestWave)); } catch { /* noop */ }
    }

    // Spawn a fresh supply crate each wave
    if (w > 1 && this.pickups.length < 4) {
      const spot = this.house.pickupSpots[Math.floor(Math.random() * this.house.pickupSpots.length)];
      this.spawnPickup(Math.random() > 0.38 ? 'ammo' : 'health', spot.x, spot.z);
    }
  }

  private spawnZombie() {
    // Pick spawn points at least 7.5m from player so red eyes emerge from the dark distance
    const candidates = this.house.spawnPoints.filter(
      (s) => Math.hypot(s.x - this.px, s.z - this.pz) > 7.5,
    );
    const pool = candidates.length > 0 ? candidates : this.house.spawnPoints;
    const spot = pool[Math.floor(Math.random() * pool.length)];

    let kind: ZombieKind = 'shambler';
    const r = Math.random();
    if (this.wave >= 3 && r > 0.8) kind = 'brute';
    else if (this.wave >= 2 && r > 0.52) kind = 'stalker';

    // Cap dynamic red point lights on zombies to 3 for blazing 60fps
    const activeEyeLights = this.zombies.filter((z) => z.state !== 'dead' && z.eyeLight !== null).length;
    const withEyeLight = activeEyeLights < 3;

    const z = createZombie(
      kind,
      spot.x + (Math.random() - 0.5) * 0.8,
      spot.z + (Math.random() - 0.5) * 0.8,
      this.wave,
      this.tex,
      withEyeLight,
    );
    this.scene.add(z.group);
    this.zombies.push(z);
    this.audio.playZombieGroan(Math.hypot(z.x - this.px, z.z - this.pz), false);
  }

  private bindEvents() {
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onBlur = () => {
    this.held.clear();
    this.leftMouseHeld = false;
    this.rightMouseHeld = false;
    this.draggingLook = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchAiming = false;
    this.touchSprint = false;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }

    if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      this.startGame();
      return;
    }

    if (this.phase === 'gameover' && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
      this.startGame();
      return;
    }

    if (e.code === 'KeyP' || (e.code === 'Escape' && this.phase === 'playing')) {
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }

    if (this.phase !== 'playing') return;

    const wasHeld = this.held.has(e.code);
    this.held.add(e.code);

    if (!wasHeld) {
      if (e.code === 'KeyF') {
        this.toggleFlashlight();
      } else if (e.code === 'KeyR') {
        this.startReload();
      } else if (e.code === 'Space') {
        this.tryShoot();
      } else if (e.code === 'KeyM') {
        this.updateSettings({ ...this.settings, muted: !this.settings.muted });
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.held.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (performance.now() - this.lastTouchTime < 500) return;
    const sens = 0.0022 * this.settings.sensitivity;
    if (this.pointerLocked) {
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.25, 1.25);
      this.lookDeltaX += e.movementX;
      this.lookDeltaY += e.movementY;
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastDragX;
      const dy = e.clientY - this.lastDragY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.yaw -= dx * sens * 1.4;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * 1.4, -1.25, 1.25);
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.phase !== 'playing') return;
    if (performance.now() - this.lastTouchTime < 500) return;
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, input, select, [data-touch-control]')) return;

    this.audio.unlock();

    if (e.button === 0) {
      if (!this.pointerLocked) {
        this.requestLock();
        this.draggingLook = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
      }
      this.leftMouseHeld = true;
      this.tryShoot();
    } else if (e.button === 2) {
      this.rightMouseHeld = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.leftMouseHeld = false;
      this.draggingLook = false;
    } else if (e.button === 2) {
      this.rightMouseHeld = false;
    }
  };

  private startReload() {
    if (this.reloading || this.ammo >= MAG_SIZE || this.reserve <= 0) return;
    this.reloading = true;
    this.reloadTimer = RELOAD_DURATION;
    this.audio.playReload();
    this.emitHud();
  }

  private tryShoot() {
    if (this.phase !== 'playing' || this.reloading || this.fireCooldown > 0) return;
    if (this.ammo <= 0) {
      this.audio.playDryFire();
      this.fireCooldown = 0.25;
      if (this.reserve > 0) this.startReload();
      return;
    }

    this.ammo -= 1;
    this.fireCooldown = FIRE_COOLDOWN;
    this.viewmodel.triggerShot();
    this.audio.playGunshot();
    this.shakeMag = Math.max(this.shakeMag, this.aiming ? 0.016 : 0.026);
    this.pitch = THREE.MathUtils.clamp(this.pitch + (this.aiming ? 0.018 : 0.028), -1.25, 1.25);

    // Eject spinning brass casing
    this.spawnBrassCasing();

    // Raycast from center crosshair (tiny spread if hip-firing)
    _raycaster.setFromCamera(_centerNdc, this.camera);
    if (!this.aiming) {
      _raycaster.ray.direction.x += (Math.random() - 0.5) * 0.012;
      _raycaster.ray.direction.y += (Math.random() - 0.5) * 0.012;
      _raycaster.ray.direction.normalize();
    }

    const wallHits = _raycaster.intersectObjects(this.house.raycastMeshes, false);
    const closestWallDist = wallHits.length > 0 ? wallHits[0].distance : 40;

    const zHitMeshes: THREE.Mesh[] = [];
    for (const z of this.zombies) {
      if (z.state !== 'dead') {
        zHitMeshes.push(...z.hitMeshes);
      }
    }

    const zHits = _raycaster.intersectObjects(zHitMeshes, false);
    if (zHits.length > 0 && zHits[0].distance < closestWallDist) {
      const hit = zHits[0];
      const zombieId = hit.object.userData.zombieId as number;
      const isHead = hit.object.userData.part === 'head';
      const zombie = this.zombies.find((z) => z.id === zombieId);
      if (zombie && zombie.state !== 'dead') {
        this.damageZombie(zombie, isHead ? 78 : 34, isHead, hit.point);
      }
    } else if (wallHits.length > 0) {
      // Wood/concrete dust spark on wall hit
      this.spawnBurst(wallHits[0].point, 'spark', 6);
    }

    if (this.ammo === 0 && this.reserve > 0) {
      // Slight breath before auto-reload feels snappy
      window.setTimeout(() => {
        if (this.phase === 'playing' && this.ammo === 0 && !this.reloading) {
          this.startReload();
        }
      }, 160);
    }

    this.emitHud();
  }

  private damageZombie(z: ZombieActor, amount: number, headshot: boolean, hitPoint: THREE.Vector3) {
    z.hp -= amount;
    z.hitFlash = 0.12;
    z.staggerTimer = headshot ? 0.24 : 0.12;

    // Knockback away from player
    const dx = z.x - this.px;
    const dz = z.z - this.pz;
    const d = Math.hypot(dx, dz) || 1;
    const push = headshot ? 4.2 : 2.5;
    z.vx += (dx / d) * push;
    z.vz += (dz / d) * push;

    this.audio.playZombieHit(headshot);
    this.spawnBurst(hitPoint, 'blood', headshot ? 14 : 8);

    this.hitMarker = headshot ? 'head' : 'body';
    this.hitMarkerTimer = 0.16;

    if (headshot) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this.shakeMag = Math.max(this.shakeMag, 0.024);
    }

    if (z.hp <= 0) {
      z.state = 'dead';
      z.deathTimer = 0;
      z.eyeMat.color.setHex(0x280404);
      for (const h of z.eyeHalos) h.visible = false;
      if (z.eyeLight) z.eyeLight.intensity = 0;
      this.kills += 1;
      if (headshot) this.headshots += 1;
      this.score += (z.kind === 'brute' ? 250 : z.kind === 'stalker' ? 150 : 100) + (headshot ? 75 : 0);
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        try { localStorage.setItem(STORAGE_BEST_SCORE, String(this.bestScore)); } catch { /* noop */ }
      }
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
      this.audio.playZombieDeath(d);

      // Occasional ammo drop so gunplay stays rewarding
      if (Math.random() < 0.36 && this.pickups.length < 5) {
        this.spawnPickup(Math.random() < 0.8 ? 'ammo' : 'health', z.x, z.z);
      }
    }
  }

  private spawnBurst(origin: THREE.Vector3, kind: 'blood' | 'spark', count: number) {
    const geo = kind === 'blood' ? this.bloodGeo : this.sparkGeo;
    const mat = kind === 'blood' ? this.bloodMat : this.sparkMat;
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 90) break;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      mesh.scale.setScalar(0.6 + Math.random() * 0.9);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * (kind === 'blood' ? 3.8 : 2.8),
        vy: 0.6 + Math.random() * (kind === 'blood' ? 2.6 : 1.9),
        vz: (Math.random() - 0.5) * (kind === 'blood' ? 3.8 : 2.8),
        life: 0.3 + Math.random() * 0.28,
        maxLife: 0.58,
        gravity: 9.5,
        spin: (Math.random() - 0.5) * 12,
      });
    }
  }

  private spawnBrassCasing() {
    if (this.particles.length > 95) return;
    const mesh = new THREE.Mesh(this.casingGeo, this.casingMat);
    const origin = new THREE.Vector3(0.24, -0.1, -0.32).applyMatrix4(this.camera.matrixWorld);
    mesh.position.copy(origin);
    this.scene.add(mesh);
    _right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.particles.push({
      mesh,
      vx: _right.x * (1.8 + Math.random() * 0.9),
      vy: 1.5 + Math.random() * 0.7,
      vz: _right.z * (1.8 + Math.random() * 0.9),
      life: 0.75,
      maxLife: 0.75,
      gravity: 9.8,
      spin: 18,
    });
  }

  private resolveCollisions(x: number, z: number, radius: number, colliders: BoxCollider[]): [number, number] {
    let rx = x;
    let rz = z;
    for (let iter = 0; iter < 2; iter++) {
      for (const c of colliders) {
        const nearestX = Math.max(c.minX, Math.min(rx, c.maxX));
        const nearestZ = Math.max(c.minZ, Math.min(rz, c.maxZ));
        const dx = rx - nearestX;
        const dz = rz - nearestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = radius - dist;
            rx += (dx / dist) * overlap;
            rz += (dz / dist) * overlap;
          } else {
            // Inside box fallback: push to closest edge
            const dl = Math.abs(rx - c.minX);
            const dr = Math.abs(c.maxX - rx);
            const dt = Math.abs(rz - c.minZ);
            const db = Math.abs(c.maxZ - rz);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) rx = c.minX - radius;
            else if (m === dr) rx = c.maxX + radius;
            else if (m === dt) rz = c.minZ - radius;
            else rz = c.maxZ + radius;
          }
        }
      }
    }
    return [rx, rz];
  }

  private updateTitleCamera(time: number) {
    this.viewmodel.root.visible = false;
    // Slow cinematic eerie pan across the foyer staring straight into the dark Living Room & red eyes
    this.camera.position.set(
      Math.sin(time * 0.28) * 1.35,
      1.68 + Math.sin(time * 0.55) * 0.04,
      7.4 + Math.cos(time * 0.22) * 0.65,
    );
    this.camera.lookAt(Math.sin(time * 0.18) * 0.9, 1.48, -3.5);
    this.viewmodel.flashlight.intensity = 15 + Math.sin(time * 1.6) * 2;
    this.viewmodel.bounceLight.intensity = 1.4;
    this.viewmodel.flashlightTarget.position.set(Math.sin(time * 0.4) * 1.2, -0.1, -10);

    // Subtle breathing / head twitch on title zombies
    for (let i = 0; i < this.titleZombies.length; i++) {
      const z = this.titleZombies[i];
      z.headGroup.rotation.z = Math.sin(time * 1.1 + i * 2) * 0.11;
      z.bodyPivot.rotation.x = 0.04 + Math.sin(time * 1.6 + i) * 0.025;
      const pulse = 0.85 + Math.sin(time * 3.8 + i * 1.7) * 0.15;
      for (const h of z.eyeHalos) h.scale.setScalar(0.24 * pulse);
    }
  }

  private updatePlaying(dt: number) {
    // Decay feedback timers
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    this.dangerFlicker = Math.max(0, this.dangerFlicker - dt * 1.8);
    this.shakeMag = THREE.MathUtils.damp(this.shakeMag, 0, 12, dt);

    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) this.waveBanner = null;
    }
    if (this.pickupNoticeTimer > 0) {
      this.pickupNoticeTimer -= dt;
      if (this.pickupNoticeTimer <= 0) this.pickupNotice = null;
    }

    // Arrow key look fallback for accessibility & non-pointer-lock environments
    const arrowLook = 2.0 * this.settings.sensitivity;
    if (this.held.has('ArrowLeft')) this.yaw += arrowLook * dt;
    if (this.held.has('ArrowRight')) this.yaw -= arrowLook * dt;
    if (this.held.has('ArrowUp')) this.pitch = Math.min(1.25, this.pitch + arrowLook * 0.7 * dt);
    if (this.held.has('ArrowDown')) this.pitch = Math.max(-1.25, this.pitch - arrowLook * 0.7 * dt);

    // ADS interpolation (mouse RMB or touch ADS toggle)
    this.aiming = (this.rightMouseHeld || this.touchAiming) && !this.reloading;
    const targetFov = this.aiming ? 56 : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    // Reload progress
    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        const needed = MAG_SIZE - this.ammo;
        const take = Math.min(needed, this.reserve);
        this.ammo += take;
        this.reserve -= take;
        this.emitHud();
      }
    }

    // Player movement (keyboard WASD + mobile virtual stick)
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.crossVectors(_forward, _up).normalize();
    _move.set(0, 0, 0);
    if (this.held.has('KeyW')) _move.add(_forward);
    if (this.held.has('KeyS')) _move.sub(_forward);
    if (this.held.has('KeyD')) _move.add(_right);
    if (this.held.has('KeyA')) _move.sub(_right);

    const hasTouchMove = Math.abs(this.touchMoveX) > 0.05 || Math.abs(this.touchMoveY) > 0.05;
    if (hasTouchMove) {
      _move.addScaledVector(_forward, this.touchMoveY);
      _move.addScaledVector(_right, this.touchMoveX);
    }

    const sprinting =
      (this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.touchSprint) &&
      !this.aiming &&
      _move.lengthSq() > 0;
    const targetSpeed = this.aiming ? 2.6 : sprinting ? 5.9 : 3.9;
    const moveMag = _move.length();
    if (moveMag > 0.001) {
      const analogScale = hasTouchMove && !this.held.size ? Math.min(1, moveMag) : 1;
      _move.divideScalar(moveMag).multiplyScalar(targetSpeed * analogScale);
    }

    this.velX = THREE.MathUtils.damp(this.velX, _move.x, 12, dt);
    this.velZ = THREE.MathUtils.damp(this.velZ, _move.z, 12, dt);

    const [nx, nz] = this.resolveCollisions(
      this.px + this.velX * dt,
      this.pz + this.velZ * dt,
      PLAYER_RADIUS,
      this.house.colliders,
    );
    this.px = nx;
    this.pz = nz;

    const speed = Math.hypot(this.velX, this.velZ);
    if (speed > 0.6) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = sprinting ? 0.31 : 0.48;
        this.audio.playFootstep(sprinting);
      }
    }

    // Apply camera transform with head bob & decaying shake
    const headBob = speed > 0.4 ? Math.sin(this.elapsedTime * (sprinting ? 12.2 : 8.2)) * 0.032 : 0;
    const sx = (Math.random() - 0.5) * this.shakeMag;
    const sy = (Math.random() - 0.5) * this.shakeMag;
    this.camera.position.set(this.px + sx, PLAYER_EYE_HEIGHT + headBob + sy, this.pz);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    // Update viewmodel
    const reloadProgress = this.reloading ? 1 - Math.max(0, this.reloadTimer / RELOAD_DURATION) : 0;
    this.viewmodel.update(
      dt,
      speed,
      sprinting,
      this.aiming,
      this.reloading,
      reloadProgress,
      this.lookDeltaX,
      this.lookDeltaY,
      this.dangerFlicker,
    );
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;

    // Wave spawning logic
    if (this.zombiesToSpawn > 0) {
      this.spawnTimer -= dt;
      const aliveCount = this.zombies.filter((z) => z.state !== 'dead').length;
      if (this.spawnTimer <= 0 && aliveCount < 9) {
        this.spawnZombie();
        this.zombiesToSpawn -= 1;
        this.spawnTimer = Math.max(1.15, 2.5 - this.wave * 0.14);
      }
    } else {
      const aliveCount = this.zombies.filter((z) => z.state !== 'dead').length;
      if (aliveCount === 0) {
        this.betweenWaveTimer += dt;
        if (this.betweenWaveTimer > 2.6) {
          this.startWave(this.wave + 1);
        }
      }
    }

    // Update pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.group.rotation.y += dt * 1.4;
      p.group.position.y = p.baseY + Math.sin(this.elapsedTime * 3 + p.phase) * 0.04;
      const dist = Math.hypot(p.x - this.px, p.z - this.pz);
      if (dist < 1.15) {
        if (p.kind === 'ammo') {
          this.reserve += 24;
          this.pickupNotice = '+24 AMMO';
        } else {
          this.health = Math.min(this.maxHealth, this.health + 35);
          this.pickupNotice = '+35 HEALTH';
        }
        this.pickupNoticeTimer = 1.6;
        this.audio.playPickup(p.kind);
        this.scene.remove(p.group);
        this.pickups.splice(i, 1);
        this.emitHud();
      } else if (p.life <= 0) {
        this.scene.remove(p.group);
        this.pickups.splice(i, 1);
      }
    }

    // Update zombies
    this.updateZombies(dt);
  }

  private updateZombies(dt: number) {
    let nearestThreat = 99;

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];

      // Hit flash decay
      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        const flashFactor = z.hitFlash > 0 ? 1 : 0;
        for (let m = 0; m < z.flashMeshes.length; m++) {
          if (flashFactor > 0) z.flashMeshes[m].color.copy(_hitColor);
          else z.flashMeshes[m].color.copy(z.baseColors[m]);
        }
      }

      if (z.state === 'dead') {
        z.deathTimer += dt;
        const fall = Math.min(1, z.deathTimer * 3.1);
        z.bodyPivot.rotation.x = -fall * 1.48;
        z.bodyPivot.rotation.z = z.deathSide * fall * 0.25;
        z.bodyPivot.position.y = -fall * 0.1;
        if (z.deathTimer > 5.0) {
          z.group.position.y -= dt * 0.4;
        }
        if (z.deathTimer > 6.8) {
          this.scene.remove(z.group);
          disposeZombie(z);
          this.zombies.splice(i, 1);
        }
        continue;
      }

      const dx = this.px - z.x;
      const dz = this.pz - z.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      nearestThreat = Math.min(nearestThreat, dist);

      // Face player smoothly
      const targetYaw = Math.atan2(dx, dz);
      let diff = targetYaw - z.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      z.yaw += diff * Math.min(1, dt * 6.5);
      z.group.rotation.y = z.yaw;

      // Ambient creepy groan
      z.groanTimer -= dt;
      if (z.groanTimer <= 0) {
        this.audio.playZombieGroan(dist, false);
        z.groanTimer = 4.5 + Math.random() * 6.0;
      }

      // Red eye terrifying shimmer
      const eyePulse = (z.state === 'windup' ? 1.45 : 1.0) * (0.9 + Math.sin(this.elapsedTime * 7 + z.id) * 0.12);
      for (const h of z.eyeHalos) {
        h.scale.setScalar((z.kind === 'brute' ? 0.27 : 0.22) * eyePulse);
      }

      if (z.staggerTimer > 0) {
        z.staggerTimer -= dt;
        z.bodyPivot.rotation.x = -0.26 * (z.staggerTimer / 0.24);
      } else if (z.state === 'chase') {
        z.bodyPivot.rotation.x = THREE.MathUtils.damp(z.bodyPivot.rotation.x, 0.08, 8, dt);

        // Steering toward player + separation from other zombies
        let dirX = dx / dist;
        let dirZ = dz / dist;
        for (let j = 0; j < this.zombies.length; j++) {
          if (i === j || this.zombies[j].state === 'dead') continue;
          const o = this.zombies[j];
          const sx = z.x - o.x;
          const sz = z.z - o.z;
          const sd = Math.hypot(sx, sz);
          if (sd > 0.001 && sd < 1.05) {
            dirX += (sx / sd) * (1.05 - sd) * 1.4;
            dirZ += (sz / sd) * (1.05 - sd) * 1.4;
          }
        }
        const dl = Math.hypot(dirX, dirZ) || 1;
        z.vx = THREE.MathUtils.damp(z.vx, (dirX / dl) * z.speed, 6, dt);
        z.vz = THREE.MathUtils.damp(z.vz, (dirZ / dl) * z.speed, 6, dt);

        // Animate shambling limbs
        z.walkPhase += dt * (z.speed * 3.1);
        const swing = Math.sin(z.walkPhase) * 0.45;
        z.legL.rotation.x = swing;
        z.legR.rotation.x = -swing;
        z.armL.rotation.x = -1.2 + Math.sin(z.walkPhase + 0.6) * 0.18;
        z.armR.rotation.x = -1.2 - Math.sin(z.walkPhase + 0.6) * 0.18;
        z.bodyPivot.rotation.z = Math.sin(z.walkPhase * 0.5) * 0.06;

        // Attack range windup telegraph!
        if (dist < z.radius + PLAYER_RADIUS + 0.78) {
          z.state = 'windup';
          z.stateTimer = z.kind === 'stalker' ? 0.28 : 0.38;
          this.audio.playZombieGroan(dist, true);
        }
      } else if (z.state === 'windup') {
        z.vx *= 0.85;
        z.vz *= 0.85;
        z.stateTimer -= dt;
        // Raise arms high to clearly telegraph strike!
        z.armL.rotation.x = THREE.MathUtils.damp(z.armL.rotation.x, -2.25, 14, dt);
        z.armR.rotation.x = THREE.MathUtils.damp(z.armR.rotation.x, -2.25, 14, dt);
        if (z.stateTimer <= 0) {
          if (dist < z.radius + PLAYER_RADIUS + 1.1) {
            this.damagePlayer(z.damage);
          }
          z.state = 'recover';
          z.stateTimer = 0.52;
        }
      } else if (z.state === 'recover') {
        z.vx *= 0.85;
        z.vz *= 0.85;
        z.stateTimer -= dt;
        z.armL.rotation.x = THREE.MathUtils.damp(z.armL.rotation.x, -0.5, 10, dt);
        z.armR.rotation.x = THREE.MathUtils.damp(z.armR.rotation.x, -0.5, 10, dt);
        if (z.stateTimer <= 0) {
          z.state = 'chase';
        }
      }

      // Apply velocity & wall collision
      const [zx, zz] = this.resolveCollisions(
        z.x + z.vx * dt,
        z.z + z.vz * dt,
        z.radius,
        this.house.colliders,
      );
      z.x = zx;
      z.z = zz;
      z.group.position.set(z.x, 0, z.z);
    }

    // Flashlight nervously flickers when a red-eyed zombie breathes down your neck
    if (nearestThreat < 2.8) {
      this.dangerFlicker = Math.max(this.dangerFlicker, (2.8 - nearestThreat) / 2.8 * 0.45);
    }
  }

  private damagePlayer(dmg: number) {
    this.health = Math.max(0, this.health - dmg);
    this.damageFlash = 1.0;
    this.dangerFlicker = 0.9;
    this.shakeMag = Math.max(this.shakeMag, 0.065);
    this.audio.playPlayerHurt();

    if (this.health <= 0) {
      this.phase = 'gameover';
      this.held.clear();
      this.leftMouseHeld = false;
      this.rightMouseHeld = false;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchAiming = false;
      this.touchSprint = false;
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
    this.emitHud();
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.03) {
        p.mesh.position.y = 0.03;
        p.vy *= -0.35;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 0.7 * dt;
    }
  }

  private emitHud() {
    const remaining = this.zombiesToSpawn + this.zombies.filter((z) => z.state !== 'dead').length;
    this.onHudUpdate({
      phase: this.phase,
      health: Math.ceil(this.health),
      maxHealth: this.maxHealth,
      ammo: this.ammo,
      magSize: MAG_SIZE,
      reserve: this.reserve,
      reloading: this.reloading,
      flashlightOn: this.flashlightOn,
      aiming: this.aiming,
      wave: this.wave,
      waveBanner: this.waveBanner,
      kills: this.kills,
      headshots: this.headshots,
      score: this.score,
      bestScore: this.bestScore,
      bestWave: this.bestWave,
      zombiesRemaining: remaining,
      pointerLocked: this.pointerLocked,
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      pickupNotice: this.pickupNotice,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    this.elapsedTime += dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else {
      this.house.updateHouse(this.elapsedTime, dt);
      // Gentle dust drift
      this.dustPoints.position.y = Math.sin(this.elapsedTime * 0.35) * 0.12;
      this.dustPoints.rotation.y = this.elapsedTime * 0.015;

      if (this.phase === 'title') {
        this.updateTitleCamera(this.elapsedTime);
      } else if (this.phase === 'playing') {
        this.updatePlaying(dt);
      }
      this.updateParticles(dt);
    }

    // Throttle React HUD updates so the 60fps loop stays silky
    this.hudTimer += dt;
    if (this.phase === 'playing' && this.hudTimer > 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }

    this.clearTitleZombies();
    this.clearActors();
    this.house.dispose();
    this.viewmodel.dispose();
    this.tex.dispose();
    this.audio.dispose();

    this.bloodGeo.dispose();
    this.sparkGeo.dispose();
    this.casingGeo.dispose();
    this.bloodMat.dispose();
    this.sparkMat.dispose();
    this.casingMat.dispose();
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
