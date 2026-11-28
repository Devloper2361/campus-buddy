import React, { useState } from 'react';
import { Send, Sparkles, AlertCircle, RotateCcw } from 'lucide-react';
import { apiClient, ApiError } from '../../services/api';
import type { AuthUser, ChatMessage } from '../../types/campus';

const SUGGESTED_PROMPTS = [
  'How many DBMS classes must I attend to cross 75% attendance?',
  'Summarize my upcoming assignments and suggest a 3-day study plan.',
  'What are the key details for SOA TechSymposium 2026?',
  'Explain dynamic programming vs. greedy algorithms for CSE 3101 Quiz-2.',
];

export function AIAssistantPage({ user }: { user: AuthUser }) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-ai',
      sender: 'assistant',
      text: `Hello ${user.fullName.split(' ')[0]}. I am Campus Buddy AI for ITER, SOA University. Ask me about your attendance targets, upcoming deadlines, exam preparation, or campus schedules.`,
      timestamp: 'Now',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setError(null);
    setSending(true);

    try {
      const res = await apiClient.sendAiChatMessage(
        trimmed,
        messages.map((m) => ({ sender: m.sender, text: m.text }))
      );

      if (!res || typeof res.reply !== 'string' || !res.reply.trim()) {
        throw new ApiError('Received an empty response from Campus Buddy AI. Please retry.', 502);
      }

      const replyText = res.reply.trim();
      const replyTimestamp =
        typeof res.timestamp === 'string' && res.timestamp.trim()
          ? res.timestamp
          : new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          sender: 'assistant',
          text: replyText,
          timestamp: replyTimestamp,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not connect to the Gemini assistant endpoint.';
      setError(msg);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-6 py-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-iris-600">Gemini AI · Academic Companion</p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-navy-900">
            Campus Buddy AI Assistant
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Grounded in your ITER, SOA University schedule, attendance status, and coursework.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setMessages(messages.slice(0, 1));
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>New Thread</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8">
          {/* Conversation Log */}
          <div className="flex-1 space-y-4 overflow-y-auto p-6 min-h-[400px] max-h-[540px]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.sender === 'user'
                      ? 'bg-navy-900 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="mt-1 font-mono text-[11px] text-slate-400 tabular-nums">
                  {msg.sender === 'user' ? user.fullName.split(' ')[0] : 'Campus Buddy AI'} · {msg.timestamp}
                </span>
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Sparkles className="h-4 w-4 text-iris-600 animate-spin" />
                <span>Generating response via Gemini...</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Input Composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 border-t border-slate-200 p-4"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your attendance, deadlines, algorithms, or campus events..."
              aria-label="Message Campus Buddy AI"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 focus:border-electric-600 focus:outline-none focus:ring-2 focus:ring-electric-600/20"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-electric-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send</span>
            </button>
          </form>
        </div>

        {/* Suggested Academic Prompts */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-display text-sm font-semibold text-navy-900">
              Suggested Academic Prompts
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Click any prompt to query your Campus Buddy companion immediately.
            </p>
            <div className="mt-4 space-y-2">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessage(prompt)}
                  className="w-full rounded-lg border border-slate-200 p-3 text-left text-xs leading-relaxed text-slate-700 hover:border-electric-600 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
            <p className="font-semibold text-navy-900">Privacy & Grounding</p>
            <p className="mt-1.5 leading-relaxed">
              Requests are processed through the server-side Gemini API route using your active
              role context. No API keys are exposed to the browser.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
