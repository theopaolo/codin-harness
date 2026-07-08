const mission = process.argv.slice(2).join(" ") ||
  "Explique en une phrase ce qu'est un agent.";

const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${Bun.env.OPEN_ROUTER_API}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "qwen/qwen3-coder-next",
    messages: [
      { role: "system", content: "Tu réponds en une ou deux phrases." },
      { role: "user", content: mission },
    ],
  }),
});

const data = (await response.json()) as {
  choices: { message: { content: string } }[];
};
console.log(data.choices[0]!.message.content);
