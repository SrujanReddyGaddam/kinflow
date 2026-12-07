"use client";

import { useRef, useState } from "react";
import { Mic, MicOff, Plus, Sparkles, SlidersHorizontal, Eye } from "lucide-react";
import { CATEGORY_META, TaskBucket, TaskDTO } from "@/lib/types";

interface UnifiedQuickAddProps {
  placeholder: string;
  defaultBucket: TaskBucket;
  onDirectAdd: (title: string) => Promise<void>;
  onSmartSplit: (
    text: string
  ) => Promise<{ parsedTasks: TaskDTO[]; usedAI: boolean } | null>;
  onOpenDetails: () => void;
}

export function UnifiedQuickAdd({
  placeholder,
  defaultBucket,
  onDirectAdd,
  onSmartSplit,
  onOpenDetails,
}: UnifiedQuickAddProps) {
  const [text, setText] = useState("");
  const [smartMode, setSmartMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [listening, setListening] = useState(false);
  const [parsedResult, setParsedResult] = useState<TaskDTO[] | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    try {
      if (smartMode) {
        const res = await onSmartSplit(trimmed);
        if (res && res.parsedTasks.length > 0) {
          setText("");
          setParsedResult(res.parsedTasks);
          setTimeout(() => setParsedResult(null), 5000);
        }
      } else {
        await onDirectAdd(trimmed);
        setText("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const toggleVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (event: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (event: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) return;

    const rec = new SpeechCtor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setSmartMode(true);
        setText((prev) => (prev ? `${prev}, ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="space-y-2">
      <form
        onSubmit={handleSubmit}
        className={`rounded-3xl border bg-white p-2 shadow-[0_4px_18px_rgba(41,37,36,0.04)] transition ${
          smartMode ? "border-[#557761] ring-2 ring-[#557761]/15" : "border-[#E5DDD0]"
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
          <div className="flex min-w-0 flex-1 items-center gap-2 pl-2">
            {smartMode ? (
              <Sparkles className="h-4 w-4 shrink-0 text-[#557761]" />
            ) : (
              <Plus className="h-4 w-4 shrink-0 text-[#8C837A]" />
            )}
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                smartMode
                  ? "Dump a messy thought… e.g. 'Almost out of diapers, wash bottles, research stair gate'"
                  : placeholder
              }
              className="w-full bg-transparent py-2 text-sm text-[#292524] placeholder:text-[#9A9188] focus:outline-none"
            />
          </div>

          <div className="flex w-full items-center justify-end gap-1.5 sm:w-auto">
            {defaultBucket === "routine" && (
              <button
                type="button"
                onClick={() => setSmartMode((v) => !v)}
                title="Switch between simple direct add and AI multi-task brain dump"
                className={`inline-flex items-center gap-1 rounded-2xl border px-2.5 py-2 text-[11px] font-semibold transition cursor-pointer ${
                  smartMode
                    ? "border-[#557761] bg-[#E6EFE9] text-[#2F5D44]"
                    : "border-[#E8E0D4] bg-[#FAF7F2] text-[#6B635B] hover:border-[#CFC5B6]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {smartMode ? "AI Split ON" : "AI Split"}
              </button>
            )}

            <button
              type="button"
              onClick={toggleVoice}
              title="Voice dictate"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl transition cursor-pointer ${
                listening
                  ? "bg-[#C47457] text-white animate-pulse"
                  : "bg-[#F5F0E8] text-[#57534E] hover:bg-[#EAE2D6]"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenDetails}
              title="Open full task form (time of day, repeats, category)"
              className="inline-flex h-9 items-center gap-1 rounded-2xl border border-[#E8E0D4] bg-[#FAF7F2] px-3 text-xs font-medium text-[#57534E] hover:bg-[#EFE8DC] cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Details</span>
            </button>

            <button
              type="submit"
              disabled={submitting || !text.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-[#557761] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-[#466451] disabled:opacity-45 cursor-pointer"
            >
              {submitting ? "Adding…" : smartMode ? "Split" : "Add"}
            </button>
          </div>
        </div>
      </form>

      {parsedResult && parsedResult.length > 0 && (
        <div className="rounded-2xl border border-[#CBE0D2] bg-[#F2F8F4] px-3.5 py-2.5 text-xs text-[#2F5D44]">
          <span className="font-semibold">
            Split &amp; routed {parsedResult.length} task
            {parsedResult.length === 1 ? "" : "s"}:
          </span>{" "}
          <span className="inline-flex flex-wrap gap-1.5 mt-1">
            {parsedResult.map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1 rounded-full border border-[#D4E4D9] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#292524]"
              >
                {t.title} ({CATEGORY_META[t.category].shortLabel})
                {t.isInvisibleLabor && <Eye className="h-3 w-3 text-[#60497A]" />}
              </span>
            ))}
          </span>
        </div>
      )}
    </div>
  );
}
