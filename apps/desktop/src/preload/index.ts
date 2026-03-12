import { contextBridge, ipcRenderer } from 'electron'
import type { WindowApi, TaskItem } from '@inspire-recorder/shared'

const api: WindowApi = {
  'record:create': (input) => ipcRenderer.invoke('record:create', input),
  'record:list': (options) => ipcRenderer.invoke('record:list', options),
  'record:get': (id) => ipcRenderer.invoke('record:get', id),
  'record:update': (input) => ipcRenderer.invoke('record:update', input),
  'record:delete': (id) => ipcRenderer.invoke('record:delete', id),
  'record:stats': (period) => ipcRenderer.invoke('record:stats', period),

  'task:list': (status) => ipcRenderer.invoke('task:list', status),

  'settings:get': (key) => ipcRenderer.invoke('settings:get', key),
  'settings:set': (key, value) => ipcRenderer.invoke('settings:set', key, value),
  'settings:get-all': () => ipcRenderer.invoke('settings:get-all'),

  'sync:push': (delta) => ipcRenderer.invoke('sync:push', delta),
  'sync:pull': () => ipcRenderer.invoke('sync:pull'),
  'sync:trigger': () => ipcRenderer.invoke('sync:trigger'),

  onTaskQueueUpdate: (callback) => {
    const handler = (_: Electron.IpcRendererEvent, tasks: TaskItem[]) => callback(tasks)
    ipcRenderer.on('task-queue-update', handler)
    return () => ipcRenderer.removeListener('task-queue-update', handler)
  },

  onSyncStatusUpdate: (callback) => {
    const handler = (_: Electron.IpcRendererEvent, status: { syncing: boolean; lastSyncAt?: string; error?: string }) => callback(status)
    ipcRenderer.on('sync-status-update', handler)
    return () => ipcRenderer.removeListener('sync-status-update', handler)
  }
}

contextBridge.exposeInMainWorld('api', api)

// Overlay-specific API
contextBridge.exposeInMainWorld('overlayApi', {
  record: (sourceApp?: string) => {
    ipcRenderer.invoke('overlay:record', { sourceApp })
  },
  dismiss: () => ipcRenderer.invoke('overlay:dismiss'),
  onAnimateIn: (callback: () => void) => {
    const handler = (): void => callback()
    ipcRenderer.on('overlay:animate-in', handler)
    return () => ipcRenderer.removeListener('overlay:animate-in', handler)
  },
  onReset: (callback: () => void) => {
    const handler = (): void => callback()
    ipcRenderer.on('overlay:reset', handler)
    return () => ipcRenderer.removeListener('overlay:reset', handler)
  }
})
