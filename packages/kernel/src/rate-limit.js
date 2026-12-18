/** Small in-process limiter for authentication failures. No external store. */
export class FailureLimiter {
  constructor({ max, windowMs, now = () => Date.now() }) {
    this.max = max;
    this.windowMs = windowMs;
    this.now = now;
    this.entries = new Map();
  }

  clearExpired() {
    const current = this.now();
    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= current) this.entries.delete(key);
    }
  }

  retryAfterSeconds(key) {
    const entry = this.entries.get(key);
    if (!entry) return 0;
    const current = this.now();
    if (entry.resetAt <= current) {
      this.entries.delete(key);
      return 0;
    }
    return entry.count >= this.max ? Math.max(1, Math.ceil((entry.resetAt - current) / 1000)) : 0;
  }

  recordFailure(key) {
    if (this.entries.size > 5000) this.clearExpired();
    const current = this.now();
    const entry = this.entries.get(key);
    if (!entry || entry.resetAt <= current) {
      this.entries.set(key, { count: 1, resetAt: current + this.windowMs });
    } else {
      entry.count += 1;
    }
  }

  reset(key) {
    this.entries.delete(key);
  }
}
