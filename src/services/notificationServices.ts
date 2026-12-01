import axiosClient from '@/api/axios';
import type { ApiResponse } from '@/types/api';

export interface UserNotification {
  id: number;
  userId?: number;
  recipientId?: number;
  type: string;
  title: string;
  body?: string;
  actionUrl?: string | null;
  linkUrl?: string | null;
  entityType?: string | null;
  entityId?: number | null;
  referenceType?: string | null;
  referenceId?: number | null;
  readAt?: string | null;
  createdAt: string;
}

export const notificationServices = {
  list: (unread?: boolean, signal?: AbortSignal): Promise<ApiResponse<UserNotification[]>> =>
    axiosClient.get('/booking/notifications', {
      params: unread === undefined ? undefined : { unread },
      signal,
    }),

  unreadCount: (signal?: AbortSignal): Promise<ApiResponse<{ unreadCount?: number; count?: number } | number>> =>
    axiosClient.get('/booking/notifications/unread-count', { signal }),

  markRead: (id: number): Promise<ApiResponse<void>> =>
    axiosClient.post(`/booking/notifications/${id}/read`),

  markAllRead: (): Promise<ApiResponse<void>> =>
    axiosClient.post('/booking/notifications/read-all'),
};
