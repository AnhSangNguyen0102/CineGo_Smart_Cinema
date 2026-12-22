# TASKS — Kế hoạch sửa toàn bộ lỗi phát hiện từ kiểm thử PA5 (`CineGo_Smart_Cinema`)

> **Mục tiêu:** Tài liệu hướng dẫn chi tiết cho agent thực thi để sửa dứt điểm **toàn bộ các lỗi được phát hiện** trong đợt kiểm thử PA5 (gồm 6 lỗi trực tiếp từ 5 UC vừa kiểm thử tại [PA5_Test_Report_5_UCs.md](PA5_Test_Report_5_UCs.md) và các lỗi còn tồn đọng đã ghi nhận trên SharePoint `test-cases.xlsx`).
>
> **Quy tắc thực thi:**
> - Không phá vỡ API contract hoặc các unit/integration tests hiện có.
> - Sau khi sửa xong, **bắt buộc** viết regression tests và chạy toàn bộ bộ kiểm thử ở cuối tài liệu (`pytest`, `npm run build`, `npm test -- --run`).
> - Trên Windows sandbox, nếu `pytest` bị treo do `anyio`/`TestClient` socketpair, chạy `pytest` ngoài sandbox (`BypassSandbox: true`).

---

## Tổng quan 8 Tasks

| # | Mức độ | Mã lỗi | Tóm tắt lỗi | File chính bị ảnh hưởng |
| :---: | :---: | :--- | :--- | :--- |
| **1** | **Critical** | `BUG-UC11.1-01`, `BUG-UC11.3-01`, `BUG-UC11.4-01`, `BUG-UC02.1-01` | Render trực tiếp mảng object HTTP 422 từ FastAPI (`err?.response?.data?.detail`) gây **crash trắng trang React** hoặc `TypeError: detail.toLowerCase is not a function`; thiếu validate client-side cho số thập phân/số âm/token ngắn | `frontend/src/utils/errors.ts` *(mới)*, `ResetPasswordPage.tsx`, `ProfilePage.tsx`, `AdminMoviesPage.tsx`, `AdminShowtimesPage.tsx`, `AdminFoodPage.tsx`, `AdminCinemasPage.tsx`, `AdminOrdersPage.tsx`, `AdminUsersPage.tsx` |
| **2** | **High** | `BUG-UC11.2-01` | Toàn bộ lỗi validation & HTTP 409 khi tạo/sửa rạp và phòng chiếu bị **ẩn sau backdrop mờ của modal** | `frontend/src/pages/admin/AdminCinemasPage.tsx` |
| **3** | **High** | `BUG-UC11.3-02` | Hủy suất chiếu đã có vé bán (`2 / 55`) thất bại im lặng (HTTP 409), không hiện thông báo lỗi và modal bị kẹt mở | `frontend/src/pages/admin/AdminShowtimesPage.tsx` |
| **4** | **Medium** | `BUG-UC10-01` | `/staff/check-in` thiếu bộ chọn suất chiếu đang hoạt động (`showtime_id`) để chặn vé sai suất trước khi check-in (UC-10 AF 14.2.2.3) | `frontend/src/api/staff.ts`, `frontend/src/pages/StaffCheckInPage.tsx` |
| **5** | **Medium** | `BUG-UC11.4-02` | `openEditVoucher` gán `setVEndsLocal('')` làm **mất hạn sử dụng (`ends_at`)** hiện có của voucher khi sửa | `frontend/src/pages/admin/AdminFoodPage.tsx` |
| **6** | **Medium** | `BUG-UC12-01` | Khi lọc khoảng ngày không hợp lệ (`date_from > date_to`), Dashboard hiển thị nhầm hộp lỗi API `"Không thể tải dữ liệu Dashboard."` | `frontend/src/pages/admin/AdminDashboardPage.tsx` |
| **7** | **Medium** | `BUG-UC04-01`, `BUG-UC04-02` | `/cinemas` không xử lý `isError` (hiển thị nhầm `"0 cụm rạp"` khi API sập); lỗi UI nhỏ tên phòng `Hall 1/2` và badge `"Đang mở cửa"` xuống dòng | `frontend/src/pages/CinemasPage.tsx` |
| **8** | **Low** | *(Ghi chú UC-11.1 / UC-12)* | Đăng nhập Admin không có `?redirect=` chuyển về `/` thay vì `/admin` | `frontend/src/pages/LoginPage.tsx` |

