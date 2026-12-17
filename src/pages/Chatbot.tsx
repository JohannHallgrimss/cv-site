import { useEffect, useRef, useState } from "react";
import { CheckIcon, ClipboardDocumentIcon, ExclamationCircleIcon } from "@heroicons/react/24/outline";
import ReactMarkdown from "react-markdown";
import LazyMotion from "../components/LazyMotion";
import { useTranslation } from "../hooks/useTranslation";
import {
  ChatApiError,
  chatPersonalities,
  isChatPersonality,
  streamChatMessage,
  type ChatHistoryMessage,
  type ChatPersonality,
} from "../services/chatApi";

type ChatMessage = {
  id: number;
  role: "assistant" | "user";
  text: string;
};

type FailedRequest = {
  message: string;
  history: ChatHistoryMessage[];
  personality: ChatPersonality;
};

type CopyStatus = {
  messageId: number;
  status: "copied" | "failed";
};

export default function Chatbot() {
  const { t } = useTranslation();
  const cp = t.chatbot;
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 1, role: "assistant", text: cp.greeting },
  ]);
  const [personality, setPersonality] = useState<ChatPersonality>("witty");
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const [failedRequest, setFailedRequest] = useState<FailedRequest | null>(null);
  const [copyStatus, setCopyStatus] = useState<CopyStatus | null>(null);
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

  const requestReply = async (
    message: string,
    history: ChatHistoryMessage[],
    selectedPersonality: ChatPersonality,
  ) => {
    setError("");
    setFailedRequest(null);
    setIsSending(true);
    let replyMessageId: number | null = null;

    try {
      await streamChatMessage(message, history, selectedPersonality, (chunk) => {
        if (!chunk) return;

        if (replyMessageId === null) {
          const messageId = nextId.current++;
          replyMessageId = messageId;
          setMessages((current) => [
            ...current,
            { id: messageId, role: "assistant", text: chunk },
          ]);
          return;
        }

        const messageId = replyMessageId;
        setMessages((current) => current.map((item) =>
          item.id === messageId ? { ...item, text: item.text + chunk } : item,
        ));
      });
    } catch (chatError) {
      if (replyMessageId !== null) {
        setMessages((current) => current.filter((item) => item.id !== replyMessageId));
      }
      if (chatError instanceof ChatApiError) {
        setError(getErrorMessage(chatError));
      } else {
        setError(cp.networkError);
      }
      setFailedRequest({ message, history, personality: selectedPersonality });
    } finally {
      setIsSending(false);
    }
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
    setCopyStatus(null);
    addMessage("user", message);
    const history: ChatHistoryMessage[] = messages.slice(1).map(({ role, text }) => ({
      role,
      text,
    }));
    await requestReply(message, history, personality);
  };

  const retryMessage = () => {
    if (!failedRequest || isSending) return;
    void requestReply(
      failedRequest.message,
      failedRequest.history,
      failedRequest.personality,
    );
  };

  const copyMessage = async (message: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopyStatus({ messageId: message.id, status: "copied" });
    } catch {
      setCopyStatus({ messageId: message.id, status: "failed" });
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
    setFailedRequest(null);
    setCopyStatus(null);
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
      <p className="chatbot-notice">{cp.notice}</p>
      <div className="chatbot-personality-picker">
        <label htmlFor="chatbot-personality">{cp.personalityLabel}</label>
        <div className="chatbot-personality-control">
          <select
            id="chatbot-personality"
            className="chatbot-personality-select"
            value={personality}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (isChatPersonality(value)) setPersonality(value);
            }}
            disabled={isSending}
          >
            {chatPersonalities.map((option) => (
              <option key={option} value={option}>
                {cp.personalities[option]}
              </option>
            ))}
          </select>
          <svg
            className="chatbot-personality-chevron"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="m5 7.5 5 5 5-5"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      <div className="chatbot-messages" role="log" aria-live="polite">
        {messages.map((message) => {
          if (message.role === "assistant") {
            const status = copyStatus?.messageId === message.id
              ? copyStatus.status
              : null;

            return (
              <div
                key={message.id}
                className="chatbot-message chatbot-message-assistant"
              >
                <div className="chatbot-markdown">
                  <ReactMarkdown>{message.text}</ReactMarkdown>
                </div>
                <button
                  type="button"
                  className="chatbot-message-action"
                  onClick={() => void copyMessage(message)}
                  aria-label={cp.copy}
                  title={status === "copied"
                    ? cp.copied
                    : status === "failed" ? cp.copyFailed : cp.copy}
                >
                  {status === "copied" ? (
                    <CheckIcon aria-hidden="true" />
                  ) : status === "failed" ? (
                    <ExclamationCircleIcon aria-hidden="true" />
                  ) : (
                    <ClipboardDocumentIcon aria-hidden="true" />
                  )}
                </button>
                <span className="chatbot-copy-status" aria-live="polite">
                  {status === "copied"
                    ? cp.copied
                    : status === "failed" ? cp.copyFailed : ""}
                </span>
              </div>
            );
          }

          return (
            <div
              key={message.id}
              className="chatbot-message chatbot-message-user"
            >
              {message.text}
            </div>
          );
        })}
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
          <span>{error}</span>
          {failedRequest && (
            <button
              type="button"
              className="chatbot-retry"
              onClick={retryMessage}
              disabled={isSending}
            >
              {isSending ? cp.sending : cp.retry}
            </button>
          )}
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
