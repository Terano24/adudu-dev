import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext.jsx'
import AccessDenied from './AccessDenied.jsx'

/** @param {{ children: React.ReactNode, allowedRoles?: string[], requiredCapability?: { action: string, resource: string } }} props */
export default function ProtectedRoute({ children, allowedRoles, requiredCapability }) {
  const { isAuthenticated, user, can, status, retry } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="app-status-screen" role="status">
        Memuat sesi…
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="app-status-screen" role="alert">
        <p>Server SenaFlow tidak dapat dihubungi.</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
          Coba lagi
        </button>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="wrap page-container">
        <AccessDenied
          title="Akses Halaman Dibatasi"
          message={`Halaman ini hanya dapat diakses oleh peran: ${allowedRoles.join(', ')}.`}
          requiredPermission={`Role in [${allowedRoles.join(', ')}]`}
        />
      </div>
    )
  }

  if (requiredCapability && !can(requiredCapability.action, requiredCapability.resource)) {
    return (
      <div className="wrap page-container">
        <AccessDenied
          title="Aksi Dilarang"
          message="Anda tidak memiliki kapabilitas yang diperlukan untuk melihat halaman ini."
          requiredPermission={`${requiredCapability.action}:${requiredCapability.resource}`}
        />
      </div>
    )
  }

  return children
}
