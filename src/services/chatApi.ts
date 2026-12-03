export type ChatApiErrorKind =
  | "missing-url"
  | "timeout"
  | "rate-limited"
  | "server-error"
  | "http-error"
  | "network-error"
  | "invalid-response";

export class ChatApiError extends Error {
  kind: ChatApiErrorKind;
  status?: number;

  constructor(kind: ChatApiErrorKind, status?: number) {
    super(kind);
    this.name = "ChatApiError";
    this.kind = kind;
    this.status = status;
  }
}

type ChatResponse = {
  reply: string;
};

export type ChatHistoryMessage = {
  role: "user" | "assistant";
  text: string;
};

let wakeRequestStarted = false;

export function wakeChatApi(): void {
  const baseUrl = import.meta.env.VITE_CHAT_API_URL?.trim();
  if (!baseUrl || wakeRequestStarted) {
    return;
  }

  wakeRequestStarted = true;
  void fetch(`${baseUrl.replace(/\/$/, "")}/health`, {
    method: "GET",
    keepalive: true,
  }).catch((error: unknown) => {
    console.warn("Chat API wake-up request failed", error);
  });
}

export async function sendChatMessage(
  message: string,
  history: ChatHistoryMessage[] = [],
  timeoutMs = 20000,
): Promise<string> {
  const baseUrl = import.meta.env.VITE_CHAT_API_URL?.trim();
  if (!baseUrl) {
    throw new ChatApiError("missing-url");
  }

  const endpoint = `${baseUrl.replace(/\/$/, "")}/api/chat`;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message, history }),
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 429) {
        throw new ChatApiError("rate-limited", response.status);
      }
      if (response.status >= 500) {
        throw new ChatApiError("server-error", response.status);
      }
      throw new ChatApiError("http-error", response.status);
    }

    const data = await response.json() as Partial<ChatResponse>;
    if (typeof data.reply !== "string" || !data.reply.trim()) {
      throw new ChatApiError("invalid-response");
    }

    return data.reply;
  } catch (error) {
    if (error instanceof ChatApiError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ChatApiError("timeout");
    }
    if (error instanceof SyntaxError) {
      throw new ChatApiError("invalid-response");
    }
    throw new ChatApiError("network-error");
  } finally {
    window.clearTimeout(timeoutId);
  }
}
