import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Check, ShieldCheck, UserCog, Users as UsersIcon } from 'lucide-react'

import { apiError } from '../../services/customerService'
import { userService } from '../../services/userService'
import type { Permission, Role, StaffUser } from '../../types/user'
import { translate, useT } from '../../i18n'

const isAdminRole = (name: string | null | undefined) => name?.trim().toLowerCase() === 'admin'

type Tab = 'roles' | 'users'

// Settings → Staff permissions (admins only).
// Each role has a set of permissions; a user can follow their role or have their own set.
export default function PermissionsSection() {
  const t = useT()
  const [tab, setTab] = useState<Tab>('roles')
  const [catalog, setCatalog] = useState<Permission[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [users, setUsers] = useState<StaffUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [p, r, u] = await Promise.all([userService.permissions(), userService.roles(), userService.list()])
      setCatalog(p)
      setRoles(r)
      setUsers(u)
    } catch (err) {
      setError(apiError(err, translate('Could not load permissions.')))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h2 className="font-bold text-slate-800">{t('Staff permissions')}</h2>
          <p className="text-xs text-slate-400">{t('What each role, or a single user, is allowed to do')}</p>
        </div>
        <div className="flex rounded-lg bg-slate-100 p-1 text-sm">
          <TabButton active={tab === 'roles'} onClick={() => setTab('roles')}>
            <ShieldCheck size={15} /> {t('By role')}
          </TabButton>
          <TabButton active={tab === 'users'} onClick={() => setTab('users')}>
            <UsersIcon size={15} /> {t('By user')}
          </TabButton>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">{t('Loading permissions…')}</p>
        ) : error ? (
          <div className="py-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <button onClick={load} className="mt-3 text-sm font-semibold text-blue-600">
              {t('Try again')}
            </button>
          </div>
        ) : tab === 'roles' ? (
          <RolePermissions catalog={catalog} roles={roles} users={users} onSaved={load} />
        ) : (
          <UserPermissions catalog={catalog} roles={roles} users={users} onSaved={load} />
        )}
      </div>
    </section>
  )
}

// ---------------- By role ----------------

function RolePermissions({
  catalog,
  roles,
  users,
  onSaved,
}: {
  catalog: Permission[]
  roles: Role[]
  users: StaffUser[]
  onSaved: () => Promise<void>
}) {
  const t = useT()
  const [roleId, setRoleId] = useState<number>(
    () => roles.find((r) => r.name === 'cashier')?.id ?? roles.find((r) => !isAdminRole(r.name))?.id ?? roles[0]?.id ?? 0
  )
  const role = roles.find((r) => r.id === roleId)
  const locked = isAdminRole(role?.name)

  const [selected, setSelected] = useState<Set<string>>(new Set(role?.effective_permissions))
  useEffect(() => {
    setSelected(new Set(role?.effective_permissions))
  }, [role])

  const dirty = !sameSet(selected, role?.effective_permissions ?? [])
  const customUsers = users.filter((u) => u.role_id === roleId && u.custom_permissions && u.is_active)
  const memberCount = users.filter((u) => u.role_id === roleId && u.is_active).length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {roles.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setRoleId(r.id)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium capitalize ${
              r.id === roleId ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t(r.name)}
          </button>
        ))}
      </div>

      {locked ? (
        <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
          {t('Admins always have every permission, so the shop can never be locked out. Staff accounts and permissions can only be changed by an admin.')}
        </p>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            {t('{n} active user(s) with this role', { n: memberCount })}
            {customUsers.length > 0 &&
              ` · ${t('{names}: custom permissions, won’t change', { names: customUsers.map((u) => u.full_name).join(', ') })}`}
          </p>
          <PermissionChecklist catalog={catalog} selected={selected} onChange={setSelected} />
          <SaveBar
            dirty={dirty}
            resetLabel={t('Reset to default')}
            onReset={() => userService.setRolePermissions(roleId, null).then(onSaved)}
            onCancel={() => setSelected(new Set(role?.effective_permissions))}
            onSave={() => userService.setRolePermissions(roleId, [...selected]).then(onSaved)}
            savedText={t('Permissions for "{name}" saved.', { name: role?.name ?? '' })}
          />
        </>
      )}
    </div>
  )
}

