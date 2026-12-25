import React, { useState, useMemo } from 'react';
import {
  Plus,
  Shield,
  CheckCircle2,
  XCircle,
  Lock
} from 'lucide-react';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';
import SearchBar from '../components/common/SearchBar';
import PermissionGate from '../components/auth/PermissionGate';
import { rbacService } from '../services/rbacService';
import { useAuth } from '../context/AuthContext';

export default function UserManagement({ onShowToast }) {
  const { profile, hasPermission, refreshPermissions } = useAuth();
  const [refreshTick, setRefreshTick] = useState(0);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');

  // Create User Modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [roleSlug, setRoleSlug] = useState('viewer');

  const roles = useMemo(() => rbacService.getRoles(), [refreshTick]);
  const users = useMemo(
    () => rbacService.getUsers(profile, { search, roleFilter }),
    [profile, search, roleFilter, refreshTick]
  );

  const canAssignRole = hasPermission('users.assign_role');
  const canEditUsers = hasPermission('users.edit');

  const reload = () => {
    setRefreshTick((t) => t + 1);
    window.dispatchEvent(new Event('autrail_rbac_updated'));
    refreshPermissions();
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await rbacService.createUser({ fullName, email, phone, password, roleSlug }, profile);
      setIsCreateOpen(false);
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setRoleSlug('viewer');
      reload();
      onShowToast?.('User account created successfully.', 'success');
    } catch (err) {
      onShowToast?.(err.message || 'Failed to create user.', 'error');
    }
  };

  const handleRoleChange = async (targetUser, nextSlug) => {
    try {
      await rbacService.assignUserRole(targetUser.id, nextSlug, profile);
      reload();
      onShowToast?.(`Updated role for ${targetUser.fullName}.`, 'success');
    } catch (err) {
      onShowToast?.(err.message || 'Role assignment blocked.', 'error');
    }
  };

  const handleToggleActive = async (targetUser) => {
    try {
      const next = targetUser.isActive === false;
      await rbacService.toggleUserActive(targetUser.id, next, profile);
      reload();
      onShowToast?.(
        `${targetUser.fullName} ${next ? 'activated' : 'deactivated'}.`,
        next ? 'success' : 'warning'
      );
    } catch (err) {
      onShowToast?.(err.message || 'Action blocked by security policy.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex items-end justify-between py-2 max-md:flex-col max-md:items-start max-md:gap-4">
        <div>
          <span className="font-mono text-[10px] tracking-[1.2px] text-[#858894] uppercase block mb-1">
            Identity & Access Control
          </span>
          <h1 className="text-[28px] tracking-[-1px] font-bold text-[#f0f0f4] m-0">
            User Management<span className="text-[#ad91ff]">.</span>
          </h1>
          <p className="text-xs text-[#898c98] mt-1 mb-0">
            Manage fleet personnel accounts, assign roles, and enforce least-privilege access.
          </p>
        </div>

        <PermissionGate permission="users.create">
          <Button variant="primary" icon={Plus} onClick={() => setIsCreateOpen(true)}>
            Create User
          </Button>
        </PermissionGate>
      </section>

      {/* Filter Toolbar */}
      <div className="bg-[#17191f] border border-[#292c35] rounded-[10px] p-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap flex-1">
          <SearchBar
            value={search}
            onChange={setSearch}
            onClear={() => setSearch('')}
            placeholder="Search by name, email, or role..."
            width="w-72 max-sm:w-full"
          />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#20222a] border border-[#30333d] text-xs font-medium text-[#e0e0e7] outline-none focus:border-[#b49aff]"
          >
            <option value="ALL">All Roles</option>
            {roles.map((r) => (
              <option key={r.slug} value={r.slug}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs font-mono font-semibold text-[#858894] tabular-nums">
          {users.length} account{users.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Users Table */}
      <div className="bg-[#17191f] border border-[#292c35] rounded-[10px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-[#121319] border-b border-[#292c35] font-mono text-[10px] font-semibold text-[#858894] uppercase tracking-wider">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Role Assignment</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Enrolled</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252730] text-xs">
              {users.map((u) => {
                const isSelf = u.id === profile?.id;
                const isActive = u.isActive !== false;
                return (
                  <tr key={u.id} className="hover:bg-[#1c1e25] transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#24212f] text-[#c4b3ff] border border-[#3b3353] flex items-center justify-center font-bold text-xs shrink-0">
                          {(u.fullName || 'U').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#f0f0f4] flex items-center gap-1.5">
                            <span>{u.fullName}</span>
                            {isSelf && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#24212f] text-[#c4b3ff] border border-[#3b3353]">
                                You
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#858894]">{u.email}</div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      {canAssignRole && !isSelf ? (
                        <select
                          value={u.roleSlug}
                          onChange={(e) => handleRoleChange(u, e.target.value)}
                          aria-label={`Role for ${u.fullName}`}
                          className="h-8 px-2.5 rounded-lg bg-[#20222a] border border-[#30333d] text-xs font-semibold text-[#f0f0f4] outline-none focus:border-[#b49aff] cursor-pointer"
                        >
                          {roles
                            .filter((r) => r.isActive)
                            .map((r) => (
                              <option key={r.slug} value={r.slug}>
                                {r.name}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#20222a] text-[#e0e0e7] border border-[#30333d] font-semibold text-[11px]">
                          <Shield className="w-3 h-3 text-[#b49aff]" />
                          {u.role}
                          {isSelf && <Lock className="w-2.5 h-2.5 text-[#858894]" />}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#122822] text-[#8be0b3] border border-[#1d4c3e]">
                          <CheckCircle2 className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#2a161b] text-[#f87171] border border-[#522931]">
                          <XCircle className="w-3 h-3" /> Deactivated
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-[#858894] font-mono text-[11px] tabular-nums">
                      {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                    </td>

                    <td className="py-3 px-4 text-right">
                      {canEditUsers && !isSelf && (
                        <Button
                          variant={isActive ? 'quiet' : 'primary'}
                          size="sm"
                          onClick={() => handleToggleActive(u)}
                        >
                          {isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create New User Account"
      >
        <form onSubmit={handleCreateUser} className="space-y-3.5 text-xs">
          <div>
            <label className="font-semibold text-[#d1d1da] block mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Ananya Verma"
              className="w-full h-9 px-3 rounded-lg bg-[#20222a] border border-[#30333d] text-[#f0f0f4] outline-none focus:border-[#b49aff]"
            />
          </div>
          <div>
            <label className="font-semibold text-[#d1d1da] block mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ananya@autrail.io"
              className="w-full h-9 px-3 rounded-lg bg-[#20222a] border border-[#30333d] text-[#f0f0f4] outline-none focus:border-[#b49aff]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-[#d1d1da] block mb-1">Phone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="w-full h-9 px-3 rounded-lg bg-[#20222a] border border-[#30333d] text-[#f0f0f4] outline-none focus:border-[#b49aff]"
              />
            </div>
            <div>
              <label className="font-semibold text-[#d1d1da] block mb-1">Assign Role</label>
              <select
                value={roleSlug}
                onChange={(e) => setRoleSlug(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#20222a] border border-[#30333d] text-[#f0f0f4] outline-none focus:border-[#b49aff]"
              >
                {roles
                  .filter((r) => r.isActive)
                  .map((r) => (
                    <option key={r.slug} value={r.slug}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div>
            <label className="font-semibold text-[#d1d1da] block mb-1">Initial Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-9 px-3 rounded-lg bg-[#20222a] border border-[#30333d] text-[#f0f0f4] outline-none focus:border-[#b49aff]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="quiet" type="button" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Create Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
