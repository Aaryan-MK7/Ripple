# Getting started

Ripple is a local change-impact workbench. It runs one user-level daemon at
`127.0.0.1:7735`, stores state under `~/.ripple/`, and serves its UI at `/dashboard`.

## Install from source

This development snapshot is not published to npm. Install Bun ≥ 1.2 and Git:

```sh
git clone https://github.com/Aaryan-MK7/Ripple.git
cd Ripple
bun install --frozen-lockfile
bun run build:dashboard
bun run daemon
```

Visit **http://127.0.0.1:7735/dashboard**. Optional semantic memory also requires
Node and an embedder; neither is required for impact exploration or keyword memory.

Run `bun link` in the checkout for a `ripple` executable. Without it, prefix all
commands below with `bun run src/index.ts` instead.

## Explore a service's impact

Declare providers, consumers, and test ownership in a `services.yaml`, using real
repository remote URLs. A complete example is in the repository README.

```sh
ripple service scan ./services.yaml
ripple dashboard
```

Select a service in **Impact explorer**. Direct consumers, indirect consumers,
and test owners show their reasons and any live agents in matching repositories.
No agents, messages, or conflicts are created by the preview. An unregistered
service or a missing graph produces setup guidance rather than a guessed result.

## Connect your tools deliberately

Inspect what an adapter would install before writing local CLI configuration:

```sh
ripple install claude-code --print
ripple install codex --print
ripple install opencode --print
ripple doctor
```

Then choose the integration appropriate for your machine. See [CLI agents](/guide/agents)
and the [security guide](/guide/security), especially before enabling unattended workers.
Ripple uses its own MCP registration name and does not replace another application's setup.

## Isolate development state

```sh
RIPPLE_HOME=/tmp/my-ripple-session RIPPLE_PORT=8844 bun run daemon
```

The API is local and same-origin, not a remotely authenticated service. Do not
expose its port to other machines. Previewing impact does not launch autonomous
workers; worker enrollment and provider permission settings are separate concerns.

## Verify changes

```sh
bun run typecheck
bun test
bun run src/index.ts eval
bun run build:dashboard
bun run docs:build
```

Use a temporary `RIPPLE_HOME` for evaluation. Use `NO_COLOR=1` for stable terminal
assertions and preserve your configured Git identity when fixture repositories
must comply with local commit-identity checks.