*(Ngoài ra có thể cân nhắc xử lý thêm nếu còn thời gian: `BUG-UC03-01` trong `frontend/src/api/catalog.ts` và warning nhỏ React `fetchPriority` trong Hero slide.)*

---

## Task 1 — Chuẩn hóa xử lý lỗi API 422 & bổ sung validation phía Frontend *(Critical)*

**Mã lỗi liên quan:** `BUG-UC11.1-01`, `BUG-UC11.3-01`, `BUG-UC11.4-01`, `BUG-UC02.1-01` *(+ phòng ngừa tương tự ở `ProfilePage`, `AdminCinemasPage`, `AdminOrdersPage`, `AdminUsersPage`)*

### 1.1 Nguyên nhân gốc rễ
- `frontend/src/api/client.ts:68-84` **đã chuẩn hóa** lỗi FastAPI (kể cả mảng 422 Pydantic `[{type, loc, msg, input, ctx}]`) thành chuỗi `wrappedError.message`, nhưng **giữ nguyên** `wrappedError.response = error.response`.
- Tuy nhiên, nhiều trang lại ưu tiên đọc `err?.response?.data?.detail` trước `err?.message`:
  - `AdminMoviesPage.tsx:112`, `AdminShowtimesPage.tsx:216`, `AdminFoodPage.tsx:84, 118` truyền thẳng mảng object vào React state `formError` rồi render `<span>{formError}</span>` → **crash trắng toàn bộ trang React** (`Objects are not valid as a React child`).
  - `ResetPasswordPage.tsx:71-72` gọi `detail.toLowerCase()` lên mảng → ném `TypeError: detail.toLowerCase is not a function`, không hiển thị thông báo lỗi trên UI.
- Ngoài ra, một số form thiếu kiểm tra client-side cơ bản (`Number.isInteger`, `>= 0`, `<= 100`, độ dài token) nên để lọt input không hợp lệ lên backend.

### 1.2 Hướng dẫn sửa chi tiết
1. **Tạo helper dùng chung `frontend/src/utils/errors.ts`:**
   ```ts
   export function extractApiErrorMessage(err: unknown, fallback: string): string {
     const e = err as {
       message?: unknown;
       response?: { data?: { detail?: unknown } };
     } | null;

     const detail = e?.response?.data?.detail;
     if (typeof detail === 'string' && detail.trim()) {
       return detail;
     }
     if (Array.isArray(detail)) {
       const messages = detail
         .map((item) => {
           if (typeof item === 'string') return item;
           if (item && typeof item === 'object' && 'msg' in item) {
             const loc = Array.isArray((item as { loc?: unknown }).loc)
               ? (item as { loc: unknown[] }).loc.filter((p) => p !== 'body').join('.')
               : '';
             const msg = String((item as { msg: unknown }).msg);
             return loc ? `${loc}: ${msg}` : msg;
           }
           return '';
         })
         .filter(Boolean);
       if (messages.length > 0) return messages.join(', ');
     }
     if (typeof e?.message === 'string' && e.message.trim()) {
       return e.message;
     }
     return fallback;
   }
   ```

