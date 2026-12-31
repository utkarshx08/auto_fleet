import React, { useState, useEffect, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import MainLayout from './components/layout/MainLayout';
import PageLoader from './components/common/PageLoader';

// Lazy-loaded route views for optimal bundle splitting and performance
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Vehicles = lazy(() => import('./pages/Vehicles'));
const Tracking = lazy(() => import('./pages/Tracking'));
const Geofencing = lazy(() => import('./pages/Geofencing'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Drivers = lazy(() => import('./pages/Drivers'));
const Maintenance = lazy(() => import('./pages/Maintenance'));
const Reports = lazy(() => import('./pages/Reports'));
const RoutesPage = lazy(() => import('./pages/RoutesPage'));
const Fuel = lazy(() => import('./pages/Fuel'));
const Trips = lazy(() => import('./pages/Trips'));
const TripDetails = lazy(() => import('./pages/TripDetails'));
const DriverPortal = lazy(() => import('./pages/DriverPortal'));
const Settings = lazy(() => import('./pages/Settings'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Profile = lazy(() => import('./pages/Profile'));
const RoleManagement = lazy(() => import('./pages/RoleManagement'));
const UserManagement = lazy(() => import('./pages/UserManagement'));
const AuditLogs = lazy(() => import('./pages/AuditLogs'));
const OAuthConsent = lazy(() => import('./pages/OAuthConsent'));
const OAuthClients = lazy(() => import('./pages/OAuthClients'));

import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { prefetchCoreRoutes } from './utils/routePrefetch';
import ProtectedRoute from './components/auth/ProtectedRoute';

import Toast from './components/common/Toast';
import ErrorBoundary from './components/common/ErrorBoundary';
import AddVehicleModal from './components/vehicles/AddVehicleModal';
import EditVehicleModal from './components/vehicles/EditVehicleModal';
import VehicleDetailsModal from './components/vehicles/VehicleDetailsModal';
import NotificationsModal from './components/common/NotificationsModal';
import HelpCenterModal from './components/common/HelpCenterModal';
import CommandPalette from './components/common/CommandPalette';
import { initialVehicles, initialAlerts, initialDrivers } from './data/mockData';
import {
  fetchVehiclesFromDb,
  createVehicleInDb,
  updateVehicleInDb,
  deleteVehicleInDb,
  fetchAlertsFromDb,
  resolveAlertInDb,
} from './services/fleetDbService';

function AppContent() {
  const navigate = useNavigate();
  const [vehicles, setVehicles] = useState(initialVehicles);
  const [alerts, setAlerts] = useState(initialAlerts);
  const [toasts, setToasts] = useState([]);

  // Modals state
  const [isAddVehicleOpen, setIsAddVehicleOpen] = useState(false);
  const [isEditVehicleOpen, setIsEditVehicleOpen] = useState(false);
  const [isVehicleDetailsOpen, setIsVehicleDetailsOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isHelpCenterOpen, setIsHelpCenterOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [activeVehicle, setActiveVehicle] = useState(null);

  const showToast = (message, type = 'info') => {
    const id = Date.now() + Math.random().toString(36).substring(2, 6);
    const newToast = { id, message, type };
    setToasts((prev) => [...prev.slice(-4), newToast]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const handleDismissToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Keyboard shortcut listener for ⌘1 / Ctrl+1 -> Overview and ⌘K / Ctrl+K -> Command Palette
  useEffect(() => {
    const handleKeyDown = (e) => {
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) || e.target?.isContentEditable;
      if (!isInput && (e.metaKey || e.ctrlKey) && e.key === '1') {
        e.preventDefault();
        navigate('/overview');
        showToast('Shortcut triggered: Navigated to Overview (⌘1).', 'info');
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  useEffect(() => {
    prefetchCoreRoutes();
  }, []);

  // Load Vehicles & Alerts from Supabase on startup (single source of truth)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const dbVehicles = await fetchVehiclesFromDb();
        if (active && dbVehicles.length > 0) {
          setVehicles(dbVehicles);
        }
      } catch (err) {
        console.warn('[App] Supabase vehicles fetch unavailable:', err.message);
      }

      try {
        const dbAlerts = await fetchAlertsFromDb();
        if (active && dbAlerts.length > 0) {
          setAlerts(dbAlerts);
        }
      } catch (err) {
        console.warn('[App] Supabase alerts fetch unavailable:', err.message);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // CRUD Operations on Vehicles (Supabase-persisted with rollback on failure)
  const handleAddVehicle = async (newVeh) => {
    const prevSnapshot = vehicles;
    setVehicles((prev) => [newVeh, ...prev]);
    try {
      const saved = await createVehicleInDb(newVeh);
      setVehicles((prev) => prev.map((v) => (v.id === newVeh.id ? saved : v)));
      showToast(`Vehicle ${saved.plate} saved to Supabase.`, 'success');
    } catch (err) {
      setVehicles(prevSnapshot);
      showToast(`Failed to save vehicle: ${err.message}`, 'error');
    }
  };

  const handleUpdateVehicle = async (updatedVeh) => {
    const prevSnapshot = vehicles;
    setVehicles((prev) =>
      prev.map((v) => (v.id === updatedVeh.id ? updatedVeh : v))
    );
    try {
      const saved = await updateVehicleInDb(updatedVeh);
      setVehicles((prev) => prev.map((v) => (v.id === updatedVeh.id ? saved : v)));
      showToast(`Vehicle ${saved.plate} updated in Supabase.`, 'success');
    } catch (err) {
      setVehicles(prevSnapshot);
      showToast(`Failed to update vehicle: ${err.message}`, 'error');
    }
  };

  const handleDeleteVehicle = async (vehicle) => {
    const prevSnapshot = vehicles;
    setVehicles((prev) => prev.filter((v) => v.id !== vehicle.id));
    try {
      await deleteVehicleInDb(vehicle);
      showToast(`Vehicle ${vehicle.plate} deleted from Supabase.`, 'warning');
    } catch (err) {
      setVehicles(prevSnapshot);
      showToast(`Failed to delete vehicle: ${err.message}`, 'error');
    }
  };

  const handleSelectVehicleOrAlert = (item) => {
    if (!item) return;
    const plateToFind = item.plate || item.vehicle || item.id;
    const found = vehicles.find((v) => v.plate === plateToFind || v.id === plateToFind);
    setActiveVehicle(found || item);
    setIsVehicleDetailsOpen(true);
  };
  const handleMarkAllRead = () => {
    setAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
    showToast('All notifications marked as read.', 'success');
  };

  const handleClearAlerts = async () => {
    const prevSnapshot = alerts;
    setAlerts([]);
    try {
      await Promise.all(prevSnapshot.map((a) => resolveAlertInDb(a.id)));
      showToast('All alerts resolved in Supabase.', 'info');
    } catch (err) {
      setAlerts(prevSnapshot);
      showToast(`Failed to clear alerts: ${err.message}`, 'error');
    }
  };

  const handleResolveAlert = async (alert) => {
    const prevSnapshot = alerts;
    setAlerts((prev) => prev.filter((a) => a.id !== alert.id));
    try {
      await resolveAlertInDb(alert.id);
      showToast(`Work order resolved for ${alert.title}.`, 'success');
    } catch (err) {
      setAlerts(prevSnapshot);
      showToast(`Failed to resolve alert: ${err.message}`, 'error');
    }
  };

  const handleExportReport = () => {
    const headers = ['Vehicle', 'Driver', 'Status', 'Location', 'Fuel', 'Odometer'];
    const rows = vehicles.map((v) => [
      v.plate,
      v.driver,
      v.status,
      v.location,
      `${v.fuel}%`,
      `${v.odometer || 0} km`
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'autrail-fleet-report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Fleet report exported as CSV.', 'success');
  };

  const handlePeriodChange = (period) => {
    const periodNames = { week: 'This week', month: 'This month', year: 'This year' };
    showToast(`Distance chart updated: ${periodNames[period] || period}.`, 'info');
  };

  return (
    <>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route
            path="/login"
            element={
              <Login
                onLoginSuccess={() => {
                  showToast('Authentication confirmed. Welcome to Fleet Command.', 'success');
                }}
              />
            }
          />
          <Route
            path="/register"
            element={<Register />}
          />
          <Route
            path="/oauth/consent"
            element={<OAuthConsent />}
          />

          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <MainLayout
                  unreadAlertsCount={alerts.filter((a) => !a.read).length}
                  vehicleCount={vehicles.length}
                  maintenanceAlert={alerts.length > 0}
                  onOpenNotifications={() => setIsNotificationsOpen(true)}
                  onOpenHelp={() => setIsHelpCenterOpen(true)}
                  onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
                >
                  <Routes>
                  <Route path="/" element={<Navigate to="/overview" replace />} />
                  <Route
                    path="/overview"
                    element={
                      <Dashboard
                        vehicles={vehicles}
                        alerts={alerts}
                        onAddVehicle={() => setIsAddVehicleOpen(true)}
                        onExportReport={handleExportReport}
                        onViewVehicleDetails={(veh) => {
                          setActiveVehicle(veh || vehicles[0]);
                          setIsVehicleDetailsOpen(true);
                        }}
                        onViewAllVehicles={() => navigate('/vehicles')}
                        onViewAllAlerts={() => navigate('/maintenance')}
                        onSelectVehicle={handleSelectVehicleOrAlert}
                        onPeriodChange={handlePeriodChange}
                      />
                    }
                  />
                  <Route
                    path="/vehicles"
                    element={
                      <ProtectedRoute requiredPermission="vehicles.view">
                        <Vehicles
                          vehicles={vehicles}
                          onAddVehicle={() => setIsAddVehicleOpen(true)}
                          onEditVehicle={(v) => {
                            setActiveVehicle(v);
                            setIsEditVehicleOpen(true);
                          }}
                          onDeleteVehicle={handleDeleteVehicle}
                          onViewDetails={(v) => {
                            setActiveVehicle(v);
                            setIsVehicleDetailsOpen(true);
                          }}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/tracking"
                    element={
                      <ProtectedRoute requiredPermission="gps.view">
                        <Tracking
                          vehicles={vehicles}
                          onSelectVehicle={(v) => {
                            setActiveVehicle(v);
                            showToast(`Tracking transponder locked: ${v.plate}`, 'info');
                          }}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/geofencing"
                    element={
                      <ProtectedRoute requiredPermission="geofencing.view">
                        <Geofencing
                          onShowToast={showToast}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/analytics"
                    element={
                      <ProtectedRoute requiredAnyPermission={['finance.view', 'reports.view']}>
                        <Analytics />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/maintenance"
                    element={
                      <ProtectedRoute requiredPermission="maintenance.view">
                        <Maintenance
                          vehicles={vehicles}
                          alerts={alerts}
                          onScheduleService={(record) => {
                            showToast(`Service order closed for ${record.vehicleId} ($${record.serviceCost}).`, 'success');
                          }}
                          onResolveAlert={handleResolveAlert}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/drivers"
                    element={
                      <ProtectedRoute requiredPermission="drivers.view">
                        <Drivers
                          onAddDriver={() => showToast('Driver onboarding modal ready.', 'info')}
                          onViewDriver={(d) => showToast(`Managing operator file for ${d.name}.`, 'info')}
                          onAssignVehicle={(d) => showToast(`Reassigned vehicle for ${d.name}.`, 'info')}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/reports"
                    element={
                      <ProtectedRoute requiredPermission="reports.view">
                        <Reports
                          vehicles={vehicles}
                          onExportCSV={handleExportReport}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/routes"
                    element={
                      <ProtectedRoute requiredPermission="gps.view">
                        <RoutesPage onShowToast={showToast} />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/trips"
                    element={
                      <ProtectedRoute requiredPermission="trips.view">
                        <Trips
                          vehicles={vehicles}
                          drivers={initialDrivers}
                          onShowToast={showToast}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/trips/:tripId"
                    element={
                      <ProtectedRoute requiredPermission="trips.view">
                        <TripDetails
                          vehicles={vehicles}
                          drivers={initialDrivers}
                          onShowToast={showToast}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/driver"
                    element={
                      <ProtectedRoute requiredAnyPermission={['trips.update_status', 'drivers.view']}>
                        <DriverPortal
                          onShowToast={showToast}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/fuel"
                    element={
                      <ProtectedRoute requiredAnyPermission={['fuel.view', 'fuel.create']}>
                        <Fuel
                          vehicles={vehicles}
                          drivers={initialDrivers}
                          onAddFuelExpense={(rec) => {
                            showToast(`Fuel purchase logged for ${rec.vehicleId} ($${rec.totalAmount}).`, 'success');
                          }}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/profile"
                    element={<Profile />}
                  />
                  <Route
                    path="/settings"
                    element={
                      <ProtectedRoute requiredPermission="settings.manage">
                        <Settings
                          onSaveSettings={() => showToast('System preferences updated.', 'success')}
                        />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/users"
                    element={
                      <ProtectedRoute requiredPermission="users.view">
                        <UserManagement onShowToast={showToast} />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/rbac"
                    element={
                      <ProtectedRoute requiredPermission="permissions.manage">
                        <RoleManagement onShowToast={showToast} />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/audit-logs"
                    element={
                      <ProtectedRoute requiredPermission="audit_logs.view">
                        <AuditLogs />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/oauth-clients"
                    element={
                      <ProtectedRoute requiredPermission="settings.manage">
                        <OAuthClients />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<Navigate to="/overview" replace />} />
                </Routes>
              </MainLayout>
            </ProtectedRoute>
          }
        />
        </Routes>
      </Suspense>

      {/* Global Interactive Modals */}
      <AddVehicleModal
        isOpen={isAddVehicleOpen}
        onClose={() => setIsAddVehicleOpen(false)}
        onAddVehicle={handleAddVehicle}
      />

      <EditVehicleModal
        isOpen={isEditVehicleOpen}
        onClose={() => setIsEditVehicleOpen(false)}
        vehicle={activeVehicle}
        onUpdateVehicle={handleUpdateVehicle}
      />

      <VehicleDetailsModal
        isOpen={isVehicleDetailsOpen}
        onClose={() => setIsVehicleDetailsOpen(false)}
        vehicle={activeVehicle}
        onEdit={(veh) => {
          setActiveVehicle(veh);
          setIsEditVehicleOpen(true);
        }}
        onDelete={handleDeleteVehicle}
      />

      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        alerts={alerts}
        onMarkAllAsRead={handleMarkAllRead}
        onClearAlerts={handleClearAlerts}
        onSelectAlert={(alert) => {
          const veh = vehicles.find((v) => v.plate === alert.vehicle);
          if (veh) {
            setActiveVehicle(veh);
            setIsVehicleDetailsOpen(true);
          }
        }}
      />

      <HelpCenterModal
        isOpen={isHelpCenterOpen}
        onClose={() => setIsHelpCenterOpen(false)}
      />

      {/* Global Quick Command Palette (⌘K / Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        vehicles={vehicles}
        onSelectVehicle={handleSelectVehicleOrAlert}
        onAddVehicle={() => setIsAddVehicleOpen(true)}
        onExportReport={handleExportReport}
      />

      {/* Real-time Toast Feedback Stack */}
      <Toast
        toasts={toasts}
        onDismiss={handleDismissToast}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppContent />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
