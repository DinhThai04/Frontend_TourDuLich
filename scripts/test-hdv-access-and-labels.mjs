import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const dataUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const compile = async path => ts.transpileModule(await readFile(new URL(path, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

const reactUrl = import.meta.resolve('react');
const jsxRuntimeUrl = import.meta.resolve('react/jsx-runtime');

const labelsUrl = dataUrl(await compile('../src/constants/hdvLabels.ts'));
const accessUrl = dataUrl(await compile('../src/config/access.ts'));
const labels = await import(labelsUrl);
const access = await import(accessUrl);

const routerUrl = dataUrl(`import React from ${JSON.stringify(reactUrl)};
  export const Navigate = ({ to }) => React.createElement('div', { 'data-navigate': to });
  export const Outlet = () => React.createElement('div', { 'data-outlet': 'ok' });
  export const useLocation = () => globalThis.hdvTestLocation ?? { pathname: '/van-hanh-chuyen', search: '', hash: '' };`);
const adminResultUrl = dataUrl(`import React from ${JSON.stringify(reactUrl)};
  export default function AdminResult({ status }) { return React.createElement('div', { 'data-status': String(status) }, 'STATUS_' + status); }`);
const hooksUrl = dataUrl(`export const useAppSelector = selector => selector({ auth: globalThis.hdvTestAuth });`);

let guardSource = await compile('../src/routes/RouteGuard.tsx');
for (const [specifier, replacement] of Object.entries({
  '@/pages/Admin/AdminResult': adminResultUrl,
  'react-router-dom': routerUrl,
  '@/store/hooks': hooksUrl,
  '@/config/access': accessUrl,
  react: reactUrl,
  'react/jsx-runtime': jsxRuntimeUrl,
})) {
  guardSource = guardSource
    .replaceAll(`'${specifier}'`, JSON.stringify(replacement))
    .replaceAll(`"${specifier}"`, JSON.stringify(replacement));
}
const { default: RouteGuard } = await import(dataUrl(guardSource));

const mkUser = (roleName, codes = [], overrides = {}) => ({
  id: 10,
  username: 'tester',
  status: 'ACTIVE',
  role: {
    name: roleName,
    active: true,
    permissions: codes.map(code => ({ code })),
  },
  ...overrides,
});

test('hdvLabels defines all required Vietnamese labels and valid AdminStatus tones', () => {
  const validTones = new Set(['success', 'warning', 'danger', 'attention', 'info', 'neutral']);
  const groups = [
    labels.PHASE_LABELS,
    labels.ATTENDANCE_LABELS,
    labels.REPORT_LABELS,
    labels.ASSIGNMENT_LABELS,
    labels.INCIDENT_SEVERITY_LABELS,
    labels.INCIDENT_STATUS_LABELS,
    labels.GUIDE_AVAILABILITY_LABELS,
    labels.DEPARTURE_ALERT_LABELS,
  ];
  for (const group of groups) {
    for (const [key, meta] of Object.entries(group)) {
      assert.ok(meta.label && typeof meta.label === 'string', `${key} must have a non-empty label`);
      assert.ok(validTones.has(meta.tone), `${key} has invalid tone: ${meta.tone}`);
    }
  }
  for (const code of ['QR_INVALID', 'QR_EXPIRED', 'QR_WRONG_DEPARTURE', 'QR_LEGACY']) {
    assert.ok(labels.QR_ERROR_MESSAGES[code], `Missing QR error message for ${code}`);
  }
  assert.equal(Object.keys(labels.DEPARTURE_ALERT_LABELS).length, 12);
  assert.deepEqual(labels.PHASE_LABELS.OVERDUE_UNCONFIRMED, {
    label: 'Quá giờ chưa xác nhận xuất phát',
    tone: 'attention',
  });
  assert.deepEqual(labels.ATTENDANCE_LABELS.UNVERIFIED_RETURN, {
    label: 'Chưa xác minh khi về',
    tone: 'warning',
  });
  assert.deepEqual(labels.REPORT_LABELS.REVISION_REQUESTED, {
    label: 'Cần chỉnh sửa',
    tone: 'attention',
  });
  assert.deepEqual(labels.ASSIGNMENT_LABELS.ACKNOWLEDGED, {
    label: 'Đã nhận',
    tone: 'success',
  });
  assert.deepEqual(labels.INCIDENT_SEVERITY_LABELS.CRITICAL, {
    label: 'Nghiêm trọng',
    tone: 'danger',
  });
  assert.deepEqual(Object.keys(labels.INCIDENT_CATEGORY_LABELS), [
    'VEHICLE',
    'MEDICAL',
    'WEATHER',
    'CUSTOMER',
    'SAFETY',
    'OTHER',
  ]);
});

test('access.ts exposes Phase 1.2 HDV & dispatcher permissions and gates roles accurately', () => {
  const customer = mkUser('customer', []);
  const guide = mkUser('Hướng dẫn viên', ['TOUR_GUIDE_OPERATE']);
  const dispatcher = mkUser('Điều hành viên', ['GUIDES_READ', 'DEPARTURES_OPERATE', 'TRIP_REPORTS_REVIEW']);
  const admin = mkUser('admin', []);
  const lockedGuide = mkUser('Hướng dẫn viên', ['TOUR_GUIDE_OPERATE'], { status: 'LOCKED' });

  assert.equal(access.hasPermission(customer, access.GUIDE_PORTAL_ACCESS), false);
  assert.equal(access.hasPermission(customer, access.GUIDES_READ), false);
  assert.equal(access.hasPermission(customer, access.ADMIN_ACCESS), false);

  assert.equal(access.hasPermission(guide, access.TOUR_GUIDE_ACCESS), true);
  assert.equal(access.hasPermission(guide, access.GUIDE_PORTAL_ACCESS), true);
  assert.equal(access.hasPermission(guide, access.ADMIN_ACCESS), false);
  assert.equal(access.signedInDestination(guide), '/van-hanh-chuyen');

  assert.equal(access.hasPermission(dispatcher, access.GUIDES_READ), true);
  assert.equal(access.hasPermission(dispatcher, access.DEPARTURES_OPERATE), true);
  assert.equal(access.hasPermission(dispatcher, access.TRIP_REPORTS_REVIEW), true);
  assert.equal(access.hasPermission(dispatcher, access.GUIDES_MANAGE), false);
  assert.equal(access.hasPermission(dispatcher, access.ADMIN_ACCESS), true);
  assert.equal(access.hasPermission(dispatcher, access.ADMIN_ONLY), false);
  assert.equal(access.hasPermission(dispatcher, access.GUIDE_PORTAL_ACCESS), true);
  assert.equal(access.signedInDestination(dispatcher), '/admin');

  assert.equal(access.hasPermission(admin, access.ADMIN_ONLY), true);
  assert.equal(access.hasPermission(admin, access.GUIDES_MANAGE), true);
  assert.equal(access.hasPermission(admin, access.GUIDE_PORTAL_ACCESS), true);

  assert.equal(access.hasPermission(lockedGuide, access.GUIDE_PORTAL_ACCESS), false);
});

test('RouteGuard returns 403 page for regular customers on /van-hanh-chuyen/** and allows HDV/operator/admin', () => {
  globalThis.hdvTestLocation = { pathname: '/van-hanh-chuyen/42', search: '', hash: '' };

  globalThis.hdvTestAuth = { isAuth: false, user: null };
  const anonMarkup = renderToStaticMarkup(
    React.createElement(RouteGuard, { isPrivate: true, requiredPermission: access.GUIDE_PORTAL_ACCESS, showForbiddenPage: true }),
  );
  assert.match(anonMarkup, /data-navigate="\/login"/);

  globalThis.hdvTestAuth = { isAuth: true, user: mkUser('customer', []) };
  const customerMarkup = renderToStaticMarkup(
    React.createElement(RouteGuard, { isPrivate: true, requiredPermission: access.GUIDE_PORTAL_ACCESS, showForbiddenPage: true }),
  );
  assert.match(customerMarkup, /data-status="403"/);

  globalThis.hdvTestAuth = { isAuth: true, user: mkUser('Hướng dẫn viên', ['TOUR_GUIDE_OPERATE']) };
  const guideMarkup = renderToStaticMarkup(
    React.createElement(RouteGuard, { isPrivate: true, requiredPermission: access.GUIDE_PORTAL_ACCESS, showForbiddenPage: true }),
  );
  assert.match(guideMarkup, /data-outlet="ok"/);

  globalThis.hdvTestAuth = { isAuth: true, user: mkUser('Điều hành viên', ['DEPARTURES_OPERATE']) };
  const dispatcherMarkup = renderToStaticMarkup(
    React.createElement(RouteGuard, { isPrivate: true, requiredPermission: access.GUIDE_PORTAL_ACCESS, showForbiddenPage: true }),
  );
  assert.match(dispatcherMarkup, /data-outlet="ok"/);
});

test('departure list shows the real phase for COMP and AWAIT instead of using their return date', async () => {
  const tourSchedule = dataUrl((await compile('../src/utils/tourSchedule.ts'))
    .replaceAll("'dayjs'", JSON.stringify(import.meta.resolve('dayjs'))));
  const model = await import(dataUrl((await compile('../src/components/Admin/ManagerTour/departureListStatus.ts'))
    .replaceAll("'@/constants/hdvLabels'", JSON.stringify(labelsUrl))
    .replaceAll("'@/utils/tourSchedule'", JSON.stringify(tourSchedule))));
  const pastDeparture = { operationalStatus: 'OPEN', returnDate: '2026-11-21T04:16:00', availableSeats: 0 };
  assert.equal(model.departureListStatus({ ...pastDeparture, tourCode: 'SGU-HDV-DEMO-COMP' }, 'COMPLETED').label, 'Hoàn thành');
  assert.equal(model.departureListStatus({ ...pastDeparture, tourCode: 'SGU-HDV-DEMO-AWAIT' }, 'AWAITING_CLOSEOUT').label, 'Chờ chốt');
  assert.equal(model.departureListStatus(pastDeparture, 'SCHEDULED').label, 'Hết chỗ');
  assert.equal(model.guideFilterFor({ guideId: 1, assignmentStatus: 'DECLINED' }), 'declined');
});
