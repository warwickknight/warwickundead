import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  life: number;
  maxLife: number;
  rotSpeed: number;
  grow?: boolean;
}

export class ParticleSystem {
  private particles: Particle[] = [];
  private group = new THREE.Group();
  private boxGeo = new THREE.BoxGeometry(1, 1, 1);

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  spawnDebris(
    origin: THREE.Vector3,
    colorHex: string,
    count: number,
    speed = 3.2,
    size = 0.09
  ): void {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.75,
    });

    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.boxGeo, mat);
      const s = size * (0.6 + Math.random() * 0.9);
      m.scale.set(s, s * (0.5 + Math.random() * 0.8), s);
      m.position.set(
        origin.x + (Math.random() - 0.5) * 0.3,
        origin.y + (Math.random() - 0.5) * 0.3,
        origin.z + (Math.random() - 0.5) * 0.3
      );
      this.group.add(m);

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        mesh: m,
        vx: Math.cos(angle) * spd,
        vy: 1.5 + Math.random() * speed * 0.9,
        vz: Math.sin(angle) * spd,
        gravity: 11.5,
        life: 0.55 + Math.random() * 0.45,
        maxLife: 1.0,
        rotSpeed: (Math.random() - 0.5) * 10,
      });
    }
  }

  spawnSparks(origin: THREE.Vector3, count = 8): void {
    const mat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.boxGeo, mat);
      m.scale.set(0.03, 0.03, 0.08);
      m.position.copy(origin);
      this.group.add(m);

      const angle = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 3.5;
      this.particles.push({
        mesh: m,
        vx: Math.cos(angle) * spd,
        vy: 1.2 + Math.random() * 2.5,
        vz: Math.sin(angle) * spd,
        gravity: 9.0,
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        rotSpeed: 8,
      });
    }
  }

  spawnFireSmoke(origin: THREE.Vector3): void {
    const isFire = Math.random() < 0.55;
    const mat = new THREE.MeshBasicMaterial({
      color: isFire ? (Math.random() < 0.5 ? '#f97316' : '#facc15') : '#374151',
      transparent: true,
      opacity: isFire ? 0.85 : 0.65,
    });
    const m = new THREE.Mesh(this.boxGeo, mat);
    const s = isFire ? 0.22 : 0.32;
    m.scale.set(s, s, s);
    m.position.set(
      origin.x + (Math.random() - 0.5) * 0.8,
      origin.y + 0.3,
      origin.z + (Math.random() - 0.5) * 0.8
    );
    this.group.add(m);

    this.particles.push({
      mesh: m,
      vx: (Math.random() - 0.5) * 0.6,
      vy: isFire ? 1.8 + Math.random() * 1.2 : 1.4 + Math.random() * 1.0,
      vz: (Math.random() - 0.5) * 0.6,
      gravity: -0.5,
      life: isFire ? 0.45 : 1.1,
      maxLife: isFire ? 0.45 : 1.1,
      rotSpeed: 2,
      grow: true,
    });
  }

  spawnExplosion(origin: THREE.Vector3): void {
    this.spawnDebris(origin, '#1f2937', 22, 7.5, 0.16);
    this.spawnDebris(origin, '#f97316', 18, 6.0, 0.28);
    this.spawnDebris(origin, '#fde047', 12, 5.0, 0.24);
    for (let i = 0; i < 14; i++) {
      this.spawnFireSmoke(origin);
    }
  }

  update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }

      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;

      if (p.mesh.position.y < 0.05 && p.gravity > 0) {
        p.mesh.position.y = 0.05;
        p.vy *= -0.3;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }

      p.mesh.rotation.x += p.rotSpeed * dt;
      p.mesh.rotation.y += p.rotSpeed * 0.7 * dt;

      if (p.grow) {
        const s = 1 + dt * 1.6;
        p.mesh.scale.multiplyScalar(s);
      }
    }
  }
}
