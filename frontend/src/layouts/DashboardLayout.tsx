
import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'

import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import { useShopSettings } from '../stores/shopSettings'

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const loadShopSettings = useShopSettings((s) => s.load)

  // Shop name / address for receipts
  useEffect(() => {
    loadShopSettings()
  }, [loadShopSettings])

  return (
    <div className="min-h-screen bg-slate-50">

      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="min-h-screen lg:pl-64">

        <Topbar
          onMenuClick={() => setSidebarOpen(true)}
        />

        <main className="p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>

      </div>
    </div>
  )
}
