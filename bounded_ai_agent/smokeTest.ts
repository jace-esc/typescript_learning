import { GoogleGenAI } from "@google/genai";

const model = process.env.AI_MODEL ?? "gemini-4-hydrogen";
const ai = new GoogleGenAI({});

// 1. Test Gemini API
const aiRes = await ai.models.generateContent({
  model,
  contents: "Reply with the single word: OK",
});
console.log("Gemini:", aiRes.text?.trim());

// 2. Test GitHub API
const ghRes = await fetch("https://api.github.com/repos/nodejs/node", {
  headers: {
    Accept: "application/vnd.github+json",
    ...(process.env.GITHUB_TOKEN
      ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
      : {}),
  },
});
const ghData = await ghRes.json() as { full_name?:string };
console.log(
  "GitHub:",
  ghRes.status,
  ghData.full_name,
  `| remaining: ${ghRes.headers.get("x-ratelimit-remaining")}`
);
