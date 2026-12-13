export type DayPhase = 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';

export class DayNightCycle {
  // Full cycle = 240s (4 minutes): 0.0..0.625 day (2.5m), 0.625..1.0 night (1.5m)
  readonly cycleDuration = 240;
  dayCount = 1;
  timeOfDay = 0.14; // Start in bright morning

  get isDaylight(): boolean {
    return this.timeOfDay >= 0.02 && this.timeOfDay < 0.625;
  }

  get phase(): DayPhase {
    const t = this.timeOfDay;
    if (t < 0.06 || t >= 0.94) return 'DAWN';
    if (t < 0.56) return 'DAY';
    if (t < 0.66) return 'DUSK';
    return 'NIGHT';
  }

  /**
   * 0 = full bright day, 1 = full dark night (smoothly blended over dusk & dawn)
   */
  get nightFactor(): number {
    const t = this.timeOfDay;
    if (t >= 0.06 && t < 0.56) return 0;
    if (t >= 0.66 && t < 0.94) return 1;
    if (t >= 0.56 && t < 0.66) {
      return (t - 0.56) / 0.1;
    }
    // Dawn transition: 0.94..1.0 -> 0.0..0.06 (total span 0.12)
    const distFromDawnStart = t >= 0.94 ? t - 0.94 : t + 0.06;
    return Math.max(0, 1 - distFromDawnStart / 0.12);
  }

  /**
   * 0..1 dusk warmth factor peaking right around sunset/sunrise
   */
  get duskFactor(): number {
    const nf = this.nightFactor;
    return Math.sin(nf * Math.PI);
  }

  update(dt: number): { dawnTriggered: boolean; nightTriggered: boolean } {
    const wasDay = this.isDaylight;
    const prevTime = this.timeOfDay;

    this.timeOfDay += dt / this.cycleDuration;
    if (this.timeOfDay >= 1) {
      this.timeOfDay -= 1;
      this.dayCount += 1;
    }

    const nowDay = this.isDaylight;
    const dawnTriggered = !wasDay && nowDay;
    const nightTriggered = wasDay && !nowDay && prevTime < 0.625;
    return { dawnTriggered, nightTriggered };
  }

  /**
   * Convenience jump for testing: jumps to Dusk -> Night -> Dawn -> Morning
   */
  skipToNextPhase(): string {
    if (this.timeOfDay < 0.58) {
      this.timeOfDay = 0.61; // Right before nightfall
      return 'Skipped to Dusk (night falling!)';
    } else if (this.timeOfDay < 0.92) {
      this.timeOfDay = 0.97; // Right before dawn
      return 'Skipped to Dawn (sun rising!)';
    } else {
      this.dayCount += 1;
      this.timeOfDay = 0.15;
      return `Skipped to Day ${this.dayCount} Morning`;
    }
  }
}
