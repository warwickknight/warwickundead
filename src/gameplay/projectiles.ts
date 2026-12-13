import * as THREE from 'three';
import { sfx } from '../audio/sfx';
import { World } from '../world/World';
import { DestructibleManager, WEAPONS } from './destruction';
import { ParticleSystem } from './particles';
import { ZombieManager } from './zombies';

interface FlyingProjectile {
  mesh: THREE.Group;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  damage: number;
  isBolt: boolean;
  life: number;
  stuck: boolean;
}

interface TracerLine {
  line: THREE.Line;
  life: number;
}

export interface RangedHitSummary {
  zombiesHit: number;
  zombiesKilled: number;
  headshots: number;
  carExploded: boolean;
  dropsWood: number;
  dropsScrap: number;
}

export class ProjectileManager {
  private projectiles: FlyingProjectile[] = [];
  private tracers: TracerLine[] = [];
  private group = new THREE.Group();

  private world: World;
  private zombies: ZombieManager;
  private destructibles: DestructibleManager;
  private particles: ParticleSystem;

  constructor(
    world: World,
    zombies: ZombieManager,
    destructibles: DestructibleManager,
    particles: ParticleSystem,
    scene: THREE.Scene
  ) {
    this.world = world;
    this.zombies = zombies;
    this.destructibles = destructibles;
    this.particles = particles;
    scene.add(this.group);
  }

