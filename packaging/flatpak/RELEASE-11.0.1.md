# Release 11.0.1

Released 2026-12-03. Carries the `safeListSerialPorts` fix: serial ports are
listed from sysfs when `udevadm` is unavailable, so the keyboard and firmware
updates work inside the Flatpak sandbox.

## Release state

- Tag `v11.0.1` → `048e0d96`. The full four-platform build passed.
- Published 2026-12-03 and deliberately **not** marked Latest, so
  `/releases/latest` still resolves to `v11.0.0` and neither the in-app updater
  nor the site is pointed at this build. To flip it later:
  `gh release edit v11.0.1 --latest=true`.
- Assets: Linux x86_64 and arm64 AppImages, macOS dmg/zip, the Windows
  installer, and the `latest-*.yml` updater metadata.

## Flathub manifest values

The manifest takes a hex `sha512`; the release's `latest-linux.yml` publishes it
base64.

x86_64:

- url: `https://github.com/UltimateHackingKeyboard/agent/releases/download/v11.0.1/UHK.Agent-11.0.1-linux-x86_64.AppImage`
- sha512: `65b745b743209349134edf2ac8db5c04090ec728184133f452aca79af4c5ab018440541f2fd6819dc621d93e5324fbe05feeea6c394f2226526128ab5d2e136b`

arm64:

- url: `https://github.com/UltimateHackingKeyboard/agent/releases/download/v11.0.1/UHK.Agent-11.0.1-linux-arm64.AppImage`
- sha512: `0c99051c45c17a7397f6768ade3530c4a7f2ffdad71faa1f9ca4c367faf639b8b4d4ab70fe4940da6ee2b7cca92d5278087c322d14800a4097679ad64f8c5257`

`x-checker-data` (option B — follow this release's own metadata rather than
`/releases/latest/`):

- x86_64: `https://github.com/UltimateHackingKeyboard/agent/releases/download/v11.0.1/latest-linux.yml`
- arm64: `https://github.com/UltimateHackingKeyboard/agent/releases/download/v11.0.1/latest-linux-arm64.yml`

AppStream metadata: add `<release version="11.0.1" date="2026-12-03"/>`.

The manifest and metainfo edits are the app author's; they are not made here.

## Caveat

`deploy-gh-pages.yml` runs on `release: released`, so publishing any release
redeploys the site regardless of the Latest flag.
