<div align="center">

<h1>CineGo Smart Cinema - Backend API</h1>

<p><strong>Dịch vụ REST API &amp; WebSocket hiệu năng cao cho nền tảng đặt vé rạp chiếu phim thông minh</strong></p>

<br/>

<a href="../README.md"><img src="https://img.shields.io/badge/Root%20Repo-181717?style=for-the-badge&logo=github&logoColor=white" /></a>
<a href="../docs/API.md"><img src="https://img.shields.io/badge/API%20Contract-009688?style=for-the-badge&logo=fastapi&logoColor=white" /></a>
<a href="../docs/DATABASE.md"><img src="https://img.shields.io/badge/Database%20ERD-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" /></a>
<a href="#hướng-dẫn-cài-đặt"><img src="https://img.shields.io/badge/Bắt%20đầu%20ngay-22c55e?style=for-the-badge&logo=rocket&logoColor=white" /></a>

<br/><br/>

<img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white" />
<img src="https://img.shields.io/badge/Framework-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" />
<img src="https://img.shields.io/badge/ORM-SQLAlchemy%202.0-D71F00?style=flat-square&logo=sqlalchemy&logoColor=white" />
<img src="https://img.shields.io/badge/Database-PostgreSQL%20(Supabase)-4169E1?style=flat-square&logo=postgresql&logoColor=white" />
<img src="https://img.shields.io/badge/Auth-PyJWT-000000?style=flat-square&logo=jsonwebtokens&logoColor=white" />
<img src="https://img.shields.io/badge/Hash-Argon2id-6E40C9?style=flat-square" />
<img src="https://img.shields.io/badge/Realtime-WebSocket-FFCA28?style=flat-square&logo=socketdotio&logoColor=black" />
<img src="https://img.shields.io/badge/Testing-Pytest-0A9EDC?style=flat-square&logo=pytest&logoColor=white" />

<br/><br/>

> **CineGo Smart Cinema Backend** vận hành toàn bộ nghiệp vụ đặt vé qua tiền tố toàn cục `/api/v1`, tích hợp xác thực JWT thu hồi phía server, giữ ghế nguyên tử kèm tác vụ nền tự động hết hạn, thanh toán giả lập idempotent, phát hành vé QR có chữ ký và phân quyền RBAC chặt chẽ.

</div>

---

## Giới thiệu

> [!NOTE]
> Thư mục `backend/` chứa toàn bộ dịch vụ API &amp; WebSocket của hệ thống **CineGo Smart Cinema**. Ứng dụng sử dụng tiền tố đường dẫn toàn cục **`/api/v1`**, cung cấp các endpoint kiểm tra sức khỏe (`/health/live`, `/health/ready`) và cấu hình tập trung thông qua biến môi trường `.env`.

Kiến trúc Backend được xây dựng với trọng tâm là an toàn giao dịch, kiểm soát đồng thời hóa ghế ngồi và bảo mật theo vai trò thông qua 5 thành phần cốt lõi:

<table width="100%" style="border-collapse: collapse; margin-top: 15px;">
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #61dafb; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Xác thực &amp; Phiên thu hồi phía Server:</strong> Sử dụng Bearer JWT (mặc định 30 phút), băm mật khẩu <code>Argon2id</code> qua <code>pwdlib</code>, tự động khóa tài khoản khi đăng nhập sai nhiều lần và thu hồi phiên ngay khi đăng xuất, đổi mật khẩu hoặc đặt lại mật khẩu.
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #38b2ac; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Giữ ghế nguyên tử &amp; Đồng bộ WebSocket:</strong> Quản lý khóa ghế tạm thời qua bảng <code>seat_holds</code> (TTL mặc định 5 phút); tác vụ nền <code>expire_seat_holds</code> định kỳ giải phóng ghế quá hạn, cập nhật đơn sang <code>expired</code> và phát sự kiện <code>seat_status_changed</code> qua vé WebSocket dùng một lần.
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #ffca28; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Gợi ý ghế thông minh (Smart Seat) &amp; Đơn hàng chuẩn Server:</strong> Tự động đề xuất nhóm ghế liền kề tối ưu có phạt ghế lẻ; toàn bộ giá vé, giá bắp nước, kiểm tra và tính chiết khấu voucher đều xử lý hoàn toàn trên server, kết hợp thanh toán giả lập kèm <code>idempotency_key</code>.
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #ff7b72; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Vé QR có chữ ký &amp; Soát vé chống tái sử dụng:</strong> Phát hành vé tự động khi thanh toán thành công, ký token bằng <code>QR_SIGNING_SECRET</code>, tự động chuyển <code>expired</code> khi suất chiếu kết thúc và check-in nguyên tử qua mã QR hoặc mã vé <code>TK...</code>.
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #b73bfe; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 0; display: block;">
      <strong>Phân quyền RBAC &amp; Quản trị toàn diện:</strong> Tách biệt quyền <code>Guest</code>, <code>Customer</code>, <code>Staff</code>, <code>Admin</code> qua FastAPI dependencies; chặn trùng lịch chiếu cùng phòng và ngăn sửa/xóa mềm đối tượng đang có ghế giữ hoặc vé hoạt động.
    </td>
  </tr>
