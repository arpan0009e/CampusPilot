import api, { extractApiError } from './api';

export const authService = {
  // Login user and fetch profile from /auth/me
  login: async (email, password) => {
    try {
      const res = await api.post('/auth/login', { email, password });
      const accessToken = res.data?.access_token;
      if (!accessToken) {
        throw new Error('Authentication token missing in server response');
      }
      localStorage.setItem('token', accessToken);
      const user = await authService.getMe();
      return { user, access_token: accessToken };
    } catch (err) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      throw extractApiError(err, 'Login failed');
    }
  },

  // Register user and sign in
  register: async ({ name, email, password, department, semester, enrollment_id }) => {
    try {
      await api.post('/auth/register', {
        name,
        email,
        password,
        department,
        semester: semester || null,
        enrollment_id: enrollment_id ? Number(enrollment_id) : null,
      });
      return await authService.login(email, password);
    } catch (err) {
      throw extractApiError(err, 'Registration failed');
    }
  },

  // Fetch authenticated user profile
  getMe: async () => {
    const res = await api.get('/auth/me');
    localStorage.setItem('user', JSON.stringify(res.data));
    return res.data;
  },

  // Logout user
  logout: () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  },

  // Get stored user safely
  getCurrentUser: () => {
    const raw = localStorage.getItem('user');
    if (!raw || raw === 'undefined') return null;
    try {
      return JSON.parse(raw);
    } catch {
      localStorage.removeItem('user');
      return null;
    }
  },

  // Update user profile
  updateProfile: async (updatedData) => {
    try {
      const res = await api.put('/auth/profile', updatedData);
      localStorage.setItem('user', JSON.stringify(res.data));
      return res.data;
    } catch (err) {
      if (!err.response) {
        const current = authService.getCurrentUser() || {};
        const updated = { ...current, ...updatedData };
        localStorage.setItem('user', JSON.stringify(updated));
        return updated;
      }
      throw extractApiError(err, 'Failed to update profile');
    }
  },

  // Change password
  changePassword: async (currentPassword, newPassword) => {
    try {
      const res = await api.put('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      return res.data;
    } catch (err) {
      throw extractApiError(err, 'Failed to update password');
    }
  },
};
