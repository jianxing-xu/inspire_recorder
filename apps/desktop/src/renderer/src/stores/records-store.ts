import { create } from 'zustand'
import type { Record, RecordListOptions, PeriodFilter } from '@inspire-recorder/shared'

interface RecordsState {
  records: Record[]
  selectedRecord: Record | null
  period: PeriodFilter
  keyword: string
  loading: boolean
  setPeriod: (period: PeriodFilter) => void
  setKeyword: (keyword: string) => void
  setSelectedRecord: (record: Record | null) => void
  fetchRecords: () => Promise<void>
  createRecord: (input: Parameters<Window['api']['record:create']>[0]) => Promise<Record>
  updateRecord: (input: Parameters<Window['api']['record:update']>[0]) => Promise<Record>
  deleteRecord: (id: string) => Promise<void>
}

export const useRecordsStore = create<RecordsState>((set, get) => ({
  records: [],
  selectedRecord: null,
  period: 'today',
  keyword: '',
  loading: false,

  setPeriod: (period) => {
    set({ period })
    get().fetchRecords()
  },

  setKeyword: (keyword) => {
    set({ keyword })
  },

  setSelectedRecord: (record) => set({ selectedRecord: record }),

  fetchRecords: async () => {
    const { period, keyword } = get()
    set({ loading: true })
    try {
      const options: RecordListOptions = { period, limit: 200 }
      if (keyword.trim()) options.keyword = keyword.trim()
      const records = await window.api['record:list'](options)
      set({ records })
    } finally {
      set({ loading: false })
    }
  },

  createRecord: async (input) => {
    const record = await window.api['record:create'](input)
    await get().fetchRecords()
    return record
  },

  updateRecord: async (input) => {
    const record = await window.api['record:update'](input)
    set((state) => ({
      records: state.records.map((r) => (r.id === record.id ? record : r)),
      selectedRecord: state.selectedRecord?.id === record.id ? record : state.selectedRecord
    }))
    return record
  },

  deleteRecord: async (id) => {
    await window.api['record:delete'](id)
    set((state) => ({
      records: state.records.filter((r) => r.id !== id),
      selectedRecord: state.selectedRecord?.id === id ? null : state.selectedRecord
    }))
  }
}))
