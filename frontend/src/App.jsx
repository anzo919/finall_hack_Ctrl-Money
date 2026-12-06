import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Loading, ToastProvider } from './components'
import { AuthProvider, homeFor, useAuth } from './context/AuthContext'
import { RoleLayout } from './pages/RoleLayout'
import { Landing } from './pages/public/Landing'
import { Login } from './pages/public/Login'
import { Register } from './pages/public/Register'
import { KashyConnect } from './pages/public/KashyConnect'
import { Dashboard } from './pages/borrower/Dashboard'
import { Onboarding } from './pages/borrower/Onboarding'
import { Profile } from './pages/borrower/Profile'
import { Documents } from './pages/borrower/Documents'
import { Garants } from './pages/borrower/Garants'
import { Group } from './pages/borrower/Group'
import { Requests } from './pages/borrower/Requests'
import { GarantSpace } from './pages/garant/GarantSpace'
import { LenderQueue } from './pages/lender/LenderQueue'
import { LenderFile } from './pages/lender/LenderFile'
import { OrgPool } from './pages/org/OrgPool'
import { Solidarity } from './pages/shared/Solidarity'
import { Showcase } from './pages/kit/Showcase'
import { GarantProfilePage } from './pages/kit/GarantProfilePage'

function Home() {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  return user ? <Navigate to={homeFor(user.role)} replace /> : <Landing />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/connect/kashy" element={<KashyConnect />} />

            <Route element={<RoleLayout roles={['borrower']} />}>
              <Route path="/app" element={<Dashboard />} />
              <Route path="/app/onboarding" element={<Onboarding />} />
              <Route path="/app/profile" element={<Profile />} />
              <Route path="/app/documents" element={<Documents />} />
              <Route path="/app/garants" element={<Garants />} />
              <Route path="/app/group" element={<Group />} />
              <Route path="/app/requests" element={<Requests />} />
              <Route path="/garant" element={<GarantSpace />} />
            </Route>
            <Route element={<RoleLayout roles={['borrower', 'org']} />}>
              <Route path="/solidarity" element={<Solidarity />} />
            </Route>
            <Route element={<RoleLayout roles={['lender_agent']} />}>
              <Route path="/lender" element={<LenderQueue />} />
              <Route path="/lender/requests/:id" element={<LenderFile />} />
            </Route>
            <Route element={<RoleLayout roles={['org']} />}>
              <Route path="/org" element={<OrgPool />} />
            </Route>

            <Route path="/kit" element={<Showcase />} />
            <Route path="/kit/garant" element={<GarantProfilePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
