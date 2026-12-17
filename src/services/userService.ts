import api from './api'

export const userService = {
  // Fetch all users directly from database
  async getUsers() {
    const response = await api.get('/users')
    return response.data
  },

  // Create new user in database (password default '123')
  async createUser(userData: any) {
    const payload = {
      full_name: userData.name || userData.full_name,
      email: userData.email,
      phone: userData.phone || '+252 61 555 0000',
      role: userData.role || 'Doctor',
      department: userData.department || 'Cardiology',
      avatar_url: userData.avatar_url || '',
      status: userData.status || 'Active',
      is_active: userData.status === 'Active',
      password: userData.password ? userData.password : '123'
    }
    const response = await api.post('/users', payload)
    return response.data
  },

  // Public account registration
  async registerUser(userData: any) {
    const payload = {
      full_name: userData.name || userData.full_name,
      email: userData.email,
      phone: userData.phone || '+252 61 000 0000',
      role: userData.role || 'DOCTOR',
      department: userData.department || 'General Medicine',
      password: userData.password
    }
    const response = await api.post('/auth/register', payload)
    return response.data
  },

  // Update existing user
  async updateUser(id: number | string, userData: any) {
    const payload: any = {
      full_name: userData.name || userData.full_name,
      email: userData.email,
      phone: userData.phone,
      role: userData.role,
      department: userData.department,
      avatar_url: userData.avatar_url,
      current_password: userData.current_password || userData.currentPassword || undefined,
      password: userData.password || userData.new_password || userData.newPassword || undefined
    }
    if (userData.status !== undefined) {
      payload.status = userData.status
      payload.is_active = userData.status === 'Active'
    } else if (userData.is_active !== undefined) {
      payload.is_active = Boolean(userData.is_active)
    }
    const response = await api.put(`/users/${id}`, payload)
    return response.data
  },

  // Unified Self-Service Profile Update (ONLY profile photo + password with mandatory old password)
  async updateMyProfile(data: {
    avatar_url?: string | null
    current_password?: string
    new_password?: string
  }) {
    const response = await api.put('/auth/profile', data)
    return response.data
  },

  // Delete user
  async deleteUser(id: number | string) {
    const response = await api.delete(`/users/${id}`)
    return response.data
  },

  // Clear all non-admin role users
  async clearRoleUsers() {
    const response = await api.delete('/users/clear/all-role-users')
    return response.data
  }
}

export default userService
