/**
 * NDJSON（1 行 1 JSON）の読み取り（純粋関数）。
 * ネットワークから届く本文は、行の途中で切れて届くので、残りを持ち越して、次の塊とつなげる。
 */

export interface NdjsonResult {
  /** 完全な行から読み取れた値 */
  events: unknown[];
  /** 次の塊に持ち越す、行の途中の残り */
  rest: string;
}

/** `rest`（前回の残り）に `chunk` をつなげ、完全な行だけを解釈する。壊れた行・空行は、無視する */
export function parseNdjsonChunk(rest: string, chunk: string): NdjsonResult {
  const lines = (rest + chunk).split("\n");
  const remainder = lines.pop() ?? "";
  const events: unknown[] = [];
  for (const line of lines) {
    const text = line.trim();
    if (!text) continue;
    try {
      events.push(JSON.parse(text));
    } catch {
      // 壊れた行は読み飛ばす（途中経過より、最後の結果を受け取ることを優先する）
    }
  }
  return { events, rest: remainder };
}
