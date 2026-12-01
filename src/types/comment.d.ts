export interface UserResponse {
  id: number;
  username: string;
  avatar?: string;
  address: string;
  email: string;
  phone: string;
  role: Role;
  permissions: Permission[];
}

export type ReviewModerationStatus = 'PENDING' | 'APPROVED' | 'HIDDEN';

export interface ReviewResponse {
  id: number;
  tourId: number;
  user: UserResponse;
  content: string;
  rating: number;
  createdAt: string;
  moderationStatus?: ReviewModerationStatus;
}

export interface CreateCommentRequest {
  tourId: number;
  content: string;
  rating: number;
  userId?: number;
}
