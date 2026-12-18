import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const initAuth = async () => {
      const token = localStorage.getItem('token');
      const storedUser = authService.getCurrentUser();
      if (storedUser && active) {
        setUser(storedUser);
      }
      if (token) {
        try {
          const freshUser = await authService.getMe();
          if (active) setUser(freshUser);
        } catch (err) {
          if (err?.response?.status === 401 && active) {
            authService.logout();
            setUser(null);
          }
        }
      }
      if (active) setLoading(false);
    };

    const handleUnauthorized = () => {
      setUser(null);
    };

    window.addEventListener('campuspilot:unauthorized', handleUnauthorized);
    initAuth();

    return () => {
      active = false;
      window.removeEventListener('campuspilot:unauthorized', handleUnauthorized);
    };
  }, []);

  const login = async (email, password) => {
    const data = await authService.login(email, password);
    setUser(data.user);
    return data;
  };

  const register = async (payload) => {
    const data = await authService.register(payload);
    setUser(data.user);
    return data;
  };

  const logout = () => {
    authService.logout();
    setUser(null);
  };

  const updateProfile = async (updatedData) => {
    const updated = await authService.updateProfile(updatedData);
    setUser(updated);
    return updated;
  };

  const changePassword = async (currentPassword, newPassword) => {
    return await authService.changePassword(currentPassword, newPassword);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateProfile, changePassword }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
