import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Html5Qrcode } from "html5-qrcode";
import KiroBubble from "../components/KiroBubble";
import { useKiroCostume } from "../hooks/useKiroCostume";
import { extractInviteCode, joinPath } from "../lib/qr";
import { tr, useT } from "../i18n";

const READER_ID = "qr-reader";

/** カメラが使えない理由を、利用者に分かる言葉にする */
function cameraProblem(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : String(err ?? "");
  if (name === "NotAllowedError" || /permission|denied/i.test(message)) {
    return tr("カメラの使用が許可されていません。ブラウザの設定で許可するか、下の入力欄から参加してください。");
  }
  if (name === "NotFoundError" || /no camera|not found|requested device/i.test(message)) {
    return tr("カメラが見つかりません。下の入力欄から参加してください。");
  }
  if (!window.isSecureContext) {
    return tr("この接続（HTTPS ではない）では、カメラを使えません。下の入力欄から参加してください。");
  }
  return tr("カメラを起動できませんでした。下の入力欄から参加してください。");
}

export default function QrScanner() {
  const t = useT();
  const navigate = useNavigate();
  const { costume } = useKiroCostume();
  const [problem, setProblem] = useState("");
  const [scanError, setScanError] = useState("");
  const [manual, setManual] = useState("");
  const [starting, setStarting] = useState(true);
  const handledRef = useRef(false);

  // カメラの開始と停止。画面を離れるときに、必ず止める
  useEffect(() => {
    let cancelled = false;
    let scanner: Html5Qrcode | null = null;
    let running = false;

    const onDecoded = (text: string) => {
      if (handledRef.current) return;
      const code = extractInviteCode(text);
      if (!code) {
        // 招待用ではない QR コード。読み取り続けて、画面にも伝える
        setScanError(tr("招待用の QR コードではありません。家族管理画面の QR コードを読み取ってください。"));
        return;
      }
      handledRef.current = true;
      navigate(joinPath(code), { replace: true });
    };

    (async () => {
      try {
        scanner = new Html5Qrcode(READER_ID, { verbose: false });
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          onDecoded,
          () => undefined
        );
        running = true;
        if (cancelled) throw new Error("cancelled");
        setStarting(false);
      } catch (err) {
        if (!cancelled) {
          setProblem(cameraProblem(err));
          setStarting(false);
        }
        // 開始の途中で画面を離れたとき、起動済みのカメラを止める
        if (running && scanner) {
          await scanner.stop().catch(() => undefined);
          running = false;
        }
      }
    })();

    return () => {
      cancelled = true;
      const s = scanner;
      if (s && running) {
        s.stop()
          .catch(() => undefined)
          .finally(() => {
            try {
              s.clear();
            } catch {
              // すでに片付いている
            }
          });
      }
    };
  }, [navigate]);

  const handleManual = (e: FormEvent) => {
    e.preventDefault();
    const code = extractInviteCode(manual);
    if (!code) {
      setScanError(t("招待コード（英数字 6〜20 文字）か、招待用の URL を入力してください。"));
      return;
    }
    navigate(joinPath(code));
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[var(--color-text-primary)]">{t("📷 QRコードで参加")}</h1>

      <KiroBubble
        message={t("家族の画面に出ている招待のQRコードを、カメラに写してね。読み取れたら、そのまま参加できるよ")}
        costume={costume}
      />

      <section className="rounded-xl p-3" style={{ backgroundColor: "var(--color-bg-card)" }}>
        {problem ? (
          <p className="text-sm text-[var(--color-warning)] p-3" role="alert">
            {problem}
          </p>
        ) : (
          <>
            <div id={READER_ID} className="w-full overflow-hidden rounded-lg" aria-label={t("カメラの映像")} />
            {starting && <p className="text-sm text-center text-[var(--color-text-secondary)] py-6">{t("カメラを起動しています…")}</p>}
          </>
        )}
        {problem && <div id={READER_ID} className="hidden" />}
      </section>

      {scanError && (
        <div className="p-3 rounded-xl bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/30" role="alert">
          <p className="text-sm text-[var(--color-danger)]">{scanError}</p>
        </div>
      )}

      <form onSubmit={handleManual} className="rounded-xl p-4 space-y-3" style={{ backgroundColor: "var(--color-bg-card)" }}>
        <label htmlFor="invite-manual" className="block text-sm font-bold text-[var(--color-text-secondary)]">
          {t("招待コードを入力して参加")}
        </label>
        <div className="flex gap-2">
          <input
            id="invite-manual"
            type="text"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder={t("招待コード、または招待URL")}
            autoComplete="off"
            autoCapitalize="off"
            className="flex-1 px-4 py-2 rounded-xl border border-[var(--color-bg-secondary)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
          />
          <button
            type="submit"
            disabled={!manual.trim()}
            className="px-4 py-2 rounded-xl text-sm font-bold text-white disabled:opacity-50"
            style={{ backgroundColor: "var(--color-accent-fill)" }}
          >
            {t("参加")}
          </button>
        </div>
      </form>

      <button
        onClick={() => navigate("/family")}
        className="w-full py-3 rounded-xl text-sm font-bold border border-[var(--color-bg-secondary)] text-[var(--color-text-secondary)]"
      >
        {t("家族管理に戻る")}
      </button>
    </div>
  );
}
