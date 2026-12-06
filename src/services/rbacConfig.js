/**
 * AUTRAIL RBAC Canonical Configuration & Seed Definitions
 * Single source of truth for initial roles, granular permissions, and legacy role normalization.
 */

export const INITIAL_ROLES = [
  {
    id: 'role-super-admin',
    slug: 'super_admin',
    name: 'Super Admin',
    description: 'Full system access across all modules, users, roles, permissions, and audit logs.',
    isSystem: true,
    isActive: true,
    hierarchyLevel: 100
  },
  {
    id: 'role-fleet-manager',
    slug: 'fleet_manager',
    name: 'Fleet Manager',
    description: 'Overall fleet operations: vehicles, drivers, maintenance, fuel, GPS, geofencing, trips, and operational reports.',
    isSystem: true,
    isActive: true,
    hierarchyLevel: 80
  },
  {
    id: 'role-dispatcher',
    slug: 'dispatcher',
    name: 'Dispatcher',
    description: 'Daily trip operations: view available vehicles/drivers, create/edit/assign trips, monitor GPS and trip history.',
    isSystem: true,
    isActive: true,
    hierarchyLevel: 60
  },
  {
    id: 'role-accountant-finance',
    slug: 'accountant_finance',
    name: 'Accountant / Finance',
    description: 'Fleet finances: view/manage fuel purchases, trip expenses, maintenance costs, and financial reports.',
    isSystem: true,
    isActive: true,
    hierarchyLevel: 50
  },
  {
    id: 'role-maintenance-staff',
    slug: 'maintenance_staff',
    name: 'Maintenance Staff',
    description: 'Vehicle servicing: view assigned vehicles, maintenance history/schedules, create/update work orders and repair costs.',
    isSystem: true,
    isActive: true,
    hierarchyLevel: 40
  },
  {
    id: 'role-driver',
    slug: 'driver',
    name: 'Driver',
    description: 'Assigned vehicle and trip execution: view own profile, assigned vehicle, assigned trips, update status, submit trip expenses.',
    isSystem: true,
    isActive: true,
    hierarchyLevel: 20
  },
  {
    id: 'role-viewer',
    slug: 'viewer',
    name: 'Viewer',
    description: 'Read-only access to explicitly permitted operational modules and records.',
    isSystem: true,
    isActive: true,
    hierarchyLevel: 10
  }
];

export const INITIAL_PERMISSIONS = [
  // Users
  { code: 'users.view', name: 'View Users', module: 'Users', description: 'View user directory and assigned roles' },
  { code: 'users.create', name: 'Create Users', module: 'Users', description: 'Create new user accounts' },
  { code: 'users.edit', name: 'Edit Users', module: 'Users', description: 'Edit user details and activation status' },
  { code: 'users.delete', name: 'Delete Users', module: 'Users', description: 'Deactivate or remove user accounts' },
  { code: 'users.assign_role', name: 'Assign User Roles', module: 'Users', description: 'Assign or change roles for user accounts' },

  // Vehicles
  { code: 'vehicles.view', name: 'View Vehicles', module: 'Vehicles', description: 'View fleet vehicle directory and telemetry details' },
  { code: 'vehicles.create', name: 'Create Vehicles', module: 'Vehicles', description: 'Register new vehicles in the fleet' },
  { code: 'vehicles.edit', name: 'Edit Vehicles', module: 'Vehicles', description: 'Update vehicle details and status' },
  { code: 'vehicles.delete', name: 'Delete Vehicles', module: 'Vehicles', description: 'Remove vehicles from the fleet' },

  // Drivers
  { code: 'drivers.view', name: 'View Drivers', module: 'Drivers', description: 'View driver profiles, licences, and assignments' },
  { code: 'drivers.create', name: 'Create Drivers', module: 'Drivers', description: 'Onboard new drivers' },
  { code: 'drivers.edit', name: 'Edit Drivers', module: 'Drivers', description: 'Update driver profiles and vehicle assignments' },
  { code: 'drivers.delete', name: 'Delete Drivers', module: 'Drivers', description: 'Remove drivers from active roster' },

  // Trips
  { code: 'trips.view', name: 'View Trips', module: 'Trips', description: 'View trips, routes, and trip history' },
  { code: 'trips.create', name: 'Create Trips', module: 'Trips', description: 'Create new dispatch trips' },
  { code: 'trips.edit', name: 'Edit Trips', module: 'Trips', description: 'Edit trip details and waypoints' },
  { code: 'trips.delete', name: 'Delete Trips', module: 'Trips', description: 'Delete trips' },
  { code: 'trips.assign', name: 'Assign Trips', module: 'Trips', description: 'Assign drivers and vehicles to trips' },
  { code: 'trips.update_status', name: 'Update Trip Status', module: 'Trips', description: 'Update live trip progress and completion status' },

  // Maintenance
  { code: 'maintenance.view', name: 'View Maintenance', module: 'Maintenance', description: 'View maintenance schedules and service history' },
  { code: 'maintenance.create', name: 'Create Maintenance', module: 'Maintenance', description: 'Create maintenance schedules and repair records' },
  { code: 'maintenance.edit', name: 'Edit Maintenance', module: 'Maintenance', description: 'Update maintenance status and repair costs' },
  { code: 'maintenance.delete', name: 'Delete Maintenance', module: 'Maintenance', description: 'Delete maintenance schedules or records' },

  // Fuel
  { code: 'fuel.view', name: 'View Fuel', module: 'Fuel', description: 'View fuel purchases and consumption history' },
  { code: 'fuel.create', name: 'Create Fuel', module: 'Fuel', description: 'Log fuel purchases and expense records' },
  { code: 'fuel.edit', name: 'Edit Fuel', module: 'Fuel', description: 'Update fuel purchase records and anomaly reviews' },
  { code: 'fuel.delete', name: 'Delete Fuel', module: 'Fuel', description: 'Delete fuel purchase records' },

  // GPS & Geofencing
  { code: 'gps.view', name: 'View GPS Tracking', module: 'GPS', description: 'View live vehicle locations, routes, and transponder telemetry' },
  { code: 'geofencing.view', name: 'View Geofencing', module: 'Geofencing', description: 'View geofence zones and entry/exit alerts' },
  { code: 'geofencing.manage', name: 'Manage Geofencing', module: 'Geofencing', description: 'Create, edit, and delete geofence perimeters' },

  // Reports & Finance
  { code: 'reports.view', name: 'View Reports', module: 'Reports', description: 'View operational fleet reports and analytics' },
  { code: 'reports.export', name: 'Export Reports', module: 'Reports', description: 'Export fleet and trip reports to CSV/PDF' },
  { code: 'finance.view', name: 'View Finance', module: 'Finance', description: 'Access financial analytics, fuel/maintenance costs, and trip expenses' },

  // Administration & Security
  { code: 'settings.manage', name: 'Manage Settings', module: 'Settings', description: 'Modify system-wide settings and security configuration' },
  { code: 'audit_logs.view', name: 'View Audit Logs', module: 'Security', description: 'View system security and RBAC audit logs' },
  { code: 'permissions.manage', name: 'Manage Roles & Permissions', module: 'Security', description: 'Create/edit roles and configure the permission matrix' }
];

