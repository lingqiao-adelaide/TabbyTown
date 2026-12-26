/** Finds the sharpest picture this device can draw smoothly. */
export class Pace {
  private time = 0;
  private frames = 0;
  private calm = 0;
  private ceiling: number;

  constructor(public ratio: number, private readonly least = 0.7) {
    this.ceiling = ratio;
  }

  /** Takes the seconds a frame took. Returns true if the ratio has changed. */
  frame(dt: number): boolean {
    if (dt <= 0 || dt > 0.25) return false; // the page was hidden, or something was loading
    this.time += dt;
    this.frames++;
    if (this.time < 2) return false;
    const each = this.time / this.frames;
    this.time = this.frames = 0;
    const was = this.ratio;
    if (each > 1 / 42 && this.ratio > this.least) {
      // What was too much once is not tried again soon.
      this.ceiling = Math.max(this.least, this.ratio * 0.95);
      this.ratio = Math.max(this.least, this.ratio * 0.86);
      this.calm = 0;
    } else if (each < 1 / 55 && this.ratio < this.ceiling && ++this.calm >= 5) {
      this.ratio = Math.min(this.ceiling, this.ratio * 1.06);
      this.calm = 0;
    }
    return this.ratio !== was;
  }
}
