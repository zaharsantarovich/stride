# Quickstart: Task Comments in Task Dialog

**Feature**: `004-task-comments-ui` | **Date**: 2026-08-12

Validation guide proving the task dialog's comments section works end-to-end. See [data-model.md](data-model.md) for entity/props details and [contracts/openapi.yaml](contracts/openapi.yaml) for the API contract.

## Prerequisites

- .NET 10 SDK and Node.js installed; HTTPS dev certificates trusted (`dotnet dev-certs https --trust`).
- Two regular (non-admin) user accounts to verify author-only rules (create via the admin UI or seeded users).
- A space with at least one task; ideally one task with existing comments from both users.

## Setup

```powershell
# Terminal 1 — API on https://localhost:7080
dotnet run --project src/ZSLabs.Stride.Api/ZSLabs.Stride.Api.csproj

# Terminal 2 — Vite dev server on https://localhost:5173
cd src/ZSLabs.Stride.Web
npm install
npm run dev
```

Regression check (backend untouched — all existing tests must still pass):

```powershell
dotnet test Stride.sln
```

## Validation Scenarios

### S1. View and add comments (US1 / FR-001..FR-005, SC-001, SC-003)

1. Sign in as **User A**, open a space board, and click a task that already has comments.
2. **Expect**: below the Subtasks section, a Comments section lists each comment with content, author username, and "Created {local time}"; comments appear earliest-first.
3. **Expect**: a never-edited comment shows **no** "Updated" time; an edited comment shows "· Updated {local time}".
4. Type a comment and click **Add comment**.
5. **Expect**: it appears at the end of the list within 2 seconds, authored by User A, and the draft box clears.
6. Open a task with no comments. **Expect**: "No comments yet." plus the enabled new-comment controls.
7. **Expect**: the "Add comment" button is disabled while the textarea is empty or whitespace-only.

### S2. Author-only edit and delete (US2 / FR-006, FR-007, SC-002)

1. As **User A**, on a comment you authored: click **Edit**, change the text, click **Save comment**.
2. **Expect**: content updates and an "Updated {time}" stamp appears.
3. Click **Delete** on your own comment and confirm.
4. **Expect**: the comment disappears permanently (survives a board refresh).
5. Sign in as **User B** and open the same task.
6. **Expect**: no Edit/Delete buttons on User A's comments; User B's own comments (add one) do show them.
7. Direct rejection check — as User B, attempt an unauthorized edit via the API (replace `{id}` with one of User A's comment ids, using User B's session cookie):

   ```powershell
   # Expect 403 with "Only the author can modify this comment."
   curl -k -X PUT https://localhost:7080/comments/{id} -H "Content-Type: application/json" -b "<User B cookie>" -d '{"content":"hijack"}'
   ```

8. Stale-comment check: with the task dialog open in two browser sessions as User A, delete a comment in one session, then try to edit/delete it in the other. **Expect**: a recoverable error message; the list returns to a consistent state after refresh.

### S3. Create-mode and dialog parity (US3 / FR-008..FR-010, SC-004)

1. Click **Create Task**. **Expect**: the dialog shows an empty Comments section with the textarea and "Add comment" disabled and a "Save the task before adding comments." hint; reading order is task fields → Subtasks → comment list → new-comment controls.
2. Fill in a title and save. **Expect**: the dialog **stays open** in edit mode and comment submission becomes enabled.
3. Open a subtask dialog side by side with a task dialog. **Expect**: the two Comments sections are identical in information shown, ordering, add/edit/delete controls, empty states, and disabled create-mode behavior.

### S4. Responsive layout (FR-011, SC-005, Constitution III)

1. In browser dev tools, view the open task dialog at a mobile width (~375 px) and a desktop width (~1280 px).
2. **Expect**: the comments section is fully usable at both widths with no horizontal scrolling; a very long single-word/long-text comment wraps within the dialog.

### S5. Cascade delete (edge case, no code change expected)

1. Add a comment to a task, then delete the task from the board.
2. **Expect**: task deletion succeeds; the comment is gone permanently (recreating/viewing other tasks shows no orphaned data).

## Expected Outcomes Summary

| Check | Pass criterion |
|-------|----------------|
| `dotnet test Stride.sln` | All existing tests pass (regression) |
| `npm run build` in `src/ZSLabs.Stride.Web` | TypeScript strict build succeeds with no errors |
| S1–S5 | All expectations met in a current browser at mobile + desktop widths |
