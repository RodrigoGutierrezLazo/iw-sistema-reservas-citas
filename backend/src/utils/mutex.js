/**
 * Mutex por clave en memoria para serializar reservas concurrentes
 * por profesional dentro de un mismo inquilino (HU-026 / S-04).
 */
export class KeyedMutex {
  constructor() {
    this.queues = new Map();
  }

  async runExclusive(key, task) {
    const previous = this.queues.get(key) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => {
      release = resolve;
    });

    const tail = previous.then(() => current, () => current);
    this.queues.set(key, tail);

    try {
      await previous;
      return await task();
    } finally {
      release();
      if (this.queues.get(key) === tail) {
        this.queues.delete(key);
      }
    }
  }
}
