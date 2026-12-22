# Báo cáo Kiểm thử PA5 — 5 Use Cases (CineGo Smart Cinema)

- **Dự án:** CineGo Smart Cinema – Hệ thống đặt vé xem phim trực tuyến (Team 06)
- **Người kiểm thử (Tester):** Sang
- **Ngày kiểm thử (Tested Date):** 22/12/2026
- **Môi trường kiểm thử:** Local cô lập (`http://127.0.0.1:3000` + Backend FastAPI `http://localhost:8000/api/v1`, database SQLite tạm — không tác động dữ liệu Supabase dùng chung)
- **Nguồn đối chiếu:** `rup_ucspec_v1.1` & SharePoint `test-cases.xlsx`

---

## 1. Tổng kết kết quả kiểm thử

| Use Case | Tên chức năng | Số ca kiểm thử | Pass | Fail | Lỗi phát hiện |
|---|---|---:|---:|---:|---|
| `UC-02.1` | Recover Password (Khôi phục mật khẩu) | 4 | 3 | 1 | `BUG-UC02.1-01` |
| `UC-10` | Check In Ticket (Soát vé điện tử tại rạp) | 4 | 3 | 1 | `BUG-UC10-01` |
| `UC-11.1` | Manage Movies (Quản lý danh mục phim) | 4 | 3 | 1 | `BUG-UC11.1-01` |
| `UC-11.2` | Manage Cinemas, Rooms & Seat Layouts (Quản lý cụm rạp, phòng chiếu & sơ đồ ghế) | 4 | 2 | 2 | `BUG-UC11.2-01` |
| `UC-11.3` | Manage Showtimes (Quản lý suất chiếu) | 4 | 2 | 2 | `BUG-UC11.3-01`, `BUG-UC11.3-02` |
| **Tổng cộng** | **5 Use Cases** | **20** | **13** | **7** | **6 lỗi riêng biệt** |

---

## 2. Chi tiết 20 ca kiểm thử (đồng bộ với `test-cases.xlsx`)

### UC-02.1 — Recover Password (Khôi phục mật khẩu)

| Case ID | Tên ca kiểm thử | Kết quả thực tế | Status | Ghi chú |
|---|---|---|---|---|
| `UC02.1-UI01` | Đặt lại mật khẩu thành công (happy path) và đăng nhập lại bằng mật khẩu mới | Gửi yêu cầu cho `customer1@cinego.vn` hiện thông báo xanh `"If the account exists, password reset instructions have been sent."` và hộp `"Mã đặt lại (Dev / Demo)"` chứa token `grkC224CoMMP22yP8tZtoSGQCUXm6Xw6wmU4lvB1ZA8`. Chuyển sang `/reset-password?token=...` tự điền sẵn token, nhập `NewPass123` → về `/login?reset=1` hiện `"Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới."`. Mật khẩu cũ `Password123` báo `"Email hoặc mật khẩu không đúng."`, mật khẩu mới `NewPass123` đăng nhập thành công (`Nguyễn Văn An`). | **Pass** | Mới (UC-02.1). Chưa gọi trực tiếp API `/auth/me` bằng Bearer token cũ do trình duyệt kiểm thử giới hạn đọc `localStorage`. |
| `UC02.1-UI02` | Kiểm tra ràng buộc email và phản hồi trung lập với email chưa đăng ký | Để trống báo `"Vui lòng nhập email."`. Nhập `abc-khong-hop-le` báo `"Vui lòng nhập địa chỉ email hợp lệ."`. Nhập `khongtontai@cinego.vn` vẫn hiện thông báo trung lập `"If the account exists, password reset instructions have been sent."` và KHÔNG hiện hộp `demo_token`. | **Pass** | Mới (UC-02.1). |
| `UC02.1-UI03` | Token sai định dạng (<32 ký tự), token không tồn tại (>=32 ký tự) và token đã sử dụng | Bước 1 (`INVALID_TOKEN_123`, 17 ký tự): **KHÔNG** hiện thông báo lỗi trên UI; console ném `Uncaught (in promise) TypeError: detail.toLowerCase is not a function` tại `ResetPasswordPage.tsx:80` **(FAIL)**. Bước 2 (`invalid-token-0000000000000000000000`, 36 ký tự): hiện `"Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn."` (Pass). Bước 3 (dùng lại token từ `UC02.1-UI01`): hiện `"Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn."` (Pass). | **Fail** | Mới (UC-02.1). Log lỗi `BUG-UC02.1-01`. |
| `UC02.1-UI04` | Kiểm tra ràng buộc mật khẩu mới tại `/reset-password` | Để trống báo `"Vui lòng nhập mật khẩu mới."` và `"Vui lòng xác nhận mật khẩu mới."`. Nhập `Pass123` báo `"Mật khẩu phải có ít nhất 8 ký tự."`. Nhập lệch `Password123` / `Password456` báo `"Mật khẩu nhập lại không khớp."`. | **Pass** | Mới (UC-02.1). |

