import { readFile, readFileDefinition } from "./readFile";
import { runJs, runJsDefinition } from "./runJs";
import { writeDocument, writeDocumentDefinition } from "./writeDocument";

export type ToolName = "read_file" | "run_js" | "write_document";

export type ToolCall = {
  id: string;
  name: ToolName;
  input: Record<string, unknown>;
};

export const toolDefinitions = [
  readFileDefinition,
  runJsDefinition,
  writeDocumentDefinition,
] as const;

export async function executeTool(call: ToolCall): Promise<string> {
  try {
    switch (call.name) {
      case "read_file":
        return await readFile(readString(call.input, "path"));
      case "run_js":
        return await runJs(readString(call.input, "code"));
      case "write_document":
        return await writeDocument(
          readString(call.input, "filename"),
          readString(call.input, "content"),
        );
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
