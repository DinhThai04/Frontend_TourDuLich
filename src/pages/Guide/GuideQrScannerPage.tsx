import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Button, Checkbox, Empty, Input, Space, message } from 'antd';
import { ArrowLeft, Camera, CameraOff, Check, MapPin, QrCode, Users } from 'lucide-react';
import { GuideStatusPill } from '@/components/Guide/GuideStatusPill';
import { ATTENDANCE_LABELS, QR_ERROR_MESSAGES } from '@/constants/hdvLabels';
import { departureManifest, type QrResolveResult } from '@/services/departureManifest';
import { errorMessage } from '@/utils/errors';

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

export default function GuideQrScannerPage() {
  const { departureId: rawId } = useParams();
  const departureId = Number(rawId);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualToken, setManualToken] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState('');
  const [resolved, setResolved] = useState<QrResolveResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [method, setMethod] = useState<'QR' | 'MANUAL'>('MANUAL');
  const [submitting, setSubmitting] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const resolveToken = useCallback(async (rawToken: string, sourceMethod: 'QR' | 'MANUAL') => {
    const token = rawToken.trim();
    if (!token || !Number.isFinite(departureId) || departureId <= 0) return;
    setResolving(true);
    setResolveError('');
    try {
      const response = await departureManifest.qrResolve(departureId, token);
      if (response.code !== 1000 || !response.result) {
        const msgKey = response.message ?? '';
        throw new Error(QR_ERROR_MESSAGES[msgKey] || response.message || 'Không thể xác thực mã QR.');
      }
      setResolved(response.result);
      setMethod(sourceMethod);
      const pendingIds = response.result.passengers
        .filter(p => p.status === 'EXPECTED')
        .map(p => p.customerId);
      setSelectedIds(pendingIds.length ? pendingIds : response.result.passengers.map(p => p.customerId));
      stopCamera();
    } catch (failure) {
      const apiErr = failure as { response?: { data?: { message?: string; code?: string } } };
      const errCode = apiErr?.response?.data?.message || apiErr?.response?.data?.code || '';
      setResolveError(QR_ERROR_MESSAGES[errCode] || errorMessage(failure, 'Không thể xác thực mã QR.'));
      setResolved(null);
    } finally {
      setResolving(false);
    }
  }, [departureId, stopCamera]);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Trình duyệt không hỗ trợ truy cập camera. Vui lòng nhập mã QR thủ công bên dưới.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const DetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
      if (!DetectorCtor) {
        setCameraError('Thiết bị không hỗ trợ tự nhận diện mã QR trên trình duyệt. Vui lòng dùng ô nhập mã thủ công.');
        return;
      }
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const scanLoop = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const rawValue = codes.find(c => c.rawValue)?.rawValue;
          if (rawValue) {
            setManualToken(rawValue);
            await resolveToken(rawValue, 'QR');
            return;
          }
        } catch {
          // Tiếp tục khung hình tiếp theo
        }
        if (streamRef.current) {
          window.requestAnimationFrame(() => void scanLoop());
        }
      };
      window.requestAnimationFrame(() => void scanLoop());
    } catch {
      setCameraError('Không thể mở camera. Vui lòng cấp quyền camera hoặc nhập mã thủ công.');
      stopCamera();
    }
  };

  const handleBatchCheckIn = async () => {
    if (!resolved || !selectedIds.length) return;
    setSubmitting(true);
    try {
      const response = await departureManifest.batchMark(departureId, {
        bookingId: resolved.bookingId,
        customerIds: selectedIds,
        status: 'BOARDED',
        method,
      });
      if (response.code !== 1000) throw new Error(response.message || 'Chưa lưu điểm danh.');
      message.success(`Đã xác nhận lên xe cho ${selectedIds.length} hành khách.`);
      setResolved(null);
      setManualToken('');
      setSelectedIds([]);
    } catch (failure) {
      message.error(errorMessage(failure, 'Chưa lưu điểm danh.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link
            to={`/van-hanh-chuyen/chuyen/${departureId}?tab=diem-danh`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#167D70] no-underline hover:underline"
          >
            <ArrowLeft size={13} aria-hidden="true" />
            Quay lại điểm danh chuyến #{departureId}
          </Link>
          <h1 className="m-0 mt-0.5 text-xl font-bold text-[#103D36] lg:text-2xl">
            Quét mã QR điểm danh nhanh
          </h1>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        {/* Left: Scanner Frame + Manual Fallback */}
        <div className="gc-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-[#103D36]">
              <QrCode size={18} className="text-[#167D70]" aria-hidden="true" />
              <span>Quét vé điện tử SGU Tour</span>
            </div>
            {!cameraActive ? (
              <Button type="primary" size="small" icon={<Camera size={14} />} onClick={() => void startCamera()}>
                Bật camera
              </Button>
            ) : (
              <Button size="small" icon={<CameraOff size={14} />} onClick={stopCamera}>
                Tắt camera
              </Button>
            )}
          </div>

          <div className="gc-qr-frame">
            <span className="gc-qr-corner tl" aria-hidden="true" />
            <span className="gc-qr-corner tr" aria-hidden="true" />
            <span className="gc-qr-corner bl" aria-hidden="true" />
            <span className="gc-qr-corner br" aria-hidden="true" />
            {cameraActive ? (
              <video ref={videoRef} playsInline muted className="max-h-72 w-full object-cover" />
            ) : (
              <div className="px-6 py-10 text-center text-[#E7F5F1]">
                <QrCode size={40} className="mx-auto text-[#60C9B4]" aria-hidden="true" />
                <div className="mt-3 text-sm font-semibold">Camera đang tắt</div>
                <div className="mt-1 text-xs text-[#C3E3DA]">
                  Nhấn &ldquo;Bật camera&rdquo; để quét mã QR trên vé khách hoặc nhập mã thủ công bên dưới.
                </div>
              </div>
            )}
          </div>

          {cameraError && <Alert showIcon type="warning" message={cameraError} />}

          <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] p-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#526477]">
              Nhập mã QR thủ công (dự phòng)
            </div>
            <Space.Compact className="w-full">
              <Input
                placeholder="Dán chuỗi mã QR (SGU1....)"
                value={manualToken}
                onChange={event => setManualToken(event.target.value)}
                onPressEnter={() => void resolveToken(manualToken, 'MANUAL')}
              />
              <Button
                type="primary"
                loading={resolving}
                disabled={!manualToken.trim()}
                onClick={() => void resolveToken(manualToken, 'MANUAL')}
              >
                Kiểm tra vé
              </Button>
            </Space.Compact>
          </div>

          {resolveError && <Alert showIcon type="error" message={resolveError} />}
        </div>

        {/* Right: Resolved Booking & Batch Check-In */}
        <div className="gc-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-[#103D36]">
              <Users size={18} className="text-[#167D70]" aria-hidden="true" />
              <span>{resolved ? `Đơn đặt chỗ #${resolved.bookingId}` : 'Danh sách hành khách theo vé'}</span>
            </div>
            {resolved && (
              <GuideStatusPill tone="info">{resolved.passengers.length} hành khách</GuideStatusPill>
            )}
          </div>

          {!resolved ? (
            <div className="py-10">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Quét hoặc nhập mã QR để xem danh sách hành khách cần xác nhận lên xe."
              />
            </div>
          ) : (
            <div className="space-y-4">
              {(resolved.contactName || resolved.contactPhone || resolved.pickupName) && (
                <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] p-3.5 text-xs text-[#526477] space-y-1">
                  {(resolved.contactName || resolved.contactPhone) && (
                    <div>
                      Người liên hệ:{' '}
                      <strong className="text-[#172B36]">
                        {[resolved.contactName, resolved.contactPhone].filter(Boolean).join(' · ')}
                      </strong>
                    </div>
                  )}
                  {resolved.pickupName && (
                    <div className="flex items-center gap-1.5">
                      <MapPin size={13} className="text-[#167D70]" aria-hidden="true" />
                      <span>Điểm đón: {resolved.pickupName}</span>
                    </div>
                  )}
                </div>
              )}

              <Checkbox.Group
                className="flex flex-col gap-2"
                value={selectedIds}
                onChange={values => setSelectedIds(values as number[])}
              >
                {resolved.passengers.map(passenger => {
                  const meta = ATTENDANCE_LABELS[passenger.status];
                  return (
                    <div
                      key={passenger.customerId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2EAE7] bg-white px-3.5 py-2.5"
                    >
                      <Checkbox value={passenger.customerId}>
                        <span className="font-semibold text-[#172B36]">{passenger.name}</span>
                      </Checkbox>
                      <GuideStatusPill tone={meta.tone}>{meta.label}</GuideStatusPill>
                    </div>
                  );
                })}
              </Checkbox.Group>

              <div className="flex justify-end gap-2 border-t border-[#E2EAE7] pt-3">
                <Button onClick={() => setResolved(null)}>Hủy</Button>
                <Button
                  type="primary"
                  icon={<Check size={15} />}
                  loading={submitting}
                  disabled={!selectedIds.length}
                  onClick={() => void handleBatchCheckIn()}
                >
                  Xác nhận lên xe ({selectedIds.length})
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
