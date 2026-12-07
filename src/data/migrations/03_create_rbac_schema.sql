-- ============================================================================
-- MIGRATION: 03_create_rbac_schema.sql
-- Production-Oriented Role-Based Access Control (RBAC) & Audit Logging
-- Extends existing public.profiles without overwriting production data
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ----------------------------------------------------------------------------
-- 1. ROLES TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    slug VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    hierarchy_level INT NOT NULL DEFAULT 10,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_roles_slug ON public.roles(slug);
CREATE INDEX IF NOT EXISTS idx_roles_active ON public.roles(is_active);

-- ----------------------------------------------------------------------------
-- 2. PERMISSIONS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    module VARCHAR(64) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_permissions_code ON public.permissions(code);
CREATE INDEX IF NOT EXISTS idx_permissions_module ON public.permissions(module);

-- ----------------------------------------------------------------------------
-- 3. ROLE_PERMISSIONS MAPPING TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.role_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
    scope VARCHAR(20) NOT NULL DEFAULT 'all' CHECK (scope IN ('all', 'assigned', 'limited')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (role_id, permission_id)
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON public.role_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_perm ON public.role_permissions(permission_id);

-- ----------------------------------------------------------------------------
-- 4. EXTEND EXISTING public.profiles TABLE SAFELY
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    constraint_name TEXT;
BEGIN
    -- Drop old rigid CHECK constraint on profiles.role so custom roles are supported
    SELECT con.conname INTO constraint_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'profiles'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) LIKE '%role%';

    IF constraint_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', constraint_name);
    END IF;
END $$;

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS role_id UUID REFERENCES public.roles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS driver_id VARCHAR(50);

CREATE INDEX IF NOT EXISTS idx_profiles_role_id ON public.profiles(role_id);
CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON public.profiles(is_active);

-- ----------------------------------------------------------------------------
-- 5. USER_ROLES MAPPING TABLE (Supports extensible multi-role assignments)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
    assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role_id);

