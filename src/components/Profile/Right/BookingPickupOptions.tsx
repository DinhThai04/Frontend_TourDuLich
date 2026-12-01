import { useState } from 'react';
import { Alert, Button, Radio, message } from 'antd';
import { useApiQuery } from '@/hooks';
import { chooseBookingPickup, getBookingPickup, type BookingPickupChoices } from '@/services/bookingServices';
import { formatDatetime } from '@/utils';
import { errorMessage } from '@/utils/errors';

export default function BookingPickupOptions({ bookingId }: { bookingId: number }) {
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<string>();
  const [updated, setUpdated] = useState<BookingPickupChoices>();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const { data, error, refresh } = useApiQuery(async () => {
    const response = await getBookingPickup(bookingId);
    if (response.code !== 1000 || !response.result) throw new Error(response.message || 'Chưa tải được các điểm đón.');
    return response.result;
  }, { deps: [bookingId] });
  const latest = updated ?? data;

  if (error && !latest) return <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
    <span>Chưa tải được điểm đón.</span>
    <Button type="link" size="small" onClick={() => void refresh()}>Tải lại</Button>
  </div>;
  if (!latest) return null;

  const saved = latest.options.find(option => option.confirmationKey === latest.selectedKey);
  const selected = choice ?? latest.selectedKey;
  const canEdit = latest.editable && latest.options.length > 0;
  const reconfirm = latest.pickupStatus === 'NEEDS_RECONFIRMATION';
  if (!saved && !canEdit && !reconfirm) return null;

  async function save() {
    if (!selected || saving) return;
    setSaving(true);
    setSaveError(undefined);
    try {
      const response = await chooseBookingPickup(bookingId, selected);
      if (response.code !== 1000 || !response.result) throw new Error(response.message || 'Chưa lưu được điểm đón.');
      setUpdated(response.result);
      setEditing(false);
      setChoice(undefined);
      message.success('Đã lưu điểm đón cho cả đoàn.');
    } catch (failure) {
      setSaveError(errorMessage(failure));
      setChoice(undefined);
      setUpdated(undefined);
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  return <section aria-label="Điểm đón" className="rounded-xl border border-[#d7e5e1] bg-[#f5faf8] px-4 py-3 text-xs">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="m-0 font-semibold text-[#155449]">Điểm đón</h3>
        {saved && <div className="mt-1 break-words text-[#1F2937]">
          {saved.arrivalTime && <strong>{saved.arrivalTime.slice(0, 5)} · </strong>}{saved.address}
          {saved.landmark && <div>{saved.landmark}</div>}
          {saved.directionsUrl && /^https:\/\//i.test(saved.directionsUrl) &&
            <a href={saved.directionsUrl} target="_blank" rel="noopener noreferrer">Xem chỉ đường</a>}
        </div>}
        {reconfirm && <p className="mb-0 mt-1 text-[#87551b]">
          {canEdit ? 'Điểm đón đã thay đổi. Vui lòng xác nhận lại.' : 'Điểm đón đã thay đổi. Vui lòng liên hệ SGU Tour.'}
        </p>}
      </div>
      {canEdit && <Button type="link" size="small" aria-expanded={editing}
        onClick={() => { setEditing(!editing); setChoice(undefined); setSaveError(undefined); }} disabled={saving}>
        {editing ? 'Thu gọn' : saved ? 'Đổi điểm đón' : 'Chọn điểm đón'}
      </Button>}
    </div>
    {canEdit && editing && <div className="mt-3 space-y-2 border-t border-[#d7e5e1] pt-3">
      <p className="m-0 text-xs text-slate-600">Chọn một điểm đón cho tất cả hành khách trong đơn.
        {latest.chooseUntil && ` Có thể chọn trước ${formatDatetime(latest.chooseUntil)}.`}
      </p>
      <Radio.Group aria-label="Các điểm đón" value={selected} onChange={event => setChoice(event.target.value)} disabled={saving}
        className="flex flex-col gap-2">
        {latest.options.map(option => <Radio key={option.confirmationKey} value={option.confirmationKey}>
          {option.arrivalTime && `${option.arrivalTime.slice(0, 5)} · `}{option.address}
        </Radio>)}
      </Radio.Group>
      {saveError && <Alert type="error" message={saveError} />}
      <Button type="primary" size="small" disabled={!selected || (selected === latest.selectedKey && !reconfirm)} loading={saving}
        onClick={() => void save()}>Xác nhận điểm đón</Button>
    </div>}
  </section>;
}