2. **Thay toàn bộ pattern `err?.response?.data?.detail || ...` bằng `extractApiErrorMessage(err, '...')` tại:**
   - `frontend/src/pages/ResetPasswordPage.tsx` (dòng `71-76`):
     ```ts
     const detail = extractApiErrorMessage(err, '');
     if (!detail || detail.toLowerCase().includes('invalid or expired reset token')) {
       setServerError('Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
     } else {
       setServerError(detail);
     }
     ```
   - `frontend/src/pages/ProfilePage.tsx` (dòng `222-226` và `246`).
   - `frontend/src/pages/admin/AdminMoviesPage.tsx` (dòng `112`).
   - `frontend/src/pages/admin/AdminCinemasPage.tsx` (dòng `196`, `241`, `252`, `276`, `303`, `321`).
   - `frontend/src/pages/admin/AdminShowtimesPage.tsx` (dòng `216`).
   - `frontend/src/pages/admin/AdminFoodPage.tsx` (dòng `84`, `118`).
   - `frontend/src/pages/admin/AdminOrdersPage.tsx` (dòng `49` và `120`).
   - `frontend/src/pages/admin/AdminUsersPage.tsx` (dòng `55`).

3. **Bổ sung validation client-side còn thiếu:**
   - `frontend/src/pages/admin/AdminMoviesPage.tsx` (dòng `80-84`):
     - Thêm `!Number.isInteger(duration)` vào điều kiện kiểm tra thời lượng (từ chối `120.5` với thông báo `"Thời lượng phải là số nguyên từ 1 đến 600 phút."`).
   - `frontend/src/pages/admin/AdminShowtimesPage.tsx` (dòng `195-202`):
     - Parse `const price = Number(basePrice);` và chặn nếu `!Number.isFinite(price) || price < 0` (`"Giá vé cơ bản phải lớn hơn hoặc bằng 0."`).
   - `frontend/src/pages/admin/AdminFoodPage.tsx` (dòng `64-111`):
     - Món bắp nước: chặn `price < 0`, `stock < 0`, hoặc `!Number.isInteger(stock)`.
     - Voucher: chặn `value <= 0`, chặn `vType === 'percent' && value > 100`, chặn `min_order < 0`, `max_discount < 0`, và chặn `usage_limit < 0`.
   - `frontend/src/pages/ResetPasswordPage.tsx` (dòng `38-40`):
     - Với `token.trim().length < 32`, vẫn cho phép hiển thị rõ `"Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn."` (không ném `TypeError`).
   - `frontend/src/pages/ProfilePage.tsx` (dòng `136-155`):
     - Kiểm tra `phone.trim().length <= 32` và `currentPassword.length >= 8` khi đổi mật khẩu.

### 1.3 Tiêu chí nghiệm thu
- Nhập `120.5` ở `/admin/movies` → báo lỗi rõ ràng, **không crash trắng trang**.
- Nhập `-50000` ở `/admin/showtimes` → báo lỗi rõ ràng, **không crash trắng trang**.
- Nhập tên trống/giá âm ở `/admin/food` hoặc voucher phần trăm `> 100%` → báo lỗi rõ ràng, **không crash trắng trang**.
- Nhập `INVALID_TOKEN_123` ở `/reset-password` → hiện thông báo `"Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn."`, console sạch không có `TypeError`.

---

## Task 2 — Hiển thị lỗi ngay bên trong modal trên `/admin/cinemas` *(High)*

**Mã lỗi liên quan:** `BUG-UC11.2-01`

### 2.1 File liên quan
- `frontend/src/pages/admin/AdminCinemasPage.tsx` (state dòng `133`, mutations dòng `177-242`, modal Cinema dòng `917-976`, modal Hall dòng `978-1048`).

### 2.2 Nguyên nhân gốc rễ
- `AdminCinemasPage.tsx` dùng chung một state `actionError` và chỉ render banner ở đầu trang chính (dòng `354`). Khi `cinemaModal` hoặc `hallModal` mở qua portal `AdminModal` (`z-[100]`), mọi lỗi validation/HTTP 409 đều nằm **sau lớp backdrop mờ** nên người dùng không thấy.

