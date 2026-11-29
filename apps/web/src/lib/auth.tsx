import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { PublicUser } from "@leveldev/shared";
import { apiLogin, apiLogout, apiMe, apiRegister, refreshSession, setAccessToken } from "./api.js";

interface AuthContextValue {
  user: PublicUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    email: string;
    password: string;
    name: string;
    role?: "CANDIDATE" | "RECRUITER";
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const state: { cancelled: boolean } = { cancelled: false };
    void (async () => {
      const ok = await refreshSession();
      if (!state.cancelled && ok) {
        try {
          const me = await apiMe();
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- cancelled is set in the effect cleanup
          if (!state.cancelled) setUser(me);
        } catch {
          setAccessToken(null);
        }
      }
      if (!state.cancelled) setLoading(false);
    })();
    return () => {
      state.cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiLogin(email, password);
    setUser(res.user);
  }, []);

  const register = useCallback(
    async (input: {
      email: string;
      password: string;
      name: string;
      role?: "CANDIDATE" | "RECRUITER";
    }) => {
      const res = await apiRegister(input);
      setUser(res.user);
    },
    [],
  );

  const logout = useCallback(async () => {
    await apiLogout();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const me = await apiMe();
    setUser(me);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refreshUser }),
    [user, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