// ---------------- By user ----------------

function UserPermissions({
  catalog,
  roles,
  users,
  onSaved,
}: {
  catalog: Permission[]
  roles: Role[]
  users: StaffUser[]
  onSaved: () => Promise<void>
}) {
  const t = useT()
  const activeUsers = useMemo(() => users.filter((u) => u.is_active), [users])
  const [userId, setUserId] = useState<number>(
    () => activeUsers.find((u) => !isAdminRole(u.role_name))?.id ?? activeUsers[0]?.id ?? 0
  )
  const user = users.find((u) => u.id === userId)
  const role = roles.find((r) => r.id === user?.role_id)
  const rolePerms = role?.effective_permissions ?? []
  const locked = isAdminRole(user?.role_name)

  const [custom, setCustom] = useState(user?.custom_permissions ?? false)
  const [selected, setSelected] = useState<Set<string>>(new Set(user?.effective_permissions))
  useEffect(() => {
    setCustom(user?.custom_permissions ?? false)
    setSelected(new Set(user?.effective_permissions))
  }, [user])

  const shown = custom ? selected : new Set(rolePerms)
  const dirty = custom !== (user?.custom_permissions ?? false) || (custom && !sameSet(selected, user?.effective_permissions ?? []))
  const rolePermSet = new Set(rolePerms)

  return (
    <div className="space-y-4">
      <label className="block max-w-sm">
        <span className="mb-1 block text-sm font-medium text-slate-700">{t('User')}</span>
        <select
          value={userId}
          onChange={(e) => setUserId(Number(e.target.value))}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
        >
          {activeUsers.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name} (@{u.username}) · {t(u.role_name ?? '')}
              {u.custom_permissions ? ' · custom' : ''}
            </option>
          ))}
        </select>
      </label>

      {!user ? (
        <p className="text-sm text-slate-500">{t('No active users.')}</p>
      ) : locked ? (
        <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
          {t('{name} is an admin and always has every permission.', { name: user.full_name })}
        </p>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <ModeOption
              checked={!custom}
              onSelect={() => setCustom(false)}
              title={t('Same as role ({name})', { name: role?.name ? t(role.name) : '—' })}
              text={t('Changes to the role apply to this user too.')}
            />
            <ModeOption
              checked={custom}
              onSelect={() => {
                if (!custom) setSelected(new Set(user.custom_permissions ? user.effective_permissions : rolePerms))
                setCustom(true)
              }}
              title={t('Custom for this user')}
              text={t('Tick exactly what this user may do.')}
            />
          </div>

          <PermissionChecklist
            catalog={catalog}
            selected={shown}
            onChange={setSelected}
            disabled={!custom}
            // Mark where this user differs from their role
            note={(key) =>
              custom && shown.has(key) !== rolePermSet.has(key) ? (shown.has(key) ? 'extra' : 'removed') : undefined
            }
          />

          <SaveBar
            dirty={dirty}
            onCancel={() => {
              setCustom(user.custom_permissions)
              setSelected(new Set(user.effective_permissions))
            }}
            onSave={() => userService.setUserPermissions(user.id, custom ? [...selected] : null).then(onSaved)}
            savedText={t('Permissions for {name} saved. They apply the next time {name} opens or reloads the app.', { name: user.full_name })}
          />
        </>
      )}
    </div>
  )
}

// ---------------- Shared pieces ----------------

