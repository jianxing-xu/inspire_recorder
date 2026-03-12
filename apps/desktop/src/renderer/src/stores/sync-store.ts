import { create } from 'zustand'

interface SyncState {
  syncing: boolean
  lastSyncAt?: string
  error?: string
  setSyncStatus: (status: { syncing: boolean; lastSyncAt?: string; error?: string }) => void
  triggerSync: () => Promise<void>
}

export const useSyncStore = create<SyncState>((set) => ({
  syncing: false,
  lastSyncAt: undefined,
  error: undefined,

  setSyncStatus: (status) => set(status),

  triggerSync: async () => {
    set({ syncing: true, error: undefined })
    try {
      await window.api['sync:trigger']()
    } catch (err) {
      set({ error: String(err) })
    } finally {
      set({ syncing: false, lastSyncAt: new Date().toISOString() })
    }
  }
}))
