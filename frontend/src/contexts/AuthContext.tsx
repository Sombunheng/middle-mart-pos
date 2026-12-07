
import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode,
  } from 'react'
  
  import api from '../services/api'
  
  interface User {
    id: number
    username: string
    full_name: string
    role_id: number
    role_name: string | null
    is_active: boolean
    custom_permissions: boolean
    effective_permissions: string[]
  }
  
  interface AuthContextType {
    user: User | null
    loading: boolean
    login: (username: string, password: string) => Promise<void>
    logout: () => void
    /** Load the user again (e.g. after their permissions changed) */
    refresh: () => Promise<void>
    /** True if the logged-in user has this permission */
    can: (permission: string) => boolean
    isAdmin: boolean
  }
  
  const AuthContext = createContext<AuthContextType | undefined>(
    undefined
  )
  
  export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [loading, setLoading] = useState(true)
  
    // Check existing login when application starts
    useEffect(() => {
      const checkAuth = async () => {
        const token = localStorage.getItem('access_token')
  
        if (!token) {
          setLoading(false)
          return
        }
  
        try {
          const response = await api.get<User>('/auth/me')
          setUser(response.data)
        } catch {
          localStorage.removeItem('access_token')
          setUser(null)
        } finally {
          setLoading(false)
        }
      }
  
      checkAuth()
    }, [])
  
    // Login
    const login = async (username: string, password: string) => {
      const formData = new URLSearchParams()
  
      formData.append('username', username)
      formData.append('password', password)
  
      const response = await api.post(
        '/auth/login',
        formData,
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        }
      )
  
      localStorage.setItem(
        'access_token',
        response.data.access_token
      )
  
      const userResponse = await api.get<User>('/auth/me')
  
      setUser(userResponse.data)
    }
  
    const refresh = async () => {
      const response = await api.get<User>('/auth/me')
      setUser(response.data)
    }

    const isAdmin = user?.role_name?.trim().toLowerCase() === 'admin'
    const can = (permission: string) =>
      isAdmin || (user?.effective_permissions ?? []).includes(permission)

    // Logout
    const logout = () => {
      localStorage.removeItem('access_token')
      setUser(null)
    }
  
    return (
      <AuthContext.Provider
        value={{
          user,
          loading,
          login,
          logout,
          refresh,
          can,
          isAdmin,
        }}
      >
        {children}
      </AuthContext.Provider>
    )
  }
  
  export function useAuth() {
    const context = useContext(AuthContext)
  
    if (!context) {
      throw new Error(
        'useAuth must be used inside AuthProvider'
      )
    }
  
    return context
  }
  