### 2.3 Hướng dẫn sửa chi tiết
1. Thêm 2 state lỗi riêng cho modal:
   ```ts
   const [cinemaError, setCinemaError] = useState<string | null>(null);
   const [hallError, setHallError] = useState<string | null>(null);
   ```
2. Reset lỗi tương ứng (`setCinemaError(null)` / `setHallError(null)`) mỗi khi mở hoặc đóng `cinemaModal` / `hallModal`, và khi mutation `onSuccess`.
3. Trong `cinemaMutation.onError`: gọi `setCinemaError(extractApiErrorMessage(err, 'Không thể lưu cụm rạp.'))`.
4. Trong `hallMutation.onError`: gọi `setHallError(extractApiErrorMessage(err, 'Không thể lưu phòng chiếu.'))`.
5. Render alert đỏ `<AlertCircle>` ngay đầu nội dung bên trong `<AdminModal isOpen={cinemaModal} ...>` (trước dòng `943`) và `<AdminModal isOpen={hallModal} ...>` (trước dòng `1004`):
   ```tsx
   {cinemaError && (
     <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
       <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
       <span>{cinemaError}</span>
     </div>
   )}
   ```
   *(Tương tự với `hallError` bên trong Hall modal.)*

### 2.4 Tiêu chí nghiệm thu
- Để trống tên/địa chỉ trong `"Thêm cụm rạp"`, tạo trùng tên phòng (409), ngừng rạp đang có suất chiếu (409), và thu hẹp phòng đang có vé (10 → 4 cột, 409) đều hiển thị thông báo lỗi đỏ **ngay bên trong modal đang mở**.

---

## Task 3 — Hiển thị lỗi khi hủy suất chiếu đã bán vé trên `/admin/showtimes` *(High)*

**Mã lỗi liên quan:** `BUG-UC11.3-02`

### 3.1 File liên quan
- `frontend/src/pages/admin/AdminShowtimesPage.tsx` (`cancelMutation` dòng `219-225`, modal `"Xác nhận hủy suất chiếu"` dòng `591-625`).

### 3.2 Nguyên nhân gốc rễ
- `cancelMutation` thiếu handler `onError`, và modal `"Xác nhận hủy suất chiếu"` không có vùng hiển thị lỗi. Khi backend trả HTTP 409 `"Cannot cancel a showtime with issued tickets"`, UI im lặng hoàn toàn và modal bị kẹt mở.

### 3.3 Hướng dẫn sửa chi tiết
1. Thêm state `const [cancelError, setCancelError] = useState<string | null>(null);`.
2. Reset `setCancelError(null)` khi mở `setConfirmCancel(st)` và khi đóng modal (`onClose` / nút `"Đóng"`).
3. Cập nhật `cancelMutation`:
   ```ts
   const cancelMutation = useMutation({
     mutationFn: (id: string) => cancelAdminShowtime(id),
     onSuccess: () => {
       queryClient.invalidateQueries({ queryKey: ['admin-showtimes'] });
       queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
       setCancelError(null);
       setConfirmCancel(null);
     },
     onError: (err: unknown) => {
       const msg = extractApiErrorMessage(err, 'Không thể hủy suất chiếu này.');
       if (msg.toLowerCase().includes('issued tickets')) {
         setCancelError('Không thể hủy suất chiếu đã có vé phát hành.');
       } else {
         setCancelError(msg);
       }
     },
   });
   ```
4. Render hộp lỗi `<AlertCircle>` ngay bên trong modal `"Xác nhận hủy suất chiếu"` (trước dòng `619`) khi `cancelError` khác `null`.

### 3.4 Tiêu chí nghiệm thu
- Bấm `"Hủy suất"` → `"Xác nhận hủy"` trên suất đã bán vé (`2 / 55`) hiển thị rõ `"Không thể hủy suất chiếu đã có vé phát hành."` trong modal và cho phép đóng modal bình thường.

---

## Task 4 — Bổ sung chọn suất chiếu đang hoạt động trên `/staff/check-in` *(Medium)*

