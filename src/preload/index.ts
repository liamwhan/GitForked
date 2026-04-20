import { contextBridge, ipcRenderer } from "electron";
import type {
  DiffRequest,
  RepoSelection,
  RepoSnapshot,
  WorkspaceState
} from "../shared/types";

const gitApi = {
  getWorkspace: (): Promise<WorkspaceState> => ipcRenderer.invoke("workspace:get"),
  pickRepo: (): Promise<RepoSelection | null> => ipcRenderer.invoke("repo:pick"),
  getSnapshot: (repoPath: string): Promise<RepoSnapshot> =>
    ipcRenderer.invoke("repo:snapshot", repoPath),
  getDiff: (request: DiffRequest): Promise<string> =>
    ipcRenderer.invoke("repo:diff", request),
  setLastSelectedRepo: (repoPath: string | null): Promise<WorkspaceState> =>
    ipcRenderer.invoke("repo:set-last-selected", repoPath)
};

contextBridge.exposeInMainWorld("gitUi", gitApi);

export type GitApi = typeof gitApi;
