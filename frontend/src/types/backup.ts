export type BackupKind = 'manual' | 'auto' | 'pre-restore' | 'uploaded'

export interface Backup {
  name: string
  kind: BackupKind
  created_at: string
  size_bytes: number
  created_by: string | null
  schema_revision: string | null
  in_cloud: boolean
}

export interface CloudStatus {
  folder: string | null // null: no cloud folder set up
  ok: boolean | null // null: not tried yet
  error: string | null
  last_sync: string | null
}

export interface BackupOverview {
  folder: string
  cloud: CloudStatus
  every_hours: number
  keep: number
  next_auto_at: string | null
  backups: Backup[]
}

export interface RestoreResult {
  restored: string
  safety_backup: string
  warning: string | null
}
