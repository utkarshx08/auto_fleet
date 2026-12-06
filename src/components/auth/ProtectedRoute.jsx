import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import PageLoader from '../common/PageLoader';
import AccessDenied from '../../pages/AccessDenied';
import { auditLogService } from '../../services/auditLogService';

export default function ProtectedRoute({
  children,
  requiredRole,
  requiredPermission,
  requiredAnyPermission
}) {
  const { isAuthenticated, isLoading, profile, hasPermission, hasAnyPermission } = useAuth();
  const location = useLocation();

  let isAuthorized = true;
  let missingLabel = '';

  if (isAuthenticated) {
    if (requiredPermission && !hasPermission(requiredPermission)) {
      isAuthorized = false;
      missingLabel = requiredPermission;
    } else if (Array.isArray(requiredAnyPermission) && requiredAnyPermission.length > 0 && !hasAnyPermission(requiredAnyPermission)) {
      isAuthorized = false;
      missingLabel = requiredAnyPermission.join(' or ');
    } else if (requiredRole && profile?.role !== requiredRole && profile?.role !== 'Super Admin' && profile?.role !== 'Administrator') {
      isAuthorized = false;
      missingLabel = `role:${requiredRole}`;
    }
  }

  useEffect(() => {
    if (!isLoading && isAuthenticated && !isAuthorized) {
      auditLogService.record({
        actorId: profile?.id,
        actorEmail: profile?.email,
        action: 'ROUTE_ACCESS_DENIED',
        entityType: 'route',
        entityId: location.pathname,
        details: { required: missingLabel, role: profile?.role },
        status: 'DENIED'
      });
    }
  }, [isLoading, isAuthenticated, isAuthorized, location.pathname, missingLabel, profile?.id, profile?.email, profile?.role]);

  if (isLoading) {
    return <PageLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isAuthorized) {
    return <AccessDenied requiredPermission={missingLabel} />;
  }

  return children;
}
