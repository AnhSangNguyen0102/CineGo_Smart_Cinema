# Tiến độ dự án CineGo Smart Cinema

_Cập nhật: 13/12/2026 — commit gốc `3957271`_

## Tóm tắt

- **Backend (FastAPI):** gần như đủ chức năng MVP — 45 endpoint REST + 1 WebSocket. Test: **21/21 pass**.
- **Frontend (React):** đã xong toàn bộ luồng khách hàng (xem phim → chọn ghế → thanh toán → vé QR). Test: **55/55 pass**, `tsc` không lỗi.
- **Còn thiếu chủ yếu ở frontend:** giao diện cho nhân viên (check-in) và quản trị (admin), trang hồ sơ / quên mật khẩu.

## Backend

| Mảng | Trạng thái | Ghi chú |
|---|---|---|
| Xác thực (đăng ký, đăng nhập, đăng xuất, `/me`, đổi hồ sơ, reset mật khẩu) | ✅ Xong | JWT thu hồi phía server, Argon2id, khoá khi đăng nhập sai |
| Danh mục (phim, rạp, suất chiếu, sơ đồ ghế, đồ ăn) | ✅ Xong | Phân trang, lọc theo `status`/`genre` |
| Giữ ghế + gợi ý ghế (`smart-seat`) + WebSocket ghế trực tiếp | ✅ Xong | Giữ ghế 5 phút, khoá hàng PostgreSQL |
| Đơn hàng (ghế + đồ ăn + voucher), thanh toán giả lập, huỷ đơn | ✅ Xong | Có test hồi quy cho đơn kèm đồ ăn |
| Vé QR có chữ ký, check-in nhân viên | ✅ Xong | |
| Admin: phim, rạp, phòng, ghế, suất chiếu, đồ ăn, voucher, người dùng, đơn, dashboard | ✅ Xong (API) | Chưa có giao diện |
| Import phim từ TMDB, seed dữ liệu demo | ✅ Xong | |
| Triển khai Render (`render.yaml`) | ✅ Có cấu hình | |

## Frontend

| Màn hình / chức năng | Trạng thái | Ghi chú |
|---|---|---|
| Trang chủ: hero ảnh nền toàn màn hình, khám phá phim (chips thể loại, tab có số lượng, "Xem thêm"), tìm kiếm | ✅ Xong | Làm lại theo góp ý UI; giao diện thống nhất tiếng Việt |
| Bộ chọn rạp trên navbar | ✅ Xong | Lưu trên trình duyệt, lọc danh sách suất chiếu |
| Chi tiết phim + chọn suất chiếu | ✅ Xong | |
| Đăng nhập / đăng ký, route bảo vệ | ✅ Xong | |
| Chọn ghế (WebSocket trực tiếp, gợi ý ghế) | ✅ Xong | |
| Checkout: đồ ăn, voucher, thanh toán giả lập, huỷ | ✅ Xong | |
| Vé của tôi: thẻ vé có poster, QR, giờ VN, badge trạng thái | ✅ Xong | |
| Trang hồ sơ / đổi thông tin, quên mật khẩu | ⬜ Chưa làm | Backend đã có API |
| Lịch sử đơn hàng | ⬜ Chưa làm | Backend có `GET /orders` |
| Màn hình check-in cho nhân viên (quét QR) | ⬜ Chưa làm | Backend có `POST /staff/check-in` |
| Trang quản trị (admin) | ⬜ Chưa làm | Toàn bộ API admin đã sẵn |

## Việc cần lưu ý

- Phim đã có `backdrop_url`, `release_date`, `vote_average` (migration `002`, import TMDB `--refresh-existing`). Chưa có định dạng chiếu (IMAX/2D).
- Suất chiếu demo đã tạo tới 31/12/2026 (`python -m app.seed_demo --until YYYY-MM-DD` để kéo dài thêm).
- README gốc vẫn ghi frontend dùng MSW / "simulated WebSocket" — không còn đúng (đã chuyển sang API thật), nên cập nhật lại.
- Đã sửa test `TicketsPage › sorts upcoming tickets first`: test dùng ngày cố định tháng 11/2026 nên bị hỏng khi thời gian thực vượt qua; nay cố định "thời điểm hiện tại" trong test.

## Đề xuất bước tiếp theo

1. Màn hình check-in cho nhân viên (nhỏ, hoàn thiện luồng vé end-to-end).
2. Trang admin tối thiểu: quản lý suất chiếu + dashboard.
3. Trang hồ sơ + lịch sử đơn hàng.
4. Cập nhật README cho khớp hiện trạng.
