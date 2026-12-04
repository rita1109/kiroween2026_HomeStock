/**
 * レシート読み取り（OCR）の「修正の学習」の規則（純粋関数）。DB や HTTP には依存しない。
 *
 * 確認画面で直した「読み取られた文字 → 品名・カテゴリ」を世帯ごとに覚え、次に同じ文字が読み取られたときに反映する。
 */

export const ORIGINAL_TEXT_MAX = 200;
export const CORRECTED_NAME_MAX = 100;
export const MAX_CORRECTIONS_PER_REQUEST = 50;
/** 世帯あたりの記録の上限。超えたら、古いものから消す */
export const MAX_CORRECTIONS_PER_HOUSEHOLD = 300;

/**
 * 読み取られた文字を、照合用に揃える。
 * NFKC（全角半角・互換文字を揃える）→ 空白をすべて除く → 小文字。
 * 「牛乳 1L」「牛乳１Ｌ」「牛乳1l」は、同じ値になる。
 */
export function normalizeOcrText(text: string): string {
  return String(text ?? "")
    .normalize("NFKC")
    .replace(/\s+/g, "")
    .toLowerCase();
}

export interface CorrectionInput {
  originalText: string; // 正規化済み
  correctedName: string;
  categoryId: string | null;
}

export type CorrectionsValidation = { ok: true; value: CorrectionInput[] } | { ok: false; message: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 学習の保存の入力を検証し、正規化する。
 * 読み取られた文字と同じ（正規化して同じ）品名で、カテゴリも指定がないものは、学ぶことがないので除く。
 */
export function validateCorrections(body: unknown): CorrectionsValidation {
  const list = (body as { corrections?: unknown } | null | undefined)?.corrections;
  if (!Array.isArray(list)) return { ok: false, message: "corrections は配列で指定してください" };
  if (list.length > MAX_CORRECTIONS_PER_REQUEST) {
    return { ok: false, message: `一度に保存できるのは${MAX_CORRECTIONS_PER_REQUEST}件までです` };
  }

  const result: CorrectionInput[] = [];
  for (const entry of list) {
    const e = (entry ?? {}) as Record<string, unknown>;
    if (typeof e.original_text !== "string" || typeof e.corrected_name !== "string") {
      return { ok: false, message: "original_text と corrected_name は文字列で指定してください" };
    }
    const originalText = normalizeOcrText(e.original_text);
    const correctedName = e.corrected_name.trim();
    if (originalText.length === 0 || originalText.length > ORIGINAL_TEXT_MAX) {
      return { ok: false, message: `読み取られた文字は1〜${ORIGINAL_TEXT_MAX}文字で指定してください` };
    }
    if (correctedName.length === 0 || correctedName.length > CORRECTED_NAME_MAX) {
      return { ok: false, message: `品名は1〜${CORRECTED_NAME_MAX}文字で指定してください` };
    }
    let categoryId: string | null = null;
    if (e.category_id !== undefined && e.category_id !== null && e.category_id !== "") {
      if (typeof e.category_id !== "string" || !UUID.test(e.category_id)) {
        return { ok: false, message: "category_id の形式が正しくありません" };
      }
      categoryId = e.category_id;
    }
    if (categoryId === null && normalizeOcrText(correctedName) === originalText) continue; // 学ぶことがない
    result.push({ originalText, correctedName, categoryId });
  }

  // 同じ文字が複数あるときは、あとのものを使う
  const byText = new Map(result.map((c) => [c.originalText, c]));
  return { ok: true, value: [...byText.values()] };
}

export interface LearnedCorrection {
  correctedName: string;
  categoryName: string | null;
}

export interface OcrItem {
  name: string;
  quantity: number;
  price: number | null;
  category_suggestion: string | null;
}

export type OcrItemWithLearning = OcrItem & {
  /** 読み取られた文字（学習の照合・保存に使う） */
  original_text: string;
  /** 学習した内容を反映したか */
  learned: boolean;
};

/**
 * 読み取り結果に、学習した内容を反映する。
 * 品名は、学習した品名に置き換える。カテゴリは、学習したカテゴリがあるときだけ置き換える
 * （なければ、キーワードからの提案をそのまま使う）。
 */
export function applyCorrections(items: OcrItem[], learned: Map<string, LearnedCorrection>): OcrItemWithLearning[] {
  return items.map((item) => {
    const hit = learned.get(normalizeOcrText(item.name));
    if (!hit) return { ...item, original_text: item.name, learned: false };
    return {
      ...item,
      name: hit.correctedName,
      category_suggestion: hit.categoryName ?? item.category_suggestion,
      original_text: item.name,
      learned: true,
    };
  });
}
