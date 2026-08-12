# Feature Specification: Task Comments in Task Dialog

**Feature Branch**: `004-task-comments-ui`

**Created**: 2026-08-12

**Status**: Draft

**Input**: User description: "Add, update, and delete of comments for tasks should be implemented in one of the previous user stories, but for some reason this functionality is missing in UI now. In task modal dialog add UI controls for comments below the subtasks section. Align UI for comments for tasks with the same section in the subtask modal dialog. Only author of the task comment can edit and delete this comment."

## Clarifications

### Session 2026-08-12

- Q: How should a never-edited comment's update time be presented? → A: It is not displayed at all; only the creation time is shown (matching the subtask dialog).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - View and add task comments in the task dialog (Priority: P1)

A board user opens a task in the task modal dialog, reads the task's conversation in chronological order below the subtasks section, and adds a new comment.

**Why this priority**: Commenting on tasks was already promised to users (comments exist for subtasks and are supported by the system for tasks), but there is currently no way to see or add task comments in the UI. Restoring visibility and the ability to add comments is the core missing value.

**Independent Test**: Can be fully tested by opening an existing task that has comments from multiple users, confirming the comments section appears below the subtasks section with each comment's details in ascending creation order, and adding a new comment that appears in its chronological position.

**Acceptance Scenarios**:

1. **Given** an existing task with comments, **When** the user opens the task modal dialog, **Then** a comments section is displayed below the subtasks section showing each comment's content, author username, creation time, and — only for comments that have been edited — update time.
2. **Given** a task has comments created at different times, **When** the task dialog is open, **Then** comments are ordered from earliest to latest creation time.
3. **Given** the task dialog is open, **When** the user adds a valid comment, **Then** the comment is saved with the current user as author and appears in its chronological position in the comment list.
4. **Given** a task with no comments, **When** the task dialog is open, **Then** the comments section presents a clear empty state and controls for adding the first comment.

---

### User Story 2 - Manage own task comments (Priority: P2)

A user edits or deletes a comment they authored on a task, while comments authored by other users remain read-only to them.

**Why this priority**: Ownership-scoped editing and deletion completes the comment lifecycle and matches the established rule that only a comment's author may change it, but it depends on comments being visible first.

**Independent Test**: Can be tested with comments from at least two users by editing and deleting a comment authored by the current user, and confirming that comments authored by another user offer no usable edit or delete action and that direct unauthorized attempts are rejected.

**Acceptance Scenarios**:

1. **Given** a task comment authored by the current user, **When** the user edits it with valid content, **Then** the updated content is saved and the comment's update time reflects the change.
2. **Given** a task comment authored by the current user, **When** the user deletes it, **Then** the comment is permanently removed from the list.
3. **Given** a task comment authored by another user, **When** the current user views it, **Then** edit and delete controls are not offered for that comment.
4. **Given** a task comment authored by another user, **When** the current user attempts to change or delete it directly, **Then** the action is rejected and the comment remains unchanged.

---

### User Story 3 - Consistent comments experience across task and subtask dialogs (Priority: P3)

A user who is familiar with the comments section in the subtask modal dialog finds the same layout, information, and behavior in the task modal dialog's comments section.

**Why this priority**: Visual and behavioral parity reduces learning effort and keeps the product coherent, but it refines an experience that is functional once Stories 1 and 2 are delivered.

**Independent Test**: Can be tested by opening the subtask dialog and the task dialog side by side and confirming that the comments sections present the same information, ordering, controls, empty states, and unsaved-item behavior.

**Acceptance Scenarios**:

1. **Given** both dialogs are available, **When** the user compares the task dialog's comments section with the subtask dialog's comments section, **Then** both present the same comment information, ordering, add/edit/delete controls, and empty states.
2. **Given** a new task has not yet been saved, **When** the task creation dialog is open, **Then** it shows an empty comments section with comment submission disabled; after the first successful save, comment submission becomes available in the still-open dialog.
3. **Given** the task dialog is open, **When** the user reads from top to bottom, **Then** the task fields appear first, followed by the subtasks section, followed by the comment list, followed by controls for adding a comment.

---

### Edge Cases

- A task has no comments; the comments section shows a clear empty state without treating it as an error.
- A comment has never been edited; no update time is displayed for it — only its creation time is shown.
- A user attempts to add a comment before a new task is saved; no comment is accepted or persisted.
- A comment is added while older comments already exist; the complete list remains ordered by creation time.
- The current user loses ownership eligibility between opening the dialog and saving a comment edit or deletion (e.g., the comment was deleted elsewhere); the action is rejected and the list refreshes to a consistent state.
- A comment contains long content; it wraps within the dialog without causing horizontal scrolling on desktop or mobile viewports.
- A task with comments is deleted; its comments are permanently removed together with the task (existing cascade behavior).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The task modal dialog MUST display a comments section positioned directly below the subtasks section.
- **FR-002**: Each displayed task comment MUST show its content, author username, and creation time; the update time MUST be shown only for comments that have been edited and MUST be omitted entirely otherwise. Author and timestamps MUST be read-only.
- **FR-003**: The task dialog MUST display comments solely by creation time in ascending order, from earliest to latest.
- **FR-004**: The task dialog MUST allow an eligible user to add a comment to the task, with the existing comment content validation applied.
- **FR-005**: The system MUST record the current user as the author and set the creation time automatically when a task comment is added.
- **FR-006**: Only a task comment's author MUST be able to edit or delete that comment.
- **FR-007**: Edit and delete controls MUST NOT be offered for task comments authored by another user, and direct unauthorized attempts MUST be rejected without changing the comment.
- **FR-008**: Before a new task's first successful save, the task creation dialog MUST show the empty comments section with comment submission disabled; after that save, comment submission MUST become available in the still-open dialog.
- **FR-009**: The task dialog's comments section MUST match the subtask modal dialog's comments section in presented information, ordering, controls, empty states, and unsaved-item behavior.
- **FR-010**: The task dialog MUST lay out content in this order: task fields, subtasks section, comment list, then new-comment controls.
- **FR-011**: The comments section MUST remain fully usable at representative mobile and desktop widths without horizontal scrolling.

### Key Entities

- **Task**: A unit of work that may own many comments; deleting the task permanently removes its comments.
- **Comment**: A time-stamped note belonging to a task, with content, an author who exclusively owns its edit and delete permissions, a creation time, and an optional update time.
- **User**: An authenticated person represented by username who may author a task comment and may only modify comments they authored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of tasks opened in the task dialog display their existing comments below the subtasks section, verified with tasks having zero, one, and multiple comments.
- **SC-002**: In tests containing comments from at least two users, 100% of comments appear from earliest to latest creation time, and unauthorized comment edits and deletions succeed 0% of the time.
- **SC-003**: A user can add a comment to an open task and see it in the list within 2 seconds of submitting.
- **SC-004**: A side-by-side comparison of the task and subtask dialogs shows no differences in the comments sections' information, ordering, controls, or empty states.
- **SC-005**: The comments section is fully operable at a representative mobile width and a desktop width with zero horizontal scrolling.

## Assumptions

- The system already supports adding, editing, and deleting task comments (delivered in the initial task planning feature); this feature only restores the missing user interface in the task modal dialog.
- The existing comment content validation rules used for subtask comments apply unchanged to task comments.
- The subtask modal dialog's comments section (from the subtask modal dialog feature) is the reference design that the task dialog's comments section must match.
- Cascade deletion of comments when a task is deleted already works and is out of scope for changes.
- The task modal dialog already exists with task fields and a subtasks section; only the comments section is being added.
