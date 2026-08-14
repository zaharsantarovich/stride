import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import type { KeyboardEvent, MouseEvent, TouchEvent } from 'react'
import type { Subtask, Task } from '../api/contracts'

interface TaskCardProps {
  task: Task
  onSelect: (task: Task) => void
  onSelectSubtask: (subtask: Subtask) => void
}

export function TaskCard({ task, onSelect, onSelectSubtask }: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `task-${task.id}`,
    data: {
      taskId: task.id,
      status: task.status,
    },
  })

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelect(task)
    }
  }

  function stopCardDrag(event: MouseEvent<HTMLAnchorElement> | TouchEvent<HTMLAnchorElement>) {
    event.stopPropagation()
  }

  const orderedSubtasks = [...task.subtasks].sort(
    (left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime(),
  )

  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), opacity: isDragging ? 0.65 : 1 }}
      className="cursor-grab select-none rounded-[1.25rem] border border-stride-border bg-white p-4 shadow-sm transition hover:border-stride-accent/60 hover:shadow-board focus:outline-none focus:ring-2 focus:ring-stride-accent active:cursor-grabbing"
      {...listeners}
      {...attributes}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(task)}
      onKeyDown={handleKeyDown}
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stride-accent">{task.priority}</p>
        <h3 className="mt-2 break-words font-display text-xl text-stride-ink">{task.title}</h3>
      </div>
      <div className="mt-4 grid gap-2 text-xs text-stride-muted">
        <p>Assigned: {task.assigneeUsername ?? 'Unassigned'}</p>
      </div>
      {orderedSubtasks.length > 0 && (
        <ul className="mt-4 grid gap-1.5 text-sm text-stride-ink">
          {orderedSubtasks.map((subtask) => (
            <li key={subtask.id} className="break-words rounded-lg bg-stride-surface px-3 py-2">
              <a
                aria-label={`Open subtask ${subtask.title} from task ${task.title}`}
                className="font-semibold text-stride-accent underline decoration-1 underline-offset-4 focus:outline-none focus:ring-2 focus:ring-stride-accent"
                href={`/spaces/${task.spaceId}?subtask=${subtask.id}`}
                onClick={(event) => { event.preventDefault(); event.stopPropagation(); onSelectSubtask(subtask) }}
                onKeyDown={(event) => event.stopPropagation()}
                onMouseDown={stopCardDrag}
                onTouchStart={stopCardDrag}
              >
                {subtask.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}
