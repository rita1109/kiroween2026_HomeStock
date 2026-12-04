export interface User {
  id: string;
  email: string;
  password: string;
  name: string;
  created_at: Date;
  updated_at: Date;
}

export interface Household {
  id: string;
  name: string;
  /** どのアプリの世帯か（アカウントは共通で、世帯はアプリごと） */
  app_id: string;
  invite_code: string;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface HouseholdMember {
  id: string;
  household_id: string;
  user_id: string;
  role: string;
  joined_at: Date;
}

export interface Category {
  id: string;
  household_id: string;
  name: string;
  icon: string | null;
  sort_order: number;
  created_at: Date;
}

export interface Item {
  id: string;
  household_id: string;
  category_id: string | null;
  name: string;
  quantity: number;
  expiry_date: Date | null;
  price: number | null;
  memo: string | null;
  image_url: string | null;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface Notification {
  id: string;
  household_id: string;
  item_id: string | null;
  /** expiry / low_stock / reminder / approval / approval_result */
  type: string;
  message: string;
  /** 英語版の文。null のとき（古い通知）は、英語でも message を使う。API は、言語に合わせて message に入れて返す */
  message_en: string | null;
  is_read: boolean;
  created_at: Date;
  read_at: Date | null;
  /** 特定のユーザー宛ての通知のとき、そのユーザー。null は世帯全体向け */
  user_id: string | null;
}

/** レシート読み取りの修正の学習（世帯ごと）。読み取られた文字 → 直した品名・カテゴリ */
export interface OcrCorrection {
  id: string;
  household_id: string;
  /** 空白・全角半角・大文字小文字を揃えた、読み取られた文字 */
  original_text: string;
  corrected_name: string;
  category_id: string | null;
  created_at: Date;
  updated_at: Date;
}

/** 購入の稟議（承認）。申請と、その判断 */
export interface PurchaseRequest {
  id: string;
  household_id: string;
  requested_by: string;
  reviewed_by: string | null;
  item_name: string;
  /** 予定金額（円） */
  amount: number;
  reason: string;
  status: "pending" | "approved" | "rejected";
  review_comment: string | null;
  reviewed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface KiroSettings {
  id: string;
  user_id: string;
  costume: string;
  updated_at: Date;
}

export interface DealSite {
  id: string;
  household_id: string;
  name: string;
  url: string;
  icon: string | null;
  created_at: Date;
}

/** 登録した時点の購入の記録。アイテムやカテゴリを消しても残る */
export interface PurchaseHistory {
  id: string;
  /** アイテムを削除すると null になる */
  item_id: string | null;
  household_id: string;
  /** 登録時のアイテム名・カテゴリ名（削除や名前の変更の影響を受けない） */
  item_name: string;
  category_name: string | null;
  quantity: number;
  /** 合計金額（単価 × 数量） */
  price: number;
  purchased_at: Date;
  created_at: Date;
}

export interface HouseholdDisasterSettings {
  id: string;
  household_id: string;
  member_count: number;
  target_days: number;
  updated_at: Date;
}

export interface SufficiencyStandard {
  id: string;
  category_id: string;
  per_person_day: number;
  unit: string;
  created_at: Date;
}

export interface EvacuationChecklistItem {
  id: string;
  household_id: string;
  name: string;
  is_checked: boolean;
  sort_order: number;
  updated_at: Date;
}
