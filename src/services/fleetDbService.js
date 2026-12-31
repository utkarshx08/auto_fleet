/**
 * AUTRAIL Unified Supabase Persistence Service
 * Single source of truth for fleet operational records (vehicles, drivers,
 * maintenance, fuel, geofencing, alerts, and user settings).
 */
import { supabase, isSupabaseConfigured } from './supabaseClient.js';

function ensureDb() {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

const mutationLocks = new Map();

/**
 * Serializes mutations targeting the same record key to prevent out-of-order
 * race conditions when a user clicks a checkbox or status toggle rapidly.
 */
async function withMutationLock(lockKey, fn) {
  const prev = mutationLocks.get(lockKey) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  mutationLocks.set(lockKey, next);
  try {
    return await next;
  } finally {
    if (mutationLocks.get(lockKey) === next) {
      mutationLocks.delete(lockKey);
    }
  }
}

export function formatDbError(err) {
  const msg = err?.message || String(err || 'Database error');
  if (err?.code === 'PGRST205' || msg.includes('schema cache')) {
    return 'Database table not found in Supabase. Run 04_complete_persistence_schema.sql in Supabase SQL Editor.';
  }
  if (err?.status === 401 || err?.status === 403 || /row-level security|permission denied/i.test(msg)) {
    return 'Authentication required: sign in with a Supabase account to save changes.';
  }
  return msg;
}

const isUuid = (val) =>
  typeof val === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val);

// ----------------------------------------------------------------------------
// 1. VEHICLES
// ----------------------------------------------------------------------------
const mapVehicleFromDb = (row) => ({
  id: row.id,
  plate: row.plate,
  make: row.make || 'Mercedes-Benz',
  model: row.model,
  year: row.year || 2024,
  vin: row.vin || '',
  status: row.status || 'Available',
  fuel: Number(row.fuel_level ?? 100),
  odometer: Number(row.odometer ?? 0),
  location: row.current_location || 'Depot',
  driver: row.driver_name || 'Unassigned',
  lat: row.latitude != null ? Number(row.latitude) : null,
  lng: row.longitude != null ? Number(row.longitude) : null,
  updatedAt: row.updated_at,
});

const mapVehicleToDb = (v) => ({
  ...(isUuid(v.id) ? { id: v.id } : {}),
  plate: String(v.plate || '').trim(),
  make: v.make || 'Mercedes-Benz',
  model: String(v.model || 'Fleet Vehicle').trim(),
  year: v.year ? Number(v.year) : null,
  vin: v.vin || null,
  status: v.status || 'Available',
  fuel_level: Math.max(0, Math.min(100, Math.round(Number(v.fuel ?? 100)))),
  odometer: Number(v.odometer ?? 0),
  current_location: v.location || 'Depot',
  driver_name: v.driver || 'Unassigned',
  latitude: v.lat != null ? Number(v.lat) : null,
  longitude: v.lng != null ? Number(v.lng) : null,
  updated_at: new Date().toISOString(),
});

export async function fetchVehiclesFromDb() {
  const db = ensureDb();
  const { data, error } = await db
    .from('vehicles')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(mapVehicleFromDb);
}

export async function createVehicleInDb(vehicle) {
  const db = ensureDb();
  const payload = mapVehicleToDb(vehicle);
  const { data, error } = await db.from('vehicles').insert(payload).select().single();
  if (error) throw error;
  return mapVehicleFromDb(data);
}

export async function updateVehicleInDb(vehicle) {
  const db = ensureDb();
  const payload = mapVehicleToDb(vehicle);
  const query = isUuid(vehicle.id)
    ? db.from('vehicles').update(payload).eq('id', vehicle.id)
    : db.from('vehicles').update(payload).eq('plate', vehicle.plate);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return mapVehicleFromDb(data);
}

export async function deleteVehicleInDb(vehicle) {
  const db = ensureDb();
  const query = isUuid(vehicle.id)
    ? db.from('vehicles').delete().eq('id', vehicle.id)
    : db.from('vehicles').delete().eq('plate', vehicle.plate);
  const { error } = await query;
  if (error) throw error;
}

