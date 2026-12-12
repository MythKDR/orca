---
domain: git-worktrees-source-control
title: Workspaces, git worktrees and source-control review
when: Changing worktree creation/removal, workspace identity, setup/archive hooks, git commands, or PR/MR review flows.
paths:
  - 'src/main/git/**'
  - 'src/main/source-control/**'
  - 'src/main/workspaces/**'
  - 'src/main/workspace-hooks/**'
  - 'src/shared/worktree/**'
  - 'src/shared/workspace/**'
  - 'src/shared/folder-workspaces/**'
  - 'src/shared/project/**'
  - 'src/renderer/src/store/slices/worktrees/**'
  - 'docs/agents-md-refs/git-workflow.md'
keywords:
  - 'git'
  - 'worktree'
  - 'workspace'
  - 'source control'
  - 'pull request'
  - 'review'
  - 'merge request'
  - 'folder workspace'
---

# Workspaces, git worktrees and source-control review

## Purpose

Orca's sidebar entries are workspaces that may be git worktrees, plain folders,
floating terminals or multi-checkout task folders. This doc fixes the identity
model, the git rules that keep the app fast, and the review-provider contract.

## Key decisions

- A workspace is an addressable sidebar row with `WorkspaceScope` `worktree` or
  `folder` (`src/shared/workspace/identity/workspace-scope.ts`). A worktree id is
  `${repoId}::${path}` (`src/shared/worktree/id.ts`).
- A project is a directory holding zero or more repositories and non-git
  folders (`src/shared/project/project-types.ts`); project groups are the sidebar
  grouping (`src/shared/project/groups/project-group-types.ts`).
- Folder workspaces are ordinary directories without a checkout; they get a
  synthetic `repoId` (`folder-workspace:<projectGroupId>`) and are projected into
  the worktree list (`src/shared/folder-workspaces/folder-workspace-worktree.ts`).
- A floating workspace is a synthetic terminal row with no repo, worktree or
  folder (`floating-workspace-id.ts`, sentinel `global-floating-terminal`).
- Destructive operations target a host-qualified `HostWorktreeTarget`, so a
  same-path twin on another host is never deleted by accident
  (`src/shared/worktree/host-qualified-identity.ts`).
- Setup and archive hooks come from `orca.yaml` and run with
  `ORCA_ROOT_PATH`, `ORCA_WORKTREE_PATH`, `ORCA_WORKSPACE_NAME`,
  `ORCA_WORKTREE_ID` (`src/main/workspace-hooks/setup-hook-env-vars.ts`). Trust
  is recorded per created worktree (`created-worktree-setup-trust.ts`).
- Git runs through one runner with admission tiers
  (`src/main/git/command-runner/admission/git-subprocess-admission.ts`); worktree
  create/remove/move lives in `src/main/git/worktrees/`.
- Source control supports GitHub, GitLab, Bitbucket, Azure DevOps and Gitea
  through `src/main/source-control/forge-provider.ts`; provider-specific behavior
  stays behind explicit checks.
- Review rules (`docs/agents-md-refs/git-workflow.md`): do not fan out over every
  ref with `git ls-tree -r`/`git show`; use `rg` for content search and a named
  ref with `--max-count` for history; keep commands inside the current
  repository/worktree; batch `gh` calls because of rate limits; retry only failed
  CI jobs (`gh run view <id> --log-failed`, then `gh run rerun <id> --failed`).

## Gotchas

- Do not assume a workspace is a git worktree. Folder workspaces share one
  directory, so `orca.yaml` `defaultTabs` are suppressed for them and setup
  runner files are created per workspace under `<folder>/.orca/`
  (`folder-workspace-hooks.ts`, `folder-setup-runner-files.ts`).
- `repoId` is never null, not even for non-git rows; code that treats it as
  "has a repository" misclassifies folder workspaces.
- A workspace path may belong to another host (`ssh:`/`runtime:`) - path
  identity alone is not identity.
- A task folder can combine several member checkouts, including folders; do not
  assume a single root path.
- Git versions differ between the local machine, WSL and SSH hosts; Git 2.25 is
  the compatibility floor for core workflows.
- Removing a worktree while an agent or terminal holds it must fail with a
  reason (agent running, uncommitted changes, changed since confirmation) rather
  than force through.
- Setup hooks run with the workspace's env only; importing the user's shell
  profile is not guaranteed, so scripts must not depend on it.

## Related domains

- [agent-sessions.md](agent-sessions.md) — agents claim workspaces and panes.
- [terminals-pty.md](terminals-pty.md) — terminals per workspace.
- [remote-hosts.md](remote-hosts.md) — host-qualified paths.