### UC-10 — Check In Ticket (Soát vé điện tử tại rạp)

| Case ID | Tên ca kiểm thử | Kết quả thực tế | Status | Ghi chú |
|---|---|---|---|---|
| `UC10-UI01` | Soát vé hợp lệ bằng mã vé ngắn và bằng chuỗi QR token đầy đủ | Đăng nhập `staff@cinego.vn` tự chuyển về `/staff/check-in`. Nhập mã `TKA3C3231E0FC43DB6` (D5): hiện thẻ xanh `"Hợp lệ – mời vào"`, ghế `D5 · VIP`, `Avengers: Doomsday`, `10:00 · Thứ 4, 23/12/2026`, `[DEMO] CineGo Landmark 81 — Phòng 1`, `"Đã cho vào: 1 khách"`. Nhập `qr_token` của D6: hiện thẻ xanh ghế `D6 · VIP`, `"Đã cho vào: 2 khách"`, lịch sử có đủ 2 lượt. | **Pass** | Mới (UC-10). |
| `UC10-UI02` | Từ chối vé đã được sử dụng (check-in trùng) | Nhập lại mã `TKA3C3231E0FC43DB6`: hiện thẻ vàng `"Vé đã được sử dụng"` / `"Đã soát lúc 22/12/2026 00:44."`, bộ đếm `"Đã cho vào: 2 khách"` không tăng. | **Pass** | Mới (UC-10). |
| `UC10-UI03` | Từ chối mã sai định dạng, mã không tồn tại và vé hết hạn | `AB` → `"Không cho vào"` / `"Mã nhập vào không đúng định dạng."`. `TKINVALID999999` → `"Không cho vào"` / `"Không tìm thấy vé. Mã QR hoặc mã vé không hợp lệ."`. `TKEXPIRED00001` → `"Không cho vào"` / `"Vé đã hết hạn: suất chiếu đã kết thúc."`. Bộ đếm giữ nguyên `2`. | **Pass** | Mới (UC-10). |
| `UC10-UI04` | Kiểm tra chặn vé sai suất chiếu (AF 14.2.2.3) và phân quyền truy cập `/staff/check-in` | Bước 1 **(FAIL)**: Giao diện `/staff/check-in` KHÔNG có dropdown/bộ chọn suất chiếu đang hoạt động (`comboboxCount = 0`) để gửi `showtime_id` chặn vé sai suất trước khi soát; vé ngày `23/12/2026 10:00` vẫn được cho vào kèm cảnh báo mềm `"Suất chiếu còn 33 giờ nữa mới bắt đầu..."`. Bước 2 (Pass): Guest truy cập `/staff/check-in` bị chuyển về `/login?redirect=%2Fstaff%2Fcheck-in`. Bước 3 (Pass): `customer1@cinego.vn` bị chặn với `"403 Forbidden / Không có quyền truy cập"`. | **Fail** | Mới (UC-10). Log lỗi `BUG-UC10-01`. |

### UC-11.1 — Manage Movies (Quản lý danh mục phim)

