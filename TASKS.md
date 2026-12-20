# TASKS — Sửa 5 lỗi Backend & Frontend (`CineGo_Smart_Cinema`)

> **Mục tiêu:** Tài liệu hướng dẫn chi tiết cho agent thực thi để sửa dứt điểm 5 lỗi được báo cáo sau khi tích hợp Admin Panel & các trang mới.
> **Quy tắc chung:**
> - Không phá vỡ các test hiện có; giữ tương thích ngược với API contract hiện hành.
> - Sau khi sửa xong, **bắt buộc** chạy đầy đủ bộ kiểm thử ở cuối tài liệu (`pytest`, `npm run build`, `npm test -- --run`).
> - Trên Windows sandbox, nếu `pytest` bị treo do `anyio`/`TestClient` socketpair, chạy lệnh pytest ngoài sandbox (`BypassSandbox: true`).

---

## Tổng quan 5 Tasks

| # | Mức độ | Lỗi | Khu vực ảnh hưởng |
| :---: | :---: | :--- | :--- |
| **1** | High | Ghế đã đặt nhưng Admin Dashboard không cập nhật số vé đã bán & tỷ lệ lấp đầy của các suất chiếu/phim | `backend/app/routers/admin.py`, `frontend/src/pages/admin/AdminDashboardPage.tsx`, `frontend/src/pages/CheckoutPage.tsx` |
| **2** | High | Popup sửa phim (và các modal Admin) bị Footer & Navbar đè lên khi cuộn | `frontend/src/components/admin/AdminLayout.tsx`, `AdminModal.tsx` (mới), toàn bộ `frontend/src/pages/admin/*.tsx` |
| **3** | High | Sửa suất chiếu báo lỗi sai *"Thời gian kết thúc phải sau thời gian bắt đầu"* (do input 12h `SA/CH`) + thiếu kiểm tra thời lượng suất chiếu khớp thời lượng phim | `frontend/src/pages/admin/AdminShowtimesPage.tsx`, `backend/app/routers/admin.py` |
| **4** | Medium | Các thể loại phim trong phần **Khám phá phim** bị che/cắt mất ở cạnh phải | `frontend/src/components/discovery/MovieDiscovery.tsx` |
| **5** | High | Không tải được danh sách đơn hàng tại `/admin/orders` (N+1 query bottleneck & thiếu UI xử lý lỗi) | `backend/app/routers/admin.py`, `backend/app/routers/orders.py`, `frontend/src/pages/admin/AdminOrdersPage.tsx` |

---

## Task 1 — Admin Dashboard không cập nhật số lượng vé đã bán & tỷ lệ lấp đầy

### 1.1 File liên quan
- `backend/app/routers/admin.py` (hàm `dashboard()`, dòng `931–1099`)
- `frontend/src/pages/admin/AdminDashboardPage.tsx` (dòng `55–71`)
- `frontend/src/pages/CheckoutPage.tsx` (hook xử lý sau khi thanh toán thành công)

### 1.2 Nguyên nhân gốc rễ (3 nguyên nhân)
1. **Sắp xếp & cắt danh sách sai ở `occ_rows` (`backend/app/routers/admin.py:1069–1070`):**
   - Hiện đang dùng `.order_by(Showtime.start_at.desc()).limit(15)`.
   - Vì `seed_demo` tạo rất nhiều suất chiếu ở 7+ ngày tới, 15 dòng đầu tiên luôn là các suất chiếu trống ở tương lai (`0 / N`), đẩy toàn bộ các suất chiếu hôm nay/ngày mai vừa có khách đặt vé ra khỏi bảng `showtime_occupancy`.
2. **Bỏ sót vé `expired` trong thống kê (`backend/app/routers/admin.py:993, 1031, 1049`):**
   - `Ticket.status.in_(("issued", "checked_in"))` loại mất các vé đã thanh toán nhưng suất chiếu đã kết thúc (vì `GET /tickets` tự động đổi vé quá giờ thành `expired`). Do đó số vé đã bán & tỷ lệ lấp đầy lịch sử bị sụt giảm.
