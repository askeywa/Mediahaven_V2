/**
 * Health check service to test API connectivity
 */
import axios from 'axios';
import { API_URL } from '../../config/api';

export interface HealthCheckResult {
  success: boolean;
  reachable: boolean;
  message: string;
  details?: any;
}

/**
 * Test if API is reachable
 */
export const checkAPIHealth = async (): Promise<HealthCheckResult> => {
  try {
    const response = await axios.get(`${API_URL}/health`, {
      timeout: 5000, // 5 second timeout
    });

    return {
      success: true,
      reachable: true,
      message: 'API is reachable and responding',
      details: response.data,
    };
  } catch (error: any) {
    if (error.code === 'ECONNABORTED') {
      return {
        success: false,
        reachable: false,
        message: 'Request timed out. API may be unreachable or slow.',
      };
    }

    if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
      return {
        success: false,
        reachable: false,
        message: `Cannot reach API at ${API_URL}. Check if backend is running and Cloudflare Tunnel is active.`,
      };
    }

    if (!error.response) {
      return {
        success: false,
        reachable: false,
        message: 'Network error. Please check:\n1. Backend server is running\n2. Cloudflare Tunnel is active (for production)\n3. Network connection',
      };
    }

    // Got a response, so API is reachable but returned an error
    return {
      success: false,
      reachable: true,
      message: `API responded with error: ${error.response.status} ${error.response.statusText}`,
      details: error.response.data,
    };
  }
};

