import { useState } from 'react'
import { ApiError } from '../api/client'
import type { Comment, Task } from '../api/contracts'
import { createTaskComment, deleteComment, updateComment } from '../api/tasks'

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError || error instanceof Error ? error.message : fallback
}

function sortComments(comments: Comment[]) {
  return [...comments].sort((left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime())
}

export function useTaskComments(task: Task | null, refreshTasks: () => Promise<Task[]>) {
  const [comments, setComments] = useState<Comment[]>(() => sortComments(task?.comments ?? []))
  const [isMutatingComment, setIsMutatingComment] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function resyncComments() {
    if (task === null) {
      return
    }

    try {
      const refreshedTasks = await refreshTasks()
      const refreshedTask = refreshedTasks.find((candidate) => candidate.id === task.id)
      setComments(sortComments(refreshedTask?.comments ?? []))
    } catch {
      // Keep the current list if the refresh itself fails; the mutation error stays visible.
    }
  }

  async function addComment(content: string) {
    if (task === null) {
      throw new Error('Save the task before adding comments.')
    }

    setIsMutatingComment(true)

    try {
      const created = await createTaskComment(task.id, { content })
      setComments((current) => sortComments([...current, created]))
      await refreshTasks()
      setErrorMessage(null)
      return created
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Unable to add comment.'))
      throw error
    } finally {
      setIsMutatingComment(false)
    }
  }

  async function editComment(commentId: number, content: string) {
    setIsMutatingComment(true)

    try {
      const updated = await updateComment(commentId, { content })
      setComments((current) => sortComments(current.map((comment) => comment.id === updated.id ? updated : comment)))
      await refreshTasks()
      setErrorMessage(null)
      return updated
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Unable to update comment.'))

      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
        await resyncComments()
      }

      throw error
    } finally {
      setIsMutatingComment(false)
    }
  }

  async function removeComment(commentId: number) {
    setIsMutatingComment(true)

    try {
      await deleteComment(commentId)
      setComments((current) => current.filter((comment) => comment.id !== commentId))
      await refreshTasks()
      setErrorMessage(null)
    } catch (error) {
      setErrorMessage(getErrorMessage(error, 'Unable to delete comment.'))

      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
        await resyncComments()
      }

      throw error
    } finally {
      setIsMutatingComment(false)
    }
  }

  return {
    comments,
    isMutatingComment,
    errorMessage,
    addComment,
    editComment,
    removeComment,
  }
}
