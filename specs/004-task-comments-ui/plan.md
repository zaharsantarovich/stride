# Implementation Plan: Task Comments in Task Dialog

**Branch**: `004-task-comments-ui` | **Date**: 2026-08-12 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-task-comments-ui/spec.md`

## Summary

Add a comments section to the task modal dialog (`TaskModal.tsx`), positioned directly below the subtasks section, with add/edit/delete controls scoped to the comment author — visually and behaviorally identical to the existing comments section in the subtask modal dialog. The backend (task comment REST endpoints, author-only authorization, validation, cascade delete) is **already fully implemented**; this feature is frontend-only. Per user instruction, no frontend unit tests are added (the web project has no test framework, consistent with all prior features); no backend code changes means no new backend unit tests are required. To satisfy strict parity (FR-009), the subtask dialog's comment markup is extracted into a shared `CommentsSection` component consumed by both dialogs, and comment state logic is provided by a new `useTaskComments` hook mirroring the comment portion of `useSubtask`.

## Technical Context

**Language/Version**: TypeScript ~6.0 (`strict` mode) on React 19.2; backend .NET 10 (no changes)

**Primary Dependencies**: React 19.2.7, React Router 7.18.1, Vite 8.1.1, Tailwind CSS 4.3.2 — no new dependencies

**Storage**: N/A for this feature (SQLite via EF Core already persists comments; no schema or migration changes)

**Testing**: Backend: existing xUnit suites already cover comment services/endpoints and are re-run unchanged as regression. Frontend: no unit tests per user instruction and existing project convention; validation via browser at mobile and desktop widths (see [quickstart.md](quickstart.md))

**Target Platform**: Modern evergreen browsers (current Chrome, Edge, Firefox, Safari), desktop and mobile widths

**Project Type**: Web application (React SPA frontend + ASP.NET Core REST API)

**Performance Goals**: Comment appears in the list within 2 seconds of submission (SC-003); local state update after each mutation avoids full-dialog reloads

**Constraints**: Light theme with shared design tokens only; no horizontal scrolling at representative mobile/desktop widths; exact parity with the subtask dialog comments section

**Scale/Scope**: Single dialog change: 1 new shared component, 1 new hook, edits to `TaskModal.tsx`, `SubtaskModal.tsx`, and `SpaceBoard.tsx`; ~5 frontend files touched, 0 backend files

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Status | Notes |
|---|-----------|--------|-------|
| I | Type-Safe Full-Stack Architecture | PASS | All new code is TypeScript in `strict` mode; API shapes reuse existing typed contracts in `src/ZSLabs.Stride.Web/src/api/contracts.ts` (`Comment`, `CreateCommentRequest`) which mirror the .NET records. No plain JS. |
| II | Test Discipline (NON-NEGOTIABLE) | PASS (with justified deviation) | No backend code changes → existing backend unit/integration tests for comment endpoints act as regression coverage and are re-run. Frontend has no unit-test framework (established convention across features 001–003) and the user explicitly excluded frontend unit tests; validation is performed via the quickstart browser scenarios. Aggregate .NET coverage is unaffected. See Complexity Tracking. |
| III | Responsive, Cross-Device Experience | PASS | Comments section reuses the responsive layout proven in the subtask dialog (fluid grid, wrapping text, `whitespace-pre-wrap`); FR-011/SC-005 verification at mobile and desktop widths is covered in quickstart. |
| IV | Modern Browser Baseline | PASS | No new dependencies, no polyfills; uses the same platform features as existing dialogs. |
| V | Lightweight, Reliable Persistence | PASS | No data-access changes; all persistence flows through the existing EF Core `CommentService`. |
| VI | Light-Theme User Interface | PASS | Reuses existing `stride-*` design-token Tailwind classes from the subtask dialog; no new colors. |

**Post-Phase-1 re-check**: PASS — the design introduces no new violations; the shared `CommentsSection` component reduces duplication rather than adding architecture.

## Project Structure

### Documentation (this feature)

```text
specs/004-task-comments-ui/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── openapi.yaml     # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/ZSLabs.Stride.Web/src/
├── api/
│   ├── contracts.ts             # Existing Comment / CreateCommentRequest types (no changes)
│   └── tasks.ts                 # Existing createTaskComment / updateComment / deleteComment (no changes)
├── components/
│   ├── CommentsSection.tsx      # NEW: shared comments section extracted from SubtaskModal
│   ├── TaskModal.tsx            # MODIFIED: render CommentsSection below subtasks (edit + disabled create state)
│   └── SubtaskModal.tsx         # MODIFIED: replace inline comments markup with CommentsSection
├── hooks/
│   ├── useTaskComments.ts       # NEW: task comment state + add/edit/delete mutations
│   └── useSubtask.ts            # Existing comment mutations (no changes)
├── pages/
│   └── SpaceBoard.tsx           # MODIFIED: keep task dialog open in edit mode after first create-save
└── utils/
    └── formatLocalDateTime.ts   # Existing formatLocalDateTime helper (no changes)

src/ZSLabs.Stride.Api/           # No changes (task comment endpoints already implemented)
src/ZSLabs.Stride.App/           # No changes (CommentService already implemented)
tests/                           # No changes; existing .NET suites re-run as regression
```

**Structure Decision**: The existing web-application layout is retained. All changes live in the React frontend (`src/ZSLabs.Stride.Web/src`): one new shared component, one new hook, and edits to the two dialogs plus the board page. The backend projects and test projects are untouched.

## Complexity Tracking

> Justified deviations from constitutional gates.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| No new unit tests ship with this feature (Principle II) | Feature is frontend-only; user explicitly instructed "Don't add unit tests for frontend" and the web project has never had a test framework (no vitest/jest in `package.json`). Backend behavior is unchanged and already covered by existing xUnit suites, which are re-run as regression. | Introducing a frontend test framework solely for this feature would add a new toolchain contrary to explicit user instruction and existing project convention; browser-based validation via quickstart scenarios covers the acceptance criteria instead. |
