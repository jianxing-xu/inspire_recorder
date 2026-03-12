/// <reference types="vite/client" />
import type { WindowApi } from '@inspire-recorder/shared'

declare global {
  interface Window {
    api: WindowApi
    overlayApi: {
      record: (sourceApp?: string) => Promise<unknown>
      dismiss: () => Promise<void>
      onAnimateIn?: (callback: () => void) => () => void
      onReset?: (callback: () => void) => () => void
    }
    electron: {
      ipcRenderer: unknown
    }
  }
}
