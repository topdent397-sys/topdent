import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

export const API_URL = process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl || 'https://topdent-production-654a.up.railway.app/api';
const api = axios.create({ baseURL: API_URL, timeout: 20000, headers: { 'Content-Type': 'application/json' } });
const sessionListeners = new Set();
export const onSessionExpired = (listener) => { sessionListeners.add(listener); return () => sessionListeners.delete(listener); };
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use((response) => response.data, async (error) => {
  if (error.response?.status === 401) {
    await AsyncStorage.multiRemove(['token', 'user']);
    sessionListeners.forEach((listener) => listener());
  }
  return Promise.reject(error.response?.data || error);
});
export const errorText = (error, fallback = 'حدث خطأ غير متوقع') => {
  const details = Array.isArray(error?.details) ? error.details.map((d) => d.message).filter(Boolean).join('\n') : '';
  return details || error?.error || (error?.code === 'ECONNABORTED' ? 'انتهت مهلة الاتصال. تحقق من الإنترنت وأعد المحاولة.' : error?.message) || fallback;
};
export default api;
