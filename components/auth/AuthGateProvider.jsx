"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchOwnProfile } from "@/lib/data/profileClient";
import { sanitizeNextUrl } from "@/lib/utils/auth";
import { Toast } from "@/components/ui/Toast";

const AuthGateContext = createContext(null);

export function AuthGateProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [promptState, setPromptState] = useState(null);
  const [toast, setToast] = useState(null);

  const loadProfile = useCallback(async (authUser) => {
    if (!authUser?.id) {
      setProfile(null);
      return null;
    }
    setProfileLoading(true);
    const data = await fetchOwnProfile(authUser.id);
    setProfile(data);
    setProfileLoading(false);
    return data;
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setSessionChecked(true);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const currentSession = data?.session || null;
      setSession(currentSession);
      setUser(currentSession?.user || null);
      if (currentSession?.user) {
        await loadProfile(currentSession.user);
      }
      if (mounted) setSessionChecked(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession || null);
      setUser(nextSession?.user || null);

      if (event === "SIGNED_OUT" || !nextSession?.user) {
        setProfile(null);
      } else {
        await loadProfile(nextSession.user);
      }
      if (mounted) setSessionChecked(true);
    });

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, [loadProfile]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshProfile = useCallback(async () => {
    if (!user) return null;
    return loadProfile(user);
  }, [user, loadProfile]);

  const openAuthPrompt = useCallback(
    ({
      title = "Join MOUAU Connect",
      message = "Join MOUAU Connect to interact, connect with others and unlock more opportunities.",
      nextUrl = "/",
    } = {}) => {
      setPromptState({
        title,
        message,
        nextUrl: sanitizeNextUrl(nextUrl, "/"),
      });
    },
    []
  );

  const closeAuthPrompt = useCallback(() => {
    setPromptState(null);
  }, []);

  const showToast = useCallback((msg) => {
    setToast(msg);
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
    setProfile(null);
    setToast("You have signed out.");
  }, []);

  return (
    <AuthGateContext.Provider
      value={{
        session,
        user,
        profile,
        profileLoading,
        isAuthenticated: Boolean(user),
        isEmailVerified: Boolean(user?.email_confirmed_at),
        sessionChecked,
        refreshProfile,
        promptState,
        openAuthPrompt,
        closeAuthPrompt,
        showToast,
        signOut,
      }}
    >
      {children}
      <Toast message={toast} />
    </AuthGateContext.Provider>
  );
}

export function useAuthGate() {
  const ctx = useContext(AuthGateContext);
  if (!ctx) {
    throw new Error("useAuthGate must be used inside AuthGateProvider");
  }
  return ctx;
}
