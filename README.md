# SGU Tour — Frontend

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Ant Design](https://img.shields.io/badge/Ant%20Design-5-0170FE?logo=antdesign&logoColor=white)](https://ant.design/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

**SGU Tour Frontend** là ứng dụng web đơn trang (SPA) cho hệ thống đặt tour và điều hành du lịch SGU Tour, kết nối trực tiếp tới [SGU Tour Backend](https://github.com/DinhThai04/Backend_TourDuLich) qua API Gateway và Socket.IO.

---

## Phân hệ người dùng

- **Cổng Khách hàng (`/`, `/tours`, `/booking`, `/profile`):** Tìm kiếm & lọc tour theo điểm đến/ngân sách/ngày đi, chọn điểm đón, nhập địa chỉ hành chính Việt Nam phân cấp, đặt chỗ & thanh toán VNPay, quản lý lịch sử đơn, vé điện tử QR, yêu cầu dời lịch và trò chuyện với Trợ lý AI.
- **Cổng Hướng dẫn viên — Guide Companion (`/van-hanh-chuyen`, alias `/guide`):** Theo dõi lịch dẫn đoàn, xác nhận/từ chối phân công, điểm danh hành khách (thủ công & quét QR), xác nhận khởi hành, cập nhật tiến độ lịch trình, báo cáo sự cố, nộp báo cáo sau chuyến và quản lý lịch bận.
- **Cổng Điều hành viên (`/admin/operations`, `/admin/guides`):** Giám sát cảnh báo khởi hành, phân công xe & HDV, kiểm soát xung đột lịch/nghỉ phép, duyệt báo cáo chuyến và xuất danh sách đoàn CSV.
- **Cổng Quản trị viên (`/admin/*`):** Quản lý toàn diện tour, lịch trình, lịch khởi hành, bảng giá, đơn đặt chỗ, hóa đơn, đối soát thanh toán, kiểm duyệt đánh giá, tài khoản/RBAC và nhật ký quản trị (`/admin/audit`).

---

## Công nghệ sử dụng

| Nhóm | Công nghệ | Vai trò |
|---|---|---|
| **Core UI** | React 19, TypeScript 5.8, Vite 7 | Xây dựng giao diện, kiểm tra kiểu tĩnh và tối ưu bundle |
| **UI & Styling** | Ant Design 5, Tailwind CSS 4, Lucide React | Hệ thống component, bảng/form quản trị và responsive layout |
| **Routing & State** | React Router 7, Redux Toolkit 2 | Điều hướng theo vai trò (`PermissionGate`) và quản lý trạng thái |
| **Networking & Auth** | Axios 1, Google OAuth, Socket.IO Client 4 | Gọi API với `withCredentials: true`, **HttpOnly Refresh Cookie** (không lưu refresh token trong `localStorage`), cập nhật realtime |
| **Quality & Deploy** | ESLint 9, Node Test Runner, Docker + Nginx | Lint, kiểm thử tự động và đóng gói static build qua Nginx reverse proxy |

---

## Khởi chạy nhanh

### Cách 1: Chạy cùng toàn bộ hệ thống (Docker Compose)

Thực hiện theo hướng dẫn tại [Backend_TourDuLich — Khởi chạy nhanh](https://github.com/DinhThai04/Backend_TourDuLich#khởi-chạy-nhanh). Nginx sẽ phục vụ ứng dụng tại `http://localhost` và tự proxy `/api` cùng `/socket.io` tới backend trên cùng origin.

### Cách 2: Chạy phát triển cục bộ (Vite Dev Server)

Yêu cầu **Node.js 20+** và API Gateway đang chạy tại `http://localhost:8888`:

```bash
cd Frontend_TourDuLich
npm ci
npm run dev
```

Truy cập ứng dụng tại **`http://localhost:5173`**.

---

## Cấu hình biến môi trường

Ứng dụng có sẵn giá trị mặc định cho môi trường phát triển cục bộ. Khi cần tùy chỉnh, sao chép `.env.example` thành `.env`:

| Biến | Mặc định | Mô tả |
|---|---|---|
| `VITE_API_URL` | `/api/v1` | Đường dẫn gốc API (Vite dev server proxy `/api` tới `:8888`) |
| `VITE_PAGE_SIZE` | `10` | Số lượng mục mặc định trên mỗi trang danh sách |
| `VITE_GOOGLE_CLIENT_ID` | *(trống)* | Google OAuth Client ID (phải khớp với cấu hình `auth_service`) |
| `VITE_SOCKET_URL` | *(cùng origin)* | URL kết nối Socket.IO khi triển khai tách domain |
| `VITE_VNPAY_ALLOWED_HOSTS` | `sandbox.vnpayment.vn,pay.vnpayment.vn` | Danh sách host VNPay được phép chuyển hướng thanh toán |

> **Lưu ý:** Biến `VITE_*` được nhúng vào mã nguồn phía trình duyệt tại thời điểm build (`npm run build` / `docker build`); không lưu khóa bí mật trong các biến này.

---

## Kiểm thử, Build & CI

```bash
# Kiểm tra quy tắc mã nguồn (ESLint)
npm run lint

# Chạy toàn bộ bộ unit/contract tests
npm test

# Kiểm tra TypeScript và tạo bản build production (dist/)
npm run build

# Xem trước bản build cục bộ tại http://localhost:4173
npm run preview
```

Workflow [frontend-ci.yml](.github/workflows/frontend-ci.yml) tự động chạy `npm ci` → `npm run lint` → `npm run build` → `npm test` trên Node.js 20 cho mọi push và pull request.

---

## Cấu trúc mã nguồn

```text
src/
├── api/          # Cấu hình Axios (HttpOnly cookie refresh lock) & Socket.IO
├── assets/       # Hình ảnh, logo và tài nguyên tĩnh
├── components/   # Component theo tính năng (Admin, Profile, TourDetail, AI, ...)
├── config/       # Theme, quyền truy cập (RBAC) và hằng số cấu hình
├── constants/    # Nhãn hiển thị chuẩn hóa (HDV, trạng thái, danh mục)
├── layouts/      # Bố cục trang chính
├── pages/        # Trang Khách hàng, Hướng dẫn viên (Guide) và Quản trị (Admin)
├── routes/       # Định tuyến, PermissionGate và alias điều hướng
├── services/     # Tầng gọi API tách theo từng domain nghiệp vụ
├── store/        # Redux Toolkit store và slices
├── types/        # Định nghĩa TypeScript interfaces & DTOs
└── utils/        # Tiện ích định dạng, phân trang và địa chỉ Việt Nam
```

---

## Tài liệu liên quan

- **Backend & Kiến trúc hệ thống:** [Backend_TourDuLich](https://github.com/DinhThai04/Backend_TourDuLich)
- **Cơ sở dữ liệu, ERD & Import 1 bước:** [data_seed/DATABASE.md](https://github.com/DinhThai04/Backend_TourDuLich/blob/feature/5-services-and-hdv/data_seed/DATABASE.md)
- **Module Hướng dẫn viên & Điều hành:** [docs/HDV-OPERATIONS.md](https://github.com/DinhThai04/Backend_TourDuLich/blob/feature/5-services-and-hdv/docs/HDV-OPERATIONS.md)
