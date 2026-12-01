import { Card, Empty } from 'antd';
import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHasPermission } from '@/config/useHasPermission';
import { ALL_PERMISSIONS as P } from '@/config/permissions';
import { useApiQuery } from '@/hooks';
import { getTourById } from '@/services/tourServices';

export type BookedTour = { id: number; title: string; bookingCount: number };

export default function TopBookedTours({ tours }: { tours: BookedTour[] }) {
  const canOpenTour = useHasPermission(P.TOURS.GET_LIST);
  const key = tours.map(tour => tour.id).join(',');
  const { data: images } = useApiQuery(async () => {
    const results = await Promise.allSettled(tours.map(async tour => {
      const response = await getTourById(tour.id);
      return [tour.id, response.code === 1000 ? response.result?.imageIds?.[0] : undefined] as const;
    }));
    return new Map(results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []));
  }, { deps: [key], enabled: tours.length > 0 });
  const max = tours[0]?.bookingCount || 1;
  return <Card size="small" title="Tour bán chạy" className="admin-top-tours">
    {tours.length ? <ol>{tours.map(tour => {
      const image = images?.get(tour.id);
      return <li key={tour.id}>
        <div className="admin-top-tour-image">
          <Compass size={18} aria-hidden="true" />
          {image && <img src={image} loading="lazy" alt="" onError={event => { event.currentTarget.hidden = true; }} />}
        </div>
        <div className="admin-top-tour-body">
          <div className="admin-top-tour-label">
            {canOpenTour ? <Link title={tour.title} to={`/admin/tours/${tour.id}`}>{tour.title}</Link> : <strong title={tour.title}>{tour.title}</strong>}
            <span>{tour.bookingCount} đơn</span>
          </div>
          <meter min={0} max={max} value={tour.bookingCount} aria-label={`${tour.bookingCount} đơn đã thanh toán`} />
        </div>
      </li>;
    })}</ol> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đơn đã thanh toán trong kỳ" />}
  </Card>;
}
