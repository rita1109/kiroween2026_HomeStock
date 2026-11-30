import KiroCharacter, { type Costume } from "./KiroCharacter";

interface KiroLoadingProps {
  message?: string;
  costume?: Costume;
}

/** 各画面共通のローディング表示。Kiroがふわふわ揺れる。 */
export default function KiroLoading({
  message = "読み込み中...",
  costume,
}: KiroLoadingProps) {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="text-center">
        <KiroCharacter costume={costume} size={64} animate />
        <p className="text-[var(--color-text-secondary)] mt-3 text-sm">
          {message}
        </p>
      </div>
    </div>
  );
}
