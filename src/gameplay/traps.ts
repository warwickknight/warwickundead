import * as THREE from 'three';
import { sfx } from '../audio/sfx';
import { ParticleSystem } from './particles';
import { ZombieManager } from './zombies';

export interface SpikeTrap {
  id: number;
  x: number;
  z: number;
  hp: number;
  mesh: THREE.Group;
  damageTick: number;
}

interface ThrownMolotov {
  mesh: THREE.Group;
  vx: number;
  vy: number;
  vz: number;
}

interface FirePatch {
  x: number;
  z: number;
  radius: number;
  life: number;
  light: THREE.PointLight;
  disc: THREE.Mesh;
  smokeTimer: number;
}

export interface FloodlightGenerator {
  x: number;
  z: number;
  fuelSeconds: number;
  maxFuelSeconds: number;
  root: THREE.Group;
  spotLight: THREE.SpotLight;
  bulbMat: THREE.MeshBasicMaterial;
}

export class TrapAndFireManager {
  private traps: SpikeTrap[] = [];
  private molotovs: ThrownMolotov[] = [];
  private firePatches: FirePatch[] = [];
  private nextTrapId = 1;
  private group = new THREE.Group();
  private particles: ParticleSystem;
  private zombies: ZombieManager;

  generator: FloodlightGenerator | null = null;
  molotovCooldown = 0;

  constructor(particles: ParticleSystem, zombies: ZombieManager, scene: THREE.Scene) {
    this.particles = particles;
    this.zombies = zombies;
    scene.add(this.group);
  }

