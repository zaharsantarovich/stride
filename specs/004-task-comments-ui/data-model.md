# Data Model: Task Comments in Task Dialog

**Feature**: `004-task-comments-ui` | **Date**: 2026-08-12

This feature introduces **no database schema changes, no EF Core migrations, and no new backend contracts**. All persisted entities and API shapes already exist. This document describes the entities as consumed by the new UI and the frontend view-state added for it.

## Persisted Entities (existing, unchanged)

### Comment ([Comment.cs](../../src/ZSLabs.Stride.Domain/Entities/Comment.cs))

| Field | Type | Notes |
|-------|------|-------|
| `Id` | `int` | Primary key |
| `TaskId` | `int?` | Set for task comments (this feature); mutually exclusive with `SubtaskId` (DB check constraint `CK_Comments_ExactlyOneOwner`) |
| `SubtaskId` | `int?` | Set for subtask comments only |
| `AuthorId` | `int` | FK to User; only the author may edit/delete (enforced in `CommentService`) |
| `Content` | `string` | Required, non-empty; no max length |
| `CreatedAt` | `DateTime` | UTC, set server-side on create |
| `UpdatedAt` | `DateTime?` | UTC, set server-side only when edited; `null` for never-edited comments |

**Relationships**: `Task 1 — * Comment` with cascade delete (deleting a task removes its comments). `User 1 — * Comment` via `AuthorId`.

**Validation rules** (existing, reused per FR-004):
- `Content` must be non-empty (client disables submit for whitespace-only input; server requires content).
- Author and timestamps are server-assigned and read-only to clients (FR-002, FR-005).

**State transitions**: Created → (optionally) Edited (sets `UpdatedAt`) → Deleted (permanent, no soft delete).

### Task / User (existing, unchanged)

- **Task** ([TaskItem entity](../../src/ZSLabs.Stride.Domain/Entities)): owns `Comments`; returned to the frontend with embedded `comments` ordered by `createdAt` ascending.
- **User**: provides `authorUsername` displayed per comment; current user identity comes from the auth session (`GET /auth/me`).

## Frontend API Types (existing, unchanged — [contracts.ts](../../src/ZSLabs.Stride.Web/src/api/contracts.ts))

```ts
interface Comment {
  id: number
  taskId: number | null
  subtaskId: number | null
  authorId: number
  authorUsername: string
  content: string
  createdAt: string        // UTC ISO string
  updatedAt?: string | null // null/absent until first edit
}

interface CreateCommentRequest { content: string }

interface Task { /* ...task fields... */ subtasks: Subtask[]; comments: Comment[] }
```

## New Frontend View-State

### `useTaskComments(task, refreshTasks)` hook state (new)

| State | Type | Purpose |
|-------|------|---------|
| `comments` | `Comment[]` | Local copy seeded from `task.comments`, kept sorted by `createdAt` ascending (FR-003); updated in place after each successful mutation |
| `isMutatingComment` | `boolean` | Disables comment controls while a mutation is in flight |
| `errorMessage` | `string \| null` | Recoverable error surfaced in the dialog; drafts are preserved on failure |

Operations: `addComment(content)` → `POST /tasks/{taskId}/comments`; `editComment(id, content)` → `PUT /comments/{id}`; `removeComment(id)` → `DELETE /comments/{id}`. Each success updates `comments` and then calls `refreshTasks()` to keep the board in sync.

### `CommentsSection` component props (new, shared by TaskModal and SubtaskModal)

| Prop | Type | Purpose |
|------|------|---------|
| `comments` | `Comment[]` | Ordered list to render |
| `currentUserId` | `number` | Ownership check: edit/delete controls shown only when `comment.authorId === currentUserId` (FR-006/FR-007) |
| `isMutatingComment` | `boolean` | Disables buttons during mutations |
| `disabled` | `boolean` | Create-mode state: empty list, disabled textarea and "Add comment" button, with "Save the task before adding comments." hint (FR-008) |
| `onAddComment` | `(content: string) => Promise<unknown>` | Add handler |
| `onEditComment` | `(commentId: number, content: string) => Promise<unknown>` | Edit handler |
| `onDeleteComment` | `(commentId: number) => Promise<unknown>` | Delete handler |

Internal component state: `newComment` draft, `editingCommentId`, `editingComment` draft — identical to the current subtask dialog behavior.

### `SpaceBoard` modal-state transition (modified)

`task-create` save success now transitions `modalState` to `{ kind: 'task-edit', task: createdTask }` (dialog stays open, comments become enabled — FR-008) instead of closing the modal.
