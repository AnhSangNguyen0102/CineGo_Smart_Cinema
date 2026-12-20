# Tiến độ dự án CineGo Smart Cinema

_Cập nhật: 20/12/2026 — cập nhật kèm nhánh `feature/customer-orders-ui` (trên nền `main` sau PR #10)_

## Tóm tắt

- **Backend (FastAPI):** đủ chức năng MVP — 59 endpoint REST (gồm 2 endpoint health) + 1 WebSocket. Test: **29/29 pass**.
- **Frontend (React):** đủ 22 route cho cả 4 vai trò (khách, khách hàng, nhân viên, admin). Test: **129/129 pass**, `tsc` và `vite build` không lỗi.
- **Còn lại:** chốt các nhánh làm trùng với `main`, kiểm tra giao diện trên trình duyệt.

## Backend

| Mảng | Trạng thái | Ghi chú |
|---|---|---|
| Xác thực (đăng ký, đăng nhập, đăng xuất, `/me`, đổi hồ sơ, đổi mật khẩu, quên/đặt lại mật khẩu) | ✅ Xong | JWT thu hồi phía server, Argon2id, khoá khi đăng nhập sai. Chưa cấu hình SMTP thì ngoài production API trả `demo_token` để thử |
| Danh mục (phim, rạp, suất chiếu, sơ đồ ghế, đồ ăn, voucher công khai) | ✅ Xong | Lọc `status`/`genre`/`language`, sắp xếp, phân trang |
| Giữ ghế + gợi ý ghế (`smart-seat`, có phạt ghế lẻ) + WebSocket ghế trực tiếp | ✅ Xong | Giữ ghế 5 phút, khoá hàng PostgreSQL |
| Đơn hàng (ghế + đồ ăn + voucher), thanh toán giả lập, huỷ đơn | ✅ Xong | Có test hồi quy cho đơn kèm đồ ăn; `OrderOut` trả thêm `ticket_codes` cho đơn đã thanh toán |
| Vé QR có chữ ký, tự chuyển "hết hạn" khi suất chiếu kết thúc | ✅ Xong | `GET /tickets` sắp xếp ổn định theo `(created_at DESC, id DESC)` để phân trang không lệch |
| Soát vé: quét QR hoặc nhập mã vé, danh sách suất chiếu cho nhân viên | ✅ Xong | |
| Admin: phim, rạp, phòng, ghế, suất chiếu (tạo/sửa/huỷ), đồ ăn, voucher, người dùng, đơn hàng, dashboard | ✅ Xong | Có đủ API danh sách (`GET`) cho giao diện admin |
| Import phim từ TMDB, seed dữ liệu demo | ✅ Xong | |
| Triển khai Render (`render.yaml`) | ✅ Có cấu hình | |

## Frontend

| Màn hình / route | Trạng thái | Ghi chú |
|---|---|---|
| Trang chủ `/`: hero, khám phá phim (thể loại, ngôn ngữ, sắp xếp, "Xem thêm"), tìm kiếm | ✅ Xong | |
| Bộ chọn rạp trên navbar | ✅ Xong | Lưu trên trình duyệt; các nút chọn rạp ở trang chi tiết phim dùng chung lựa chọn này |
| Chi tiết phim `/movies/:id` + chọn suất chiếu | ✅ Xong | |
| Danh sách rạp `/cinemas`, ưu đãi `/offers` | ✅ Xong | |
| Đăng nhập, đăng ký, quên mật khẩu, đặt lại mật khẩu | ✅ Xong | |
| Chọn ghế `/showtimes/:id/seats` (WebSocket trực tiếp, gợi ý ghế) | ✅ Xong | |
| Checkout `/checkout`: đồ ăn, voucher, thanh toán giả lập, huỷ | ✅ Xong | |
| Vé của tôi `/tickets`: thẻ vé có poster, QR, giờ VN, badge trạng thái | ✅ Xong | Hỗ trợ tải thêm trang (`Load more`) và nhận danh sách mã vé qua router state để mở thẳng vé QR từ đơn hàng mà không đưa mã vé vào URL |
| Hồ sơ `/profile`: sửa thông tin, đổi mật khẩu, lịch sử đơn hàng | ✅ Xong | Lịch sử đơn cơ bản nằm trong trang hồ sơ |
| Soát vé `/staff/check-in` (camera QR hoặc nhập mã) | ✅ Xong | Cho staff và admin |
| Quản trị `/admin`: dashboard, phim, rạp & phòng & ghế, suất chiếu, đồ ăn & voucher, đơn hàng, người dùng | ✅ Xong | Voucher quản lý trong trang Đồ ăn |
| Trang lịch sử đơn riêng `/orders`, `/orders/:orderId` | ✅ Xong | Lọc trạng thái, phân trang, thanh toán lại đơn chờ, huỷ đơn xác nhận 2 bước, chuyển thẳng sang vé QR, cô lập cache theo tài khoản & đồng bộ phiên đa tab |

## Nhánh chưa merge

Khu admin, hồ sơ và quên mật khẩu đã vào `main` qua PR #8. Các nhánh dưới đây làm lại cùng phần đó nên đều conflict với `main`. Mỗi trang nên chốt **một** bản thay vì merge cả hai rồi gộp; lần merge trùng trước đã làm hỏng `main` và phải sửa ở PR #9.

| Nhánh | Phần chỉ nhánh này có | Đề xuất |
|---|---|---|
| `feature/forgot-password` | Bản khác của trang quên/đặt lại mật khẩu | Chọn một bản, đóng bản còn lại |
| `feature/profile` | Bản khác của trang hồ sơ | Chọn một bản, đóng bản còn lại |
| `feature/admin` | Trang `/admin/vouchers` riêng | Đóng, hoặc chỉ chuyển trang voucher sang |
| `test` | Tài liệu kiểm thử và script test chức năng (23/11) | Merge được, không conflict; nên xem lại vì đã cũ |

## Việc cần lưu ý

- Phim có `backdrop_url`, `release_date`, `vote_average` (migration `002`, import TMDB `--refresh-existing`). Chưa có định dạng chiếu (IMAX/2D).
- Suất chiếu demo tạo tới 31/12/2026; dùng `python -m app.seed_demo --until YYYY-MM-DD` để kéo dài.
- Gói `msw` vẫn còn trong `frontend/package.json` nhưng không còn được dùng.
- `backend/.env.example` có một dòng URL Supabase thừa (dòng 4, không có `KEY=`); nên xoá.

## Đề xuất bước tiếp theo

1. Mở app trên trình duyệt kiểm tra trang chủ, chi tiết phim (chọn rạp), lịch sử/chi tiết đơn hàng (`/orders`, `/orders/:orderId`) và navbar.
2. Chốt và đóng các nhánh làm trùng (`feature/forgot-password`, `feature/profile`, `feature/admin`).
3. Xem lại và merge nhánh `test`; chạy test chức năng trên dữ liệu demo.
