import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { initSocket, disconnectSocket } from '../services/socket';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

/**
 * User Context for Genuine Authentication & Server-Enforced RBAC
 *
 * Replaces simulated role-switching with authentic JWT verification and server-issued roles.
 * Note on Storage: Bearer tokens are stored in localStorage for session persistence across refreshes
 * in this demonstration environment. Production enterprise environments should upgrade to HttpOnly,
 * Secure, SameSite cookies with CSRF defense to fully mitigate XSS token exfiltration risks.
 */
const UserContext = createContext({
  user: null,
  role: null,
  token: null,
  isAuthenticated: false,
  isLoading: true,
  login: async () => {},
  logout: () => {},
  fetchWithAuth: async () => {}
});

export const UserProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('neurolock_auth_token') || null);
  const [isLoading, setIsLoading] = useState(true);

  // Logout function: clears local credentials and shuts down socket stream
  const logout = useCallback(() => {
    localStorage.removeItem('neurolock_auth_token');
    localStorage.removeItem('neurolock_user_role');
    localStorage.removeItem('neurolock_user_email');
    setToken(null);
    setUser(null);
    disconnectSocket();
  }, []);

  // Authenticated fetch wrapper that attaches Bearer token and handles 401 expiry
  const fetchWithAuth = useCallback(
    async (url, options = {}) => {
      const currentToken = token || localStorage.getItem('neurolock_auth_token');
      const headers = {
        ...(options.headers || {}),
        ...(currentToken ? { Authorization: `Bearer ${currentToken}` } : {})
      };

      if (options.body && typeof options.body === 'string' && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }

      const response = await fetch(url, {
        ...options,
        headers
      });

      if (response.status === 401) {
        console.warn('[UserContext] 401 Unauthorized encountered. Session invalidated.');
        logout();
      }

      return response;
    },
    [token, logout]
  );

  // Verify and restore session on application mount
  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      const storedToken = localStorage.getItem('neurolock_auth_token');

      if (!storedToken) {
        if (isMounted) setIsLoading(false);
        return;
      }

      try {
        const res = await fetch(`${API_BASE_URL}/auth/me`, {
          headers: {
            Authorization: `Bearer ${storedToken}`
          }
        });

        if (res.ok) {
          const data = await res.json();
          if (isMounted && data.user) {
            setUser(data.user);
            setToken(storedToken);
            // Connect authenticated WebSocket
            initSocket(storedToken);
          }
        } else {
          // Token expired or invalid
          console.warn('[UserContext] Stored session could not be verified by server.');
          if (isMounted) logout();
        }
      } catch (err) {
        console.warn('[UserContext] Session restoration notice:', err.message);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [logout]);

  // Login handler
  const login = async (email, password) => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.message || 'Invalid email or password'
        };
      }

      const authToken = data.token;
      const authenticatedUser = data.user;

      localStorage.setItem('neurolock_auth_token', authToken);
      setToken(authToken);
      setUser(authenticatedUser);

      // Initialize authenticated real-time stream
      initSocket(authToken);

      return {
        success: true,
        user: authenticatedUser
      };
    } catch (err) {
      return {
        success: false,
        error: err.message || 'Network error: unable to contact authentication service'
      };
    }
  };

  const isAuthenticated = Boolean(user && token);
  const role = user?.role || null;

  return (
    <UserContext.Provider
      value={{
        user,
        role,
        token,
        isAuthenticated,
        isLoading,
        login,
        logout,
        fetchWithAuth
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  return useContext(UserContext);
};

export default UserContext;
