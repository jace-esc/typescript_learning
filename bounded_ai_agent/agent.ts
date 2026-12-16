import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type Part,
} from "@google/genai";
import {
  checkGithubHealth,
  readManifest,
  toolDeclarations,
  type ToolResult,
} from "./verifyTools.ts";

const SYSTEM_PROMPT = `You are a dependency and repository health auditor.
- When asked to audit a local project, call read_manifest first.
- Use check_github_health with the exact 'owner/repo' slug to verify whether dependencies are actively maintained.
- If check_github_health returns no_results, retry once with the official owner/repo slug before answering.
- Ground every claim in tool outputs. Never invent maintenance stats.`;

// Retry transient API failures (503 overloaded, 429 rate limited) with exponential backoff
async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0],
  retries = 3
) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      const isTransient = status === 503 || status === 429;

      if (!isTransient || attempt === retries) throw err;

      const delayMs = 1000 * 2 ** attempt; // 1s, 2s, 4s
      console.warn(`[retry] HTTP ${status} — retrying in ${delayMs}ms...`);
      await Bun.sleep(delayMs);
    }
  }
  throw new Error("Unreachable");
}

// Tool dispatch
async function runTool(call: FunctionCall): Promise<ToolResult> {
  const args = (call.args ?? {}) as Record<string, unknown>;

  try {
    if (call.name === "read_manifest") {
      if (typeof args.filePath !== "string" || !args.filePath.trim()) {
        return { status: "error", message: "Missing required string: filePath" };
      }
      return await readManifest({ filePath: args.filePath });
    }

    if (call.name === "check_github_health") {
      if (typeof args.repo !== "string" || !args.repo.trim()) {
        return { status: "error", message: "Missing required string: repo" };
      }
      return await checkGithubHealth({ repo: args.repo });
    }

    return { status: "error", message: `Unknown tool: ${call.name ?? "undefined"}` };
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Tool execution failed.",
    };
  }
}

export interface AgentResult {
  answer: string;
  contextHistory: Content[];
}

// Agent loop with added max turns
export async function runAgent({
  ai,
  model,
  userPrompt,
  contextHistory = [],
  maxTurns = 6,
}: {
  ai: GoogleGenAI;
  model: string;
  userPrompt: string;
  contextHistory?: Content[];
  maxTurns?: number;
}): Promise<AgentResult> {
  const contents: Content[] = [
    ...contextHistory,
    { role: "user", parts: [{ text: userPrompt }] },
  ];

  for (let turn = 1; turn <= maxTurns; turn++) {
    const response = await generateWithRetry(ai, {
      model,
      contents,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        tools: [{ functionDeclarations: toolDeclarations }],
      },
    });

    // Preserve the full model turn: thought signatures + functionCall parts
    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) {
      contents.push(modelContent);
    }

    const calls = response.functionCalls ?? [];
    if (calls.length === 0) {
      return {
        answer: response.text ?? "",
        contextHistory: contents,
      };
    }

    console.log(
      `[turn ${turn}] calling:`,
      calls.map((c) => `${c.name}(${JSON.stringify(c.args)})`).join(", ")
    );

    // Execute batched tool calls concurrently and pair each with its id/name
    const responseParts: Part[] = await Promise.all(
      calls.map(async (call) => {
        const result = await runTool(call);
        return {
          functionResponse: {
            id: call.id,
            name: call.name ?? "unknown",
            response: result as Record<string, unknown>,
          },
        };
      })
    );

    contents.push({ role: "user", parts: responseParts });
  }

  // Max turns: disable tools and synthesize
  const final = await generateWithRetry(ai, {
    model,
    contents,
    config: {
      systemInstruction: `${SYSTEM_PROMPT}\n\nYou reached the maximum turn limit. Summarize only the facts you already verified from tool outputs and clearly state what you could not check.`,
      tools: [{ functionDeclarations: toolDeclarations }],
      toolConfig: {
        functionCallingConfig: { mode: FunctionCallingConfigMode.NONE },
      },
    },
  });

  const finalContent = final.candidates?.[0]?.content;
  if (finalContent) {
    contents.push(finalContent);
  }

  return {
    answer: final.text ?? "",
    contextHistory: contents,
  };
}