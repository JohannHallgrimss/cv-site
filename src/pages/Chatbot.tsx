import { useEffect, useRef, useState } from "react";
import LazyMotion from "../components/LazyMotion";
import { useTranslation } from "../hooks/useTranslation";
import { ChatApiError, sendChatMessage, type ChatHistoryMessage } from "../services/chatApi";

type ChatMessage = {
  id: number;
  role: "assistant" | "user";
  text: string;
};

export default function Chatbot() {
  const { t } = useTranslation();
  const cp = t.chatbot;
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 1, role: "assistant", text: cp.greeting },
  ]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const nextId = useRef(2);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  useEffect(() => {
    setMessages((current) =>
      current.length === 1 && current[0].role === "assistant"
        ? [{ ...current[0], text: cp.greeting }]
        : current,
    );
  }, [cp.greeting]);

  useEffect(() => {
    const handleSelectAllInBubble = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "a") {
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest("input, textarea, [contenteditable='true']")
      ) {
        return;
      }

      const selection = window.getSelection();
      const anchorNode = selection?.anchorNode;
      const anchorElement =
        anchorNode instanceof Element ? anchorNode : anchorNode?.parentElement;
      const bubble = anchorElement?.closest(".chatbot-message");
      if (!selection || !bubble) return;

      event.preventDefault();
      const range = document.createRange();
      range.selectNodeContents(bubble);
      selection.removeAllRanges();
      selection.addRange(range);
    };

    document.addEventListener("keydown", handleSelectAllInBubble);
    return () => document.removeEventListener("keydown", handleSelectAllInBubble);
  }, []);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;

    const maxHeight = 180;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, maxHeight)}px`;
    input.style.overflowY = input.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [draft]);

  const addMessage = (role: ChatMessage["role"], text: string) => {
    setMessages((current) => [
      ...current,
      { id: nextId.current++, role, text },
    ]);
  };

  const getErrorMessage = (chatError: ChatApiError) => {
    switch (chatError.kind) {
      case "missing-url":
        return cp.missingApiUrl;
      case "timeout":
        return cp.timeout;
      case "rate-limited":
        return cp.rateLimited;
      case "server-error":
        return cp.serverError;
      case "network-error":
        return cp.networkError;
      case "invalid-response":
        return cp.invalidResponse;
      default:
        return cp.httpError;
    }
  };

  const sendMessage = async () => {
    const message = draft.trim();
    if (!message || isSending) return;
    if (message.length > 4000) return;

    setDraft("");
    setError("");
    addMessage("user", message);
    setIsSending(true);

    try {
      const history: ChatHistoryMessage[] = messages.slice(1).map(({ role, text }) => ({
        role,
        text,
      }));
      const reply = await sendChatMessage(message, history);
      addMessage("assistant", reply);
    } catch (chatError) {
      if (chatError instanceof ChatApiError) {
        setError(getErrorMessage(chatError));
      } else {
        setError(cp.networkError);
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const startNewChat = () => {
    if (isSending) return;
    setMessages([{ id: nextId.current++, role: "assistant", text: cp.greeting }]);
    setDraft("");
    setError("");
  };

  return (
    <LazyMotion
      className="card chatbot-card"
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="chatbot-header">
        <h2>{cp.title}</h2>
        <button
          type="button"
          className="chatbot-new-chat"
          onClick={startNewChat}
          disabled={isSending}
        >
          {cp.newChat}
        </button>
      </div>

      <div className="chatbot-messages" role="log" aria-live="polite">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`chatbot-message chatbot-message-${message.role}`}
          >
            {message.text}
          </div>
        ))}
        {isSending && (
          <div className="chatbot-loading" aria-label={cp.sending}>
            <span />
            <span />
            <span />
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {error && (
        <div className="chatbot-error" role="alert">
          {error}
        </div>
      )}

      <div className="chatbot-composer">
        <textarea
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={cp.placeholder}
          maxLength={4000}
          rows={3}
          disabled={isSending}
          aria-label={cp.placeholder}
        />
        <button
          type="button"
          onClick={() => void sendMessage()}
          disabled={isSending || !draft.trim()}
        >
          {isSending ? cp.sending : cp.send}
        </button>
      </div>
      <div className="chatbot-character-count" aria-live="polite">
        {draft.length}/4000
      </div>
    </LazyMotion>
  );
}
