type Handler<T> = (payload: T) => void;

/** Minimal typed event bus. `Events` maps event names to payload types. */
export class EventBus<Events extends object> {
  private handlers = new Map<keyof Events, Set<Handler<never>>>();

  /** Subscribes and returns a function that unsubscribes. */
  on<K extends keyof Events>(name: K, handler: Handler<Events[K]>): () => void {
    let set = this.handlers.get(name);
    if (!set) this.handlers.set(name, (set = new Set()));
    set.add(handler as Handler<never>);
    return () => set.delete(handler as Handler<never>);
  }

  emit<K extends keyof Events>(name: K, payload: Events[K]): void {
    this.handlers.get(name)?.forEach((h) => (h as Handler<Events[K]>)(payload));
  }
}