  /**
   * Places a Floor Spike Trap on the ground that slows & bleeds zombies walking over it.
   */
  placeSpikeTrap(x: number, z: number, yaw: number): SpikeTrap {
    const mesh = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: '#7c5330', roughness: 0.9 });
    const spikeMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.85,
      roughness: 0.25,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 1.05), woodMat);
    base.position.y = 0.05;
    base.receiveShadow = true;
    mesh.add(base);

    const spikeGeo = new THREE.ConeGeometry(0.038, 0.28, 5);
    for (let sx = -0.55; sx <= 0.56; sx += 0.275) {
      for (let sz = -0.35; sz <= 0.36; sz += 0.35) {
        const sp = new THREE.Mesh(spikeGeo, spikeMat);
        sp.position.set(sx, 0.21, sz);
        sp.rotation.x = (Math.random() - 0.5) * 0.22;
        sp.rotation.z = (Math.random() - 0.5) * 0.22;
        mesh.add(sp);
      }
    }

    mesh.position.set(x, 0.02, z);
    mesh.rotation.y = yaw;
    this.group.add(mesh);

    const trap: SpikeTrap = {
      id: this.nextTrapId++,
      x,
      z,
      hp: 140,
      mesh,
      damageTick: 0,
    };
    this.traps.push(trap);
    return trap;
  }

  /**
   * Builds the Home House Portable Petrol Generator + Twin Halogen Floodlight aimed over The Paddocks.
   */
  createHomeGenerator(x: number, z: number, aimX: number, aimZ: number): FloodlightGenerator {
    const root = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.5, metalness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.65, roughness: 0.4 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.5 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#475569' });

    // Portable generator unit
    const genBox = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.52), redMat);
    genBox.position.y = 0.32;
    genBox.castShadow = true;
    root.add(genBox);

    const cage = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.62, 0.58), darkMat);
    cage.position.y = 0.32;
    cage.scale.set(1, 0.14, 1);
    root.add(cage);

    // Tall tripod floodlight mast beside generator
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.7, 8), yellowMat);
    mast.position.set(0.6, 1.35, 0);
    mast.castShadow = true;
    root.add(mast);

    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.06), darkMat);
    bar.position.set(0.6, 2.7, 0);
    root.add(bar);

    for (const lx of [0.38, 0.82]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.14), yellowMat);
      housing.position.set(lx, 2.78, 0);
      root.add(housing);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.04), bulbMat);
      bulb.position.set(lx, 2.78, 0.075);
      root.add(bulb);
    }

    root.position.set(x, 0.03, z);
    root.lookAt(aimX, 0.03, aimZ);
    this.group.add(root);

    const spotLight = new THREE.SpotLight('#fff6db', 0, 38, 0.78, 0.45, 1.25);
    spotLight.position.set(x, 3.0, z);
    const targetObj = new THREE.Object3D();
    targetObj.position.set(aimX, 0, aimZ);
    this.group.add(targetObj);
    spotLight.target = targetObj;
    this.group.add(spotLight);

    this.generator = {
      x,
      z,
      fuelSeconds: 0,
      maxFuelSeconds: 140,
      root,
      spotLight,
      bulbMat,
    };
    return this.generator;
  }

  refuelGenerator(): boolean {
    if (!this.generator) return false;
    this.generator.fuelSeconds = Math.min(
      this.generator.maxFuelSeconds,
      this.generator.fuelSeconds + 90
    );
    return true;
  }

  isNearGenerator(px: number, pz: number, range = 2.6): boolean {
    if (!this.generator) return false;
    return Math.hypot(this.generator.x - px, this.generator.z - pz) <= range;
  }

  throwMolotov(camera: THREE.Camera): boolean {
    if (this.molotovCooldown > 0) return false;
    this.molotovCooldown = 1.2;

    const pos = new THREE.Vector3();
    const dir = new THREE.Vector3();
    camera.getWorldPosition(pos);
    camera.getWorldDirection(dir);

    const bottleGroup = new THREE.Group();
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.055, 0.24, 7),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.25 })
    );
    bottleGroup.add(glass);

    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 6, 6),
      new THREE.MeshBasicMaterial({ color: '#f97316' })
    );
    flame.position.y = 0.16;
    bottleGroup.add(flame);

    bottleGroup.position.copy(pos).addScaledVector(dir, 0.55);
    this.group.add(bottleGroup);

    const speed = 13.0;
    this.molotovs.push({
      mesh: bottleGroup,
      vx: dir.x * speed,
      vy: dir.y * speed + 3.4,
      vz: dir.z * speed,
    });
    sfx.playSwing();
    return true;
  }

  private spawnFirePatch(x: number, z: number): void {
    sfx.playMolotovBurst();
    this.particles.spawnExplosion(new THREE.Vector3(x, 0.35, z));

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(2.8, 16),
      new THREE.MeshBasicMaterial({
        color: '#ea580c',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, 0.06, z);
    this.group.add(disc);

    const light = new THREE.PointLight('#ff7a18', 22, 16, 1.5);
    light.position.set(x, 0.85, z);
    this.group.add(light);

    this.firePatches.push({
      x,
      z,
      radius: 3.1,
      life: 10.5,
      light,
      disc,
      smokeTimer: 0,
    });
    this.zombies.alertNoise(x, z, 22);
  }

  update(dt: number): { burnedKills: number } {
    let burnedKills = 0;
    if (this.molotovCooldown > 0) {
      this.molotovCooldown = Math.max(0, this.molotovCooldown - dt);
    }

    // 1. Update Home Floodlight Generator
    if (this.generator) {
      if (this.generator.fuelSeconds > 0) {
        this.generator.fuelSeconds = Math.max(0, this.generator.fuelSeconds - dt);
        this.generator.spotLight.intensity = 62;
        this.generator.bulbMat.color.set('#fef9c3');
      } else {
        this.generator.spotLight.intensity = 0;
        this.generator.bulbMat.color.set('#475569');
      }
    }

    // 2. Step Thrown Molotovs
    for (let i = this.molotovs.length - 1; i >= 0; i--) {
      const m = this.molotovs[i];
      m.vy -= 14.0 * dt;
      m.mesh.position.x += m.vx * dt;
      m.mesh.position.y += m.vy * dt;
      m.mesh.position.z += m.vz * dt;
      m.mesh.rotation.x += 10 * dt;
      m.mesh.rotation.z += 7 * dt;

      if (m.mesh.position.y <= 0.14) {
        const ix = m.mesh.position.x;
        const iz = m.mesh.position.z;
        this.group.remove(m.mesh);
        this.molotovs.splice(i, 1);
        this.spawnFirePatch(ix, iz);
      }
    }

    // 3. Step Active Burning Fire Patches
    for (let i = this.firePatches.length - 1; i >= 0; i--) {
      const f = this.firePatches[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.group.remove(f.light);
        this.group.remove(f.disc);
        this.firePatches.splice(i, 1);
        continue;
      }

      // Flickering firelight & rising flames
      f.light.intensity = (16 + Math.random() * 10) * Math.min(1, f.life / 2);
      f.smokeTimer += dt;
      if (f.smokeTimer >= 0.06) {
        f.smokeTimer = 0;
        const ang = Math.random() * Math.PI * 2;
        const r = Math.random() * 2.2;
        this.particles.spawnFireSmoke(
          new THREE.Vector3(f.x + Math.cos(ang) * r, 0.25, f.z + Math.sin(ang) * r)
        );
      }

      // Burn zombies inside the fire patch!
      const killed = this.zombies.damageZombiesInRadius(f.x, f.z, f.radius, 44 * dt, true);
      burnedKills += killed;
    }

    // 4. Step Floor Spike Traps
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const t = this.traps[i];
      t.damageTick -= dt;
      if (t.damageTick <= 0) {
        t.damageTick = 0.45;
        const hitCount = this.zombies.damageZombiesInRadius(t.x, t.z, 1.15, 16, false);
        if (hitCount > 0) {
          t.hp -= 12 * hitCount;
          if (t.hp <= 0) {
            this.group.remove(t.mesh);
            this.traps.splice(i, 1);
          }
        }
      }
    }

    return { burnedKills };
  }
}
