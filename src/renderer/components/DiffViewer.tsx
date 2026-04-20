import { useMemo } from "react";
import hljs from "highlight.js/lib/core";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import javascript from "highlight.js/lib/languages/javascript";
import sql from "highlight.js/lib/languages/sql";
import xml from "highlight.js/lib/languages/xml";

hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("csharp", csharp);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("xml", xml);

interface DiffViewerProps {
  diff: string;
  mode: "unified" | "split";
}

const FILE_REGEX = /^diff --git a\/(.+?) b\/(.+)$/;
const HUNK_REGEX = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
const SUPPORTED_LANGS = new Set(["cpp", "csharp", "javascript", "sql", "xml"]);
const XML_EXTENSIONS = [
  ".html",
  ".htm",
  ".cshtml",
  ".xml",
  ".xsd",
  ".xsl",
  ".xslt",
  ".svg",
  ".xaml",
  ".resx",
  ".csproj",
  ".vbproj",
  ".fsproj",
  ".props",
  ".targets",
  ".config",
  ".nuspec"
];
const XML_FILE_NAMES = new Set([
  "app.config",
  "web.config",
  "directory.build.props",
  "directory.build.targets"
]);

interface ParsedLine {
  key: string;
  className: string;
  html: string;
}

interface SplitRow {
  key: string;
  type: "meta" | "code";
  metaText?: string;
  oldNumber?: number;
  newNumber?: number;
  oldHtml?: string;
  newHtml?: string;
  oldClassName?: string;
  newClassName?: string;
}

interface DiffFile {
  key: string;
  displayPath: string;
  language: string | null;
  unifiedLines: ParsedLine[];
  splitRows: SplitRow[];
}

function getLanguageFromPath(path: string): string | null {
  const lowered = path.toLowerCase();
  const fileName = lowered.split("/").at(-1) ?? lowered;
  if (/\.(cpp|cxx|cc|c|h|hpp|hh|hxx)$/.test(lowered)) {
    return "cpp";
  }

  if (/\.(cs)$/.test(lowered)) {
    return "csharp";
  }

  if (/\.(js|jsx|mjs|cjs)$/.test(lowered)) {
    return "javascript";
  }

  if (/\.(sql)$/.test(lowered)) {
    return "sql";
  }

  if (
    XML_EXTENSIONS.some((extension) => lowered.endsWith(extension)) ||
    XML_FILE_NAMES.has(fileName)
  ) {
    return "xml";
  }

  return null;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function buildUnifiedLine(
  line: string,
  key: string,
  language: string | null
): ParsedLine {
  const prefix = line[0];
  const isPatchLine =
    (prefix === "+" || prefix === " " || prefix === "-") &&
    !line.startsWith("+++") &&
    !line.startsWith("---");

  const canHighlight =
    isPatchLine &&
    line.length > 1 &&
    language !== null &&
    SUPPORTED_LANGS.has(language);

  const lineContent = canHighlight
    ? hljs.highlight(line.slice(1), { language: language! }).value
    : escapeHtml(line.slice(1));

  const content =
    line.length > 0
      ? `<span class="diff-prefix">${escapeHtml(prefix)}</span><span class="diff-code">${lineContent}</span>`
      : " ";
  const className =
    isPatchLine && prefix === "+"
      ? "diff-line-add"
      : isPatchLine && prefix === "-"
        ? "diff-line-remove"
        : "diff-line";

  return { key, className, html: content };
}

function buildSplitRows(lines: string[], language: string | null, fileKey: string): SplitRow[] {
  const rows: SplitRow[] = [];
  let oldLineNumber = 0;
  let newLineNumber = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const key = `${fileKey}-split-${index}`;

    if (line.startsWith("@@")) {
      const match = line.match(HUNK_REGEX);
      if (match) {
        oldLineNumber = Number(match[1]);
        newLineNumber = Number(match[2]);
      }

      rows.push({
        key,
        type: "meta",
        metaText: line
      });
      continue;
    }

    if (line.startsWith("+") && !line.startsWith("+++")) {
      const highlighted = buildUnifiedLine(line, key, language);
      rows.push({
        key,
        type: "code",
        newNumber: newLineNumber,
        newHtml: highlighted.html,
        newClassName: "diff-split-cell-add"
      });
      newLineNumber += 1;
      continue;
    }

    if (line.startsWith("-") && !line.startsWith("---")) {
      const highlighted = buildUnifiedLine(line, key, language);
      rows.push({
        key,
        type: "code",
        oldNumber: oldLineNumber,
        oldHtml: highlighted.html,
        oldClassName: "diff-split-cell-remove"
      });
      oldLineNumber += 1;
      continue;
    }

    if (line.startsWith(" ")) {
      const contextHtml = buildUnifiedLine(line, key, language).html;
      rows.push({
        key,
        type: "code",
        oldNumber: oldLineNumber,
        newNumber: newLineNumber,
        oldHtml: contextHtml,
        newHtml: contextHtml,
        oldClassName: "diff-split-cell",
        newClassName: "diff-split-cell"
      });
      oldLineNumber += 1;
      newLineNumber += 1;
      continue;
    }

    rows.push({
      key,
      type: "meta",
      metaText: line
    });
  }

  return rows;
}