// ----------------------------------------------------------------------------
// 2. DRIVERS
// ----------------------------------------------------------------------------
const mapDriverFromDb = (row) => ({
  id: row.id,
  name: row.name,
  email: row.email,
  phone: row.phone || '',
  license: row.license_number,
  licenseExpiry: row.license_expiry,
  status: row.status || 'Available',
  rating: Number(row.rating ?? 5.0),
  tripsCompleted: Number(row.trips_completed ?? 0),
  vehicleAssigned: row.assigned_vehicle_plate || 'Unassigned',
});

export async function fetchDriversFromDb() {
  const db = ensureDb();
  const { data, error } = await db
    .from('drivers')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []).map(mapDriverFromDb);
}

export async function createDriverInDb(driver) {
  const db = ensureDb();
  const payload = {
    ...(isUuid(driver.id) ? { id: driver.id } : {}),
    name: String(driver.name || '').trim(),
    email: String(driver.email || '').trim().toLowerCase(),
    phone: driver.phone || null,
    license_number: String(driver.license || '').trim(),
    license_expiry: driver.licenseExpiry || new Date(Date.now() + 365 * 86400000).toISOString().split('T')[0],
    status: driver.status || 'Available',
    rating: Number(driver.rating ?? 5.0),
    trips_completed: Number(driver.tripsCompleted ?? 0),
    assigned_vehicle_plate: driver.vehicleAssigned || null,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await db.from('drivers').insert(payload).select().single();
  if (error) throw error;
  return mapDriverFromDb(data);
}

export async function updateDriverStatusInDb(driver, nextStatus) {
  return withMutationLock(`driver:${driver.id || driver.email}`, async () => {
    const db = ensureDb();
    const query = isUuid(driver.id)
      ? db.from('drivers').update({ status: nextStatus, updated_at: new Date().toISOString() }).eq('id', driver.id)
      : db.from('drivers').update({ status: nextStatus, updated_at: new Date().toISOString() }).eq('email', driver.email);
    const { data, error } = await query.select().single();
    if (error) throw new Error(formatDbError(error));
    return mapDriverFromDb(data);
  });
}

// ----------------------------------------------------------------------------
// 3. MAINTENANCE SCHEDULES & RECORDS
// ----------------------------------------------------------------------------
const mapScheduleFromDb = (row) => ({
  id: row.id,
  vehicleId: row.vehicle_plate,
  maintenanceType: row.maintenance_type,
  category: row.category || 'Preventive',
  intervalKm: Number(row.interval_km ?? 10000),
  intervalDays: Number(row.interval_days ?? 180),
  lastServiceDate: row.last_service_date,
  lastServiceOdometer: Number(row.last_service_odometer ?? 0),
  nextServiceDate: row.next_service_date,
  nextServiceOdometer: Number(row.next_service_odometer ?? 0),
  reminderKm: Number(row.reminder_km ?? 1000),
  reminderDays: Number(row.reminder_days ?? 14),
  priority: row.priority || 'Medium',
  serviceCenter: row.service_center || 'Fleet Care Depot',
  estimatedCost: Number(row.estimated_cost ?? 0),
  status: row.status || 'Active',
  isCompleted: Boolean(row.is_completed),
  notes: row.notes || '',
});

const mapRecordFromDb = (row) => ({
  id: row.id,
  scheduleId: row.schedule_id,
  vehicleId: row.vehicle_plate,
  serviceType: row.service_type,
  serviceDate: row.service_date,
  odometerAtService: Number(row.odometer_at_service ?? 0),
  cost: Number(row.cost ?? 0),
  serviceCenter: row.service_center || '',
  technician: row.technician || '',
  status: row.status || 'Completed',
  description: row.description || '',
});

export async function fetchMaintenanceFromDb() {
  const db = ensureDb();
  const [schedRes, recRes] = await Promise.all([
    db.from('maintenance_schedules').select('*').order('created_at', { ascending: false }),
    db.from('maintenance_records').select('*').order('service_date', { ascending: false }),
  ]);
  if (schedRes.error) throw schedRes.error;
  if (recRes.error) throw recRes.error;
  return {
    schedules: (schedRes.data || []).map(mapScheduleFromDb),
    records: (recRes.data || []).map(mapRecordFromDb),
  };
}

export async function upsertScheduleInDb(s) {
  return withMutationLock(`schedule:${s.id || s.vehicleId}`, async () => {
    const db = ensureDb();
    const payload = {
      ...(isUuid(s.id) ? { id: s.id } : {}),
      vehicle_plate: s.vehicleId,
      maintenance_type: s.maintenanceType,
      category: s.category || 'Preventive',
      interval_km: Number(s.intervalKm ?? 10000),
      interval_days: Number(s.intervalDays ?? 180),
      last_service_date: s.lastServiceDate,
      last_service_odometer: Number(s.lastServiceOdometer ?? 0),
      next_service_date: s.nextServiceDate,
      next_service_odometer: Number(s.nextServiceOdometer ?? 0),
      reminder_km: Number(s.reminderKm ?? 1000),
      reminder_days: Number(s.reminderDays ?? 14),
      priority: s.priority || 'Medium',
      service_center: s.serviceCenter || 'Fleet Care Depot',
      estimated_cost: Number(s.estimatedCost ?? 0),
      status: s.status || 'Active',
      is_completed: Boolean(s.isCompleted),
      notes: s.notes || '',
      updated_at: new Date().toISOString(),
    };
    const { data, error } = isUuid(s.id)
      ? await db.from('maintenance_schedules').upsert(payload, { onConflict: 'id' }).select().single()
      : await db.from('maintenance_schedules').insert(payload).select().single();
    if (error) throw new Error(formatDbError(error));
    return mapScheduleFromDb(data);
  });
}

export async function deleteScheduleInDb(scheduleId) {
  const db = ensureDb();
  const { error } = await db.from('maintenance_schedules').delete().eq('id', scheduleId);
  if (error) throw error;
}

export async function createMaintenanceRecordInDb(r) {
  const db = ensureDb();
  const payload = {
    ...(isUuid(r.id) ? { id: r.id } : {}),
    schedule_id: isUuid(r.scheduleId) ? r.scheduleId : null,
    vehicle_plate: r.vehicleId,
    service_type: r.serviceType,
    service_date: r.serviceDate,
    odometer_at_service: Number(r.odometerAtService ?? 0),
    cost: Number(r.cost ?? 0),
    service_center: r.serviceCenter || '',
    technician: r.technician || '',
    status: r.status || 'Completed',
    description: r.description || '',
  };
  const { data, error } = await db.from('maintenance_records').insert(payload).select().single();
  if (error) throw error;
  return mapRecordFromDb(data);
}

// ----------------------------------------------------------------------------
// 4. FUEL RECORDS
// ----------------------------------------------------------------------------
const mapFuelFromDb = (row) => ({
  id: row.id,
  vehicleId: row.vehicle_plate,
  driverName: row.driver_name || '',
  purchaseDate: row.purchase_date,
  fuelType: row.fuel_type || 'Diesel',
  quantity: Number(row.quantity_litres ?? 0),
  pricePerLitre: Number(row.price_per_litre ?? 0),
  totalAmount: Number(row.total_amount ?? 0),
  odometerReading: Number(row.odometer_reading ?? 0),
  fuelStation: row.fuel_station || '',
  paymentMethod: row.payment_method || 'Fleet Card',
  receiptNumber: row.receipt_number || '',
  isAnomaly: Boolean(row.is_anomaly),
  anomalyReason: row.anomaly_reason || null,
  notes: row.notes || '',
});

export async function fetchFuelFromDb() {
  const db = ensureDb();
  const { data, error } = await db
    .from('fuel_records')
    .select('*')
    .order('purchase_date', { ascending: false });
  if (error) throw error;
  return (data || []).map(mapFuelFromDb);
}

export async function upsertFuelInDb(r) {
  const db = ensureDb();
  const payload = {
    ...(isUuid(r.id) ? { id: r.id } : {}),
    vehicle_plate: r.vehicleId,
    driver_name: r.driverName || null,
    purchase_date: r.purchaseDate || new Date().toISOString(),
    fuel_type: r.fuelType || 'Diesel',
    quantity_litres: Number(r.quantity ?? 0),
    price_per_litre: Number(r.pricePerLitre ?? 0),
    total_amount: Number(r.totalAmount ?? 0),
    odometer_reading: Number(r.odometerReading ?? 0),
    fuel_station: r.fuelStation || null,
    payment_method: r.paymentMethod || 'Fleet Card',
    receipt_number: r.receiptNumber || null,
    is_anomaly: Boolean(r.isAnomaly),
    anomaly_reason: r.anomalyReason || null,
    notes: r.notes || null,
  };
  const { data, error } = isUuid(r.id)
    ? await db.from('fuel_records').upsert(payload, { onConflict: 'id' }).select().single()
    : await db.from('fuel_records').insert(payload).select().single();
  if (error) throw error;
  return mapFuelFromDb(data);
}

export async function deleteFuelInDb(id) {
  const db = ensureDb();
  const { error } = await db.from('fuel_records').delete().eq('id', id);
  if (error) throw error;
}

// ----------------------------------------------------------------------------
// 5. GEOFENCES & EVENTS
// ----------------------------------------------------------------------------
const mapGeofenceFromDb = (row) => ({
  id: row.id,
  name: row.name,
  description: row.description || '',
  zoneType: row.zone_type || 'Depot',
  geometryType: row.geometry_type || 'circle',
  center: row.center_lat != null ? { lat: Number(row.center_lat), lng: Number(row.center_lng) } : null,
  radiusMeters: row.radius_meters != null ? Number(row.radius_meters) : 500,
  polygonCoords: row.polygon_coords || [],
  isActive: row.is_active !== false,
  triggerOnEnter: row.trigger_on_enter !== false,
  triggerOnExit: row.trigger_on_exit !== false,
  triggerOnDwell: Boolean(row.trigger_on_dwell),
  dwellThresholdMinutes: Number(row.dwell_threshold_minutes ?? 15),
  speedLimitKmh: row.speed_limit_kmh != null ? Number(row.speed_limit_kmh) : null,
  assignedVehicles: row.assigned_vehicles || [],
});

const mapGeofenceEventFromDb = (row) => ({
  id: row.id,
  geofenceId: row.geofence_id,
  geofenceName: row.geofence_name || 'Zone',
  vehicleId: row.vehicle_id,
  driverName: row.driver_name || '',
  eventType: row.event_type,
  lat: Number(row.latitude),
  lng: Number(row.longitude),
  speedKmh: Number(row.speed_kmh ?? 0),
  severity: row.severity || 'info',
  isAcknowledged: Boolean(row.is_acknowledged),
  isResolved: Boolean(row.is_resolved),
  timestamp: row.occurred_at,
});

export async function fetchGeofencingFromDb() {
  const db = ensureDb();
  const [zonesRes, eventsRes] = await Promise.all([
    db.from('geofences').select('*').order('created_at', { ascending: false }),
    db.from('geofence_events').select('*').order('occurred_at', { ascending: false }).limit(100),
  ]);
  if (zonesRes.error) throw zonesRes.error;
  if (eventsRes.error) throw eventsRes.error;
  return {
    zones: (zonesRes.data || []).map(mapGeofenceFromDb),
    events: (eventsRes.data || []).map(mapGeofenceEventFromDb),
  };
}

export async function upsertGeofenceInDb(z) {
  const db = ensureDb();
  const payload = {
    ...(isUuid(z.id) ? { id: z.id } : {}),
    name: z.name,
    description: z.description || '',
    zone_type: z.zoneType || 'Depot',
    geometry_type: z.geometryType || 'circle',
    center_lat: z.center?.lat ?? null,
    center_lng: z.center?.lng ?? null,
    radius_meters: z.radiusMeters ?? 500,
    polygon_coords: z.polygonCoords || null,
    is_active: z.isActive !== false,
    trigger_on_enter: z.triggerOnEnter !== false,
    trigger_on_exit: z.triggerOnExit !== false,
    trigger_on_dwell: Boolean(z.triggerOnDwell),
    dwell_threshold_minutes: Number(z.dwellThresholdMinutes ?? 15),
    speed_limit_kmh: z.speedLimitKmh ? Number(z.speedLimitKmh) : null,
    assigned_vehicles: z.assignedVehicles || [],
    updated_at: new Date().toISOString(),
  };
  const { data, error } = isUuid(z.id)
    ? await db.from('geofences').upsert(payload, { onConflict: 'id' }).select().single()
    : await db.from('geofences').insert(payload).select().single();
  if (error) throw error;
  return mapGeofenceFromDb(data);
}

export async function deleteGeofenceInDb(id) {
  const db = ensureDb();
  const { error } = await db.from('geofences').delete().eq('id', id);
  if (error) throw error;
}

export async function updateGeofenceEventInDb(id, patch) {
  const db = ensureDb();
  const dbPatch = {};
  if (patch.isAcknowledged !== undefined) dbPatch.is_acknowledged = Boolean(patch.isAcknowledged);
  if (patch.isResolved !== undefined) dbPatch.is_resolved = Boolean(patch.isResolved);
  const { error } = await db.from('geofence_events').update(dbPatch).eq('id', id);
  if (error) throw error;
}

// ----------------------------------------------------------------------------
// 6. USER SETTINGS (Preferences & Checkboxes)
// ----------------------------------------------------------------------------
export async function fetchUserSettingsFromDb(userId) {
  const db = ensureDb();
  if (!isUuid(userId)) return null;
  const { data, error } = await db
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    workspaceName: data.workspace_name || 'Northstar Logistics',
    distanceUnit: data.distance_unit || 'km',
    currency: data.currency || 'USD',
    emailAlerts: Boolean(data.email_alerts),
    smsCriticalAlerts: Boolean(data.sms_critical_alerts),
    updatedAt: data.updated_at,
  };
}

