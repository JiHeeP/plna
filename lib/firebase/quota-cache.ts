/**
 * Firestore 읽기 쿼터 보호를 위한 공용 메모리 캐시 + 쿨다운 가드.
 *
 * 위젯 요약과 주간 대시보드가 각자 들고 있던 TTL 캐시 및
 * RESOURCE_EXHAUSTED 쿨다운 타이머를 하나의 모듈로 통합한다.
 */

const DEFAULT_COOLDOWN_MS = 2 * 60 * 1000;

export function isQuotaExceededError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return /quota exceeded|resource_exhausted/i.test(message);
}

export interface QuotaAwareCache<T> {
  get(key: string, now?: number): T | null;
  getStale(key: string): T | null;
  set(key: string, value: T, now?: number): void;
  isInCooldown(now?: number): boolean;
  cooldownUntil(): number;
  markQuotaExceeded(now?: number): void;
  clear(): void;
}

export function createQuotaAwareCache<T>(options: {
  ttlMs: () => number;
  cooldownMs?: number;
}): QuotaAwareCache<T> {
  const entries = new Map<string, { expiresAt: number; value: T }>();
  const cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
  let cooldownUntil = 0;

  return {
    get(key: string, now = Date.now()) {
      const entry = entries.get(key);
      if (!entry) return null;
      return entry.expiresAt > now ? entry.value : null;
    },
    getStale(key: string) {
      return entries.get(key)?.value ?? null;
    },
    set(key: string, value: T, now = Date.now()) {
      const ttl = options.ttlMs();
      if (ttl <= 0) {
        entries.delete(key);
        return;
      }
      entries.set(key, { expiresAt: now + ttl, value });
    },
    isInCooldown(now = Date.now()) {
      return cooldownUntil > now;
    },
    cooldownUntil() {
      return cooldownUntil;
    },
    markQuotaExceeded(now = Date.now()) {
      cooldownUntil = now + cooldownMs;
    },
    clear() {
      entries.clear();
      cooldownUntil = 0;
    },
  };
}
