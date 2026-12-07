# Flatpak packaging

Flatpak packaging for UHK Agent, intended for distribution via
[Flathub](https://flathub.org). The app ID is **`com.ultimategadgetlabs.agent`**, matching
the `appId` that `scripts/release.mjs` uses for the macOS and Windows builds.

The package is built **entirely from source**: the manifest checks out the release tag,
installs the npm dependencies of the root package and of every workspace package from a
vendored cache, builds the Electron main process and the Angular renderer with lerna, and
runs the result against the Flathub Electron base app through
[zypak](https://github.com/refi64/zypak), which provides a working Chromium sandbox.

Flathub requires source-available applications to be built from source, so the AppImage
published on GitHub Releases is *not* what the manifest consumes. It is only used by the
non-Flatpak Linux builds.

## Sandbox limitations

The sandbox has no `udevadm`, so `SerialPort.list()` cannot enumerate serial ports. Agent
therefore falls back to reading `/sys/class/tty` on Linux. The MCU bootloader is a
CDC-ACM serial device, so this fallback is required for firmware upgrades to work. It is
implemented in `packages/uhk-usb/src/utils/safe-list-serial-ports.ts` and is not
Flatpak-specific. Flathub needs a release that contains it.

## Files

| File | Purpose |
| --- | --- |
| `com.ultimategadgetlabs.agent.yml` | flatpak-builder manifest (also the Flathub submission manifest) |
| `node-sources.json` | vendored npm cache, generated from the repository's 12 lockfiles |
| `0001-skip-network-build-steps.patch` | drops the two build steps that need network access |
| `generate-node-sources.py` | regenerates `node-sources.json` |
| `com.ultimategadgetlabs.agent.desktop` | Desktop entry |
| `com.ultimategadgetlabs.agent.metainfo.xml` | AppStream metadata |
| `com.ultimategadgetlabs.agent.png` | 512×512 icon (Flatpak rejects larger) |

`com.ultimategadgetlabs.agent/` is a local staging copy of the submission files and is
gitignored.

## Building locally

Run from this directory — the manifest's `path:` sources are relative to it.

```
cd packaging/flatpak
flatpak install --user flathub org.freedesktop.Platform//26.08 org.freedesktop.Sdk//26.08 \
    org.electronjs.Electron2.BaseApp//26.08 org.freedesktop.Sdk.Extension.node24//26.08 \
    org.flatpak.Builder
flatpak run --command=flathub-build org.flatpak.Builder --install com.ultimategadgetlabs.agent.yml
flatpak run com.ultimategadgetlabs.agent
```

Run the linters before opening or updating the submission:

```
flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest com.ultimategadgetlabs.agent.yml
flatpak run --command=flatpak-builder-lint org.flatpak.Builder repo repo
```

## Permissions

- `--device=all` — required for the keyboard to be reachable. Agent talks to `hidraw`
  nodes, and `--device=usb`/`--device=input` do not cover devices that are hot-plugged
  after the sandbox has been set up. `--device=dri` is redundant next to it and is
  therefore not listed.
- `--filesystem=home` — the firmware upload and user configuration import/export flows use
  file dialogs. This may be reducible to the document portal after testing.
- `--share=network` — firmware downloads, firmware documentation, update checks.

A host udev rule (`rules/50-uhk60.rules`) may still be required on distributions that do
not grant hidraw access to the logged-in user by default. Agent detects the missing rule
and shows the command to run on the host; it cannot install it from inside the sandbox.

## Updating for a new release

1. Bump the `tag` and `commit` of the git source.
2. Add a `<release version="…" date="…"/>` entry to the metainfo.
3. If the bundled firmware changed, update the firmware archive `url` and `sha256`.
4. If the pinned Electron version changed, update both Electron archives and `sha256`.
5. If any `package-lock.json` changed, regenerate the sources:

   ```
   ./generate-node-sources.py ../.. node-sources.json
   ```

   The generator is `flatpak-node-generator`, installed with `pipx install
   flatpak-node-generator`. See *Known gotchas* for why the script exists.

`sha256` values come straight from the upstream artefacts:

```
curl -sL <url> | sha256sum
```

## Known gotchas

- **`flatpak-node-generator` silently truncates this repository.** It skips packages
  marked `"dev": true` — every workspace package installs its dependencies as devDeps —
  and raises on `"link": true` workspace entries. `generate-node-sources.py` therefore
  generates from sanitized per-lockfile copies (dev flags removed, link entries dropped)
  and merges the results. Regenerating plainly yields some 670 sources instead of roughly
  2900 and fails at build time with `ENOTCACHED`.
- **The merge key matters.** `inline` cacache index entries share a directory and differ
  only by `dest-filename`; deduplicating by `dest` alone collapses them and npm reports
  `ENOTCACHED` for packages that are present.
- **The esbuild shim is dropped** from the generated sources. It pinned different esbuild
  versions than the archives it staged; `npm ci` installs the platform packages anyway.
- **The Electron binary is renamed to `uhk-agent`.** `electron-is-dev` treats any
  executable named `electron` as a development run, and Agent then resolves its resources
  from the process working directory instead of `/app/main/resources`.
- **`resources/rules` must be installed.** The application reads
  `rules/50-uhk60.rules` from its resources directory; without it the start-up IPC call
  fails and the window stays on "Loading keyboard configuration…" forever.
- **Locally, `flatpak run` can exit immediately with no output** when
  `ELECTRON_RUN_AS_NODE=1` leaks in from the caller's environment. Pass
  `--unset-env=ELECTRON_RUN_AS_NODE` to rule it out.

## Submitting to Flathub

The submission is a pull request against the **`new-pr`** branch of
[`flathub/flathub`](https://github.com/flathub/flathub) — not a new repository. The
`flathub/com.ultimategadgetlabs.agent` repository is created by the Flathub reviewers
after the submission is approved and merged.

The submission files live at the **top level** of the pull request (that is the current
convention — the files are no longer grouped in a directory named after the app ID).

Flathub's Generative AI policy requires the manifest to be written by hand and the pull
request, its description and any review replies to come from the submitter; see
`AGENTS.md` in `flathub/flathub`. The maintainer who owns the `ultimategadgetlabs.com`
domain must be involved, since Flathub verifies domain ownership.
