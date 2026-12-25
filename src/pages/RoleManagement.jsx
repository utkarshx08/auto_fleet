import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Plus,
  Edit3,
  Trash2,
  Save,
  RotateCcw,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Users
} from 'lucide-react';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import SearchBar from '../components/common/SearchBar';
import { rbacService } from '../services/rbacService';
import { useAuth } from '../context/AuthContext';

const SCOPE_OPTIONS = [
  { value: '', label: 'No' },
  { value: 'all', label: 'Yes' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'limited', label: 'Limited' }
];

export default function RoleManagement({ onShowToast }) {
  const { profile, refreshPermissions } = useAuth();
  const [activeTab, setActiveTab] = useState('matrix');
  const [refreshTick, setRefreshTick] = useState(0);

  const roles = useMemo(() => rbacService.getRoles(), [refreshTick]);
  const permissions = useMemo(() => rbacService.getPermissions(), [refreshTick]);
  const savedMatrix = useMemo(() => rbacService.getRolePermissionsMatrix(), [refreshTick]);

  // Draft matrix for Save / Cancel workflow
  const [draftMatrix, setDraftMatrix] = useState(() => JSON.parse(JSON.stringify(savedMatrix)));
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Filters for Permission Matrix
  const [permSearch, setPermSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');

  // Role modal state
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');

  // Confirm save modal
  const [isConfirmSaveOpen, setIsConfirmSaveOpen] = useState(false);

  const modules = useMemo(() => {
    const set = new Set(permissions.map((p) => p.module));
    return ['ALL', ...Array.from(set)];
  }, [permissions]);

  const filteredPermissions = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    return permissions.filter((p) => {
      if (moduleFilter !== 'ALL' && p.module !== moduleFilter) return false;
      if (q) {
        const hay = `${p.code} ${p.name} ${p.module} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [permissions, permSearch, moduleFilter]);

  const reloadAll = () => {
    setRefreshTick((t) => t + 1);
    const fresh = rbacService.getRolePermissionsMatrix();
    setDraftMatrix(JSON.parse(JSON.stringify(fresh)));
    setHasUnsavedChanges(false);
    window.dispatchEvent(new Event('autrail_rbac_updated'));
    refreshPermissions();
  };

  const handleCellChange = (roleSlug, permCode, nextScope) => {
    if (roleSlug === 'super_admin') return;
    setDraftMatrix((prev) => {
      const rolePerms = { ...(prev[roleSlug] || {}) };
      if (!nextScope) {
        delete rolePerms[permCode];
      } else {
        rolePerms[permCode] = nextScope;
      }
      return {
        ...prev,
        [roleSlug]: rolePerms
      };
    });
    setHasUnsavedChanges(true);
  };

  const handleCancelMatrix = () => {
    setDraftMatrix(JSON.parse(JSON.stringify(savedMatrix)));
    setHasUnsavedChanges(false);
    onShowToast?.('Permission matrix changes discarded.', 'info');
  };

  const handleConfirmSaveMatrix = async () => {
    try {
      await rbacService.savePermissionMatrix(draftMatrix, profile);
      setIsConfirmSaveOpen(false);
      reloadAll();
      onShowToast?.('Role permissions updated and applied immediately.', 'success');
    } catch (err) {
      onShowToast?.(err.message || 'Failed to update permissions.', 'error');
    }
  };

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDesc('');
    setIsRoleModalOpen(true);
  };

  const openEditRole = (role) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDesc(role.description || '');
    setIsRoleModalOpen(true);
  };

  const handleSaveRole = async (e) => {
    e.preventDefault();
    try {
      if (editingRole) {
        await rbacService.updateRole(editingRole.slug, { name: roleName, description: roleDesc }, profile);
        onShowToast?.(`Role "${roleName}" updated.`, 'success');
      } else {
        await rbacService.createRole({ name: roleName, description: roleDesc }, profile);
        onShowToast?.(`Role "${roleName}" created.`, 'success');
      }
      setIsRoleModalOpen(false);
      reloadAll();
    } catch (err) {
      onShowToast?.(err.message || 'Failed to save role.', 'error');
    }
  };

  const handleToggleRoleActive = async (role) => {
    try {
      await rbacService.updateRole(role.slug, { isActive: !role.isActive }, profile);
      reloadAll();
      onShowToast?.(`Role "${role.name}" ${!role.isActive ? 'activated' : 'deactivated'}.`, 'info');
    } catch (err) {
      onShowToast?.(err.message || 'Failed to update role status.', 'error');
    }
  };

  const handleDeleteRole = async (role) => {
    try {
      await rbacService.deleteRole(role.slug, profile);
      reloadAll();
      onShowToast?.(`Role "${role.name}" deleted.`, 'warning');
    } catch (err) {
      onShowToast?.(err.message || 'Cannot delete role.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex items-end justify-between py-2 max-md:flex-col max-md:items-start max-md:gap-4">
        <div>
          <span className="font-mono text-[10px] tracking-[1.2px] text-[#858894] uppercase block mb-1">
            Security & Access Governance
          </span>
          <h1 className="text-[28px] tracking-[-1px] font-bold text-[#f0f0f4] m-0">
            Role & Permission Management<span className="text-[#ad91ff]">.</span>
          </h1>
          <p className="text-xs text-[#898c98] mt-1 mb-0">
            Configure roles, manage granular module permissions, and enforce deny-by-default access control.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button variant="primary" icon={Plus} onClick={openCreateRole}>
            Create Role
          </Button>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#252730] pb-3 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('matrix')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
            activeTab === 'matrix'
              ? 'bg-[#24212f] text-[#e9e2ff] border border-[#b49aff]/40 shadow-2xs'
              : 'text-[#9b9da8] hover:bg-[#17191f] hover:text-[#f0f0f4] border border-transparent'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#b49aff]" />
          <span>Permission Matrix ({permissions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('roles')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
            activeTab === 'roles'
              ? 'bg-[#24212f] text-[#e9e2ff] border border-[#b49aff]/40 shadow-2xs'
              : 'text-[#9b9da8] hover:bg-[#17191f] hover:text-[#f0f0f4] border border-transparent'
          }`}
        >
          <Users className="w-3.5 h-3.5 text-[#b49aff]" />
          <span>Roles Directory ({roles.length})</span>
        </button>
      </div>

      {/* TAB 1: DYNAMIC PERMISSION MATRIX */}
      {activeTab === 'matrix' && (
        <div className="bg-[#17191f] border border-[#292c35] rounded-[10px] p-5 space-y-4">
          {/* Toolbar */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 flex-wrap flex-1">
              <SearchBar
                value={permSearch}
                onChange={setPermSearch}
                onClear={() => setPermSearch('')}
                placeholder="Search permissions (e.g. trips.assign, vehicles)..."
                width="w-72 max-sm:w-full"
              />
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="h-9 px-3 rounded-lg bg-[#20222a] border border-[#30333d] text-xs font-medium text-[#e0e0e7] outline-none focus:border-[#b49aff]"
              >
                {modules.map((m) => (
                  <option key={m} value={m}>
                    {m === 'ALL' ? 'All Modules' : m}
                  </option>
                ))}
              </select>
            </div>

            {hasUnsavedChanges && (
              <div className="flex items-center gap-2">
                <Button variant="quiet" size="sm" icon={RotateCcw} onClick={handleCancelMatrix}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" icon={Save} onClick={() => setIsConfirmSaveOpen(true)}>
                  Save Changes
                </Button>
              </div>
            )}
          </div>

          {/* Responsive Matrix Table */}
          <div className="overflow-x-auto border border-[#292c35] rounded-[8px]">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-[#121319] border-b border-[#292c35]">
                  <th className="py-3 px-4 font-mono text-[10px] font-semibold text-[#858894] uppercase tracking-wider sticky left-0 bg-[#121319] z-10 min-w-[230px]">
                    Permission
                  </th>
                  {roles.map((role) => (
                    <th key={role.slug} className="py-3 px-3 text-center text-[11px] font-semibold text-[#e0e0e7] min-w-[115px]">
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="truncate max-w-[110px]">{role.name}</span>
                        {role.slug === 'super_admin' && (
                          <span className="inline-flex items-center gap-1 text-[9px] text-[#b49aff] font-medium">
                            <Lock className="w-2.5 h-2.5" /> Protected
                          </span>
                        )}
                        {!role.isActive && (
                          <span className="text-[9px] text-rose-400 font-medium">Inactive</span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252730] text-xs">
                {filteredPermissions.map((perm) => (
                  <tr key={perm.code} className="hover:bg-[#1c1e25] transition-colors">
                    <td className="py-2.5 px-4 sticky left-0 bg-[#17191f] z-10 border-r border-[#252730]">
                      <div className="font-semibold text-[#f0f0f4]">{perm.name}</div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <code className="text-[10px] font-mono text-[#c4b3ff] bg-[#24212f] px-1.5 py-0.5 rounded border border-[#3b3353]">
                          {perm.code}
                        </code>
                        <span className="text-[10px] text-[#858894]">{perm.module}</span>
                      </div>
                    </td>
                    {roles.map((role) => {
                      const val = (draftMatrix[role.slug] && draftMatrix[role.slug][perm.code]) || '';
                      const isLocked = role.slug === 'super_admin';
                      return (
                        <td key={`${perm.code}-${role.slug}`} className="py-2 px-2 text-center">
                          {isLocked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#24212f] text-[#c4b3ff] text-[11px] font-semibold border border-[#3b3353]">
                              <CheckCircle2 className="w-3 h-3" /> Yes
                            </span>
                          ) : (
                            <select
                              value={val}
                              onChange={(e) => handleCellChange(role.slug, perm.code, e.target.value)}
                              aria-label={`${perm.name} for ${role.name}`}
                              className={`h-7 px-2 rounded-md text-[11px] font-semibold border outline-none cursor-pointer transition-colors ${
                                val === 'all'
                                  ? 'bg-[#122822] text-[#8be0b3] border-[#1d4c3e]'
                                  : val === 'assigned'
                                  ? 'bg-[#2a2117] text-[#fbbf24] border-[#523d20]'
                                  : val === 'limited'
                                  ? 'bg-[#192538] text-[#7dd3fc] border-[#29446b]'
                                  : 'bg-[#20222a] text-[#858894] border-[#30333d]'
                              }`}
                            >
                              {SCOPE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value} className="bg-[#17191f] text-[#f0f0f4]">
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ROLES DIRECTORY */}
      {activeTab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {roles.map((role) => (
            <div
              key={role.slug}
              className="bg-[#17191f] border border-[#292c35] rounded-[10px] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#f0f0f4] m-0">{role.name}</h3>
                      {role.isSystem && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#24212f] text-[#c4b3ff] border border-[#3b3353]">
                          System
                        </span>
                      )}
                    </div>
                    <code className="text-[10px] font-mono text-[#858894]">{role.slug}</code>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      role.isActive
                        ? 'bg-[#122822] text-[#8be0b3] border-[#1d4c3e]'
                        : 'bg-[#2a161b] text-[#f87171] border-[#522931]'
                    }`}
                  >
                    {role.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <p className="text-xs text-[#a5a7b0] mt-2.5 leading-relaxed">{role.description}</p>
              </div>

              <div className="pt-3 border-t border-[#252730] flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#858894] tabular-nums">
                  {role.assignedUsersCount} user{role.assignedUsersCount === 1 ? '' : 's'} assigned
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditRole(role)}
                    disabled={role.slug === 'super_admin'}
                    className="p-1.5 rounded-lg text-[#858894] hover:text-[#c4b3ff] hover:bg-[#24212f] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    title={role.slug === 'super_admin' ? 'Super Admin is protected' : 'Edit role'}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>

                  {role.slug !== 'super_admin' && (
                    <button
                      type="button"
                      onClick={() => handleToggleRoleActive(role)}
                      className="px-2 py-1 rounded-md text-[11px] font-semibold bg-[#20222a] hover:bg-[#2a2d38] text-[#e0e0e7] border border-[#30333d] transition-colors cursor-pointer"
                    >
                      {role.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  )}

                  {!role.isSystem && (
                    <button
                      type="button"
                      onClick={() => handleDeleteRole(role)}
                      className="p-1.5 rounded-lg text-[#f87171] hover:bg-[#2a161b] transition-colors cursor-pointer"
                      title="Delete custom role"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Role Modal */}
      <Modal
        isOpen={isRoleModalOpen}
        onClose={() => setIsRoleModalOpen(false)}
        title={editingRole ? `Edit Role: ${editingRole.name}` : 'Create New Role'}
      >
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-[#d1d1da] block mb-1">Role Name</label>
            <input
              type="text"
              required
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="e.g. Regional Safety Auditor"
              className="w-full h-9 px-3 rounded-lg bg-[#20222a] border border-[#30333d] text-xs text-[#f0f0f4] outline-none focus:border-[#b49aff]"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#d1d1da] block mb-1">Description</label>
            <textarea
              rows={3}
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              placeholder="Describe responsibilities and operational scope..."
              className="w-full p-3 rounded-lg bg-[#20222a] border border-[#30333d] text-xs text-[#f0f0f4] outline-none focus:border-[#b49aff]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" type="button" onClick={() => setIsRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              {editingRole ? 'Update Role' : 'Create Role'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Confirm Sensitive Matrix Save Modal */}
      <Modal
        isOpen={isConfirmSaveOpen}
        onClose={() => setIsConfirmSaveOpen(false)}
        title="Confirm Permission Matrix Update"
      >
        <div className="space-y-4 text-xs text-[#a5a7b0]">
          <div className="flex items-start gap-3 p-3 rounded-xl bg-[#2a2117] border border-[#523d20] text-[#fbbf24]">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="m-0 leading-relaxed">
              Updating role permissions takes effect immediately for all assigned users across routes, navigation, and actions.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="quiet" onClick={() => setIsConfirmSaveOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" icon={Save} onClick={handleConfirmSaveMatrix}>
              Confirm & Apply
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
