import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import type { KeyboardEvent, MouseEvent, TouchEvent } from 'react'
import type { Subtask, SubtaskStatus, Task, TaskPriority } from '../api/contracts'
import { UserAvatar } from './UserAvatar'

interface TaskCardProps {
  task: Task
  onSelect: (task: Task) => void
  onSelectSubtask: (subtask: Subtask) => void
}

const priorityDotClass: Record<TaskPriority, string> = {
  Low: 'bg-stride-priority-low',
  Medium: 'bg-stride-priority-medium',
  High: 'bg-stride-priority-high',
  Critical: 'bg-stride-danger',
}

const subtaskStatusLabel: Record<SubtaskStatus, string> = {
  Todo: 'To do',
  InProgress: 'In progress',
  Done: 'Done',
}

function SubtaskStatusIcon({ status }: { status: SubtaskStatus }) {
  if (status === 'Done') {
    return (
      <svg aria-hidden="true" className="size-4 flex-none text-stride-accent" viewBox="0 0 16 16">
        <circle cx="8" cy="8" r="7" fill="currentColor" />
        <path d="M4.8 8.2l2.1 2.1 4.3-4.4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }

  if (status === 'InProgress') {
    return (
      <svg aria-hidden="true" className="size-4 flex-none text-stride-accent" viewBox="0 0 16 16">
        <circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8 3.6 A4.4 4.4 0 0 1 8 12.4 Z" fill="currentColor" />
      </svg>
    )
  }

  return (
    <svg aria-hidden="true" className="size-4 flex-none text-stride-subtle" viewBox="0 0 16 16">
      <circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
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
  const doneSubtaskCount = orderedSubtasks.filter((subtask) => subtask.status === 'Done').length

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
      <div className="flex items-center justify-between gap-2">
        <p className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${task.priority === 'Critical' ? 'text-stride-danger' : 'text-stride-muted'}`}>
          <span aria-hidden="true" className={`size-2 rounded-full ${priorityDotClass[task.priority]}`} />
          <span className="sr-only">Priority: </span>
          {task.priority}
        </p>
        {orderedSubtasks.length > 0 && (
          <p className="inline-flex items-center gap-1.5 text-xs tabular-nums text-stride-muted" title={`${doneSubtaskCount} of ${orderedSubtasks.length} subtasks done`}>
            <span aria-hidden="true" className="h-1 w-11 overflow-hidden rounded-full bg-stride-border/50">
              <span className="block h-full bg-stride-accent" style={{ width: `${(doneSubtaskCount / orderedSubtasks.length) * 100}%` }} />
            </span>
            {doneSubtaskCount}/{orderedSubtasks.length}
            <span className="sr-only"> subtasks done</span>
          </p>
        )}
      </div>
      <h3 className="mt-2 break-words font-display text-lg font-semibold leading-snug text-stride-ink">{task.title}</h3>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-stride-muted">
        <UserAvatar userId={task.assigneeId} username={task.assigneeUsername} />
        {task.assigneeUsername ? (
          <span>
            <span className="sr-only">Assigned to </span>
            {task.assigneeUsername}
          </span>
        ) : 'Unassigned'}
      </p>
      {orderedSubtasks.length > 0 && (
        <ul className="mt-3 grid gap-0.5 border-t border-stride-border/60 pt-2 text-[13px] leading-snug">
          {orderedSubtasks.map((subtask) => (
            <li key={subtask.id}>
              <a
                aria-label={`Open subtask ${subtask.title} from task ${task.title}. Status: ${subtaskStatusLabel[subtask.status]}. ${subtask.assigneeUsername ? `Assigned to ${subtask.assigneeUsername}` : 'Unassigned'}`}
                className="group flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-stride-panel focus:outline-none focus:ring-2 focus:ring-stride-accent"
                href={`/spaces/${task.spaceId}?subtask=${subtask.id}`}
                onClick={(event) => { event.preventDefault(); event.stopPropagation(); onSelectSubtask(subtask) }}
                onKeyDown={(event) => event.stopPropagation()}
                onMouseDown={stopCardDrag}
                onTouchStart={stopCardDrag}
              >
                <SubtaskStatusIcon status={subtask.status} />
                <span
                  className={`min-w-0 flex-1 break-words ${
                    subtask.status === 'Done'
                      ? 'text-stride-muted/80 line-through'
                      : 'text-stride-ink decoration-stride-subtle underline-offset-[3px] group-hover:underline'
                  }`}
                >
                  {subtask.title}
                </span>
                <UserAvatar userId={subtask.assigneeId} username={subtask.assigneeUsername} size="sm" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}
