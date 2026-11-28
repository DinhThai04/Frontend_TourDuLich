import axiosClient from '@/api/axios';
import type { ApiResponse } from '@/types/api';
import type { GuideAvailabilityStatus, LicenseType } from '@/constants/hdvLabels';

export interface TourGuideProfile {
  id: number;
  userId?: number;
  name?: string;
  username?: string;
  email?: string;
  guideCode?: string;
  fullName?: string;
  licenseNo?: string;
  licenseType?: LicenseType;
  licenseExpiry?: string;
  languages?: string[];
  languagesJson?: string;
  specialties?: string;
  publicPhone?: string;
  avatarUrl?: string;
  emergencyContact?: string;
  availabilityStatus?: GuideAvailabilityStatus;
  accountStatus?: string;
  notes?: string;
  updatedAt?: string;
}

export interface GuideUnavailability {
  id: number;
  userId?: number;
  startAt: string;
  endAt: string;
  reason?: string;
  status?: string;
}

export interface GuideListFilters {
  query?: string;
  selectedId?: number | null;
  language?: string;
  status?: GuideAvailabilityStatus;
  freeFrom?: string;
  freeTo?: string;
}

export interface CreateGuidePayload {
  username: string;
  email: string;
  password: string;
  fullName: string;
  licenseNo?: string;
  licenseType?: LicenseType;
  licenseExpiry?: string;
  languages?: string[];
  specialties?: string;
  publicPhone?: string;
  emergencyContact?: string;
  notes?: string;
}

export interface UpdateGuidePayload {
  fullName?: string;
  licenseNo?: string;
  licenseType?: LicenseType;
  licenseExpiry?: string;
  languages?: string[];
  specialties?: string;
  publicPhone?: string;
  avatarUrl?: string;
  emergencyContact?: string;
  availabilityStatus?: GuideAvailabilityStatus;
  notes?: string;
}

export interface UpdateMyGuideProfilePayload {
  publicPhone?: string;
  avatarUrl?: string;
  languages?: string[];
}

export const guideServices = {
  list: (filters: GuideListFilters = {}, signal?: AbortSignal): Promise<ApiResponse<TourGuideProfile[]>> =>
    axiosClient.get('/auth/users/tour-guides', { params: filters, signal }),

  getById: (userId: number, signal?: AbortSignal): Promise<ApiResponse<TourGuideProfile>> =>
    axiosClient.get(`/auth/users/tour-guides/${userId}`, { signal }),

  create: (payload: CreateGuidePayload): Promise<ApiResponse<TourGuideProfile>> =>
    axiosClient.post('/auth/users/tour-guides', payload),

  update: (userId: number, payload: UpdateGuidePayload): Promise<ApiResponse<TourGuideProfile>> =>
    axiosClient.put(`/auth/users/tour-guides/${userId}`, payload),

  updateStatus: (userId: number, availabilityStatus: GuideAvailabilityStatus, reason?: string): Promise<ApiResponse<TourGuideProfile>> =>
    axiosClient.patch(`/auth/users/tour-guides/${userId}/status`, { availabilityStatus, reason }),

  getMe: (signal?: AbortSignal): Promise<ApiResponse<TourGuideProfile>> =>
    axiosClient.get('/auth/users/tour-guides/me', { signal }),

  updateMe: (payload: UpdateMyGuideProfilePayload): Promise<ApiResponse<TourGuideProfile>> =>
    axiosClient.put('/auth/users/tour-guides/me', payload),

  listMyUnavailability: (signal?: AbortSignal): Promise<ApiResponse<GuideUnavailability[]>> =>
    axiosClient.get('/auth/users/tour-guides/me/unavailability', { signal }),

  createMyUnavailability: (payload: { startAt: string; endAt: string; reason: string }): Promise<ApiResponse<GuideUnavailability>> =>
    axiosClient.post('/auth/users/tour-guides/me/unavailability', payload),

  deleteMyUnavailability: (id: number): Promise<ApiResponse<void>> =>
    axiosClient.delete(`/auth/users/tour-guides/me/unavailability/${id}`),

  listUserUnavailability: (userId: number, signal?: AbortSignal): Promise<ApiResponse<GuideUnavailability[]>> =>
    axiosClient.get(`/auth/users/tour-guides/${userId}/unavailability`, { signal }),

  createUserUnavailability: (
    userId: number,
    payload: { startAt: string; endAt: string; reason: string },
  ): Promise<ApiResponse<GuideUnavailability>> =>
    axiosClient.post(`/auth/users/tour-guides/${userId}/unavailability`, payload),

  deleteUserUnavailability: (userId: number, id: number): Promise<ApiResponse<void>> =>
    axiosClient.delete(`/auth/users/tour-guides/${userId}/unavailability/${id}`),
};
