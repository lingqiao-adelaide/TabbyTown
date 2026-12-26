/**
 * Keyboard and mouse state, mapped to named actions so keys can be remapped.
 * Presses are queued until consumed, so none are lost between fixed steps.
 */
export class Input<Action extends string> {
  private held = new Set<string>();
  private pressed = new Set<Action>();
  private mouseX = 0;
  private mouseY = 0;
  private dragging = false;
  /** A stick, as on a touch screen: right and forward, each up to 1. */
  readonly stick = { x: 0, y: 0 };
  /** Off while a menu is open, so its text fields and buttons work normally. */
  enabled = true;
  private abort = new AbortController();

  constructor(
    private readonly element: HTMLElement,
    private readonly bindings: Record<Action, string[]>,
  ) {
    const signal = this.abort.signal;
    window.addEventListener('keydown', (e) => this.keyDown(e), { signal });
    window.addEventListener('keyup', (e) => this.held.delete(e.code), { signal });
    window.addEventListener('blur', () => this.clear(), { signal });
    window.addEventListener('mousemove', (e) => this.mouseMove(e), { signal });
    element.addEventListener('mousedown', (e) => {
      this.dragging = true;
      this.press(`Mouse${e.button}`);
    }, { signal });
    window.addEventListener('mouseup', (e) => {
      this.dragging = false;
      this.held.delete(`Mouse${e.button}`);
    }, { signal });
  }

  isHeld(action: Action): boolean {
    return this.bindings[action].some((code) => this.held.has(code)) || this.held.has(`Touch:${action}`);
  }

  /** A button on the screen does the same as a key. */
  tap(action: Action, down: boolean): void {
    const key = `Touch:${action}`;
    if (!down) this.held.delete(key);
    else if (this.enabled) {
      this.held.add(key);
      this.pressed.add(action);
    }
  }

  /** Turns the camera, in the same measure as a mouse. */
  look(x: number, y: number): void {
    this.mouseX += x;
    this.mouseY += y;
  }

  consumePress(action: Action): boolean {
    return this.pressed.delete(action);
  }

  consumeMouse(): { x: number; y: number } {
    const delta = { x: this.mouseX, y: this.mouseY };
    this.mouseX = this.mouseY = 0;
    return delta;
  }

  clear(): void {
    this.held.clear();
    this.pressed.clear();
    this.mouseX = this.mouseY = 0;
    this.dragging = false;
  }

  dispose(): void {
    this.abort.abort();
  }

  private keyDown(e: KeyboardEvent): void {
    if (!this.enabled || e.metaKey || e.ctrlKey) return; // leave browser shortcuts alone
    if (this.bound(e.code).length) e.preventDefault();
    if (!e.repeat) this.press(e.code);
  }

  /** `code` is a key code, or Mouse0 for the left mouse button. */
  private press(code: string): void {
    this.bound(code).forEach((action) => this.pressed.add(action));
    this.held.add(code);
  }

  private bound(code: string): Action[] {
    return (Object.keys(this.bindings) as Action[]).filter((action) => this.bindings[action].includes(code));
  }

  private mouseMove(e: MouseEvent): void {
    // Without pointer lock, dragging still orbits the camera.
    if (document.pointerLockElement !== this.element && !this.dragging) return;
    this.mouseX += e.movementX;
    this.mouseY += e.movementY;
  }
}
