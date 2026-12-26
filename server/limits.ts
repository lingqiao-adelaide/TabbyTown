/** Lets so many things through at once, and so many per second after that. */
export class Allowance {
  private left: number;
  private last: number;

  constructor(private readonly most: number, private readonly perSecond: number, private readonly now: () => number = Date.now) {
    this.left = most;
    this.last = now();
  }

  /** Takes `amount` if there is enough. */
  take(amount = 1): boolean {
    this.refill();
    if (this.left < amount) return false;
    this.left -= amount;
    return true;
  }

  get empty(): boolean {
    this.refill();
    return this.left < 1;
  }

  get full(): boolean {
    this.refill();
    return this.left >= this.most;
  }

  private refill(): void {
    const now = this.now();
    this.left = Math.min(this.most, this.left + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
  }
}

/** One allowance for each visitor's address. Those that are not in use are forgotten. */
export class Allowances {
  private readonly each = new Map<string, Allowance>();

  constructor(private readonly most: number, private readonly perSecond: number, private readonly now: () => number = Date.now) {}

  of(who: string): Allowance {
    let mine = this.each.get(who);
    if (!mine) this.each.set(who, (mine = new Allowance(this.most, this.perSecond, this.now)));
    return mine;
  }

  tidy(): void {
    for (const [who, allowance] of this.each) if (allowance.full) this.each.delete(who);
  }
}
