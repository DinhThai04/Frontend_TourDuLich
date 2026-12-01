import { Segmented, Tooltip } from 'antd';
import dayjs from 'dayjs';

type TrendPoint = { period: string; value: number };

export default function ReportTrend<T extends string>({ points, monthly, metric, onMetricChange, options, format }: {
  points: TrendPoint[];
  monthly: boolean;
  metric: T;
  onMetricChange: (metric: T) => void;
  options: { value: T; label: string }[];
  format: (value: number) => string;
}) {
  const peak = Math.max(0, ...points.map(point => point.value));
  const scale = 10 ** Math.floor(Math.log10(Math.max(1, peak) / 4));
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * scale).find(value => value * 4 >= peak) ?? scale * 10;
  const tick = Math.max(1, step);
  const limit = tick * 4;
  const label = options.find(option => option.value === metric)?.label;
  const positions = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  const active = points.filter(point => point.value !== 0).length;
  return <section className="admin-trend" aria-label="Xu hướng vận hành">
    <header className="admin-trend-head">
      <div><h2>{label} theo {monthly ? 'tháng' : 'ngày'}</h2><p>{monthly ? 'Tổng hợp theo tháng trong kỳ' : 'Tổng hợp theo ngày trong kỳ'}</p></div>
      <Segmented aria-label="Chỉ số biểu đồ" value={metric} onChange={onMetricChange} options={options} />
    </header>
    {active > 0 ? <div className="admin-trend-plot" role="group" aria-label="Biểu đồ cột theo thời gian">
      <div className="admin-trend-scale" aria-hidden="true">{[4, 3, 2, 1, 0].map(multiplier =>
        <span key={multiplier}>{new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(tick * multiplier)}</span>)}</div>
      <div className="admin-trend-columns">
        {points.map(point => {
          const date = dayjs(point.period).format(monthly ? 'MM/YYYY' : 'DD/MM/YYYY');
          return <Tooltip key={point.period} trigger={['hover', 'focus']} title={<>{date}<br />{label} · {format(point.value)}</>}>
            <button type="button" className="admin-trend-slot" tabIndex={point.value ? 0 : -1}
              aria-label={`${date}, ${label}, ${format(point.value)}`}>
              {point.value > 0 && <span className="admin-trend-bar" style={{ height: `${100 * point.value / limit}%` }} />}
            </button>
          </Tooltip>;
        })}
      </div>
      <div className={monthly ? 'admin-trend-periods monthly' : 'admin-trend-periods'} style={monthly ? { gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` } : undefined}>{(monthly ? points.map((_, index) => index) : positions).map(index => points[index] && <span key={index}>
        {monthly ? `T${dayjs(points[index].period).month() + 1}` : dayjs(points[index].period).format('DD/MM')}
      </span>)}</div>
    </div> : <div className="admin-chart-empty">Không có phát sinh trong kỳ này</div>}
  </section>;
}
