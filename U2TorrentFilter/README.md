# U2 Torrent Filter

English | [简体中文](README.zh-CN.md)

A Tampermonkey userscript that filters the torrent and offer lists on **U2** ([u2.dmhy.org](https://u2.dmhy.org)) by **uploader** and **keyword**.

U2's list pages (`torrents.php`, `offers.php`) never show who uploaded a torrent — you have to open each detail page to find out. This script resolves the uploader for every torrent on the page, caches the result in the browser's IndexedDB, and adds a filter bar on top of the list: pick an uploader, type a few keywords, choose one of eight modes, and the rows you don't want disappear.

## Features

- **Uploader resolution** — fetches the detail page of every torrent on the current page (25 requests per batch) and parses the uploader out of the info table.
- **Persistent cache** — uploader names are stored in IndexedDB keyed by detail-page URL, so a second visit costs no requests.
- **Uploader dropdown** — `ALL` plus every uploader found on the page, sorted alphabetically.
- **Keyword box** — comma-separated, accepts both `,` and `，`; matching is case-insensitive substring matching.
- **AND / OR logic** — a checkbox decides whether all keywords must match or any one of them.
- **Eight filter modes** — see the table below.
- **Remembered state** — uploader, keywords, mode and logic are saved and re-applied the next time the page loads.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/) (or a compatible userscript manager).
2. Open the install link and confirm:

   ```
   https://cdn.jsdelivr.net/gh/Adachi-Git/U2TorrentFilter/U2TorrentFilter.user.js
   ```

3. Log in to U2 and open [torrents.php](https://u2.dmhy.org/torrents.php) or [offers.php](https://u2.dmhy.org/offers.php).

The filter bar is appended to the torrent-name column header, with the mode selector, the uploader dropdown, the keyword box, the **Filter** button and the AND checkbox.

> The script relies on your U2 session: the uploader lookup fetches detail pages with your browser cookies.

## Filter modes

Mode names read as `<uploader action>,<keyword action>`. `Include` keeps matching rows, `Exclude` removes them, `Ignored` means keywords are not used.

| Mode | Label | Uploader selected | Keywords |
| --- | --- | --- | --- |
| 1 | `Include,Include` | Keep this uploader's torrents | must match |
| 7 | `Include,Exclude` | Keep this uploader's torrents | must **not** match |
| 2 | `Exclude,Exclude` | Remove this uploader's torrents | remove matching torrents too |
| 8 | `Exclude,Include` | Remove this uploader's torrents | keep only matching torrents |
| 3 | `Include,Ignored` | Keep only this uploader | ignored |
| 4 | `Exclude,Ignored` | Remove only this uploader | ignored |
| 5 | `Exclude then Exclude` | Remove this uploader | remove matching keywords first |
| 6 | `Exclude then Include` | Keep this uploader | keep only matching keywords |

With `ALL` selected, the uploader part of a mode is a no-op and only the keyword part applies (mode 3/4 with `ALL` therefore show or hide everything).

## Import / export data

Uploader names are cached per browser profile. To move the cache between machines, or to save the first-visit cost, use the companion script:

```
https://cdn.jsdelivr.net/gh/Adachi-Git/U2TorrentFilter/ImportExportData.user.js
```

It adds an import file picker and an **Export Data** button to the page corner and reads/writes the same IndexedDB store.

A pre-filled cache is included in this repository:

```
https://cdn.jsdelivr.net/gh/Adachi-Git/U2TorrentFilter/U2indexedDB_data.json
```

It contains **40,449** entries of the form `https://u2.dmhy.org/details.php?id=<id>&hit=1` → uploader name, plus the saved `filterSettings`. Import it once and most torrents on a page resolve instantly.

## How it works

- `@match` covers `torrents.php` and `offers.php` only.
- [localforage](https://github.com/localForage/localForage) 1.10 (loaded from cdnjs) wraps IndexedDB.
- Every `a.tooltip` on the page is treated as a torrent detail link; they are fetched in batches of 25 with `Promise.all`.
- The uploader is read from the info table: for each `td.rowhead` whose text matches `发布人 / 發佈人 / 發布人 / Uploader / Загрузил`, the script takes the next cell and matches it against these selectors:

  ```
  a[class$="_Name"] bdo, span.torrentsign b, a.faqlink, .torrentsign,
  .AssistantModerator_Name, i
  ```

- Rows are shown or hidden with inline `display`, so the page itself is never modified on the server side.
- `filterSettings` (uploader / keywords / mode / logic) is persisted in the same store and re-applied on load.

## Limitations

- **DOM-dependent.** Any redesign of U2's list or detail pages breaks the selectors.
- **First visit is slow.** One HTTP request per torrent on the page; the cache is what makes the second visit instant.
- **Site-side limits.** Bulk detail-page requests count against your session — keep pages modest and avoid hammering the site.
- **Per-browser storage.** IndexedDB is not synced; use the import/export script to move it.
- Not affiliated with U2 or its staff; use at your own risk.

## License

MIT
