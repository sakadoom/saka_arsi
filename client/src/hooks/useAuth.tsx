import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'shared';
import { authApi } from '../api/projects';
import { errorMessage, getToken, setToken } from '../api/client';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  initializing: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    const existing = getToken();
    if (!existing) {
      setInitializing(false);
      return;
    }
    authApi
      .me()
      .then((data) => {
        setUser(data.user);
        setTokenState(existing);
      })
      .catch(() => {
        setToken(null);
        setTokenState(null);
        setUser(null);
      })
      .finally(() => setInitializing(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const data = await authApi.login({ email, password });
      setToken(data.token);
      setTokenState(data.token);
      setUser(data.user);
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    try {
      const data = await authApi.register({ name, email, password });
      setToken(data.token);
      setTokenState(data.token);
      setUser(data.user);
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setTokenState(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, token, initializing, login, register, logout }),
    [user, token, initializing, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus dipakai di dalam AuthProvider.');
  }
  return context;
}
