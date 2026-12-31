-- ============================================================================
-- AUTRAIL COMPLETE PERSISTENCE SCHEMA (Idempotent Additive Migration)
-- Safe to run on an existing Supabase project: preserves all existing data,
-- adds missing columns/tables, and configures authenticated RLS policies.
-- ============================================================================

-- 1. Ensure base schema tables exist (from schema.sql)
CREATE TABLE IF NOT EXISTS public.vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plate VARCHAR(20) UNIQUE NOT NULL,
    make VARCHAR(100),
    model VARCHAR(100) NOT NULL,
    year INTEGER,
    vin VARCHAR(50),
    status VARCHAR(30) DEFAULT 'Available' CHECK (status IN ('On Route', 'Available', 'Maintenance', 'Offline')),
    fuel_level INTEGER DEFAULT 100 CHECK (fuel_level >= 0 AND fuel_level <= 100),
    odometer NUMERIC(10, 2) DEFAULT 0.00,
    current_location VARCHAR(255),
    driver_name VARCHAR(150),
    latitude NUMERIC(10, 6),
    longitude NUMERIC(10, 6),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(50),
    license_number VARCHAR(100) UNIQUE NOT NULL,
    license_expiry DATE NOT NULL,
    status VARCHAR(30) DEFAULT 'Available' CHECK (status IN ('On Duty', 'Available', 'Off Duty', 'Suspended')),
    rating NUMERIC(3, 2) DEFAULT 5.00,
    trips_completed INTEGER DEFAULT 0,
    assigned_vehicle_plate VARCHAR(20),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.maintenance_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_plate VARCHAR(20) NOT NULL,
    maintenance_type VARCHAR(150) NOT NULL,
    category VARCHAR(50) DEFAULT 'Preventive',
    interval_km INTEGER DEFAULT 10000,
    interval_days INTEGER DEFAULT 180,
    last_service_date DATE NOT NULL,
    last_service_odometer NUMERIC(10, 2) NOT NULL,
    next_service_date DATE NOT NULL,
    next_service_odometer NUMERIC(10, 2) NOT NULL,
    reminder_km INTEGER DEFAULT 1000,
    reminder_days INTEGER DEFAULT 14,
    priority VARCHAR(20) DEFAULT 'Medium',
    service_center VARCHAR(150),
    estimated_cost NUMERIC(10, 2) DEFAULT 0.00,
    status VARCHAR(30) DEFAULT 'Active',
    is_completed BOOLEAN DEFAULT FALSE,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.maintenance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    schedule_id UUID,
    vehicle_plate VARCHAR(20) NOT NULL,
    service_type VARCHAR(150) NOT NULL,
    service_date DATE NOT NULL,
    odometer_at_service NUMERIC(10, 2) NOT NULL,
    cost NUMERIC(10, 2) DEFAULT 0.00,
    service_center VARCHAR(150),
    technician VARCHAR(150),
    status VARCHAR(30) DEFAULT 'Completed',
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.fuel_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_plate VARCHAR(20) NOT NULL,
    driver_name VARCHAR(150),
    purchase_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc', now()),
    fuel_type VARCHAR(50) DEFAULT 'Diesel',
    quantity_litres NUMERIC(8, 2) NOT NULL,
    price_per_litre NUMERIC(6, 2) NOT NULL,
    total_amount NUMERIC(10, 2) NOT NULL,
    odometer_reading NUMERIC(10, 2) NOT NULL,
    fuel_station VARCHAR(255),
    payment_method VARCHAR(50) DEFAULT 'Fleet Card',
    receipt_number VARCHAR(100),
    is_anomaly BOOLEAN DEFAULT FALSE,
    anomaly_reason TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.geofences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    description TEXT,
    zone_type VARCHAR(50) NOT NULL DEFAULT 'Depot',
    geometry_type VARCHAR(20) NOT NULL DEFAULT 'circle',
    center_lat NUMERIC(10, 6),
    center_lng NUMERIC(10, 6),
    radius_meters NUMERIC(10, 2),
    polygon_coords JSONB,
    is_active BOOLEAN DEFAULT TRUE,
    trigger_on_enter BOOLEAN DEFAULT TRUE,
    trigger_on_exit BOOLEAN DEFAULT TRUE,
    trigger_on_dwell BOOLEAN DEFAULT FALSE,
    dwell_threshold_minutes INTEGER DEFAULT 15,
    speed_limit_kmh INTEGER,
    assigned_vehicles JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.geofence_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    geofence_id UUID,
    geofence_name VARCHAR(150),
    vehicle_id VARCHAR(50) NOT NULL,
    driver_name VARCHAR(150),
    event_type VARCHAR(20) NOT NULL,
    latitude NUMERIC(10, 6) NOT NULL,
    longitude NUMERIC(10, 6) NOT NULL,
    speed_kmh NUMERIC(6, 2) DEFAULT 0,
    severity VARCHAR(20) DEFAULT 'info',
    is_acknowledged BOOLEAN DEFAULT FALSE,
    is_resolved BOOLEAN DEFAULT FALSE,
    occurred_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.tracking_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id VARCHAR(50) NOT NULL,
    alert_type VARCHAR(50) NOT NULL,
    severity VARCHAR(20) DEFAULT 'warning',
    message TEXT NOT NULL,
    is_resolved BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    resolved_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS public.trips (
    id VARCHAR(50) PRIMARY KEY,
    trip_number VARCHAR(50) UNIQUE NOT NULL,
    title VARCHAR(255) NOT NULL,
    vehicle_id VARCHAR(50),
    vehicle_plate VARCHAR(20) NOT NULL,
    driver_id VARCHAR(50),
    driver_name VARCHAR(150) NOT NULL,
    status VARCHAR(30) DEFAULT 'Scheduled',
    priority VARCHAR(20) DEFAULT 'Normal',
    origin_name VARCHAR(255) NOT NULL,
    origin_lat NUMERIC(10, 6),
    origin_lng NUMERIC(10, 6),
    destination_name VARCHAR(255) NOT NULL,
    destination_lat NUMERIC(10, 6),
    destination_lng NUMERIC(10, 6),
    scheduled_start TIMESTAMP WITH TIME ZONE NOT NULL,
    scheduled_end TIMESTAMP WITH TIME ZONE NOT NULL,
    actual_start TIMESTAMP WITH TIME ZONE,
    actual_end TIMESTAMP WITH TIME ZONE,
    estimated_distance_km NUMERIC(10, 2) DEFAULT 0,
    actual_distance_km NUMERIC(10, 2) DEFAULT 0,
    cargo_description TEXT,
    cargo_weight_kg NUMERIC(10, 2) DEFAULT 0,
    start_odometer NUMERIC(10, 2) DEFAULT 0,
    end_odometer NUMERIC(10, 2) DEFAULT 0,
    estimated_fuel_cost NUMERIC(10, 2) DEFAULT 0,
    actual_fuel_cost NUMERIC(10, 2) DEFAULT 0,
    total_expense NUMERIC(10, 2) DEFAULT 0,
    notes TEXT,
    stops JSONB DEFAULT '[]'::jsonb,
    expenses JSONB DEFAULT '[]'::jsonb,
    status_history JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.tracks (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    origin VARCHAR(255),
    destination VARCHAR(255),
    stops INTEGER DEFAULT 0,
    distance VARCHAR(50),
    eta VARCHAR(50),
    assigned_vehicle VARCHAR(50),
    assigned_driver VARCHAR(150),
    status VARCHAR(50) DEFAULT 'Pending',
    is_completed BOOLEAN DEFAULT FALSE,
    completed_at TIMESTAMP WITH TIME ZONE,
    completed_by VARCHAR(150),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    company_name VARCHAR(255) DEFAULT 'Northstar Logistics',
    role VARCHAR(50) DEFAULT 'Dispatcher',
    role_slug VARCHAR(60) DEFAULT 'dispatcher',
    is_active BOOLEAN DEFAULT TRUE,
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- 2. New User Settings table for persistent preferences & alert checkboxes
CREATE TABLE IF NOT EXISTS public.user_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    workspace_name VARCHAR(150) DEFAULT 'Northstar Logistics',
    distance_unit VARCHAR(20) DEFAULT 'km',
    currency VARCHAR(10) DEFAULT 'USD',
    email_alerts BOOLEAN DEFAULT TRUE,
    sms_critical_alerts BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- 3. Additive columns for existing tables
ALTER TABLE public.maintenance_schedules ADD COLUMN IF NOT EXISTS is_completed BOOLEAN DEFAULT FALSE;
ALTER TABLE public.tracks ADD COLUMN IF NOT EXISTS is_completed BOOLEAN DEFAULT FALSE;
ALTER TABLE public.tracks ADD COLUMN IF NOT EXISTS assigned_vehicle_id VARCHAR(50);
ALTER TABLE public.tracks ADD COLUMN IF NOT EXISTS assigned_driver_name VARCHAR(150);
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS stops JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS expenses JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.trips ADD COLUMN IF NOT EXISTS status_history JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.geofence_events ADD COLUMN IF NOT EXISTS geofence_name VARCHAR(150);

-- 4. Enable RLS & create full CRUD policies for authenticated operators
DO $$
DECLARE
  tbl TEXT;
  fleet_tables TEXT[] := ARRAY[
    'vehicles', 'drivers', 'maintenance_schedules', 'maintenance_records',
    'fuel_records', 'geofences', 'geofence_events', 'tracking_alerts',
    'trips', 'tracks'
  ];
BEGIN
  FOREACH tbl IN ARRAY fleet_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'Authenticated full read ' || tbl
    ) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (auth.role() = ''authenticated'');', 'Authenticated full read ' || tbl, tbl);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'Authenticated full insert ' || tbl
    ) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (auth.role() = ''authenticated'');', 'Authenticated full insert ' || tbl, tbl);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'Authenticated full update ' || tbl
    ) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE USING (auth.role() = ''authenticated'') WITH CHECK (auth.role() = ''authenticated'');', 'Authenticated full update ' || tbl, tbl);
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'Authenticated full delete ' || tbl
    ) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE USING (auth.role() = ''authenticated'');', 'Authenticated full delete ' || tbl, tbl);
    END IF;
  END LOOP;
