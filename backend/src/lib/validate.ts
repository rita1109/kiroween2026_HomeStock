/**
 * 入力の検証（純粋関数）。信用できない入力（req.body）を、型・長さ・範囲で確かめる。
 *
 * これまでは「あれば通す」ルートが多く、想定外の値（配列・巨大な数・長すぎる文字列）が DB まで届いて、
 * 400 ではなく 500 になったり、列の長さ・範囲の制約に当たったりしていた。
 * 失敗は fail("VALIDATION_ERROR", ...) で、{ field } つきの 400 にする。
 */
import type { NextFunction, Request, Response } from "express";
import { AppError, fail } from "./errors.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** PostgreSQL の INT の上限 */
export const MAX_INT = 2_147_483_647;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** 文字数は、見た目の文字（コードポイント）で数える（絵文字を 2 文字に数えない） */
function length(text: string): number {
  return [...text].length;
}

/** 必須の文字列。前後の空白を取り、空・長すぎる・文字列でない値は 400 */
export function requireText(value: unknown, label: string, max: number, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    fail("VALIDATION_ERROR", `${label}は必須です`, { field });
  }
  const text = value.trim();
  if (length(text) > max) fail("VALIDATION_ERROR", `${label}は${max}文字以内で入力してください`, { field });
  return text;
}

/** 任意の文字列。未指定・null・空は null。文字列でない・長すぎる値は 400 */
export function optionalText(value: unknown, label: string, max: number, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") fail("VALIDATION_ERROR", `${label}の形式が正しくありません`, { field });
  const text = value.trim();
  if (text === "") return null;
  if (length(text) > max) fail("VALIDATION_ERROR", `${label}は${max}文字以内で入力してください`, { field });
  return text;
}

/** 整数（min 以上 max 以下）。小数・NaN・無限大・文字列は 400 */
export function requireInt(value: unknown, label: string, min: number, max: number, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    fail("VALIDATION_ERROR", `${label}は${min.toLocaleString("ja-JP")}〜${max.toLocaleString("ja-JP")}の整数で指定してください`, { field });
  }
  return value;
}

/** 実在する日付（YYYY-MM-DD）。2 月 30 日などは通さない。未来の日付も通す（消費期限用） */
export function isRealDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** 任意の日付。未指定・null・空は null。形式が違う・実在しない日付は 400 */
export function optionalDate(value: unknown, label: string, field: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (!isRealDate(value)) fail("VALIDATION_ERROR", `${label}は YYYY-MM-DD の形式で、実在する日付を指定してください`, { field });
  return value;
}

/** メールアドレスの正規化。前後の空白を取り、小文字にする（Taro@Example.com と taro@example.com を同じ人にする） */
/**
 * `router.param("id", requireUuidParam)` で使う。UUID でない ID を、DB に渡す前に 404 にする
 * （そのまま渡すと「uuid の形式が正しくない」という DB のエラーになり、500 が返っていた）
 */
export function requireUuidParam(_req: Request, _res: Response, next: NextFunction, id: string): void {
  if (!isUuid(id)) {
    next(new AppError("NOT_FOUND", "見つかりません"));
    return;
  }
  next();
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email === "" ? null : email;
}
