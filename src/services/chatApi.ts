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

export const chatPersonalities = ["normal", "witty", "marvin", "eddie"] as const;
export type ChatPersonality = typeof chatPersonalities[number];

export function isChatPersonality(value: string): value is ChatPersonality {
  return chatPersonalities.some((personality) => personality === value);
}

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

export async function streamChatMessage(
  message: string,
  history: ChatHistoryMessage[],
  personality: ChatPersonality,
  onChunk: (chunk: string) => void,
  timeoutMs = 90000,
): Promise<void> {
  const baseUrl = import.meta.env.VITE_CHAT_API_URL?.trim();
  if (!baseUrl) {
    throw new ChatApiError("missing-url");
  }

  const endpoint = `${baseUrl.replace(/\/$/, "")}/api/chat/stream`;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message, history, personality }),
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 429) {
        throw new ChatApiError("rate-limited", response.status);
      }
      if (response.status >= 500) {
        throw new ChatApiError(
          response.status === 504 ? "timeout" : "server-error",
          response.status,
        );
      }
      throw new ChatApiError("http-error", response.status);
    }

    if (!response.headers.get("content-type")?.includes("text/event-stream")) {
      throw new ChatApiError("invalid-response");
    }

    if (!response.body) {
      throw new ChatApiError("invalid-response");
    }

    reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let receivedDone = false;

    const processFrame = (frame: string): boolean => {
      const data = frame
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");

      if (!data) return false;
      if (data === "[DONE]") return true;

      const event: unknown = JSON.parse(data);
      if (!event || typeof event !== "object" || Array.isArray(event)) {
        throw new ChatApiError("invalid-response");
      }

      const payload = event as Record<string, unknown>;
      if (payload.type === "delta" && typeof payload.text === "string") {
        onChunk(payload.text);
        return false;
      }
      if (payload.type === "done") return true;
      if (payload.type === "error") {
        switch (payload.kind) {
          case "timeout":
            throw new ChatApiError("timeout");
          case "rate-limited":
            throw new ChatApiError("rate-limited");
          case "server-error":
            throw new ChatApiError("server-error");
          default:
            throw new ChatApiError("invalid-response");
        }
      }
      throw new ChatApiError("invalid-response");
    };

    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      buffer = buffer.replace(/\r\n/g, "\n");

      let frameEnd = buffer.indexOf("\n\n");
      while (frameEnd !== -1) {
        const frame = buffer.slice(0, frameEnd).replace(/\r/g, "");
        buffer = buffer.slice(frameEnd + 2);
        if (processFrame(frame)) {
          receivedDone = true;
          break;
        }
        frameEnd = buffer.indexOf("\n\n");
      }

      if (receivedDone || done) break;
    }

    if (!receivedDone && buffer.trim()) {
      receivedDone = processFrame(buffer.replace(/\r/g, ""));
    }
    if (!receivedDone) {
      throw new ChatApiError("invalid-response");
    }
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
    reader?.releaseLock();
    window.clearTimeout(timeoutId);
  }
}
