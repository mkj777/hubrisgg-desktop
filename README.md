# hubris.gg Vault

A Windows desktop app that stores League of Legends accounts and shows their
level, profile icon and rank from [hubris.gg](https://hubris.gg).

## Develop

Needs Node 24 and pnpm.

```sh
pnpm install
pnpm dev        # run with hot reload
pnpm lint
pnpm typecheck
pnpm test
pnpm dist       # Windows installer in dist/
```

## Where the data lives

All accounts are in one JSON file, encrypted with Electron `safeStorage`:
`%APPDATA%\hubris.gg Vault\vault.bin`. The previous version is `vault.bin.bak`.

- There is no master password yet.
- The encryption is bound to your Windows user. A copy of the file does **not**
  work as a backup for another PC or a reinstalled Windows.
- Programs running under your Windows user can decrypt the file.
- The key is stored next to the vault in `Local State`, protected by Windows.
  Keep both files together.
- A vault file that cannot be opened is never overwritten.
- If `vault.bin` is missing but a `.bak` or `.tmp` copy exists, the app does not
  start empty. Rename the copy to `vault.bin` to restore it.

Development and the installed app use the same folder.

## hubris.gg

The app uses the public API at `api.hubris.gg` as it is. It needs no API key;
the Riot key stays on the server.

- Only region and Riot ID (or PUUID) are sent. Username, password, email, notes
  and skins are never sent.
- **Updating an account makes it public on hubris.gg:** the profile is stored,
  shows up in the search and, when ranked, in the sitemap and is submitted to
  search engines.
- Data is loaded only with **Update** and **Update all**, one account at a time.
- hubris.gg keeps no rank history. When a rank disappears, the vault keeps the
  last seen one. Before the first update it also reads the rank hubris.gg
  already has stored.
- Sorting by rank uses Solo/Duo. A last seen rank counts with its value;
  unranked accounts come last.

The skin list comes from Riot's Data Dragon (`championFull.json`, without
chromas). The skin art is loaded through the hubris.gg asset proxy.

## Release

1. Raise `version` in `package.json` and merge to `main`.
2. `git tag v<version> && git push origin v<version>`

CI runs lint, typecheck, tests and build, builds the installer, checks that the
packaged app starts and attaches the installer to a GitHub release. The
installer is not code signed, so Windows SmartScreen warns on first start.

Rollback: install the setup from an earlier release. The vault file stays.

To enforce the checks, protect `main` on GitHub and require `checks` and
`installer`.
