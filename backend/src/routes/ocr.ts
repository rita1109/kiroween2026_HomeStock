import { Router } from "express";
import { createWorker } from "tesseract.js";
import { authMiddleware } from "../middleware/auth.js";
import { householdMiddleware } from "../middleware/household.js";
import { fail, asyncHandler } from "../lib/errors.js";

const router = Router();

// All routes require authentication and household
router.use(authMiddleware);
router.use(householdMiddleware);

interface ItemCandidate {
  name: string;
  quantity: number;
  price: number | null;
  category_suggestion: string | null;
}

/**
 * アイテム名からカテゴリを推測する。
 * appConfig のカテゴリ名に合わせた簡易ヒューリスティクス。
 */
function suggestCategory(itemName: string): string | null {
  const text = itemName.toLowerCase();

  const foodKeywords = [
    "食品", "食べ物", "肉", "魚", "野菜", "果物", "パン", "米",
    "牛乳", "卵", "豆腐", "納豆", "ヨーグルト", "チーズ", "バター",
    "弁当", "おにぎり", "サラダ", "惣菜", "冷凍", "缶詰", "調味料",
    "醤油", "味噌", "砂糖", "塩", "油", "酢", "マヨネーズ", "ケチャップ",
    "ジュース", "水", "茶", "コーヒー", "ビール", "酒",
  ];
  const clothingKeywords = ["服", "シャツ", "パンツ", "靴下", "下着", "靴", "帽子", "コート"];
  const furnitureKeywords = ["家具", "椅子", "テーブル", "棚", "ソファ", "ベッド", "マット"];
  const officeKeywords = ["事務", "ペン", "ノート", "コピー", "用紙", "文房具", "封筒", "ファイル"];

  for (const kw of foodKeywords) {
    if (text.includes(kw)) return "食べ物";
  }
  for (const kw of clothingKeywords) {
    if (text.includes(kw)) return "服";
  }
  for (const kw of furnitureKeywords) {
    if (text.includes(kw)) return "家具";
  }
  for (const kw of officeKeywords) {
    if (text.includes(kw)) return "事務用品";
  }

  return null;
}

/**
 * OCR で抽出したレシートテキストをパースし、アイテム候補を返す。
 * - 合計行やヘッダ行はスキップ
 * - 行末の金額（¥123 / 123円 / 数字列）を価格として取り出す
 * - 価格の手前をアイテム名とする
 */
function parseReceiptText(text: string): ItemCandidate[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const items: ItemCandidate[] = [];

  const skipPattern =
    /合計|小計|税|消費|お釣|預|現金|クレジット|カード|ポイント|領収|レシート|日付|時間|店|TEL|電話|No\./i;

  for (const line of lines) {
    if (skipPattern.test(line)) continue;

    // 行末の価格を検出: ¥1,234 / ￥1234 / 1,234円 / 1234
    const priceMatch = line.match(/[¥￥]?\s*(\d[\d,]*)\s*円?\s*$/);
    if (!priceMatch) continue;

    const priceStr = priceMatch[1].replace(/,/g, "");
    const price = parseInt(priceStr, 10);
    if (!price || price <= 0) continue;

    const name = line.slice(0, priceMatch.index).replace(/[\s\t*×x]+$/, "").trim();
    if (!name) continue;

    items.push({
      name,
      quantity: 1,
      price,
      category_suggestion: suggestCategory(name),
    });
  }

  return items;
}

// POST /api/ocr/scan - レシート画像からアイテムを抽出
router.post(
  "/scan",
  asyncHandler(async (req, res) => {
    const { image } = req.body;

    if (!image) {
      fail("VALIDATION_ERROR", "画像データが必要です", { field: "image" });
    }

    // data URI から base64 本体を取り出す
    let base64Data: string = image;
    const dataUriMatch = image.match(/^data:image\/\w+;base64,(.+)$/);
    if (dataUriMatch) {
      base64Data = dataUriMatch[1];
    }

    const buffer = Buffer.from(base64Data, "base64");

    let text = "";
    try {
      const worker = await createWorker("jpn+eng");
      const result = await worker.recognize(buffer);
      text = result.data.text;
      await worker.terminate();
    } catch (err) {
      console.error("OCR error:", err);
      fail("INTERNAL", "OCR処理に失敗しました");
    }

    const items = parseReceiptText(text);

    res.json({
      success: true,
      data: { items },
    });
  })
);

export default router;
