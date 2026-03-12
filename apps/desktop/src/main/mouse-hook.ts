import { BrowserWindow, dialog, screen } from 'electron'

type OverlayCallback = (x: number, y: number, text?: string) => void

const DRAG_DISTANCE_THRESHOLD = 10
const DRAG_TIME_THRESHOLD_MS = 100
const DOUBLE_CLICK_INTERVAL_MS = 500
const DOUBLE_CLICK_DISTANCE = 5
const COOLDOWN_MS = 300

let hookActive = false
let pendingText = ''
let uioHook: typeof import('uiohook-napi') | null = null
let getSelectedTextFn: (() => string) | null = null

let dragStart: { x: number; y: number; time: number } | null = null
let lastClickTime = 0
let lastClickX = 0
let lastClickY = 0
let lastTriggerTime = 0
let selectionTimer: ReturnType<typeof setTimeout> | null = null

const HOOK_STOP_DELAY_MS = 50
const HOOK_RESTART_DELAY_MS = 80

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

async function readSelectedTextAsync(): Promise<string> {
  if (!getSelectedTextFn) return ''

  // node-get-selected-text internally simulates Ctrl+C via SendInput (enigo).
  // uiohook's WH_KEYBOARD_LL hook intercepts these simulated keystrokes,
  // which can leave modifier keys stuck and break all system shortcuts.
  // Temporarily stop the hook so SendInput runs without interference.
  if (uioHook) {
    try {
      uioHook.uIOhook.stop()
    } catch { }
    await delay(HOOK_STOP_DELAY_MS)
  }

  try {
    const text = getSelectedTextFn()
    await delay(HOOK_RESTART_DELAY_MS)
    return text
  } catch {
    return ''
  } finally {
    if (uioHook && hookActive) {
      try {
        uioHook.uIOhook.start()
      } catch { }
    }
  }
}

export async function checkAccessibilityPermission(): Promise<boolean> {
  if (process.platform !== 'darwin') return true

  try {
    const { systemPreferences } = await import('electron')
    const trusted = systemPreferences.isTrustedAccessibilityClient(false)
    if (!trusted) {
      const response = await dialog.showMessageBox({
        type: 'info',
        title: 'Accessibility 权限',
        message: 'Inspire Recorder 需要 Accessibility 权限才能读取选中文字',
        detail: '请前往 系统设置 → 隐私与安全性 → 辅助功能，将 Inspire Recorder 添加到允许列表。',
        buttons: ['打开系统设置', '跳过'],
        defaultId: 0
      })

      if (response.response === 0) {
        systemPreferences.isTrustedAccessibilityClient(true)
      }
      return false
    }
    return true
  } catch {
    return false
  }
}

function isOwnWindowFocused(): boolean {
  return BrowserWindow.getAllWindows().some(
    (win) => !win.isDestroyed() && win.isFocused()
  )
}

type OverlayBounds = { x: number; y: number; width: number; height: number }

export function startMouseHook(
  onTextSelected: OverlayCallback,
  onDismiss: () => void,
  getOverlayBounds?: () => OverlayBounds | null
): void {
  try {
    uioHook = require('uiohook-napi')
  } catch (err) {
    throw new Error(`uiohook-napi not available: ${err}`)
  }

  try {
    const mod = require('node-get-selected-text')
    getSelectedTextFn = mod.getSelectedText
  } catch (err) {
    console.warn('[MouseHook] node-get-selected-text not available:', err)
  }

  hookActive = true

  uioHook!.uIOhook.on('mousedown', (event) => {
    if (!hookActive) return
    if (event.button !== 1) return
    dragStart = { x: event.x, y: event.y, time: Date.now() }
  })

  uioHook!.uIOhook.on('mouseup', (event) => {
    if (!hookActive) return
    if (event.button !== 1 || !dragStart) return

    const physX = event.x
    const physY = event.y
    const dx = Math.abs(physX - dragStart.x)
    const dy = Math.abs(physY - dragStart.y)
    const distance = Math.sqrt(dx * dx + dy * dy)
    const elapsed = Date.now() - dragStart.time

    dragStart = null

    const isDrag = distance >= DRAG_DISTANCE_THRESHOLD && elapsed >= DRAG_TIME_THRESHOLD_MS

    const clickDist = Math.sqrt(
      (physX - lastClickX) ** 2 + (physY - lastClickY) ** 2
    )
    const clickInterval = Date.now() - lastClickTime
    const isDoubleClick =
      clickInterval < DOUBLE_CLICK_INTERVAL_MS && clickDist < DOUBLE_CLICK_DISTANCE

    lastClickTime = Date.now()
    lastClickX = physX
    lastClickY = physY

    if (!isDrag && !isDoubleClick) {
      setTimeout(onDismiss, 100)
      return
    }

    const now = Date.now()
    if (now - lastTriggerTime < COOLDOWN_MS) return
    lastTriggerTime = now

    const cursorPt = screen.getCursorScreenPoint()
    if (isOwnWindowFocused()) return

    const selectDelay = isDoubleClick ? 120 : 80
    selectionTimer = setTimeout(async () => {
      selectionTimer = null
      const text = await readSelectedTextAsync()
      const kind = isDoubleClick ? 'double-click' : 'drag'
      console.log(`[MouseHook] ${kind} select, len=${text.length}, hex=${Buffer.from(text).toString('hex').slice(0, 40)}`)
      if (text && text.trim().length > 0) {
        pendingText = text.trim()
        onTextSelected(cursorPt.x, cursorPt.y, pendingText)
      }
    }, selectDelay)
  })

  uioHook!.uIOhook.start()
  console.log('[MouseHook] Started')
}

export function stopMouseHook(): void {
  hookActive = false
  if (uioHook) {
    try {
      uioHook.uIOhook.stop()
    } catch {
      // ignore
    }
  }
}

export function getPendingText(): string {
  return pendingText
}

export function clearPendingText(): void {
  pendingText = ''
}
