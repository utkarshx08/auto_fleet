import React, { useState, useEffect } from 'react';
import Button from '../components/common/Button';
import { Settings as SettingsIcon, Save, Bell, Shield, User, Globe, Key, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchUserSettingsFromDb, saveUserSettingsInDb } from '../services/fleetDbService';

export default function Settings({ onSaveSettings }) {
  const { user, profile } = useAuth();
  const [workspaceName, setWorkspaceName] = useState('Northstar Logistics');
  const [distanceUnit, setDistanceUnit] = useState('km');
  const [currency, setCurrency] = useState('USD');
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [smsCriticalAlerts, setSmsCriticalAlerts] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    fetchUserSettingsFromDb(user.id)
      .then((saved) => {
        if (!active || !saved) return;
        setWorkspaceName(saved.workspaceName);
        setDistanceUnit(saved.distanceUnit);
        setCurrency(saved.currency);
        setEmailAlerts(saved.emailAlerts);
        setSmsCriticalAlerts(saved.smsCriticalAlerts);
      })
      .catch((err) => {
        console.warn('[Settings] Could not load Supabase user_settings:', err.message);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  const persistSettings = async (nextValues) => {
    setErrorMsg('');
    setSaving(true);
    try {
      await saveUserSettingsInDb(user?.id, nextValues);
      setSavedSuccess(true);
      if (onSaveSettings) onSaveSettings(nextValues);
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save settings to Supabase.');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await persistSettings({
        workspaceName,
        distanceUnit,
        currency,
        emailAlerts,
        smsCriticalAlerts,
      });
    } catch {
      // Error surfaced via errorMsg
    }
  };

  const handleToggleCheckbox = async (field, nextVal) => {
    const prevVal = field === 'emailAlerts' ? emailAlerts : smsCriticalAlerts;
    if (field === 'emailAlerts') setEmailAlerts(nextVal);
    else setSmsCriticalAlerts(nextVal);

    try {
      await persistSettings({
        workspaceName,
        distanceUnit,
        currency,
        emailAlerts: field === 'emailAlerts' ? nextVal : emailAlerts,
        smsCriticalAlerts: field === 'smsCriticalAlerts' ? nextVal : smsCriticalAlerts,
      });
    } catch {
      // Rollback UI checkbox on DB failure
      if (field === 'emailAlerts') setEmailAlerts(prevVal);
      else setSmsCriticalAlerts(prevVal);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-end justify-between py-4 max-md:flex-col max-md:items-start max-md:gap-4">
        <div>
          <p className="font-mono text-[10px] tracking-[1.2px] text-[#858894] uppercase mb-1">
            System Preferences
          </p>
          <h1 className="text-[28px] tracking-[-1px] font-bold text-[#f0f0f4] m-0">
            Settings<span className="text-[#ad91ff]">.</span>
          </h1>
          <p className="text-[12px] text-[#898c98] mt-1">
            Manage organization workspace parameters, alert channels, and database connection.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Workspace Configuration */}
        <div className="bg-[#17191f] border border-[#292c35] rounded-[10px] p-5">
          <div className="flex items-center gap-2 mb-4 text-[#f0f0f4]">
            <Globe className="w-4 h-4 text-[#b49aff]" />
            <h2 className="text-sm font-bold m-0">Workspace Details</h2>
          </div>

          <div className="grid grid-cols-2 max-md:grid-cols-1 gap-4 text-xs">
            <div>
              <label className="font-mono text-[9px] text-[#858894] uppercase block mb-1.5">
                Workspace Name
              </label>
              <input
                type="text"
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                className="w-full bg-[#20222a] border border-[#30333d] focus:border-[#b49aff] rounded-[6px] px-3 py-2 text-[#eee] outline-none font-sans text-xs"
              />
            </div>

            <div>
              <label className="font-mono text-[9px] text-[#858894] uppercase block mb-1.5">
                Distance Unit
              </label>
              <select
                value={distanceUnit}
                onChange={(e) => setDistanceUnit(e.target.value)}
                className="w-full bg-[#20222a] border border-[#30333d] focus:border-[#b49aff] rounded-[6px] px-3 py-2 text-[#eee] outline-none font-sans text-xs"
              >
                <option value="km">Kilometers (km)</option>
                <option value="miles">Miles (mi)</option>
              </select>
            </div>

            <div>
              <label className="font-mono text-[9px] text-[#858894] uppercase block mb-1.5">
                Currency Symbol
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full bg-[#20222a] border border-[#30333d] focus:border-[#b49aff] rounded-[6px] px-3 py-2 text-[#eee] outline-none font-sans text-xs"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>

            <div>
              <label className="font-mono text-[9px] text-[#858894] uppercase block mb-1.5">
                Timezone
              </label>
              <input
                type="text"
                disabled
                value="America/New_York (EST)"
                className="w-full bg-[#17191f] border border-[#2b2e38] text-[#717480] rounded-[6px] px-3 py-2 font-mono text-xs cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        {/* Notifications & Alert Preferences */}
        <div className="bg-[#17191f] border border-[#292c35] rounded-[10px] p-5">
          <div className="flex items-center gap-2 mb-4 text-[#f0f0f4]">
            <Bell className="w-4 h-4 text-[#e5a46e]" />
            <h2 className="text-sm font-bold m-0">Alert Delivery Channels</h2>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between p-3 bg-[#121319] border border-[#252730] rounded-lg cursor-pointer">
              <div>
                <b className="text-xs text-[#e0e0e7] block">Critical Fuel & Maintenance Email Alerts</b>
                <span className="text-[10px] text-[#858894]">Dispatch immediate email warnings when vehicle fuel falls below 15%.</span>
              </div>
              <input
                type="checkbox"
                checked={emailAlerts}
                disabled={saving}
                onChange={(e) => handleToggleCheckbox('emailAlerts', e.target.checked)}
                className="accent-[#b49aff] w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between p-3 bg-[#121319] border border-[#252730] rounded-lg cursor-pointer">
              <div>
                <b className="text-xs text-[#e0e0e7] block">SMS Emergency Broadcasts</b>
                <span className="text-[10px] text-[#858894]">Send SMS alerts for driver license expiration and immediate breakdown triage.</span>
              </div>
              <input
                type="checkbox"
                checked={smsCriticalAlerts}
                disabled={saving}
                onChange={(e) => handleToggleCheckbox('smsCriticalAlerts', e.target.checked)}
                className="accent-[#b49aff] w-4 h-4"
              />
            </label>
          </div>
          {errorMsg && (
            <div className="mt-3 p-2.5 rounded-lg bg-red-950/40 border border-red-800/50 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Account Profile Card */}
        <div className="bg-[#17191f] border border-[#292c35] rounded-[10px] p-5">
          <div className="flex items-center gap-2 mb-4 text-[#f0f0f4]">
            <User className="w-4 h-4 text-[#8be0b3]" />
            <h2 className="text-sm font-bold m-0">Administrator Profile</h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-[#514365] text-[#e9dfff] font-bold text-sm flex items-center justify-center shrink-0">
              ST
            </div>
            <div>
              <b className="text-sm text-[#f0f0f4] block">Suryansh Tyagi</b>
              <span className="text-xs text-[#858894] font-mono">suryansh.tyagi@autrail.io · Fleet Administrator</span>
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="flex items-center justify-between pt-2">
          {savedSuccess && (
            <span className="text-[#80d9a9] font-mono text-xs">
              ✓ Preferences saved successfully.
            </span>
          )}
          <Button type="submit" variant="primary" icon={Save} className="ml-auto">
            Save changes
          </Button>
        </div>
      </form>
    </div>
  );
}