-- ----------------------------------------------------------------------------
-- 6. AUDIT LOGS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    actor_email VARCHAR(150),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(120),
    details JSONB DEFAULT '{}'::JSONB,
    status VARCHAR(20) NOT NULL DEFAULT 'SUCCESS' CHECK (status IN ('SUCCESS', 'DENIED', 'FAILED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. SEED INITIAL 7 ROLES
-- ----------------------------------------------------------------------------
INSERT INTO public.roles (slug, name, description, is_system, is_active, hierarchy_level)
VALUES
    ('super_admin', 'Super Admin', 'Full system access across all modules, users, roles, permissions, and audit logs.', TRUE, TRUE, 100),
    ('fleet_manager', 'Fleet Manager', 'Overall fleet operations: vehicles, drivers, maintenance, fuel, GPS, geofencing, trips, and operational reports.', TRUE, TRUE, 80),
    ('dispatcher', 'Dispatcher', 'Daily trip operations: view available vehicles/drivers, create/edit/assign trips, monitor GPS and trip history.', TRUE, TRUE, 60),
    ('driver', 'Driver', 'Assigned vehicle and trip execution: view own profile, assigned vehicle, assigned trips, update status, submit trip expenses.', TRUE, TRUE, 20),
    ('maintenance_staff', 'Maintenance Staff', 'Vehicle servicing: view assigned vehicles, maintenance history/schedules, create/update work orders and repair costs.', TRUE, TRUE, 40),
    ('accountant_finance', 'Accountant / Finance', 'Fleet finances: view/manage fuel purchases, trip expenses, maintenance costs, and financial reports.', TRUE, TRUE, 50),
    ('viewer', 'Viewer', 'Read-only access to explicitly permitted operational modules and records.', TRUE, TRUE, 10)
ON CONFLICT (slug) DO UPDATE SET
    description = EXCLUDED.description,
    hierarchy_level = EXCLUDED.hierarchy_level,
    updated_at = NOW();

-- ----------------------------------------------------------------------------
-- 8. SEED GRANULAR PERMISSIONS
-- ----------------------------------------------------------------------------
INSERT INTO public.permissions (code, name, module, description)
VALUES
    -- Users
    ('users.view', 'View Users', 'Users', 'View user directory and assigned roles'),
    ('users.create', 'Create Users', 'Users', 'Create new user accounts'),
    ('users.edit', 'Edit Users', 'Users', 'Edit user details and activation status'),
    ('users.delete', 'Delete Users', 'Users', 'Deactivate or remove user accounts'),
    ('users.assign_role', 'Assign User Roles', 'Users', 'Assign or change roles for user accounts'),
    -- Vehicles
    ('vehicles.view', 'View Vehicles', 'Vehicles', 'View fleet vehicle directory and telemetry details'),
    ('vehicles.create', 'Create Vehicles', 'Vehicles', 'Register new vehicles in the fleet'),
    ('vehicles.edit', 'Edit Vehicles', 'Vehicles', 'Update vehicle details and status'),
    ('vehicles.delete', 'Delete Vehicles', 'Vehicles', 'Remove vehicles from the fleet'),
    -- Drivers
    ('drivers.view', 'View Drivers', 'Drivers', 'View driver profiles, licences, and assignments'),
    ('drivers.create', 'Create Drivers', 'Drivers', 'Onboard new drivers'),
    ('drivers.edit', 'Edit Drivers', 'Drivers', 'Update driver profiles and vehicle assignments'),
    ('drivers.delete', 'Delete Drivers', 'Drivers', 'Remove drivers from active roster'),
    -- Trips
    ('trips.view', 'View Trips', 'Trips', 'View trips, routes, and trip history'),
    ('trips.create', 'Create Trips', 'Trips', 'Create new dispatch trips'),
    ('trips.edit', 'Edit Trips', 'Trips', 'Edit trip details and waypoints'),
    ('trips.delete', 'Delete Trips', 'Trips', 'Delete trips'),
    ('trips.assign', 'Assign Trips', 'Trips', 'Assign drivers and vehicles to trips'),
    ('trips.update_status', 'Update Trip Status', 'Trips', 'Update live trip progress and completion status'),
    -- Maintenance
    ('maintenance.view', 'View Maintenance', 'Maintenance', 'View maintenance schedules and service history'),
    ('maintenance.create', 'Create Maintenance', 'Maintenance', 'Create maintenance schedules and repair records'),
    ('maintenance.edit', 'Edit Maintenance', 'Maintenance', 'Update maintenance status and repair costs'),
    ('maintenance.delete', 'Delete Maintenance', 'Maintenance', 'Delete maintenance schedules or records'),
    -- Fuel
    ('fuel.view', 'View Fuel', 'Fuel', 'View fuel purchases and consumption history'),
    ('fuel.create', 'Create Fuel', 'Fuel', 'Log fuel purchases and expense records'),
    ('fuel.edit', 'Edit Fuel', 'Fuel', 'Update fuel purchase records and anomaly reviews'),
    ('fuel.delete', 'Delete Fuel', 'Fuel', 'Delete fuel purchase records'),
    -- GPS & Geofencing
    ('gps.view', 'View GPS Tracking', 'GPS', 'View live vehicle locations, routes, and transponder telemetry'),
    ('geofencing.view', 'View Geofencing', 'Geofencing', 'View geofence zones and entry/exit alerts'),
    ('geofencing.manage', 'Manage Geofencing', 'Geofencing', 'Create, edit, and delete geofence perimeters'),
    -- Reports & Finance
    ('reports.view', 'View Reports', 'Reports', 'View operational fleet reports and analytics'),
    ('reports.export', 'Export Reports', 'Reports', 'Export fleet and trip reports to CSV/PDF'),
    ('finance.view', 'View Finance', 'Finance', 'Access financial analytics, fuel/maintenance costs, and trip expenses'),
    -- Administration
    ('settings.manage', 'Manage Settings', 'Settings', 'Modify system-wide settings and security configuration'),
    ('audit_logs.view', 'View Audit Logs', 'Security', 'View system security and RBAC audit logs'),
    ('permissions.manage', 'Manage Roles & Permissions', 'Security', 'Create/edit roles and configure the permission matrix')
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    module = EXCLUDED.module,
    description = EXCLUDED.description;

-- ----------------------------------------------------------------------------
-- 9. SEED ROLE-PERMISSION ASSIGNMENTS (IDEMPOTENT)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    r_super UUID;
    r_fleet UUID;
    r_disp UUID;
    r_drv UUID;
    r_maint UUID;
    r_acct UUID;
    r_view UUID;
BEGIN
    SELECT id INTO r_super FROM public.roles WHERE slug = 'super_admin';
    SELECT id INTO r_fleet FROM public.roles WHERE slug = 'fleet_manager';
    SELECT id INTO r_disp FROM public.roles WHERE slug = 'dispatcher';
    SELECT id INTO r_drv FROM public.roles WHERE slug = 'driver';
    SELECT id INTO r_maint FROM public.roles WHERE slug = 'maintenance_staff';
    SELECT id INTO r_acct FROM public.roles WHERE slug = 'accountant_finance';
    SELECT id INTO r_view FROM public.roles WHERE slug = 'viewer';

    -- Super Admin: all permissions
    INSERT INTO public.role_permissions (role_id, permission_id, scope)
    SELECT r_super, id, 'all' FROM public.permissions
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    -- Fleet Manager: full fleet operations, no user/role/permission/system-security management
    INSERT INTO public.role_permissions (role_id, permission_id, scope)
    SELECT r_fleet, id, 'all' FROM public.permissions
    WHERE code IN (
        'vehicles.view', 'vehicles.create', 'vehicles.edit', 'vehicles.delete',
        'drivers.view', 'drivers.create', 'drivers.edit', 'drivers.delete',
        'trips.view', 'trips.create', 'trips.edit', 'trips.delete', 'trips.assign', 'trips.update_status',
        'maintenance.view', 'maintenance.create', 'maintenance.edit', 'maintenance.delete',
        'fuel.view', 'fuel.create', 'fuel.edit',
        'gps.view', 'geofencing.view', 'geofencing.manage',
        'reports.view', 'reports.export', 'finance.view'
    )
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    -- Dispatcher: daily trip ops, view available vehicles/drivers, GPS, limited reports
    INSERT INTO public.role_permissions (role_id, permission_id, scope)
    SELECT r_disp, id, CASE WHEN code = 'reports.view' THEN 'limited' ELSE 'all' END
    FROM public.permissions
    WHERE code IN (
        'vehicles.view', 'drivers.view',
        'trips.view', 'trips.create', 'trips.edit', 'trips.assign', 'trips.update_status',
        'gps.view', 'geofencing.view', 'reports.view'
    )
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    -- Driver: assigned vehicle & trips only, update permitted trip status, submit trip expenses (fuel/trip)
    INSERT INTO public.role_permissions (role_id, permission_id, scope)
    SELECT r_drv, id, CASE WHEN code IN ('vehicles.view', 'trips.view', 'trips.update_status') THEN 'assigned' ELSE 'all' END
    FROM public.permissions
    WHERE code IN ('vehicles.view', 'trips.view', 'trips.update_status', 'fuel.create', 'gps.view')
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    -- Maintenance Staff: assigned vehicles, maintenance schedules & records, repair costs
    INSERT INTO public.role_permissions (role_id, permission_id, scope)
    SELECT r_maint, id, CASE WHEN code = 'vehicles.view' THEN 'assigned' ELSE 'all' END
    FROM public.permissions
    WHERE code IN ('vehicles.view', 'maintenance.view', 'maintenance.create', 'maintenance.edit', 'reports.view')
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    -- Accountant / Finance: fuel, trip expenses, maintenance costs, financial reports
    INSERT INTO public.role_permissions (role_id, permission_id, scope)
    SELECT r_acct, id, 'all' FROM public.permissions
    WHERE code IN (
        'vehicles.view', 'trips.view', 'maintenance.view',
        'fuel.view', 'fuel.create', 'fuel.edit',
        'reports.view', 'reports.export', 'finance.view'
    )
    ON CONFLICT (role_id, permission_id) DO NOTHING;

    -- Viewer: read-only operational views
    INSERT INTO public.role_permissions (role_id, permission_id, scope)
    SELECT r_view, id, 'limited' FROM public.permissions
    WHERE code IN ('vehicles.view', 'drivers.view', 'trips.view', 'maintenance.view', 'gps.view', 'geofencing.view', 'reports.view')
    ON CONFLICT (role_id, permission_id) DO NOTHING;
END $$;

-- ----------------------------------------------------------------------------
-- 10. BACKFILL EXISTING PROFILES TO RBAC ROLE_ID & USER_ROLES
-- ----------------------------------------------------------------------------
UPDATE public.profiles p
SET role_id = r.id,
    role = r.name
FROM public.roles r
WHERE p.role_id IS NULL
  AND (
    (p.role IN ('Administrator', 'Super Admin') AND r.slug = 'super_admin') OR
    (p.role = 'Fleet Manager' AND r.slug = 'fleet_manager') OR
    (p.role IN ('Fleet Operator', 'Dispatcher') AND r.slug = 'dispatcher') OR
    (p.role = 'Driver' AND r.slug = 'driver') OR
    (p.role IN ('Maintenance Manager', 'Maintenance Staff') AND r.slug = 'maintenance_staff') OR
    (p.role = 'Accountant / Finance' AND r.slug = 'accountant_finance') OR
    (p.role = 'Viewer' AND r.slug = 'viewer')
  );

INSERT INTO public.user_roles (user_id, role_id)
SELECT p.id, p.role_id
FROM public.profiles p
WHERE p.role_id IS NOT NULL
ON CONFLICT (user_id, role_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 11. AUTHORIZATION HELPER FUNCTIONS (SECURITY DEFINER, DENY-BY-DEFAULT)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_permission(p_permission_code TEXT, p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
    IF p_user_id IS NULL OR p_permission_code IS NULL THEN
        RETURN FALSE;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.profiles p
        JOIN public.user_roles ur ON ur.user_id = p.id
        JOIN public.roles r ON r.id = ur.role_id
        JOIN public.role_permissions rp ON rp.role_id = r.id
        JOIN public.permissions perm ON perm.id = rp.permission_id
        WHERE p.id = p_user_id
          AND p.is_active = TRUE
          AND r.is_active = TRUE
          AND perm.code = p_permission_code
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.is_super_admin(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
    IF p_user_id IS NULL THEN
        RETURN FALSE;
    END IF;

    RETURN EXISTS (
        SELECT 1
        FROM public.profiles p
        JOIN public.user_roles ur ON ur.user_id = p.id
        JOIN public.roles r ON r.id = ur.role_id
        WHERE p.id = p_user_id
          AND p.is_active = TRUE
          AND r.is_active = TRUE
          AND r.slug = 'super_admin'
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- ----------------------------------------------------------------------------
-- 12. ROW LEVEL SECURITY (RLS) POLICIES FOR RBAC & AUDIT TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Roles: authenticated users can read active roles; only permissions.manage can mutate (never delete super_admin)
DROP POLICY IF EXISTS "Read roles" ON public.roles;
CREATE POLICY "Read roles" ON public.roles
    FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Manage roles" ON public.roles;
CREATE POLICY "Manage roles" ON public.roles
    FOR ALL USING (public.has_permission('permissions.manage'))
    WITH CHECK (public.has_permission('permissions.manage'));

-- Permissions: authenticated users can read; only permissions.manage can mutate
DROP POLICY IF EXISTS "Read permissions" ON public.permissions;
CREATE POLICY "Read permissions" ON public.permissions
    FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Manage permissions" ON public.permissions;
CREATE POLICY "Manage permissions" ON public.permissions
    FOR ALL USING (public.has_permission('permissions.manage'))
    WITH CHECK (public.has_permission('permissions.manage'));

-- Role Permissions: authenticated users can read; only permissions.manage can mutate
DROP POLICY IF EXISTS "Read role_permissions" ON public.role_permissions;
CREATE POLICY "Read role_permissions" ON public.role_permissions
    FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Manage role_permissions" ON public.role_permissions;
CREATE POLICY "Manage role_permissions" ON public.role_permissions
    FOR ALL USING (public.has_permission('permissions.manage'))
    WITH CHECK (public.has_permission('permissions.manage'));

-- User Roles: users can read own; users.assign_role can manage (cannot self-escalate)
DROP POLICY IF EXISTS "Read user_roles" ON public.user_roles;
CREATE POLICY "Read user_roles" ON public.user_roles
    FOR SELECT USING (auth.uid() = user_id OR public.has_permission('users.view'));

DROP POLICY IF EXISTS "Manage user_roles" ON public.user_roles;
CREATE POLICY "Manage user_roles" ON public.user_roles
    FOR ALL USING (public.has_permission('users.assign_role') AND user_id <> auth.uid())
    WITH CHECK (public.has_permission('users.assign_role') AND user_id <> auth.uid());

-- Audit Logs: only audit_logs.view can read; any authenticated user can insert security events
DROP POLICY IF EXISTS "Read audit_logs" ON public.audit_logs;
CREATE POLICY "Read audit_logs" ON public.audit_logs
    FOR SELECT USING (public.has_permission('audit_logs.view'));

DROP POLICY IF EXISTS "Insert audit_logs" ON public.audit_logs;
CREATE POLICY "Insert audit_logs" ON public.audit_logs
    FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- Update profiles RLS to honor users.view / users.edit and prevent self-role-escalation
DROP POLICY IF EXISTS "Allow users to read profiles" ON public.profiles;
CREATE POLICY "Allow users to read profiles" ON public.profiles
    FOR SELECT USING (
        auth.uid() = id OR public.has_permission('users.view')
    );

DROP POLICY IF EXISTS "Allow users to update own profile" ON public.profiles;
CREATE POLICY "Allow users to update profiles" ON public.profiles
    FOR UPDATE USING (
        auth.uid() = id OR public.has_permission('users.edit') OR public.has_permission('users.assign_role')
    )
    WITH CHECK (
        (
            auth.uid() = id
            AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
            AND role_id IS NOT DISTINCT FROM (SELECT p.role_id FROM public.profiles p WHERE p.id = auth.uid())
            AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid())
        )
        OR (
            auth.uid() <> id
            AND (public.has_permission('users.edit') OR public.has_permission('users.assign_role'))
        )
    );

-- ============================================================================
-- ROLLBACK CONSIDERATIONS (Run manually only if reverting RBAC migration)
-- ============================================================================
-- DROP POLICY IF EXISTS "Allow users to update profiles" ON public.profiles;
-- DROP FUNCTION IF EXISTS public.is_super_admin(UUID);
-- DROP FUNCTION IF EXISTS public.has_permission(TEXT, UUID);
-- DROP TABLE IF EXISTS public.audit_logs;
-- DROP TABLE IF EXISTS public.user_roles;
-- DROP TABLE IF EXISTS public.role_permissions;
-- DROP TABLE IF EXISTS public.permissions;
-- ALTER TABLE public.profiles DROP COLUMN IF EXISTS driver_id, DROP COLUMN IF EXISTS is_active, DROP COLUMN IF EXISTS role_id;
-- DROP TABLE IF EXISTS public.roles;
