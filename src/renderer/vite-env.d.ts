/// <reference types="vite/client" />

import type {
  DiffRequest,
  RepoSelection,
  RepoSnapshot,
  WorkspaceState
} from "../shared/types";

declare global {
  interface Window {
    gitUi: {
      getWorkspace: () => Promise<WorkspaceState>;
      pickRepo: () => Promise<RepoSelection | null>;
      getSnapshot: (repoPath: string) => Promise<RepoSnapshot>;
      getDiff: (request: DiffRequest) => Promise<string>;
      setLastSelectedRepo: (repoPath: string | null) => Promise<WorkspaceState>;
    };
  }
}
