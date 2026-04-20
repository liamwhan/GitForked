import simpleGit, { type SimpleGit } from "simple-git";
import {
  type BranchInfo,
  type CommitInfo,
  type RepoSnapshot
} from "../shared/types";

const LOG_SEPARATOR = "\u001f";
const MAX_COMMITS = 300;

function createGit(repoPath: string): SimpleGit {
  return simpleGit({
    baseDir: repoPath,
    binary: "git",
    maxConcurrentProcesses: 4
  });
}

export async function assertValidRepo(repoPath: string): Promise<void> {
  const git = createGit(repoPath);
  const isRepo = await git.checkIsRepo();
  if (!isRepo) {
    throw new Error("Selected folder is not a Git repository.");
  }
}

export async function getRepoSnapshot(repoPath: string): Promise<RepoSnapshot> {
  const git = createGit(repoPath);
  await assertValidRepo(repoPath);

  const branchSummary = await git.branch(["-a"]);
  const branches: BranchInfo[] = branchSummary.all.map((name) => {
    const isCurrent = name === branchSummary.current;
    const remoteName = name.startsWith("remotes/") ? name : undefined;
    return {
      name,
      current: isCurrent,
      remote: remoteName
    };
  });

  const pretty = ["%H", "%h", "%an", "%ad", "%s"].join(LOG_SEPARATOR);
  const rawLog = await git.raw([
    "log",
    `--max-count=${MAX_COMMITS}`,
    "--date=iso-strict",
    `--pretty=format:${pretty}`
  ]);

  const commits: CommitInfo[] = rawLog
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [sha, shortSha, author, date, subject] = line.split(LOG_SEPARATOR);
      return {
        sha,
        shortSha,
        author,
        date,
        subject
      };
    });

  return {
    repoPath,
    branches,
    commits
  };
}

export async function getDiffForCommits(
  repoPath: string,
  commitShas: string[]
): Promise<string> {
  if (commitShas.length === 0) {
    return "";
  }

  const git = createGit(repoPath);
  await assertValidRepo(repoPath);

  const orderedUniqueShas = Array.from(new Set(commitShas));
  const args = ["show", "--patch", "--format=fuller", ...orderedUniqueShas];
  return git.raw(args);
}
