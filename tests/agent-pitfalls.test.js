import test from 'node:test';
import assert from 'node:assert/strict';
import { startApp } from './helper.js';

test('[Lỗi 1 - Assertion lỏng] từ chối hủy 409 phải kiểm tra cả body.error và toàn bộ trạng thái lưu', async (t) => {
  const app = await startApp(t, '2030-01-15T10:00');
  const created = await app.book('2030-01-15', '08:00', '09:00', 'A');
  assert.equal(created.status, 201);

  const res = await app.cancel(created.body.id);

  assert.equal(res.status, 409);
  assert.equal(res.body.error, 'Chỉ hủy được lịch chưa bắt đầu');
  const all = await app.list();
  assert.equal(all.length, 1);
  assert.deepEqual(all[0], created.body);
  assert.equal(all[0].status, 'Đã đặt');
});

test('[Lỗi 2 - Lệ thuộc đồng hồ thật] hành vi hủy thay đổi đúng theo đồng hồ now() được tiêm động', async (t) => {
  const app = await startApp(t, '2030-01-15T08:00');
  const created = await app.book('2030-01-15', '10:00', '11:00', 'A');
  assert.equal(created.status, 201);

  // Đồng hồ tiến đến đúng giờ bắt đầu -> không dùng giờ hệ thống hay giờ lúc tạo lịch
  app.setNow('2030-01-15T10:00');
  const res = await app.cancel(created.body.id);

  assert.equal(res.status, 409);
  assert.equal(res.body.error, 'Chỉ hủy được lịch chưa bắt đầu');
  assert.equal((await app.list())[0].status, 'Đã đặt');
});

test('[Lỗi 3 - Bỏ sót biên qua ngày] so sánh đầy đủ YYYY-MM-DDTHH:MM chứ không chỉ so giờ HH:MM', async (t) => {
  const nextDayApp = await startApp(t, '2030-01-15T23:59');
  const futureBooking = await nextDayApp.book('2030-01-16', '00:00', '01:00', 'A');
  assert.equal(futureBooking.status, 201);

  const cancelFuture = await nextDayApp.cancel(futureBooking.body.id);
  assert.equal(cancelFuture.status, 200);
  assert.equal(cancelFuture.body.status, 'Đã hủy');
  assert.equal((await nextDayApp.list())[0].status, 'Đã hủy');

  const prevDayApp = await startApp(t, '2030-01-15T00:00');
  const pastBooking = await prevDayApp.book('2030-01-14', '23:00', '23:59', 'A');
  assert.equal(pastBooking.status, 201);

  const cancelPast = await prevDayApp.cancel(pastBooking.body.id);
  assert.equal(cancelPast.status, 409);
  assert.equal(cancelPast.body.error, 'Chỉ hủy được lịch chưa bắt đầu');
  assert.equal((await prevDayApp.list())[0].status, 'Đã đặt');
});

test('[Lỗi 4 - Mock quá đà / test gắn nội bộ] kiểm thử hộp đen đầu cuối đặt -> hủy -> đặt lại qua HTTP', async (t) => {
  const app = await startApp(t, '2030-01-15T10:00');
  const first = await app.book('2030-01-15', '11:00', '12:00', 'A');
  assert.equal(first.status, 201);

  const cancelled = await app.cancel(first.body.id);
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.status, 'Đã hủy');

  const rebooked = await app.book('2030-01-15', '11:00', '12:00', 'A');
  assert.equal(rebooked.status, 201);

  const all = await app.list();
  assert.equal(all.length, 2);
  assert.equal(all[0].status, 'Đã hủy');
  assert.equal(all[1].status, 'Đã đặt');
});

test('[Lỗi 5 - Dùng chung state giữa các test] hai máy chủ cô lập không rò rỉ dữ liệu cho nhau', async (t) => {
  const app1 = await startApp(t, '2030-01-15T10:00');
  const app2 = await startApp(t, '2030-01-15T10:00');

  assert.equal((await app1.book('2030-01-15', '11:00', '12:00', 'A')).status, 201);
  assert.equal((await app2.list()).length, 0);
  assert.equal((await app2.book('2030-01-15', '11:00', '12:00', 'A')).status, 201);
});

test('[Lỗi 6 - Bỏ sót chuyển trạng thái & ca âm tính] hủy id không tồn tại (404) và hủy lặp (409)', async (t) => {
  const app = await startApp(t, '2030-01-15T10:00');

  const missing = await app.cancel(999);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error, 'Không tìm thấy lịch');

  const created = await app.book('2030-01-15', '11:00', '12:00', 'A');
  assert.equal(created.status, 201);
  assert.equal((await app.cancel(created.body.id)).status, 200);

  const duplicate = await app.cancel(created.body.id);
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error, 'Lịch này đã được hủy trước đó');
  assert.equal((await app.list())[0].status, 'Đã hủy');
});
