import * as THREE from 'three';
import { sfx } from '../audio/sfx';

export type WeatherKind = 'dry' | 'drizzle' | 'storm';

export class WeatherSystem {
  kind: WeatherKind = 'dry';
  private phaseTimer = 55;
  private rainGroup: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainMat: THREE.LineBasicMaterial;
  private readonly dropCount = 420;

  private lightningTimer = 14;
  lightningFlash = 0;

  constructor(scene: THREE.Scene) {
    this.rainPositions = new Float32Array(this.dropCount * 6);
    for (let i = 0; i < this.dropCount; i++) {
      this.resetDrop(i, 0, 0, true);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainGroup = new THREE.LineSegments(geo, this.rainMat);
    this.rainGroup.frustumCulled = false;
    scene.add(this.rainGroup);
  }

  private resetDrop(i: number, cx: number, cz: number, randomHeight: boolean): void {
    const x = cx + (Math.random() - 0.5) * 26;
    const z = cz + (Math.random() - 0.5) * 26;
    const y = randomHeight ? 0.5 + Math.random() * 14 : 11 + Math.random() * 4;
    const idx = i * 6;
    this.rainPositions[idx] = x;
    this.rainPositions[idx + 1] = y;
    this.rainPositions[idx + 2] = z;
    this.rainPositions[idx + 3] = x + 0.08;
    this.rainPositions[idx + 4] = y - 0.55;
    this.rainPositions[idx + 5] = z + 0.05;
  }

  cycleWeather(): string {
    if (this.kind === 'dry') {
      this.kind = 'drizzle';
      this.phaseTimer = 70;
      return 'Weather: Light Warwick Drizzle';
    } else if (this.kind === 'drizzle') {
      this.kind = 'storm';
      this.phaseTimer = 75;
      return 'Weather: Heavy Storm & Thunder!';
    } else {
      this.kind = 'dry';
      this.phaseTimer = 80;
      return 'Weather: Overcast Dry';
    }
  }

  update(dt: number, playerX: number, playerZ: number, indoors: boolean): void {
    this.phaseTimer -= dt;
    if (this.phaseTimer <= 0) {
      const r = Math.random();
      this.kind = r < 0.52 ? 'dry' : r < 0.8 ? 'drizzle' : 'storm';
      this.phaseTimer = 55 + Math.random() * 45;
    }

    const intensity = this.kind === 'storm' ? 1.0 : this.kind === 'drizzle' ? 0.45 : 0;
    const targetOpacity = intensity * (indoors ? 0.16 : 0.42);
    this.rainMat.opacity += (targetOpacity - this.rainMat.opacity) * Math.min(1, dt * 3);

    // Update continuous procedural rain audio (muffled when indoors!)
    sfx.updateRainAmbience(intensity, indoors);

    if (this.rainMat.opacity > 0.02) {
      const fallSpeed = this.kind === 'storm' ? 19 : 13;
      const windX = this.kind === 'storm' ? 2.2 : 0.7;
      for (let i = 0; i < this.dropCount; i++) {
        const idx = i * 6;
        this.rainPositions[idx] += windX * dt;
        this.rainPositions[idx + 1] -= fallSpeed * dt;
        this.rainPositions[idx + 3] += windX * dt;
        this.rainPositions[idx + 4] -= fallSpeed * dt;

        if (
          this.rainPositions[idx + 1] < 0.1 ||
          Math.abs(this.rainPositions[idx] - playerX) > 15 ||
          Math.abs(this.rainPositions[idx + 2] - playerZ) > 15
        ) {
          this.resetDrop(i, playerX, playerZ, false);
        }
      }
      const attr = this.rainGroup.geometry.getAttribute('position') as THREE.BufferAttribute;
      attr.needsUpdate = true;
    }

    // Occasional dramatic lightning flash + distant thunder during storms
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
    }
    if (this.kind === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 11 + Math.random() * 14;
        this.lightningFlash = 1.0;
        sfx.playThunder();
      }
    }
  }
}
