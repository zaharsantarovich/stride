# Research: Task Comments in Task Dialog

**Feature**: `004-task-comments-ui` | **Date**: 2026-08-12

No NEEDS CLARIFICATION items remained in the Technical Context; the research below records the codebase investigation and the resulting design decisions.

## R1. Backend readiness for task comments

- **Decision**: Reuse the existing task-comment REST endpoints unchanged; make zero backend changes.
- **Rationale**: Investigation confirmed the backend is fully implemented (as stated in the feature input):
  - `POST /tasks/{taskId}/comments` — [CommentsController.cs](../../src/ZSLabs.Stride.Api/Controllers/CommentsController.cs) `CreateTaskCommentAsync`, guarded by the `RegularOnly` policy and space-access checks.
  - `PUT /comments/{id}` / `DELETE /comments/{id}` — shared with subtask comments; `CommentService.EnsureIsAuthor` rejects non-authors with `UnauthorizedAccessException` ("Only the author can modify this comment."), satisfying FR-006/FR-007 server-side.
  - Task comments are already returned inside each task by `GET /spaces/{spaceId}/tasks` ([TasksController.cs](../../src/ZSLabs.Stride.Api/Controllers/TasksController.cs)), ordered by `createdAt` ascending — no new read endpoint needed (FR-003).
  - Cascade delete of comments with their task is configured in [TaskItemConfiguration.cs](../../src/ZSLabs.Stride.Persistence/Configurations/TaskItemConfiguration.cs) (spec assumption confirmed).
  - `UpdatedAt` is set server-side only on edit; never-edited comments have `updatedAt = null` (matches the clarification: show creation time only).
- **Alternatives considered**: Adding a dedicated `GET /tasks/{id}` endpoint returning one task with comments — rejected; the board already refreshes tasks with embedded comments and the subtask flow proves the pattern.

## R2. Frontend API layer

- **Decision**: Reuse the existing typed API functions in [tasks.ts](../../src/ZSLabs.Stride.Web/src/api/tasks.ts) — `createTaskComment(taskId, { content })`, `updateComment(commentId, { content })`, `deleteComment(commentId)` — and the existing `Comment` / `CreateCommentRequest` interfaces in [contracts.ts](../../src/ZSLabs.Stride.Web/src/api/contracts.ts).
- **Rationale**: `createTaskComment` already exists but is unused by any UI; wiring it up is the entire missing piece. Both sides of the contract are already explicitly typed (Constitution I).
- **Alternatives considered**: None needed — writing new API functions would duplicate existing code.

## R3. Achieving parity: shared component vs. duplicated markup

- **Decision**: Extract the comments section from [SubtaskModal.tsx](../../src/ZSLabs.Stride.Web/src/components/SubtaskModal.tsx) (the `<section>` with comment list, per-comment edit/delete, empty state, and new-comment controls, plus the disabled create-mode variant) into a new shared presentational component `CommentsSection.tsx`, consumed by both `SubtaskModal` and `TaskModal`.
- **Rationale**: FR-009 and SC-004 demand that the two dialogs' comments sections match exactly in information, ordering, controls, empty states, and unsaved-item behavior. A single shared component makes divergence structurally impossible and keeps future changes in one place. The section is self-contained: it needs only `comments`, `currentUserId`, `isMutatingComment`, a `disabled` flag (create mode), and three callbacks.
- **Alternatives considered**:
  - *Copy the JSX into TaskModal*: rejected — duplicated markup drifts over time and violates the parity requirement's intent; the copy is non-trivial (~70 lines with editing state).
  - *Extract a full "comments + hook" container*: rejected — the mutation wiring differs (subtask comments live in `useSubtask`, task comments need task-scoped mutations), so only the presentational layer is shared.

## R4. Task-comment state management

