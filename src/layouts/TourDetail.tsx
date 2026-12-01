import AdditionalInfo from '@/components/TourDetail/AdditionalInfo';
import Schedule from '@/components/TourDetail/Schedule';
import TourDetailCard from '@/components/TourDetail/TourDetailCard';
import TourImages from '@/components/TourDetail/TourImage';
import { Alert, Button, Skeleton, Typography } from 'antd';
import { lazy, useEffect, useRef, useState, useCallback } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { getTourById, getTourDepartureById } from '@/services/tourServices';
import type { ITour, ITourDeparture } from '@/types/Tour';
import DeferredSection from '@/components/Share/DeferredSection';
import { departureAdultPrice, departureIdFromSearch, isBookableDeparture } from '@/utils/tourSchedule';
import { formatCurrencyVND, parseDate } from '@/utils';
import { countParty, DEFAULT_PARTY, formatParty, parseParty } from '@/utils/booking';
import '@/components/TourDetail/tourDetail.css';
const Itinerary = lazy(() => import('@/components/TourDetail/Itinerary'));
const RelatedTours = lazy(() => import('@/components/TourDetail/RelatedTours'));
const Comment = lazy(() => import('@/components/Comment/Comment'));

const { Title } = Typography;

export default function TourDetail() {
  const [dataDetailtour, setDataDetailTour] = useState<ITour | null>(null);
  const [departureResult, setDepartureResult] = useState<{ query: string; departure: ITourDeparture | null }>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const { id } = useParams<{ id: string }>();
  const { hash, key, search, state } = useLocation();
  const navigate = useNavigate();
  const setAssistantTour = useOutletContext<((tour: { id: number; title: string } | null) => void) | undefined>();
  const scheduleRef = useRef<HTMLDivElement>(null);
  const [party, setParty] = useState(() => parseParty(new URLSearchParams(search).get('party')) ?? DEFAULT_PARTY);
  const partySize = countParty(party);
  const selectedDepartureId = departureIdFromSearch(search);
  const departureQuery = `${id}:${selectedDepartureId}`;
  const departureLoading = selectedDepartureId !== null && departureResult?.query !== departureQuery;
  const selectedDeparture = selectedDepartureId !== null && !departureLoading ? departureResult?.departure ?? null : null;
  const bookable = selectedDeparture !== null && isBookableDeparture(selectedDeparture) && selectedDeparture.availableSeats >= partySize;
  const bookingLink = `/booking?departureId=${selectedDepartureId}&tourId=${id}&party=${formatParty(party)}`;

  useEffect(() => {
    if (dataDetailtour?.id !== Number(id)) return;
    if (hash === '#lich-khoi-hanh') scheduleRef.current?.scrollIntoView({ block: 'start' });
    if (['#tong-quan-tour', '#lich-trinh', '#danh-gia', '#dat-tour'].includes(hash)) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
    }
  }, [dataDetailtour, hash, id, key]);

  const scrollToSchedule = () => {
    if (scheduleRef.current) {
      scheduleRef.current.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        block: 'start'
      });
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    setDataDetailTour(null);
    setError(false);
    if (id) void getTourById(Number(id), controller.signal).then(response => {
      if (controller.signal.aborted) return;
      if (response.code !== 1000) throw new Error('Tour unavailable');
      setDataDetailTour(response.result);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [id, retry]);

  useEffect(() => {
    if (dataDetailtour && Number(dataDetailtour.id) === Number(id)) {
      setAssistantTour?.({ id: Number(dataDetailtour.id), title: dataDetailtour.tourTitle });
    }
    return () => setAssistantTour?.(null);
  }, [dataDetailtour, id, setAssistantTour]);

  useEffect(() => {
    if (!selectedDepartureId || !id) return;
    const controller = new AbortController();
    setDepartureResult(undefined);
    void getTourDepartureById(selectedDepartureId, controller.signal).then(({ code, result }) => {
      const departureAt = result?.departureDate && parseDate(result.departureDate);
      if (code !== 1000 || !result || Number(result.tourId) !== Number(id) ||
        (result.operationalStatus && result.operationalStatus !== 'OPEN') ||
        !departureAt || departureAt.getTime() <= Date.now()) throw new Error('Departure unavailable');
      if (!controller.signal.aborted) setDepartureResult({ query: departureQuery, departure: result });
    }).catch(() => {
      if (!controller.signal.aborted) setDepartureResult({ query: departureQuery, departure: null });
    });
    return () => controller.abort();
  }, [departureQuery, id, selectedDepartureId]);

  const handleSelectDeparture = useCallback((departureId: number | null) => {
    if (departureId === selectedDepartureId) return;
    const params = new URLSearchParams(search);
    if (departureId) params.set('departureId', String(departureId));
    else params.delete('departureId');
    setDepartureResult(undefined);
    navigate({ search: params.toString(), hash }, { replace: true, preventScrollReset: true, state });
  }, [hash, navigate, search, selectedDepartureId, state]);

  if (error) return <div className="max-w-3xl mx-auto !p-6"><Alert showIcon type="warning"
    message="Chưa tải được thông tin tour" description="Tour có thể không còn hoặc kết nối đang gián đoạn."
    action={<Button onClick={() => setRetry(value => value + 1)}>Thử lại</Button>} /></div>;
  if (!dataDetailtour || Number(dataDetailtour.id) !== Number(id)) {
    return <div className="max-w-5xl mx-auto !p-6"><Skeleton active paragraph={{ rows: 12 }} /></div>;
  }
  const adultPrice = departureAdultPrice(dataDetailtour, selectedDeparture);

  return (
    <div className="tour-detail-page">
      <div className="tour-detail-container">
        <nav className="tour-detail-breadcrumb" aria-label="Điều hướng tour">
          <Link to="/tours">Tour du lịch</Link><span aria-hidden="true">/</span>
          <span aria-current="page">{dataDetailtour.tourProgram}</span>
        </nav>
        <div className="tour-detail-grid">
          <div className="tour-detail-main-column">
            <div className="tour-detail-gallery-area">
              <TourImages key={dataDetailtour.id} imageIds={dataDetailtour.imageIds} />
            </div>
            <div className="tour-detail-description">
              <nav className="tour-detail-section-nav" aria-label="Nội dung tour">
                <a href="#tong-quan-tour">Tổng quan</a>
                <a href="#lich-trinh">Lịch trình</a>
                <a href="#lich-khoi-hanh">Ngày khởi hành</a>
                <a href="#danh-gia">Đánh giá</a>
              </nav>
              <section id="tong-quan-tour"><AdditionalInfo tour={dataDetailtour} /></section>
              <DeferredSection id="lich-trinh" height={240} label="lịch trình"><Itinerary tourId={dataDetailtour.id} /></DeferredSection>
            </div>
          </div>
          <aside className="tour-detail-side-column" aria-label="Đặt tour">
            <section className="tour-detail-booking" id="dat-tour" aria-labelledby="tour-detail-title">
              <div className="tour-detail-intro">
                {dataDetailtour.destinationCity?.city && <span>{dataDetailtour.destinationCity.city}</span>}
                <h1 id="tour-detail-title">{dataDetailtour.tourTitle}</h1>
              </div>
              <TourDetailCard
                tourData={dataDetailtour}
                selectedDeparture={selectedDeparture}
                departureLoading={departureLoading}
                party={party}
                onPartyChange={setParty}
                onSelectDeparture={scrollToSchedule}
                onBook={() => navigate(bookingLink)}
              />
            </section>
            <div className="tour-detail-schedule" id="lich-khoi-hanh" ref={scheduleRef}>
              <h2>Chọn lịch khởi hành</h2>
              <Schedule
                key={dataDetailtour.id}
                tourData={dataDetailtour}
                selectedDepartureId={selectedDepartureId}
                selectedDeparture={selectedDeparture}
                departureLoading={departureLoading}
                partySize={partySize}
                onSelectDepartureId={handleSelectDeparture}
              />
              {selectedDeparture && <a className="tour-detail-back-to-booking" href="#dat-tour">Xem giá và đặt tour</a>}
            </div>
          </aside>
        </div>
        <section className="mt-8">
          <DeferredSection id="danh-gia" height={400} label="đánh giá tour"><Comment /></DeferredSection>
        </section>
        <Title
          id="tour-tuong-tu"
          className="scroll-mt-24"
          level={3}
          style={{
            marginTop: 48,
            marginBottom: 24,
            fontWeight: 700,
            textAlign: 'center',
            color: '#153a35',
          }}
        >
          Những hành trình khác
        </Title>

        <DeferredSection height={260} label="tour tương tự">
          <RelatedTours tourId={dataDetailtour.id} destination={dataDetailtour.destinationCity?.city} />
        </DeferredSection>
      </div>
      <div className="tour-detail-mobile-bar">
        <div>
          <small>{selectedDeparture ? 'Giá người lớn' : 'Giá từ / khách'}</small>
          <strong>{adultPrice == null ? 'Đang cập nhật' : formatCurrencyVND(adultPrice)}</strong>
        </div>
        <Button type="primary" onClick={bookable ? () => navigate(bookingLink) : scrollToSchedule}>
          {bookable ? 'Đặt ngay' : selectedDeparture ? 'Xem ngày còn chỗ' : 'Xem lịch khởi hành'}
        </Button>
      </div>
    </div>
  );
}
