import { FormEvent, useEffect, useRef, useState } from "react";
import { Mic, Send, Square } from "lucide-react";
import { apiFetch } from "../../api";
import { getLang, t, type Lang } from "../../i18n";
import { inputCls } from "../../components/brand";
import { pauseForPayment, touchSession } from "../../session";

type Msg = { role: "user" | "assistant"; content: string };
type Answer = { reply?: string; message?: string; pending?: string; checkoutUrl?: string };

const YES = /^(yes|yeah|yes please|confirm|ok|okay|ya|boleh|sahkan|betul)[.!]?$/i;
const NO = /^(no|cancel|tidak|tak|batal|jangan)[.!]?$/i;
const VOICE: Record<Lang, string> = { en: "en-MY", ms: "ms-MY" };

export default function Assistant() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [lang, setLang] = useState<Lang>(getLang()); // language of voice and replies
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [speak, setSpeak] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const recognition = useRef<any>(null);
  const sending = useRef(false); // blocks a double click before React re-renders
  const sendRef = useRef<(raw: string) => void>(() => {});
  const bottom = useRef<HTMLDivElement>(null);

  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  useEffect(() => bottom.current?.scrollIntoView({ block: "nearest" }), [messages, busy, pending]);
  // Leaving the page stops the microphone and the voice
  useEffect(() => () => { recognition.current?.abort(); window.speechSynthesis?.cancel(); }, []);

  function say(content: string) {
    if (!speak || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(content);
    u.lang = VOICE[lang];
    window.speechSynthesis.speak(u);
  }

  // The chosen language also sets the language of server messages (X-Locale)
  async function post(path: string, body: unknown): Promise<Answer> {
    const res = await apiFetch(path, { method: "POST", headers: { "X-Locale": lang }, body: JSON.stringify(body) });
    const data: Answer = await res.json();
    if (res.status === 429) return { reply: t("Too many messages. Please wait a minute.") };
    return data;
  }

  async function send(raw: string) {
    const content = raw.trim().slice(0, 1000);
    if (!content || sending.current) return;
    sending.current = true;
    touchSession(); // talking counts as activity, even without touching the screen
    const history: Msg[] = [...messages, { role: "user", content }];
    setMessages(history);
    setText("");
    setBusy(true);

    try {
      let data: Answer;
      if (pending && NO.test(content)) data = await post("/assistant/cancel", { token: pending });
      else if (pending && YES.test(content)) data = await post("/assistant/confirm", { token: pending });
      else {
        data = await post("/assistant/chat", {
          messages: history.slice(-20).map((m) => ({ ...m, content: m.content.slice(0, 1000) })),
        });
      }
      const answer = data.reply || data.message || t("Something went wrong. Please try again.");
      setPending(data.pending ?? null); // any newer message replaces the old proposal
      setMessages([...history, { role: "assistant", content: answer }]);
      say(answer);
      if (data.checkoutUrl) { pauseForPayment(); window.location.href = data.checkoutUrl; }
    } catch {
      setPending(null);
      setMessages([...history, { role: "assistant", content: t("Something went wrong. Please try again.") }]);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  sendRef.current = send; // speech results arrive later and need the newest state

  function toggleMic() {
    if (listening) return recognition.current?.stop();
    window.speechSynthesis?.cancel(); // don't let the mic hear the app
    const r = new SR();
    r.lang = VOICE[lang];
    r.interimResults = false;
    r.onresult = (e: any) => sendRef.current(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recognition.current = r;
    setListening(true);
    r.start();
  }

  const button = "btn-3d min-h-[52px] px-5 rounded-xl font-bold disabled:opacity-50";

  return (
    <section className="max-w-2xl mx-auto space-y-4">
      <div className="surface-3d bg-white rounded-3xl p-4 md:p-6 space-y-4">
        <div aria-live="polite" className="space-y-3 min-h-[240px] rounded-2xl bg-slate-100 inset-3d p-4">
          {messages.length === 0 && (
            <p className="text-slate-500">{t("Ask me to check courts, book one, or host a social match. For example: “Book a badminton court tomorrow at 8pm for 1 hour”.")}</p>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 ${m.role === "user" ? "chip-3d bg-brand-primary text-white rounded-br-md" : "raised-3d bg-white text-slate-800 rounded-bl-md"}`}>
                <span className="sr-only">{m.role === "user" ? t("You") : "FINZ"}: </span>
                {m.content}
              </p>
            </div>
          ))}
          {busy && <p className="text-slate-400 text-sm">{t("Thinking…")}</p>}
        </div>

        {pending && !busy && (
          <div className="flex gap-3">
            <button type="button" onClick={() => send(lang === "ms" ? "ya" : "yes")} className={`${button} flex-1 bg-brand-primary hover:bg-brand-red-dark text-white`}>{t("Confirm")}</button>
            <button type="button" onClick={() => send(lang === "ms" ? "batal" : "cancel")} className={`${button} btn-3d-light flex-1 border border-slate-200 bg-white text-slate-700`}>{t("Cancel")}</button>
          </div>
        )}

        <form onSubmit={(e: FormEvent) => { e.preventDefault(); send(text); }} className="space-y-3">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} aria-label={t("Type your request")}
            placeholder={t("Type your request")} className={`${inputCls} min-h-[52px] text-base`} />
          <div className="flex gap-3">
            <button type="submit" disabled={busy || !text.trim()} className={`${button} btn-3d-dark flex-1 flex items-center justify-center gap-2 bg-brand-dark text-white`}>
              <Send size={18} /> {t("Send")}
            </button>
            {SR && (
              <button type="button" onClick={toggleMic} disabled={busy} aria-pressed={listening}
                className={`${button} flex-1 flex items-center justify-center gap-2 ${listening ? "bg-brand-primary text-white animate-pulse" : "btn-3d-light border border-slate-200 bg-white text-slate-700"}`}>
                {listening ? <><Square size={18} /> {t("Stop")}</> : <><Mic size={18} /> {t("Speak")}</>}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t("Voice language")} className={`${inputCls} !w-auto !py-2`}>
              <option value="en">English</option>
              <option value="ms">Bahasa Melayu</option>
            </select>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={speak} onChange={(e) => { setSpeak(e.target.checked); window.speechSynthesis?.cancel(); }} />
              {t("Read replies aloud")}
            </label>
          </div>
        </form>
        {!SR && <p className="text-sm text-slate-500">{t("Voice input is not supported in this browser. You can still type.")}</p>}
      </div>
      <p className="text-xs text-slate-400 text-center">{t("Your messages are processed by Google Gemini. Voice input uses your browser's speech service. Nothing is booked until you confirm.")}</p>
    </section>
  );
}
