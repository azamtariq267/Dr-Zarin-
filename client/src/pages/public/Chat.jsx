import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bot, MessageCircle, RotateCcw, Send } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import { Alert, btn, PageHeader, Spinner } from "../../components/ui";

export default function Chat() {
  const { user, ready } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const submit = async (event) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    const next = [...messages, { role: "user", content: text }];
    setInput("");
    setError("");
    setMessages(next);
    setBusy(true);
    try {
      const { reply } = await api("/ai/chat", { method: "POST", body: { messages: [...messages.slice(-4), { role: "user", content: text }] } });
      setMessages((current) => [...current, { role: "assistant", content: reply }]);
    } catch (requestError) {
      setMessages((current) => current.slice(0, -1));
      setInput(text);
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  if (!ready) return <main className="mx-auto max-w-4xl px-4 pb-20 pt-28"><Spinner /></main>;
  if (!user) {
    return (
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-28 sm:px-6">
        <PageHeader title="ZarinCare Assistant" subtitle="Get help finding your way around the website." />
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <Bot size={36} className="mx-auto text-purple-600" />
          <p className="theme-muted mt-3">Sign in to use the website assistant.</p>
          <Link to="/login" className={`${btn("primary")} mt-5`}>Sign in</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 pb-20 pt-28 sm:px-6">
      <PageHeader
        title="ZarinCare Assistant"
        subtitle="Ask about using the website, registration, and appointments."
        action={<button type="button" onClick={() => { setMessages([]); setError(""); }} className={`${btn("outline")} gap-2`} disabled={!messages.length || busy}><RotateCcw size={15} /> New chat</button>}
      />
      <section aria-label="Chat with the ZarinCare website assistant" className="flex min-h-[28rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
          {!messages.length && (
            <div className="mx-auto max-w-md py-12 text-center">
              <MessageCircle size={32} className="mx-auto text-purple-600" />
              <p className="mt-3 font-medium">How can I help with the website?</p>
              <p className="theme-muted mt-1 text-sm">For example: “How do I book an appointment?”</p>
            </div>
          )}
          {messages.map((message, index) => (
            <div key={`${index}-${message.role}`} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
              <p className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm ${message.role === "user" ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100"}`}>
                {message.content}
              </p>
            </div>
          ))}
          {busy && <p className="theme-muted text-sm" role="status">Assistant is replying…</p>}
          <div ref={end} />
        </div>
        <div className="border-t border-slate-200 p-4 dark:border-slate-800 sm:p-5">
          <Alert>{error}</Alert>
          <form onSubmit={submit} className="mt-2 flex items-end gap-2">
            <label htmlFor="chat-message" className="sr-only">Your message</label>
            <textarea id="chat-message" rows={2} maxLength={500} value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask a website question…" className="min-h-12 flex-1 resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-500/30 dark:border-slate-700 dark:bg-slate-950" disabled={busy} />
            <button type="submit" className={`${btn("primary")} size-11 shrink-0 p-0`} aria-label="Send message" disabled={busy || !input.trim()}><Send size={17} /></button>
          </form>
          <p className="theme-muted mt-3 text-xs">Website help only—not medical advice. Don’t include health or identifying details. Messages are sent to Google Gemini and are not saved by ZarinCare.</p>
        </div>
      </section>
    </main>
  );
}
