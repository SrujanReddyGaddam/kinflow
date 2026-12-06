"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Mic, MicOff, Sparkles, ArrowUp, Eye } from "lucide-react";
import { CATEGORY_META, TaskDTO } from "@/lib/types";

interface QuickAddBarProps {
  onQuickAdd: (
    text: string
  ) => Promise<{ parsedTasks: TaskDTO[]; usedAI: boolean } | null>;
}

const EXAMPLE_BRAIN_DUMP =
  "We're almost out of formula, need to wash bottles, and pay the water bill";

export function QuickAddBar({ onQuickAdd }: QuickAddBarProps) {
  const [text, setText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [recentParsed, setRecentParsed] = useState<TaskDTO[] | null>(null);
  const [voiceMessage, setVoiceMessage] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const handleSubmit = async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const value = (overrideText ?? text).trim();
    if (!value || isSubmitting) return;

    setIsSubmitting(true);
    setVoiceMessage(null);
    try {
      const result = await onQuickAdd(value);
      if (result && result.parsedTasks.length > 0) {
        setText("");
        setRecentParsed(result.parsedTasks);
        setTimeout(() => setRecentParsed(null), 5500);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleVoice = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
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

    const SpeechRecognitionCtor =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setVoiceMessage(
        "Voice dictation isn't supported in this browser — type or tap the sample thought instead."
      );
      setTimeout(() => setVoiceMessage(null), 3500);
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setText((prev) => (prev ? `${prev}, ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 pointer-events-none px-3 pb-3 sm:px-6 sm:pb-5">
      <div className="mx-auto max-w-3xl pointer-events-auto">
        {/* Parsed Confirmation Popover */}
        <AnimatePresence>
          {recentParsed && recentParsed.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="mb-2.5 rounded-2xl border border-[#CBE0D2] bg-[#F3F8F5]/95 p-3 shadow-lg backdrop-blur-md"
            >
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#2F5D44]">
                <Sparkles className="h-3.5 w-3.5" />
                Split &amp; routed {recentParsed.length} task
                {recentParsed.length === 1 ? "" : "s"} automatically:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentParsed.map((task) => (
                  <span
                    key={task.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4E4D9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#292524]"
                  >
                    <span>{task.title}</span>
                    <span className="text-[#78716C]">
                      · {CATEGORY_META[task.category].shortLabel} (
                      {task.estimatedMinutes}m)
                    </span>
                    {task.isInvisibleLabor && (
                      <Eye className="h-3 w-3 text-[#60497A]" />
                    )}
                  </span>
                ))}
              </div>
            </motion.div>
          )}

          {voiceMessage && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mb-2 rounded-2xl border border-[#E8E0D4] bg-white/95 px-3.5 py-2 text-xs text-[#57534E] shadow-md"
            >
              {voiceMessage}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Sticky Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl border border-[#DDD3C5] bg-white/92 p-2 shadow-[0_12px_40px_rgba(41,37,36,0.12)] backdrop-blur-md"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleVoice}
              title={isListening ? "Stop voice dictation" : "Dictate thought"}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition cursor-pointer ${
                isListening
                  ? "bg-[#C47457] text-white animate-pulse"
                  : "bg-[#F5F0E8] text-[#57534E] hover:bg-[#EAE2D6]"
              }`}
            >
              {isListening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Brain-dump anything… e.g. 'Almost out of formula, wash bottles, pay water bill'"
              className="w-full bg-transparent px-1 py-2 text-sm text-[#292524] placeholder:text-[#9A9188] focus:outline-none"
            />

            <button
              type="submit"
              disabled={isSubmitting || !text.trim()}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl bg-[#557761] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-[#466451] disabled:opacity-45 active:scale-[0.98] cursor-pointer"
            >
              {isSubmitting ? (
                "Routing…"
              ) : (
                <>
                  <span className="hidden sm:inline">Capture</span>
                  <ArrowUp className="h-4 w-4" />
                </>
              )}
            </button>
          </div>

          {!text && (
            <div className="mt-1.5 flex items-center gap-2 px-2 pb-0.5 text-[11px] text-[#8C837A]">
              <span>Try brain-dump:</span>
              <button
                type="button"
                onClick={() => setText(EXAMPLE_BRAIN_DUMP)}
                className="truncate rounded-full bg-[#F5F0E8] px-2.5 py-0.5 text-[#57534E] transition hover:bg-[#EAE2D6] cursor-pointer"
              >
                &ldquo;{EXAMPLE_BRAIN_DUMP}&rdquo;
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
