---

description: "Task list for Task Comments in Task Dialog"
---

# Tasks: Task Comments in Task Dialog

**Input**: Design documents from `/specs/004-task-comments-ui/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/openapi.yaml, quickstart.md

**Tests**: No new automated tests per plan.md (frontend has no test framework by convention; backend is unchanged). Per user instruction, each user story includes an **internal-browser validation task** executed with the editor's built-in browser tools against the quickstart scenarios. The existing .NET suite is re-run as regression in the final phase.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Web application: all changes live in the React frontend at `src/ZSLabs.Stride.Web/src/`. Backend (`src/ZSLabs.Stride.Api/`, `src/ZSLabs.Stride.App/`, `src/ZSLabs.Stride.Persistence/`) and `tests/` are untouched.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Ensure the dev environment is ready for implementation and internal-browser validation

- [ ] T001 Ensure frontend dependencies are installed (`npm install` in `src/ZSLabs.Stride.Web`) and the baseline TypeScript strict build passes (`npm run build`)
- [ ] T002 Start the API (`dotnet run --project src/ZSLabs.Stride.Api/ZSLabs.Stride.Api.csproj`, https://localhost:7080) and the Vite dev server (`npm run dev` in `src/ZSLabs.Stride.Web`, https://localhost:5173) as background processes for internal-browser validation

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Extract the shared comments UI that every user story depends on (research.md R3)

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T003 Create shared presentational component `src/ZSLabs.Stride.Web/src/components/CommentsSection.tsx` by extracting the comments `<section>` from `src/ZSLabs.Stride.Web/src/components/SubtaskModal.tsx`: props `comments`, `currentUserId`, `isMutatingComment`, `disabled`, `onAddComment`, `onEditComment`, `onDeleteComment` (per data-model.md); internal state `newComment`, `editingCommentId`, `editingComment`; comment list with content, author username, "Created {time}" via `src/ZSLabs.Stride.Web/src/utils/formatLocalDateTime.ts` and "· Updated {time}" only when `updatedAt` is set; author-only Edit/Delete buttons (`comment.authorId === currentUserId`); `window.confirm('Delete this comment?')` before delete; "No comments yet." empty state; disabled create-mode variant with "Save the task before adding comments." hint; Add/Save buttons disabled while `content.trim().length === 0` or `isMutatingComment`
- [ ] T004 Refactor `src/ZSLabs.Stride.Web/src/components/SubtaskModal.tsx` to render `CommentsSection` in place of its inline comments markup, wiring the existing `useSubtask` comment state/mutations to the new props with zero behavior change
- [ ] T005 Validate in internal browser that the subtask dialog's comments section is unchanged after the refactor: open a subtask with comments and verify list rendering, timestamps, empty state, add/edit/delete, and disabled create-mode all behave exactly as before (regression for the extraction)

**Checkpoint**: Shared `CommentsSection` exists and the subtask dialog still works — user story implementation can begin

---

## Phase 3: User Story 1 - View and add task comments in the task dialog (Priority: P1) 🎯 MVP

**Goal**: The task modal dialog shows the task's comments below the subtasks section (earliest-first, with author and timestamps) and lets the user add a comment that appears in place within 2 seconds

**Independent Test**: Open an existing task that has comments from multiple users; confirm the comments section appears below the subtasks section in ascending creation order, and add a new comment that appears in its chronological position (quickstart S1)

### Implementation for User Story 1

- [ ] T006 [US1] Create hook `src/ZSLabs.Stride.Web/src/hooks/useTaskComments.ts` mirroring the comment portion of `src/ZSLabs.Stride.Web/src/hooks/useSubtask.ts`: `comments` state seeded from `task.comments` and kept sorted by `createdAt` ascending, `isMutatingComment` flag, `errorMessage` state, and `addComment(content)` calling `createTaskComment(taskId, { content })` from `src/ZSLabs.Stride.Web/src/api/tasks.ts`, updating local state on success, then calling `refreshTasks()`; "Unable to add comment." fallback error, draft preserved on failure
- [ ] T007 [US1] Modify `src/ZSLabs.Stride.Web/src/components/TaskModal.tsx` (edit mode) to render `CommentsSection` directly below the subtasks section, wired to `useTaskComments` (comments, `currentUserId` from the auth session, `isMutatingComment`, `onAddComment`) and surfacing `errorMessage` in the dialog, preserving reading order: task fields → subtasks → comment list → new-comment controls (FR-001, FR-010)
- [ ] T008 [US1] Validate User Story 1 in internal browser per quickstart S1: open a task with comments and verify the section appears below subtasks with content/author/"Created {time}" earliest-first; verify a never-edited comment shows no "Updated" time; add a comment and verify it appears at the end within 2 seconds with the draft cleared; open a task with no comments and verify "No comments yet." with enabled controls; verify "Add comment" is disabled for empty/whitespace input

**Checkpoint**: Task comments are visible and can be added — MVP delivered

---

## Phase 4: User Story 2 - Manage own task comments (Priority: P2)

**Goal**: The comment author can edit and delete their own task comments; other users' comments are read-only and unauthorized attempts are rejected

**Independent Test**: With comments from two users, edit and delete a comment authored by the current user; confirm another user's comments offer no edit/delete controls and a direct unauthorized API attempt returns 403 (quickstart S2)

### Implementation for User Story 2

- [ ] T009 [US2] Extend `src/ZSLabs.Stride.Web/src/hooks/useTaskComments.ts` with `editComment(id, content)` calling `updateComment` and `removeComment(id)` calling `deleteComment` from `src/ZSLabs.Stride.Web/src/api/tasks.ts`, each updating local `comments` state on success then calling `refreshTasks()`, with "Unable to update comment." / "Unable to delete comment." fallback errors and edit-draft preservation on failure; on a stale-comment failure (comment no longer exists or authorization rejected), also call `refreshTasks()` and re-sync local `comments` state so the list returns to a consistent state (spec edge case)
- [ ] T010 [US2] Wire `onEditComment` and `onDeleteComment` from `useTaskComments` through `src/ZSLabs.Stride.Web/src/components/TaskModal.tsx` to `CommentsSection` (author-only control rendering and delete confirmation already come from the shared component)
- [ ] T011 [US2] Validate User Story 2 in internal browser per quickstart S2: as User A edit an own comment and verify content and "· Updated {time}" appear; delete an own comment and verify permanent removal (survives board refresh); as User B verify no Edit/Delete buttons on User A's comments while User B's own comments show them; verify a direct unauthorized `PUT /comments/{id}` returns 403 "Only the author can modify this comment."; verify a stale edit/delete (comment deleted in another session) surfaces a recoverable error and the comment list refreshes to a consistent state

**Checkpoint**: Full comment lifecycle works with author-only authorization

---

## Phase 5: User Story 3 - Consistent comments experience across task and subtask dialogs (Priority: P3)

**Goal**: The task dialog's comments section matches the subtask dialog exactly, including the disabled create-mode state, and the create dialog stays open in edit mode after the first save so comments become available

**Independent Test**: Open the subtask dialog and the task dialog side by side and confirm identical comments sections; create a new task and confirm the dialog stays open with comments enabled after saving (quickstart S3)

### Implementation for User Story 3

- [ ] T012 [P] [US3] Modify `src/ZSLabs.Stride.Web/src/components/TaskModal.tsx` create mode to render `CommentsSection` with `disabled` set: empty list, disabled textarea and "Add comment" button, "Save the task before adding comments." hint (FR-008)
- [ ] T013 [P] [US3] Modify `handleModalSave` in `src/ZSLabs.Stride.Web/src/pages/SpaceBoard.tsx` so a successful `task-create` save transitions `modalState` to `{ kind: 'task-edit', task: createdTask }` using the task returned by `useTasks.addTask` (dialog stays open with comments enabled) instead of closing the modal
- [ ] T014 [US3] Validate User Story 3 in internal browser per quickstart S3: open Create Task and verify the disabled comments section with hint and reading order task fields → subtasks → comment list → new-comment controls; save the task and verify the dialog stays open in edit mode with comment submission enabled; compare task and subtask dialogs side by side and verify identical information, ordering, controls, empty states, and disabled create-mode behavior (SC-004)

**Checkpoint**: All user stories complete — full parity achieved

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Responsive validation, edge cases, regression, and cleanup

- [ ] T015 Validate responsive layout in internal browser per quickstart S4: view the open task dialog at ~375 px and ~1280 px widths and verify the comments section is fully usable with zero horizontal scrolling and long single-word/long-text comments wrap within the dialog (FR-011, SC-005)
- [ ] T016 Validate cascade delete in internal browser per quickstart S5: add a comment to a task, delete the task from the board, and verify the deletion succeeds with no orphaned comment data
- [ ] T017 Run regression: `dotnet test Stride.sln` (all existing tests pass — backend untouched) and `npm run build` in `src/ZSLabs.Stride.Web` (TypeScript strict build succeeds)
- [ ] T018 Cleanup pass: run `npm run lint` in `src/ZSLabs.Stride.Web` and verify no unused code, imports, exports, or files remain across `CommentsSection.tsx`, `TaskModal.tsx`, `SubtaskModal.tsx`, `useTaskComments.ts`, and `SpaceBoard.tsx`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **User Story 1 (Phase 3)**: Depends on Foundational (needs `CommentsSection`)
- **User Story 2 (Phase 4)**: Depends on User Story 1 (extends `useTaskComments` and the `TaskModal` wiring from US1)
- **User Story 3 (Phase 5)**: Depends on Foundational; independent of US1/US2 code paths except T012 touches `TaskModal.tsx` (sequence after T007/T010 to avoid merge conflicts)
- **Polish (Phase 6)**: Depends on all user stories being complete

### User Story Dependencies

- **US1 (P1)**: Foundational only — delivers MVP
- **US2 (P2)**: Builds on US1 (same hook and dialog wiring)
- **US3 (P3)**: Foundational only in principle; in practice sequenced last because it edits the same `TaskModal.tsx` file

### Within Each User Story

- Hook before dialog wiring before browser validation (e.g., T006 → T007 → T008)

### Parallel Opportunities

- **T012 and T013** ([P], US3): different files (`TaskModal.tsx` vs `SpaceBoard.tsx`) with no dependency between them
- All other implementation tasks are sequential — the feature funnels through three shared files (`CommentsSection.tsx`, `TaskModal.tsx`, `useTaskComments.ts`), so intra-story parallelism is limited by design

---

## Parallel Example: User Story 3

```bash
# Launch T012 and T013 together after Phase 4 completes:
Task: "Render disabled CommentsSection in TaskModal create mode (src/ZSLabs.Stride.Web/src/components/TaskModal.tsx)"
Task: "Keep task dialog open in edit mode after first create-save (src/ZSLabs.Stride.Web/src/pages/SpaceBoard.tsx)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (T001–T002)
2. Complete Phase 2: Foundational (T003–T005) — CRITICAL, blocks everything
3. Complete Phase 3: User Story 1 (T006–T008)
4. **STOP and VALIDATE**: Task comments visible and addable in the browser — deployable MVP

### Incremental Delivery

1. Setup + Foundational → shared `CommentsSection` proven via subtask dialog regression
2. US1 → view + add comments → validate in internal browser (T008) → MVP!
3. US2 → author-only edit/delete → validate in internal browser (T011)
4. US3 → create-mode + stay-open + parity → validate in internal browser (T014)
5. Polish → responsive + cascade-delete checks, full .NET regression, lint/cleanup

Each story ends with its own internal-browser validation task, so every increment is independently verified before moving on.
