import { toolDefinitions, type ToolName } from "../tools";
import type {
  HarnessMessage,
  ModelTurn,
  OpenAiToolCall,
  StopReason,
} from "./types";

const BASE_URL = "https://openrouter.ai/api/v1";

type ChatCompletionResponse = {
  choices?: {
    finish_reason?: string;
    message?: {
      content?: string | null;
      tool_calls?: OpenAiToolCall[];
    };
  }[];
};

export async function callToolModel(
  messages: HarnessMessage[],
  model: string,
): Promise<ModelTurn> {
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      tools: toolDefinitions,
      tool_choice: "auto",
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenRouter ${response.status}: ${await response.text()}`);
  }

  const data = (await response.json()) as ChatCompletionResponse;
  const choice = data.choices?.[0];
  if (!choice?.message) {
    throw new Error("Réponse OpenRouter invalide: message manquant");
  }

  const message: Extract<HarnessMessage, { role: "assistant" }> = {
    role: "assistant",
    content: choice.message.content ?? null,
    tool_calls: choice.message.tool_calls,
  };

  const toolUses = normalizeToolCalls(choice.message.tool_calls ?? []);

  return {
    stop_reason: normalizeStopReason(choice.finish_reason, toolUses),
    message,
    tool_uses: toolUses,
  };
}

function normalizeToolCalls(toolCalls: OpenAiToolCall[]) {
  return toolCalls.map((toolCall) => {
    return {
      id: toolCall.id,
      name: toolCall.function.name as ToolName,
      input: JSON.parse(toolCall.function.arguments) as Record<string, unknown>,
    };
  });
}

function normalizeStopReason(
  finishReason: string | undefined,
  toolUses: unknown[],
): StopReason {
  if (toolUses.length > 0 || finishReason === "tool_calls") return "tool_use";
  if (finishReason === "stop" || finishReason === "end_turn") {
    return "end_turn";
  }
  return "unknown";
}

function getApiKey(): string {
  const apiKey = Bun.env.OPEN_ROUTER_API;
  if (!apiKey) throw new Error("OPEN_ROUTER_API environment variable not set");
  return apiKey;
}
