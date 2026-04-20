import {
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";
import type {
  BranchInfo,
  CommitInfo,
  RepoSelection,
  RepoSnapshot,
  WorkspaceState
} from "../shared/types";
import DiffViewer from "./components/DiffViewer";

type DiffViewMode = "unified" | "split";

function sortBranches(branches: BranchInfo[]): BranchInfo[] {
  return [...branches].sort((a, b) => {
    if (a.current && !b.current) {
      return -1;
    }

    if (!a.current && b.current) {
      return 1;
    }

    return a.name.localeCompare(b.name);
  });
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

function getRangeSelection(
  commits: CommitInfo[],
  startSha: string,
  endSha: string
): string[] {
  const startIndex = commits.findIndex((commit) => commit.sha === startSha);
  const endIndex = commits.findIndex((commit) => commit.sha === endSha);
  if (startIndex === -1 || endIndex === -1) {
    return endSha ? [endSha] : [];
  }

  const from = Math.min(startIndex, endIndex);
  const to = Math.max(startIndex, endIndex);
  return commits.slice(from, to + 1).map((commit) => commit.sha);
}

export default function App(): JSX.Element {
  const [workspace, setWorkspace] = useState<WorkspaceState>({
    repos: [],
    lastSelectedRepoPath: null
  });
  const [repo, setRepo] = useState<RepoSelection | null>(null);
  const [snapshot, setSnapshot] = useState<RepoSnapshot | null>(null);
  const [selectedShas, setSelectedShas] = useState<string[]>([]);
  const [selectionAnchorSha, setSelectionAnchorSha] = useState<string | null>(null);
  const [focusedCommitSha, setFocusedCommitSha] = useState<string | null>(null);
  const [commitFilter, setCommitFilter] = useState("");
  const [diffMode, setDiffMode] = useState<DiffViewMode>("unified");
  const [diff, setDiff] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const branches = useMemo(
    () => (snapshot ? sortBranches(snapshot.branches) : []),
    [snapshot]
  );
  const filteredCommits = useMemo(() => {
    if (!snapshot) {
      return [];
    }

    const query = commitFilter.trim().toLowerCase();
    if (!query) {
      return snapshot.commits;
    }

    return snapshot.commits.filter((commit) =>
      [commit.subject, commit.author, commit.sha, commit.shortSha]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [snapshot, commitFilter]);

  const loadRepository = useCallback(
    async (selection: RepoSelection, persistSelection: boolean) => {
      setBusy(true);
      setError(null);
      try {
        const nextSnapshot = await window.gitUi.getSnapshot(selection.path);
        setRepo(selection);
        setSnapshot(nextSnapshot);
        setSelectedShas([]);
        setSelectionAnchorSha(null);
        setFocusedCommitSha(nextSnapshot.commits[0]?.sha ?? null);
        setCommitFilter("");
        setDiff("");

        if (persistSelection) {
          const nextWorkspace = await window.gitUi.setLastSelectedRepo(selection.path);
          setWorkspace(nextWorkspace);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not open repository.");
      } finally {
        setBusy(false);
      }
    },
    []
  );

  const openRepository = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      const selection = await window.gitUi.pickRepo();
      if (!selection) {
        return;
      }

      const nextWorkspace = await window.gitUi.getWorkspace();
      setWorkspace(nextWorkspace);
      await loadRepository(selection, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open repository.");
    } finally {
      setBusy(false);
    }
  }, [loadRepository]);

  useEffect(() => {
    const initializeWorkspace = async () => {
      setBusy(true);
      try {
        const initialWorkspace = await window.gitUi.getWorkspace();
        setWorkspace(initialWorkspace);

        if (!initialWorkspace.lastSelectedRepoPath) {
          return;
        }

        const lastRepo = initialWorkspace.repos.find(
          (entry) => entry.path === initialWorkspace.lastSelectedRepoPath
        );

        if (!lastRepo) {
          const nextWorkspace = await window.gitUi.setLastSelectedRepo(null);
          setWorkspace(nextWorkspace);
          return;
        }

        await loadRepository(lastRepo, false);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load workspace.");
      } finally {
        setBusy(false);
      }
    };

    void initializeWorkspace();
  }, [loadRepository]);

  useEffect(() => {
    if (!repo || selectedShas.length === 0) {
      setDiff("");
      return;
    }

    const requestDiff = async () => {
      try {
        const value = await window.gitUi.getDiff({
          repoPath: repo.path,
          commitShas: selectedShas
        });
        setDiff(value);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load diff.");
      }
    };

    void requestDiff();
  }, [repo, selectedShas]);

  useEffect(() => {
    if (filteredCommits.length === 0) {
      setFocusedCommitSha(null);
      return;
    }

    if (!focusedCommitSha || !filteredCommits.some((commit) => commit.sha === focusedCommitSha)) {
      const selectedVisible = selectedShas.find((sha) =>
        filteredCommits.some((commit) => commit.sha === sha)
      );
      setFocusedCommitSha(selectedVisible ?? filteredCommits[0].sha);
    }
  }, [filteredCommits, focusedCommitSha, selectedShas]);

  useEffect(() => {
    if (!focusedCommitSha) {
      return;
    }

    const row = document.querySelector<HTMLElement>(`[data-commit-sha="${focusedCommitSha}"]`);
    row?.scrollIntoView({ block: "nearest" });
  }, [focusedCommitSha]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (filteredCommits.length === 0) {
        return;
      }

      if (event.key !== "j" && event.key !== "k" && event.key !== "Enter") {
        return;
      }

      event.preventDefault();

      const currentIndex = focusedCommitSha
        ? filteredCommits.findIndex((commit) => commit.sha === focusedCommitSha)
        : 0;
      const normalizedIndex = currentIndex === -1 ? 0 : currentIndex;

      if (event.key === "j" || event.key === "k") {
        const delta = event.key === "j" ? 1 : -1;
        const nextIndex = Math.min(
          filteredCommits.length - 1,
          Math.max(0, normalizedIndex + delta)
        );
        const nextCommit = filteredCommits[nextIndex];
        setFocusedCommitSha(nextCommit.sha);

        if (event.shiftKey) {
          const anchor = selectionAnchorSha ?? focusedCommitSha ?? nextCommit.sha;
          setSelectionAnchorSha(anchor);
          setSelectedShas(getRangeSelection(filteredCommits, anchor, nextCommit.sha));
        }
        return;
      }

      const activeCommit = filteredCommits[normalizedIndex];
      if (event.shiftKey) {
        const anchor = selectionAnchorSha ?? activeCommit.sha;
        setSelectionAnchorSha(anchor);
        setSelectedShas(getRangeSelection(filteredCommits, anchor, activeCommit.sha));
      } else {
        setSelectionAnchorSha(activeCommit.sha);
        setSelectedShas([activeCommit.sha]);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filteredCommits, focusedCommitSha, selectionAnchorSha]);

  const handleCommitClick = (event: MouseEvent, commit: CommitInfo): void => {
    setFocusedCommitSha(commit.sha);

    if (event.shiftKey) {
      const anchor = selectionAnchorSha ?? focusedCommitSha ?? commit.sha;
      setSelectionAnchorSha(anchor);
      setSelectedShas(getRangeSelection(filteredCommits, anchor, commit.sha));
      return;
    }

    if (event.ctrlKey || event.metaKey) {
      setSelectedShas((current) => {
        if (current.includes(commit.sha)) {
          return current.filter((sha) => sha !== commit.sha);
        }

        return [...current, commit.sha];
      });
      setSelectionAnchorSha(commit.sha);
      return;
    }

    setSelectionAnchorSha(commit.sha);
    setSelectedShas([commit.sha]);
  };

  return (
    <div className="flex h-screen bg-slate-900 text-slate-100">
      <aside className="flex w-72 flex-col border-r border-slate-800">
        <div className="border-b border-slate-800 p-3">
          <button
            type="button"
            onClick={() => void openRepository()}
            className="w-full rounded bg-blue-600 px-3 py-2 text-sm font-medium hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={busy}
          >
            {busy ? "Opening..." : "Add Local Repository"}
          </button>
          {repo && <p className="mt-2 truncate text-xs text-slate-400">{repo.path}</p>}
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Repositories
          </h2>
          <ul className="mb-4 space-y-1 text-sm">
            {workspace.repos.map((savedRepo) => {
              const active = repo?.path === savedRepo.path;
              return (
                <li key={savedRepo.path}>
                  <button
                    type="button"
                    onClick={() => void loadRepository(savedRepo, true)}
                    className={`w-full truncate rounded px-2 py-1 text-left ${
                      active ? "bg-slate-700 text-white" : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    {savedRepo.name}
                  </button>
                </li>
              );
            })}
            {workspace.repos.length === 0 && (
              <li className="text-xs text-slate-500">
                Added repositories are stored in workspace.json.
              </li>
            )}
          </ul>

          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Branches
          </h2>
          <ul className="space-y-1 text-sm">
            {branches.map((branch) => (
              <li
                key={branch.name}
                className={`rounded px-2 py-1 ${
                  branch.current ? "bg-slate-700 text-white" : "text-slate-300"
                }`}
              >
                {branch.current ? "● " : ""}
                {branch.name}
              </li>
            ))}
            {branches.length === 0 && (
              <li className="text-xs text-slate-500">Open a repository to list branches.</li>
            )}
          </ul>
        </div>
      </aside>

      <section className="flex w-[36rem] flex-col border-r border-slate-800">
        <header className="border-b border-slate-800 px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Commits
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Ctrl/Cmd toggles commits. Shift selects ranges. Use j/k to move and Enter to open.
          </p>
          <input
            type="text"
            value={commitFilter}
            onChange={(event) => setCommitFilter(event.target.value)}
            placeholder="Filter by message, author, or SHA"
            className="mt-3 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </header>
        <div className="min-h-0 flex-1 overflow-auto">
          <ul className="divide-y divide-slate-800">
            {filteredCommits.map((commit) => {
              const selected = selectedShas.includes(commit.sha);
              const focused = focusedCommitSha === commit.sha;
              return (
                <li key={commit.sha}>
                  <button
                    type="button"
                    data-commit-sha={commit.sha}
                    className={`w-full px-4 py-3 text-left transition ${
                      selected
                        ? "bg-slate-700"
                        : focused
                          ? "bg-slate-800"
                          : "hover:bg-slate-800"
                    }`}
                    onClick={(event) => handleCommitClick(event, commit)}
                  >
                    <p className="truncate text-sm font-medium">{commit.subject}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {commit.shortSha} · {commit.author} · {formatDate(commit.date)}
                    </p>
                  </button>
                </li>
              );
            })}
            {snapshot && filteredCommits.length === 0 && (
              <li className="px-4 py-6 text-sm text-slate-500">
                No commits match that filter.
              </li>
            )}
            {!snapshot && (
              <li className="px-4 py-6 text-sm text-slate-500">
                Open a repository to see commit history.
              </li>
            )}
          </ul>
        </div>
      </section>

      <main className="min-w-0 flex-1">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Diff
          </h2>
          <div className="inline-flex rounded border border-slate-700 text-xs">
            <button
              type="button"
              onClick={() => setDiffMode("unified")}
              className={`px-2 py-1 ${
                diffMode === "unified"
                  ? "bg-slate-700 text-white"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              Unified
            </button>
            <button
              type="button"
              onClick={() => setDiffMode("split")}
              className={`border-l border-slate-700 px-2 py-1 ${
                diffMode === "split"
                  ? "bg-slate-700 text-white"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              Side-by-side
            </button>
          </div>
        </div>
        {error && (
          <div className="border-b border-red-900 bg-red-950 px-4 py-2 text-sm text-red-200">
            {error}
          </div>
        )}
        <DiffViewer diff={diff} mode={diffMode} />
      </main>
    </div>
  );
}
