import client from "./client";

export interface DealSite {
  id: string;
  name: string;
  url: string;
  icon: string | null;
  created_at: string;
}

export interface DealSites {
  items: DealSite[];
  kiro_message: string | null;
}

export async function getDealSites(): Promise<DealSites> {
  const { data } = await client.get<DealSites>("/api/deals");
  return data;
}

/** 二重送信を防ぐため、同じ操作の再送には同じ idempotencyKey を渡す */
export async function addDealSite(
  site: { name: string; url: string; icon?: string },
  idempotencyKey?: string
): Promise<DealSites> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const { data } = await client.post<DealSites>("/api/deals", site, { headers });
  return data;
}

export async function deleteDealSite(id: string): Promise<DealSites> {
  const { data } = await client.delete<DealSites>(`/api/deals/${id}`);
  return data;
}

/** 画面に出す短い名前（ドメイン）。www. は省く */
export function displayHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * 外部リンクとして開いてよい URL か。サーバーで検証済みだが、画面でも http(s) 以外は
 * リンクにしない（古いデータや、DB への直接の書き込みがあっても、スクリプトが動かないように）。
 */
export function isSafeHttpUrl(url: string): boolean {
  try {
    const protocol = new URL(url).protocol;
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}
