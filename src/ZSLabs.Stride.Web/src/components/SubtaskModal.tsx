import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import type { CreateSubtaskRequest, RegularUserLookup, Space, Subtask, SubtaskStatus, UpdateSubtaskRequest } from '../api/contracts'
import { useSubtask } from '../hooks/useSubtask'
import { fromDateInput, toDateInput } from '../utils/dateOnly'
import { formatLocalDateTime } from '../utils/formatLocalDateTime'
import { CommentsSection } from './CommentsSection'
import { ConfirmationDialog } from './ConfirmationDialog'
import { ModalShell } from './ModalShell'

interface SubtaskModalProps {
  subtaskId: number | null
  parentTaskId: number
  space: Space
  currentUser: RegularUserLookup
  regularUsers: RegularUserLookup[]
  onDismiss: () => void
  onDeleted: () => void
  onOpenParent: () => void
  onRefreshTasks: () => Promise<unknown>
}

interface SubtaskEditorProps extends Omit<SubtaskModalProps, 'subtaskId' | 'parentTaskId' | 'onRefreshTasks'> {
  subtask: Subtask
  errorMessage: string | null
  isSaving: boolean
  isDeleting: boolean
  isMutatingComment: boolean
  onSave: (request: UpdateSubtaskRequest) => Promise<unknown>
  onDelete: () => Promise<void>
  onAddComment: (content: string) => Promise<unknown>
  onEditComment: (commentId: number, content: string) => Promise<unknown>
  onDeleteComment: (commentId: number) => Promise<void>
}

const subtaskStatuses: SubtaskStatus[] = ['Todo', 'InProgress', 'Done']

interface SubtaskCreateEditorProps extends Omit<SubtaskModalProps, 'subtaskId' | 'onDeleted' | 'onOpenParent' | 'onRefreshTasks'> {
  errorMessage: string | null
  isSaving: boolean
  onCreate: (request: CreateSubtaskRequest) => Promise<unknown>
}

function SubtaskCreateEditor({ parentTaskId, space, currentUser, regularUsers, errorMessage, isSaving, onDismiss, onCreate }: SubtaskCreateEditorProps) {
  const titleId = useId()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [status, setStatus] = useState<SubtaskStatus>('Todo')
  const [assigneeId, setAssigneeId] = useState<number | null>(null)
  const [dueDate, setDueDate] = useState('')
  const assigneeOptions = space.isPublic ? regularUsers : [currentUser]

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    try {
      await onCreate({
        title: title.trim(),
        description: description.trim() || null,
        status,
        assigneeId,
        dueDate: fromDateInput(dueDate),
      })
    } catch {
      // The hook keeps this draft and exposes the recoverable error.
    }
  }

  return (
    <ModalShell
      labelledBy={titleId}
      onDismiss={onDismiss}
      onSubmit={(event) => void handleSubmit(event)}
      header={(
        <>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-stride-accent">Create subtask · Parent task {parentTaskId}</p>
            <h2 id={titleId} className="mt-2 font-display text-3xl text-stride-ink">New subtask</h2>
          </div>
          <div className="flex gap-2">
            <button className="rounded-xl border border-stride-border bg-white px-4 py-2 text-sm font-semibold text-stride-ink" type="button" onClick={onDismiss}>Cancel</button>
            <button className="rounded-xl bg-stride-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={isSaving} type="submit">{isSaving ? 'Saving...' : 'Create subtask'}</button>
          </div>
        </>
      )}
    >
          {errorMessage ? <p className="mb-5 rounded-xl border border-stride-danger/30 bg-stride-surface px-4 py-3 text-sm text-stride-danger">{errorMessage}</p> : null}
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm font-semibold text-stride-ink md:col-span-2">Title<input className="rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" required value={title} onChange={(event) => setTitle(event.target.value)} /></label>
            <label className="grid gap-2 text-sm font-semibold text-stride-ink">Status<select className="rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" value={status} onChange={(event) => setStatus(event.target.value as SubtaskStatus)}>{subtaskStatuses.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
            <label className="grid gap-2 text-sm font-semibold text-stride-ink">Assignee<select className="rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" value={assigneeId ?? ''} onChange={(event) => setAssigneeId(event.target.value === '' ? null : Number(event.target.value))}><option value="">Unassigned</option>{assigneeOptions.map((user) => <option key={user.id} value={user.id}>{user.username}</option>)}</select></label>
            <label className="grid gap-2 text-sm font-semibold text-stride-ink">Due date<input className="rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
            <label className="grid gap-2 text-sm font-semibold text-stride-ink md:col-span-2">Description<textarea className="min-h-28 rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" value={description} onChange={(event) => setDescription(event.target.value)} /></label>
          </div>
          <CommentsSection comments={[]} currentUserId={currentUser.id} disabled isMutatingComment={false} onAddComment={() => Promise.resolve()} onEditComment={() => Promise.resolve()} onDeleteComment={() => Promise.resolve()} />
    </ModalShell>
  )
}