3. **Sai định dạng query param ngày & cache React Query (`AdminDashboardPage.tsx:64–65`):**
   - Frontend gửi chuỗi ISO datetime đầy đủ (`new Date(\`${dateFrom}T00:00:00+07:00\`).toISOString()`) lên FastAPI vốn khai báo `date_from: date | None` và `date_to: date | None` → gây lỗi **HTTP 422** mỗi khi lọc theo ngày.
   - `useQuery(['admin-dashboard', ...])` không có `staleTime: 0` / `refetchOnMount: 'always'`, và `CheckoutPage.tsx` không `invalidateQueries` các cache Admin (`['admin-dashboard']`, `['admin-orders']`, `['admin-showtimes']`) sau khi thanh toán thành công.

### 1.3 Hướng dẫn sửa chi tiết
- **Backend (`backend/app/routers/admin.py`):**
  1. Ở `tickets_sold` (L993), `movie_ticket_counts` (L1031), và `showtime_sold_sq` (L1049): đổi điều kiện thành `Ticket.status.in_(("issued", "checked_in", "expired"))` (tức tính mọi vé đã bán & không bị hủy/hoàn; kiểm tra chắc chắn loại trừ `"cancelled"` / `"refunded"`).
  2. Ở `occ_rows` (L1069–1070): sắp xếp ưu tiên các suất **có vé đã bán lên trước**, sau đó theo thời gian bắt đầu tăng dần:
     ```python
     .order_by(func.coalesce(showtime_sold_sq.c.sold, 0).desc(), Showtime.start_at.asc())
     .limit(50)
     ```
     *(Có thể bổ sung thêm query param tùy chọn `only_booked: bool = False` nếu muốn lọc chỉ suất có vé).*
- **Frontend (`frontend/src/pages/admin/AdminDashboardPage.tsx`):**
  1. Gửi đúng định dạng `YYYY-MM-DD`:
     ```ts
     date_from: dateFrom || undefined,
     date_to: dateTo || undefined,
     ```
  2. Thêm `staleTime: 0` và `refetchOnMount: 'always'` vào `useQuery(['admin-dashboard', ...])`.
- **Frontend (`frontend/src/pages/CheckoutPage.tsx`):**
  1. Dùng `useQueryClient()` và sau khi `payOrder(...)` thành công (`status === 'succeeded'`), gọi:
     ```ts
     queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
     queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
     queryClient.invalidateQueries({ queryKey: ['admin-showtimes'] });
     queryClient.invalidateQueries({ queryKey: ['my-orders'] });
     ```

### 1.4 Tiêu chí nghiệm thu & Test
- Đặt & thanh toán 1 đơn mới (dù DB có >15 suất chiếu trống ở tương lai) → mở `/admin` phải thấy ngay:
  - `tickets_sold`, `occupancy_rate`, `top_movies` tăng lên tương ứng.
  - Suất chiếu vừa đặt xuất hiện ngay ở đầu bảng `showtime_occupancy` với đúng `sold / capacity` và thanh `%`.
- Lọc `date_from` / `date_to` trên Dashboard trả HTTP `200`, không báo 422.
- Viết thêm test trong `backend/tests/test_api.py` kiểm chứng cả 2 case trên.

---

## Task 2 — Popup sửa phim (và các modal Admin) bị Footer & Navbar đè lên khi cuộn

### 2.1 File liên quan
- `frontend/src/components/admin/AdminLayout.tsx` (dòng `49`, `51`, `117`)
- Tạo mới: `frontend/src/components/admin/AdminModal.tsx`
- Toàn bộ trang Admin có modal:
  - `frontend/src/pages/admin/AdminMoviesPage.tsx` (L283–285 và confirm modal)
  - `frontend/src/pages/admin/AdminCinemasPage.tsx`
  - `frontend/src/pages/admin/AdminShowtimesPage.tsx`
  - `frontend/src/pages/admin/AdminFoodPage.tsx`
  - `frontend/src/pages/admin/AdminOrdersPage.tsx`
  - `frontend/src/pages/admin/AdminUsersPage.tsx`

### 2.2 Nguyên nhân gốc rễ
- Trong `AdminLayout.tsx`:
  - Khối nội dung chính nằm trong `<div className="relative z-10 flex-1 ...">` — tạo một **CSS stacking context** cô lập ở mức `z-10`.
  - Ngay sau nó là `<div className="relative z-10"><Footer /></div>` nằm sau theo thứ tự DOM → `Footer` (và `Navbar` sticky) luôn vẽ **đè lên trên** mọi modal `fixed z-50` được render bên trong `{children}`.
