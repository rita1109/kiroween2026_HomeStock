import type { Request, Response, NextFunction } from "express";
import { appConfig, type Features } from "../config/app-config.js";
import { fail } from "../lib/errors.js";

/**
 * アプリの機能フラグ（config の features）が無効なら、その API を「存在しない」ものとして扱う。
 *
 * 共通コードにアプリ名で分岐を書かず、設定だけで機能を出し分けるための仕組み。
 * 例: おうちストックでは features.personCalculation が false なので、
 *     防災用の API は 404（NOT_FOUND）になる。
 */
export const requireFeature =
  (name: keyof Features) =>
  (_req: Request, _res: Response, next: NextFunction): void => {
    if (!appConfig.features[name]) {
      fail("NOT_FOUND", "この機能は利用できません");
    }
    next();
  };
