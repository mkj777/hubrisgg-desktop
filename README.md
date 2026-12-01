# hubris.gg

The desktop app of [hubris.gg](https://hubris.gg), for Windows. It has two views,
switched by the tabs in its top bar:

- **Website** shows hubris.gg itself, loaded live. A change to the website
  appears in the app without a new release.
- **Vault** is a local vault for League of Legends accounts with their level,
  profile icon and rank from hubris.gg. It sits to the right of the website's
  sidebar, which stays visible. Clicking a sidebar entry that opens a hubris.gg page switches back
  to the website. Ctrl+S folds the website sidebar from either tab, and Alt+Left,
  Alt+Right and F5 also work from the vault.

The top bar also has Back, Forward and Reload for the website (Alt+Left,
Alt+Right, F5 and Ctrl+R work too) and the settings menu with **Check for
updates**. Ctrl+1, Ctrl+2 and Ctrl+3 open Search, Multisearch and Top Players
on the website from either tab.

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

Copied passwords are removed from the clipboard after 30 seconds or when the app
closes, unless something else was copied meanwhile. The Windows clipboard history
(Win+V), if turned on, keeps its own copy.

## How the window is built

One window with three views: the website (own session, `persist:hubris`), the
vault (the app's own page) and the top bar (the app's own page, always on top).
Electron main owns the state (tab, Back/Forward, loading, failed) and pushes it
to the top bar. A small script in the website reports the width of its sidebar,
so the vault can sit next to it. While a menu is open or the error screen shows,
the top bar covers the whole window (see-through), so nothing is clipped.

### Security model

- The website runs sandboxed with context isolation and no Node. Its preload
  exposes **nothing** to the page: no `window.vault`, no IPC. It only sends the
  sidebar width and sidebar clicks to the app, and only on `https://hubris.gg`.
- Every IPC channel checks who is asking: vault channels only answer the vault
  view showing the app's own `index.html`, top bar channels only the top bar
  showing `shell.html`, website channels only the website's top frame on
  `https://hubris.gg` and only with validated values.
- The website's main frame can only stay on `https://hubris.gg` (checked on
  navigation and redirect). Any other `https` link opens in the system browser;
  everything else (`http`, `file`, custom schemes) is dropped. Pop-ups are never
  created. A link from the vault to hubris.gg opens in the website view.
- No web permission is granted (camera, location, notifications, ...), except
  the copy buttons of hubris.gg, which may write text to the clipboard. The
  website cannot read the clipboard.
- The vault and its passwords never reach the website: they are in different
  views with different sessions and no connection between them.

### Offline

The vault works without a network. If hubris.gg cannot be loaded, the Website tab
shows an error with **Try again**; the vault tab stays usable and then covers the
whole window width, because there is no website sidebar. Player data updates in
the vault need the network, as before.

## Updates

The installed app looks for a new GitHub release at every start. A found update
is downloaded in the background without a message and installed when the app
closes. **Check for updates** in the settings menu does the same at once and
restarts the app when the download is done. The vault file is not part of the
installation, so updates leave it in place. Development builds do not update.

The installer is not code signed: whoever can publish a release in this
repository can run code on every PC that has the app installed.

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

The folder keeps the name of the old product ("hubris.gg Vault") on purpose: the app is called hubris.gg now, but sets this folder itself so the vault stays where it was. Development and the installed app use the same folder.

## hubris.gg

The app uses the public API at `api.hubris.gg` as it is. It needs no API key;
the Riot key stays on the server.

- Only region and Riot ID (or PUUID) are sent to hubris.gg. Username, password, email, notes
  and skins are never sent.
- **Updating an account makes it public on hubris.gg:** the profile is stored,
  shows up in the search and, when ranked, in the sitemap and is submitted to
  search engines.
- Data is loaded with **Update** and **Update all**, and once right after adding
  an account with a Riot ID or changing its Riot ID or region. A change drops the
  old player data. One account is loaded at a time. If such a load fails, for
  example because the Riot ID does not exist, a notice pops up and the account
  stays saved.
- **Update all** skips a banned account once it has player data; its own
  **Update** button still refreshes it.
- hubris.gg keeps no rank history. When a rank disappears, the vault keeps the
  last seen one. Before the first update it also reads the rank hubris.gg
  already has stored.
- A username that is already in the vault cannot be added again, in any region
  and regardless of upper and lower case.
- The list is grouped by region, in the order of the region dropdown, with all
  banned accounts in one group at the bottom. Sorting happens inside the groups.
- PBE accounts (`PBE1`) can be stored, but have no player data: hubris.gg
  rejects the region and op.gg has no PBE pages. Nothing is sent for them.
- The list is sorted by rank at first; rank, level, name and the time an account
  was added (newest first) can each be turned around. Rank means Solo/Duo, and
  past ranks count like current ones. Accounts without the sorted value stay last
  in both directions.

## Last season from op.gg

Without a current Solo/Duo rank, **Update** also reads the account's public
op.gg page (only region and Riot ID are in the request). Neither hubris.gg nor
Riot's API has past season ranks.

- Shown is the newest past season with a rank, with its season label: the rank
  from op.gg's season table, and the peak below it.
- It comes before the last seen rank. If op.gg has nothing, the last seen rank
  is shown.
- If op.gg does not know the Riot ID (for example right after a rename), an
  earlier result is kept.
- This is scraping. It breaks when op.gg changes its page; the update still
  works then and the app shows "Last season unavailable".

## Other data

The skin list comes from Riot's Data Dragon (`championFull.json`, without
chromas). The skin art is loaded through the hubris.gg asset proxy.

## Release

1. Raise `version` in `package.json` and merge to `main`.
2. `git tag v<version> && git push origin v<version>`

CI runs lint, typecheck, tests and build, builds the installer, checks that the
packaged app starts and attaches the installer, its block map and `latest.yml`
to a GitHub release. Installed apps update from the latest release. The installer
is not code signed, so Windows SmartScreen warns on first start.

Rollback: publish a fixed version with a higher number. To go back by hand,
delete the broken release first (or the app updates again), then install the
earlier setup. The vault file stays.

To enforce the checks, protect `main` on GitHub and require `checks` and
`installer`.