- Ngoài ra, modal sửa phim trong `AdminMoviesPage.tsx` quá cao so với viewport laptop, thiếu `max-h-[90vh] flex flex-col` nên header/nút *"Lưu thay đổi"* dễ trôi khỏi khung nhìn.

### 2.3 Hướng dẫn sửa chi tiết
1. **Tạo component dùng chung `frontend/src/components/admin/AdminModal.tsx`:**
   - Render qua `createPortal(..., document.body)` với backdrop `fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4`.
   - Khóa cuộn nền (`document.body.style.overflow = 'hidden'`) khi mở và khôi phục trong cleanup của `useEffect`.
   - Hỗ trợ đóng bằng phím `Escape` và click backdrop.
   - Cấu trúc flex khóa chiều cao:
     - Card ngoài: `w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-cinema-border bg-cinema-surface shadow-2xl overflow-hidden`
     - **Header** (`shrink-0`): tiêu đề + nút `X`
     - **Body** (`flex-1 overflow-y-auto p-6`): nội dung form cuộn độc lập bên trong modal
     - **Footer** (`shrink-0 border-t border-cinema-border px-6 py-4`): nút *"Hủy"* / *"Lưu thay đổi"* luôn ghim rõ ràng
2. **Refactor toàn bộ modal** ở 6 trang Admin (`AdminMoviesPage`, `AdminCinemasPage`, `AdminShowtimesPage`, `AdminFoodPage`, `AdminOrdersPage`, `AdminUsersPage`) sang dùng `AdminModal`.
3. **Sửa `AdminLayout.tsx`:**
   - Hạ Footer wrapper từ `relative z-10` xuống `relative z-0` (hoặc giữ tách biệt) để không bao giờ che nội dung `main`.
   - *Lưu ý thêm (từ ảnh chụp màn hình 4):* ở màn hình nhỏ/trung bình, đảm bảo sidebar `<nav className="flex lg:flex-col ...">` không tạo thanh cuộn ngang dày xấu mắt (`no-scrollbar` hoặc thu gọn responsive sạch sẽ).

### 2.4 Tiêu chí nghiệm thu
- Mở popup **Cập nhật phim** trên `/admin/movies` ở cả viewport `1366×768` và `1440×900`:
  - Modal nằm hoàn toàn **trên** cả `Navbar` lẫn `Footer`, không bị đường đỏ/footer cắt ngang.
  - Nút *"Hủy"* và *"Lưu thay đổi"* luôn hiển thị cố định ở đáy modal khi cuộn nội dung form (đặc biệt trường *Mô tả phim* dài).
  - Nhấn `Esc` đóng được modal và khôi phục cuộn trang bình thường.

---

## Task 3 — Lỗi chỉnh sửa suất chiếu (nhầm `SA/CH` 12h) & Kiểm tra thời lượng suất chiếu khớp thời lượng phim

### 3.1 File liên quan
- `frontend/src/pages/admin/AdminShowtimesPage.tsx` (dòng `17–24`, `81–88`, `117–148`, `360–400`)
- `backend/app/routers/admin.py` (`update_showtime` dòng `568–632`, `create_showtime` dòng `635–683`)

### 3.2 Nguyên nhân gốc rễ (Quan sát trực tiếp từ ảnh lỗi)
1. **Input `<input type="datetime-local">` trên trình duyệt locale `vi-VN` hiển thị dạng 12 giờ (`SA`/`CH`):**
   - Trong ảnh chụp lỗi: *Giờ bắt đầu* = `29/12/2026 10:00 SA` (`10:00`), *Giờ kết thúc* = `29/12/2026 12:25 SA` (**tức `00:25` rạng sáng**, không phải `12:25` trưa!). Do đó `end_at <= start_at` là đúng thực tế nhưng cực kỳ dễ gây nhầm cho người dùng.
   - Hàm `toLocalDateTimeInput` dùng múi giờ trình duyệt thay vì khóa rõ theo múi giờ rạp `Asia/Ho_Chi_Minh` (`+07:00`).
