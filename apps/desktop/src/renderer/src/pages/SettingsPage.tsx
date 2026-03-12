import { useState, useEffect } from 'react'
import type { PeriodType, AppSettings } from '@inspire-recorder/shared'

interface Props {
  onBack: () => void
}

const SUMMARY_OPTIONS: { value: PeriodType; label: string }[] = [
  { value: 'daily', label: '每日总结' },
  { value: '3day', label: '3日总结' },
  { value: 'weekly', label: '每周总结' },
  { value: 'biweekly', label: '半月总结' },
  { value: 'monthly', label: '月度总结' },
  { value: 'quarterly', label: '季度总结' },
  { value: 'yearly', label: '年度总结' }
]

export function SettingsPage({ onBack }: Props): JSX.Element {
  const [settings, setSettings] = useState<AppSettings>({})
  const [saving, setSaving] = useState(false)
  const [loginMode, setLoginMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState('')
  const [subscriptions, setSubscriptions] = useState<PeriodType[]>([])

  useEffect(() => {
    window.api['settings:get-all']().then((s) => {
      setSettings(s)
      const subs = s.summary_subscriptions
      if (subs) {
        try {
          setSubscriptions(JSON.parse(subs) as PeriodType[])
        } catch {
          setSubscriptions([])
        }
      }
    })
  }, [])

  const saveSetting = async (key: keyof AppSettings, value: string): Promise<void> => {
    await window.api['settings:set'](key, value)
    setSettings((prev) => ({ ...prev, [key]: value }))
  }

  const handleToggleSubscription = (period: PeriodType): void => {
    const MAX_SUBS = 3
    setSubscriptions((prev) => {
      if (prev.includes(period)) {
        return prev.filter((p) => p !== period)
      } else if (prev.length < MAX_SUBS) {
        return [...prev, period]
      }
      return prev
    })
  }

  const handleSaveSubscriptions = async (): Promise<void> => {
    await saveSetting('summary_subscriptions', JSON.stringify(subscriptions))
  }

  const handleAuth = async (): Promise<void> => {
    const serverUrl = settings.server_url ?? 'http://localhost:3000'
    setAuthLoading(true)
    setAuthError('')
    try {
      const endpoint = loginMode === 'login' ? '/api/auth/login' : '/api/auth/register'
      const res = await fetch(`${serverUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
      const data = (await res.json()) as { access_token?: string; message?: string }
      if (res.ok && data.access_token) {
        await saveSetting('auth_token', data.access_token)
        await saveSetting('user_email', email)
      } else {
        setAuthError(data.message ?? '操作失败')
      }
    } catch (err) {
      setAuthError(String(err))
    } finally {
      setAuthLoading(false)
    }
  }

  const handleLogout = async (): Promise<void> => {
    await saveSetting('auth_token', '')
    await saveSetting('user_email', '')
    setSettings((prev) => ({ ...prev, auth_token: undefined, user_email: undefined }))
  }

  const handleSaveAll = async (): Promise<void> => {
    setSaving(true)
    try {
      if (settings.server_url !== undefined) await saveSetting('server_url', settings.server_url)
      if (settings.llm_provider !== undefined) await saveSetting('llm_provider', settings.llm_provider)
      if (settings.llm_api_key !== undefined) await saveSetting('llm_api_key', settings.llm_api_key)
      if (settings.llm_base_url !== undefined) await saveSetting('llm_base_url', settings.llm_base_url)
      if (settings.llm_model !== undefined) await saveSetting('llm_model', settings.llm_model)
      if (settings.hotkey !== undefined) await saveSetting('hotkey', settings.hotkey)
      await handleSaveSubscriptions()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      <header className="flex items-center gap-3 px-4 py-3 bg-white border-b border-gray-100">
        <button onClick={onBack} className="text-sm text-indigo-500 hover:text-indigo-700">
          ← 返回
        </button>
        <h1 className="text-sm font-semibold text-gray-800">设置</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Account */}
        <section className="bg-white rounded-xl p-4 border border-gray-100">
          <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">账号</h2>
          {settings.auth_token ? (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-700">{settings.user_email}</p>
                <p className="text-xs text-green-500 mt-0.5">已登录</p>
              </div>
              <button onClick={handleLogout} className="text-xs text-red-400 hover:text-red-600">退出登录</button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-2">
                <button
                  onClick={() => setLoginMode('login')}
                  className={`text-xs px-3 py-1.5 rounded-lg ${loginMode === 'login' ? 'bg-indigo-500 text-white' : 'text-gray-500 border border-gray-200'}`}
                >登录</button>
                <button
                  onClick={() => setLoginMode('register')}
                  className={`text-xs px-3 py-1.5 rounded-lg ${loginMode === 'register' ? 'bg-indigo-500 text-white' : 'text-gray-500 border border-gray-200'}`}
                >注册</button>
              </div>
              <input
                type="email"
                placeholder="邮箱"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
              />
              <input
                type="password"
                placeholder="密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
              />
              {authError && <p className="text-xs text-red-500">{authError}</p>}
              <button
                onClick={handleAuth}
                disabled={authLoading}
                className="w-full py-2 text-sm bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 disabled:opacity-50"
              >
                {authLoading ? '请稍候...' : loginMode === 'login' ? '登录' : '注册'}
              </button>
            </div>
          )}
        </section>

        {/* Server */}
        <section className="bg-white rounded-xl p-4 border border-gray-100">
          <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">服务器</h2>
          <input
            type="text"
            placeholder="服务器地址 (例: http://localhost:3000)"
            value={settings.server_url ?? ''}
            onChange={(e) => setSettings((p) => ({ ...p, server_url: e.target.value }))}
            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
          />
        </section>

        {/* LLM Config */}
        <section className="bg-white rounded-xl p-4 border border-gray-100">
          <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">本地 LLM 备用配置</h2>
          <div className="space-y-2">
            <select
              value={settings.llm_provider ?? 'anthropic'}
              onChange={(e) => setSettings((p) => ({ ...p, llm_provider: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI</option>
              <option value="custom">自定义 OpenAI 兼容</option>
            </select>
            <input
              type="password"
              placeholder="API Key"
              value={settings.llm_api_key ?? ''}
              onChange={(e) => setSettings((p) => ({ ...p, llm_api_key: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
            {settings.llm_provider === 'custom' && (
              <input
                type="text"
                placeholder="Base URL (例: https://api.custom.com/v1)"
                value={settings.llm_base_url ?? ''}
                onChange={(e) => setSettings((p) => ({ ...p, llm_base_url: e.target.value }))}
                className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
              />
            )}
            <input
              type="text"
              placeholder="模型名称 (留空使用默认)"
              value={settings.llm_model ?? ''}
              onChange={(e) => setSettings((p) => ({ ...p, llm_model: e.target.value }))}
              className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
          </div>
        </section>

        {/* Hotkey */}
        <section className="bg-white rounded-xl p-4 border border-gray-100">
          <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">快捷键</h2>
          <input
            type="text"
            placeholder="CmdOrCtrl+Shift+R"
            value={settings.hotkey ?? ''}
            onChange={(e) => setSettings((p) => ({ ...p, hotkey: e.target.value }))}
            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300"
          />
          <p className="text-xs text-gray-400 mt-1">Accessibility 权限不可用时的备用快捷键</p>
        </section>

        {/* Summary Subscriptions */}
        <section className="bg-white rounded-xl p-4 border border-gray-100">
          <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
            总结订阅 <span className="normal-case font-normal">（最多3项）</span>
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {SUMMARY_OPTIONS.map((opt) => {
              const selected = subscriptions.includes(opt.value)
              const maxReached = !selected && subscriptions.length >= 3
              return (
                <button
                  key={opt.value}
                  onClick={() => handleToggleSubscription(opt.value)}
                  disabled={maxReached}
                  className={`text-sm py-2 px-3 rounded-lg border transition-all ${
                    selected
                      ? 'bg-indigo-500 text-white border-indigo-500'
                      : maxReached
                        ? 'border-gray-100 text-gray-300 cursor-not-allowed'
                        : 'border-gray-200 text-gray-600 hover:border-indigo-300'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-gray-400 mt-2">需要登录后才能同步总结订阅配置</p>
        </section>
      </div>

      <div className="px-4 py-3 bg-white border-t border-gray-100">
        <button
          onClick={handleSaveAll}
          disabled={saving}
          className="w-full py-2 text-sm bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 disabled:opacity-50 transition-colors"
        >
          {saving ? '保存中...' : '保存所有设置'}
        </button>
      </div>
    </div>
  )
}
