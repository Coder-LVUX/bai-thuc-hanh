# Đặc tả nghiệp vụ & Bẫy kiểm thử của Agent — Nhóm 3 (`demo-dat-phong`)

Tài liệu này mô tả quy tắc nghiệp vụ cốt lõi (`Chỉ hủy được lịch chưa bắt đầu`) đi kèm các **lỗi test thường gặp của Agent** cần tránh cho từng quy tắc.

## Quy ước chung

- Đồng hồ `now` được tiêm vào `createApp({ now })`, trả về chuỗi thời điểm hiện tại theo định dạng `YYYY-MM-DDTHH:MM` (tuyệt đối không dùng giờ hệ thống `Date.now()` / `new Date()`).
- Kiểm thử hộp đen qua HTTP API (`POST /bookings`, `GET /bookings`, `POST /bookings/:id/cancel`), không mock nội bộ.
- Mỗi test khởi tạo máy chủ riêng qua `startApp(t, now)` để không dùng chung state.
- Khi yêu cầu bị từ chối (`404`, `409`), phải xác minh cả mã lỗi lẫn trạng thái lưu trong `app.list()` không bị biến đổi.

## Quy tắc gốc (Starter Kit — giữ nguyên)

| Mã | Quy tắc | Kết quả mong đợi | Lỗi Agent hay mắc phải |
| --- | --- | --- | --- |
| `B0.1` | Đặt chồng giờ cùng phòng, cùng ngày với lịch đang `'Đã đặt'` | `409`, lịch cũ còn nguyên | Chỉ assert `status === 409`, quên kiểm tra `list().length === 1` |
| `B0.2` | Hai lịch liền kề (`09:00–10:00` và `10:00–11:00`) | `201` cho cả hai | Nhầm điều kiện `<=` thay vì `<` ở biên liền kề |

## Quy tắc hủy lịch cốt lõi (Tiêu chí demo trên lớp)

Quy tắc: **Chỉ hủy được lịch chưa bắt đầu** (`${date}T${start} > now()`).

| Mã | Tiêu chí | Ví dụ (`now = 2030-01-15T10:00`) | Mã HTTP & Trạng thái | Lỗi Agent hay mắc phải |
| --- | --- | --- | --- | --- |
| `C1` | Hủy lịch chưa bắt đầu | Hủy lịch `2030-01-15 10:01–11:00` | `200`, `status: 'Đã hủy'` | Chỉ kiểm tra `res.status === 200`, quên kiểm tra bản ghi trong `list()` đã đổi sang `'Đã hủy'` |
| `C2` | Hủy lịch đã qua hoặc đang diễn ra | Hủy lịch `08:00–09:00` hoặc `09:30–10:30` | `409`, `{ error: 'Chỉ hủy được lịch chưa bắt đầu' }`, giữ nguyên `'Đã đặt'` | Lệ thuộc `Date.now()` khiến test xanh hôm nay nhưng gãy ngày khác; bỏ sót ca đang diễn ra |
| `C3` | Hủy lịch bắt đầu đúng thời điểm hiện tại | Hủy lịch `10:00–11:00` | `409`, giữ nguyên `'Đã đặt'` | Bỏ sót biên `start === now` (viết nhầm `>=` thành `>`) |

## Chuyển trạng thái, biên qua ngày & ca âm tính

| Mã | Quy tắc | Ví dụ | Mã HTTP & Trạng thái | Lỗi Agent hay mắc phải |
| --- | --- | --- | --- | --- |
| `C4` | Biên qua ngày | `2030-01-15T23:59` hủy `2030-01-16 00:00` → `200`; `2030-01-15T00:00` hủy `2030-01-14 23:00` → `409` | `200` (`'Đã hủy'`) / `409` (`'Đã đặt'`) | Chỉ so sánh chuỗi giờ `HH:MM`, quên ngày `YYYY-MM-DD` |
| `C5` | Hủy lặp & không tồn tại | Hủy `id = 999` → `404`; hủy lần 2 cùng `id` → `409` | `404` / `409` (giữ `'Đã hủy'`) | Chỉ test happy path, bỏ sót ca âm tính & chuyển trạng thái lặp |
| `C6` | Đồng hồ `now` động, đặt lại & cô lập state | Đổi `now` từ `08:00` → `10:00`; đặt → hủy → đặt lại; 2 `startApp` song song | `409` / `201` / không rò rỉ dữ liệu | Đọc `now()` lúc tạo lịch, mock quá đà, hoặc dùng chung biến state giữa các test |