**Mã lỗi liên quan:** `BUG-UC10-01`

### 4.1 File liên quan
- `frontend/src/api/staff.ts` (dòng `16-24`).
- `frontend/src/pages/StaffCheckInPage.tsx`.
- Backend đã hỗ trợ sẵn `GET /api/v1/staff/showtimes` và field `showtime_id` tùy chọn trong `POST /api/v1/staff/check-in` (`backend/app/routers/tickets.py:97-98, 134`).

### 4.2 Nguyên nhân gốc rễ
- `StaffCheckInPage.tsx` chưa có dropdown chọn suất chiếu và `checkInTicket` không gửi `showtime_id`, nên vé thuộc suất chiếu khác (vd ngày mai `23/12/2026 10:00`) vẫn được cho vào ngay thay vì bị chặn theo UC-10 AF 14.2.2.3.

### 4.3 Hướng dẫn sửa chi tiết
1. Trong `frontend/src/api/staff.ts`:
   - Thêm hàm `listStaffShowtimes()`: gọi `GET /staff/showtimes` trả `ShowtimeOut[]`.
   - Cập nhật `toCheckInPayload(input: string, showtimeId?: string)` và `checkInTicket(input: string, showtimeId?: string)`: nếu `showtimeId` khác rỗng, đính kèm `showtime_id: showtimeId` vào request body.
2. Trong `frontend/src/pages/StaffCheckInPage.tsx`:
   - Gọi `useQuery(['staff-showtimes'], listStaffShowtimes)`.
   - Thêm state `const [selectedShowtimeId, setSelectedShowtimeId] = useState<string>('');`.
   - Thêm `<select>` nhãn `"Suất chiếu đang soát"` phía trên khung Quét QR / Nhập mã vé:
     - Option mặc định `value=""`: `"Tất cả suất chiếu (không lọc theo suất)"` (giữ tương thích ngược cho các test cũ không truyền `showtime_id`).
     - Các option còn lại từ `staffShowtimes`: `${formatVietnamDateTime(st.start_at)} · ${st.movie_title} — ${st.cinema_name} (${formatHallName(st.hall_name)})`.
   - Truyền `selectedShowtimeId || undefined` vào `checkInTicket(input, selectedShowtimeId || undefined)`.

### 4.4 Tiêu chí nghiệm thu
- Chọn một suất chiếu cụ thể, sau đó quét/nhập mã vé thuộc **suất chiếu khác** → hiện thẻ đỏ `"Không cho vào"` / `"Vé không dành cho suất chiếu này."` (HTTP 409).
- Các test hiện có (`StaffCheckInPage.test.tsx`) vẫn pass 100%.

---

## Task 5 — Không làm mất hạn sử dụng (`ends_at`) khi sửa voucher *(Medium)*

**Mã lỗi liên quan:** `BUG-UC11.4-02`

### 5.1 File liên quan
- `frontend/src/pages/admin/AdminFoodPage.tsx` (`openEditVoucher` dòng `159-171` và `voucherMutation` dòng `87-119`).

### 5.2 Nguyên nhân gốc rễ
- Trong `openEditVoucher` (dòng `167`), code đang hardcode `setVEndsLocal('')`, khiến khi Admin bấm lưu sửa giá trị/trạng thái voucher, `endsIso` trở thành `null` và **xóa mất ngày hết hạn cũ**.

### 5.3 Hướng dẫn sửa chi tiết
1. Viết helper `isoToLocalInput(iso?: string | null): string` đổi ISO UTC sang định dạng `YYYY-MM-DDTHH:mm` theo múi giờ Việt Nam (`Asia/Ho_Chi_Minh`). *(Lưu ý: gửi lại bằng `new Date(\`${vEndsLocal}:00+07:00\`).toISOString()` khi lưu để không bị lệch múi giờ).*
2. Trong `openEditVoucher`: thay `setVEndsLocal('')` bằng `setVEndsLocal(isoToLocalInput(v.ends_at))`.

