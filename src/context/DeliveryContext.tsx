/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  DEFAULT_DELIVERY_SETTINGS,
  sanitizeDeliverySettings,
  type DeliverySettings,
} from '../types/delivery';
import {
  getDeliverySettingsFromSupabase,
  saveDeliverySettingsToSupabase,
  isSupabaseConfigured,
} from '../lib/supabase';

const STORAGE_KEY = 'craftyoursole_delivery_settings';

interface DeliveryContextType {
  deliverySettings: DeliverySettings;
  updateDeliverySettings: (next: DeliverySettings) => Promise<boolean>;
  resetDeliverySettings: () => Promise<boolean>;
  isSaving: boolean;
}

const DeliveryContext = createContext<DeliveryContextType | undefined>(undefined);

function readCachedSettings(): DeliverySettings {
  try {
    const cached = localStorage.getItem(STORAGE_KEY);
    if (cached) {
      return sanitizeDeliverySettings(JSON.parse(cached));
    }
  } catch {
    // ignore
  }
  return DEFAULT_DELIVERY_SETTINGS;
}

export function DeliveryProvider({ children }: { children: ReactNode }) {
  const [deliverySettings, setDeliverySettings] = useState<DeliverySettings>(readCachedSettings);
  const [isSaving, setIsSaving] = useState(false);

  // Sync with Supabase on mount
  useEffect(() => {
    let mounted = true;
    if (isSupabaseConfigured) {
      getDeliverySettingsFromSupabase()
        .then((remote) => {
          if (mounted && remote) {
            setDeliverySettings(remote);
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(remote));
            } catch {
              // ignore
            }
          }
        })
        .catch((err) => {
          console.warn('[DeliveryContext] Hydration error:', err);
        });
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) {
        setDeliverySettings(readCachedSettings());
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      mounted = false;
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updateDeliverySettings = useCallback(async (next: DeliverySettings): Promise<boolean> => {
    const clean = sanitizeDeliverySettings(next);
    setIsSaving(true);
    setDeliverySettings(clean);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // ignore
    }

    let success = true;
    if (isSupabaseConfigured) {
      success = await saveDeliverySettingsToSupabase(clean);
    }
    setIsSaving(false);
    return success;
  }, []);

  const resetDeliverySettings = useCallback(async (): Promise<boolean> => {
    return updateDeliverySettings(DEFAULT_DELIVERY_SETTINGS);
  }, [updateDeliverySettings]);

  return (
    <DeliveryContext.Provider
      value={{
        deliverySettings,
        updateDeliverySettings,
        resetDeliverySettings,
        isSaving,
      }}
    >
      {children}
    </DeliveryContext.Provider>
  );
}

export function useDelivery(): DeliveryContextType {
  const context = useContext(DeliveryContext);
  if (!context) {
    throw new Error('useDelivery must be used within a DeliveryProvider');
  }
  return context;
}
