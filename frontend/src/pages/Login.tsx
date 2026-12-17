
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Store, Lock, User, Eye, EyeOff } from 'lucide-react'

import { useAuth } from '../contexts/AuthContext'
import LanguageSwitch from '../components/LanguageSwitch'
import { useT } from '../i18n'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const t = useT()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()

    setError('')
    setLoading(true)

    try {
      await login(username, password)
      navigate('/', { replace: true })
    } catch (err: any) {
      setError(
        err.response?.data?.detail || t('Login failed. Please check your credentials.')
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">

      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">

        <div className="-mt-2 mb-2 flex justify-end">
          <LanguageSwitch />
        </div>

        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white">
            <Store size={30} />
          </div>

          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Middle Mart
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            {t('POS Management System')}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleLogin} className="space-y-5">

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              {t('Username')}
            </label>

            <div className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 focus-within:border-blue-500">
              <User size={18} className="text-slate-400" />

              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t('Enter your username')}
                required
                autoComplete="username"
                className="w-full py-3 text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              {t('Password')}
            </label>

            <div className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 focus-within:border-blue-500">
              <Lock size={18} className="text-slate-400" />

              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('Enter your password')}
                required
                autoComplete="current-password"
                className="w-full py-3 text-sm outline-none"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-slate-400"
                aria-label={showPassword ? t('Hide password') : t('Show password')}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            {loading ? t('Signing in...') : t('Sign In')}
          </button>

        </form>

        <p className="mt-8 text-center text-xs text-slate-400">
          {t('© 2026 Middle Mart. All rights reserved.')}
        </p>

      </div>
    </div>
  )
}
