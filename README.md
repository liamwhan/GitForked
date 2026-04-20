# GitForked

Electron + React + Tailwind + Vite desktop Git client.

## First-pass features

- Add a local Git repository from disk
- View branch list
- View commit history
- Click one commit to inspect its diff
- Ctrl/Cmd+Click multiple commits to view a combined diff
- Basic syntax highlighting in diffs for C++, C#, JavaScript, SQL, and XML
- Persisted `workspace.json` with added repos and last selected repo for startup autoload

## Development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run dist
```

## Release automation

Automated cross-platform releases run from `.github/workflows/release.yml` when pushing a tag matching `v*`.

## Workspace persistence

`workspace.json` is stored in Electron's user data directory (`app.getPath("userData")`), which maps to a platform-safe per-user location:

- Windows: `%APPDATA%/<AppName>/`
- macOS: `~/Library/Application Support/<AppName>/`
- Linux: `~/.config/<AppName>/`
