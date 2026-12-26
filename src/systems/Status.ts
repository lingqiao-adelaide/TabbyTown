import { CONDITIONS, LIFE, NEEDS, type Condition, type Harm, type Need, type Part } from '../config/life';

export interface StatusSave {
  needs: Record<Need, number>;
  conditions: Partial<Record<Condition, number>>;
  relaxed: boolean;
  /** Missing in older saves. */
  health?: number;
}
export type Mood = 'happy' | 'content' | 'grumpy';

const clamp = (v: number) => Math.min(100, Math.max(0, v));

/** The cat's needs, conditions and mood. Knows nothing about the 3D world. */
export class Status {
  readonly needs: Record<Need, number> = { ...LIFE.start };
  /** Seconds left of each condition. */
  readonly conditions = new Map<Condition, number>();
  /** Relaxed mode: needs never fall. */
  relaxed = false;

  /** From 0, fainting, to 100. It only falls when a need is empty or something hurts. */
  health = 100;
  /** What wore the health down last. */
  harm: Harm = 'injury';

  constructor(
    private readonly onLow: (need: Need) => void = () => {},
    /** Food or water has run out. */
    private readonly onEmpty: (need: 'food' | 'water') => void = () => {},
    private readonly onWeak: () => void = () => {},
  ) {}

  update(dt: number, activity: { running: boolean; asleep: boolean; pace?: Part['pace'] }): void {
    for (const [name, left] of this.conditions) {
      if (left <= dt) this.conditions.delete(name);
      else this.conditions.set(name, left - dt);
    }
    if (this.relaxed) return;
    for (const need of NEEDS) {
      if (need === 'energy' && activity.asleep) continue;
      let rate = 100 / (LIFE.minutesToEmpty[need] * 60);
      rate *= activity.pace?.[need] ?? 1;
      if (activity.asleep) rate *= this.needs.energy < 100 ? LIFE.sleep.otherNeeds : LIFE.nightNeeds;
      if (need === 'energy' && activity.running) rate *= LIFE.runningEnergyFactor;
      if (need === 'fun' && this.conditions.has('cosy')) rate *= LIFE.cosyFunFactor;
      this.add(need, -rate * dt);
    }
    const { toFaint, toHeal, asleep, mending } = LIFE.health;
    const empty = (['food', 'water'] as const).filter((n) => this.needs[n] <= 0);
    if (empty.length) this.hurt((100 / toFaint) * empty.length * dt, empty.includes('water') ? 'water' : 'food');
    else if (this.health > 0 && !this.isLow('food') && !this.isLow('water')) { // at 0 it is about to faint
      const pace = (activity.asleep ? asleep : 1) * (this.conditions.has('mending') ? mending : 1);
      this.health = clamp(this.health + (100 / toHeal) * pace * dt);
    }
  }

  /** Takes health away. */
  hurt(amount: number, harm: Harm): void {
    if (this.relaxed) return;
    const before = this.health;
    this.health = clamp(before - amount);
    this.harm = harm;
    if (before >= LIFE.health.weak && this.weak && this.health > 0) this.onWeak();
  }

  /** Looked after by the vet. */
  recover(): void {
    const { needs, health } = LIFE.faint;
    this.health = Math.max(this.health, health);
    for (const need of NEEDS) this.needs[need] = Math.max(this.needs[need], needs[need]);
    this.conditions.clear();
    this.begin('mending');
  }

  get weak(): boolean {
    return this.health < LIFE.health.weak;
  }

  /** Changes a need and returns how much it really changed. */
  add(need: Need, amount: number): number {
    if (this.relaxed && amount < 0) return 0;
    const before = this.needs[need];
    this.needs[need] = clamp(before + amount);
    if (before >= LIFE.low && this.needs[need] < LIFE.low) this.onLow(need);
    if (before > 0 && this.needs[need] <= 0 && (need === 'food' || need === 'water')) this.onEmpty(need);
    return this.needs[need] - before;
  }

  isLow(need: Need): boolean {
    return this.needs[need] < LIFE.low;
  }

  begin(condition: Condition): void {
    this.conditions.set(condition, CONDITIONS[condition].seconds);
  }

  end(condition: Condition): void {
    this.conditions.delete(condition);
  }

  get mood(): Mood {
    const values = NEEDS.map((n) => this.needs[n]);
    const lowest = Math.min(...values);
    const average = values.reduce((a, b) => a + b, 0) / values.length;
    if (this.weak || this.conditions.has('hurt') || lowest < 12 || average < 35 || this.conditions.has('wet')) return 'grumpy';
    return average > 65 && lowest > LIFE.low ? 'happy' : 'content';
  }

  get canRun(): boolean {
    return !this.isLow('energy') && (this.conditions.has('fright') || (!this.weak && !this.conditions.has('hurt')));
  }

  get speedScale(): number {
    return (this.isLow('food') ? LIFE.hungrySpeed : 1) * (this.conditions.has('zoomies') ? LIFE.zoomSpeed : 1) * (this.weak ? LIFE.health.slow : 1);
  }

  save(): StatusSave {
    return { needs: { ...this.needs }, conditions: Object.fromEntries(this.conditions), relaxed: this.relaxed, health: this.health };
  }

  load(data: StatusSave): void {
    for (const need of NEEDS) this.needs[need] = clamp(Number(data.needs?.[need] ?? LIFE.start[need]));
    this.conditions.clear();
    for (const [name, left] of Object.entries(data.conditions ?? {})) {
      if (name in CONDITIONS && Number(left) > 0) this.conditions.set(name as Condition, Number(left));
    }
    this.relaxed = data.relaxed === true;
    this.health = clamp(Number(data.health ?? 100));
  }
}
