import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, Download, HardDrive, RotateCcw, Trash2, Upload } from 'lucide-react'

import ConfirmDialog from '../ConfirmDialog'
import { apiError } from '../../services/customerService'
import { backupService } from '../../services/backupService'
import type { Backup, BackupKind, BackupOverview } from '../../types/backup'

const KIND_LABEL: Record<BackupKind, { text: string; className: string }> = {
  manual: { text: 'Manual', className: 'bg-blue-50 text-blue-700' },
  auto: { text: 'Automatic', className: 'bg-slate-100 text-slate-600' },
  'pre-restore': { text: 'Before restore', className: 'bg-amber-50 text-amber-700' },
  uploaded: { text: 'Uploaded', className: 'bg-violet-50 text-violet-700' },
}

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Backups of all the shop's data (database + product photos). Admins only.
export default function BackupSection() {
  const [data, setData] = useState<BackupOverview | null>(null)
  const [busy, setBusy] = useState<string | null>(null) // what is running right now
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [restoring, setRestoring] = useState<Backup | null>(null)
  const [deleting, setDeleting] = useState<Backup | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const load = () =>
    backupService
      .overview()
      .then(setData)
      .catch((err) => setError(apiError(err, 'Could not load backups.')))

  useEffect(() => {
    load()
  }, [])

  const run = async (label: string, action: () => Promise<string | void>) => {
    setBusy(label)
    setError('')
    setNotice('')
    try {
      const message = await action()
      if (message) setNotice(message)
      await load()
    } catch (err) {
      setError(apiError(err, 'Something went wrong.'))
    } finally {
      setBusy(null)
    }
  }

  const backupNow = () =>
    run('create', async () => {
      const b = await backupService.create()
      return `Backup made (${formatSize(b.size_bytes)}).`
    })

  const upload = (file: File) =>
    run('upload', async () => {
      await backupService.upload(file)
      return 'Backup file added to the list. Use Restore on it to bring its data back.'
    })

  const restore = (b: Backup) =>
    run(`restore:${b.name}`, async () => {
      const result = await backupService.restore(b.name)
      if (result.warning) throw { response: { data: { detail: result.warning } } }
      // Everything on screen may now be out of date
      setTimeout(() => window.location.reload(), 2500)
      return `Restored the backup from ${formatDate(b.created_at)}. The data from before was saved as a “Before restore” backup. Reloading…`
    })

  const remove = (b: Backup) =>
    run(`delete:${b.name}`, async () => {
      await backupService.remove(b.name)
    })

  const download = (b: Backup) =>
    run(`download:${b.name}`, async () => {
      await backupService.download(b.name)
    })

  const latest = data?.backups[0]

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-4 sm:px-6">
        <div>
          <h2 className="font-bold text-slate-800">Backups</h2>
          <p className="text-xs text-slate-400">
            A copy of all data: products, sales, customers, debts, staff and product photos. Only admins see this.
          </p>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileInput}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) upload(file)
            }}
          />
          <button
            onClick={() => fileInput.current?.click()}
            disabled={!!busy}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Upload size={16} /> {busy === 'upload' ? 'Uploading…' : 'Upload backup'}
          </button>
          <button
            onClick={backupNow}
            disabled={!!busy}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <HardDrive size={16} /> {busy === 'create' ? 'Backing up…' : 'Back up now'}
          </button>
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        {data && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Last backup</p>
              <p className="mt-1 font-bold text-slate-900">{latest ? formatDate(latest.created_at) : 'None yet'}</p>
            </div>
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Automatic backup</p>
              <p className="mt-1 font-bold text-slate-900">
                {data.every_hours > 0
                  ? `Every ${data.every_hours === 24 ? 'day' : `${data.every_hours} h`}`
                  : 'Off'}
              </p>
              {data.every_hours > 0 && (
                <p className="mt-0.5 text-xs text-slate-400">Keeps the newest {data.keep}</p>
              )}
            </div>
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Saved in</p>
              <p className="mt-1 break-all font-mono text-xs text-slate-700">{data.folder}</p>
            </div>
          </div>
        )}

        <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle size={16} className="shrink-0" />
          <span>
            Backups on this computer are lost if the computer breaks or is stolen. Download one regularly to a USB drive
            or cloud storage, or set BACKUP_DIR in backend/.env to a Google Drive or iCloud folder.
          </span>
        </p>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {notice && (
          <p className="flex items-center gap-1 text-sm text-emerald-700">
            <Check size={16} className="shrink-0" /> {notice}
          </p>
        )}

        {!data ? (
          <div className="h-40 animate-pulse rounded-lg bg-slate-50" />
        ) : data.backups.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">No backups yet. Click “Back up now” to make the first one.</p>
        ) : (
          <div className="max-h-96 overflow-y-auto rounded-lg border border-slate-100">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Made</th>
                  <th className="px-3 py-2 text-left font-medium">Type</th>
                  <th className="px-3 py-2 text-right font-medium">Size</th>
                  <th className="px-3 py-2 text-right font-medium" />
                </tr>
              </thead>
              <tbody>
                {data.backups.map((b) => (
                  <tr key={b.name} className="border-t border-slate-50">
                    <td className="px-3 py-2 text-slate-700">
                      {formatDate(b.created_at)}
                      {b.created_by && b.kind !== 'auto' && (
                        <span className="ml-2 text-xs text-slate-400">by {b.created_by}</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs ${KIND_LABEL[b.kind].className}`}>
                        {KIND_LABEL[b.kind].text}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600">{formatSize(b.size_bytes)}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <button
                          title="Download"
                          onClick={() => download(b)}
                          disabled={!!busy}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-40"
                        >
                          <Download size={16} />
                        </button>
                        <button
                          title="Restore"
                          onClick={() => setRestoring(b)}
                          disabled={!!busy}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-40"
                        >
                          <RotateCcw size={16} />
                        </button>
                        <button
                          title="Delete"
                          onClick={() => setDeleting(b)}
                          disabled={!!busy}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {busy?.startsWith('restore:') && (
          <p className="text-sm font-medium text-amber-700">Restoring… don’t close this page or use the POS.</p>
        )}
      </div>

      {restoring && (
        <RestoreDialog
          backup={restoring}
          onCancel={() => setRestoring(null)}
          onConfirm={() => {
            const b = restoring
            setRestoring(null)
            restore(b)
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete this backup?"
          message={`The backup from ${formatDate(deleting.created_at)} will be deleted for good.`}
          confirmLabel="Delete"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const b = deleting
            setDeleting(null)
            remove(b)
          }}
        />
      )}
    </section>
  )
}

// Restoring replaces everything, so ask the admin to type a word to confirm
function RestoreDialog({ backup, onConfirm, onCancel }: { backup: Backup; onConfirm: () => void; onCancel: () => void }) {
  const [typed, setTyped] = useState('')
  const ok = typed.trim().toUpperCase() === 'RESTORE'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={onCancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-start gap-3">
          <div className="shrink-0 rounded-full bg-red-50 p-2 text-red-600">
            <AlertTriangle size={20} />
          </div>
          <div className="text-sm text-slate-600">
            <h2 className="text-lg font-bold text-slate-900">Restore this backup?</h2>
            <p className="mt-1">
              <b>All current data will be replaced</b> by the backup from <b>{formatDate(backup.created_at)}</b>.
              Sales, purchases and changes made after that time will disappear.
            </p>
            <p className="mt-2">
              A backup of the current data is made first, so you can undo this. Make sure no one is using the POS.
            </p>
            <label className="mt-4 block">
              <span className="mb-1 block font-medium text-slate-700">Type RESTORE to confirm</span>
              <input
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-red-500"
              />
            </label>
          </div>
        </div>
        <div className="mt-6 flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={!ok}
            className="flex-1 rounded-lg bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40"
          >
            Restore
          </button>
        </div>
      </div>
    </div>
  )
}
