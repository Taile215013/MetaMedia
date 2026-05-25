import axios from 'axios';

const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api',
  timeout: 0, // Vô hiệu hóa timeout cho các tác vụ AI lâu dài
  headers: {
    'Content-Type': 'application/json',
  },
});


// Response Interceptor for better error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // We can handle global errors here (e.g., logging, toast notifications)
    const message = error.response?.data?.detail || error.message || 'Lỗi kết nối server';
    console.error('[API Error]:', message);
    return Promise.reject(message);
  }
);

export default apiClient;
