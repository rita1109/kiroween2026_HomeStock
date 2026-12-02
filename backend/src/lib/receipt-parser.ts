/**
 * OCR で読み取ったレシート本文から、アイテム候補を取り出す。
 *
 * Tesseract の日本語出力には次のような癖があるため、解析の前に整形する。
 *  - 文字の間に余計な空白が入る（「トイ レッ トペ ー パ ー」）
 *  - 「¥」が「\」と誤認識される
 *  - 桁区切りの「,」が「.」になる（「2.000」）
 * 認識そのものの誤り（「ボールペン」→「ポールペッン」）は直せないので、
 * 確認画面でユーザーが修正する前提にしている。
 */

export interface ItemCandidate {
  name: string;
  quantity: number;
  price: number | null;
  category_suggestion: string | null;
}

export interface CategoryHint {
  name: string;
  /** アイテム名にこの語が含まれたら、このカテゴリを提案する */
  keywords?: string[];
}

// ひらがな・カタカナ（長音「ー」を含む）・漢字
const CJK = "\\u3040-\\u30ff\\u3400-\\u9fff";

const SKIP_LINE =
  /合計|小計|税|消費|お釣|おつり|預|現金|クレジット|カード|ポイント|領収|レシート|日付|TEL|電話|No\.|ありがとう|責任者|レジ|担当/i;

// 日付・時刻・電話番号の末尾の数字を、金額と取り違えないための除外
const DATE_TIME_PHONE =
  /\d{1,2}:\d{2}|\d{4}\s*年|\d{1,2}\s*月\s*\d{1,2}\s*日|\d{2,4}[/-]\d{1,2}[/-]\d{1,2}|\d{2,4}-\d{2,4}-\d{3,4}/;

const HAS_LETTER = /[A-Za-z\u3040-\u30ff\u3400-\u9fff]/;

// 行末の金額。「¥198」「198円」「1,102」「2.000」（誤認識の桁区切り）を受け付ける
const LINE_WITH_PRICE =
  /^(.*?)\s*¥?\s*(\d{1,3}(?:[,.]\d{3})+|\d+)\s*円?\s*[*※軽]?\s*$/;

const MAX_PRICE = 1_000_000;
const MAX_NAME_LENGTH = 100;

/** 1行を解析しやすい形に整える */
export function normalizeLine(raw: string): string {
  return raw
    .normalize("NFKC") // 全角英数字・￥ を半角に揃える
    .replace(/\\(?=\s*\d)/g, "¥") // 「\198」→「¥198」
    .replace(new RegExp(`(?<=[${CJK}])[ \\t]+(?=[${CJK}])`, "g"), "") // 文字間の空白を詰める
    .replace(new RegExp(`(?<=\\d)[ \\t]+(?=[${CJK}])`, "g"), "") // 「6 枚」→「6枚」
    .replace(/[ \t]+/g, " ")
    .trim();
}

export function suggestCategory(
  itemName: string,
  categories: CategoryHint[]
): string | null {
  for (const category of categories) {
    if (category.keywords?.some((keyword) => itemName.includes(keyword))) {
      return category.name;
    }
  }
  return null;
}

export function parseReceiptText(
  text: string,
  categories: CategoryHint[]
): ItemCandidate[] {
  const items: ItemCandidate[] = [];

  for (const rawLine of text.split("\n")) {
    const line = normalizeLine(rawLine);
    if (!line) continue;
    if (SKIP_LINE.test(line) || DATE_TIME_PHONE.test(line)) continue;

    const match = line.match(LINE_WITH_PRICE);
    if (!match) continue;

    const price = parseInt(match[2].replace(/[,.]/g, ""), 10);
    if (!Number.isFinite(price) || price <= 0 || price > MAX_PRICE) continue;

    let name = match[1];

    // 「牛乳 ×2」形式の数量
    let quantity = 1;
    const qty = name.match(/\s*[×xX]\s*(\d{1,2})\s*$/);
    if (qty && qty.index !== undefined) {
      quantity = Math.max(1, parseInt(qty[1], 10));
      name = name.slice(0, qty.index);
    }

    name = name
      .replace(/^[\s*※・]+/, "")
      .replace(/[\s¥*※軽.・,]+$/, "")
      .slice(0, MAX_NAME_LENGTH);

    // 数字だけの行（商品コードなど）は商品名として扱わない
    if (!name || !HAS_LETTER.test(name)) continue;

    items.push({
      name,
      quantity,
      price,
      category_suggestion: suggestCategory(name, categories),
    });
  }

  return items;
}
