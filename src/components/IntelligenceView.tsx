import { useEffect, useState } from 'react';
import { Plus, Send, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  AiConversationItem,
  AiMessageItem,
  ExplanationLevel,
  UploadedDocItem,
} from '../shared/types.ts';
import { MarkdownText } from './MarkdownText.tsx';
import {
  CitationsStrip,
  ErrorBanner,
  formatTimestamp,
  Panel,
  SectionHeader,
} from './UiPrimitives.tsx';

type Persona = 'analyst' | 'tutor' | 'research' | 'portfolio' | 'document';

const PERSONAS: Array<{ id: Persona; label: string; hint: string }> = [
  { id: 'analyst', label: 'Market Analyst', hint: 'Search-grounded Indian & global market commentary' },
  { id: 'tutor', label: 'Finance Tutor', hint: 'Step-by-step concept teaching with examples' },
  { id: 'research', label: 'Company Research', hint: 'Deep business model, ratios, and risk analysis' },
  { id: 'portfolio', label: 'Portfolio Review', hint: 'Uses your real recorded holdings & HHI' },
  { id: 'document', label: 'Document Q&A', hint: 'Answers strictly from an uploaded report' },
];

export function IntelligenceView({
  initialDocumentId,
  initialPersona = 'analyst',
}: {
  initialDocumentId?: number | null;
  initialPersona?: Persona;
}) {
  const [conversations, setConversations] = useState<AiConversationItem[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiMessageItem[]>([]);
  const [docs, setDocs] = useState<UploadedDocItem[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(initialDocumentId ?? null);

  const [persona, setPersona] = useState<Persona>(initialDocumentId ? 'document' : initialPersona);
  const [explanationLevel, setExplanationLevel] = useState<ExplanationLevel>('detailed');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialDocumentId) setPersona(initialPersona);
  }, [initialPersona, initialDocumentId]);

  const loadConversations = async () => {
    try {
      const [cRes, dRes] = await Promise.all([
        authFetch('/api/ai/conversations'),
        authFetch('/api/documents'),
      ]);
      const [cJson, dJson] = await Promise.all([cRes.json(), dRes.json()]);
      if (!cRes.ok) throw new Error(cJson.error || 'Could not load conversations.');
      const list: AiConversationItem[] = cJson.conversations || [];
      setConversations(list);
      setDocs(dJson.documents || []);
      if (initialDocumentId) {
        setSelectedDocId(initialDocumentId);
        setPersona('document');
      } else if (list.length > 0 && !activeId) {
        setActiveId(list[0].id);
        setPersona(list[0].persona);
        setExplanationLevel(list[0].explanationLevel);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI workspace.');
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    const fetchMsgs = async () => {
      try {
        const res = await authFetch(`/api/ai/conversations/${activeId}/messages`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not load messages.');
        setMessages(json.messages || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load thread.');
      }
    };
    fetchMsgs();
  }, [activeId]);

  const createConversation = async (targetPersona: Persona = persona): Promise<number | null> => {
    try {
      const res = await authFetch('/api/ai/conversations', {
        method: 'POST',
        body: JSON.stringify({
          title: `New ${targetPersona} thread`,
          persona: targetPersona,
          explanationLevel,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not start thread.');
      setConversations((prev) => [json.conversation, ...prev]);
      setActiveId(json.conversation.id);
      setMessages([]);
      return json.conversation.id;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start thread.');
      return null;
    }
  };

  const handleDeleteConv = async (id: number) => {
    await authFetch(`/api/ai/conversations/${id}`, { method: 'DELETE' });
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) {
      setActiveId(null);
      setMessages([]);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    setDraft('');

    try {
      let convId = activeId;
      if (!convId) {
        convId = await createConversation(persona);
        if (!convId) return;
      }

      const res = await authFetch(`/api/ai/conversations/${convId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content,
          explanationLevel,
          documentId: persona === 'document' && selectedDocId ? selectedDocId : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Assistant request failed.');

      setMessages((prev) => [...prev, json.userMessage, json.assistantMessage]);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? { ...c, title: json.conversationTitle || c.title, updatedAt: new Date().toISOString() }
            : c
        )
      );
    } catch (err) {
      setDraft(content);
      setError(err instanceof Error ? err.message : 'Assistant request failed.');
    } finally {
      setSending(false);
    }
  };

  const prompts = [
    'What happened in Indian stock markets recently?',
    'Explain P/E ratio vs P/B ratio with an Indian banking example.',
    'Review the concentration and diversification risks in my real portfolio.',
    'How does RBI repo rate affect equity valuations and bond prices?',
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="FINMIND AI Research Assistant"
        subtitle="Transparent AI assistant grounded in web search citations, your recorded portfolio ledger, or uploaded financial documents. Never invents prices or guarantees returns."
        action={
          <button
            type="button"
            onClick={() => createConversation(persona)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Thread</span>
          </button>
        }
      />

      {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Threads Sidebar */}
        <Panel className="p-4 lg:col-span-3 space-y-3">
          <p className="text-xs font-medium text-[#91A2B9]">Saved research threads</p>
          {conversations.length === 0 ? (
            <p className="py-6 text-xs text-[#91A2B9]">
              Start asking a question to create your first persistent thread.
            </p>
          ) : (
            <div className="space-y-1 max-h-[480px] overflow-y-auto">
              {conversations.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                    c.id === activeId
                      ? 'bg-[#162338] text-[#EDF4FF]'
                      : 'text-[#91A2B9] hover:bg-[#162338]/50 hover:text-[#EDF4FF]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(c.id);
                      setPersona(c.persona);
                      setExplanationLevel(c.explanationLevel);
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="truncate font-medium">{c.title}</p>
                    <p className="mt-0.5 text-[11px] capitalize text-[#91A2B9]">
                      {c.persona} · {c.explanationLevel}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConv(c.id)}
                    aria-label="Delete conversation"
                    className="p-1 text-[#91A2B9] hover:text-[#FF5968] cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Panel>

        {/* Chat Workspace */}
        <Panel className="flex min-h-[540px] flex-col lg:col-span-9">
          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26364C] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={persona}
                onChange={(e) => setPersona(e.target.value as Persona)}
                aria-label="Assistant specialist mode"
                className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
              >
                {PERSONAS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>

              {persona === 'document' ? (
                <select
                  value={selectedDocId ?? ''}
                  onChange={(e) => setSelectedDocId(e.target.value ? Number(e.target.value) : null)}
                  aria-label="Select uploaded document"
                  className="rounded-lg border border-[#26364C] bg-[#0B1220] px-3 py-1.5 text-xs text-[#EDF4FF] outline-none focus:border-[#35BFFF]"
                >
                  <option value="">Select document...</option>
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-[#26364C] bg-[#0B1220] p-1">
              {(['simple', 'detailed', 'professional'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setExplanationLevel(lvl)}
                  className={`rounded px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                    explanationLevel === lvl
                      ? 'bg-[#162338] text-[#EDF4FF]'
                      : 'text-[#91A2B9] hover:text-[#EDF4FF]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="py-8 space-y-4">
                <p className="text-sm font-medium text-[#EDF4FF]">
                  {PERSONAS.find((p) => p.id === persona)?.hint}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {prompts.map((pr) => (
                    <button
                      key={pr}
                      type="button"
                      onClick={() => setDraft(pr)}
                      className="rounded-lg border border-[#26364C] bg-[#0B1220] p-3 text-left text-xs text-[#CBD7E6] transition-colors hover:border-[#35BFFF]/60 hover:bg-[#162338] cursor-pointer"
                    >
                      {pr}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-4 ${
                    m.role === 'user'
                      ? 'ml-auto max-w-2xl border border-[#35BFFF]/30 bg-[#35BFFF]/10'
                      : 'max-w-3xl border border-[#26364C] bg-[#0B1220]'
                  }`}
                >
                  <p className="mb-1.5 text-[11px] text-[#91A2B9]">
                    {m.role === 'user' ? 'You' : 'FINMIND AI (Assistant)'} · {formatTimestamp(m.createdAt)}
                  </p>
                  {m.role === 'user' ? (
                    <p className="text-sm leading-relaxed text-[#EDF4FF]">{m.content}</p>
                  ) : (
                    <>
                      <MarkdownText content={m.content} />
                      <CitationsStrip citations={m.citations} />
                    </>
                  )}
                </div>
              ))
            )}
            {sending ? (
              <div className="max-w-md rounded-xl border border-[#26364C] bg-[#0B1220] p-4 text-xs text-[#91A2B9]">
                Retrieving evidence and preparing response...
              </div>
            ) : null}
          </div>

          {/* Input */}
          <form onSubmit={handleSend} className="border-t border-[#26364C] p-4">
            <div className="flex gap-2.5">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask about markets, concepts, your portfolio, or uploaded filings..."
                className="flex-1 rounded-lg border border-[#26364C] bg-[#0B1220] px-4 py-2.5 text-sm text-[#EDF4FF] placeholder-[#91A2B9] outline-none focus:border-[#35BFFF]"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#35BFFF] px-4 py-2.5 text-xs font-semibold text-[#080D18] hover:bg-[#5CCBFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}
