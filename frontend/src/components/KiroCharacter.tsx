/**
 * Kiroキャラクター SVGコンポーネント
 *
 * 体と目のパスは公式アイコン（https://kiro.dev/icon.svg）から取得したもの。
 * 背景の紫の角丸四角は除き、キャラクター部分だけを使う。
 * costume でアクセサリーを重ねる。default はアクセサリーなし。
 */

import { useT } from "../i18n";

export type Costume = "default" | "halloween" | "christmas";

interface KiroCharacterProps {
  costume?: Costume;
  size?: number;
  className?: string;
  animate?: boolean;
}

// 公式アイコン（1200x1200座標系）のパス
const BODY_PATH =
  "M398.554 818.914C316.315 1001.03 491.477 1046.74 620.672 940.156C658.687 1059.66 801.052 970.473 852.234 877.795C964.787 673.567 919.318 465.357 907.64 422.374C827.637 129.443 427.623 128.946 358.8 423.865C342.651 475.544 342.402 534.18 333.458 595.051C328.986 625.86 325.507 645.488 313.83 677.785C306.873 696.424 297.68 712.819 282.773 740.645C259.915 783.881 269.604 867.113 387.87 823.883L399.051 818.914H398.554Z";
const LEFT_EYE_PATH =
  "M636.123 549.353C603.328 549.353 598.359 510.097 598.359 486.742C598.359 465.623 602.086 448.977 609.293 438.293C615.504 428.852 624.697 424.131 636.123 424.131C647.555 424.131 657.492 428.852 664.447 438.541C672.398 449.474 676.623 466.12 676.623 486.742C676.623 525.998 661.471 549.353 636.375 549.353H636.123Z";
const RIGHT_EYE_PATH =
  "M771.24 549.353C738.445 549.353 733.477 510.097 733.477 486.742C733.477 465.623 737.203 448.977 744.41 438.293C750.621 428.852 759.814 424.131 771.24 424.131C782.672 424.131 792.609 428.852 799.564 438.541C807.516 449.474 811.74 466.12 811.74 486.742C811.74 525.998 796.588 549.353 771.492 549.353H771.24Z";

export default function KiroCharacter({
  costume = "halloween",
  size = 48,
  className = "",
  animate = false,
}: KiroCharacterProps) {
  const t = useT();
  return (
    <span
      className={`inline-block ${animate ? "animate-kiro-bounce" : ""} ${className}`}
      role="img"
      aria-label={t("Kiro（{costume}）", { costume: costumeLabel(costume, t) })}
    >
      {/* 上側に帽子が入る余白を取った viewBox */}
      <svg
        width={size}
        height={size}
        viewBox="220 -30 760 1050"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ filter: "drop-shadow(0 2px 6px rgba(0,0,0,0.18))" }}
      >
        <path d={BODY_PATH} fill="#ffffff" />
        <path d={LEFT_EYE_PATH} fill="#000000" />
        <path d={RIGHT_EYE_PATH} fill="#000000" />

        {costume === "halloween" && <HalloweenAccessory />}
        {costume === "christmas" && <ChristmasAccessory />}
      </svg>
    </span>
  );
}

/** ハロウィン: 頭頂（約 x=628, y=202）に載せるかぼちゃ。下端（y≈265）を基準に1.4倍 */
function HalloweenAccessory() {
  return (
    <g transform="translate(650 265) scale(1.4) translate(-650 -265) rotate(8 650 170)">
      <ellipse cx="650" cy="170" rx="135" ry="95" fill="#f97316" />
      <ellipse cx="600" cy="170" rx="70" ry="92" fill="#fb923c" opacity="0.5" />
      <ellipse cx="700" cy="170" rx="70" ry="92" fill="#ea580c" opacity="0.4" />
      <rect x="635" y="62" width="30" height="40" rx="10" fill="#16a34a" />
      <polygon points="600,145 622,180 578,180" fill="#1a1a2e" />
      <polygon points="700,145 722,180 678,180" fill="#1a1a2e" />
      <path d="M600 210 Q650 240 700 210" stroke="#1a1a2e" strokeWidth="12" strokeLinecap="round" />
    </g>
  );
}

/** クリスマス: 頭頂に載せるサンタ帽 */
function ChristmasAccessory() {
  return (
    <g>
      <path d="M455 240 Q600 40 760 70 Q790 160 820 240 Z" fill="#dc2626" />
      <circle cx="765" cy="72" r="40" fill="#ffffff" />
      <rect x="430" y="215" width="410" height="60" rx="30" fill="#ffffff" />
    </g>
  );
}

function costumeLabel(costume: Costume, t: (key: string) => string): string {
  switch (costume) {
    case "halloween": return t("ハロウィン");
    case "christmas": return t("クリスマス");
    case "default": return t("デフォルト");
  }
}
