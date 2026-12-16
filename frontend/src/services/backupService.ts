import api from './api'
import type { Backup, BackupOverview, RestoreResult } from '../types/backup'

export const backupService = {
  overview: async (): Promise<BackupOverview> => {
    const response = await api.get<BackupOverview>('/backups/')
    return response.data
  },

  create: async (): Promise<Backup> => {
    const response = await api.post<Backup>('/backups/')
    return response.data
  },

  // The download needs the login token, so fetch it and save it as a file
  download: async (name: string): Promise<void> => {
    const response = await api.get<Blob>(`/backups/${encodeURIComponent(name)}/download`, { responseType: 'blob' })
    const url = URL.createObjectURL(response.data)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },

  upload: async (file: File): Promise<Backup> => {
    const form = new FormData()
    form.append('file', file)
    const response = await api.post<Backup>('/backups/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return response.data
  },

  restore: async (name: string): Promise<RestoreResult> => {
    const response = await api.post<RestoreResult>(`/backups/${encodeURIComponent(name)}/restore`)
    return response.data
  },

  remove: async (name: string): Promise<void> => {
    await api.delete(`/backups/${encodeURIComponent(name)}`)
  },
}