function SubtaskEditor({ subtask, space, currentUser, regularUsers, errorMessage, isSaving, isDeleting, isMutatingComment, onDismiss, onDeleted, onOpenParent, onSave, onDelete, onAddComment, onEditComment, onDeleteComment }: SubtaskEditorProps) {
  const titleId = useId()
  const [title, setTitle] = useState(subtask.title)
  const [description, setDescription] = useState(subtask.description ?? '')
  const [status, setStatus] = useState<SubtaskStatus>(subtask.status)
  const [assigneeId, setAssigneeId] = useState<number | null>(subtask.assigneeId)
  const [dueDate, setDueDate] = useState(toDateInput(subtask.dueDate))
  const [isDeleteConfirmationOpen, setIsDeleteConfirmationOpen] = useState(false)
  const assigneeOptions = space.isPublic ? regularUsers : [currentUser]

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    try {
      await onSave({
        title: title.trim(),
        description: description.trim() || null,
        status,
        assigneeId,
        dueDate: fromDateInput(dueDate),
      })
    } catch {
      // The hook keeps the error visible while this draft remains intact.
    }
  }

  async function handleDelete() {
    try {
      await onDelete()
      setIsDeleteConfirmationOpen(false)
      onDeleted()
    } catch {
      // The hook displays the recoverable error in this modal.
    }
  }

  return (
    <ModalShell
      labelledBy={titleId}
      onDismiss={onDismiss}
      onSubmit={(event) => void handleSubmit(event)}
      header={(
        <>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-stride-accent">Edit subtask</p>
            <h2 id={titleId} className="mt-2 font-display text-3xl text-stride-ink">{subtask.title}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="rounded-xl border border-stride-border bg-white px-4 py-2 text-sm font-semibold text-stride-accent" type="button" onClick={onOpenParent}>Open parent task</button>
            <button className="rounded-xl border border-stride-border bg-white px-4 py-2 text-sm font-semibold text-stride-danger disabled:opacity-60" disabled={isDeleting || isSaving} type="button" onClick={() => setIsDeleteConfirmationOpen(true)}>
              {isDeleting ? 'Deleting...' : 'Delete'}
            </button>
            <button className="rounded-xl border border-stride-border bg-white px-4 py-2 text-sm font-semibold text-stride-ink" type="button" onClick={onDismiss}>Cancel</button>
            <button className="rounded-xl bg-stride-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={isSaving || isDeleting} type="submit">
              {isSaving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </>
      )}
    >
          {errorMessage ? <p className="mb-5 rounded-xl border border-stride-danger/30 bg-stride-surface px-4 py-3 text-sm text-stride-danger">{errorMessage}</p> : null}
          <div className="grid gap-4 md:grid-cols-2">
            <label className="grid gap-2 text-sm font-semibold text-stride-ink md:col-span-2">
              Title
              <input className="rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" required value={title} onChange={(event) => setTitle(event.target.value)} />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-stride-ink">
              Status
              <select className="rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" value={status} onChange={(event) => setStatus(event.target.value as SubtaskStatus)}>
                {subtaskStatuses.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-semibold text-stride-ink">
              Assignee
              <select className="rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" value={assigneeId ?? ''} onChange={(event) => setAssigneeId(event.target.value === '' ? null : Number(event.target.value))}>
                <option value="">Unassigned</option>
                {assigneeOptions.map((user) => <option key={user.id} value={user.id}>{user.username}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-semibold text-stride-ink">
              Due date
              <input className="rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </label>
            <div className="grid gap-2 text-sm font-semibold text-stride-ink">
              Author
              <p className="rounded-xl border border-stride-border bg-stride-surface px-4 py-3 font-normal">{subtask.authorUsername}</p>
            </div>
            <div className="grid gap-2 text-sm font-semibold text-stride-ink">
              Created at
              <p className="rounded-xl border border-stride-border bg-stride-surface px-4 py-3 font-normal">{formatLocalDateTime(subtask.createdAt)}</p>
            </div>
            <div className="grid gap-2 text-sm font-semibold text-stride-ink">
              Updated at
              <p className="rounded-xl border border-stride-border bg-stride-surface px-4 py-3 font-normal">{subtask.updatedAt ? formatLocalDateTime(subtask.updatedAt) : 'Not updated'}</p>
            </div>
            <label className="grid gap-2 text-sm font-semibold text-stride-ink md:col-span-2">
              Description
              <textarea className="min-h-28 rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" value={description} onChange={(event) => setDescription(event.target.value)} />
            </label>
          </div>
          <CommentsSection comments={subtask.comments} currentUserId={currentUser.id} isMutatingComment={isMutatingComment} onAddComment={onAddComment} onEditComment={onEditComment} onDeleteComment={onDeleteComment} />
          {isDeleteConfirmationOpen ? (
            <ConfirmationDialog
              confirmLabel="Delete subtask"
              isConfirming={isDeleting}
              message={`This will permanently delete “${subtask.title}” and all of its comments. This action cannot be undone.`}
              title="Delete this subtask?"
              onCancel={() => setIsDeleteConfirmationOpen(false)}
              onConfirm={() => void handleDelete()}
            />
          ) : null}
    </ModalShell>
  )
}

export function SubtaskModal({ subtaskId, parentTaskId, onRefreshTasks, onDismiss, ...props }: SubtaskModalProps) {
  const { subtask, isLoading, isSaving, isDeleting, isMutatingComment, errorMessage, reload, create, save, remove, addComment, editComment, removeComment } = useSubtask(subtaskId, parentTaskId, onRefreshTasks)

  if (subtaskId === null && subtask === null) {
    return <SubtaskCreateEditor parentTaskId={parentTaskId} space={props.space} currentUser={props.currentUser} regularUsers={props.regularUsers} errorMessage={errorMessage} isSaving={isSaving} onDismiss={onDismiss} onCreate={create} />
  }

  if (isLoading || subtask === null) {
    return (
      <ModalShell
        onDismiss={onDismiss}
        header={(
          <>
            <h2 className="font-display text-3xl text-stride-ink">Subtask</h2>
            <button className="rounded-xl border border-stride-border bg-white px-4 py-2 text-sm font-semibold text-stride-ink" type="button" onClick={onDismiss}>Close</button>
          </>
        )}
      >
            {isLoading ? <p className="text-sm text-stride-muted">Loading subtask...</p> : null}
            {!isLoading && errorMessage ? (
              <div className="grid justify-items-start gap-4">
                <p className="rounded-xl border border-stride-danger/30 bg-stride-surface px-4 py-3 text-sm text-stride-danger">{errorMessage}</p>
                <button className="rounded-xl bg-stride-accent px-4 py-2 text-sm font-semibold text-white" type="button" onClick={() => void reload()}>Retry</button>
              </div>
            ) : null}
      </ModalShell>
    )
  }

  return <SubtaskEditor key={`${subtask.id}-${subtask.updatedAt ?? 'new'}`} subtask={subtask} errorMessage={errorMessage} isSaving={isSaving} isDeleting={isDeleting} isMutatingComment={isMutatingComment} onDismiss={onDismiss} onSave={save} onDelete={remove} onAddComment={addComment} onEditComment={editComment} onDeleteComment={removeComment} {...props} />
}