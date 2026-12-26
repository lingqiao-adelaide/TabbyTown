/** Small tuning readout, toggled with the backquote key. */
export class DebugPanel {
  private readonly root = document.createElement('pre');
  private frames = 0;
  private elapsed = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'debug';
    this.root.hidden = true;
    parent.append(this.root);
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Backquote') this.root.hidden = !this.root.hidden;
    });
  }

  update(dt: number, lines: () => Record<string, string | number>): void {
    this.frames++;
    this.elapsed += dt;
    if (this.elapsed < 0.25) return;
    if (!this.root.hidden) {
      const all = { fps: Math.round(this.frames / this.elapsed), ...lines() };
      this.root.textContent = Object.entries(all).map(([k, v]) => `${k.padEnd(11)}${v}`).join('\n');
    }
    this.frames = this.elapsed = 0;
  }
}
