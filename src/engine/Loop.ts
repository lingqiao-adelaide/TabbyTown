/** Fixed-step simulation with interpolated rendering. */
export class Loop {
  private last = 0;
  private accumulator = 0;
  private handle = 0;

  constructor(
    private readonly step: number,
    private readonly simulate: (dt: number) => void,
    private readonly render: (dt: number, alpha: number) => void,
  ) {}

  start(): void {
    this.last = performance.now();
    const frame = (now: number) => {
      this.handle = requestAnimationFrame(frame);
      const dt = Math.min(Math.max((now - this.last) / 1000, 0), 0.1);
      this.last = now;
      this.accumulator += dt;
      while (this.accumulator >= this.step) {
        this.simulate(this.step);
        this.accumulator -= this.step;
      }
      this.render(dt, this.accumulator / this.step);
    };
    this.handle = requestAnimationFrame(frame);
  }

  stop(): void {
    cancelAnimationFrame(this.handle);
  }
}
