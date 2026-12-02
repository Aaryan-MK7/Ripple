# Ripple worktree overlap rehearsal

Two worktrees can avoid overwriting files on disk and still touch the same logical
surface. Ripple's sensing tests seed that situation and check the warning evidence.

```sh
bun test tests/sensing.test.ts tests/conflicts.test.ts
```

The same-file case expects a high-severity warning; same-package overlap is a
medium signal that can be dismissed. Neither means that every edit in a package
is incompatible. For a manual disposable-repository rehearsal, inspect
`examples/demo-passive-sensing.sh` from the repository root before running it.