- **Decision**: Add a `useTaskComments(task, refreshTasks)` hook mirroring the comment portion of [useSubtask.ts](../../src/ZSLabs.Stride.Web/src/hooks/useSubtask.ts): local `comments` state seeded from the task prop, `isMutatingComment` flag, `errorMessage`, and `addComment` / `editComment` / `removeComment` functions that call the API, update local state (sorted by `createdAt` ascending), and then call `refreshTasks()` so the board stays consistent.
- **Rationale**: `TaskModal` receives a `task` snapshot from `SpaceBoard`'s modal state; mutations must be reflected immediately in the open dialog (SC-003: visible within 2 s) without waiting for a board refresh to propagate. This mirrors the proven `useSubtask` pattern, keeping behavior identical (FR-009) including error handling ("Unable to add/update/delete comment." fallbacks) and draft preservation on failure.
- **Alternatives considered**:
  - *Mutate via `useTasks` and re-derive the task from board state*: rejected — `modalState.task` is a snapshot, so the dialog would not update without re-plumbing modal state; more invasive than a local hook.
  - *Reload the whole task list on every keystroke/mutation and look up the task*: rejected — extra latency and complexity for no benefit.

## R5. Create-mode behavior and keeping the dialog open after first save (FR-008)

- **Decision**: In create mode, `TaskModal` renders the comments section disabled (empty textarea + disabled "Add comment" button, same as `SubtaskCreateEditor`). In [SpaceBoard.tsx](../../src/ZSLabs.Stride.Web/src/pages/SpaceBoard.tsx), `handleModalSave` for `task-create` is changed to transition `modalState` to `{ kind: 'task-edit', task: created }` (using the created task returned by `useTasks.addTask`) instead of closing the modal, so comment submission becomes available in the still-open dialog.
- **Rationale**: FR-008 and US3 scenario 2 explicitly require the dialog to remain open after the first successful save with comments enabled. This matches the subtask dialog, which stays open and switches from `SubtaskCreateEditor` to `SubtaskEditor` after creation. `addTask` already returns the created task, so no hook changes are needed.
- **Alternatives considered**: Keeping the current close-on-create behavior — rejected; it directly violates FR-008.

## R6. Timestamps, ordering, empty state, deletion confirmation

- **Decision**: Reuse the exact subtask-dialog conventions via the shared component:
  - Timestamps formatted with [formatLocalDateTime.ts](../../src/ZSLabs.Stride.Web/src/utils/formatLocalDateTime.ts); "Created {time}" always shown, "· Updated {time}" appended only when `updatedAt` is set (clarified behavior, FR-002).
  - Comments sorted by `createdAt` ascending (FR-003) — same `sortComments` logic as `useSubtask`.
  - Empty state: "No comments yet." (FR-001 edge case).
  - Author-only controls: edit/delete buttons rendered only when `comment.authorId === currentUser.id` (FR-007 UI side); the server rejects direct unauthorized attempts (FR-007 enforcement side).
  - Delete confirmation via `window.confirm('Delete this comment?')` — kept identical to the subtask dialog for parity.
- **Rationale**: Every convention is dictated by FR-009 (parity with the reference design).
- **Alternatives considered**: Replacing `window.confirm` with the existing `ConfirmationDialog` component in both dialogs — rejected as scope creep; changing the reference design is not part of this feature.

## R7. Comment content validation

- **Decision**: Client-side, disable "Add comment"/"Save comment" while `content.trim().length === 0` or a mutation is in flight — identical to the subtask dialog. No max-length UI constraint.
- **Rationale**: The backend requires non-empty content and defines no maximum length ([CommentConfiguration.cs](../../src/ZSLabs.Stride.Persistence/Configurations/CommentConfiguration.cs): `IsRequired()` only); the spec mandates "the existing comment content validation applied" (FR-004), which is exactly this behavior.
- **Alternatives considered**: Adding a max-length limit — rejected; it would diverge from the existing validation rules the spec says to reuse.

## R8. Testing approach

- **Decision**: No new automated tests. Re-run the full existing .NET test suite as regression (backend untouched). Validate the UI via the browser scenarios in [quickstart.md](quickstart.md) at desktop and mobile widths.
- **Rationale**: User instruction: backend already implemented, no frontend unit tests. The web project has no test framework (no vitest/jest in [package.json](../../src/ZSLabs.Stride.Web/package.json)), consistent with features 001–003. The deviation from Constitution Principle II is recorded and justified in [plan.md](plan.md) Complexity Tracking.
- **Alternatives considered**: Introducing vitest + React Testing Library — rejected per explicit user instruction.
