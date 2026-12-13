import * as THREE from 'three';
import { sfx } from '../audio/sfx';
import { ParticleSystem } from './particles';

interface ActiveDecoy {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
}

export class DecoyManager {
  private active: ActiveDecoy[] = [];
  private group = new THREE.Group();
  private geo = new THREE.CylinderGeometry(0.05, 0.06, 0.24, 7);
  private mat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    roughness: 0.2,
    metalness: 0.3,
    transparent: true,
    opacity: 0.85,
  });
  private particles: ParticleSystem;
  cooldown = 0;

  constructor(particles: ParticleSystem, scene: THREE.Scene) {
    this.particles = particles;
    scene.add(this.group);
  }

  throwDecoy(camera: THREE.Camera): boolean {
    if (this.cooldown > 0) return false;
    this.cooldown = 1.8;

    const pos = new THREE.Vector3();
    const dir = new THREE.Vector3();
    camera.getWorldPosition(pos);
    camera.getWorldDirection(dir);

    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.position.copy(pos).addScaledVector(dir, 0.5);
    this.group.add(mesh);

    const speed = 13.5;
    this.active.push({
      mesh,
      vx: dir.x * speed,
      vy: dir.y * speed + 3.2,
      vz: dir.z * speed,
    });
    sfx.playSwing();
    return true;
  }

  update(dt: number): { x: number; z: number }[] {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    const impacts: { x: number; z: number }[] = [];

    for (let i = this.active.length - 1; i >= 0; i--) {
      const d = this.active[i];
      d.vy -= 14.0 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += 9 * dt;
      d.mesh.rotation.z += 7 * dt;

      if (d.mesh.position.y <= 0.12) {
        const ix = d.mesh.position.x;
        const iz = d.mesh.position.z;
        this.group.remove(d.mesh);
        this.active.splice(i, 1);
        sfx.playGlassBreak();
        this.particles.spawnDebris(new THREE.Vector3(ix, 0.2, iz), '#86efac', 14, 4.2, 0.06);
        impacts.push({ x: ix, z: iz });
      }
    }
    return impacts;
  }
}
