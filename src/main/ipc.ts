import { dialog, ipcMain } from "electron";
import path from "node:path";
import {
  assertValidRepo,
  getDiffForCommits,
  getRepoSnapshot
} from "./gitService";
import { addRepoToWorkspace, readWorkspaceState, setLastSelectedRepo } from "./workspaceStore";
import type { DiffRequest, RepoSelection, WorkspaceState } from "../shared/types";

export function registerIpcHandlers(): void {
  ipcMain.handle("workspace:get", async (): Promise<WorkspaceState> => {
    return readWorkspaceState();
  });

  ipcMain.handle("repo:pick", async (): Promise<RepoSelection | null> => {
    const result = await dialog.showOpenDialog({
      title: "Select a local Git repository",
      properties: ["openDirectory"]
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    const repoPath = result.filePaths[0];
    await assertValidRepo(repoPath);

    const selection = {
      path: repoPath,
      name: path.basename(repoPath)
    };

    await addRepoToWorkspace(selection);
    return selection;
  });

  ipcMain.handle("repo:snapshot", async (_event, repoPath: string) => {
    return getRepoSnapshot(repoPath);
  });

  ipcMain.handle("repo:diff", async (_event, request: DiffRequest) => {
    return getDiffForCommits(request.repoPath, request.commitShas);
  });

  ipcMain.handle("repo:set-last-selected", async (_event, repoPath: string | null) => {
    return setLastSelectedRepo(repoPath);
  });
}