</table>

---

## Tính năng chính (Góc độ Backend)

<table width="100%" style="border-collapse: separate; border-spacing: 15px; max-width: 100%;">
  <tr>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🔐 Xác thực, Hồ sơ &amp; Khôi phục mật khẩu</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Hỗ trợ đăng ký tài khoản khách hàng, đăng nhập kèm cơ chế khóa tạm khi sai mật khẩu, đăng xuất thu hồi phiên, cập nhật hồ sơ/đổi mật khẩu, cấp vé kết nối WebSocket ngắn hạn và đặt lại mật khẩu qua SMTP (trả <code>demo_token</code> khi thử nghiệm ngoài production).
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🎬 Danh mục Phim, Rạp &amp; TMDB Importer</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Cung cấp API tìm kiếm, lọc theo trạng thái/thể loại/ngôn ngữ, sắp xếp và phân trang danh mục phim; xem rạp, lịch chiếu kèm số ghế trống, sơ đồ ghế, đồ ăn và voucher công khai. Tích hợp script nhập và làm mới dữ liệu phim/diễn viên từ TMDB.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">💺 Giữ ghế nguyên tử, Smart Seat &amp; WebSocket</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Khóa ghế theo suất chiếu với thời hạn cấu hình được (<code>SEAT_HOLD_MINUTES</code>, mặc định 5 phút), giải phóng chủ động hoặc tự động quét nền. Đề xuất ghế bằng Smart Seat và thông báo tức thời mọi thay đổi ghế qua WebSocket.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">💳 Đơn hàng, Voucher &amp; Thanh toán Idempotent</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Tạo đơn từ ghế đang giữ kèm đồ ăn/voucher (có endpoint xem trước chiết khấu), hủy đơn chưa thanh toán, và xử lý thanh toán giả lập an toàn bằng <code>idempotency_key</code>. Giao dịch thành công tự động trừ kho, cập nhật lượt dùng voucher và xuất vé trong cùng một transaction.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🎟️ Phát hành Vé QR &amp; Cổng soát vé Nhân viên</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Khách hàng tra cứu danh sách vé đã thanh toán (phân trang ổn định theo <code>created_at DESC, id DESC</code>) kèm mã QR có chữ ký. Nhân viên và Admin sử dụng <code>/staff/check-in</code> và <code>/staff/showtimes</code> để soát vé bằng QR hoặc mã vé và chống check-in trùng.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🛠️ Quản trị Hệ thống &amp; Thống kê Dashboard</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Nhóm router <code>/api/v1/admin</code> hỗ trợ đầy đủ quản lý phim, rạp, phòng chiếu &amp; chỉnh sửa sơ đồ ghế, lịch chiếu chống chồng lấn, bắp nước, voucher, người dùng (đổi vai trò/khóa kèm thu hồi phiên), đơn hàng và báo cáo doanh thu/tỷ lệ lấp đầy.
      </p>
    </td>
  </tr>
</table>

---

## Công nghệ Backend sử dụng

