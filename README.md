# Kia Partner Desktop

## Requirements

- Node.js `>=20.19.0`
- pnpm `>=10.0.0` (project package manager: pnpm 10.24.0)

## Getting started

```sh
corepack enable
pnpm install
pnpm dev
```

`pnpm build` creates a distributable for the current platform. `pnpm build:dir` creates an unpacked app for a quick local packaging check.

The renderer is React + TypeScript and the desktop shell uses Electron with a context-isolated preload. Use the server address field as the starting point for the runtime backend configuration flow.