2. **Thiếu kiểm tra thời lượng suất chiếu so với thời lượng phim:**
   - Cả Frontend lẫn Backend hiện chỉ kiểm tra `end_at > start_at`, **chưa** kiểm tra `(end_at - start_at) >= movie.duration_minutes`.

### 3.3 Hướng dẫn sửa chi tiết
- **Frontend (`frontend/src/pages/admin/AdminShowtimesPage.tsx`):**
  1. **Thay `<input type="datetime-local">` bằng input 24 giờ rõ ràng** (tránh hoàn toàn `SA/CH`):
     - Tách thành `<input type="date">` + cặp select 24h `HH` (`00`–`23`) và `mm` (`00`–`59`, step 1 hoặc 5 phút), HOẶC component helper nhỏ `DateTime24Input`.
     - Chuẩn hóa parse/format tường minh theo `Asia/Ho_Chi_Minh` (`+07:00`):
       - Hiển thị preview rõ ràng ngay dưới 2 ô giờ: vd. `29/12/2026 10:00 → 29/12/2026 12:40 (Tổng: 160 phút · Thời lượng phim: 145 phút + 15 phút dọn phòng)`.
       - Khi gửi lên API, tạo chuỗi ISO có timezone rõ ràng: `new Date(\`${dateStr}T${hh}:${mm}:00+07:00\`).toISOString()`.
  2. **Tự tính giờ kết thúc & nút tiện ích:**
     - Tự động cập nhật `end` = `start + movie.duration_minutes + 15 phút` khi đổi phim hoặc đổi giờ bắt đầu.
     - Thêm nút nhỏ *"Tự tính (+15p dọn phòng)"* cạnh nhãn Giờ kết thúc.
  3. **Validate phía Frontend trước khi submit:**
     - `endMs <= startMs` → *"Thời gian kết thúc phải sau thời gian bắt đầu."*
     - `durationMin < selectedMovie.duration_minutes` → *"Thời lượng suất chiếu (X phút) phải lớn hơn hoặc bằng thời lượng phim (Y phút)."*
- **Backend (`backend/app/routers/admin.py`):**
  1. Trong **cả `create_showtime` và `update_showtime`**, sau khi kiểm tra `end_at > start_at`, kiểm tra bắt buộc:
     ```python
     min_minutes = movie.duration_minutes
     actual_minutes = (end_at - start_at).total_seconds() / 60
     if actual_minutes < min_minutes:
         raise HTTPException(
             status_code=422,
             detail=f"Showtime duration ({int(actual_minutes)} min) must be at least the movie duration ({min_minutes} min)",
         )
     ```
     *(Lưu ý trong `update_showtime`: cần lấy `mv = db.get(Movie, new_movie_id)` kể cả khi không đổi `movie_id` để luôn kiểm tra thời lượng khi đổi `start_at`/`end_at`).*
  2. *(Tùy chọn cải thiện)* Nếu `update_showtime` gặp `has_tickets_or_orders`, hiển thị thông báo rõ ràng trong modal và disable/chú thích các trường không được phép sửa (phim, phòng, giờ) nhưng vẫn cho phép sửa `base_price` / `language`.

### 3.4 Tiêu chí nghiệm thu & Test
- Chỉnh sửa suất chiếu `Spider-Man: Brand New (145p)` lúc `10:00` → `12:40` (hoặc `12:25`) bằng input 24h: **lưu thành công**, không còn nhầm `12:25 SA`.
- Nhập `10:00` → `11:00` (60p < 145p): bị chặn ở **cả FE lẫn BE (HTTP 422)** với thông báo nêu rõ thời lượng phim.
- Thêm pytest kiểm thử `create_showtime` & `update_showtime` từ chối thời lượng nhỏ hơn `movie.duration_minutes` trong `backend/tests/test_api.py`.

---

## Task 4 — Các thể loại phim trong phần "Khám phá phim" bị che/cắt mất

### 4.1 File liên quan
- `frontend/src/components/discovery/MovieDiscovery.tsx` (dòng `74–167`)

