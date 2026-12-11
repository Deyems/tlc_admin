"use client";

import {
  BadgeCheck,
  Camera,
  CameraOff,
  CircleX,
  Hourglass,
  Keyboard,
  LoaderCircle,
  ScanLine,
  Search,
  SwitchCamera,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  accreditCodeAction,
  accreditIdAction,
  searchAction,
  undoAccreditationAction,
  type Counts,
  type PassSummary,
  type ScanResult,
} from "./actions";

// Minimal typing for the Shape Detection API (Chrome/Android); Safari falls back to jsQR.
type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> };

type Decode = (video: HTMLVideoElement) => Promise<string | null>;

async function makeDecoder(): Promise<Decode> {
  const BD = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (BD) {
    try {
      if ((await BD.getSupportedFormats()).includes("qr_code")) {
        const detector = new BD({ formats: ["qr_code"] });
        return async (v) => (await detector.detect(v))[0]?.rawValue ?? null;
      }
    } catch {
      /* fall through to jsQR */
    }
  }
  const jsQR = (await import("jsqr")).default;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  return async (v) => {
    const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
    const w = Math.round(v.videoWidth * scale);
    const h = Math.round(v.videoHeight * scale);
    if (!w || !h) return null;
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(v, 0, 0, w, h);
    return jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}

const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short", timeZone: "Africa/Lagos" });
const fmtTime = (iso: string | null) => (iso ? timeFmt.format(new Date(iso)) : "");

type Shown = ScanResult | { status: "undone"; participant: PassSummary } | { status: "error"; message: string };

export function Scanner({ initialCounts }: { initialCounts: Counts }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const audioRef = useRef<AudioContext | null>(null);

  const [running, setRunning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [result, setResult] = useState<Shown | null>(null);
  const [counts, setCounts] = useState(initialCounts);
  const [busy, setBusy] = useState(false);

  const beep = useCallback((ok: boolean) => {
    navigator.vibrate?.(ok ? 80 : [60, 60, 60]);
    const ctx = audioRef.current;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = ok ? 880 : 220;
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (ok ? 0.15 : 0.35));
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  }, []);

  /** Runs any accreditation call and shows its result. */
  const run = useCallback(
    async (call: () => Promise<ScanResult>) => {
      busyRef.current = true;
      setBusy(true);
      try {
        const res = await call();
        setResult(res);
        setCounts(res.counts);
        beep(res.status === "accredited");
      } catch (err) {
        console.error(err);
        setResult({ status: "error", message: "Couldn't reach the server. Check the connection and scan again." });
        beep(false);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [beep],
  );

  const stop = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setRunning(false);
  }, []);

  const start = useCallback(
    async (mode: "environment" | "user" = facing) => {
      setCamError(null);
      setStarting(true);
      stop();
      audioRef.current ??= new AudioContext(); // created on a tap so browsers allow sound
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("unsupported"), { name: "NotSupportedError" });
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        setRunning(true);

        const decode = await makeDecoder();
        const tick = async () => {
          if (!streamRef.current) return;
          if (!busyRef.current && video.readyState >= 2) {
            try {
              const text = await decode(video);
              const now = Date.now();
              // Ignore the same pass held in front of the camera for a few seconds.
              if (text && !(text === lastRef.current.code && now - lastRef.current.at < 4000)) {
                lastRef.current = { code: text, at: now };
                await run(() => accreditCodeAction(text));
              } else if (text) {
                lastRef.current.at = now;
              }
            } catch {
              /* a bad frame; keep scanning */
            }
          }
          timerRef.current = window.setTimeout(tick, 150);
        };
        tick();
      } catch (err) {
        const name = (err as { name?: string }).name;
        setCamError(
          name === "NotAllowedError"
            ? "Camera access was blocked. Allow the camera for this site in your browser settings, then try again."
            : name === "NotFoundError" || name === "OverconstrainedError"
              ? "No camera was found on this device. Use the pass code or search instead."
              : name === "NotSupportedError"
                ? "This browser can't use the camera here. Open the site over HTTPS in Chrome or Safari."
                : "The camera couldn't start. Close other apps using it and try again.",
        );
        stop();
      } finally {
        setStarting(false);
      }
    },
    [facing, run, stop],
  );

  useEffect(() => stop, [stop]);

  return (
    <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
      <section className="card overflow-hidden">
        <div className="relative aspect-[4/3] max-h-[70vh] w-full bg-[#0b0f0d]">
          <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${running ? "" : "invisible"}`} />
          {running && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
              <div className="size-[58%] max-w-[360px] rounded-3xl border-[3px] border-white/85 shadow-[0_0_0_100vmax_rgba(0,0,0,0.35)]" />
              {busy && (
                <span className="absolute bottom-4 inline-flex items-center gap-2 rounded-full bg-black/70 px-3 py-1.5 text-sm text-white">
                  <LoaderCircle className="size-4 animate-spin" /> Checking…
                </span>
              )}
            </div>
          )}
          {!running && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center text-white">
              <ScanLine className="size-10 text-white/60" aria-hidden />
              <p className="max-w-xs text-sm text-white/75">
                {camError ?? "Start the camera, then hold each participant's QR pass inside the frame."}
              </p>
              <button
                type="button"
                onClick={() => start()}
                disabled={starting}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#111] hover:bg-white/90 disabled:opacity-70"
              >
                {starting ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Camera className="size-4" aria-hidden />}
                {camError ? "Try again" : "Start camera"}
              </button>
            </div>
          )}
        </div>
        {running && (
          <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5">
            <p className="text-xs text-muted">Scanning. Hold the QR steady inside the frame.</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = facing === "environment" ? "user" : "environment";
                  setFacing(next);
                  start(next);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium hover:bg-surface-2"
              >
                <SwitchCamera className="size-3.5" aria-hidden /> Switch
              </button>
              <button type="button" onClick={stop} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium hover:bg-surface-2">
                <CameraOff className="size-3.5" aria-hidden /> Stop
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="space-y-4">
        <ResultPanel
          result={result}
          onUndo={async (p) => {
            const c = await undoAccreditationAction(p.id);
            setCounts(c);
            setResult({ status: "undone", participant: p });
            lastRef.current = { code: "", at: 0 };
          }}
        />
        <CountCard counts={counts} />
        <ManualEntry disabled={busy} onSubmit={(code) => run(() => accreditCodeAction(code))} />
        <SearchCard disabled={busy} onAccredit={(id) => run(() => accreditIdAction(id))} lastResult={result} />
      </div>
    </div>
  );
}

function ResultPanel({ result, onUndo }: { result: Shown | null; onUndo: (p: PassSummary) => Promise<void> }) {
  const [undoing, startUndo] = useTransition();
  let body: React.ReactNode;
  let tone = "border-line bg-surface";

  if (!result) {
    body = (
      <p className="flex items-center gap-2 text-sm text-muted">
        <ScanLine className="size-4" aria-hidden /> Ready. Scan a pass, type its code, or search by name.
      </p>
    );
  } else if (result.status === "accredited") {
    tone = "border-[#0a7d1c]/40 bg-[#0a7d1c]/8 dark:border-[#3fbf55]/40 dark:bg-[#3fbf55]/10";
    const p = result.participant;
    body = (
      <>
        <p className="flex items-center gap-2 text-sm font-semibold text-[#0a7d1c] dark:text-[#3fbf55]">
          <BadgeCheck className="size-5" aria-hidden /> Accredited
        </p>
        <Person p={p} />
        <button
          type="button"
          disabled={undoing}
          onClick={() => startUndo(() => onUndo(p))}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium hover:bg-surface-2 disabled:opacity-60"
        >
          <Undo2 className="size-3.5" aria-hidden /> Undo
        </button>
      </>
    );
  } else if (result.status === "already") {
    tone = "border-amber-500/50 bg-amber-500/10";
    const p = result.participant;
    body = (
      <>
        <p className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
          <TriangleAlert className="size-5" aria-hidden /> Already accredited
        </p>
        <Person p={p} />
        <p className="mt-2 text-xs text-muted">
          First accredited {fmtTime(p.accreditedAt)}
          {p.accreditedBy ? ` by ${p.accreditedBy}` : ""}. Check the person matches the name before letting them through.
        </p>
      </>
    );
  } else if (result.status === "not_confirmed") {
    tone = "border-[#c22d2e]/40 bg-[#c22d2e]/8 dark:border-[#f07a7b]/40 dark:bg-[#f07a7b]/10";
    const p = result.participant;
    body = (
      <>
        <p className="flex items-center gap-2 text-sm font-semibold text-[#c22d2e] dark:text-[#f07a7b]">
          <Hourglass className="size-5" aria-hidden /> Not confirmed at orientation
        </p>
        <div className="mt-2">
          <p className="text-xl font-semibold tracking-tight">{p.fullName}</p>
          <p className="mt-0.5 text-sm text-muted">{p.unit ?? "No unit preference"}</p>
        </div>
        <p className="mt-2 text-xs text-muted">
          They filled in the orientation form, but no staff member confirmed they attended, so they have no valid pass. Refer
          them to the planning team.
        </p>
      </>
    );
  } else if (result.status === "not_found") {
    tone = "border-[#c22d2e]/40 bg-[#c22d2e]/8 dark:border-[#f07a7b]/40 dark:bg-[#f07a7b]/10";
    body = (
      <>
        <p className="flex items-center gap-2 text-sm font-semibold text-[#c22d2e] dark:text-[#f07a7b]">
          <CircleX className="size-5" aria-hidden /> Pass not found
        </p>
        <p className="mt-1.5 text-sm">
          {result.code ? (
            <>
              No orientation pass matches <span className="font-mono">{result.code}</span>.
            </>
          ) : (
            "That isn't a TLC orientation pass."
          )}{" "}
          Try searching by name or phone.
        </p>
      </>
    );
  } else if (result.status === "undone") {
    body = (
      <p className="text-sm">
        Accreditation undone for <span className="font-semibold">{result.participant.fullName}</span>.
      </p>
    );
  } else {
    tone = "border-[#c22d2e]/40 bg-[#c22d2e]/8";
    body = <p className="text-sm text-[#c22d2e] dark:text-[#f07a7b]">{result.message}</p>;
  }

  return (
    <section aria-live="polite" className={`rounded-2xl border p-4 transition-colors ${tone}`}>
      {body}
    </section>
  );
}

function Person({ p }: { p: PassSummary }) {
  return (
    <div className="mt-2">
      <p className="text-xl font-semibold tracking-tight">{p.fullName}</p>
      <p className="mt-0.5 text-sm text-muted">
        {p.unit ?? "No unit preference"} · <span className="font-mono">{p.code}</span>
      </p>
    </div>
  );
}

function CountCard({ counts }: { counts: Counts }) {
  const pct = counts.total ? (counts.accredited / counts.total) * 100 : 0;
  return (
    <section className="card p-4">
      <div className="flex items-baseline justify-between">
        <p className="text-[13px] text-muted">Accredited so far</p>
        <p className="tabular-nums">
          <span className="text-xl font-semibold">{counts.accredited.toLocaleString("en")}</span>
          <span className="text-sm text-muted"> of {counts.total.toLocaleString("en")}</span>
        </p>
      </div>
      <div className="mt-2 h-2 rounded-full bg-surface-2" aria-hidden>
        <div className="h-2 rounded-full bg-series-1 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </section>
  );
}

function ManualEntry({ disabled, onSubmit }: { disabled: boolean; onSubmit: (code: string) => Promise<void> }) {
  const [code, setCode] = useState("");
  return (
    <form
      className="card p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!code.trim()) return;
        await onSubmit(code);
        setCode("");
      }}
    >
      <label htmlFor="pass-code" className="flex items-center gap-2 text-sm font-semibold">
        <Keyboard className="size-4 text-muted" aria-hidden /> Enter pass code
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="pass-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="TLC-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="field font-mono uppercase"
        />
        <button type="submit" disabled={disabled || !code.trim()} className="shrink-0 rounded-lg bg-fg px-3.5 py-2 text-sm font-medium text-surface hover:opacity-90 disabled:opacity-50">
          Accredit
        </button>
      </div>
    </form>
  );
}

function SearchCard({
  disabled,
  onAccredit,
  lastResult,
}: {
  disabled: boolean;
  onAccredit: (id: string) => Promise<void>;
  lastResult: Shown | null;
}) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<PassSummary[] | null>(null);
  const [searching, setSearching] = useState(false);
  const shown = q.trim().length >= 2 ? rows : null;

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let cancelled = false;
    const t = window.setTimeout(async () => {
      setSearching(true);
      try {
        const found = await searchAction(term);
        if (!cancelled) setRows(found);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
    // Re-run after any accreditation so statuses in the list stay current.
  }, [q, lastResult]);

  return (
    <section className="card p-4">
      <label htmlFor="pass-search" className="flex items-center gap-2 text-sm font-semibold">
        <Search className="size-4 text-muted" aria-hidden /> No QR? Search
      </label>
      <div className="relative mt-2">
        <input
          id="pass-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name, phone or email"
          autoComplete="off"
          className="field pr-8"
        />
        {searching && <LoaderCircle className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted" aria-hidden />}
      </div>
      {shown && (
        <ul className="mt-3 divide-y divide-line">
          {shown.length === 0 && <li className="py-3 text-sm text-muted">No one found. They may not have attended orientation.</li>}
          {shown.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{r.fullName}</p>
                <p className="truncate text-xs text-muted">
                  {r.unit ?? "No preference"}
                  {r.confirmed && (
                    <>
                      {" "}
                      · <span className="font-mono">{r.code}</span>
                    </>
                  )}
                </p>
              </div>
              {!r.confirmed ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs text-[#c22d2e] dark:text-[#f07a7b]">
                  <Hourglass className="size-3.5" aria-hidden /> Not confirmed
                </span>
              ) : r.accreditedAt ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted">
                  <BadgeCheck className="size-3.5" aria-hidden /> {fmtTime(r.accreditedAt)}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onAccredit(r.id)}
                  className="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium hover:bg-surface-2 disabled:opacity-50"
                >
                  Accredit
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
