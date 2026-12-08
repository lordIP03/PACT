import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getMeApi,
  loginApi,
  refreshSessionApi,
  registerApi,
  type UserProfile,
} from '@/services/apiClient';
import { setSyncAccessToken } from '@/services/gpsSync';
import {
  clearStoredTokens,
  loadStoredTokens,
  saveStoredTokens,
} from '@/storage/authStorage';

interface AuthContextValue {
  user: UserProfile | null;
  accessToken: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  register: (input: {
    email: string;
    password: string;
    name?: string;
  }) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const applySession = useCallback(
    async (tokens: { accessToken: string; refreshToken: string }) => {
      await saveStoredTokens(tokens);
      setAccessToken(tokens.accessToken);
      setSyncAccessToken(tokens.accessToken);
      const profile = await getMeApi(tokens.accessToken);
      setUser(profile.user);
    },
    [],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await loadStoredTokens();
        if (!stored) return;

        try {
          setAccessToken(stored.accessToken);
          setSyncAccessToken(stored.accessToken);
          const profile = await getMeApi(stored.accessToken);
          if (active) setUser(profile.user);
        } catch {
          const refreshed = await refreshSessionApi(stored.refreshToken);
          if (active) {
            await applySession({
              accessToken: refreshed.accessToken,
              refreshToken: refreshed.refreshToken,
            });
          }
        }
      } catch {
        await clearStoredTokens();
        if (active) {
          setUser(null);
          setAccessToken(null);
          setSyncAccessToken(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [applySession]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const tokens = await loginApi({ email: email.trim(), password });
      await applySession({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      });
    },
    [applySession],
  );

  const register = useCallback(
    async (input: { email: string; password: string; name?: string }) => {
      await registerApi({
        email: input.email.trim(),
        password: input.password,
        name: input.name?.trim() || undefined,
      });
      await signIn(input.email, input.password);
    },
    [signIn],
  );

  const signOut = useCallback(async () => {
    await clearStoredTokens();
    setUser(null);
    setAccessToken(null);
    setSyncAccessToken(null);
    queryClient.clear();
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{ user, accessToken, isLoading, signIn, register, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
