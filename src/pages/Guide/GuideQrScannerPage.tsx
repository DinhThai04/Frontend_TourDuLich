import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, Card, Checkbox, Empty, Input, Space, Tag, Typography, message } from 'antd';
import { ArrowLeftOutlined, CameraOutlined, CheckOutlined, QrcodeOutlined } from '@ant-design/icons';
import { AdminStatus } from '@/components/Admin/Shared/AdminStatus';
import { ATTENDANCE_LABELS, QR_ERROR_MESSAGES } from '@/constants/hdvLabels';
import { departureManifest, type QrResolveResult } from '@/services/departureManifest';
import { errorMessage } from '@/utils/errors';

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

export default function GuideQrScannerPage() {
  const { departureId: rawId } = useParams();
  const departureId = Number(rawId);
  const navigate = useNavigate();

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
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(`/van-hanh-chuyen/chuyen/${departureId}?tab=diem-danh`)}>
          Quay lại điểm danh
        </Button>
        <Typography.Text type="secondary">Lịch khởi hành #{departureId}</Typography.Text>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <Card title={<Space><QrcodeOutlined />Quét mã QR vé điện tử</Space>}>
          <div className="space-y-4">
            <Space wrap>
              {!cameraActive ? (
                <Button type="primary" icon={<CameraOutlined />} onClick={() => void startCamera()}>
                  Bật camera quét QR
                </Button>
              ) : (
                <Button onClick={stopCamera}>Tắt camera</Button>
              )}
            </Space>

            {cameraError && <Alert showIcon type="warning" message={cameraError} />}

            {cameraActive && (
              <div className="overflow-hidden rounded-xl border border-[#DDE9E6] bg-black">
                <video ref={videoRef} playsInline muted className="max-h-72 w-full object-cover" />
              </div>
            )}

            <div className="rounded-xl border border-[#DDE9E6] bg-[#F8FAFA] p-4">
              <Typography.Text strong className="mb-2 block">
                Nhập mã QR thủ công (dự phòng khi không dùng camera)
              </Typography.Text>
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
        </Card>

        <Card title={resolved ? `Đơn đặt chỗ #${resolved.bookingId}` : 'Danh sách hành khách theo vé'}>
          {!resolved ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Quét hoặc nhập mã QR để xem danh sách hành khách cần xác nhận lên xe."
            />
          ) : (
            <div className="space-y-3">
              {(resolved.contactName || resolved.contactPhone) && (
                <Typography.Text type="secondary" className="block">
                  Người liên hệ: {[resolved.contactName, resolved.contactPhone].filter(Boolean).join(' · ')}
                </Typography.Text>
              )}
              {resolved.pickupName && (
                <Typography.Text type="secondary" className="block">
                  Điểm đón: {resolved.pickupName}
                </Typography.Text>
              )}

              <Checkbox.Group
                className="flex flex-col gap-2"
                value={selectedIds}
                onChange={values => setSelectedIds(values as number[])}
              >
                {resolved.passengers.map(passenger => {
                  const meta = ATTENDANCE_LABELS[passenger.status];
                  return (
                    <div key={passenger.customerId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#DDE9E6] px-3 py-2">
                      <Checkbox value={passenger.customerId}>
                        <strong>{passenger.name}</strong>
                      </Checkbox>
                      <Space wrap>
                        <Tag>#{passenger.bookingId}</Tag>
                        <AdminStatus tone={meta.tone}>{meta.label}</AdminStatus>
                      </Space>
                    </div>
                  );
                })}
              </Checkbox.Group>

              <div className="flex justify-end gap-2 pt-2">
                <Button onClick={() => setResolved(null)}>Hủy</Button>
                <Button
                  type="primary"
                  icon={<CheckOutlined />}
                  loading={submitting}
                  disabled={!selectedIds.length}
                  onClick={() => void handleBatchCheckIn()}
                >
                  Xác nhận lên xe ({selectedIds.length})
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
