import { readFile } from "node:fs/promises";
import path from "node:path";
import { Type, type FunctionDeclaration } from "@google/genai";

export type ToolResult<T = unknown> =
  | { status: "ok"; data: T }
  | { status: "no_results"; message: string }
  | { status: "error"; message: string };

// 1. Schemas sent to Gemini
export const toolDeclarations: FunctionDeclaration[] = [
  {
    name: "read_manifest",
    description:
      "Read a local package.json or Cargo.toml file and return its dependency names and versions. Use this first when the user asks to audit a local project.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        filePath: {
          type: Type.STRING,
          description:
            "Relative path to package.json or Cargo.toml inside the current working directory (e.g. 'package.json').",
        },
      },
      required: ["filePath"],
    },
  },
  {
    name: "check_github_health",
    description:
      "Fetch live repository maintenance metrics from the GitHub API. Use this to verify whether an open-source dependency or repository is actively maintained.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        repo: {
          type: Type.STRING,
          description:
            "Exact GitHub 'owner/repo' slug only (e.g. 'expressjs/express'). Never pass a full URL or extra words.",
        },
      },
      required: ["repo"],
    },
  },
];

// 2. Local implementation: read_manifest
export async function readManifest({
  filePath,
}: {
  filePath: string;
}): Promise<ToolResult<{ file: string; dependencies: Record<string, string> }>> {
  const cwd = process.cwd();
  const resolved = path.resolve(cwd, filePath);

  if (!resolved.startsWith(cwd)) {
    return {
      status: "error",
      message: "Access denied: path must stay inside the current working directory.",
    };
  }

  try {
    const raw = await readFile(resolved, "utf8");

    if (filePath.endsWith("package.json")) {
      const pkg = JSON.parse(raw) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const dependencies = {
        ...pkg.dependencies,
        ...pkg.devDependencies,
      };
      return { status: "ok", data: { file: filePath, dependencies } };
    }

    if (filePath.endsWith("Cargo.toml")) {
      const dependencies: Record<string, string> = {};
      const depSection = raw.split(/\[dependencies\]/)[1]?.split(/\n\[/)[0] ?? "";
      for (const line of depSection.split("\n")) {
        const match = line.trim().match(/^([a-zA-Z0-9_-]+)\s*=\s*(.+)$/);
        if (match?.[1] && match[2]) {
            dependencies[match[1]] = match[2].trim();
        }
      }
      return { status: "ok", data: { file: filePath, dependencies } };
    }

    return {
      status: "error",
      message: "Unsupported file. Only package.json and Cargo.toml are supported.",
    };
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Failed to read manifest.",
    };
  }
}

// 3. Local implementation: check_github_health
export async function checkGithubHealth({
  repo,
}: {
  repo: string;
}): Promise<
  ToolResult<{
    repo: string;
    archived: boolean;
    pushed_at: string;
    open_issues_count: number;
    stargazers_count: number;
    license: string | null;
  }>
> {
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo)) {
    return {
      status: "error",
      message: "Invalid repo format. Pass 'owner/repo' (e.g. 'oven-sh/bun').",
    };
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}`, {
      headers: {
        Accept: "application/vnd.github+json",
        ...(process.env.GITHUB_TOKEN
          ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
          : {}),
      },
    });

    if (res.status === 404) {
      return {
        status: "no_results",
        message: `Repository '${repo}' was not found on GitHub. Retry once with the official owner/repo slug before answering.`,
      };
    }

    if (!res.ok) {
      return {
        status: "error",
        message: `GitHub API returned HTTP ${res.status}.`,
      };
    }

    const data = (await res.json()) as {
      full_name: string;
      archived: boolean;
      pushed_at: string;
      open_issues_count: number;
      stargazers_count: number;
      license: { spdx_id: string } | null;
    };

    return {
      status: "ok",
      data: {
        repo: data.full_name,
        archived: data.archived,
        pushed_at: data.pushed_at,
        open_issues_count: data.open_issues_count,
        stargazers_count: data.stargazers_count,
        license: data.license?.spdx_id ?? null,
      },
    };
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "GitHub request failed.",
    };
  }
}
