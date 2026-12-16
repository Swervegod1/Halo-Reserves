import React from 'react';
import { MessageSquare, X, Send, Sparkles, Loader2, AlertCircle } from 'lucide-react';
import type { HaloAppState, XpBreakdown } from '../types/halo';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  modelUsed?: string;
}

interface HaloAdvisorDrawerProps {
  open: boolean;
  onClose: () => void;
  state: HaloAppState;
  breakdown: XpBreakdown;
}

const STARTER_PROMPTS = [
  'How do I boost my Social Score past 9,200 Prime Sovereign XP?',
  'Audit my connected social accounts and vouch weighting',
  'Should I fund a 9.25% P2P loan or deposit into the 10.4% yield pool?',
];

export const HaloAdvisorDrawer: React.FC<HaloAdvisorDrawerProps> = ({
  open,
  onClose,
  state,
  breakdown,
}) => {
  const [mode, setMode] = React.useState<'hydrogen' | 'lite'>('hydrogen');
  const [input, setInput] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: `Hi ${state.displayName.split(' ')[0]}! Your Halo Social Score is ${breakdown.finalXp.toLocaleString()} XP (${breakdown.tierName}). Ask me anything about boosting your Social Score, $0 gig cashouts, friend loans, or private zero-knowledge proofs.`,
    },
  ]);

  React.useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [
          {
            id: 'welcome',
            role: 'model',
            text: `Hi ${state.displayName.split(' ')[0]}! Your Halo Social Score is ${breakdown.finalXp.toLocaleString()} XP (${breakdown.tierName}). Ask me anything about boosting your Social Score, $0 gig cashouts, friend loans, or private zero-knowledge proofs.`,
          },
        ];
      }
      return prev;
    });
  }, [breakdown.finalXp, breakdown.tierName, state.displayName]);

  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  if (!open) return null;

  const userContext = `Handle: ${state.handle}, Final XP: ${breakdown.finalXp}/10000 (${breakdown.tierName}), Social Reach: ${breakdown.socialReachPts}/1000, Peer Modifier: ${breakdown.peerModifier}, Connected Social Accounts: ${state.socialAccounts
    .filter((a) => a.connected)
    .map((a) => `${a.platform}(${a.followers} followers, ${a.humanAuthenticityPct}% human)`)
    .join(', ')}, Credentials: ${state.credentials.length}, Active Gig Apps: ${state.gigStreams.filter((g) => g.connected).length}.`;

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const resp = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          userContext,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Chat API returned ${resp.status}`);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply,
          modelUsed: data.model,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Halo Advisor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Halo AI Advisor Chat"
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
    >
      <div className="w-full max-w-md h-full bg-[#0B0E14] border-l border-[#222938] flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#1B202C] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0052FF]/20 border border-[#0052FF]/40 flex items-center justify-center text-[#38BDF8]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-white">Halo AI Advisor</h2>
              <div className="text-[11px] text-[#8B95A7]">Social Score & Quantum Banking</div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Halo AI Advisor"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#161B26] hover:bg-[#222938] text-[#8B95A7] hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Speed / Model Mode Selector */}
        <div className="px-5 py-2.5 border-b border-[#1B202C] flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#8B95A7]">Advisor Speed</span>
          <div className="inline-flex p-0.5 rounded-full bg-[#05070B] border border-[#222938]">
            <button
              type="button"
              onClick={() => setMode('hydrogen')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                mode === 'hydrogen' ? 'bg-[#0052FF] text-white' : 'text-[#8B95A7] hover:text-white'
              }`}
            >
              Gemini 4 Flash
            </button>
            <button
              type="button"
              onClick={() => setMode('lite')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                mode === 'lite' ? 'bg-[#0052FF] text-white' : 'text-[#8B95A7] hover:text-white'
              }`}
            >
              3.5 Flash Lite
            </button>
          </div>
        </div>

        {/* Scrollable Message History */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-3.5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[86%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-[#0052FF] text-white rounded-br-md'
                    : 'bg-[#121722] border border-[#222938] text-white/95 rounded-bl-md'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="px-4 py-3 rounded-2xl bg-[#121722] border border-[#222938] text-xs text-[#8B95A7] inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#38BDF8]" />
                Thinking...
              </div>
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Quick Starter Chips */}
        <div className="px-5 py-2 border-t border-[#1B202C] flex items-center gap-1.5 overflow-x-auto">
          {STARTER_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => sendMessage(q)}
              className="px-3 py-1.5 rounded-full bg-[#121722] hover:bg-[#1C2333] border border-[#222938] text-[11px] text-[#CBD5E1] whitespace-nowrap shrink-0 transition-colors"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-[#1B202C] flex items-center gap-2"
        >
          <input
            type="text"
            aria-label="Message Halo AI Advisor"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your Social Score, loans, or vault..."
            className="flex-1 h-11 px-4 rounded-full bg-[#05070B] border border-[#222938] text-xs sm:text-sm text-white focus:outline-none focus:border-[#0052FF]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="w-11 h-11 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

export const HaloAdvisorFloatingButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="Open Halo AI Advisor Chatbot"
    className="fixed bottom-[72px] lg:bottom-6 right-3 lg:right-6 z-40 min-h-[44px] lg:min-h-[48px] px-3.5 lg:px-4 py-2 lg:py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-xs font-bold shadow-lg shadow-[#0052FF]/30 inline-flex items-center gap-2 transition-transform hover:scale-[1.02]"
  >
    <MessageSquare className="w-4 h-4" />
    <span>Ask Halo AI</span>
  </button>
);
