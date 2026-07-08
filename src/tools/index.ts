import { runJs, runJsDefinition } from "./runJs";

export type ToolName = "run_js";

export type ToolCall = {
  id: string;
  name: ToolName;
  input: Record<string, unknown>;
};

export const toolDefinitions = [runJsDefinition] as const;

export async function executeTool(call: ToolCall): Promise<string> {
  try {
    switch (call.name) {
      case "run_js":
        return await runJs(readString(call.input, "code"));
      default:
        throw new Error(`outil inconnu: ${call.name}`);
    }
  } catch (error) {
    return `Erreur ${call.name}: ${errorMessage(error)}`;
  }
}

function readString(input: Record<string, unknown>, key: string): string {
  const value = input[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`argument "${key}" manquant ou invalide`);
  }
  return value;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
