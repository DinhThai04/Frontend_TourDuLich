import { useState } from 'react';
import { Alert, Button, Empty, Form, Input, Select, Spin, message } from 'antd';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  FileText,
  Send,
} from 'lucide-react';
import { GuideStatusPill } from './GuideStatusPill';
import { formatAdminDatetime } from '@/components/Admin/Shared/adminDate';
import { REPORT_LABELS, type HdvStatusTone } from '@/constants/hdvLabels';
import { useApiQuery } from '@/hooks';
import {
  departureManifest,
  type Checkpoint,
  type Manifest,
  type Progress,
  type TripReport,
} from '@/services/departureManifest';
import { errorMessage } from '@/utils/errors';

const PROGRESS_META: Record<Progress, { label: string; tone: HdvStatusTone }> = {
  NOT_STARTED: { label: 'Chưa bắt đầu', tone: 'neutral' },
  IN_PROGRESS: { label: 'Đang thực hiện', tone: 'info' },
  COMPLETED: { label: 'Đã hoàn thành', tone: 'success' },
  DELAYED: { label: 'Trễ lịch', tone: 'warning' },
  SKIPPED: { label: 'Bỏ chặng', tone: 'neutral' },
};

export function GuideItineraryTimeline({
  departureId,
  editable,
}: {
  departureId: number;
  editable: boolean;
}) {
  const [openId, setOpenId] = useState<number | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [saveError, setSaveError] = useState('');

  const itinerary = useApiQuery(async () => {
    const response = await departureManifest.checkpoints(departureId);
    if (response.code !== 1000) throw new Error(response.message || 'Chưa tải được lịch trình.');
    return response.result ?? [];
  }, { deps: [departureId] });

  const checkpoints = itinerary.data ?? [];
  const completedCount = checkpoints.filter(c => c.status === 'COMPLETED').length;

  const handleSave = async (row: Checkpoint, values: { status: Progress; note?: string }) => {
    setSavingId(row.id);
    setSaveError('');
    try {
      const response = await departureManifest.progress(
        departureId,
        row.id,
        values.status,
        (values.note ?? '').trim(),
      );
      if (response.code !== 1000) throw new Error(response.message || 'Chưa lưu được tiến độ chặng.');
      message.success(`Đã cập nhật tiến độ Ngày ${row.day}.`);
      setOpenId(null);
      await itinerary.refresh();
    } catch (failure) {
      setSaveError(errorMessage(failure, 'Chưa lưu được tiến độ chặng.'));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] px-4 py-3">
        <div>
          <div className="text-sm font-semibold text-[#103D36]">Tiến độ lịch trình theo chặng</div>
          <div className="text-xs text-[#526477]">
            {editable
              ? 'Nhấn vào từng chặng để mở khung cập nhật (chỉ mở một chặng tại một thời điểm).'
              : 'Lịch trình đang ở chế độ chỉ xem.'}
          </div>
        </div>
        <span className="gc-num rounded-full bg-[#E7F5F1] px-3 py-1 text-xs font-semibold text-[#104E49]">
          {completedCount}/{checkpoints.length} chặng hoàn thành
        </span>
      </div>

      {(itinerary.error || saveError) && (
        <Alert showIcon type="error" message={itinerary.error || saveError} />
      )}

      {itinerary.loading && !checkpoints.length ? (
        <div className="py-8 text-center"><Spin /></div>
      ) : checkpoints.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Tour chưa có lịch trình theo ngày." />
      ) : (
        <div className="gc-timeline">
          {checkpoints.map(row => {
            const meta = PROGRESS_META[row.status];
            const isOpen = openId === row.id;
            const isActive = row.status === 'IN_PROGRESS';

            return (
              <div key={`${row.id}:${row.actualTime ?? ''}`} className="gc-timeline-item">
                <span className="gc-timeline-dot" data-status={row.status} aria-hidden="true" />
                <div
                  className={`rounded-xl border transition ${
                    isActive
                      ? 'border-[#167D70] bg-[#F5FBF9]'
                      : isOpen
                        ? 'border-[#C9DAD4] bg-white'
                        : 'border-[#E2EAE7] bg-white hover:border-[#C9DAD4]'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : row.id)}
                    className="flex w-full cursor-pointer items-start justify-between gap-3 border-0 bg-transparent px-4 py-3.5 text-left"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="gc-num rounded bg-[#E7F5F1] px-2 py-0.5 text-xs font-semibold text-[#104E49]">
                          Ngày {row.day}
                        </span>
                        <span className="font-semibold text-[#172B36] break-words">{row.title}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        <GuideStatusPill tone={meta.tone}>{meta.label}</GuideStatusPill>
                        {row.actualTime && (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={12} aria-hidden="true" />
                            Cập nhật {formatAdminDatetime(row.actualTime)}
                          </span>
                        )}
                      </div>
                      {row.note && !isOpen && (
                        <p className="mb-0 mt-1 text-xs text-[#526477] break-words">Ghi chú: {row.note}</p>
                      )}
                    </div>
                    <span className="mt-1 shrink-0 text-[#64748B]">
                      {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#E2EAE7] bg-[#FAF9F6] px-4 py-3.5">
                      {editable ? (
                        <Form
                          layout="vertical"
                          initialValues={{ status: row.status, note: row.note ?? '' }}
                          onFinish={values => void handleSave(row, values)}
                        >
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <Form.Item name="status" label="Trạng thái chặng" rules={[{ required: true }]} className="!mb-2">
                              <Select
                                options={Object.entries(PROGRESS_META).map(([value, item]) => ({
                                  value,
                                  label: item.label,
                                }))}
                              />
                            </Form.Item>
                            <Form.Item
                              name="note"
                              label="Ghi chú hiện trường"
                              dependencies={['status']}
                              className="!mb-2"
                              rules={[
                                ({ getFieldValue }) => ({
                                  validator: async (_, value?: string) => {
                                    if (['DELAYED', 'SKIPPED'].includes(getFieldValue('status')) && !value?.trim()) {
                                      throw new Error('Vui lòng nhập lý do khi trễ lịch hoặc bỏ chặng.');
                                    }
                                  },
                                }),
                              ]}
                            >
                              <Input.TextArea
                                maxLength={500}
                                autoSize={{ minRows: 2, maxRows: 4 }}
                                placeholder="Ghi nhận tình hình thực tế tại điểm tham quan..."
                              />
                            </Form.Item>
                          </div>
                          <div className="mt-2 flex justify-end gap-2">
                            <Button size="small" onClick={() => setOpenId(null)}>
                              Đóng
                            </Button>
                            <Button size="small" type="primary" htmlType="submit" loading={savingId === row.id}>
                              Lưu tiến độ
                            </Button>
                          </div>
                        </Form>
                      ) : (
                        <div className="text-sm text-[#526477]">
                          {row.note ? row.note : 'Chưa có ghi chú bổ sung cho chặng này.'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function GuideReportWorkspace({
  departureId,
  report,
  manifest,
  onReport,
}: {
  departureId: number;
  report?: TripReport | null;
  manifest: Manifest;
  onReport: (report: TripReport) => void;
}) {
  const [form] = Form.useForm<Pick<TripReport, 'summary' | 'incidentNote' | 'handoverNote'>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const mutable = manifest.phase === 'IN_PROGRESS' || manifest.phase === 'AWAITING_CLOSEOUT';
  const terminal = manifest.passengers.every(p => p.status !== 'EXPECTED' && p.status !== 'BOARDED');
  const editable = mutable && report?.status !== 'SUBMITTED' && report?.status !== 'APPROVED';
  const canSubmit = manifest.phase === 'AWAITING_CLOSEOUT' && terminal;

  const stepIndex =
    manifest.phase === 'COMPLETED'
      ? 3
      : report?.status === 'APPROVED'
        ? 3
        : report?.status === 'SUBMITTED'
          ? 2
          : report?.status === 'DRAFT' || report?.status === 'REVISION_REQUESTED'
            ? 1
            : 0;

  const steps = [
    { label: 'Soạn báo cáo', icon: FileText },
    { label: 'Nộp báo cáo', icon: Send },
    { label: 'Xét duyệt', icon: FileCheck2 },
    { label: 'Hoàn tất', icon: CheckCircle2 },
  ];

  const handleAction = async (submit: boolean) => {
    setError('');
    try {
      const values = await form.validateFields();
      if (submit && !values.handoverNote?.trim()) {
        form.setFields([{ name: 'handoverNote', errors: ['Vui lòng nhập nội dung bàn giao khách và tài sản trước khi nộp.'] }]);
        return;
      }
      setBusy(true);
      const response = await departureManifest.saveReport(departureId, {
        summary: values.summary.trim(),
        incidentNote: values.incidentNote?.trim() || '',
        handoverNote: values.handoverNote?.trim() || '',
        submit,
      });
      if (response.code !== 1000 || !response.result) {
        throw new Error(response.message || 'Chưa lưu được báo cáo chuyến.');
      }
      onReport(response.result);
      message.success(submit ? 'Đã nộp báo cáo chuyến cho điều hành viên duyệt.' : 'Đã lưu bản nháp báo cáo.');
    } catch (failure) {
      if (failure && typeof failure === 'object' && 'errorFields' in failure) return;
      setError(errorMessage(failure, 'Chưa lưu được báo cáo chuyến.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 4-Step Visual Workflow Bar */}
      <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[#103D36]">Quy trình báo cáo tổng kết chuyến</span>
          {report ? (
            <GuideStatusPill tone={REPORT_LABELS[report.status].tone}>
              {REPORT_LABELS[report.status].label}
            </GuideStatusPill>
          ) : (
            <GuideStatusPill tone="neutral">Chưa khởi tạo</GuideStatusPill>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {steps.map((step, index) => {
            const Icon = step.icon;
            const reached = index <= stepIndex;
            const current = index === stepIndex;
            return (
              <div
                key={step.label}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  current
                    ? 'border-[#167D70] bg-[#E7F5F1] text-[#103D36]'
                    : reached
                      ? 'border-[#CBEAD5] bg-[#F3FAF5] text-[#166534]'
                      : 'border-[#E2EAE7] bg-white text-[#64748B]'
                }`}
              >
                <Icon size={14} aria-hidden="true" className="shrink-0" />
                <span className="truncate">{index + 1}. {step.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {error && <Alert showIcon type="error" message={error} />}

      {report?.status === 'REVISION_REQUESTED' && (
        <div className="rounded-xl border border-[#F4CCB7] bg-[#FCEEE6] p-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[#A83E10]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#A83E10]">Yêu cầu bổ sung từ điều hành viên</div>
              <p className="mb-0 mt-1 text-sm text-[#7C2D12] break-words">
                {report.adminComment || 'Vui lòng bổ sung đầy đủ thông tin và nộp lại báo cáo.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {report?.adminComment && report.status !== 'REVISION_REQUESTED' && (
        <Alert showIcon type="info" message={`Phản hồi từ điều hành viên: ${report.adminComment}`} />
      )}

      {editable && !canSubmit && (
        <Alert
          showIcon
          type="warning"
          message="Điều kiện nộp báo cáo chính thức"
          description={
            !terminal
              ? 'Toàn bộ hành khách cần được chốt trạng thái cuối (Đã về / Vắng mặt / Tách đoàn / Chưa xác minh khi về) trước khi nộp báo cáo. Bạn vẫn có thể lưu bản nháp ngay lúc này.'
              : 'Chuyến chỉ được nộp báo cáo chính thức khi chuyển sang trạng thái Chờ chốt. Bạn có thể lưu bản nháp trước.'
          }
        />
      )}

      {editable ? (
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            summary: report?.summary ?? '',
            incidentNote: report?.incidentNote ?? '',
            handoverNote: report?.handoverNote ?? '',
          }}
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E2EAE7] bg-white p-4">
              <div className="mb-2 text-sm font-semibold text-[#103D36]">1. Tổng kết chuyến</div>
              <Form.Item
                name="summary"
                label="Tình hình tổ chức, phản hồi của đoàn và kết quả thực hiện lịch trình"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập nội dung tổng kết chuyến.' }]}
                className="!mb-0"
              >
                <Input.TextArea
                  rows={4}
                  maxLength={2000}
                  showCount
                  placeholder="Ghi nhận diễn biến chính của chuyến đi, chất lượng dịch vụ lưu trú/ăn uống và đánh giá chung..."
                />
              </Form.Item>
            </div>

            <div className="rounded-xl border border-[#E2EAE7] bg-white p-4">
              <div className="mb-2 text-sm font-semibold text-[#103D36]">2. Ghi nhận sự cố</div>
              <Form.Item
                name="incidentNote"
                label="Tóm tắt các phát sinh hoặc sự cố (nếu có)"
                className="!mb-0"
              >
                <Input.TextArea
                  rows={3}
                  maxLength={1000}
                  showCount
                  placeholder="Để trống hoặc ghi 'Không có sự cố phát sinh' nếu chuyến diễn ra suôn sẻ..."
                />
              </Form.Item>
            </div>

            <div className="rounded-xl border border-[#E2EAE7] bg-white p-4">
              <div className="mb-2 text-sm font-semibold text-[#103D36]">3. Bàn giao khách và tài sản</div>
              <Form.Item
                name="handoverNote"
                label="Xác nhận trả khách an toàn, bàn giao hồ sơ/vật dụng công ty"
                className="!mb-0"
              >
                <Input.TextArea
                  rows={3}
                  maxLength={1000}
                  showCount
                  placeholder="Bắt buộc khi nộp báo cáo: Ghi rõ điểm trả khách cuối, tình trạng bàn giao..."
                />
              </Form.Item>
            </div>

            <div className="sticky bottom-16 z-10 flex flex-wrap items-center justify-end gap-2.5 rounded-xl border border-[#C9DAD4] bg-white/95 px-4 py-3 shadow-sm backdrop-blur lg:bottom-4">
              <Button loading={busy} onClick={() => void handleAction(false)}>
                Lưu nháp
              </Button>
              <Button
                type="primary"
                loading={busy}
                disabled={!canSubmit}
                onClick={() => void handleAction(true)}
              >
                Nộp báo cáo
              </Button>
            </div>
          </div>
        </Form>
      ) : report ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-[#E2EAE7] bg-white p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">Tổng kết chuyến</div>
            <p className="mb-0 mt-1.5 whitespace-pre-wrap text-sm text-[#172B36]">{report.summary}</p>
          </div>
          {report.incidentNote && (
            <div className="rounded-xl border border-[#E2EAE7] bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">Ghi nhận sự cố</div>
              <p className="mb-0 mt-1.5 whitespace-pre-wrap text-sm text-[#172B36]">{report.incidentNote}</p>
            </div>
          )}
          {report.handoverNote && (
            <div className="rounded-xl border border-[#E2EAE7] bg-white p-4">
              <div className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">Bàn giao khách và tài sản</div>
              <p className="mb-0 mt-1.5 whitespace-pre-wrap text-sm text-[#172B36]">{report.handoverNote}</p>
            </div>
          )}
        </div>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Báo cáo chuyến sẽ mở soạn thảo khi chuyến bắt đầu diễn ra."
        />
      )}
    </div>
  );
}