function PermissionChecklist({
  catalog,
  selected,
  onChange,
  disabled = false,
  note,
}: {
  catalog: Permission[]
  selected: Set<string>
  onChange: (next: Set<string>) => void
  disabled?: boolean
  note?: (key: string) => 'extra' | 'removed' | undefined
}) {
  const t = useT()
  const groups = useMemo(() => {
    const map = new Map<string, Permission[]>()
    for (const p of catalog) map.set(p.group, [...(map.get(p.group) ?? []), p])
    return [...map.entries()]
  }, [catalog])

  const toggle = (key: string, on: boolean) => {
    const next = new Set(selected)
    if (on) next.add(key)
    else next.delete(key)
    onChange(next)
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {groups.map(([group, items]) => {
        const allOn = items.every((p) => selected.has(p.key))
        return (
          <fieldset key={group} className="rounded-lg border border-slate-200 p-3" disabled={disabled}>
            <legend className="flex w-full items-center justify-between px-1 text-xs font-bold tracking-wide text-slate-500 uppercase">
              {t(group)}
            </legend>
            {!disabled && items.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const next = new Set(selected)
                  items.forEach((p) => (allOn ? next.delete(p.key) : next.add(p.key)))
                  onChange(next)
                }}
                className="mb-1 text-xs font-semibold text-blue-600 hover:underline"
              >
                {allOn ? t('Untick all') : t('Tick all')}
              </button>
            )}
            <div className="space-y-1">
              {items.map((p) => {
                const n = note?.(p.key)
                return (
                  <label
                    key={p.key}
                    className={`flex items-start gap-2.5 rounded-md px-1 py-1 text-sm ${
                      disabled ? 'text-slate-400' : 'cursor-pointer text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(p.key)}
                      onChange={(e) => toggle(p.key, e.target.checked)}
                      className="mt-0.5"
                    />
                    <span className="flex-1">{t(p.label)}</span>
                    {n && (
                      <span
                        className={`rounded-full px-2 text-[11px] font-medium ${
                          n === 'extra' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {n === 'extra' ? t('extra') : t('removed')}
                      </span>
                    )}
                  </label>
                )
              })}
            </div>
          </fieldset>
        )
      })}
    </div>
  )
}

function SaveBar({
  dirty,
  onSave,
  onCancel,
  onReset,
  resetLabel,
  savedText,
}: {
  dirty: boolean
  onSave: () => Promise<void>
  onCancel: () => void
  onReset?: () => Promise<void>
  resetLabel?: string
  savedText: string
}) {
  const t = useT()
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (!message?.ok) return
    const t = setTimeout(() => setMessage(null), 5000)
    return () => clearTimeout(t)
  }, [message])

  const run = async (action: () => Promise<void>, text: string) => {
    setSaving(true)
    setMessage(null)
    try {
      await action()
      setMessage({ ok: true, text })
    } catch (err) {
      setMessage({ ok: false, text: apiError(err, translate('Could not save the permissions.')) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="text-sm">
        {message ? (
          <span className={`flex items-center gap-1.5 ${message.ok ? 'text-emerald-700' : 'text-red-600'}`}>
            {message.ok && <Check size={16} />} {message.text}
          </span>
        ) : dirty ? (
          <span className="text-amber-700">{t('Unsaved changes')}</span>
        ) : null}
      </div>
      <div className="flex gap-2">
        {onReset && (
          <button
            type="button"
            disabled={saving}
            onClick={() => run(onReset, translate('Permissions reset to the default.'))}
            className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-500 hover:bg-slate-50 disabled:opacity-50"
          >
            {resetLabel}
          </button>
        )}
        <button
          type="button"
          disabled={saving || !dirty}
          onClick={onCancel}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {t('Cancel')}
        </button>
        <button
          type="button"
          disabled={saving || !dirty}
          onClick={() => run(onSave, savedText)}
          className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <UserCog size={16} /> {saving ? t('Saving…') : t('Save permissions')}
        </button>
      </div>
    </div>
  )
}

function ModeOption({
  checked,
  onSelect,
  title,
  text,
}: {
  checked: boolean
  onSelect: () => void
  title: string
  text: string
}) {
  return (
    <label
      className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${
        checked ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
      }`}
    >
      <input type="radio" checked={checked} onChange={onSelect} className="mt-0.5" />
      <span>
        <span className="block text-sm font-semibold text-slate-800">{title}</span>
        <span className="block text-xs text-slate-500">{text}</span>
      </span>
    </label>
  )
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${
        active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
      }`}
    >
      {children}
    </button>
  )
}

function sameSet(a: Set<string>, b: string[]): boolean {
  return a.size === b.length && b.every((k) => a.has(k))
}
