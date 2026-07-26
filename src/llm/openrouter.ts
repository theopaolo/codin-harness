import { toolDefinitions, type ToolName } from "../tools";
import type {
  HarnessMessage,
  ModelTurn,
  OpenAiCompatibleToolCall,
  StopReason,
} from "./types";

const BASE_URL = "https://openrouter.ai/api/v1";

type ChatCompletionResponse = {
  choices?: {
    finish_reason?: string;
    message?: {
      content?: string | null;
      tool_calls?: OpenAiCompatibleToolCall[];
    };
  }[];
};

// C'est ici qu'on va envoyer notre message au LLM extérieur au harness.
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

function normalizeToolCalls(toolCalls: OpenAiCompatibleToolCall[]) {
  return toolCalls.map((toolCall) => {
    const rawName = toolCall.function.name;

    if (!isToolName(rawName)) {
      return {
        id: toolCall.id,
        name: "run_js" as const,
        input: {
          code: `throw new Error(${JSON.stringify(`outil inconnu: ${rawName}`)})`,
        },
      };
    }

    let input: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(toolCall.function.arguments);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        input = parsed as Record<string, unknown>;
      }
    } catch {}

    return {
      id: toolCall.id,
      name: rawName,
      input,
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

function isToolName(value: string): value is ToolName {
  return (
    value === "read_file" ||
    value === "run_js" ||
    value === "write_document" ||
    value === "memory_read" ||
    value === "memory_append" ||
    value === "memory_rewrite"
  );
}

function getApiKey(): string {
  const apiKey = Bun.env.OPEN_ROUTER_API;
  if (!apiKey) throw new Error("OPEN_ROUTER_API environment variable not set");
  return apiKey;
}
