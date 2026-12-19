import { dayOf, startOfDay } from '../../lib/dates'
import { newId } from '../../lib/ids'
import { completeTask } from '../../lib/tasks'
import type { Task } from '../../lib/types'
import { destroy, save } from '../../db/store'
import { toast } from '../../app/overlay'

export const newTask = (patch: Partial<Task> & { id: string; title: string }): Task => ({
  notes: '', status: 'todo', priority: 0, hasTime: false, checklist: [], tags: [], links: [], order: Date.now(), ...patch,
})

/** Tick or untick. Repeating tasks leave their next occurrence behind. */
export async function toggleDone(task: Task) {
  if (task.status === 'done') {
    await save('tasks', { ...task, status: 'todo', doneAt: undefined })
    return
  }
  const { done, next } = completeTask(task, Date.now(), newId)
  if (await save('tasks', done, ...(next ? [next] : []))) {
    toast('Done', {
      label: 'Undo',
      run: () => {
        void save('tasks', task)
        if (next) void destroy('tasks', next.id)
      },
    })
  }
}

export const moveToDay = (task: Task, day: number) =>
  save('tasks', {
    ...task,
    status: 'todo',
    star: undefined,
    dueAt: startOfDay(day) + (task.dueAt !== undefined && task.hasTime ? task.dueAt - startOfDay(dayOf(task.dueAt)) : 0),
  })
