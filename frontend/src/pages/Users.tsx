import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { KeyRound, Pencil, Plus, Shield, Trash2, UserCog, X } from 'lucide-react'

import { Link } from 'react-router-dom'

import { useAuth } from '../contexts/AuthContext'
import { BUILT_IN_ROLES, userService } from '../services/userService'
import { apiError } from '../services/customerService'
import type { Role, StaffUser } from '../types/user'

import ConfirmDialog from '../components/ConfirmDialog'
import { dateLocale, translate, useT } from '../i18n'

const ROLE_BADGE: Record<string, string> = {
  admin: 'bg-red-50 text-red-700',
  manager: 'bg-blue-50 text-blue-700',
  cashier: 'bg-emerald-50 text-emerald-700',
}

const ROLE_ABOUT: Record<string, string> = {
  admin: 'Everything, including staff accounts and permissions.',
}
const roleAbout = (r: Role) =>
  translate(ROLE_ABOUT[r.name] ?? '{n} permissions · change them in Settings', { n: r.effective_permissions.length })

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' })
}

type Confirm = { title: string; message: string; label: string; danger?: boolean; run: () => Promise<void> }

export default function Users() {
  const t = useT()
  const { user } = useAuth()
  const isAdmin = user?.role_name?.trim().toLowerCase() === 'admin'

  const [users, setUsers] = useState<StaffUser[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const [showInactive, setShowInactive] = useState(false)

  const [editing, setEditing] = useState<StaffUser | 'new' | null>(null)
  const [passwordFor, setPasswordFor] = useState<StaffUser | null>(null)
  const [confirm, setConfirm] = useState<Confirm | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [u, r] = await Promise.all([userService.list(), userService.roles()])
      setUsers(u)
      setRoles(r)
    } catch (err) {
      setError(apiError(err, translate('Failed to load staff.')))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isAdmin) load()
  }, [load, isAdmin])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  const runConfirm = async () => {
    if (!confirm) return
    const c = confirm
    setConfirm(null)
    try {
      await c.run()
    } catch (err) {
      setNotice({ type: 'error', text: apiError(err, translate('That did not work.')) })
    }
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
        <Shield size={40} className="mx-auto text-slate-300" />
        <p className="mt-3 font-semibold text-slate-700">{t('Admins only')}</p>
        <p className="mt-1 text-sm text-slate-500">{t('Ask an admin to add or change staff accounts.')}</p>
      </div>
    )
  }

  const activeCount = users.filter((u) => u.is_active).length
  const visible = showInactive ? users : users.filter((u) => u.is_active)
  const usersInRole = (id: number) => users.filter((u) => u.role_id === id).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t('Users & Roles')}</h1>
          <p className="mt-1 text-sm text-slate-500">{t('Staff accounts, what they can do, and passwords.')}</p>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <Plus size={18} /> {t('Add user')}
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {notice.text}
        </div>
      )}

      {error ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
            {t('Try again')}
          </button>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
          {/* ---------- Users ---------- */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
              <div>
                <h2 className="font-bold text-slate-800">{t('Staff')}</h2>
                <p className="mt-1 text-xs text-slate-400">
                  {t('{n} active', { n: activeCount })}{users.length > activeCount ? ` · ${t('{n} turned off', { n: users.length - activeCount })}` : ''}
                </p>
              </div>
              {users.length > activeCount && (
                <label className="flex items-center gap-2 text-sm text-slate-500">
                  <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
                  {t('Show turned off')}
                </label>
              )}
            </div>
            {loading && users.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-400">{t('Loading staff…')}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                      <th className="px-5 py-4">{t('Name')}</th>
                      <th className="px-5 py-4">{t('Role')}</th>
                      <th className="hidden px-5 py-4 md:table-cell">{t('Activity')}</th>
                      <th className="px-5 py-4 text-right">{t('Actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((u) => (
                      <tr key={u.id} className={`border-b border-slate-50 ${u.is_active ? '' : 'text-slate-400'}`}>
                        <td className="px-5 py-3">
                          <p className={`font-semibold ${u.is_active ? 'text-slate-800' : ''}`}>
                            {u.full_name}
                            {u.is_me && <span className="ml-2 text-xs font-normal text-blue-600">{t('(you)')}</span>}
                          </p>
                          <p className="text-xs text-slate-400">@{u.username}</p>
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                              ROLE_BADGE[u.role_name ?? ''] ?? 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {t(u.role_name ?? '')}
                          </span>
                          {u.custom_permissions && (
                            <span className="ml-2 text-xs text-amber-700" title={t('Has their own permissions (Settings)')}>
                              · {t('custom permissions')}
                            </span>
                          )}
                          {!u.is_active && <span className="ml-2 text-xs">{t('· turned off')}</span>}
                        </td>
                        <td className="hidden px-5 py-3 text-xs text-slate-500 md:table-cell">
                          <p>
                            {t('{n} sales · last {date}', { n: u.sales_count, date: formatDate(u.last_sale_at) })}
                          </p>
                          {u.open_shift_id && <p className="text-amber-700">{t('Shift #{id} open', { id: u.open_shift_id })}</p>}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex justify-end gap-1">
                            <IconButton title={t('Edit')} onClick={() => setEditing(u)}>
                              <Pencil size={16} />
                            </IconButton>
                            <IconButton title={t('Reset password')} onClick={() => setPasswordFor(u)}>
                              <KeyRound size={16} />
                            </IconButton>
                            {!u.is_me && (
                              <button
                                onClick={() =>
                                  setConfirm(
                                    u.is_active
                                      ? {
                                          title: t('Turn off {name}?', { name: u.full_name }),
                                          message:
                                            translate('They are logged out and can’t log in again until you turn them back on. Their sales history stays.'),
                                          label: translate('Turn off'),
                                          danger: true,
                                          run: async () => {
                                            await userService.update(u.id, { is_active: false })
                                            setNotice({ type: 'ok', text: t('{name} turned off.', { name: u.full_name }) })
                                            await load()
                                          },
                                        }
                                      : {
                                          title: t('Turn {name} back on?', { name: u.full_name }),
                                          message: translate('They can log in again with their current password.'),
                                          label: translate('Turn on'),
                                          run: async () => {
                                            await userService.update(u.id, { is_active: true })
                                            setNotice({ type: 'ok', text: t('{name} can log in again.', { name: u.full_name }) })
                                            await load()
                                          },
                                        }
                                  )
                                }
                                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                                  u.is_active ? 'text-red-600 hover:bg-red-50' : 'text-emerald-700 hover:bg-emerald-50'
                                }`}
                              >
                                {u.is_active ? translate('Turn off') : translate('Turn on')}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ---------- Roles ---------- */}
          <RolesPanel
            roles={roles}
            usersInRole={usersInRole}
            onChanged={async (text) => {
              setNotice({ type: 'ok', text })
              await load()
            }}
            onError={(text) => setNotice({ type: 'error', text })}
            askConfirm={setConfirm}
          />
        </div>
      )}

      {editing && (
        <UserFormModal
          user={editing === 'new' ? null : editing}
          roles={roles}
          onSaved={async (text) => {
            setEditing(null)
            setNotice({ type: 'ok', text })
            await load()
          }}
          onClose={() => setEditing(null)}
        />
      )}

      {passwordFor && (
        <PasswordModal
          user={passwordFor}
          onSaved={() => {
            setNotice({ type: 'ok', text: t('New password set for {name}. Tell them in person.', { name: passwordFor.full_name }) })
            setPasswordFor(null)
          }}
          onClose={() => setPasswordFor(null)}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.label}
          danger={confirm.danger}
          onConfirm={runConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  )
}

// ---------------- Roles ----------------

function RolesPanel({
  roles,
  usersInRole,
  onChanged,
  onError,
  askConfirm,
}: {
  roles: Role[]
  usersInRole: (id: number) => number
  onChanged: (text: string) => void
  onError: (text: string) => void
  askConfirm: (c: Confirm) => void
}) {
  const t = useT()
  const [newName, setNewName] = useState('')
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null)
  const [saving, setSaving] = useState(false)

  const add = async (e: FormEvent) => {
    e.preventDefault()
    const name = newName.trim().toLowerCase()
    if (!name) return
    setSaving(true)
    try {
      await userService.createRole(name)
      setNewName('')
      onChanged(t('Role "{name}" added.', { name }))
    } catch (err) {
      onError(apiError(err, translate('Could not add the role.')))
    } finally {
      setSaving(false)
    }
  }

  const rename = async (e: FormEvent) => {
    e.preventDefault()
    if (!renaming) return
    const name = renaming.name.trim().toLowerCase()
    if (!name) return
    setSaving(true)
    try {
      await userService.renameRole(renaming.id, name)
      setRenaming(null)
      onChanged(t('Role renamed to "{name}".', { name }))
    } catch (err) {
      onError(apiError(err, translate('Could not rename the role.')))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="h-fit overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-4 sm:p-5">
        <h2 className="font-bold text-slate-800">{t('Roles')}</h2>
        <p className="mt-1 text-xs text-slate-400">
          Set what each role can do in{' '}
          <Link to="/settings" className="font-semibold text-blue-600 hover:underline">
            {t('Settings → Staff permissions')}
          </Link>
        </p>
      </div>
      <ul className="divide-y divide-slate-50">
        {roles.map((r) => {
          const builtIn = BUILT_IN_ROLES.includes(r.name)
          const count = usersInRole(r.id)
          return (
            <li key={r.id} className="p-4">
              {renaming?.id === r.id ? (
                <form onSubmit={rename} className="flex gap-2">
                  <input
                    value={renaming.name}
                    onChange={(e) => setRenaming({ id: r.id, name: e.target.value })}
                    autoFocus
                    maxLength={50}
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-blue-500"
                  />
                  <button disabled={saving} className="rounded-lg bg-blue-600 px-3 text-sm font-semibold text-white">
                    {t('Save')}
                  </button>
                  <button type="button" onClick={() => setRenaming(null)} className="text-slate-400" aria-label="Cancel">
                    <X size={18} />
                  </button>
                </form>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          ROLE_BADGE[r.name] ?? 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {t(r.name)}
                      </span>
                      <span className="text-xs text-slate-400">
                        {count === 1 ? t('1 user') : t('{n} users', { n: count })}
                      </span>
                    </p>
                    <p className="mt-1.5 text-xs text-slate-500">
                      {roleAbout(r)}
                    </p>
                  </div>
                  {builtIn ? (
                    <span className="shrink-0 text-[11px] text-slate-400">{t('built-in')}</span>
                  ) : (
                    <div className="flex shrink-0 gap-1">
                      <IconButton title={t('Rename')} onClick={() => setRenaming({ id: r.id, name: r.name })}>
                        <Pencil size={15} />
                      </IconButton>
                      <IconButton
                        title={count ? translate('Move its users to another role first') : translate('Delete')}
                        disabled={count > 0}
                        onClick={() =>
                          askConfirm({
                            title: t('Delete role "{name}"?', { name: r.name }),
                            message: translate('No users have this role.'),
                            label: translate('Delete'),
                            danger: true,
                            run: async () => {
                              await userService.deleteRole(r.id)
                              onChanged(t('Role "{name}" deleted.', { name: r.name }))
                            },
                          })
                        }
                      >
                        <Trash2 size={15} />
                      </IconButton>
                    </div>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <form onSubmit={add} className="flex gap-2 border-t border-slate-100 p-4">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={t('New role name')}
          maxLength={50}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
        />
        <button
          disabled={saving || !newName.trim()}
          className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Plus size={16} /> {t('Add')}
        </button>
      </form>
    </div>
  )
}

// ---------------- Add / edit user ----------------

function UserFormModal({
  user,
  roles,
  onSaved,
  onClose,
}: {
  user: StaffUser | null
  roles: Role[]
  onSaved: (text: string) => void
  onClose: () => void
}) {
  const t = useT()
  const [fullName, setFullName] = useState(user?.full_name ?? '')
  const [username, setUsername] = useState(user?.username ?? '')
  const [password, setPassword] = useState('')
  const [roleId, setRoleId] = useState(user?.role_id ?? roles.find((r) => r.name === 'cashier')?.id ?? roles[0]?.id ?? 0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, saving])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!fullName.trim()) return setError(translate('Enter the name.'))
    if (username.trim().length < 3 || /\s/.test(username.trim())) return setError(translate('Username needs 3+ characters and no spaces.'))
    if (!user && password.length < 4) return setError(translate('Password needs at least 4 characters.'))
    setSaving(true)
    try {
      if (user) {
        await userService.update(user.id, { full_name: fullName.trim(), username: username.trim(), role_id: roleId })
        onSaved(t('{name} saved.', { name: fullName.trim() }))
      } else {
        await userService.create({ full_name: fullName.trim(), username: username.trim(), password, role_id: roleId })
        onSaved(t('{name} added. They can log in as "{username}".', { name: fullName.trim(), username: username.trim() }))
      }
    } catch (err) {
      setError(apiError(err, translate('Could not save.')))
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <UserCog size={20} /> {user ? t('Edit user') : t('Add user')}
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('Full name')}</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={100} autoFocus disabled={saving} className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('Username (for login)')}</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={50}
              autoComplete="off"
              disabled={saving}
              className={inputClass}
            />
          </div>
          {!user && (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">{t('Password')}</label>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                autoComplete="new-password"
                maxLength={100}
                disabled={saving}
                className={inputClass}
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">{t('Role')}</label>
            <div className="grid gap-2">
              {roles.map((r) => (
                <label
                  key={r.id}
                  className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${
                    roleId === r.id ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                  } ${user?.is_me && r.name !== 'admin' ? 'cursor-not-allowed opacity-50' : ''}`}
                >
                  <input
                    type="radio"
                    name="role"
                    checked={roleId === r.id}
                    onChange={() => setRoleId(r.id)}
                    disabled={saving || (user?.is_me && r.name !== 'admin')}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block text-sm font-semibold capitalize text-slate-800">{t(r.name)}</span>
                    <span className="block text-xs text-slate-500">
                      {roleAbout(r)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {user?.is_me && <p className="mt-1 text-xs text-slate-400">{t('You can’t remove your own admin role.')}</p>}
          </div>
        </div>

        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('Cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? t('Saving…') : user ? t('Save') : t('Add user')}
          </button>
        </div>
      </form>
    </div>
  )
}

function PasswordModal({ user, onSaved, onClose }: { user: StaffUser; onSaved: () => void; onClose: () => void }) {
  const t = useT()
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 4) return setError(translate('Password needs at least 4 characters.'))
    if (password !== again) return setError(translate('The two passwords are different.'))
    setSaving(true)
    try {
      await userService.resetPassword(user.id, password)
      onSaved()
    } catch (err) {
      setError(apiError(err, translate('Could not set the password.')))
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          <KeyRound size={20} /> {t('New password')}
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          For {user.full_name} (@{user.username}){user.is_me ? ' — that’s you' : ''}
        </p>
        <div className="mt-4 space-y-3">
          <input
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            placeholder={t('New password')}
            autoComplete="new-password"
            autoFocus
            className={inputClass}
          />
          <input
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            type="password"
            placeholder={t('Type it again')}
            autoComplete="new-password"
            className={inputClass}
          />
        </div>
        {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t('Cancel')}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? t('Saving…') : t('Set password')}
          </button>
        </div>
      </form>
    </div>
  )
}

function IconButton({
  title,
  onClick,
  disabled = false,
  children,
}: {
  title: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  )
}
