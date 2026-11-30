import { useState } from "react";
import KiroCharacter, { type Costume } from "./KiroCharacter";

interface KiroBubbleProps {
  message: string;
  costume?: Costume;
}

export default function KiroBubble({ message, costume = "halloween" }: KiroBubbleProps) {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  return (
    <div className="animate-fade-in">
      <div
        className="rounded-2xl p-4 shadow-lg relative flex items-end gap-3"
        style={{ backgroundColor: "var(--color-bg-card)" }}
      >
        <button
          className="absolute top-1 right-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] text-sm"
          onClick={() => setVisible(false)}
          aria-label="閉じる"
        >
          ✕
        </button>

        {/* 吹き出し本文 */}
        <p className="text-sm text-[var(--color-text-primary)] pr-6 flex-1">
          {message}
        </p>

        {/* Kiroキャラクター */}
        <KiroCharacter costume={costume} size={52} animate />
      </div>
    </div>
  );
}
