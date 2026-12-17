
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from 'react-router-dom'

import { AuthProvider } from './contexts/AuthContext'

import DashboardLayout from './layouts/DashboardLayout'
import Dashboard from './pages/Dashboard'
import Login from './pages/Login'
import PlaceholderPage from './pages/PlaceholderPage'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import OnlineOrders from './pages/OnlineOrders'
import ShopLayout from './pages/shop/ShopLayout'
import ShopHome from './pages/shop/ShopHome'
import ShopCart from './pages/shop/ShopCart'
import ShopAccount from './pages/shop/ShopAccount'
import ShopOrders from './pages/shop/ShopOrders'

import ProtectedRoute from './routes/ProtectedRoute'
import PermissionGate from './routes/PermissionGate'
import Products from './pages/Products'
import POS from './pages/POS'
import Customers from './pages/Customers'
import ProductDetail from './pages/ProductDetail'
import Units from './pages/Units'
import ProductUnits from './pages/ProductUnits'
import PriceList from './pages/PriceList'
import Categories from './pages/Categories'
import Inventory from './pages/Inventory'
import Purchases from './pages/Purchases'
import Suppliers from './pages/Suppliers'
import CustomerLedger from './pages/CustomerLedger'
import Sales from './pages/Sales'
import Shifts from './pages/Shifts'
import Payments from './pages/Payments'
import Users from './pages/Users'
import Attendance from './pages/Attendance'
import AttendanceDisplay from './pages/AttendanceDisplay'
import Attend from './pages/Attend'
import MyWork from './pages/MyWork'
import StaffPayroll from './pages/StaffPayroll'

const modulePaths = [
  'pos',
  'products',
  'categories',
  'units',
  'product-units',
  'price-list',
  'inventory',
  'purchases',
  'suppliers',
  'customers',
  'customer-ledger',
  'sales',
  'online-orders',
  'shifts',
  'payments',
  'reports',
  'attendance',
  'my-work',
  'staff',
  'users',
  'settings',
]

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>

          {/* Public route */}
          <Route path="/login" element={<Login />} />

          {/* Staff phone page from the attendance QR code (has its own login) */}
          <Route path="/attend" element={<Attend />} />

          {/* Online shop for customers (no staff login) */}
          <Route path="/shop" element={<ShopLayout />}>
            <Route index element={<ShopHome />} />
            <Route path="cart" element={<ShopCart />} />
            <Route path="account" element={<ShopAccount />} />
            <Route path="orders" element={<ShopOrders />} />
            <Route path="*" element={<Navigate to="/shop" replace />} />
          </Route>

          {/* Protected routes */}
          <Route element={<ProtectedRoute />}>
            {/* Full-screen attendance QR code for a shop screen */}
            <Route path="/attendance/display" element={<AttendanceDisplay />} />
            <Route element={<DashboardLayout />}>
            <Route element={<PermissionGate />}>

              <Route path="/" element={<Dashboard />} />
              <Route path="/products/:id" element={<ProductDetail />} />

              {modulePaths.map((path) => (
                <Route
                key={path}
                path={path}
                element={
                  path === 'products'
                    ? <Products />
                    : path === 'pos'
                    ? <POS />
                    : path === 'customers'
                    ? <Customers />
                    : path === 'customer-ledger'
                    ? <CustomerLedger />
                    : path === 'sales'
                    ? <Sales />
                    : path === 'shifts'
                    ? <Shifts />
                    : path === 'payments'
                    ? <Payments />
                    : path === 'users'
                    ? <Users />
                    : path === 'purchases'
                    ? <Purchases />
                    : path === 'suppliers'
                    ? <Suppliers />
                    : path === 'inventory'
                    ? <Inventory />
                    : path === 'categories'
                    ? <Categories />
                    : path === 'units'
                    ? <Units />
                    : path === 'product-units'
                    ? <ProductUnits />
                    : path === 'price-list'
                    ? <PriceList />
                    : path === 'reports'
                    ? <Reports />
                    : path === 'settings'
                    ? <Settings />
                    : path === 'online-orders'
                    ? <OnlineOrders />
                    : path === 'attendance'
                    ? <Attendance />
                    : path === 'my-work'
                    ? <MyWork />
                    : path === 'staff'
                    ? <StaffPayroll />
                    : <PlaceholderPage />
                }
              />
              ))}

            </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />

        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