END $$;

-- User-scoped RLS for profiles & user_settings
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Users can manage own profile') THEN
    CREATE POLICY "Users can manage own profile" ON public.profiles
      FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_settings' AND policyname = 'Users can manage own settings') THEN
    CREATE POLICY "Users can manage own settings" ON public.user_settings
      FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- 5. Telemetry & Analytics supporting tables (from schema.sql)
CREATE TABLE IF NOT EXISTS public.vehicle_locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id VARCHAR(50) NOT NULL,
    latitude NUMERIC(10, 6) NOT NULL,
    longitude NUMERIC(10, 6) NOT NULL,
    speed_kmh NUMERIC(6, 2) DEFAULT 0,
    heading NUMERIC(5, 2) DEFAULT 0,
    accuracy_meters NUMERIC(6, 2),
    source VARCHAR(50) DEFAULT 'gps_gateway',
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.tracking_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id VARCHAR(50) NOT NULL,
    driver_name VARCHAR(150),
    started_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    ended_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(30) DEFAULT 'Active',
    total_distance_km NUMERIC(10, 2) DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.operational_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_plate VARCHAR(20),
    expense_category VARCHAR(50) NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_vehicle_locations_vehicle_time ON public.vehicle_locations(vehicle_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_tracking_alerts_unresolved ON public.tracking_alerts(is_resolved, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trips_status ON public.trips(status);

DO $$
DECLARE
  tbl TEXT;
  extra_tables TEXT[] := ARRAY['vehicle_locations', 'tracking_sessions', 'operational_expenses'];
BEGIN
  FOREACH tbl IN ARRAY extra_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'Authenticated full read ' || tbl) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT USING (auth.role() = ''authenticated'');', 'Authenticated full read ' || tbl, tbl);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'Authenticated full insert ' || tbl) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (auth.role() = ''authenticated'');', 'Authenticated full insert ' || tbl, tbl);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl AND policyname = 'Authenticated full update ' || tbl) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE USING (auth.role() = ''authenticated'') WITH CHECK (auth.role() = ''authenticated'');', 'Authenticated full update ' || tbl, tbl);
    END IF;
  END LOOP;
END $$;
