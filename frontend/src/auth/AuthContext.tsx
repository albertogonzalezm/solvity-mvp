import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { PublicUser, ProfileInput, loginRequest, registerRequest, meRequest, updateProfileRequest } from './authApi';

const TOKEN_STORAGE_KEY = 'solvity_token';

interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string | undefined, acceptTerms: boolean) => Promise<void>;
  refreshUser: () => Promise<void>;
  saveProfile: (profile: ProfileInput) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(TOKEN_STORAGE_KEY),
  );
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Al cargar la app, si hay un token guardado, valida que siga siendo
  // válido pidiéndole al backend los datos del usuario.
  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }
    meRequest(token)
      .then(setUser)
      .catch(() => {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
        setUser(null);
      })
      .finally(() => setIsLoading(false));
  }, [token]);

  const persistSession = (newToken: string, newUser: PublicUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
  };

  const login = async (email: string, password: string) => {
    const { accessToken, user: loggedInUser } = await loginRequest(email, password);
    persistSession(accessToken, loggedInUser);
  };

  const register = async (
    email: string,
    password: string,
    fullName: string | undefined,
    acceptTerms: boolean,
  ) => {
    const { accessToken, user: newUser } = await registerRequest(email, password, fullName, acceptTerms);
    persistSession(accessToken, newUser);
  };

  const refreshUser = async () => {
    if (!token) return;
    setUser(await meRequest(token));
  };

  const saveProfile = async (profile: ProfileInput) => {
    if (!token) return;
    setUser(await updateProfileRequest(token, profile));
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, register, refreshUser, saveProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