### 4.2 Nguyên nhân gốc rễ
- Hàng chip thể loại đang dùng `overflow-x-auto no-scrollbar [mask-image:linear-gradient(to_right,#000_92%,transparent)]` mà **không có nút cuộn trái/phải** và không xuống dòng.
- Trên desktop dùng chuột (không có trackpad cuộn ngang), các thể loại sau `Gia đình` như `Kinh dị`, `Khoa học viễn tưởng`, ... bị làm mờ và cắt cụt sát cạnh ô `Mọi ngôn ngữ` (như ảnh chụp màn hình 1).

### 4.3 Hướng dẫn sửa chi tiết
- **Khuyến nghị triển khai (chọn 1 trong 2 phương án sạch, ưu tiên Phương án A):**
  - **Phương án A (Scroll arrows + dynamic edge mask):**
    - Gắn `ref` (`genreScrollRef`) vào container cuộn ngang của dãy chip thể loại.
    - Theo dõi state `canScrollLeft`, `canScrollRight` trên sự kiện `scroll` của container và `resize` của `window` (cũng cập nhật khi `genres` load xong).
    - Hiển thị nút tròn nhỏ `ChevronLeft` / `ChevronRight` (từ `lucide-react`) ở hai đầu khi `canScrollLeft` / `canScrollRight` là `true`; bấm nút sẽ cuộn mượt `scrollBy({ left: ±260, behavior: 'smooth' })`.
    - Chỉ áp dụng `mask-image` mờ cạnh trái/phải khi thực sự còn nội dung cuộn ở phía đó; thêm `pr-2` gọn để chip không dính sát nút `Mọi ngôn ngữ`.
  - **Phương án B (Multi-row `flex-wrap` + nút thu gọn trên desktop):** Cho phép chip xuống hàng gọn gàng trên desktop (`sm:flex-wrap`) và giữ cuộn ngang mượt trên mobile (`< sm`), kèm nút *"Xem thêm / Thu gọn"* nếu có > 10 thể loại.
- Đảm bảo 2 control bên phải (`Mọi ngôn ngữ`, `Mới cập nhật`) luôn có `shrink-0` và khoảng cách tách biệt rõ ràng với dãy chip.

### 4.4 Tiêu chí nghiệm thu
- Trên desktop `1280px`, `1440px` và mobile `375px`: **100% thể loại phim** đều nhìn thấy/cuộn tới được dễ dàng và bấm chọn được, không bị mờ cắt cụt chữ giữa từ (`Kinh...`).

---

## Task 5 — Không tải được danh sách đơn hàng tại `/admin/orders`

### 5.1 File liên quan
- `frontend/src/pages/admin/AdminOrdersPage.tsx` (dòng `17–99`)
- `backend/app/routers/admin.py` (`list_all_orders`, dòng `877–908`)
- `backend/app/routers/orders.py` (`_build_order_fields`, dòng `43–118`)

### 5.2 Nguyên nhân gốc rễ (2 nguyên nhân nghiêm trọng)
1. **Frontend nuốt lỗi API (`AdminOrdersPage.tsx:17–27, 89–99`):**
   - `useQuery` không destructure `isError`, `error`, `refetch`. Bất kỳ lỗi nào (`500`, timeout, `403`, mất kết nối) đều rơi vào default `orders = []` và hiển thị giả tạo *"Không có đơn hàng nào khớp bộ lọc."* khiến người dùng tưởng không có đơn hàng.
2. **N+1 Query cực nặng ở Backend (`admin.py:902–907` → `orders.py:43–77`):**
   - Frontend yêu cầu `page_size: 100`.
   - Với **mỗi** đơn hàng, `list_all_orders` gọi `_admin_order_response(db, order)` thực hiện **~7–10 truy vấn SQL tuần tự** (`OrderItem`, `SeatHold`, `Ticket`, `Seat`, `FoodItem`, `Showtime`, `Movie`, `Hall`, `Cinema`, `User`). Với 50–100 đơn trên Supabase Session Pooler → **500–1.000 round-trips tuần tự trong 1 request** gây chậm/timeout hoặc lỗi kết nối!
   - Ngoài ra `select(Order).join(User, Order.user_id == User.id)` dùng `INNER JOIN` (nên đổi sang `outerjoin` khi không có filter `q` để tránh sót đơn nếu dữ liệu user bất thường).