  private createArrowMesh(isBolt: boolean): THREE.Group {
    const g = new THREE.Group();
    const len = isBolt ? 0.52 : 0.78;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, len, 6),
      new THREE.MeshStandardMaterial({ color: isBolt ? '#334155' : '#b47b44', roughness: 0.7 })
    );
    shaft.rotation.x = Math.PI / 2;
    g.add(shaft);

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.022, 0.08, 6),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.z = len * 0.5 + 0.03;
    g.add(tip);

    // Fletching feathers at tail
    const fletchMat = new THREE.MeshBasicMaterial({ color: isBolt ? '#f59e0b' : '#ef4444' });
    const fletch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.015, 0.12), fletchMat);
    fletch.position.z = -len * 0.42;
    g.add(fletch);

    return g;
  }

  fireArrowOrBolt(camera: THREE.Camera, isBolt: boolean): void {
    const pos = new THREE.Vector3();
    const dir = new THREE.Vector3();
    camera.getWorldPosition(pos);
    camera.getWorldDirection(dir);

    const mesh = this.createArrowMesh(isBolt);
    mesh.position.copy(pos).addScaledVector(dir, 0.45);
    mesh.lookAt(mesh.position.clone().add(dir));
    this.group.add(mesh);

    const speed = isBolt ? 52 : 34;
    this.projectiles.push({
      mesh,
      vx: dir.x * speed,
      vy: dir.y * speed + (isBolt ? 0.4 : 1.1),
      vz: dir.z * speed,
      gravity: isBolt ? 6.5 : 10.5,
      damage: isBolt ? 95 : 65,
      isBolt,
      life: 3.5,
      stuck: false,
    });

    if (isBolt) {
      sfx.playCrossbowFire();
    } else {
      sfx.playBowRelease();
    }
  }

  /**
   * Fires a classic UK 12-gauge double-barrel hunting shotgun (6-pellet buckshot spread).
   */
  fireShotgun(camera: THREE.Camera): RangedHitSummary {
    const origin = new THREE.Vector3();
    const baseDir = new THREE.Vector3();
    camera.getWorldPosition(origin);
    camera.getWorldDirection(baseDir);

    const right = new THREE.Vector3().crossVectors(baseDir, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, baseDir).normalize();

    const summary: RangedHitSummary = {
      zombiesHit: 0,
      zombiesKilled: 0,
      headshots: 0,
      carExploded: false,
      dropsWood: 0,
      dropsScrap: 0,
    };

    const pellets = 6;
    const spread = 0.068;
    const maxDist = WEAPONS.shotgun.reach;
    const tracerMat = new THREE.LineBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0.75,
    });

    for (let i = 0; i < pellets; i++) {
      const rx = (Math.random() - 0.5) * 2 * spread;
      const ry = (Math.random() - 0.5) * 2 * spread;
      const dir = baseDir
        .clone()
        .addScaledVector(right, rx)
        .addScaledVector(up, ry)
        .normalize();

      let endPoint = origin.clone().addScaledVector(dir, maxDist);

      const zHit = this.zombies.raycastZombie(origin, dir, maxDist);
      const dHit = this.destructibles.raycastFromRay(origin, dir, maxDist);

      if (zHit && (!dHit || zHit.distance <= dHit.distance)) {
        endPoint = zHit.point;
        const res = this.zombies.damageZombieAtPoint(zHit.point, 30, dir.x, dir.z, 2.2);
        if (res.hit) summary.zombiesHit++;
        if (res.killed) summary.zombiesKilled++;
        if (res.headshot) summary.headshots++;
      } else if (dHit) {
        endPoint = dHit.point;
        const dmg = WEAPONS.shotgun.damage[dHit.target.material];
        if (dmg > 0) {
          const out = this.destructibles.damageTargetDirectly(dHit.target, Math.round(dmg / 3), dHit.point);
          if (out.exploded) summary.carExploded = true;
          if (out.drops) {
            summary.dropsWood += out.drops.wood;
            summary.dropsScrap += out.drops.scrap;
          }
        } else {
          this.particles.spawnSparks(dHit.point, 3);
        }
      }

      // Brief pellet tracer streak
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        origin.clone().addScaledVector(baseDir, 0.5).addScaledVector(right, 0.14),
        endPoint,
      ]);
      const line = new THREE.Line(lineGeo, tracerMat);
      this.group.add(line);
      this.tracers.push({ line, life: 0.07 });
    }

    sfx.playShotgunBlast();
    if (summary.headshots > 0) sfx.playHeadshot();
    this.zombies.alertNoise(origin.x, origin.z, WEAPONS.shotgun.noiseRadius);

    return summary;
  }

  update(dt: number): RangedHitSummary {
    const summary: RangedHitSummary = {
      zombiesHit: 0,
      zombiesKilled: 0,
      headshots: 0,
      carExploded: false,
      dropsWood: 0,
      dropsScrap: 0,
    };

    // Fade shotgun tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.group.remove(tr.line);
        tr.line.geometry.dispose();
        this.tracers.splice(i, 1);
      }
    }

    // Step flying arrows & crossbow bolts
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.stuck) continue;

      const prevPos = p.mesh.position.clone();
      p.vy -= p.gravity * dt;
      const nextPos = new THREE.Vector3(
        prevPos.x + p.vx * dt,
        prevPos.y + p.vy * dt,
        prevPos.z + p.vz * dt
      );

      const segDir = nextPos.clone().sub(prevPos);
      const segLen = segDir.length();
      if (segLen > 0.001) {
        segDir.divideScalar(segLen);
        p.mesh.lookAt(nextPos);

        // 1. Check zombie impact
        const zRes = this.zombies.damageZombieAtPoint(
          nextPos,
          p.damage,
          segDir.x,
          segDir.z,
          p.isBolt ? 4.5 : 2.8,
          true
        );
        if (zRes.hit) {
          summary.zombiesHit++;
          if (zRes.headshot) {
            sfx.playHeadshot();
            summary.headshots++;
          } else {
            sfx.playZombieHit(zRes.killed);
          }
          if (zRes.killed) summary.zombiesKilled++;
          this.group.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }

        // 2. Check destructibles (can shatter glass windows from afar!)
        const dHit = this.destructibles.raycastFromRay(prevPos, segDir, segLen + 0.15);
        if (dHit) {
          const weaponDef = p.isBolt ? WEAPONS.crossbow : WEAPONS.bow;
          const matDmg = weaponDef.damage[dHit.target.material];
          if (matDmg > 0) {
            const out = this.destructibles.damageTargetDirectly(dHit.target, matDmg, dHit.point);
            if (dHit.target.material === 'glass') sfx.playGlassBreak();
            else sfx.playWoodHit(out.destroyed);
            if (out.exploded) summary.carExploded = true;
            if (out.drops) {
              summary.dropsWood += out.drops.wood;
              summary.dropsScrap += out.drops.scrap;
            }
          } else {
            sfx.playMetalClank();
          }
          p.mesh.position.copy(dHit.point);
          p.stuck = true;
          p.life = Math.min(p.life, 2.2);
          continue;
        }
      }

      p.mesh.position.copy(nextPos);

      // 3. Hit ground or solid world wall
      if (nextPos.y <= 0.08 || this.world.isSolidCircle(nextPos.x, nextPos.z, 0.08)) {
        p.stuck = true;
        p.life = Math.min(p.life, 2.2);
      }
    }

    return summary;
  }
}
