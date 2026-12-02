/**
 * アカウントは 2 つのアプリで共通だが、世帯（と在庫・カテゴリ）はアプリごとに別々に持つ。
 * そのため「このユーザーの世帯」は、必ず「いま動いているアプリの世帯」として探す。
 * （絞り込まないと、おうちストックの世帯が、防災のアプリに混ざってしまう）
 */

interface HouseholdQueryable {
  query(text: string, params?: unknown[]): Promise<{ rows: { household_id: string }[] }>;
}

/** ユーザーが、このアプリの世帯に所属していれば、その世帯の ID。なければ null */
export async function findHouseholdId(db: HouseholdQueryable, userId: string, appId: string): Promise<string | null> {
  const result = await db.query(
    `SELECT hm.household_id
     FROM household_members hm
     JOIN households h ON h.id = hm.household_id
     WHERE hm.user_id = $1 AND h.app_id = $2
     LIMIT 1`,
    [userId, appId]
  );
  return result.rows[0]?.household_id ?? null;
}
