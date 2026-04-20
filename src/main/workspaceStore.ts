import { app } from "electron";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { RepoSelection, WorkspaceState } from "../shared/types";

const WORKSPACE_FILE_NAME = "workspace.json";

function getWorkspaceFilePath(): string {
  return path.join(app.getPath("userData"), WORKSPACE_FILE_NAME);
}

function getDefaultState(): WorkspaceState {
  return {
    repos: [],
    lastSelectedRepoPath: null
  };
}

function normalizeState(state: unknown): WorkspaceState {
  if (!state || typeof state !== "object") {
    return getDefaultState();
  }

  const untyped = state as {
    repos?: RepoSelection[];
    lastSelectedRepoPath?: string | null;
  };
  const reposValue = Array.isArray(untyped.repos) ? untyped.repos : [];

  const dedupedRepos = new Map<string, RepoSelection>();
  for (const repo of reposValue) {
    if (!repo || typeof repo.path !== "string" || typeof repo.name !== "string") {
      continue;
    }

    dedupedRepos.set(repo.path, repo);
  }

  const repos = [...dedupedRepos.values()];
  const lastSelectedRepoPath =
    typeof untyped.lastSelectedRepoPath === "string" &&
    repos.some((repo) => repo.path === untyped.lastSelectedRepoPath)
      ? untyped.lastSelectedRepoPath
      : null;

  return {
    repos,
    lastSelectedRepoPath
  };
}

export async function readWorkspaceState(): Promise<WorkspaceState> {
  const filePath = getWorkspaceFilePath();
  try {
    const content = await readFile(filePath, "utf-8");
    const parsed = JSON.parse(content) as WorkspaceState;
    return normalizeState(parsed);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return getDefaultState();
    }

    throw error;
  }
}

async function writeWorkspaceState(state: WorkspaceState): Promise<WorkspaceState> {
  const normalized = normalizeState(state);
  const filePath = getWorkspaceFilePath();
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(normalized, null, 2)}\n`, "utf-8");
  return normalized;
}

export async function addRepoToWorkspace(repo: RepoSelection): Promise<WorkspaceState> {
  const current = await readWorkspaceState();
  const nextRepos = current.repos.filter((entry) => entry.path !== repo.path);
  nextRepos.push(repo);

  return writeWorkspaceState({
    repos: nextRepos,
    lastSelectedRepoPath: repo.path
  });
}

export async function setLastSelectedRepo(
  repoPath: string | null
): Promise<WorkspaceState> {
  const current = await readWorkspaceState();
  return writeWorkspaceState({
    ...current,
    lastSelectedRepoPath: repoPath
  });
}
