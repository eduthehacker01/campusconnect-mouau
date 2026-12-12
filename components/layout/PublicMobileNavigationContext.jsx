"use client";

import { createContext, useCallback, useContext, useState } from "react";

const PublicMobileNavigationContext = createContext(null);

export function PublicMobileNavigationProvider({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const openMobileNavigation = useCallback(() => setMobileOpen(true), []);

  return (
    <PublicMobileNavigationContext.Provider
      value={{ mobileOpen, setMobileOpen, openMobileNavigation }}
    >
      {children}
    </PublicMobileNavigationContext.Provider>
  );
}

export function usePublicMobileNavigation() {
  const context = useContext(PublicMobileNavigationContext);
  if (!context) {
    throw new Error("Public mobile navigation must be used within its provider.");
  }
  return context;
}