### 5.4 Tiêu chí nghiệm thu
- Sửa một voucher đã có `ends_at` (chỉ đổi `status` hoặc `usage_limit`) → input hạn sử dụng hiển thị đúng ngày giờ cũ, sau khi lưu `ends_at` vẫn được bảo toàn nguyên vẹn.

---

## Task 6 — Không hiển thị nhầm lỗi API khi khoảng ngày lọc Dashboard không hợp lệ *(Medium)*

**Mã lỗi liên quan:** `BUG-UC12-01`

### 6.1 File liên quan
- `frontend/src/pages/admin/AdminDashboardPage.tsx` (dòng `55-72` và `184-200`).

### 6.2 Nguyên nhân gốc rễ
- Khi `dateFrom > dateTo`, `dateRangeError` có giá trị làm `enabled: !dateRangeError` tắt query. `dashboard` lúc đó là `undefined`, khiến điều kiện `isError || !dashboard` ở dòng `189` luôn đúng và render nhầm hộp lỗi API `"Không thể tải dữ liệu Dashboard."`.

### 6.3 Hướng dẫn sửa chi tiết
1. Import `keepPreviousData` từ `@tanstack/react-query` và thêm `placeholderData: keepPreviousData` vào `useQuery(['admin-dashboard', ...])` (hoặc giữ kết quả trước đó khi `dateRangeError` bật).
2. Cập nhật nhánh render ở dòng `184-200`:
   - Nếu `dateRangeError && !dashboard`: render thông báo hướng dẫn người dùng chỉnh lại khoảng ngày (không báo lỗi API / không hiện nút `"Thử lại"`).
   - Nếu `dateRangeError && dashboard`: vẫn giữ hiển thị dữ liệu lần hợp lệ gần nhất bên dưới banner cảnh báo `dateRangeError` (đúng theo đặc tả UC-12 AF 20.2.2.2).

### 6.4 Tiêu chí nghiệm thu
- Chọn `date_from > date_to` → chỉ hiện banner lỗi khoảng ngày màu đỏ ở khu vực bộ lọc, **không** hiện `"Không thể tải dữ liệu Dashboard."`.

---

## Task 7 — Xử lý trạng thái lỗi API & tinh chỉnh UI trang `/cinemas` *(Medium)*

**Mã lỗi liên quan:** `BUG-UC04-01`, `BUG-UC04-02`

### 7.1 File liên quan
- `frontend/src/pages/CinemasPage.tsx` (dòng `21-32`, `198-211`, `232`, `279`).

### 7.2 Nguyên nhân gốc rễ
- Hai `useQuery` (`public-cinemas`, `public-showtimes`) bỏ qua `isError` và `refetch`, nên khi mất kết nối backend trang hiển thị nhầm `"Đang hoạt động: 0 cụm rạp"` và `"Không có suất chiếu phù hợp"`.
- Nhãn phòng dùng trực tiếp `slot.hall_name` (`Hall 1`) thay vì `formatHallName`, và badge `"Đang mở cửa"` thiếu `whitespace-nowrap shrink-0`.

### 7.3 Hướng dẫn sửa chi tiết
1. Destructure `isError: isCinemasError`, `refetch: refetchCinemas` và `isError: isShowtimesError`, `refetch: refetchShowtimes`.
2. Khi `isCinemasError || isShowtimesError`, render `<ErrorState onRetry={() => { refetchCinemas(); refetchShowtimes(); }} message="Không thể tải danh sách rạp và lịch chiếu. Vui lòng thử lại." />`.
3. Ở dòng `232`, thêm `whitespace-nowrap shrink-0` cho badge `"Đang mở cửa"`.
4. Ở dòng `279`, dùng `{formatHallName(slot.hall_name)}` (import `formatHallName` từ `../utils/formatters`).

