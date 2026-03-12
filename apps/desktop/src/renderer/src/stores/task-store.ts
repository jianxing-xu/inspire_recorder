import { create } from 'zustand'
import type { TaskItem } from '@inspire-recorder/shared'

interface TaskState {
  tasks: TaskItem[]
  setTasks: (tasks: TaskItem[]) => void
  fetchTasks: () => Promise<void>
}

export const useTaskStore = create<TaskState>((set) => ({
  tasks: [],

  setTasks: (tasks) => set({ tasks }),

  fetchTasks: async () => {
    const tasks = await window.api['task:list']()
    set({ tasks })
  }
}))
