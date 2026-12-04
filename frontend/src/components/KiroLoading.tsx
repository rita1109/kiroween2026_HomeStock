import KiroCharacter, { type Costume } from "./KiroCharacter";
import { useT } from "../i18n";

interface KiroLoadingProps {
  message?: string;
  costume?: Costume;
}

/** 各画面共通のローディング表示。Kiroがふわふわ揺れる。 */
export default function KiroLoading({
  message,
  costume,
}: KiroLoadingProps) {
  const t = useT();
  return (
    <div className="flex items-center justify-center h-64">
      <div className="text-center">
        <KiroCharacter costume={costume} size={64} animate />
        <p className="text-[var(--color-text-secondary)] mt-3 text-sm">
          {message ?? t("読み込み中...")}
        </p>
      </div>
    </div>
  );
}
