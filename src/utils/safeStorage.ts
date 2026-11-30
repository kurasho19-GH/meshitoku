// ==========================================
// メシトク - 安全なローカルデータ永続化＆破損時フォールバックユーティリティ
// JSON構文エラーだけでなく "null" や型不一致データ混入時もクラッシュせず安全に復元
// ==========================================

export function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/** 文字列配列（選択タグ等）の安全な読み込み */
export function readSafeStringArray(key: string, fallback: string[]): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return fallback;
  }
}

/** オブジェクト配列（買い物リスト・底値帳等）の安全な読み込み */
export function readSafeObjectArray<T>(
  key: string,
  fallback: T[],
  isValidItem: (item: unknown) => item is T
): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    const valid = parsed.filter(isValidItem);
    return valid;
  } catch {
    return fallback;
  }
}

/** Recordマップ（在庫台帳・分量倍率等）の安全な読み込み */
export function readSafeRecord<T>(
  key: string,
  fallback: Record<string, T>,
  isValidValue?: (val: unknown) => val is T
): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed)) return fallback;
    if (!isValidValue) {
      return parsed as Record<string, T>;
    }
    const clean: Record<string, T> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (isValidValue(v)) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return fallback;
  }
}

/** 安全なJSON書き込み */
export function writeSafeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ストレージ容量上限やプライベートブラウジング制限時は無視して継続
  }
}