// Initial role -> permission map with optional scope ('all' | 'assigned' | 'limited')
export const INITIAL_ROLE_PERMISSIONS = {
  super_admin: INITIAL_PERMISSIONS.reduce((acc, p) => {
    acc[p.code] = 'all';
    return acc;
  }, {}),

  fleet_manager: {
    'vehicles.view': 'all',
    'vehicles.create': 'all',
    'vehicles.edit': 'all',
    'vehicles.delete': 'all',
    'drivers.view': 'all',
    'drivers.create': 'all',
    'drivers.edit': 'all',
    'drivers.delete': 'all',
    'trips.view': 'all',
    'trips.create': 'all',
    'trips.edit': 'all',
    'trips.delete': 'all',
    'trips.assign': 'all',
    'trips.update_status': 'all',
    'maintenance.view': 'all',
    'maintenance.create': 'all',
    'maintenance.edit': 'all',
    'maintenance.delete': 'all',
    'fuel.view': 'all',
    'fuel.create': 'all',
    'fuel.edit': 'all',
    'gps.view': 'all',
    'geofencing.view': 'all',
    'geofencing.manage': 'all',
    'reports.view': 'all',
    'reports.export': 'all',
    'finance.view': 'all'
  },

  dispatcher: {
    'vehicles.view': 'all',
    'drivers.view': 'all',
    'trips.view': 'all',
    'trips.create': 'all',
    'trips.edit': 'all',
    'trips.assign': 'all',
    'trips.update_status': 'all',
    'gps.view': 'all',
    'geofencing.view': 'all',
    'reports.view': 'limited'
  },

  driver: {
    'vehicles.view': 'assigned',
    'trips.view': 'assigned',
    'trips.update_status': 'assigned',
    'fuel.create': 'all',
    'gps.view': 'assigned'
  },

  maintenance_staff: {
    'vehicles.view': 'assigned',
    'maintenance.view': 'all',
    'maintenance.create': 'all',
    'maintenance.edit': 'all',
    'reports.view': 'limited'
  },

  accountant_finance: {
    'vehicles.view': 'all',
    'trips.view': 'all',
    'maintenance.view': 'all',
    'fuel.view': 'all',
    'fuel.create': 'all',
    'fuel.edit': 'all',
    'reports.view': 'all',
    'reports.export': 'all',
    'finance.view': 'all'
  },

  viewer: {
    'vehicles.view': 'limited',
    'drivers.view': 'limited',
    'trips.view': 'limited',
    'maintenance.view': 'limited',
    'gps.view': 'limited',
    'geofencing.view': 'limited',
    'reports.view': 'limited'
  }
};

// Maps legacy role labels to canonical role slugs
export const LEGACY_ROLE_TO_SLUG = {
  administrator: 'super_admin',
  'super admin': 'super_admin',
  super_admin: 'super_admin',
  'fleet manager': 'fleet_manager',
  fleet_manager: 'fleet_manager',
  'fleet operator': 'dispatcher',
  dispatcher: 'dispatcher',
  driver: 'driver',
  'maintenance manager': 'maintenance_staff',
  'maintenance staff': 'maintenance_staff',
  maintenance_staff: 'maintenance_staff',
  'accountant / finance': 'accountant_finance',
  accountant: 'accountant_finance',
  finance: 'accountant_finance',
  accountant_finance: 'accountant_finance',
  viewer: 'viewer'
};

export function normalizeRoleSlug(roleNameOrSlug) {
  if (!roleNameOrSlug) return 'viewer';
  const key = String(roleNameOrSlug).trim().toLowerCase();
  if (LEGACY_ROLE_TO_SLUG[key]) return LEGACY_ROLE_TO_SLUG[key];
  return key.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'viewer';
}