### 5.3 Hướng dẫn sửa chi tiết
- **Backend (`backend/app/routers/admin.py` & `orders.py`):**
  1. Trong `list_all_orders`: dùng `outerjoin(User, Order.user_id == User.id)` khi không tìm kiếm `q` (giữ điều kiện `or_(...)` khi có `q`).
  2. Viết hàm **batch-loader** `_batch_admin_order_responses(db: Session, orders: list[Order]) -> list[AdminOrderOut]` chỉ tốn **~6–8 truy vấn `IN (...)` cố định** bất kể có 10 hay 100 đơn:
     - Thu thập `order_ids`, `showtime_ids`, `user_ids`.
     - Query 1 lần: `OrderItem.order_id.in_(order_ids)`, `SeatHold.order_id.in_(order_ids)`, `Ticket.order_id.in_(order_ids)` (chỉ cho các đơn không có holds).
     - Query 1 lần: `Seat.id.in_(all_seat_ids)`, `FoodItem.id.in_(all_food_ids)`.
     - Query 1 lần: `Showtime.id.in_(showtime_ids)`, `Hall.id.in_(hall_ids)`, `Cinema.id.in_(cinema_ids)`, `Movie.id.in_(movie_ids)`, `User.id.in_(user_ids)`.
     - Ghép dictionary in-memory để build `list[AdminOrderOut]` (đảm bảo giữ đúng schema `AdminOrderOut`, gồm cả `seat_labels`, `item_name`, `movie_title`, `cinema_name`, `hall_name`, `showtime_start_at`, `user_email`, `user_full_name`).
- **Frontend (`frontend/src/pages/admin/AdminOrdersPage.tsx`):**
  1. Destructure `isError`, `error`, `refetch` từ `useQuery` và set `staleTime: 0, refetchOnMount: 'always'`.
  2. Nếu `isError === true`, hiển thị banner/card lỗi rõ ràng kèm message thực tế (`(error as any)?.response?.data?.detail || (error as any)?.message`) và nút **Thử lại** (`refetch()`).
  3. Giảm `page_size` mặc định từ `100` xuống `20` (hoặc thêm nút Trang trước / Trang sau đơn giản) để tải nhanh và gọn.

### 5.4 Tiêu chí nghiệm thu & Test
- Mở `/admin/orders` tải danh sách đơn hàng nhanh (< 1 giây trên Supabase), hiển thị đầy đủ đơn đã thanh toán & chờ thanh toán (kể cả đơn vừa đặt ở Task 1).
- Giả lập API `/admin/orders` trả lỗi `500` → UI hiển thị thông báo lỗi + nút *"Thử lại"*, **không** hiển thị nhầm *"Không có đơn hàng nào khớp bộ lọc."*.
- Kiểm tra `backend/tests/test_api.py` có test xác minh `GET /admin/orders` trả về đúng danh sách enriched (`seat_labels`, `item_name`, `movie_title`, `user_email`).

---

## Checklist xác minh cuối cùng trước khi bàn giao

1. **Backend:**
   ```powershell
   cd backend
   python -m pytest -v
   ```
   → Phải pass 100% (bao gồm test mới cho Task 1 Dashboard occupancy/date filter, Task 3 duration validation, Task 5 batch `GET /admin/orders`).
2. **Frontend Build & Tests:**
   ```powershell
   cd frontend
   npm run build
   npm test -- --run
   ```
   → `tsc --noEmit` + `vite build` exit code `0`; toàn bộ Vitest test suites pass 100%.
3. **Kiểm tra thủ công trên trình duyệt (5 điểm):**
   - [ ] Đặt 1 vé mới → `/admin` cập nhật ngay `tickets_sold`, `occupancy_rate`, `showtime_occupancy`; lọc ngày không lỗi 422.
   - [ ] Mở modal Sửa phim trên `/admin/movies` → cuộn thoải mái, không bị Footer/Navbar đè, nút Lưu/Hủy luôn thấy rõ.
   - [ ] Sửa suất chiếu trên `/admin/showtimes` → nhập giờ 24h rõ ràng (không `SA/CH`), chặn khi `end_at - start_at < movie.duration_minutes`.
   - [ ] Vào `/` mục **Khám phá phim** → xem và chọn được đầy đủ mọi thể loại phim, không bị cắt chữ.
   - [ ] Vào `/admin/orders` → tải nhanh danh sách đơn hàng thực tế và hiển thị error state đúng khi lỗi API.
