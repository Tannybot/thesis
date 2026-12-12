import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import api from '@/lib/api';

type Message = {
  role: 'assistant' | 'user';
  text: string;
};

export default function AIAssistant() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      text: 'Ask about animals and their records.',
    },
  ]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') closeAssistant();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const cleanQuestion = question.trim();
    if (!cleanQuestion || loading) return;

    setQuestion('');
    setLoading(true);
    setMessages((current) => [...current, { role: 'user', text: cleanQuestion }]);

    try {
      const res = await api.post('/ai/assistant/chat', { question: cleanQuestion });
      setMessages((current) => [...current, { role: 'assistant', text: res.data.answer }]);
    } catch (err: unknown) {
      const detail = axios.isAxiosError<{ detail?: string }>(err) ? err.response?.data?.detail : undefined;
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          text: detail || 'Assistant unavailable. Please try again later.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function openAssistant() {
    setOpen(true);
    window.setTimeout(() => inputRef.current?.focus(), 80);
  }

  function closeAssistant() {
    setOpen(false);
    window.setTimeout(() => fabRef.current?.focus(), 0);
  }

  return (
    <div className="ai-assistant">
      {open && (
        <section className="ai-panel" aria-label="HerdScan AI Assistant">
          <header className="ai-panel-header">
            <div className="flex items-center gap-3 min-w-0">
              <span className="ai-avatar"><Bot size={19} /></span>
              <div className="min-w-0">
                <h2>HerdScan Assistant</h2>
              </div>
            </div>
            <button type="button" className="header-action ai-close" onClick={closeAssistant} aria-label="Close assistant">
              <X size={18} />
            </button>
          </header>

          <div className="ai-messages" role="log" aria-live="polite" aria-label="Assistant messages">
            {messages.map((message, index) => (
              <div key={`${message.role}-${index}`} className={`ai-message ${message.role}`}>
                <p>{message.text}</p>
              </div>
            ))}
            {loading && (
              <div className="ai-message assistant">
                <p>Checking records...</p>
              </div>
            )}
          </div>

          <form className="ai-input-row" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              className="input-field"
              aria-label="Ask the assistant"
              placeholder="Ask a question..."
              maxLength={800}
            />
            <button type="submit" className="btn btn-primary ai-send" disabled={loading || !question.trim()} aria-label="Send question">
              <Send size={17} />
            </button>
          </form>
        </section>
      )}

      {!open && (
        <button type="button" className="ai-fab" ref={fabRef} onClick={openAssistant} aria-label="Open AI assistant">
          <Sparkles size={20} />
          <span>AI</span>
        </button>
      )}
    </div>
  );
}