| Case ID | Tên ca kiểm thử | Kết quả thực tế | Status | Ghi chú |
|---|---|---|---|---|
| `UC11.1-UI01` | Admin thêm phim mới, tìm kiếm/lọc và đồng bộ lên trang chủ `/` | Đăng nhập `admin@cinego.vn` → vào `/admin/movies` → tạo phim `"Phim Kiểm Thử PA5"` (`Action`, `125 phút`, `English · T13`, `now_showing`). Tìm kiếm & lọc `"Đang chiếu"` hiển thị đúng 1 dòng. Mở `/` tab `"Đang chiếu 3"` thấy xuất hiện `"Phim Kiểm Thử PA5"`. | **Pass** | Mới (UC-11.1). Lưu ý nhỏ: đăng nhập Admin không có `?redirect=` chuyển về `/` thay vì `/admin`. |
| `UC11.1-UI02` | Sửa phim, kiểm tra modal cuộn không bị Footer/Navbar che, hủy chỉnh sửa và lưu | Mở modal `"Sửa"`, cuộn đến cuối (`Mô tả phim`, nút `"Hủy"` và `"Lưu thay đổi"`): Navbar (`y=0..64.66`) và Footer không hề che khuất modal, các nút bấm được bình thường. Đổi tạm `"Tam Thoi"` rồi bấm `"Hủy"` → mở lại vẫn là `"Phim Kiểm Thử PA5"`. Đổi thành `"Phim Kiểm Thử PA5 (Updated)"`, `135 phút`, `coming_soon` → lưu → F5 vẫn giữ đúng dữ liệu. | **Pass** | Mới (UC-11.1). Xác nhận bản sửa `AdminModal` portal hoạt động đúng. |
| `UC11.1-UI03` | Kiểm tra ràng buộc dữ liệu phim (tên trống, thời lượng 0/700, thời lượng thập phân `120.5`) | Tên trống báo `"Tên phim không được để trống."` (Pass). Thời lượng `0` và `700` báo `"Thời lượng phải từ 1 đến 600 phút."` (Pass). Nhập `"Phim Lỗi 422"` với thời lượng `120.5` **(FAIL)**: **crash trắng toàn bộ trang React** (`bodyLen=0`, `Objects are not valid as a React child` với keys `{type, loc, msg, input}`). Phải tải lại trang mới khôi phục được. | **Fail** | Mới (UC-11.1). Log lỗi nghiêm trọng `BUG-UC11.1-01`. |
| `UC11.1-UI04` | Ngừng chiếu phim (soft delete `inactive`) và kiểm tra phân quyền truy cập `/admin/movies` | Bấm `"Ngừng chiếu"` → `"Xác nhận"`: phim đổi sang badge `"Ngừng chiếu"` và vẫn còn trong bảng Admin; mở `/` kiểm tra cả 2 tab `"Đang chiếu 2"` và `"Sắp chiếu 1"` đều đã ẩn. Tài khoản `staff` và `customer` truy cập `/admin/movies` đều bị chặn `"403 Forbidden"`. | **Pass** | Mới (UC-11.1). |

### UC-11.2 — Manage Cinemas, Rooms & Seat Layouts (Quản lý cụm rạp, phòng chiếu & sơ đồ ghế)

| Case ID | Tên ca kiểm thử | Kết quả thực tế | Status | Ghi chú |
|---|---|---|---|---|
| `UC11.2-UI01` | Thêm mới cụm rạp, thêm phòng chiếu và chỉnh sửa tên phòng | Tạo cụm rạp `"CineGo Test Q7"` (`100 Nguyễn Văn Linh, Q.7`). Tạo phòng `"Hall IMAX Test"` (`IMAX`, `4 hàng × 6 cột`), sửa tên thành `"Hall IMAX Test 2"` và lưu. Nhấn F5 xác nhận cả rạp và phòng đều được lưu bền vững. | **Pass** | Mới (UC-11.2). |
| `UC11.2-UI02` | Khởi tạo sơ đồ ghế hàng loạt, chỉnh lưới ghế (tắt `A1`) và sửa thông tin từng ghế (`B2`) | Khởi tạo nhanh `Hall IMAX Test 2` (VIP từ hàng `C` +25.000đ, Couple hàng cuối +50.000đ) sinh đúng 24 ghế. Vào `"Chỉnh sửa sơ đồ"`, bỏ ghế `A1` và `"Lưu sơ đồ"` → `A1` chuyển `inactive`. Chọn `B2` đổi sang `vip`, phụ thu `30000`, `inactive` → cập nhật thành công (`B2 (vip, +30.000 ₫)`). | **Pass** | Mới (UC-11.2). |
| `UC11.2-UI03` | Ràng buộc trong modal rạp/phòng (để trống, trùng tên phòng 409, ngừng rạp đang có suất chiếu 409) | Cả 3 thao tác (để trống rạp → `"Tên rạp và địa chỉ không được để trống."`; trùng tên `"Hall IMAX Test 2"` → `"A hall with this name already exists in the cinema"`; đặt `inactive` cho `[DEMO] CineGo Landmark 81` → `"Cancel upcoming showtimes before deactivating this cinema"`) đều bị ẩn hoàn toàn: thông báo lỗi **render ở trang chính phía sau lớp backdrop mờ của modal**, KHÔNG hiện bên trong modal. | **Fail** | Mới (UC-11.2). Log lỗi `BUG-UC11.2-01`. |
| `UC11.2-UI04` | Chặn sửa ghế đã bán vé, chặn thu hẹp phòng đang có vé và kiểm tra phân quyền `/admin/cinemas` | Sửa ghế `D5` đã có vé → banner trên trang hiện `"Cannot modify or deactivate a seat with an active hold or ticket"` (Pass). Thu hẹp số cột `Hall 1` từ `10` → `4` **(FAIL)**: modal không đóng và không có thông báo lỗi bên trong; lỗi `"Cannot shrink the hall layout while an affected seat has an active hold or ticket"` bị ẩn sau backdrop modal. `customer1@cinego.vn` vào `/admin/cinemas` bị chặn `"403 Forbidden"` (Pass). | **Fail** | Mới (UC-11.2). Log lỗi `BUG-UC11.2-01`. |

