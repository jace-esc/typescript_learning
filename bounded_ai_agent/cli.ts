import { readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { GoogleGenAI, type Content } from "@google/genai";
import { runAgent } from "./agent.ts";

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

interface Session {
  id: string;
  updatedAt: string;
  chatHistory: ChatTurn[];
  contextHistory: Content[];
}

const SESSIONS_FILE = ".sessions.json";

async function loadSessions(): Promise<Record<string, Session>> {
  try {
    return JSON.parse(await readFile(SESSIONS_FILE, "utf8")) as Record<
      string,
      Session
    >;
  } catch {
    return {};
  }
}

async function saveSessions(sessions: Record<string, Session>): Promise<void> {
  await writeFile(SESSIONS_FILE, JSON.stringify(sessions, null, 2), "utf8");
}

// Parse optional: bun cli.ts --session <id>
const sessionFlagIdx = process.argv.indexOf("--session");
const requestedId =
  sessionFlagIdx !== -1 ? process.argv[sessionFlagIdx + 1] : undefined;

const sessions = await loadSessions();
const sessionId = requestedId ?? `s_${Date.now().toString(36)}`;
const session: Session = sessions[sessionId] ?? {
  id: sessionId,
  updatedAt: new Date().toISOString(),
  chatHistory: [],
  contextHistory: [],
};

const ai = new GoogleGenAI({});
const model = process.env.AI_MODEL ?? "gemini-3.5-flash-lite";
const rl = createInterface({ input, output });

console.log(`Session: ${session.id} (${session.chatHistory.length} prior messages)`);
console.log("Type a prompt, or 'exit' to quit.\n");

for (const msg of session.chatHistory) {
  console.log(`${msg.role === "user" ? "You" : "Agent"}: ${msg.text}\n`);
}

while (true) {
  const userPrompt = (await rl.question("You> ")).trim();
  if (!userPrompt) continue;
  if (userPrompt === "exit" || userPrompt === "quit") break;

  const { answer, contextHistory } = await runAgent({
    ai,
    model,
    userPrompt,
    contextHistory: session.contextHistory,
  });

  console.log(`\nAgent>\n${answer}\n`);

  session.chatHistory.push(
    { role: "user", text: userPrompt },
    { role: "assistant", text: answer }
  );
  session.contextHistory = contextHistory;
  session.updatedAt = new Date().toISOString();

  sessions[session.id] = session;
  await saveSessions(sessions);
}

rl.close();
console.log(`Saved session '${session.id}' to ${SESSIONS_FILE}.`);
