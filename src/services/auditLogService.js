/**
 * AUTRAIL Security Audit Logging Service
 * Records sensitive RBAC, user, permission, and access-control events.
 * Automatically redacts passwords, tokens, and secret fields before persistence.
 */
import { supabase, isSupabaseConfigured } from './supabaseClient';
import { storageService } from './storageService';

const AUDIT_LOGS_KEY = 'autrail_audit_logs_v1';
const MAX_LOCAL_LOGS = 500;

const SENSITIVE_KEY_PATTERN = /(password|pass|token|secret|apikey|api_key|hash|authorization|credential)/i;

function sanitizeDetails(details) {
  if (!details || typeof details !== 'object') return {};
  if (Array.isArray(details)) {
    return details.map((item) => (typeof item === 'object' ? sanitizeDetails(item) : item));
  }
  const clean = {};
  for (const [key, val] of Object.entries(details)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = '[REDACTED]';
    } else if (val && typeof val === 'object') {
      clean[key] = sanitizeDetails(val);
    } else {
      clean[key] = val;
    }
  }
  return clean;
}

function getLocalAuditLogs() {
  const stored = storageService.getItem(AUDIT_LOGS_KEY, null);
  if (Array.isArray(stored)) return stored;
  const initial = [
    {
      id: 'audit-seed-001',
      actorId: 'usr-admin-suryansh-001',
      actorEmail: 'suryansh.tyagi@autrail.io',
      action: 'RBAC_INITIALIZED',
      entityType: 'system',
      entityId: 'rbac_foundation',
      details: { rolesSeeded: 7, permissionsSeeded: 36 },
      status: 'SUCCESS',
      createdAt: new Date(Date.now() - 86400000).toISOString()
    }
  ];
  storageService.setItem(AUDIT_LOGS_KEY, initial);
  return initial;
}

export const auditLogService = {
  /**
   * Record a security or administrative event
   */
  async record({
    actorId = null,
    actorEmail = 'system',
    action,
    entityType,
    entityId = null,
    details = {},
    status = 'SUCCESS'
  }) {
    const entry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      actorId,
      actorEmail: actorEmail || 'unknown',
      action: String(action || 'UNKNOWN_ACTION').toUpperCase(),
      entityType: String(entityType || 'system'),
      entityId: entityId ? String(entityId) : null,
      details: sanitizeDetails(details),
      status: ['SUCCESS', 'DENIED', 'FAILED'].includes(status) ? status : 'SUCCESS',
      createdAt: new Date().toISOString()
    };

    // Persist locally first so audit trail is never lost offline
    const existing = getLocalAuditLogs();
    const updated = [entry, ...existing].slice(0, MAX_LOCAL_LOGS);
    storageService.setItem(AUDIT_LOGS_KEY, updated);

    // Sync to Supabase if configured (best-effort; never breaks caller)
    if (isSupabaseConfigured() && supabase) {
      try {
        await supabase.from('audit_logs').insert({
          actor_id: actorId && /^[0-9a-f-]{36}$/i.test(actorId) ? actorId : null,
          actor_email: entry.actorEmail,
          action: entry.action,
          entity_type: entry.entityType,
          entity_id: entry.entityId,
          details: entry.details,
          status: entry.status
        });
      } catch {
        // Local audit log already recorded
      }
    }

    return entry;
  },

  /**
   * Retrieve audit logs with optional filtering
   */
  getLogs({ search = '', action = 'ALL', status = 'ALL', entityType = 'ALL' } = {}) {
    const logs = getLocalAuditLogs();
    const q = String(search || '').trim().toLowerCase();

    return logs.filter((log) => {
      if (action !== 'ALL' && log.action !== action) return false;
      if (status !== 'ALL' && log.status !== status) return false;
      if (entityType !== 'ALL' && log.entityType !== entityType) return false;
      if (q) {
        const hay = `${log.actorEmail} ${log.action} ${log.entityType} ${log.entityId || ''} ${JSON.stringify(log.details || {})}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
};

export default auditLogService;