### UC-11.3 — Manage Showtimes (Quản lý suất chiếu)

| Case ID | Tên ca kiểm thử | Kết quả thực tế | Status | Ghi chú |
|---|---|---|---|---|
| `UC11.3-UI01` | Tạo suất chiếu với bộ chọn 24h giờ VN, nút tự tính (+15p) và lọc danh sách | Tạo suất cho `Spider-Man: Brand New Day (145p)` tại `CineGo Test Q7 · Hall IMAX Test 2` ngày `28/12/2026`, `14h00`, bấm `"Tự tính (+15p dọn phòng)"` → tự điền `16h40` và hiện `"28/12/2026 14:00 → 28/12/2026 16:40 (160 phút · Phim 145 phút + 15 phút dọn phòng)"`, giá `85000`. Lưu và lọc đúng rạp/phim/trạng thái hiển thị `0 / 22 · scheduled`. | **Pass** | Mới (UC-11.3). |
| `UC11.3-UI02` | Ràng buộc thời gian (end ≤ start, ngắn hơn phim, trùng giờ 409) và giá vé âm (`-50000`) | `14h00 → 13h00` báo `"Thời gian kết thúc phải sau thời gian bắt đầu."` (Pass). `14h00 → 15h30` báo `"Thời lượng suất chiếu (90 phút) ngắn hơn thời lượng phim (145 phút)..."` (Pass). `15h00 → 18h00` báo `"Showtime overlaps an existing screening in this hall"` (Pass). Nhập `19h00 → 21h40` với giá `-50000` **(FAIL)**: **crash trắng toàn bộ trang React** (`bodyLen=0`, `Objects are not valid as a React child` với keys `{type, loc, msg, input, ctx}`). | **Fail** | Mới (UC-11.3). Log lỗi nghiêm trọng `BUG-UC11.3-01`. |
| `UC11.3-UI03` | Sửa suất chiếu trống (kiểm tra hiển thị 24h giờ VN) và hủy suất chiếu trống | Mở `"Sửa"` suất `28/12/2026 14:00`: bộ chọn hiển thị chuẩn `14h / 00p → 16h / 40p` (không còn lỗi `SA/CH`). Đổi sang `18h00 → 20h40`, giá `105.000 ₫` và lưu thành công. Bấm `"Hủy suất"` → `"Xác nhận hủy"`: suất đổi badge sang `cancelled` và ẩn nút hủy. | **Pass** | Mới (UC-11.3). |
| `UC11.3-UI04` | Chặn sửa lịch / hủy suất chiếu đã có vé và kiểm tra phân quyền `/admin/showtimes` | Suất `Avengers: Doomsday` (`2 / 55` ghế đã bán): sửa giờ `10 → 11` hiện đúng lỗi 409 trong modal `"Cannot change movie, hall, or schedule of a showtime that already has bookings"` (Pass). Bấm `"Hủy suất"` → `"Xác nhận hủy"` **(FAIL)**: lỗi im lặng hoàn toàn, không hiện bất kỳ thông báo lỗi nào trên modal hay trang chính, modal xác nhận bị kẹt mở. `staff@cinego.vn` vào `/admin/showtimes` bị chặn `"403 Forbidden"` (Pass). | **Fail** | Mới (UC-11.3). Log lỗi `BUG-UC11.3-02`. |

---

## 3. Báo cáo lỗi (Bug Report)

