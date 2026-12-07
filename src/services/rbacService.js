/**
 * AUTRAIL Role-Based Access Control (RBAC) Service
 * Deny-by-default permission resolution, dynamic role & matrix management,
 * and privilege-escalation / last-Super-Admin protections.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { storageService } from './storageService';
import { auditLogService } from './auditLogService';
import {
  INITIAL_ROLES,
  INITIAL_PERMISSIONS,
  INITIAL_ROLE_PERMISSIONS,
  normalizeRoleSlug
} from './rbacConfig';

const ROLES_KEY = 'autrail_rbac_roles_v1';
const PERMS_KEY = 'autrail_rbac_permissions_v1';
const ROLE_PERMS_KEY = 'autrail_rbac_role_permissions_v1';
const PROFILES_KEY = 'autrail_user_profiles_v3';

function getStoredRoles() {
  const stored = storageService.getItem(ROLES_KEY, null);
  if (Array.isArray(stored) && stored.length > 0) return stored;
  storageService.setItem(ROLES_KEY, INITIAL_ROLES);
  return INITIAL_ROLES;
}

function saveStoredRoles(roles) {
  storageService.setItem(ROLES_KEY, roles);
}

function getStoredPermissions() {
  const stored = storageService.getItem(PERMS_KEY, null);
  if (Array.isArray(stored) && stored.length > 0) return stored;
  storageService.setItem(PERMS_KEY, INITIAL_PERMISSIONS);
  return INITIAL_PERMISSIONS;
}

function getStoredRolePermissions() {
  const stored = storageService.getItem(ROLE_PERMS_KEY, null);
  if (stored && typeof stored === 'object' && Object.keys(stored).length > 0) {
    return stored;
  }
  storageService.setItem(ROLE_PERMS_KEY, INITIAL_ROLE_PERMISSIONS);
  return INITIAL_ROLE_PERMISSIONS;
}

function saveStoredRolePermissions(matrix) {
  storageService.setItem(ROLE_PERMS_KEY, matrix);
}

function sanitizeUserRecord(u) {
  if (!u) return null;
  const { passwordHash, password, ...safe } = u;
  return {
    ...safe,
    isActive: safe.isActive !== false,
    roleSlug: normalizeRoleSlug(safe.roleSlug || safe.role)
  };
}

function getLocalProfilesRaw() {
  const stored = storageService.getItem(PROFILES_KEY, null);
  return Array.isArray(stored) ? stored : [];
}

function saveLocalProfilesRaw(profiles) {
  storageService.setItem(PROFILES_KEY, profiles);
}

export const rbacService = {
  /**
   * Resolve effective permission map { [permissionCode]: 'all' | 'assigned' | 'limited' }
   * Deny-by-default: inactive accounts or inactive roles receive empty permissions {}.
   */
  resolvePermissionsForProfile(profile) {
    if (!profile || profile.isActive === false) {
      return {};
    }

    const roles = getStoredRoles();
    const roleSlug = normalizeRoleSlug(profile.roleSlug || profile.role);
    const activeRole = roles.find((r) => r.slug === roleSlug && r.isActive !== false);
    if (!activeRole) {
      return {};
    }

    const matrix = getStoredRolePermissions();
    const assignedMap = matrix[activeRole.slug];
    if (!assignedMap || typeof assignedMap !== 'object') {
      return {};
    }

    return { ...assignedMap };
  },

  /**
   * Check whether a resolved permission map grants a specific permission code
   */
  hasPermission(permissionMap, code) {
    if (!permissionMap || !code) return false;
    return Boolean(permissionMap[code]);
  },

  /**
   * Get the scope ('all' | 'assigned' | 'limited' | null) for a permission
   */
  getPermissionScope(permissionMap, code) {
    if (!permissionMap || !code) return null;
    return permissionMap[code] || null;
  },

  /**
   * Return all roles with assigned user counts
   */
  getRoles() {
    const roles = getStoredRoles();
    const profiles = getLocalProfilesRaw();

    return roles.map((role) => {
      const assignedUsersCount = profiles.filter(
        (p) => normalizeRoleSlug(p.roleSlug || p.role) === role.slug
      ).length;
      return {
        ...role,
        assignedUsersCount
      };
    });
  },

  /**
   * Return all granular permissions
   */
  getPermissions() {
    return getStoredPermissions();
  },

  /**
   * Return dynamic role-permission matrix { [roleSlug]: { [permCode]: scope } }
   */
  getRolePermissionsMatrix() {
    return getStoredRolePermissions();
  },

  /**
   * Create a new custom role
   */
  async createRole({ name, description = '' }, actorProfile) {
    const actorPerms = this.resolvePermissionsForProfile(actorProfile);
    if (!this.hasPermission(actorPerms, 'permissions.manage')) {
      await auditLogService.record({
        actorId: actorProfile?.id,
        actorEmail: actorProfile?.email,
        action: 'ROLE_CREATE',
        entityType: 'role',
        details: { name },
        status: 'DENIED'
      });
      throw new Error('HTTP 403: Missing permissions.manage permission.');
    }

    const cleanName = String(name || '').trim();
    if (cleanName.length < 2) {
      throw new Error('Role name must be at least 2 characters.');
    }

    const slug = normalizeRoleSlug(cleanName);
    const roles = getStoredRoles();
    if (roles.some((r) => r.slug === slug || r.name.toLowerCase() === cleanName.toLowerCase())) {
      throw new Error(`Role "${cleanName}" already exists.`);
    }

    const newRole = {
      id: `role-${Date.now()}`,
      slug,
      name: cleanName,
      description: String(description || '').trim() || 'Custom fleet role',
      isSystem: false,
      isActive: true,
      hierarchyLevel: 15,
      createdAt: new Date().toISOString()
    };

    saveStoredRoles([...roles, newRole]);

    // Initialize empty permission set for the new role (deny-by-default)
    const matrix = getStoredRolePermissions();
    saveStoredRolePermissions({ ...matrix, [slug]: {} });

    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase.from('roles').insert({
          slug: newRole.slug,
          name: newRole.name,
          description: newRole.description,
          is_system: false,
          is_active: true,
          hierarchy_level: 15
        });
      } catch {
        // Local state preserved
      }
    }

    await auditLogService.record({
      actorId: actorProfile?.id,
      actorEmail: actorProfile?.email,
      action: 'ROLE_CREATED',
      entityType: 'role',
      entityId: newRole.slug,
      details: { name: newRole.name, description: newRole.description },
      status: 'SUCCESS'
    });

    return newRole;
  },

  /**
   * Update role name/description or active status (Super Admin protected)
   */
  async updateRole(slug, updates, actorProfile) {
    const actorPerms = this.resolvePermissionsForProfile(actorProfile);
    if (!this.hasPermission(actorPerms, 'permissions.manage')) {
      throw new Error('HTTP 403: Missing permissions.manage permission.');
    }

    const roles = getStoredRoles();
    const target = roles.find((r) => r.slug === slug);
    if (!target) throw new Error('Role not found.');

    if (target.slug === 'super_admin' && updates.isActive === false) {
      throw new Error('Super Admin role cannot be deactivated.');
    }

    const nextName = updates.name !== undefined ? String(updates.name).trim() : target.name;
    if (!nextName || nextName.length < 2) {
      throw new Error('Role name must be at least 2 characters.');
    }

    if (target.slug === 'super_admin' && nextName !== 'Super Admin') {
      throw new Error('Super Admin role name is protected.');
    }

    const updatedRoles = roles.map((r) =>
      r.slug === slug
        ? {
            ...r,
            name: nextName,
            description: updates.description !== undefined ? String(updates.description).trim() : r.description,
            isActive: updates.isActive !== undefined ? Boolean(updates.isActive) : r.isActive,
            updatedAt: new Date().toISOString()
          }
        : r
    );

    saveStoredRoles(updatedRoles);

    await auditLogService.record({
      actorId: actorProfile?.id,
      actorEmail: actorProfile?.email,
      action: 'ROLE_UPDATED',
      entityType: 'role',
      entityId: slug,
      details: { updates },
      status: 'SUCCESS'
    });

    return updatedRoles.find((r) => r.slug === slug);
  },

  /**
   * Delete a custom role (blocks system roles and roles still assigned to users)
   */
  async deleteRole(slug, actorProfile) {
    const actorPerms = this.resolvePermissionsForProfile(actorProfile);
    if (!this.hasPermission(actorPerms, 'permissions.manage')) {
      throw new Error('HTTP 403: Missing permissions.manage permission.');
    }

    const roles = getStoredRoles();
    const target = roles.find((r) => r.slug === slug);
    if (!target) throw new Error('Role not found.');

    if (target.slug === 'super_admin' || target.isSystem) {
      throw new Error(`System role "${target.name}" cannot be deleted.`);
    }

    const profiles = getLocalProfilesRaw();
    const assignedCount = profiles.filter((p) => normalizeRoleSlug(p.roleSlug || p.role) === slug).length;
    if (assignedCount > 0) {
      throw new Error(`Cannot delete "${target.name}": ${assignedCount} user(s) are still assigned to this role. Reassign them first.`);
    }

    saveStoredRoles(roles.filter((r) => r.slug !== slug));

    const matrix = getStoredRolePermissions();
    const { [slug]: _removed, ...restMatrix } = matrix;
    saveStoredRolePermissions(restMatrix);

    await auditLogService.record({
      actorId: actorProfile?.id,
      actorEmail: actorProfile?.email,
      action: 'ROLE_DELETED',
      entityType: 'role',
      entityId: slug,
      details: { name: target.name },
      status: 'SUCCESS'
    });

    return true;
  },

  /**
   * Persist updated permission matrix (locks Super Admin permissions against accidental stripping)
   */
  async savePermissionMatrix(nextMatrix, actorProfile) {
    const actorPerms = this.resolvePermissionsForProfile(actorProfile);
    if (!this.hasPermission(actorPerms, 'permissions.manage')) {
      await auditLogService.record({
        actorId: actorProfile?.id,
        actorEmail: actorProfile?.email,
        action: 'PERMISSIONS_MATRIX_UPDATE',
        entityType: 'role_permissions',
        status: 'DENIED'
      });
      throw new Error('HTTP 403: Missing permissions.manage permission.');
    }

    // Protect Super Admin from losing critical system administration permissions
    const protectedSuper = {
      ...(nextMatrix.super_admin || INITIAL_ROLE_PERMISSIONS.super_admin),
      'permissions.manage': 'all',
      'users.view': 'all',
      'users.assign_role': 'all',
      'audit_logs.view': 'all',
      'settings.manage': 'all'
    };

    const sanitizedMatrix = {
      ...nextMatrix,
      super_admin: protectedSuper
    };

    saveStoredRolePermissions(sanitizedMatrix);

    await auditLogService.record({
      actorId: actorProfile?.id,
      actorEmail: actorProfile?.email,
      action: 'PERMISSIONS_MATRIX_UPDATED',
      entityType: 'role_permissions',
      entityId: 'global_matrix',
      details: { rolesUpdated: Object.keys(sanitizedMatrix) },
      status: 'SUCCESS'
    });

    return sanitizedMatrix;
  },

  /**
   * List users safely (never returns password hashes or secrets)
   */
  getUsers(actorProfile, { search = '', roleFilter = 'ALL' } = {}) {
    const actorPerms = this.resolvePermissionsForProfile(actorProfile);
    if (!this.hasPermission(actorPerms, 'users.view')) {
      throw new Error('HTTP 403: Missing users.view permission.');
    }

    const raw = getLocalProfilesRaw();
    const q = String(search || '').trim().toLowerCase();

    return raw
      .map(sanitizeUserRecord)
      .filter((u) => {
        if (roleFilter !== 'ALL' && normalizeRoleSlug(u.roleSlug || u.role) !== roleFilter) {
          return false;
        }
        if (q) {
          const hay = `${u.fullName} ${u.email} ${u.role} ${u.companyName || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  },

  /**
   * Create a new user from User Management (requires users.create)
   */
  async createUser({ fullName, email, password, phone = '', roleSlug = 'viewer', companyName = 'Northstar Logistics' }, actorProfile) {
    const actorPerms = this.resolvePermissionsForProfile(actorProfile);
    if (!this.hasPermission(actorPerms, 'users.create')) {
      await auditLogService.record({
        actorId: actorProfile?.id,
        actorEmail: actorProfile?.email,
        action: 'USER_CREATE',
        entityType: 'user',
        details: { email, roleSlug },
        status: 'DENIED'
      });
      throw new Error('HTTP 403: Missing users.create permission.');
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(fullName || '').trim();
    if (!cleanName || !cleanEmail) {
      throw new Error('Full name and email are required.');
    }
    if (!password || String(password).length < 8) {
      throw new Error('Password must be at least 8 characters.');
    }

    const roles = getStoredRoles();
    const targetRole = roles.find((r) => r.slug === normalizeRoleSlug(roleSlug));
    if (!targetRole) throw new Error('Invalid role selected.');

    // Prevent privilege escalation: non-Super-Admin cannot create a Super Admin
    const actorSlug = normalizeRoleSlug(actorProfile?.roleSlug || actorProfile?.role);
    if (targetRole.slug === 'super_admin' && actorSlug !== 'super_admin') {
      throw new Error('HTTP 403: Only a Super Admin can create another Super Admin.');
    }

    const profiles = getLocalProfilesRaw();
    if (profiles.some((p) => p.email.toLowerCase() === cleanEmail)) {
      throw new Error('An account with this email already exists.');
    }

    const newUser = {
      id: `usr-${Date.now()}`,
      email: cleanEmail,
      passwordHash: password,
      fullName: cleanName,
      phone,
      role: targetRole.name,
      roleSlug: targetRole.slug,
      companyName,
      avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(cleanName)}`,
      emailConfirmed: true,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    saveLocalProfilesRaw([...profiles, newUser]);

    await auditLogService.record({
      actorId: actorProfile?.id,
      actorEmail: actorProfile?.email,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: newUser.id,
      details: { email: newUser.email, role: targetRole.name },
      status: 'SUCCESS'
    });

    return sanitizeUserRecord(newUser);
  },

  /**
   * Assign or change a user's role with strict self-escalation & last-Super-Admin guards
   */
  async assignUserRole(targetUserId, nextRoleSlug, actorProfile) {
    const actorPerms = this.resolvePermissionsForProfile(actorProfile);
    if (!this.hasPermission(actorPerms, 'users.assign_role')) {
      await auditLogService.record({
        actorId: actorProfile?.id,
        actorEmail: actorProfile?.email,
        action: 'USER_ROLE_CHANGE',
        entityType: 'user',
        entityId: targetUserId,
        details: { nextRoleSlug },
        status: 'DENIED'
      });
      throw new Error('HTTP 403: Missing users.assign_role permission.');
    }

    if (actorProfile?.id === targetUserId) {
      await auditLogService.record({
        actorId: actorProfile?.id,
        actorEmail: actorProfile?.email,
        action: 'USER_SELF_ROLE_CHANGE',
        entityType: 'user',
        entityId: targetUserId,
        details: { nextRoleSlug },
        status: 'DENIED'
      });
      throw new Error('Security policy: Users cannot modify their own role.');
    }

    const roles = getStoredRoles();
    const targetRole = roles.find((r) => r.slug === normalizeRoleSlug(nextRoleSlug));
    if (!targetRole || targetRole.isActive === false) {
      throw new Error('Selected role is invalid or inactive.');
    }

    const actorSlug = normalizeRoleSlug(actorProfile?.roleSlug || actorProfile?.role);
    const actorRoleObj = roles.find((r) => r.slug === actorSlug);
    if (actorSlug !== 'super_admin' && (targetRole.hierarchyLevel || 0) >= (actorRoleObj?.hierarchyLevel || 0)) {
      throw new Error('HTTP 403: Cannot assign a role equal to or higher than your own privilege level.');
    }

    const profiles = getLocalProfilesRaw();
    const targetUser = profiles.find((p) => p.id === targetUserId);
    if (!targetUser) throw new Error('User not found.');

    const currentTargetSlug = normalizeRoleSlug(targetUser.roleSlug || targetUser.role);
    if (currentTargetSlug === 'super_admin' && targetRole.slug !== 'super_admin') {
      const activeSuperAdmins = profiles.filter(
        (p) => normalizeRoleSlug(p.roleSlug || p.role) === 'super_admin' && p.isActive !== false
      );
      if (activeSuperAdmins.length <= 1) {
        throw new Error('Cannot demote the last active Super Admin account.');
      }
    }

    const updated = profiles.map((p) =>
      p.id === targetUserId
        ? {
            ...p,
            role: targetRole.name,
            roleSlug: targetRole.slug,
            updatedAt: new Date().toISOString()
          }
        : p
    );
    saveLocalProfilesRaw(updated);

    await auditLogService.record({
      actorId: actorProfile?.id,
      actorEmail: actorProfile?.email,
      action: 'USER_ROLE_CHANGED',
      entityType: 'user',
      entityId: targetUserId,
      details: {
        targetEmail: targetUser.email,
        previousRole: targetUser.role,
        newRole: targetRole.name
      },
      status: 'SUCCESS'
    });

    return sanitizeUserRecord(updated.find((p) => p.id === targetUserId));
  },

  /**
   * Activate or deactivate a user account (protects last active Super Admin & self-deactivation)
   */
  async toggleUserActive(targetUserId, isActive, actorProfile) {
    const actorPerms = this.resolvePermissionsForProfile(actorProfile);
    if (!this.hasPermission(actorPerms, 'users.edit')) {
      throw new Error('HTTP 403: Missing users.edit permission.');
    }

    if (actorProfile?.id === targetUserId && !isActive) {
      throw new Error('You cannot deactivate your own active session account.');
    }

    const profiles = getLocalProfilesRaw();
    const targetUser = profiles.find((p) => p.id === targetUserId);
    if (!targetUser) throw new Error('User not found.');

    if (!isActive && normalizeRoleSlug(targetUser.roleSlug || targetUser.role) === 'super_admin') {
      const activeSuperAdmins = profiles.filter(
        (p) => normalizeRoleSlug(p.roleSlug || p.role) === 'super_admin' && p.isActive !== false
      );
      if (activeSuperAdmins.length <= 1) {
        throw new Error('Cannot deactivate the last active Super Admin account.');
      }
    }

    const updated = profiles.map((p) =>
      p.id === targetUserId
        ? { ...p, isActive: Boolean(isActive), updatedAt: new Date().toISOString() }
        : p
    );
    saveLocalProfilesRaw(updated);

    await auditLogService.record({
      actorId: actorProfile?.id,
      actorEmail: actorProfile?.email,
      action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entityType: 'user',
      entityId: targetUserId,
      details: { targetEmail: targetUser.email },
      status: 'SUCCESS'
    });

    return sanitizeUserRecord(updated.find((p) => p.id === targetUserId));
  }
};

export default rbacService;
