import api from '../config/api';
import { DashboardStats } from '../types';

export const dashboardService = {
  getStats: async (): Promise<{ success: boolean; data: DashboardStats }> => {
    // We'll need to create this endpoint in the backend
    // For now, we'll calculate from existing endpoints
    const [mediaRes, usersRes] = await Promise.all([
      api.get('/media?limit=1'),
      api.get('/admin/users?limit=1'), // We'll need to create this endpoint
    ]);

    // Calculate stats from responses
    const stats: DashboardStats = {
      totalMedia: mediaRes.data.data?.pagination?.total || 0,
      totalUsers: usersRes.data.data?.pagination?.total || 0,
      totalViews: 0, // Will need aggregation endpoint
      totalLikes: 0, // Will need aggregation endpoint
    };

    return { success: true, data: stats };
  },
};