### 7.4 Tiêu chí nghiệm thu
- Tắt backend và mở `/cinemas` → hiện thông báo lỗi kết nối kèm nút `"Thử lại"`, **không** báo `"0 cụm rạp"`.
- Badge `"Đang mở cửa"` hiển thị gọn trên 1 dòng; tên phòng hiển thị chuẩn `"Phòng 1"`, `"Phòng 2"`.

---

## Task 8 — Chuyển hướng mặc định về `/admin` sau khi Admin đăng nhập *(Low)*

### 8.1 File liên quan
- `frontend/src/pages/LoginPage.tsx` (dòng `38-55`, `94`).

### 8.2 Nguyên nhân gốc rễ
- Dòng `46-48` fallback về `'/'` khi không có `rawRedirect`, khiến biểu thức `explicitRedirect || getDefaultRouteForRole(response.user.role)` ở dòng `94` luôn nhận `'/'` (truthy) và bỏ qua `getDefaultRouteForRole('admin')` (`'/admin'`).

### 8.3 Hướng dẫn sửa chi tiết
- Đổi `explicitRedirect` thành `null` khi không có `rawRedirect` hợp lệ:
  ```ts
  const explicitRedirect =
    rawRedirect &&
    rawRedirect.startsWith('/') &&
    !rawRedirect.startsWith('//') &&
    !rawRedirect.startsWith('/login') &&
    !rawRedirect.startsWith('/register')
      ? rawRedirect
      : null;
  ```
- Cập nhật `useEffect` (dòng `53`) và `handleSubmit` (dòng `94`) dùng `explicitRedirect || getDefaultRouteForRole(...)`.

### 8.4 Tiêu chí nghiệm thu
- Đăng nhập `admin@cinego.vn` (không có `?redirect=`) → chuyển thẳng `/admin`.
- Đăng nhập `staff@cinego.vn` → chuyển thẳng `/staff/check-in`.
- Đăng nhập `customer1@cinego.vn` → chuyển thẳng `/`.

---

## Kế hoạch kiểm thử & Xác minh sau khi sửa

### 1. Regression Tests nên bổ sung
- `frontend/src/utils/errors.test.ts`: test `extractApiErrorMessage` với string detail, Pydantic 422 array detail, Error.message, và fallback.
- `frontend/src/pages/ResetPasswordPage.test.tsx`: nhập token `< 32` ký tự giả lập HTTP 422 array → hiển thị lỗi rõ ràng, không throw `TypeError`.
- `frontend/src/pages/StaffCheckInPage.test.tsx`: test chọn `showtime_id` và gửi kèm payload `POST /staff/check-in`.
- `frontend/src/pages/AdminDashboardPage.test.tsx`: test khi `dateFrom > dateTo` không hiện `"Không thể tải dữ liệu Dashboard."`.
- Cập nhật `frontend/src/pages/admin/AdminCinemasPage` / `AdminShowtimesPage` tests (nếu tạo thêm) cho modal error & `cancelMutation.onError`.

### 2. Lệnh bắt buộc chạy để nghiệm thu
```powershell
# 1. Backend tests (chạy với BypassSandbox: true trên Windows nếu cần)
Set-Location backend; python -m pytest -v

# 2. Frontend type-check & production build
Set-Location frontend; npm run build

# 3. Frontend unit/integration tests
Set-Location frontend; npm test -- --run
```

### 3. Re-test thủ công PA5 sau khi hoàn tất
- Chạy lại các ca từng Fail trên SharePoint `test-cases.xlsx`:
  - `UC02.1-UI03`, `UC10-UI04`, `UC11.1-UI03`, `UC11.2-UI03`, `UC11.2-UI04`, `UC11.3-UI02`, `UC11.3-UI04`, `UC04-UI04`, `UC11.4-UI02`, `UC11.4-UI03`, `UC11.4-UI04`, `UC12-UI03`.
- Cập nhật trạng thái sang `Pass` và ghi rõ bản vá trong cột `Remark`.