<table width="100%">
  <tr>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Web Framework &amp; ASGI</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Nền tảng API bất đồng bộ hiện đại, tự động sinh tài liệu OpenAPI/Swagger và xác thực cấu hình môi trường nghiêm ngặt qua Pydantic Settings.
      </p>
      <br />
      <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python%203.11+-3776AB?style=flat-square&logo=python&logoColor=white" /></a>
      <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" /></a>
      <a href="https://www.uvicorn.org/"><img src="https://img.shields.io/badge/Uvicorn-499848?style=flat-square" /></a>
      <a href="https://docs.pydantic.dev/"><img src="https://img.shields.io/badge/Pydantic_Settings-E92063?style=flat-square&logo=pydantic&logoColor=white" /></a>
    </td>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Database &amp; ORM</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Truy cập dữ liệu quan hệ hiệu năng cao bằng SQLAlchemy 2.0 và driver Psycopg 3, tận dụng ràng buộc và khóa hàng trực tiếp trên PostgreSQL.
      </p>
      <br />
      <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" /></a>
      <a href="https://supabase.com/"><img src="https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white" /></a>
      <a href="https://www.sqlalchemy.org/"><img src="https://img.shields.io/badge/SQLAlchemy%202.0-D71F00?style=flat-square&logo=sqlalchemy&logoColor=white" /></a>
      <a href="https://www.psycopg.org/psycopg3/"><img src="https://img.shields.io/badge/Psycopg%203-336791?style=flat-square" /></a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Security &amp; Auth</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Xác thực phiên bằng JWT ký số kiểm tra trực tiếp trong DB, băm mật khẩu Argon2id, chữ ký HMAC cho vé QR và middleware security headers.
      </p>
      <br />
      <a href="https://pyjwt.readthedocs.io/"><img src="https://img.shields.io/badge/PyJWT-000000?style=flat-square&logo=jsonwebtokens&logoColor=white" /></a>
      <a href="https://pwdlib.readthedocs.io/"><img src="https://img.shields.io/badge/pwdlib_(Argon2id)-6E40C9?style=flat-square" /></a>
      <a href="https://en.wikipedia.org/wiki/HMAC"><img src="https://img.shields.io/badge/HMAC_QR_Signing-22C55E?style=flat-square" /></a>
      <a href="https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers"><img src="https://img.shields.io/badge/Security_Headers-FF7B72?style=flat-square" /></a>
    </td>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Testing &amp; Tooling</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Kiểm thử tự động bằng Pytest + HTTPX, tích hợp lấy dữ liệu phim từ TMDB REST API và cấu hình triển khai sẵn cho Render.
      </p>
      <br />
      <a href="https://pytest.org/"><img src="https://img.shields.io/badge/Pytest-0A9EDC?style=flat-square&logo=pytest&logoColor=white" /></a>
      <a href="https://www.python-httpx.org/"><img src="https://img.shields.io/badge/HTTPX-20232A?style=flat-square" /></a>
      <a href="https://render.com/"><img src="https://img.shields.io/badge/Render-46E3B7?style=flat-square&logo=render&logoColor=black" /></a>
      <a href="https://developer.themoviedb.org/"><img src="https://img.shields.io/badge/TMDB_API-01B4E4?style=flat-square&logo=themoviedatabase&logoColor=white" /></a>
    </td>
  </tr>
</table>

---

## Cấu trúc thư mục

