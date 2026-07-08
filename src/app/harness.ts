import { callToolModel, type HarnessMessage, type ModelTurn } from "../llm";
import { executeTool } from "../tools";
import { SYSTEM_PROMPT } from "./systemPrompt";

const MAX_TURNS = 15;
const DEBUG_PREVIEW_CHARS = 1200;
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
  const model = options.model ?? Bun.env.HARNESS_MODEL ?? DEFAULT_MODEL;

  const messages: HarnessMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: mission },
  ];

  const turn = await callToolModel(messages, model);
  return JSON.stringify(turn.message, null, 2);
}
