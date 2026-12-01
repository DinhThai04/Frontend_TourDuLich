export type HdvStatusTone = 'success' | 'warning' | 'danger' | 'attention' | 'info' | 'neutral';

export interface HdvLabelMeta {
  label: string;
  tone: HdvStatusTone;
}

export type DeparturePhase =
  | 'SCHEDULED'
  | 'BOARDING'
  | 'IN_PROGRESS'
  | 'AWAITING_CLOSEOUT'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'INCIDENT'
  | 'OVERDUE_UNCONFIRMED';

export type AttendanceStatus =
  | 'EXPECTED'
  | 'BOARDED'
  | 'NO_SHOW'
  | 'RETURNED'
  | 'SEPARATED'
  | 'UNVERIFIED_RETURN';

export type TripReportStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REVISION_REQUESTED';

export type GuideAssignmentStatus =
  | 'ASSIGNED'
  | 'ACKNOWLEDGED'
  | 'DECLINED';

export type IncidentSeverity =
  | 'LOW'
  | 'MEDIUM'
  | 'HIGH'
  | 'CRITICAL';

export type IncidentCategory =
  | 'VEHICLE'
  | 'MEDICAL'
  | 'WEATHER'
  | 'CUSTOMER'
  | 'SAFETY'
  | 'OTHER';

export type IncidentStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';

export type GuideAvailabilityStatus = 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';

export type LicenseType = 'NOI_DIA' | 'QUOC_TE';

export type DepartureAlertIssue =
  | 'OVERDUE_UNCONFIRMED'
  | 'MISSING_GUIDE'
  | 'MISSING_VEHICLE'
  | 'OVER_CAPACITY'
  | 'MISSING_PICKUP'
  | 'NEEDS_RECONFIRMATION'
  | 'GUIDE_DECLINED'
  | 'GUIDE_UNACKNOWLEDGED'
  | 'GUIDE_LICENSE_EXPIRING'
  | 'INCIDENT_REPORTED'
  | 'REPORT_PENDING_REVIEW'
  | 'REPORT_OVERDUE';