export async function saveUserSettingsInDb(userId, settings) {
  return withMutationLock(`settings:${userId || 'anon'}`, async () => {
    const db = ensureDb();
    if (!isUuid(userId)) {
      throw new Error('Sign in with a valid Supabase user account to persist settings.');
    }
    const payload = {
      user_id: userId,
      workspace_name: String(settings.workspaceName || 'Northstar Logistics').trim(),
      distance_unit: settings.distanceUnit || 'km',
      currency: settings.currency || 'USD',
      email_alerts: Boolean(settings.emailAlerts),
      sms_critical_alerts: Boolean(settings.smsCriticalAlerts),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await db
      .from('user_settings')
      .upsert(payload, { onConflict: 'user_id' })
      .select()
      .single();
    if (error) throw new Error(formatDbError(error));
    return {
      workspaceName: data.workspace_name,
      distanceUnit: data.distance_unit,
      currency: data.currency,
      emailAlerts: Boolean(data.email_alerts),
      smsCriticalAlerts: Boolean(data.sms_critical_alerts),
      updatedAt: data.updated_at,
    };
  });
}

// ----------------------------------------------------------------------------
// 7. TRACKING ALERTS (Notifications)
// ----------------------------------------------------------------------------
export async function fetchAlertsFromDb() {
  const db = ensureDb();
  const { data, error } = await db
    .from('tracking_alerts')
    .select('*')
    .eq('is_resolved', false)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data || []).map((row) => ({
    id: row.id,
    vehicle: row.vehicle_id,
    type: row.alert_type,
    severity: row.severity,
    title: row.message,
    read: false,
    isResolved: Boolean(row.is_resolved),
    createdAt: row.created_at,
  }));
}

export async function resolveAlertInDb(id) {
  const db = ensureDb();
  if (!isUuid(id)) return;
  const { error } = await db
    .from('tracking_alerts')
    .update({ is_resolved: true, resolved_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}
