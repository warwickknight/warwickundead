import * as THREE from 'three';
import { Player } from '../entities/Player';
import { DayNightCycle } from '../gameplay/dayNight';
import { WeaponId } from '../gameplay/destruction';
import { buildPaddocksCulDeSac, PaddocksBuildResult } from '../paddocks/PaddocksScene';
import { createGlowSpriteTexture, createSkyDomeTexture } from './materials3d';

export class Renderer3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  private weaponMeshes: Record<WeaponId, THREE.Group>;
  private weaponPivot: THREE.Group;
  private muzzleLight: THREE.PointLight;
  private muzzleTimer = 0;
  private recoilKick = 0;
  private idleTime = 0;
  private skyDome: THREE.Mesh;
  private skyMat: THREE.MeshBasicMaterial;
  private starField: THREE.Points;
  private starMat: THREE.PointsMaterial;
  private lampHalos: THREE.Sprite[] = [];
  private dustPoints: THREE.Points;
  private fog: THREE.FogExp2;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private flashlight: THREE.SpotLight;
  private shakeIntensity = 0;

  flashlightManualOverride: boolean | null = null;

  private readonly dayFogColor = new THREE.Color('#a8b5c2');
  private readonly duskFogColor = new THREE.Color('#8c5f4d');
  private readonly nightFogColor = new THREE.Color('#080d16');
  private readonly daySunColor = new THREE.Color('#fff5e6');
  private readonly duskSunColor = new THREE.Color('#ff9d5c');
  private readonly tmpColor = new THREE.Color();

  readonly paddocks: PaddocksBuildResult;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    const fogColor = this.dayFogColor.clone();
    this.scene.background = fogColor;
    this.fog = new THREE.FogExp2(fogColor.getHex(), 0.0085);
    this.scene.fog = this.fog;

    this.skyMat = new THREE.MeshBasicMaterial({
      map: createSkyDomeTexture(),
      color: new THREE.Color('#ffffff'),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(145, 28, 18), this.skyMat);
    this.scene.add(this.skyDome);

    // Subtle night starfield dome (fades in smoothly after dusk)
    const starPositions: number[] = [];
    for (let i = 0; i < 240; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 132;
      starPositions.push(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.cos(phi) * r,
        Math.sin(phi) * Math.sin(theta) * r
      );
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: '#e2e8f0',
      size: 1.4,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.starField = new THREE.Points(starGeo, this.starMat);
    this.scene.add(this.starField);

    // Subtle atmospheric drifting air motes around player
    const dustPos: number[] = [];
    for (let i = 0; i < 160; i++) {
      dustPos.push(
        (Math.random() - 0.5) * 24,
        0.4 + Math.random() * 6.5,
        (Math.random() - 0.5) * 24
      );
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dustPos, 3));
    this.dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: '#e2e8f0',
        size: 0.055,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    this.scene.add(this.dustPoints);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.06, 185);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // 1st-person flashlight
    this.flashlight = new THREE.SpotLight('#fff6e0', 0, 32, 0.52, 0.55, 1.3);
    this.flashlight.position.set(0.14, -0.08, 0.0);
    const flashTarget = new THREE.Object3D();
    flashTarget.position.set(0, -0.05, -8);
    this.camera.add(flashTarget);
    this.flashlight.target = flashTarget;
    this.camera.add(this.flashlight);

    // Muzzle flash light for 12g shotgun
    this.muzzleLight = new THREE.PointLight('#ffaa33', 0, 14, 1.8);
    this.muzzleLight.position.set(0.18, -0.1, -0.8);
    this.camera.add(this.muzzleLight);

    // Overcast UK daylight + shadows
    this.hemiLight = new THREE.HemisphereLight('#dce6f2', '#47503d', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff5e6', 1.2);
    this.sunLight.position.set(130, 68, 105);
    this.sunLight.target.position.set(95, 0, 65);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 210;
    const d = 92;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight('#9ab0c6', 0.35);
    this.fillLight.position.set(25, 32, 20);
    this.scene.add(this.fillLight);

    // Build expanded Warwick slice
    this.paddocks = buildPaddocksCulDeSac(this.scene);

    // Attach soft additive amber glow halos to every streetlamp lantern for misty night atmosphere!
    const haloTex = createGlowSpriteTexture('#ffae42');
    for (const lamp of this.paddocks.streetlampLights) {
      const spriteMat = new THREE.SpriteMaterial({
        map: haloTex,
        color: '#ffba52',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(spriteMat);
      halo.scale.set(2.4, 2.4, 1);
      lamp.add(halo);
      this.lampHalos.push(halo);
    }

    // Responsive 1st-person weapon rig with gloved right hand + all 6 UK weapons!
    this.weaponPivot = new THREE.Group();
    this.weaponMeshes = {
      crowbar: this.createCrowbarViewmodel(),
      sledgehammer: this.createSledgehammerViewmodel(),
      axe: this.createFireAxeViewmodel(),
      bow: this.createBowViewmodel(),
      crossbow: this.createCrossbowViewmodel(),
      shotgun: this.createShotgunViewmodel(),
    };
    for (const [id, mesh] of Object.entries(this.weaponMeshes)) {
      mesh.visible = id === 'crowbar';
      this.weaponPivot.add(mesh);
    }
    this.camera.add(this.weaponPivot);

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  triggerShake(intensity: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  triggerShotRecoil(strength: number, muzzleFlash = false): void {
    this.recoilKick = Math.max(this.recoilKick, strength);
    if (muzzleFlash) {
      this.muzzleTimer = 0.08;
    }
  }

  private addHandGrip(group: THREE.Group, x = 0, y = -0.14, z = 0.04): void {
    const sleeveMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.9 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: '#1e1b18', roughness: 0.85 });

    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.078, 0.08), gloveMat);
    glove.position.set(x, y, z);
    group.add(glove);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.24, 8), sleeveMat);
    forearm.position.set(x + 0.02, y - 0.11, z + 0.08);
    forearm.rotation.x = 0.55;
    group.add(forearm);
  }

  private createCrowbarViewmodel(): THREE.Group {
    const group = new THREE.Group();
    this.addHandGrip(group, 0, -0.12, 0.02);

    const steelMat = new THREE.MeshStandardMaterial({ color: '#a3aeb9', metalness: 0.72, roughness: 0.3 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#991b1b', metalness: 0.35, roughness: 0.5 });

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.42, 0.022), redMat);
    shaft.position.y = 0.04;
    group.add(shaft);

    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.095, 0.024), steelMat);
    hook.position.set(0, 0.26, -0.036);
    hook.rotation.x = -0.85;
    group.add(hook);

    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.05, 0.014), steelMat);
    tip.position.set(0, 0.285, -0.08);
    tip.rotation.x = -1.55;
    group.add(tip);

    return group;
  }

  private createSledgehammerViewmodel(): THREE.Group {
    const group = new THREE.Group();
    this.addHandGrip(group, 0, -0.13, 0.02);

    const woodMat = new THREE.MeshStandardMaterial({ color: '#b47b44', roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.78, roughness: 0.32 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.22 });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.5, 10), woodMat);
    handle.position.y = 0.06;
    group.add(handle);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.05, 10), ironMat);
    collar.position.y = 0.27;
    group.add(collar);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, 0.175), ironMat);
    head.position.set(0, 0.315, 0);
    group.add(head);

    for (const sz of [-0.09, 0.09]) {
      const face = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.016), steelMat);
      face.position.set(0, 0.315, sz);
      group.add(face);
    }

    return group;
  }

  private createFireAxeViewmodel(): THREE.Group {
    const group = new THREE.Group();
    this.addHandGrip(group, 0, -0.13, 0.02);

    const woodMat = new THREE.MeshStandardMaterial({ color: '#a8723e', roughness: 0.78 });
    const redBladeMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', metalness: 0.48, roughness: 0.36 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.88, roughness: 0.18 });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.48, 10), woodMat);
    handle.position.y = 0.06;
    group.add(handle);

    // Eye collar wrapping flush around top of handle
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.095, 0.055), redBladeMat);
    eye.position.set(0, 0.28, 0);
    group.add(eye);

    // Forward blade cheek joined seamlessly to eye
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.135, 0.11), redBladeMat);
    cheek.position.set(0, 0.28, -0.072);
    group.add(cheek);

    // Polished cutting edge joined to front of cheek
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.025), edgeMat);
    edge.position.set(0, 0.28, -0.132);
    group.add(edge);

    // Rear fire-axe spike joined to back of eye
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.085, 6), redBladeMat);
    spike.rotation.x = Math.PI / 2;
    spike.position.set(0, 0.295, 0.062);
    group.add(spike);

    return group;
  }

  private createBowViewmodel(): THREE.Group {
    const group = new THREE.Group();
    this.addHandGrip(group, 0, -0.06, 0.02);

    const woodMat = new THREE.MeshStandardMaterial({ color: '#7c4a24', roughness: 0.72 });
    const stringMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
    const tipMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 });

    // Curved bow riser & upper/lower limbs
    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.18, 0.032), woodMat);
    group.add(riser);

    const topLimb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.018), woodMat);
    topLimb.position.set(0, 0.2, 0.055);
    topLimb.rotation.x = 0.42;
    group.add(topLimb);

    const botLimb = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.018), woodMat);
    botLimb.position.set(0, -0.2, 0.055);
    botLimb.rotation.x = -0.42;
    group.add(botLimb);

    // Taut bowstring
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.58, 5), stringMat);
    str.position.set(0, 0, 0.11);
    group.add(str);

    // Nocked arrow resting on riser
    const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.44, 6), woodMat);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(-0.02, 0.03, -0.08);
    group.add(arrow);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.045, 6), tipMat);
    tip.rotation.x = -Math.PI / 2;
    tip.position.set(-0.02, 0.03, -0.32);
    group.add(tip);

    group.rotation.z = 0.18;
    return group;
  }

  private createCrossbowViewmodel(): THREE.Group {
    const group = new THREE.Group();
    this.addHandGrip(group, 0, -0.08, 0.08);

    const stockMat = new THREE.MeshStandardMaterial({ color: '#4a321f', roughness: 0.78 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.72, roughness: 0.35 });
    const boltMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 });

    // Stock & rail
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.48), stockMat);
    stock.position.set(0, -0.02, -0.08);
    group.add(stock);

    // Horizontal bow prod
    const prod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 0.035), steelMat);
    prod.position.set(0, 0.015, -0.29);
    group.add(prod);

    // Loaded bolt on rail
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.32, 6), boltMat);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(0, 0.022, -0.18);
    group.add(bolt);

    return group;
  }

  private createShotgunViewmodel(): THREE.Group {
    const group = new THREE.Group();
    this.addHandGrip(group, 0, -0.09, 0.08);

    const walnutMat = new THREE.MeshStandardMaterial({ color: '#5c3820', roughness: 0.68 });
    const barrelMat = new THREE.MeshStandardMaterial({ color: '#272c33', metalness: 0.82, roughness: 0.28 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.85, roughness: 0.25 });

    // Walnut stock & forend
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.075, 0.28), walnutMat);
    stock.position.set(0, -0.045, 0.06);
    stock.rotation.x = 0.14;
    group.add(stock);

    const forend = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.045, 0.22), walnutMat);
    forend.position.set(0, -0.022, -0.2);
    group.add(forend);

    // Classic UK Side-by-Side Twin 12-Gauge Barrels!
    const barrelGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.56, 10);
    barrelGeo.rotateX(Math.PI / 2);
    for (const bx of [-0.016, 0.016]) {
      const barrel = new THREE.Mesh(barrelGeo, barrelMat);
      barrel.position.set(bx, 0.008, -0.28);
      group.add(barrel);
    }

    // Brass bead front sight
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), brassMat);
    bead.position.set(0, 0.026, -0.54);
    group.add(bead);

    return group;
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 76 : 66;
    this.camera.updateProjectionMatrix();
  }

  toggleFlashlight(dayNight: DayNightCycle): boolean {
    const currentlyOn =
      this.flashlightManualOverride !== null
        ? this.flashlightManualOverride
        : dayNight.nightFactor > 0.35;
    this.flashlightManualOverride = !currentlyOn;
    return this.flashlightManualOverride;
  }

  private applyDayNightLighting(dayNight: DayNightCycle): void {
    const nf = dayNight.nightFactor;
    const df = dayNight.duskFactor;

    this.tmpColor.copy(this.dayFogColor).lerp(this.nightFogColor, nf);
    this.tmpColor.lerp(this.duskFogColor, df * 0.55);
    this.fog.color.copy(this.tmpColor);
    this.fog.density = 0.0085 + nf * 0.016;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this.tmpColor);
    }

    const skyBrightness = 1 - nf * 0.88;
    this.skyMat.color.setRGB(
      skyBrightness + df * 0.12,
      skyBrightness - df * 0.04,
      skyBrightness + nf * 0.05
    );

    // Dynamic Sun arc across the sky (East -> Overhead -> West) with golden dusk/dawn warmth!
    const dayProgress = Math.min(1, dayNight.timeOfDay / 0.65);
    const sunAngle = dayProgress * Math.PI; // 0 = East horizon, PI/2 = midday, PI = West horizon
    const sunElev = Math.max(12, Math.sin(sunAngle) * 76);
    const sunX = 95 + Math.cos(sunAngle) * 72;
    this.sunLight.position.set(sunX, sunElev, 105);
    this.sunLight.color.copy(this.daySunColor).lerp(this.duskSunColor, df * 0.85);

    // Storm lightning flash illuminates sky & scene dramatically!
    const lightning = this.paddocks.weather.lightningFlash;
    this.hemiLight.intensity = 0.98 - nf * 0.84 + lightning * 1.4;
    this.sunLight.intensity = 1.25 - nf * 1.16 + lightning * 1.6;
    this.fillLight.intensity = 0.36 - nf * 0.3;

    // Fade in night stars
    this.starMat.opacity = nf > 0.45 ? ((nf - 0.45) / 0.55) * 0.85 : 0;

    // Warm streetlamp pools & soft additive mist halos fade in at dusk
    const lampFactor = nf > 0.25 ? (nf - 0.25) / 0.75 : 0;
    const lampIntensity = lampFactor * 30;
    for (const lamp of this.paddocks.streetlampLights) {
      lamp.intensity = lampIntensity;
    }
    for (const halo of this.lampHalos) {
      halo.material.opacity = lampFactor * 0.72;
    }

    const flashOn =
      this.flashlightManualOverride !== null
        ? this.flashlightManualOverride
        : nf > 0.35;
    this.flashlight.intensity = flashOn ? 24 : 0;

    // Flickering blue emergency strobe on the wrecked UK Police Patrol Car
    const t = performance.now() * 0.001;
    const pulse = Math.sin(t * 14) > 0.15 ? 1 : 0;
    this.paddocks.policeBlueLight.intensity = (6 + nf * 16) * (0.2 + 0.8 * pulse);
  }

  render(player: Player, dt: number, dayNight: DayNightCycle): void {
    this.applyDayNightLighting(dayNight);
    this.idleTime += dt;

    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      this.muzzleLight.intensity = this.muzzleTimer > 0 ? 18 : 0;
    } else {
      this.muzzleLight.intensity = 0;
    }

    if (this.recoilKick > 0.001) {
      this.recoilKick *= Math.exp(-12 * dt);
    } else {
      this.recoilKick = 0;
    }

    const bobY = player.isMoving ? Math.sin(player.walkBobPhase) * 0.042 : 0;
    const bobX = player.isMoving ? Math.cos(player.walkBobPhase * 0.5) * 0.018 : 0;

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.001) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
    }

    this.camera.position.set(
      player.x + bobX + shakeX,
      player.floorY + player.eyeHeight + bobY + shakeY,
      player.y
    );
    this.camera.rotation.y = player.yaw;
    this.camera.rotation.x = player.pitch + this.recoilKick * 0.25;

    this.skyDome.position.set(player.x, 0, player.y);
    this.starField.position.set(player.x, 0, player.y);
    this.dustPoints.position.set(
      player.x + Math.sin(this.idleTime * 0.25) * 0.6,
      player.floorY + Math.cos(this.idleTime * 0.3) * 0.25,
      player.y + Math.cos(this.idleTime * 0.2) * 0.6
    );

    // Show active weapon mesh
    for (const [id, mesh] of Object.entries(this.weaponMeshes)) {
      mesh.visible = id === player.activeWeapon;
    }

    // Responsive weapon anchor so the right hand & weapon are ALWAYS clearly visible on mobile portrait & desktop!
    const isPortrait = this.camera.aspect < 0.78;
    const baseX = isPortrait ? 0.16 : 0.26;
    const baseY = isPortrait ? -0.22 : -0.23;
    const baseZ = isPortrait ? -0.44 : -0.46;

    const breathY = Math.sin(this.idleTime * 2.1) * 0.005;
    const swingNorm = player.swingTimer > 0 ? Math.sin((player.swingTimer / 0.3) * Math.PI) : 0;
    const swayX = player.isMoving ? Math.cos(player.walkBobPhase * 0.5) * 0.014 : 0;
    const swayY = player.isMoving ? Math.abs(Math.sin(player.walkBobPhase)) * 0.014 : 0;

    const isRanged =
      player.activeWeapon === 'bow' ||
      player.activeWeapon === 'crossbow' ||
      player.activeWeapon === 'shotgun';

    if (isRanged) {
      this.weaponPivot.position.set(
        baseX + swayX,
        baseY + breathY - swayY + this.recoilKick * 0.03,
        baseZ + this.recoilKick * 0.11
      );
      this.weaponPivot.rotation.set(
        this.recoilKick * 0.32,
        -0.06,
        0.04
      );
    } else {
      this.weaponPivot.position.set(
        baseX + swayX - swingNorm * 0.14,
        baseY + breathY - swayY + swingNorm * 0.05,
        baseZ - swingNorm * 0.14
      );
      this.weaponPivot.rotation.set(
        0.2 - swingNorm * 1.25,
        -0.16 + swingNorm * 0.42,
        0.12 + swingNorm * 0.32
      );
    }

    this.renderer.render(this.scene, this.camera);
  }
}
