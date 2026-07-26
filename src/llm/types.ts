import type { ToolCall } from "../tools";

export type StopReason = "tool_use" | "end_turn" | "unknown";

export type HarnessMessage =
  | { role: "system" | "user"; content: string }
  | {
      role: "assistant";
      content: string | null;
      tool_calls?: OpenAiCompatibleToolCall[];
    }
  | { role: "tool"; tool_call_id: string; content: string };

export type ModelTurn = {
  stop_reason: StopReason;
  message: Extract<HarnessMessage, { role: "assistant" }>;
  tool_uses: ToolCall[];
};

export type OpenAiCompatibleToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};
