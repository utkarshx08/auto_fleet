import { useAuth } from '../context/AuthContext';

export function usePermission(permissionCode) {
  const { hasPermission, getPermissionScope } = useAuth();
  if (!permissionCode) return true;
  return hasPermission(permissionCode);
}

export function usePermissions() {
  const { permissions, roleSlug, hasPermission, hasAnyPermission, getPermissionScope } = useAuth();
  return {
    permissions,
    roleSlug,
    hasPermission,
    hasAnyPermission,
    getPermissionScope
  };
}

export default usePermission;
