import React from 'react';
import { useAuth } from '../../context/AuthContext';

/**
 * Declarative permission gate for buttons, sections, and actions.
 * Deny-by-default: renders fallback (null by default) if user lacks permission.
 */
export default function PermissionGate({ permission, anyOf, children, fallback = null }) {
  const { hasPermission, hasAnyPermission } = useAuth();

  let allowed = true;
  if (permission) {
    allowed = hasPermission(permission);
  } else if (Array.isArray(anyOf) && anyOf.length > 0) {
    allowed = hasAnyPermission(anyOf);
  }

  return allowed ? children : fallback;
}