function parseDiff(diff: string): DiffFile[] {
  const lines = diff.split("\n");
  const parsed: DiffFile[] = [];

  let activePath = "Patch metadata";
  let activeLanguage: string | null = null;
  let activeFileKey = "metadata-0";
  let activeLines: string[] = [];
  let sectionCounter = 0;

  const flush = (): void => {
    if (activeLines.length === 0) {
      return;
    }

    const unifiedLines = activeLines.map((line, index) =>
      buildUnifiedLine(line, `${activeFileKey}-unified-${index}`, activeLanguage)
    );
    parsed.push({
      key: activeFileKey,
      displayPath: activePath,
      language: activeLanguage,
      unifiedLines,
      splitRows: buildSplitRows(activeLines, activeLanguage, activeFileKey)
    });
    activeLines = [];
  };

  for (const line of lines) {
    const match = line.match(FILE_REGEX);
    if (match) {
      flush();
      sectionCounter += 1;
      activePath = match[2];
      activeLanguage = getLanguageFromPath(activePath);
      activeFileKey = `file-${sectionCounter}`;
    }

    activeLines.push(line);
  }

  flush();
  return parsed;
}

export default function DiffViewer({ diff, mode }: DiffViewerProps) {
  const files = useMemo(() => parseDiff(diff), [diff]);

  if (files.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-slate-400">
        Select one or more commits to view their diff.
      </div>
    );
  }

  return (
    <div className="diff-view-root h-full overflow-auto bg-slate-950 p-4 text-xs leading-5 text-slate-100">
      <div className="diff-content">
        {files.map((file) => (
          <section key={file.key} className="mb-4 border border-slate-800">
            <header className="diff-file-header sticky top-0 border-b border-slate-700 bg-slate-900/95 px-3 py-1.5 text-[11px] font-semibold text-slate-200 backdrop-blur">
              {file.displayPath}
            </header>

            {mode === "unified" ? (
              <div>
                {file.unifiedLines.map((line) => (
                  <div
                    key={line.key}
                    className={line.className}
                    dangerouslySetInnerHTML={{ __html: line.html || " " }}
                  />
                ))}
              </div>
            ) : (
              <div className="diff-split-table">
                {file.splitRows.map((row) =>
                  row.type === "meta" ? (
                    <div key={row.key} className="diff-split-meta-row">
                      {row.metaText}
                    </div>
                  ) : (
                    <div key={row.key} className="diff-split-row">
                      <div className="diff-split-number">{row.oldNumber ?? ""}</div>
                      <div
                        className={row.oldClassName ?? "diff-split-cell"}
                        dangerouslySetInnerHTML={{ __html: row.oldHtml ?? " " }}
                      />
                      <div className="diff-split-number">{row.newNumber ?? ""}</div>
                      <div
                        className={row.newClassName ?? "diff-split-cell"}
                        dangerouslySetInnerHTML={{ __html: row.newHtml ?? " " }}
                      />
                    </div>
                  )
                )}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
