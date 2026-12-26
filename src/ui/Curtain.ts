const FADE = 280;

/** Covers the screen while the cat goes from one scene to another. */
export class Curtain {
  private readonly root = document.createElement('div');

  constructor(parent: HTMLElement) {
    this.root.className = 'curtain';
    this.root.setAttribute('role', 'status');
    parent.append(this.root);
  }

  async close(text: string): Promise<void> {
    this.root.textContent = text;
    this.root.classList.add('on');
    await new Promise((resolve) => setTimeout(resolve, FADE));
  }

  open(): void {
    this.root.classList.remove('on');
  }
}
