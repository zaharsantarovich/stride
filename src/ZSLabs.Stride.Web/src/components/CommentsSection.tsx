import { useState } from 'react'
import type { Comment } from '../api/contracts'
import { formatLocalDateTime } from '../utils/formatLocalDateTime'
import { ConfirmationDialog } from './ConfirmationDialog'

interface CommentsSectionProps {
  comments: Comment[]
  currentUserId: number
  isMutatingComment: boolean
  disabled?: boolean
  onAddComment: (content: string) => Promise<unknown>
  onEditComment: (commentId: number, content: string) => Promise<unknown>
  onDeleteComment: (commentId: number) => Promise<unknown>
}

export function CommentsSection({ comments, currentUserId, isMutatingComment, disabled = false, onAddComment, onEditComment, onDeleteComment }: CommentsSectionProps) {
  const [newComment, setNewComment] = useState('')
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null)
  const [editingComment, setEditingComment] = useState('')
  const [pendingDeleteCommentId, setPendingDeleteCommentId] = useState<number | null>(null)

  async function handleAddComment() {
    const content = newComment.trim()

    if (content.length === 0) {
      return
    }

    try {
      await onAddComment(content)
      setNewComment('')
    } catch {
      // Keep the draft available for correction or retry.
    }
  }

  async function handleEditComment(commentId: number) {
    const content = editingComment.trim()

    if (content.length === 0) {
      return
    }

    try {
      await onEditComment(commentId, content)
      setEditingCommentId(null)
      setEditingComment('')
    } catch {
      // Keep the edit available for correction or retry.
    }
  }

  async function handleDeleteComment(commentId: number) {
    try {
      await onDeleteComment(commentId)
      setPendingDeleteCommentId(null)
    } catch {
      // The hook displays the recoverable error; keep the dialog open for retry.
    }
  }

  if (disabled) {
    return (
      <section className="mt-6 border-t border-stride-border pt-5">
        <h3 className="font-display text-2xl text-stride-ink">Comments</h3>
        <p className="mt-4 text-sm text-stride-muted">Save the task before adding comments.</p>
        <label className="mt-4 grid gap-2 text-sm font-semibold text-stride-ink">New comment<textarea className="min-h-24 rounded-xl border border-stride-border bg-stride-surface px-4 py-3 font-normal" disabled value="" readOnly /></label>
        <button className="mt-3 rounded-xl bg-stride-accent px-4 py-2 text-sm font-semibold text-white opacity-60" disabled type="button">Add comment</button>
      </section>
    )
  }

  return (
    <section className="mt-6 border-t border-stride-border pt-5">
      <h3 className="font-display text-2xl text-stride-ink">Comments</h3>
      <div className="mt-4 grid gap-3">
        {comments.map((comment) => (
          <article key={comment.id} className="rounded-xl border border-stride-border bg-stride-surface p-4">
            {editingCommentId === comment.id ? (
              <textarea className="min-h-24 w-full rounded-xl border border-stride-border bg-white px-4 py-3 text-sm text-stride-ink" value={editingComment} onChange={(event) => setEditingComment(event.target.value)} />
            ) : <p className="whitespace-pre-wrap wrap-anywhere text-sm text-stride-ink">{comment.content}</p>}
            <p className="mt-3 text-xs text-stride-muted">
              {comment.authorUsername} · Created {formatLocalDateTime(comment.createdAt)}
              {comment.updatedAt ? ` · Updated ${formatLocalDateTime(comment.updatedAt)}` : null}
            </p>
            {comment.authorId === currentUserId ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {editingCommentId === comment.id ? (
                  <>
                    <button className="rounded-lg bg-stride-accent px-3 py-2 text-xs font-semibold text-white disabled:opacity-60" disabled={isMutatingComment || editingComment.trim().length === 0} type="button" onClick={() => void handleEditComment(comment.id)}>Save comment</button>
                    <button className="rounded-lg border border-stride-border bg-white px-3 py-2 text-xs font-semibold text-stride-ink" type="button" onClick={() => { setEditingCommentId(null); setEditingComment('') }}>Cancel edit</button>
                  </>
                ) : (
                  <>
                    <button className="rounded-lg border border-stride-border bg-white px-3 py-2 text-xs font-semibold text-stride-ink" type="button" onClick={() => { setEditingCommentId(comment.id); setEditingComment(comment.content) }}>Edit</button>
                    <button className="rounded-lg border border-stride-border bg-white px-3 py-2 text-xs font-semibold text-stride-danger disabled:opacity-60" disabled={isMutatingComment} type="button" onClick={() => setPendingDeleteCommentId(comment.id)}>Delete</button>
                  </>
                )}
              </div>
            ) : null}
          </article>
        ))}
        {comments.length === 0 ? <p className="text-sm text-stride-muted">No comments yet.</p> : null}
      </div>
      <label className="mt-5 grid gap-2 text-sm font-semibold text-stride-ink">
        New comment
        <textarea className="min-h-24 rounded-xl border border-stride-border bg-white px-4 py-3 font-normal" value={newComment} onChange={(event) => setNewComment(event.target.value)} />
      </label>
      <button className="mt-3 rounded-xl bg-stride-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={isMutatingComment || newComment.trim().length === 0} type="button" onClick={() => void handleAddComment()}>
        {isMutatingComment ? 'Saving...' : 'Add comment'}
      </button>
      {pendingDeleteCommentId !== null ? (
        <ConfirmationDialog
          confirmLabel="Delete comment"
          isConfirming={isMutatingComment}
          message="This will permanently delete this comment. This action cannot be undone."
          title="Delete this comment?"
          onCancel={() => setPendingDeleteCommentId(null)}
          onConfirm={() => void handleDeleteComment(pendingDeleteCommentId)}
        />
      ) : null}
    </section>
  )
}
