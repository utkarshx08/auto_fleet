import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { prefetchRoute } from '../../utils/routePrefetch';
import {
  LayoutGrid,
  Truck,
  Navigation,
  ShieldAlert,
  TrendingUp,
  Wrench,
  Users,
  FileText,
  Route,
  Zap,
  Settings,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
  Compass,
  PlusCircle,
  Clock,
  Smartphone,
  User,
  ShieldCheck,
  UserCog,
  ScrollText,
  KeyRound
} from 'lucide-react';

export default function Sidebar({
  vehicleCount = 12,
  maintenanceAlert = true,
  onOpenHelp,
  className = ''
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, hasPermission, hasAnyPermission, roleSlug } = useAuth();

  const userName = profile?.fullName || 'Suryansh Tyagi';
  const userRole = profile?.role || 'Administrator';
  const userInitials = userName.split(' ').filter(Boolean).map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'ST';

  const currentPath = location.pathname.replace('/', '') || 'overview';
  const isTripsActive = location.pathname.startsWith('/trips');
  const activeTripTab = new URLSearchParams(location.search).get('tab') || 'dashboard';

  const [isTripsExpanded, setIsTripsExpanded] = useState(isTripsActive || true);

  const workspaceLinks = [
    {
      id: 'overview',
      path: '/overview',
      label: 'Overview',
      icon: LayoutGrid,
      kbd: '⌘1',
      allowed: true
    },
    {
      id: 'vehicles',
      path: '/vehicles',
      label: 'Vehicles',
      icon: Truck,
      count: vehicleCount,
      allowed: hasPermission('vehicles.view')
    },
    {
      id: 'tracking',
      path: '/tracking',
      label: 'Live tracking',
      icon: Navigation,
      allowed: hasPermission('gps.view')
    },
    {
      id: 'geofencing',
      path: '/geofencing',
      label: 'Geofencing',
      icon: ShieldAlert,
      allowed: hasPermission('geofencing.view')
    },
    {
      id: 'analytics',
      path: '/analytics',
      label: 'Analytics',
      icon: TrendingUp,
      allowed: hasAnyPermission(['finance.view', 'reports.view'])
    },
    {
      id: 'maintenance',
      path: '/maintenance',
      label: 'Maintenance',
      icon: Wrench,
      hasDot: maintenanceAlert,
      allowed: hasPermission('maintenance.view')
    },
    {
      id: 'drivers',
      path: '/drivers',
      label: 'Drivers',
      icon: Users,
      allowed: hasPermission('drivers.view')
    },
    {
      id: 'reports',
      path: '/reports',
      label: 'Reports',
      icon: FileText,
      allowed: hasPermission('reports.view')
    },
  ].filter((item) => item.allowed);

  const tripSubLinks = [
    { id: 'dashboard', label: 'Trip Dashboard', tab: 'dashboard', allowed: hasPermission('trips.view') },
    { id: 'all', label: 'All Trips', tab: 'all', allowed: hasPermission('trips.view') },
    { id: 'create', label: 'Create New Trip', tab: 'create', allowed: hasPermission('trips.create') },
    { id: 'active', label: 'Active Trips', tab: 'active', allowed: hasPermission('trips.view') },
    { id: 'history', label: 'Trip History', tab: 'history', allowed: hasPermission('trips.view') },
    { id: 'reports', label: 'Trip Reports', tab: 'reports', allowed: hasPermission('reports.view') }
  ].filter((item) => item.allowed);

  const managementLinks = [
    {
      id: 'driver',
      path: '/driver',
      label: 'Driver portal',
      icon: Smartphone,
      allowed: roleSlug === 'driver' || hasPermission('trips.assign') || hasPermission('drivers.view')
    },
    {
      id: 'fuel',
      path: '/fuel',
      label: 'Fuel & energy',
      icon: Zap,
      allowed: hasAnyPermission(['fuel.view', 'fuel.create'])
    },
    {
      id: 'routes',
      path: '/routes',
      label: 'Routes',
      icon: Compass,
      allowed: hasPermission('gps.view')
    },
    {
      id: 'profile',
      path: '/profile',
      label: 'My Profile',
      icon: User,
      allowed: true
    },
    {
      id: 'settings',
      path: '/settings',
      label: 'Settings',
      icon: Settings,
      allowed: hasPermission('settings.manage')
    },
  ].filter((item) => item.allowed);

  const securityLinks = [
    {
      id: 'users',
      path: '/users',
      label: 'User Management',
      icon: UserCog,
      allowed: hasPermission('users.view')
    },
    {
      id: 'rbac',
      path: '/rbac',
      label: 'Roles & Permissions',
      icon: ShieldCheck,
      allowed: hasPermission('permissions.manage')
    },
    {
      id: 'audit-logs',
      path: '/audit-logs',
      label: 'Audit Logs',
      icon: ScrollText,
      allowed: hasPermission('audit_logs.view')
    },
    {
      id: 'admin/oauth-clients',
      path: '/admin/oauth-clients',
      label: 'OAuth 2.1 Clients',
      icon: KeyRound,
      allowed: hasPermission('settings.manage')
    }
  ].filter((item) => item.allowed);

  const handleNavClick = (path) => {
    navigate(path);
  };

  return (
    <aside
      className={`w-[238px] max-md:w-[60px] flex-shrink-0 border-r border-[#252730] p-6 max-md:p-2.5 pb-4 flex flex-col bg-[#121319] min-h-screen select-none transition-all duration-200 ${className}`}
    >
      {/* Brand Header */}
      <div
        onClick={() => navigate('/overview')}
        className="flex items-center gap-2.5 text-[#f4f3f8] text-[13px] font-extrabold tracking-[2px] px-2 max-md:px-1 pb-7 cursor-pointer group"
      >
        <span className="w-[27px] h-[27px] rounded-[8px] bg-[#b49aff] text-[#17131f] flex items-center justify-center text-base font-extrabold tracking-normal shrink-0 shadow-[0_0_12px_rgba(180,154,255,0.3)] group-hover:scale-105 transition-transform">
          A
        </span>
        <span className="max-md:hidden">AUTRAIL</span>
      </div>

      {/* Workspace Switcher */}
      <div
        onClick={() => {
          if (hasPermission('settings.manage')) navigate('/settings');
        }}
        className="max-md:hidden flex items-center gap-2.5 bg-[#1c1e25] border border-[#2b2e38] p-2.5 rounded-[9px] text-[11px] text-[#d4d4dc] mb-7 hover:border-[#383c4a] transition-colors cursor-pointer"
        title={hasPermission('settings.manage') ? 'Workspace settings' : 'Northstar Logistics'}
      >
        <span className="w-[7px] h-[7px] rounded-full bg-[#9b83ed] shadow-[0_0_10px_#9b83ed] shrink-0" />
        <span className="truncate font-medium">Northstar Logistics</span>
        <ChevronDown className="w-3.5 h-3.5 ml-auto text-[#888] shrink-0" />
      </div>

      {/* Section: WORKSPACE */}
      <p className="max-md:hidden font-mono text-[10px] tracking-[1.2px] text-[#858894] px-2 mb-2 uppercase">
        Workspace
      </p>
      <nav className="flex flex-col gap-0.5">
        {workspaceLinks.map((item) => {
          const Icon = item.icon;
          const isActive = currentPath === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.path)}
              onMouseEnter={() => prefetchRoute(item.path)}
              onFocus={() => prefetchRoute(item.path)}
              className={`h-[41px] flex items-center gap-3 px-2.5 max-md:px-0 max-md:justify-center rounded-[7px] text-[12px] transition-all cursor-pointer text-left w-full ${
                isActive
                  ? 'bg-[#24212f] text-[#e9e2ff] shadow-[inset_2px_0_#b69cff] font-medium'
                  : 'text-[#9b9da8] hover:bg-[#1a1b24] hover:text-[#e9e2ff]'
              }`}
              title={item.label}
            >
              <Icon className="w-4 h-4 shrink-0 text-[#a7a9b5]" />
              <span className="max-md:hidden truncate">{item.label}</span>
              {item.kbd && (
                <kbd className="max-md:hidden ml-auto font-mono text-[10px] text-[#747683] bg-transparent">
                  {item.kbd}
                </kbd>
              )}
              {item.count !== undefined && (
                <span className="max-md:hidden ml-auto bg-[#2b2d37] rounded-[5px] px-1.5 py-0.5 font-mono text-[10px] text-[#c4b3ff]">
                  {item.count}
                </span>
              )}
              {item.hasDot && (
                <span className="max-md:hidden ml-auto w-[5px] h-[5px] rounded-full bg-[#edaa69] shadow-[0_0_6px_#edaa69]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Section: TRIP MANAGEMENT */}
      {hasPermission('trips.view') && (
      <div className="mt-6 mb-2">
        <div className="flex items-center justify-between px-2 mb-1.5">
          <p className="max-md:hidden font-mono text-[10px] tracking-[1.2px] text-[#858894] uppercase m-0">
            Trip Management
          </p>
          <button
            type="button"
            onClick={() => setIsTripsExpanded(!isTripsExpanded)}
            className="max-md:hidden text-[#747683] hover:text-[#d4d4dc] p-0.5"
            title={isTripsExpanded ? 'Collapse Trip Management' : 'Expand Trip Management'}
          >
            {isTripsExpanded ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
          </button>
        </div>

        {/* Main Trip Nav Button */}
        <button
          type="button"
          onClick={() => {
            navigate('/trips');
            setIsTripsExpanded(true);
          }}
          className={`h-[41px] flex items-center gap-3 px-2.5 max-md:px-0 max-md:justify-center rounded-[7px] text-[12px] transition-all cursor-pointer text-left w-full ${
            isTripsActive
              ? 'bg-[#24212f] text-[#e9e2ff] shadow-[inset_2px_0_#b69cff] font-medium'
              : 'text-[#9b9da8] hover:bg-[#1a1b24] hover:text-[#e9e2ff]'
          }`}
          title="Trip & Dispatch Management"
        >
          <Route className="w-4 h-4 shrink-0 text-[#ad91ff]" />
          <span className="max-md:hidden truncate">Trip & Dispatch</span>
          <span className="max-md:hidden ml-auto w-1.5 h-1.5 rounded-full bg-[#10b981] animate-pulse" />
        </button>

        {/* Sub-navigation Links */}
        {isTripsExpanded && (
          <div className="max-md:hidden pl-4 pr-1 mt-1 flex flex-col gap-0.5 border-l border-[#272935] ml-4">
            {tripSubLinks.map((sub) => {
              const isSubActive = isTripsActive && activeTripTab === sub.tab;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => navigate(`/trips?tab=${sub.tab}`)}
                  className={`h-[30px] flex items-center gap-2 px-2.5 rounded-[5px] text-[11px] transition-all cursor-pointer text-left w-full ${
                    isSubActive
                      ? 'bg-[#2c273a] text-[#f0ebff] font-medium'
                      : 'text-[#8b8e9a] hover:bg-[#1a1b24] hover:text-[#d4d4dc]'
                  }`}
                >
                  <span
                    className={`w-1 h-1 rounded-full ${
                      isSubActive ? 'bg-[#b49aff]' : 'bg-[#4e5160]'
                    }`}
                  />
                  <span className="truncate">{sub.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Section: MANAGEMENT */}
      <p className="max-md:hidden font-mono text-[10px] tracking-[1.2px] text-[#858894] px-2 mt-4 mb-2 uppercase">
        Management
      </p>
      <nav className="flex flex-col gap-0.5 max-md:mt-4">
        {managementLinks.map((item) => {
          const Icon = item.icon;
          const isActive = currentPath === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.path)}
              onMouseEnter={() => prefetchRoute(item.path)}
              onFocus={() => prefetchRoute(item.path)}
              className={`h-[41px] flex items-center gap-3 px-2.5 max-md:px-0 max-md:justify-center rounded-[7px] text-[12px] transition-all cursor-pointer text-left w-full ${
                isActive
                  ? 'bg-[#24212f] text-[#e9e2ff] shadow-[inset_2px_0_#b69cff] font-medium'
                  : 'text-[#9b9da8] hover:bg-[#1a1b24] hover:text-[#e9e2ff]'
              }`}
              title={item.label}
            >
              <Icon className="w-4 h-4 shrink-0 text-[#a7a9b5]" />
              <span className="max-md:hidden truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Section: SECURITY & RBAC (Admin Only) */}
      {securityLinks.length > 0 && (
        <>
          <p className="max-md:hidden font-mono text-[10px] tracking-[1.2px] text-[#858894] px-2 mt-5 mb-2 uppercase">
            Security & Admin
          </p>
          <nav className="flex flex-col gap-0.5 max-md:mt-4">
            {securityLinks.map((item) => {
              const Icon = item.icon;
              const isActive = currentPath === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.path)}
                  className={`h-[41px] flex items-center gap-3 px-2.5 max-md:px-0 max-md:justify-center rounded-[7px] text-[12px] transition-all cursor-pointer text-left w-full ${
                    isActive
                      ? 'bg-[#24212f] text-[#e9e2ff] shadow-[inset_2px_0_#b69cff] font-medium'
                      : 'text-[#9b9da8] hover:bg-[#1a1b24] hover:text-[#e9e2ff]'
                  }`}
                  title={item.label}
                >
                  <Icon className="w-4 h-4 shrink-0 text-[#a7a9b5]" />
                  <span className="max-md:hidden truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </>
      )}

      {/* Sidebar Bottom: Help Card & User Profile */}
      <div className="mt-auto pt-6 flex flex-col gap-4">
        <div
          onClick={onOpenHelp}
          className="max-md:hidden flex items-center gap-2.5 p-3 border border-[#292c35] bg-[#17191f]/50 hover:bg-[#1c1e25] rounded-[9px] text-[#aeb0bb] transition-colors cursor-pointer group"
        >
          <div className="w-6 h-6 border border-[#46404f] rounded-full flex items-center justify-center text-[#c4b3ff] shrink-0 font-mono text-xs">
            ?
          </div>
          <div className="flex flex-col gap-0.5 truncate">
            <b className="text-[11px] text-[#e0e0e7] font-semibold leading-none group-hover:text-white transition-colors">
              Need a hand?
            </b>
            <small className="text-[10px] text-[#858894] leading-tight">
              Visit our help centre
            </small>
          </div>
          <ArrowUpRight className="w-3.5 h-3.5 ml-auto text-[#7e818d] group-hover:text-[#c4b3ff] transition-colors shrink-0" />
        </div>

        <div
          onClick={() => navigate('/profile')}
          className="border-t border-[#292b34] pt-4 flex items-center gap-2.5 px-0.5 cursor-pointer hover:opacity-90 transition-opacity"
        >
          {profile?.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={userName}
              className="w-[30px] h-[30px] rounded-full object-cover border border-[#b49aff]/40 shrink-0"
            />
          ) : (
            <div className="w-[30px] h-[30px] rounded-full flex items-center justify-center bg-[#514365] text-[#e9dfff] text-[10px] font-bold shrink-0">
              {userInitials}
            </div>
          )}
          <div className="max-md:hidden flex flex-col gap-0.5 truncate flex-1">
            <b className="text-[11px] text-[#e0e0e7] font-semibold leading-none truncate">
              {userName}
            </b>
            <small className="text-[10px] text-[#858894] leading-tight truncate">
              {userRole}
            </small>
          </div>
          <button
            type="button"
            className="max-md:hidden text-[#858894] hover:text-[#e0e0e7] p-1"
            aria-label="Profile menu"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}