export const PHASE_LABELS: Record<DeparturePhase, HdvLabelMeta> = {
  SCHEDULED: { label: 'Sắp khởi hành', tone: 'neutral' },
  BOARDING: { label: 'Đang đón khách', tone: 'info' },
  IN_PROGRESS: { label: 'Đang diễn ra', tone: 'success' },
  AWAITING_CLOSEOUT: { label: 'Chờ chốt', tone: 'warning' },
  COMPLETED: { label: 'Hoàn thành', tone: 'success' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
  INCIDENT: { label: 'Có sự cố', tone: 'attention' },
  OVERDUE_UNCONFIRMED: { label: 'Quá giờ chưa xác nhận xuất phát', tone: 'attention' },
};

export const ATTENDANCE_LABELS: Record<AttendanceStatus, HdvLabelMeta> = {
  EXPECTED: { label: 'Chưa điểm danh', tone: 'neutral' },
  BOARDED: { label: 'Đã lên xe', tone: 'success' },
  NO_SHOW: { label: 'Vắng mặt', tone: 'danger' },
  RETURNED: { label: 'Đã về', tone: 'success' },
  SEPARATED: { label: 'Tách đoàn', tone: 'attention' },
  UNVERIFIED_RETURN: { label: 'Chưa xác minh khi về', tone: 'warning' },
};

export const REPORT_LABELS: Record<TripReportStatus, HdvLabelMeta> = {
  DRAFT: { label: 'Bản nháp', tone: 'neutral' },
  SUBMITTED: { label: 'Chờ duyệt', tone: 'warning' },
  APPROVED: { label: 'Đã duyệt', tone: 'success' },
  REVISION_REQUESTED: { label: 'Cần chỉnh sửa', tone: 'attention' },
};

export const ASSIGNMENT_LABELS: Record<GuideAssignmentStatus, HdvLabelMeta> = {
  ASSIGNED: { label: 'Chờ nhận', tone: 'warning' },
  ACKNOWLEDGED: { label: 'Đã nhận', tone: 'success' },
  DECLINED: { label: 'Từ chối', tone: 'danger' },
};

export const INCIDENT_SEVERITY_LABELS: Record<IncidentSeverity, HdvLabelMeta> = {
  LOW: { label: 'Thấp', tone: 'neutral' },
  MEDIUM: { label: 'Trung bình', tone: 'warning' },
  HIGH: { label: 'Cao', tone: 'attention' },
  CRITICAL: { label: 'Nghiêm trọng', tone: 'danger' },
};

export const INCIDENT_CATEGORY_LABELS: Record<IncidentCategory, string> = {
  VEHICLE: 'Phương tiện / Vận hành',
  MEDICAL: 'Sức khỏe / Y tế',
  WEATHER: 'Thời tiết / Lịch trình',
  CUSTOMER: 'Hành khách',
  SAFETY: 'An toàn / An ninh',
  OTHER: 'Khác',
};

export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, HdvLabelMeta> = {
  OPEN: { label: 'Mới ghi nhận', tone: 'attention' },
  ACKNOWLEDGED: { label: 'Đã tiếp nhận', tone: 'info' },
  RESOLVED: { label: 'Đã xử lý', tone: 'success' },
};

export const GUIDE_AVAILABILITY_LABELS: Record<GuideAvailabilityStatus, HdvLabelMeta> = {
  ACTIVE: { label: 'Sẵn sàng', tone: 'success' },
  ON_LEAVE: { label: 'Đang nghỉ phép', tone: 'warning' },
  INACTIVE: { label: 'Ngưng hoạt động', tone: 'danger' },
};

export const LICENSE_TYPE_LABELS: Record<LicenseType, string> = {
  NOI_DIA: 'Thẻ nội địa',
  QUOC_TE: 'Thẻ quốc tế',
};

export const DEPARTURE_ALERT_LABELS: Record<DepartureAlertIssue, HdvLabelMeta> = {
  OVERDUE_UNCONFIRMED: { label: 'Quá giờ chưa xác nhận xuất phát', tone: 'attention' },
  MISSING_GUIDE: { label: 'Chưa phân công hướng dẫn viên', tone: 'warning' },
  MISSING_VEHICLE: { label: 'Chưa gán xe có sức chứa', tone: 'warning' },
  OVER_CAPACITY: { label: 'Số khách vượt sức chứa xe', tone: 'danger' },
  MISSING_PICKUP: { label: 'Đơn đã thanh toán chưa chọn điểm đón', tone: 'warning' },
  NEEDS_RECONFIRMATION: { label: 'Điểm đón đã thay đổi, cần xác nhận lại', tone: 'attention' },
  GUIDE_DECLINED: { label: 'Hướng dẫn viên đã từ chối nhận chuyến', tone: 'danger' },
  GUIDE_UNACKNOWLEDGED: { label: 'Hướng dẫn viên chưa xác nhận nhận chuyến', tone: 'warning' },
  GUIDE_LICENSE_EXPIRING: { label: 'Thẻ hướng dẫn viên sắp hết hạn', tone: 'warning' },
  INCIDENT_REPORTED: { label: 'Có sự cố phát sinh trên chuyến đi', tone: 'attention' },
  REPORT_PENDING_REVIEW: { label: 'Báo cáo chuyến đang chờ duyệt', tone: 'info' },
  REPORT_OVERDUE: { label: 'Quá hạn nộp báo cáo tổng kết chuyến', tone: 'attention' },
};

export const QR_ERROR_MESSAGES: Record<string, string> = {
  QR_INVALID: 'Mã QR không hợp lệ hoặc đã bị thay đổi.',
  QR_EXPIRED: 'Mã QR đã hết hiệu lực. Đề nghị khách mở lại vé điện tử.',
  QR_WRONG_DEPARTURE: 'Vé này không thuộc chuyến khởi hành hiện tại.',
  QR_LEGACY: 'Vé sử dụng mã QR cũ. Vui lòng nhập mã đơn thủ công hoặc yêu cầu khách tải lại vé mới.',
};

export const PERMISSION_VIETNAMESE_LABELS: Record<string, string> = {
  TOUR_GUIDE_OPERATE: 'Vận hành chuyến (Hướng dẫn viên)',
  GUIDES_READ: 'Xem danh sách hướng dẫn viên',
  GUIDES_MANAGE: 'Quản lý hồ sơ hướng dẫn viên',
  DEPARTURES_OPERATE: 'Điều phối và vận hành lịch khởi hành',
  TRIP_REPORTS_REVIEW: 'Duyệt báo cáo tổng kết chuyến',
};