📂 **[backend](.)/**

<details>
<summary>📁 <code>app/</code> — <em>Cấu hình, lõi FastAPI, ORM models và các script vận hành CLI</em></summary>

- [`app/main.py`](app/main.py) — *Entrypoint FastAPI, CORS, security headers, health checks và vòng lặp nền `expire_seat_holds`*
- [`app/config.py`](app/config.py) — *Quản lý và kiểm tra ràng buộc biến môi trường bằng Pydantic Settings*
- [`app/db.py`](app/db.py) — *Khởi tạo SQLAlchemy engine và `SessionLocal`*
- [`app/dependencies.py`](app/dependencies.py) — *Dependency guards xác thực Bearer JWT, phiên hoạt động và phân quyền RBAC*
- [`app/models.py`](app/models.py) — *Định nghĩa các ORM entities của hệ thống rạp chiếu phim*
- [`app/schemas.py`](app/schemas.py) — *Pydantic schemas kiểm tra dữ liệu đầu vào/đầu ra*
- [`app/security.py`](app/security.py) — *Băm mật khẩu Argon2id, tạo/giải mã JWT và ký/xác thực token QR*
- [`app/create_admin.py`](app/create_admin.py) — *Script CLI khởi tạo tài khoản quản trị viên đầu tiên*
- [`app/seed_demo.py`](app/seed_demo.py) — *Script idempotent khởi tạo toàn bộ dữ liệu demo (hỗ trợ `--reset` và `--until`)*
- [`app/tmdb_import.py`](app/tmdb_import.py) — *Script nhập và làm mới danh mục phim, diễn viên, backdrop và điểm đánh giá từ TMDB*

</details>

<details>
<summary>📁 <code>app/routers/</code> — <em>Các module định tuyến REST API &amp; WebSocket theo nghiệp vụ</em></summary>

- [`app/routers/auth.py`](app/routers/auth.py) — *Đăng ký, đăng nhập, đăng xuất, `/me`, socket ticket và quên/đặt lại mật khẩu (`/api/v1/auth`)*
- [`app/routers/catalog.py`](app/routers/catalog.py) — *Phim, rạp, suất chiếu, sơ đồ ghế, bắp nước và voucher công khai*
- [`app/routers/seats.py`](app/routers/seats.py) — *Giữ ghế, nhả ghế, gợi ý Smart Seat và WebSocket `live-seats`*
- [`app/routers/orders.py`](app/routers/orders.py) — *Xem trước voucher, tạo/hủy/tra cứu đơn hàng và thanh toán giả lập*
- [`app/routers/tickets.py`](app/routers/tickets.py) — *Tra cứu vé điện tử QR và cổng soát vé nhân viên (`/staff/check-in`, `/staff/showtimes`)*
- [`app/routers/admin.py`](app/routers/admin.py) — *Toàn bộ API quản trị và thống kê dashboard (`/api/v1/admin`)*

</details>

<details>
<summary>📁 <code>db/</code> — <em>Schema cơ sở dữ liệu PostgreSQL duy nhất (đã gộp toàn bộ bảng và cột TMDB)</em></summary>

- [`db/schema.sql`](db/schema.sql) — *Schema PostgreSQL đầy đủ và idempotent cho cả database mới lẫn database đã có sẵn*

</details>

<details>
<summary>📁 <code>tests/</code> — <em>Bộ kiểm thử tự động (Pytest)</em></summary>

- [`tests/test_api.py`](tests/test_api.py) — *Kiểm thử luồng xác thực, danh mục, giữ ghế, đơn hàng kèm đồ ăn, vé QR và phân quyền*
- [`tests/test_seed_demo.py`](tests/test_seed_demo.py) — *Kiểm thử tính idempotent và an toàn giao dịch của script `seed_demo`*
- [`tests/test_tmdb_import.py`](tests/test_tmdb_import.py) — *Kiểm thử parser và luồng nhập/làm mới phim từ TMDB*

</details>

<details>
<summary>📁 <em>Cấu hình gốc (<code>backend/</code>)</em></summary>

- [`requirements.txt`](requirements.txt) — *Danh sách thư viện chạy production*
- [`requirements-dev.txt`](requirements-dev.txt) — *Thư viện phát triển &amp; kiểm thử (mở rộng từ `requirements.txt`)*
- `.env` — *Biến môi trường cục bộ (tự tạo, không commit lên Git)*

</details>

---

## Mô hình dữ liệu chính (Domain Model)

Cơ sở dữ liệu PostgreSQL đảm bảo chặt chẽ các ràng buộc chống trùng ghế, tính đúng tổng tiền đơn hàng, vai trò người dùng và trạng thái thanh toán/vé:

| Bảng | Vai trò |
| :--- | :--- |
| `users` | Tài khoản khách hàng (`customer`), nhân viên (`staff`) và quản trị viên (`admin`) |
| `auth_sessions` | Danh sách phiên JWT đang hoạt động (hỗ trợ thu hồi phía server) |
| `websocket_tickets` | Vé kết nối WebSocket ngắn hạn, dùng một lần (lưu dạng băm) |
| `password_reset_tokens` | Token phục vụ luồng khôi phục và đặt lại mật khẩu |
| `movies` | Thông tin phim, trạng thái (`now_showing`, `coming_soon`, `inactive`), TMDB ID, backdrop, ngày phát hành, điểm đánh giá |
| `casts` &amp; `movie_cast` | Hồ sơ diễn viên chuẩn hóa từ TMDB và vai diễn/thứ tự theo từng phim |
| `cinemas` &amp; `halls` | Hạ tầng cụm rạp và phòng chiếu (kích thước hàng/cột, loại phòng) |
| `seats` | Metadata từng ghế ngồi (hàng, số ghế, loại ghế, phụ thu giá, trạng thái) |
| `showtimes` | Lịch chiếu phim gắn với phòng chiếu và giá vé cơ bản |
| `food_items` | Danh mục bắp nước, combo và tồn kho |
| `vouchers` | Quy tắc mã giảm giá (phần trăm hoặc số tiền cố định, giới hạn lượt dùng, thời hạn) |
| `orders` &amp; `order_items` | Đơn đặt vé, món bắp nước đính kèm, tổng tiền tính trên server và trạng thái đơn |
| `seat_holds` | Lệnh giữ ghế tạm thời có thời hạn hết hạn (`expires_at`) |
| `payments` | Bản ghi thanh toán giả lập kèm `idempotency_key` chống trùng giao dịch |
| `tickets` | Vé điện tử QR đã phát hành và trạng thái check-in (`issued`, `checked_in`, `expired`, `cancelled`) |

---

## Danh mục API (`/api/v1`)

Toàn bộ endpoint nghiệp vụ nằm dưới tiền tố `/api/v1` (riêng `/health/*` nằm ở gốc). Xem chi tiết request/response tại [`../docs/API.md`](../docs/API.md) hoặc Swagger UI tại `/docs`.

<details>
<summary>🩺 <strong>Health &amp; Diagnostics</strong> (2 endpoints)</summary>

- `GET /health/live` — Kiểm tra liveness nhẹ của tiến trình API
- `GET /health/ready` — Kiểm tra khả năng kết nối tới cơ sở dữ liệu (`SELECT 1`)

</details>

<details>
<summary>🔐 <strong>Auth</strong> — Tiền tố <code>/api/v1/auth</code> (8 endpoints)</summary>

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `GET /api/v1/auth/me`
- `PATCH /api/v1/auth/me`
- `POST /api/v1/auth/socket-ticket`
- `POST /api/v1/auth/password-reset/request`
- `POST /api/v1/auth/password-reset/confirm`

</details>

<details>
<summary>🎬 <strong>Catalog</strong> — Tiền tố <code>/api/v1</code> (7 endpoints)</summary>

- `GET /api/v1/movies`
- `GET /api/v1/movies/{movie_id}`
- `GET /api/v1/cinemas`
- `GET /api/v1/showtimes`
- `GET /api/v1/showtimes/{showtime_id}/seats`
- `GET /api/v1/food`
- `GET /api/v1/vouchers`

</details>

<details>
<summary>💺 <strong>Seats, Holds &amp; WebSocket</strong> — Tiền tố <code>/api/v1</code> (3 REST + 1 WS)</summary>

- `POST /api/v1/showtimes/{showtime_id}/seat-holds`
- `DELETE /api/v1/seat-holds/{hold_id}`
- `POST /api/v1/showtimes/{showtime_id}/smart-seat`
- `WS /api/v1/showtimes/{showtime_id}/live-seats?ticket=<one-use-ticket>`

</details>

<details>
<summary>💳 <strong>Orders &amp; Payments</strong> — Tiền tố <code>/api/v1</code> (7 endpoints)</summary>

- `POST /api/v1/vouchers/preview`
- `POST /api/v1/orders`
- `GET /api/v1/orders`
- `GET /api/v1/orders/{order_id}`
- `DELETE /api/v1/orders/{order_id}`
- `POST /api/v1/orders/{order_id}/payments`
- `GET /api/v1/payments/{payment_id}`

</details>

<details>
<summary>🎟️ <strong>Tickets &amp; Staff Check-in</strong> — Tiền tố <code>/api/v1</code> (4 endpoints)</summary>

- `GET /api/v1/tickets`
- `GET /api/v1/tickets/{ticket_code}`
- `POST /api/v1/staff/check-in`
- `GET /api/v1/staff/showtimes`

</details>

<details>
<summary>🛠️ <strong>Admin</strong> — Tiền tố <code>/api/v1/admin</code> (29 endpoints)</summary>

- **Movies:** `GET /api/v1/admin/movies`, `POST /api/v1/admin/movies`, `PATCH /api/v1/admin/movies/{movie_id}`, `DELETE /api/v1/admin/movies/{movie_id}`
- **Cinemas &amp; Halls:** `GET /api/v1/admin/cinemas`, `POST /api/v1/admin/cinemas`, `PATCH /api/v1/admin/cinemas/{cinema_id}`, `POST /api/v1/admin/halls`, `PATCH /api/v1/admin/halls/{hall_id}`, `PATCH /api/v1/admin/halls/{hall_id}/status`
- **Seats:** `GET /api/v1/admin/halls/{hall_id}/seats`, `PUT /api/v1/admin/halls/{hall_id}/seats`, `PATCH /api/v1/admin/seats/{seat_id}`, `PATCH /api/v1/admin/seats/{seat_id}/status`
- **Showtimes:** `GET /api/v1/admin/showtimes`, `POST /api/v1/admin/showtimes`, `PATCH /api/v1/admin/showtimes/{showtime_id}`, `PATCH /api/v1/admin/showtimes/{showtime_id}/cancel`
- **Food &amp; Vouchers:** `GET /api/v1/admin/food`, `POST /api/v1/admin/food`, `PATCH /api/v1/admin/food/{food_id}`, `GET /api/v1/admin/vouchers`, `POST /api/v1/admin/vouchers`, `PATCH /api/v1/admin/vouchers/{voucher_id}`
- **Users, Orders &amp; Dashboard:** `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/{user_id}`, `GET /api/v1/admin/orders`, `PATCH /api/v1/admin/orders/{order_id}/cancel`, `GET /api/v1/admin/dashboard`

</details>

---

## Hướng dẫn cài đặt

> [!IMPORTANT]
> - `DATABASE_URL` phải trỏ tới **PostgreSQL** (trên Supabase, ưu tiên URL **direct** hoặc **session pooler**, mã hóa URL nếu mật khẩu có ký tự đặc biệt).
> - `JWT_SECRET` và `QR_SIGNING_SECRET` bắt buộc là **hai giá trị khác nhau**, độ dài tối thiểu **32 ký tự**.
> - Cấu hình đúng `CORS_ORIGINS` cho frontend local; chế độ `ENVIRONMENT=production` sẽ **cấm wildcard `*` CORS** và **tắt `/docs`, `/redoc`, `/openapi.json`**.

### Yêu cầu

<img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white" />
<img src="https://img.shields.io/badge/PostgreSQL-Supabase-4169E1?style=flat-square&logo=postgresql&logoColor=white" />
<img src="https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=flat-square&logo=fastapi&logoColor=white" />
<img src="https://img.shields.io/badge/Uvicorn-ASGI-499848?style=flat-square" />

### Các bước cài đặt & Khởi chạy

```powershell
# 1. Di chuyển vào thư mục backend và tạo môi trường ảo
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1        # Linux/macOS: source .venv/bin/activate

# 2. Cài đặt thư viện
pip install -r requirements.txt     # Hoặc cho phát triển kèm pytest:
pip install -r requirements-dev.txt

# 3. Tạo file backend/.env theo mẫu ở mục "Cấu hình .env" bên dưới
```

#### Khởi tạo cơ sở dữ liệu (PostgreSQL / Supabase)

Chạy file duy nhất [`db/schema.sql`](db/schema.sql) bằng `psql` hoặc dán trực tiếp vào **Supabase SQL Editor**:

```bash
createdb cinego
psql -d cinego -f db/schema.sql
```

> [!NOTE]
> File [`db/schema.sql`](db/schema.sql) đã gộp đầy đủ toàn bộ bảng/cột TMDB (`tmdb_id`, `casts`, `movie_cast`, `backdrop_url`, `release_date`, `vote_average`) và sử dụng `IF NOT EXISTS` cùng các khối kiểm tra `DO $$` để đảm bảo tính **idempotent** — an toàn khi chạy lại trên cả database mới lẫn database đã tạo từ trước.

*Lưu ý: Cột text gốc `movies.casts` vẫn được giữ để tương thích client cũ (lưu 10 tên diễn viên đầu tiên), trong khi toàn bộ diễn viên kèm vai diễn/thứ tự được chuẩn hóa trong bảng `casts` và `movie_cast`.*

#### Tạo tài khoản Admin đầu tiên & Khởi động Server

```powershell
# Tạo tài khoản quản trị (script hỏi mật khẩu an toàn)
python -m app.create_admin --email admin@example.com --name "CineGo Admin"

# Khởi động máy chủ phát triển
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Sau khi chạy, các địa chỉ mặc định khả dụng tại:
- API Base: **`http://localhost:8000`**
- Swagger Docs: **[http://localhost:8000/docs](http://localhost:8000/docs)** *(tắt ở môi trường `production`)*
- ReDoc: **[http://localhost:8000/redoc](http://localhost:8000/redoc)** *(tắt ở môi trường `production`)*
- Health Check: **`http://localhost:8000/health/live`** và **`http://localhost:8000/health/ready`**

### Cấu hình `.env`

Tạo file `.env` ngay trong thư mục `backend/` với mẫu cấu hình sạch sau (không commit lên Git):

```dotenv
APP_NAME=CineGo API
ENVIRONMENT=development
API_V1_PREFIX=/api/v1
DATABASE_URL=postgresql://user:password@host:5432/cinego
JWT_SECRET=replace-with-at-least-32-random-bytes
JWT_ISSUER=cinego-api
JWT_ACCESS_TOKEN_MINUTES=30
QR_SIGNING_SECRET=replace-with-a-different-32-byte-random-secret
SEAT_HOLD_MINUTES=5
MAX_SEATS_PER_ORDER=8
CORS_ORIGINS=http://localhost:3000,http://localhost:5173

# Tùy chọn: TMDB Read Access Token để import phim
TMDB_API_READ_ACCESS_TOKEN=

# Tùy chọn: Gửi email khôi phục mật khẩu
SMTP_HOST=
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM_EMAIL=
FRONTEND_RESET_URL=
```

---

## Import phim từ TMDB

Tạo **TMDB API Read Access Token** và gán vào biến `TMDB_API_READ_ACCESS_TOKEN` trong `backend/.env`. Token được gửi qua header `Authorization: Bearer ...` và không bao giờ đưa vào URL truy vấn.

Chạy importer từ thư mục `backend/`:

```bash
# Khám phá và nhập phim mới (mỗi trang tối đa 20 phim)
python -m app.tmdb_import --pages 1 --language en-US --region US

# Làm mới dữ liệu cho các phim đã có sẵn theo TMDB ID (không tạo phim mới)
python -m app.tmdb_import --refresh-existing --language en-US --region US
```

- **Dữ liệu lấy về:** thời lượng, thể loại đầu tiên (`movies.genre`), phân loại độ tuổi, trailer, backdrop màn rộng, ngày phát hành (ưu tiên ngày công chiếu tại `--region`), điểm đánh giá (`vote_average`, để trống nếu chưa có lượt bình chọn) và danh sách diễn viên/đạo diễn.
- **Quy tắc an toàn:** phim mới mặc định đặt trạng thái `coming_soon`; chạy lại không ghi đè trạng thái do admin quản lý; bỏ qua các kết quả thiếu thời lượng dương (`duration_minutes > 0`); giữ nguyên phim do admin tự thêm không có TMDB ID.
- **Tham số:** `--pages` từ `1` đến `500` (mặc định `1`); truyền `--region ""` để tắt lọc theo khu vực.
- **Retry mạng:** tự động thử lại tối đa 5 lần với exponential backoff khi gặp lỗi kết nối tạm thời. Nếu vẫn lỗi TLS reset liên tục, kiểm tra kết nối HTTPS tới `api.themoviedb.org`, firewall, proxy hoặc VPN.

---

## Dữ liệu demo (Demo Seeding)

Script `app.seed_demo` khởi tạo trọn bộ dữ liệu mẫu phục vụ phát triển, thử nghiệm luồng đặt vé và kiểm thử frontend.

### Hướng dẫn chạy

Từ thư mục `backend/`:

```bash
# Khởi tạo dữ liệu demo (tự động bỏ qua bản ghi đã tồn tại)
python -m app.seed_demo

# Xóa sạch dữ liệu demo cũ và tạo lại từ đầu
python -m app.seed_demo --reset

# Mở rộng suất chiếu tới ngày cụ thể (tối đa 90 ngày, chỉ thêm ngày còn thiếu)
python -m app.seed_demo --until 2026-12-31
```

> [!CAUTION]
> - Script có tính **idempotent**: chạy nhiều lần không tạo dữ liệu trùng lặp.
> - Tham số `--reset` chỉ xóa an toàn dữ liệu demo do script tạo (theo đúng thứ tự khóa ngoại); **tuyệt đối không xóa hay thay đổi trạng thái bảng `movies`**.
> - Script xoay vòng các phim đang có trạng thái `now_showing` trong database để sinh lịch chiếu.
> - Toàn bộ quá trình thực thi trong **1 transaction duy nhất** và tự động rollback nếu có lỗi.

### Dữ liệu được khởi tạo

1. **Tài khoản người dùng** *(mật khẩu chung: **`Password123`**)*:

| Email | Vai trò | Họ tên | Ghi chú |
| :--- | :--- | :--- | :--- |
| `admin@cinego.vn` | `admin` | CineGo Administrator | Quản trị hệ thống |
| `staff@cinego.vn` | `staff` | CineGo Staff | Nhân viên soát vé / check-in |
| `customer1@cinego.vn` | `customer` | Nguyễn Văn An | Khách hàng demo |
| `customer2@cinego.vn` | `customer` | Trần Thị Bình | Khách hàng demo |
| `customer3@cinego.vn` | `customer` | Lê Hoàng Nam | Đã có sẵn 1 đơn đặt vé &amp; vé QR |

2. **Rạp &amp; Phòng chiếu:**
   - `[DEMO] CineGo Landmark 81` (`Hall 1`, `Hall 2`)
   - `[DEMO] CineGo Thủ Đức` (`Hall 1`, `Hall 2`)
   - Mỗi phòng gồm 6 hàng × 10 cột (**55 ghế**): Hàng A–C Standard (ghế `A1` là Accessible), Hàng D–E VIP (`+20.000đ`), Hàng F gồm 5 ghế đôi Couple (`+40.000đ`).

3. **Suất chiếu (Showtimes):**
   - Mặc định 7 ngày tới (từ ngày mai theo giờ `Asia/Ho_Chi_Minh`), mỗi phòng 4 suất/ngày: `10:00`, `13:30`, `17:00`, `20:30`.
   - Giá vé cơ bản: `75.000đ` (trước 17:00) và `95.000đ` (từ 17:00).
   - Xoay vòng danh sách phim `now_showing`; thời gian kết thúc `end_at = start_at + duration_minutes + 15 phút`.

4. **Bắp nước &amp; Combo (`food_items`, tồn kho 500):**
   - **Bắp:** Bắp rang bơ M (`45k`), Bắp rang bơ L (`55k`), Bắp phô mai L (`65k`).
   - **Nước:** Coca-Cola L (`35k`), Pepsi L (`35k`), Nước suối (`20k`).
   - **Combo:** Combo 1 bắp + 1 nước (`89k`), Combo 1 bắp + 2 nước (`109k`).

5. **Mã giảm giá (`vouchers`):**

| Mã Code | Loại | Giá trị | Điều kiện áp dụng | Mục đích test |
| :--- | :--- | :--- | :--- | :--- |
| `CINEGO10` | `percent` | 10% | Tối đa `50.000đ` | Voucher % hợp lệ |
| `GIAM20K` | `fixed` | `20.000đ` | Đơn hàng từ `150.000đ` | Voucher số tiền cố định |
| `HETHAN` | `percent` | 15% | Đã hết hạn (ngày hôm qua) | Test voucher quá hạn (lỗi `422`) |
| `HETLUOT` | `fixed` | `10.000đ` | Lượt dùng giới hạn = `0` | Test voucher hết lượt (lỗi `422`) |

6. **Đơn hàng mẫu &amp; Vé QR có sẵn:**
   - Tạo sẵn 1 đơn hàng trạng thái `paid` cho `customer3@cinego.vn` ở suất chiếu ngày mai tại `[DEMO] CineGo Landmark 81 - Hall 1`.
   - Đặt 2 ghế VIP (`D5`, `D6`) với 2 mã vé (`TK...`) kèm token QR hợp lệ (ký bằng `sign_ticket`).
   - Có thể kiểm tra ngay trên màn hình **Vé của tôi** hoặc thử cổng soát vé `POST /api/v1/staff/check-in`.

---

## Kiểm thử, Bảo mật & Tích hợp Frontend

### Chạy kiểm thử (Pytest)

```bash
cd backend
pytest
```

### Bảo mật & Ghi chú vận hành

- JWT được ký và kiểm tra trực tiếp với phiên lưu trên server; hỗ trợ thu hồi phiên ngay lập tức khi đăng xuất, đổi mật khẩu, đặt lại mật khẩu hoặc khóa tài khoản.
- Tác vụ nền `expire_seat_holds` tự động quét giải phóng ghế hết hạn và chuyển các đơn `pending_payment` liên quan sang `expired`.
- Mọi response đều gắn bộ security headers nghiêm ngặt: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` (và `Strict-Transport-Security` trong môi trường `production`).
- Phân tách rõ quyền hạn giữa `customer`, `staff` và `admin`; môi trường `production` chặn CORS wildcard và vô hiệu hóa tài liệu Swagger/ReDoc công khai.

### Điểm lưu ý khi tích hợp Frontend

Backend được thiết kế phục vụ trực tiếp ứng dụng [`frontend/`](../frontend/README.md) cho các luồng:
- Xác thực, duy trì và thu hồi phiên đăng nhập
- Duyệt danh mục phim, rạp và lịch chiếu
- Chọn ghế kèm giữ chỗ tạm thời và cập nhật trực tiếp qua WebSocket
- Thanh toán giả lập, bắp nước và áp dụng voucher
- Theo dõi lịch sử đơn hàng và mở vé QR điện tử
- Soát vé tại cổng dành cho nhân viên và quản trị viên

---

<div align="center">

<img src="https://img.shields.io/badge/Team%2006-NMCNPM-1a1a2e?style=for-the-badge" />
<img src="https://img.shields.io/badge/CineGo-Backend%20API-009688?style=for-the-badge" />

</div>
