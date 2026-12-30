# Thực hành Nhóm 3: Lỗi test của Agent (`demo-dat-phong`)

Bài thực hành tập trung vào chủ đề **Nhóm 3 — Lỗi test của Agent** trên starter kit đặt/hủy phòng (`node:http` + `node:test`, không cần cài thêm package). Nghiệp vụ bám sát quy tắc demo trên lớp: **"Chỉ hủy được lịch chưa bắt đầu"**.

## Yêu cầu & cách chạy

- **Node.js >= 18** (đã kiểm chứng trên Node `v24.16.0`).
- Chạy toàn bộ test:

```bash
npm test
```

- Kết quả hiện tại: **12/12 test pass, 0 fail**.

## Cấu trúc dự án

```text
.
├── SPEC.md                       # Đặc tả quy tắc & lỗi Agent hay mắc phải ở từng quy tắc
├── package.json                  # Cấu hình ESM & lệnh npm test (giữ nguyên)
├── src/
│   └── app.js                    # HTTP server + logic đặt/hủy lịch
└── tests/
    ├── helper.js                 # Server cô lập & đồng hồ now có thể đổi (setNow)
    ├── booking.test.js           # 2 test gốc của starter kit (giữ nguyên)
    ├── cancel.test.js            # 4 test cho 3 tiêu chí hủy lịch cốt lõi (C1–C3)
    └── agent-pitfalls.test.js    # 6 test minh họa & chặn 6 lỗi test kinh điển của Agent
```

---

## 6 lỗi test thường gặp của Agent & cách khắc phục trong repo

| # | Lỗi test của Agent | Vì sao nguy hiểm (xanh giả / dễ gãy) | Cách khắc phục | Test minh chứng |
| --- | --- | --- | --- | --- |
| 1 | **Assertion lỏng** | Chỉ check `res.status === 409`, không biết dữ liệu đã bị ghi đè hay thông báo lỗi sai | Kiểm tra đầy đủ `status`, `body.error`, `list().length` và `assert.deepEqual(all[0], created.body)` | [`tests/agent-pitfalls.test.js`](./tests/agent-pitfalls.test.js) (`Lỗi 1`) |
| 2 | **Lệ thuộc đồng hồ thật** | Dùng `Date.now()` / `new Date()` khiến test pass hôm nay nhưng fail vào ngày khác hoặc không bắt lỗi đọc sai thời điểm | Tiêm hàm đồng hồ `now()` qua `startApp(t, now)` và đổi sang `10:00` bằng `app.setNow(...)` | [`tests/agent-pitfalls.test.js`](./tests/agent-pitfalls.test.js) (`Lỗi 2`) |
| 3 | **Bỏ sót giá trị biên** | Bỏ qua `start === now` và biên qua nửa đêm (`23:59` ↔ `00:00`), không phát hiện lỗi dùng `>=` thay vì `>` hoặc chỉ so `HH:MM` | Phủ biên `10:00` vs `10:00` (`409`), `10:01` (`200`), và qua ngày `2030-01-15T23:59` ↔ `2030-01-16 00:00` | [`tests/cancel.test.js`](./tests/cancel.test.js), [`tests/agent-pitfalls.test.js`](./tests/agent-pitfalls.test.js) (`Lỗi 3`) |
| 4 | **Mock quá đà / gắn nội bộ** | Mock mảng `bookings` hoặc gọi trực tiếp helper nội bộ → refactor đổi cấu trúc là test gãy dù API vẫn đúng | Kiểm thử hộp đen đầu cuối qua HTTP API (`đặt → hủy → đặt lại đúng khung giờ`) | [`tests/agent-pitfalls.test.js`](./tests/agent-pitfalls.test.js) (`Lỗi 4`) |
| 5 | **Dùng chung state giữa test** | Tái sử dụng 1 server cho nhiều test làm thứ tự chạy ảnh hưởng kết quả (flaky test) | Mỗi test gọi `startApp(t, ...)` tạo server + mảng dữ liệu riêng, tự đóng ở `t.after` | [`tests/agent-pitfalls.test.js`](./tests/agent-pitfalls.test.js) (`Lỗi 5`) |
| 6 | **Bỏ sót ca âm tính & chuyển trạng thái** | Chỉ viết happy path, bỏ quên hủy `id` không tồn tại (`404`) và hủy lặp lịch đã `'Đã hủy'` (`409`) | Kiểm chứng đủ cả `404` và hủy lặp `409` mà trạng thái vẫn giữ `'Đã hủy'` | [`tests/agent-pitfalls.test.js`](./tests/agent-pitfalls.test.js) (`Lỗi 6`) |

---

## So sánh nhanh: Test Agent viết SAI ↔ Test viết ĐÚNG

### 1. Lỗi Assertion lỏng
```js
// SAI — chỉ kiểm tra mã HTTP, không biết lịch trong DB có bị sửa thành 'Đã hủy' chưa
const res = await app.cancel(id);
assert.equal(res.status, 409);

// ĐÚNG — kiểm tra cả thông báo lỗi và toàn bộ trạng thái lưu trữ
assert.equal(res.status, 409);
assert.equal(res.body.error, 'Chỉ hủy được lịch chưa bắt đầu');
assert.deepEqual((await app.list())[0], created.body);
```

### 2. Lỗi lệ thuộc đồng hồ thật
```js
// SAI — phụ thuộc thời điểm máy chạy test, dễ hỏng theo ngày
const app = await startApp(t, new Date().toISOString().slice(0, 16));

// ĐÚNG — đồng hồ cố định/động do test kiểm soát
const app = await startApp(t, '2030-01-15T08:00');
const created = await app.book('2030-01-15', '10:00', '11:00');
app.setNow('2030-01-15T10:00');
assert.equal((await app.cancel(created.body.id)).status, 409);
```

### 3. Lỗi bỏ sót biên `start === now` & qua ngày
```js
// SAI — chỉ test 08:00 (đã qua) và 15:00 (còn xa), bỏ lọt 10:00 === 10:00 và biên 23:59 ↔ 00:00
await app.book('2030-01-15', '08:00', '09:00');
await app.book('2030-01-15', '15:00', '16:00');

// ĐÚNG — phủ trực tiếp biên 10:00 (409), 10:01 (200) và qua ngày (2030-01-15T23:59 ↔ 2030-01-16 00:00)
```

---

## Kiểm tra lịch sử Git

Repo giữ gọn **2 commit**:
1. Commit baseline starter kit gốc (`package.json` và `tests/booking.test.js` không bị chỉnh sửa).
2. Commit hoàn thiện bài thực hành Nhóm 3 (12/12 test pass).
