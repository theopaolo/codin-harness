import { callToolModel, type HarnessMessage, type ModelTurn } from "../llm";
import { executeTool } from "../tools";
import { SYSTEM_PROMPT } from "./systemPrompt";

const MAX_TURNS = 15;
const DEBUG_PREVIEW_CHARS = 1200;
const MODEL_CALL_TIMEOUT_MS = 120_000;
const TOOL_CALL_TIMEOUT_MS = 60_000;
const DEFAULT_MODEL = "qwen/qwen3-coder-next";

type HarnessOptions = {
  model?: string;
  maxTurns?: number;
  debug?: boolean;
};

export async function runHarness(
  mission: string,
  options: HarnessOptions = {},
): Promise<string> {
  const maxTurns = options.maxTurns ?? MAX_TURNS;
  const model = options.model ?? Bun.env.HARNESS_MODEL ?? DEFAULT_MODEL;

  const messages: HarnessMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: mission },
  ];

  if (options.debug) {
    logMessages("messages initiaux", messages);
  }

  for (let turnNumber = 1; turnNumber <= maxTurns; turnNumber++) {
    console.log(
      `[tour ${turnNumber}] llm → ${model} (${messages.length} msgs)…`,
    );

    const llmStart = Date.now();
    const turn = await withTimeout(
      callToolModel(messages, model),
      MODEL_CALL_TIMEOUT_MS,
      `llm ${model}`,
    );

    console.log(
      `[tour ${turnNumber}] llm ← ${turn.stop_reason} (${Date.now() - llmStart}ms)`,
    );

    messages.push(turn.message);
    if (options.debug) {
      logModelTurn(turnNumber, turn);
    }

    if (turn.stop_reason === "tool_use") {
      if (turn.tool_uses.length === 0) {
        const message =
          "Arrêt: le modèle a demandé un tool_use, mais aucun appel outil n'était présent.";
        logTurn(turnNumber, "tool_use", message);
        return message;
      }

      for (const toolUse of turn.tool_uses) {
        console.log(`[tour ${turnNumber}] tool → ${toolUse.name}…`);
        const toolStart = Date.now();
        const result = await withTimeout(
          executeTool(toolUse),
          TOOL_CALL_TIMEOUT_MS,
          `tool ${toolUse.name}`,
        ).catch(
          (error) =>
            `Erreur ${toolUse.name}: ${error instanceof Error ? error.message : String(error)}`,
        );

        console.log(
          `[tour ${turnNumber}] tool ← ${toolUse.name} (${Date.now() - toolStart}ms)`,
        );
        logTurn(turnNumber, toolUse.name, result);

        messages.push({
          role: "tool",
          tool_call_id: toolUse.id,
          content: result,
        });
      }

      continue;
    }

    if (turn.stop_reason === "end_turn") {
      const finalAnswer = turn.message.content?.trim() || "(réponse vide)";
      logTurn(turnNumber, "end_turn", finalAnswer);
      return finalAnswer;
    }

    const message = `Arrêt: stop_reason non géré (${turn.stop_reason}).`;
    logTurn(turnNumber, "unknown", message);
    return message;
  }

  const message = `Arrêt propre: maximum de ${maxTurns} tours dépassé.`;
  logTurn(maxTurns, "max_turns", message);
  return message;
}

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`timeout: ${label} dépassé ${ms}ms`)),
      ms,
    );
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function logTurn(turnNumber: number, label: string, content: string): void {
  console.log(`[tour ${turnNumber}] ${label} → ${preview(content)}`);
}

function logModelTurn(turnNumber: number, turn: ModelTurn): void {
  const content = turn.message.content?.trim() || "(contenu vide)";
  logTurn(turnNumber, "assistant", content);

  for (const toolUse of turn.tool_uses) {
    logTurn(
      turnNumber,
      `tool_call ${toolUse.name}`,
      JSON.stringify(toolUse.input),
    );
  }
}

function logMessages(title: string, messages: HarnessMessage[]): void {
  console.log(`\n[debug] ${title}`);
  for (const [index, message] of messages.entries()) {
    console.log(`${index}: ${formatMessage(message)}`);
  }
  console.log("");
}

function formatMessage(message: HarnessMessage): string {
  if (message.role === "assistant") {
    const content = message.content?.trim() || "(contenu vide)";
    const toolCalls = message.tool_calls?.length
      ? ` tool_calls=${message.tool_calls.length}`
      : "";
    return `assistant ${preview(content)}${toolCalls}`;
  }

  if (message.role === "tool") {
    return `tool ${message.tool_call_id} ${preview(message.content)}`;
  }

  return `${message.role} ${preview(message.content)}`;
}

function preview(content: string): string {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (normalized.length <= DEBUG_PREVIEW_CHARS) return normalized;
  return `${normalized.slice(0, DEBUG_PREVIEW_CHARS)}...`;
}