| Mã lỗi | Use Case / Case | Mức độ | Mô tả lỗi | Vị trí code / Nguyên nhân gốc | Đề xuất khắc phục |
|---|---|---|---|---|---|
| `BUG-UC02.1-01` | `UC-02.1` (`UC02.1-UI03`) | Medium | Khi nhập reset token ngắn hơn 32 ký tự, API trả HTTP 422 dạng mảng Pydantic; UI không hiện lỗi và console ném `TypeError: detail.toLowerCase is not a function`. | `frontend/src/pages/ResetPasswordPage.tsx:71-72` đọc thẳng `err?.response?.data?.detail` (array) thay vì `err?.message` đã chuẩn hóa từ `client.ts`. | Sử dụng `err?.message` hoặc kiểm tra `typeof detail === 'string'` trước khi gọi `.toLowerCase()`. |
| `BUG-UC10-01` | `UC-10` (`UC10-UI04`) | Medium | Trang `/staff/check-in` không có bộ chọn suất chiếu đang hoạt động để truyền `showtime_id` vào `POST /staff/check-in`, nên không chặn được vé sai suất chiếu trước khi check-in (UC-10 AF 14.2.2.3). | `frontend/src/pages/StaffCheckInPage.tsx` và `frontend/src/api/staff.ts` chưa có UI dropdown chọn suất chiếu từ `GET /staff/showtimes` và chưa gửi `showtime_id`. | Thêm bộ chọn suất chiếu hiện tại (lấy từ `/staff/showtimes`) và gửi kèm `showtime_id` trong payload soát vé. |
| `BUG-UC11.1-01` | `UC-11.1` (`UC11.1-UI03`) | **Critical** | Nhập thời lượng số thập phân (`120.5`) làm crash trắng toàn bộ màn hình React (`Objects are not valid as a React child`). | `frontend/src/pages/admin/AdminMoviesPage.tsx:112` gán mảng object Pydantic 422 từ `err?.response?.data?.detail` vào `formError` rồi render trực tiếp `{formError}`. | Kiểm tra `Number.isInteger(duration)` phía FE và dùng chuỗi lỗi đã chuẩn hóa `err?.message` (từ `apiClient` interceptor). |
| `BUG-UC11.2-01` | `UC-11.2` (`UC11.2-UI03`, `UC11.2-UI04`) | High | Toàn bộ lỗi validation và HTTP 409 khi tạo/sửa rạp và phòng chiếu (để trống, trùng tên phòng, ngừng rạp có suất, thu hẹp phòng có vé) đều render phía sau lớp backdrop mờ của modal nên người dùng không nhìn thấy khi modal đang mở. | `frontend/src/pages/admin/AdminCinemasPage.tsx` dùng chung state `actionError` render ở đầu trang chính thay vì hiển thị alert bên trong `AdminModal` của Cinema/Hall. | Tách `cinemaError` và `hallError` riêng và render alert trực tiếp bên trong từng `AdminModal`. |
| `BUG-UC11.3-01` | `UC-11.3` (`UC11.3-UI02`) | **Critical** | Nhập giá vé âm (`-50000`) làm crash trắng toàn bộ màn hình React (`Objects are not valid as a React child`). | `frontend/src/pages/admin/AdminShowtimesPage.tsx:216` gán mảng object Pydantic 422 từ `err?.response?.data?.detail` vào `formError` rồi render trực tiếp `{formError}`. | Kiểm tra `Number(basePrice) >= 0` phía FE và chuẩn hóa lỗi bằng `err?.message` thay vì render thẳng `err?.response?.data?.detail`. |
| `BUG-UC11.3-02` | `UC-11.3` (`UC11.3-UI04`) | High | Bấm xác nhận hủy suất chiếu đã bán vé (`2 / 55`) thất bại im lặng (HTTP 409), không hiển thị thông báo lỗi và modal xác nhận bị kẹt mở. | `frontend/src/pages/admin/AdminShowtimesPage.tsx:219-225` — `cancelMutation` thiếu handler `onError` và modal xác nhận không có vùng hiển thị lỗi. | Thêm `cancelError` state + `onError` cho `cancelMutation` và hiển thị thông báo lỗi ngay trong modal xác nhận hủy. |

> **Nhận xét kỹ thuật chung:** Interceptor trong `frontend/src/api/client.ts:68-84` đã chuẩn hóa mảng 422 của FastAPI thành chuỗi `err.message`, nhưng các trang (`ResetPasswordPage`, `AdminMoviesPage`, `AdminShowtimesPage`, và trước đó là `AdminFoodPage` ở `BUG-UC11.4-01`) lại đọc trực tiếp `err?.response?.data?.detail`, gây ra hàng loạt lỗi crash/TypeError cùng một nguyên nhân gốc.
