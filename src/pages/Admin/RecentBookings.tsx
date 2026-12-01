import { Alert, Card, Empty, Skeleton, Tooltip } from 'antd';
import { Link } from 'react-router-dom';
import axiosClient from '@/api/axios';
import { AdminStatus } from '@/components/Admin/Shared/AdminStatus';
import { useHasPermission } from '@/config/useHasPermission';
import { ALL_PERMISSIONS as P } from '@/config/permissions';
import { useApiQuery } from '@/hooks';
import { getTourById, getTourDepartureById } from '@/services/tourServices';
import { getUserDisplayNames } from '@/services/userServices';
import type { ApiResponse } from '@/types/api';
import type { ITourDeparture } from '@/types/Tour';
import { formatDate, formatCurrencyVND } from '@/utils';

type Booking = {
  id: number;
  accountId: number;
  departureId?: number;
  status?: string;
  reservationStatus?: string;
  invoiceStatus?: string;
  totalAmount?: number | null;
  passengerCount?: number;
  adultCount?: number;
  childCount?: number;
  toddlerCount?: number;
  infantCount?: number;
};

function estimateFare(row: Booking, price?: ITourDeparture['tourPrice']) {
  if (row.totalAmount != null || !price || !row.passengerCount) return undefined;
  const groups = [
    [row.adultCount, price.adultPrice],
    [row.childCount, price.childPrice],
    [row.toddlerCount, price.toddlerPrice],
    [row.infantCount, price.infantPrice],
  ] as const;
  if (groups.reduce((count, [seats]) => count + Number(seats || 0), 0) !== Number(row.passengerCount)) return undefined;
  let amount = 0;
  for (const [seats, fare] of groups) {
    if (!seats) continue;
    if (fare == null || !Number.isFinite(Number(fare)) || Number(fare) < 0) return undefined;
    amount += Number(seats) * Number(fare);
  }
  return amount;
}

function statusFor(row: Booking) {
  if (['CANCELLED', 'UNCONFIRMED'].includes(row.status ?? '') || row.reservationStatus === 'CANCELLED') return { tone: 'danger', text: 'Đã hủy' } as const;
  if (row.status === 'EXPIRED' || row.reservationStatus === 'EXPIRED') return { tone: 'warning', text: 'Hết hạn' } as const;
  if (row.invoiceStatus === 'REFUNDED') return { tone: 'neutral', text: 'Đã hoàn tiền' } as const;
  if (row.reservationStatus === 'PAID' || row.invoiceStatus === 'PAID') return { tone: 'success', text: 'Đã thanh toán' } as const;
  if (row.status === 'CONFIRMED') return { tone: 'info', text: 'Đã xác nhận' } as const;
  return { tone: 'warning', text: 'Chờ thanh toán' } as const;
}

export default function RecentBookings() {
  const canRead = useHasPermission(P.BOOKINGS.GET_DETAIL);
  const { data, loading, error } = useApiQuery(async () => {
    const response: ApiResponse<Booking[]> = await axiosClient.get('/operations/recent-bookings');
    if (response.code !== 1000 || !response.result) throw new Error(response.message || 'Chưa tải được đơn gần đây.');
    const rows = response.result;
    const departureIds = [...new Set(rows.flatMap(row => row.departureId ? [row.departureId] : []))];
    const departures = new Map<number, ITourDeparture>();
    const [names] = await Promise.all([
      getUserDisplayNames(rows.map(row => row.accountId)).catch(() => ({} as Record<string, string>)),
      Promise.allSettled(departureIds.map(async id => {
        const result = await getTourDepartureById(id);
        if (result.code === 1000 && result.result) departures.set(id, result.result);
      })),
    ]);
    const tourIds = [...new Set([...departures.values()].map(departure => Number(departure.tourId)))];
    const titles = new Map<number, string>();
    await Promise.allSettled(tourIds.map(async id => {
      const result = await getTourById(id);
      if (result.code === 1000 && result.result) titles.set(id, result.result.tourTitle);
    }));
    return rows.map(row => {
      const departure = row.departureId ? departures.get(row.departureId) : undefined;
      return {
        ...row, customer: names[String(row.accountId)] || `Tài khoản #${row.accountId}`,
        tour: titles.get(Number(departure?.tourId)) || departure?.tourCode || (row.departureId ? `Lịch #${row.departureId}` : '—'),
        departureDate: departure?.departureDate,
        estimatedAmount: estimateFare(row, departure?.tourPrice),
      };
    });
  });

  return <Card size="small" title="Đơn đặt gần đây" className="admin-recent-bookings"
    extra={<Link to="/admin/managerBooking">Xem tất cả →</Link>}>
    {error ? <Alert type="warning" showIcon message={error} /> : loading || !data ? <Skeleton active paragraph={{ rows: 2 }} />
      : data.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đơn đặt chỗ" /> :
        <div className="admin-recent-table-wrap"><table>
          <thead><tr>{['Mã đơn', 'Khách hàng', 'Tour', 'Ngày đi', 'Số tiền', 'Trạng thái'].map(label =>
            <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{data.map(row => {
            const status = statusFor(row);
            return <tr key={row.id}>
              <th scope="row">{canRead ? <Link to={`/admin/managerBooking?bookingId=${row.id}&detail=1`}>#{row.id}</Link> : <>#{row.id}</>}</th>
              <td>{row.customer}</td><td><span className="line-clamp-1" title={row.tour}>{row.tour}</span></td>
              <td>{row.departureDate ? formatDate(row.departureDate) : '—'}</td>
              <td>{row.totalAmount != null ? formatCurrencyVND(row.totalAmount)
                : row.estimatedAmount != null ? <Tooltip title="Tính theo giá vé hiện tại và nhóm tuổi. Khoản này chưa có giá chốt hoặc hóa đơn.">
                  <span>{formatCurrencyVND(row.estimatedAmount)}<small className="admin-recent-estimate">Ước tính</small></span>
                </Tooltip> : '—'}</td>
              <td><AdminStatus tone={status.tone}>{status.text}</AdminStatus></td>
            </tr>;
          })}</tbody>
        </table></div>}
  </Card>;
}
