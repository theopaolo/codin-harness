# mini-harness

Mini harness ReAct avec Bun et OpenRouter.

Le but du projet est d'apprendre la forme minimale d'un agent outillé:

1. envoyer la mission et l'historique au modèle;
2. recevoir soit une réponse finale, soit un ou plusieurs appels outil;
3. exécuter les outils localement;
4. réinjecter les résultats dans l'historique;
5. recommencer jusqu'à réponse finale ou limite de tours.

## Lancer

```bash
bun install
bun run index.ts "Calcule 37*42 avec run_js"
bun run index.ts --debug "Lis README.md et résume le projet"
bun run index.ts --max-turns 5 "Lis README.md puis écris un document de synthèse"
```

La clé OpenRouter est lue depuis `OPEN_ROUTER_API` dans `.env.local` ou dans
l'environnement.

Le modèle par défaut est `qwen/qwen3-coder-next`. Tu peux le changer avec:

```bash
bun run index.ts --model "deepseek/deepseek-v4-pro" "ta mission"
```

## Fichiers

- `index.ts`: entrée CLI.
- `src/app/harness.ts`: boucle ReAct.
- `src/app/systemPrompt.ts`: règles données au modèle.
- `src/llm/openrouter.ts`: appel OpenRouter et normalisation des tool calls.
- `src/llm/types.ts`: types des messages et des tours.
- `src/tools/index.ts`: registre et dispatch des outils.
- `src/tools/readFile.ts`: lecture de fichiers texte sous le cwd.
- `src/tools/runJs.ts`: calculs et transformations avec `bun --print`.
- `src/tools/writeDocument.ts`: écriture de livrables Markdown dans `documents/`.
- `src/tools/memory.ts`: mémoire de travail dans `notes/memory.md`.

## Outils

### `read_file(path)`

Lit un fichier texte dans le répertoire courant. Le chemin doit rester sous le
cwd et ne pas viser un fichier caché.

### `run_js(code)`

Exécute un snippet JavaScript avec:

```ts
Bun.spawn(["bun", "--print", code]);
```

Ce n'est pas une sandbox de sécurité complète. Pour garder l'outil dans son rôle
de calculateur, il refuse les imports, le réseau, les accès fichier, `require`,
`eval`, `Function` et les variables d'environnement.

### `write_document(filename, content)`

Écrit un document Markdown final dans `documents/`. Le nom reçoit un timestamp
automatique pour éviter d'écraser un fichier existant.

Utilise cet outil pour les livrables destinés à l'utilisateur.

### `memory_read`, `memory_append`, `memory_rewrite`

Gèrent une mémoire de travail dans `notes/memory.md`.

La distinction importante:

- `memory_*`: notes internes de l'agent pendant l'enquête.
- `write_document`: document final lisible par l'utilisateur.

## Le coeur

La boucle dans `src/app/harness.ts` suit ce schéma:

```ts
for (let turnNumber = 1; turnNumber <= maxTurns; turnNumber++) {
  const turn = await callToolModel(messages, model);
  messages.push(turn.message);

  if (turn.stop_reason === "tool_use") {
    for (const toolUse of turn.tool_uses) {
      const result = await executeTool(toolUse);
      messages.push({
        role: "tool",
        tool_call_id: toolUse.id,
        content: result,
      });
    }
    continue;
  }

  if (turn.stop_reason === "end_turn") {
    return turn.message.content ?? "";
  }
}
```

OpenRouter renvoie une API compatible OpenAI. La harness normalise les sorties en
deux états principaux:

- `tool_use`: le modèle demande un ou plusieurs outils.
- `end_turn`: le modèle donne sa réponse finale.

## Exemple mental

Mission:

```text
Calcule 37*42 avec run_js.
```

Tour 1:

```text
messages = [system, user]
LLM -> tool_use run_js({ code: "37 * 42" })
```

La harness exécute le code:

```text
outil -> "1554"
```

Puis elle réinjecte le résultat:

```text
messages = [system, user, assistant(tool_call), tool("1554")]
```

Tour 2:

```text
LLM -> end_turn "37 * 42 = 1554"
```

Le modèle ne fait pas le calcul de confiance. Il décide qu'un calcul est
nécessaire, puis l'outil le fait de manière déterministe.

## Vérifier

```bash
bun run typecheck
bun run test
```
