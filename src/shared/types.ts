export interface RepoSelection {
  path: string;
  name: string;
}

export interface WorkspaceState {
  repos: RepoSelection[];
  lastSelectedRepoPath: string | null;
}

export interface BranchInfo {
  name: string;
  current: boolean;
  remote?: string;
}

export interface CommitInfo {
  sha: string;
  shortSha: string;
  author: string;
  subject: string;
  date: string;
}

export interface RepoSnapshot {
  repoPath: string;
  branches: BranchInfo[];
  commits: CommitInfo[];
}

export interface DiffRequest {
  repoPath: string;
  commitShas: string[];
}
