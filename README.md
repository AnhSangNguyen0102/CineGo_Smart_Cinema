<div align="center">

<h1>CineGo Smart Cinema</h1>

<p><strong>Hệ thống đặt vé xem phim thông minh & quản lý rạp chiếu phim toàn diện (Monorepo)</strong></p>

<br/>

<a href="https://github.com/KhoaTapCode2006/CineGo_Smart_Cinema"><img src="https://img.shields.io/badge/GitHub%20Repo-181717?style=for-the-badge&logo=github&logoColor=white" /></a>
<a href="frontend/README.md"><img src="https://img.shields.io/badge/Frontend%20Docs-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" /></a>
<a href="backend/README.md"><img src="https://img.shields.io/badge/Backend%20Docs-009688?style=for-the-badge&logo=fastapi&logoColor=white" /></a>
<a href="#hướng-dẫn-cài-đặt"><img src="https://img.shields.io/badge/Bắt%20đầu%20ngay-22c55e?style=for-the-badge&logo=rocket&logoColor=white" /></a>

<br/><br/>

<img src="https://img.shields.io/badge/Frontend-React%2018-20232A?style=flat-square&logo=react&logoColor=61DAFB" />
<img src="https://img.shields.io/badge/Language-TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" />
<img src="https://img.shields.io/badge/Build%20Tool-Vite%206-B73BFE?style=flat-square&logo=vite&logoColor=FFD62E" />
<img src="https://img.shields.io/badge/Styling-Tailwind%20CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white" />
<img src="https://img.shields.io/badge/Backend-FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" />
<img src="https://img.shields.io/badge/Database-PostgreSQL%20(Supabase)-4169E1?style=flat-square&logo=postgresql&logoColor=white" />
<img src="https://img.shields.io/badge/Realtime-WebSocket-FFCA28?style=flat-square&logo=socketdotio&logoColor=black" />
<img src="https://img.shields.io/badge/Deploy-Render-46E3B7?style=flat-square&logo=render&logoColor=black" />

<br/><br/>

> **CineGo Smart Cinema** là nền tảng đặt vé xem phim và quản lý vận hành rạp chiếu theo kiến trúc Monorepo Full-Stack, kết hợp giao diện **React SPA** hiện đại với **FastAPI + Supabase PostgreSQL**, hỗ trợ giữ ghế nguyên tử, sơ đồ ghế thời gian thực, gợi ý **Smart Seat**, thanh toán giả lập, vé QR có chữ ký, soát vé tại cổng và bảng điều khiển quản trị.

</div>

---

## Giới thiệu

> [!NOTE]
> Repository này là **Monorepo** chứa toàn bộ mã nguồn **Frontend** (`frontend/`), **Backend** (`backend/`), và **Tài liệu kỹ thuật** (`docs/`) của hệ thống **CineGo Smart Cinema** — dự án MVP môn Nhập môn Công nghệ Phần mềm (Team 06).

Kiến trúc hệ thống được thiết kế chú trọng vào độ tin cậy giao dịch, khả năng đồng bộ thời gian thực và phân tách quyền hạn rõ ràng thông qua 5 trụ cột cốt lõi:

<table width="100%" style="border-collapse: collapse; margin-top: 15px;">
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #61dafb; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Kiến trúc Monorepo Full-Stack:</strong> Kết hợp chặt chẽ giữa giao diện <code>React 18 + TypeScript</code> (Vite, Tailwind CSS, TanStack Query, Zustand) và dịch vụ <code>FastAPI + SQLAlchemy 2.0</code> chạy trên cơ sở dữ liệu <code>PostgreSQL (Supabase)</code>.
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #38b2ac; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Giữ ghế nguyên tử &amp; Sơ đồ ghế Thời gian thực:</strong> Cơ chế giữ ghế tạm thời 5 phút sử dụng khóa hàng PostgreSQL (<code>FOR UPDATE</code>) và partial unique index nhằm triệt tiêu trùng lặp đặt ghế; đẩy sự kiện <code>seat_status_changed</code> qua WebSocket sử dụng vé kết nối dùng một lần (one-use ticket).
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #ffca28; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Gợi ý ghế thông minh (Smart Seat) &amp; Đặt vé trọn gói:</strong> Thuật toán <code>smart-seat</code> tự động chấm điểm và đề xuất cụm ghế tối ưu (có phạt ghế lẻ); hỗ trợ chọn bắp nước, xem trước &amp; áp dụng mã giảm giá, và thanh toán giả lập kèm <code>idempotency_key</code> chống tạo giao dịch trùng.
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #ff7b72; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 10px; display: block;">
      <strong>Vé QR điện tử có chữ ký &amp; Soát vé tại cổng:</strong> Mọi vé phát hành đều mang mã QR được ký bằng <code>QR_SIGNING_SECRET</code>; nhân viên soát vé bằng camera QR hoặc nhập mã vé (<code>TK...</code>) với kiểm tra nguyên tử ngăn chặn tái sử dụng vé.
    </td>
  </tr>
  <tr>
    <td style="padding: 12px 15px; border-left: 4px solid #b73bfe; background-color: #161b22; border-radius: 0 6px 6px 0; margin-bottom: 0; display: block;">
      <strong>Quản trị rạp &amp; Bảo mật chuẩn sản xuất:</strong> Phân tách 4 vai trò (<code>Guest</code>, <code>Customer</code>, <code>Staff</code>, <code>Admin</code>); mật khẩu băm <code>Argon2id</code> kèm khóa tài khoản tạm thời khi nhập sai, JWT ngắn hạn có thể thu hồi phiên từ phía server và tính toàn bộ tổng tiền trên server.
    </td>
  </tr>
</table>

---

## Tính năng chính

<table width="100%" style="border-collapse: separate; border-spacing: 15px; max-width: 100%;">
  <tr>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🎬 Khám phá phim &amp; Lịch chiếu trực quan</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Trang chủ hiển thị phim Đang chiếu / Sắp chiếu kèm bộ lọc thể loại, ngôn ngữ, sắp xếp và tìm kiếm nhanh. Bộ chọn rạp trên thanh điều hướng đồng bộ xuyên suốt với trang chi tiết phim, tra cứu suất chiếu và thông tin diễn viên/đạo diễn nhập từ TMDB.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">💺 Chọn ghế Realtime &amp; Smart Seat</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Sơ đồ ghế tương tác (Standard, VIP, Couple, Accessible) tự động đồng bộ trạng thái đang giữ / đã bán qua WebSocket. Tính năng Smart Seat gợi ý các cụm ghế đẹp nhất theo số lượng và khu vực ưa thích, sau đó giữ chỗ nguyên tử trong 5 phút.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🍿 Thanh toán giả lập, Bắp nước &amp; Voucher</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Hoàn tất đơn đặt vé với đồng hồ đếm ngược giữ ghế, thêm bắp nước/combo, áp dụng mã giảm giá và chọn phương thức thanh toán giả lập (<code>mock_card</code>, <code>mock_wallet</code>, <code>mock_cash</code>). Không lưu thông tin thẻ thật; tổng tiền luôn do backend xác thực.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🎟️ Vé QR điện tử &amp; Soát vé nhân viên</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Khách hàng theo dõi đơn tại <code>/orders</code> và xem vé QR khổ lớn tại <code>/tickets</code> theo giờ Việt Nam. Nhân viên/Admin soát vé tại <code>/staff/check-in</code> bằng camera quét QR hoặc nhập mã vé, hỗ trợ lọc suất chiếu và chặn vé đã dùng / hết hạn.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">📊 Bảng điều khiển Quản trị (<code>/admin</code>)</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Trang thống kê doanh thu, tỷ lệ lấp đầy và số vé đã phát hành theo ngày/phim/rạp. Hỗ trợ quản lý trọn vẹn phim, rạp, phòng chiếu &amp; sơ đồ ghế, lịch chiếu chống trùng giờ, bắp nước, voucher, đơn hàng và phân quyền/khóa tài khoản người dùng.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 16px; border: 1px solid #30363d; border-radius: 8px; background-color: #0d1117;">
      <h3 style="margin-top: 0; color: #61dafb;">🔒 Bảo mật phiên &amp; Kiểm thử tự động</h3>
      <p style="color: #8b949e; font-size: 13.5px; margin-bottom: 0; line-height: 1.6; text-align: justify;">
        Tự động đăng xuất khi token hết hạn, đồng bộ phiên đa tab, cô lập bộ nhớ đệm theo tài khoản và hỗ trợ đặt lại mật khẩu. Dự án tích hợp sẵn bộ kiểm thử tự động phía backend (<code>pytest</code>) và frontend (<code>Vitest</code> + TypeScript check).
      </p>
    </td>
  </tr>
</table>

---

## Công nghệ sử dụng

<table width="100%">
  <tr>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Frontend (SPA)</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Ứng dụng web đơn trang (SPA) tối ưu trải nghiệm di động từ 375px, quản lý trạng thái server thông minh và giao diện rạp chiếu hiện đại.
      </p>
      <br />
      <a href="https://react.dev/"><img src="https://img.shields.io/badge/React%2018-20232A?style=flat-square&logo=react&logoColor=61DAFB" /></a>
      <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" /></a>
      <a href="https://vitejs.dev/"><img src="https://img.shields.io/badge/Vite-B73BFE?style=flat-square&logo=vite&logoColor=FFD62E" /></a>
      <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white" /></a>
      <a href="https://reactrouter.com/"><img src="https://img.shields.io/badge/React_Router_v7-CA4245?style=flat-square&logo=react-router&logoColor=white" /></a>
      <a href="https://tanstack.com/query"><img src="https://img.shields.io/badge/TanStack_Query-FF4154?style=flat-square&logo=reactquery&logoColor=white" /></a>
      <a href="https://zustand-demo.pmnd.rs/"><img src="https://img.shields.io/badge/Zustand-443E38?style=flat-square" /></a>
      <a href="https://axios-http.com/"><img src="https://img.shields.io/badge/Axios-5A29E4?style=flat-square&logo=axios&logoColor=white" /></a>
    </td>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Backend (API &amp; Realtime)</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Dịch vụ REST API chuẩn OpenAPI và WebSocket bất đồng bộ, tách tầng router/schema/model rõ ràng và tự động dọn dẹp ghế hết hạn chạy nền.
      </p>
      <br />
      <a href="https://www.python.org/"><img src="https://img.shields.io/badge/Python%203.11+-3776AB?style=flat-square&logo=python&logoColor=white" /></a>
      <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" /></a>
      <a href="https://www.uvicorn.org/"><img src="https://img.shields.io/badge/Uvicorn-499848?style=flat-square" /></a>
      <a href="https://www.sqlalchemy.org/"><img src="https://img.shields.io/badge/SQLAlchemy%202.0-D71F00?style=flat-square&logo=sqlalchemy&logoColor=white" /></a>
      <a href="https://docs.pydantic.dev/"><img src="https://img.shields.io/badge/Pydantic%20v2-E92063?style=flat-square&logo=pydantic&logoColor=white" /></a>
      <a href="https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API"><img src="https://img.shields.io/badge/WebSocket-010101?style=flat-square&logo=socketdotio&logoColor=white" /></a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Database &amp; Security</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Cơ sở dữ liệu quan hệ đảm bảo toàn vẹn giao dịch đặt ghế, kết hợp xác thực JWT thu hồi phiên, băm mật khẩu Argon2id và chữ ký số cho vé QR.
      </p>
      <br />
      <a href="https://www.postgresql.org/"><img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" /></a>
      <a href="https://supabase.com/"><img src="https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white" /></a>
      <a href="https://pyjwt.readthedocs.io/"><img src="https://img.shields.io/badge/PyJWT-000000?style=flat-square&logo=jsonwebtokens&logoColor=white" /></a>
      <a href="https://pwdlib.readthedocs.io/"><img src="https://img.shields.io/badge/Argon2id_(pwdlib)-6E40C9?style=flat-square" /></a>
      <a href="https://en.wikipedia.org/wiki/HMAC"><img src="https://img.shields.io/badge/Signed_QR_Tokens-22C55E?style=flat-square" /></a>
    </td>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d; border-radius: 6px;">
      <h3 style="margin-top: 0; color: #61dafb;">Testing &amp; Deployment</h3>
      <p style="color: #8b949e; font-size: 14px; min-height: 80px;">
        Đảm bảo chất lượng qua kiểm thử đơn vị &amp; tích hợp hai đầu, tích hợp nguồn dữ liệu phim TMDB và cấu hình triển khai tự động trên Render.
      </p>
      <br />
      <a href="https://pytest.org/"><img src="https://img.shields.io/badge/Pytest-0A9EDC?style=flat-square&logo=pytest&logoColor=white" /></a>
      <a href="https://vitest.dev/"><img src="https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white" /></a>
      <a href="https://testing-library.com/"><img src="https://img.shields.io/badge/Testing_Library-E33332?style=flat-square&logo=testinglibrary&logoColor=white" /></a>
      <a href="https://render.com/"><img src="https://img.shields.io/badge/Render-46E3B7?style=flat-square&logo=render&logoColor=black" /></a>
      <a href="https://developer.themoviedb.org/"><img src="https://img.shields.io/badge/TMDB_API-01B4E4?style=flat-square&logo=themoviedatabase&logoColor=white" /></a>
    </td>
  </tr>
</table>

---

## Cấu trúc thư mục

📂 **[CineGo_Smart_Cinema](.)/**

<details>
<summary>📁 <code>frontend/</code> — <em>Ứng dụng khách React 18 + TypeScript + Vite</em></summary>

- [`frontend/README.md`](frontend/README.md) — *Tài liệu chi tiết giao diện, luồng người dùng và danh sách tài khoản demo*
- [`frontend/package.json`](frontend/package.json) — *Khai báo thư viện npm và các scripts (`dev`, `build`, `test`)*
- [`frontend/vite.config.ts`](frontend/vite.config.ts) — *Cấu hình bundler Vite và môi trường chạy*
- [`frontend/src/api/`](frontend/src/api/) — *Tầng gọi REST API backend qua Axios (auth, catalog, booking, orders, tickets, staff, admin)*
- [`frontend/src/components/`](frontend/src/components/) — *UI components tái sử dụng theo từng module (layout, booking, detail, tickets, staff, admin, auth)*
- [`frontend/src/pages/`](frontend/src/pages/) — *22 route giao diện cho Guest, Customer, Staff và Admin*
- [`frontend/src/store/`](frontend/src/store/) — *Quản lý trạng thái toàn cục bằng Zustand (`authStore`, `bookingStore`, `cinemaStore`)*
- [`frontend/src/utils/`](frontend/src/utils/) — *Các hàm tiện ích chuẩn hóa lỗi API, định dạng thời gian VN, cache tài khoản và xử lý vé/ảnh*

</details>

<details>
<summary>📁 <code>backend/</code> — <em>Dịch vụ FastAPI + PostgreSQL (Supabase) REST &amp; WebSocket API</em></summary>

- [`backend/README.md`](backend/README.md) — *Tài liệu chi tiết backend, mô hình dữ liệu, API, TMDB import và demo seeding*
- [`backend/app/main.py`](backend/app/main.py) — *Entrypoint FastAPI, cấu hình CORS, security headers, health checks và vòng lặp thu hồi ghế hết hạn*
- [`backend/app/routers/`](backend/app/routers/) — *Các nhóm endpoint: `auth`, `catalog`, `seats`, `orders`, `tickets`, `admin`*
- [`backend/app/create_admin.py`](backend/app/create_admin.py) — *Script CLI tạo tài khoản quản trị viên đầu tiên*
- [`backend/app/seed_demo.py`](backend/app/seed_demo.py) — *Script idempotent khởi tạo dữ liệu rạp, suất chiếu, bắp nước, voucher, tài khoản &amp; vé demo*
- [`backend/app/tmdb_import.py`](backend/app/tmdb_import.py) — *Script nhập và làm mới danh mục phim, diễn viên, backdrop và điểm đánh giá từ TMDB*
- [`backend/db/schema.sql`](backend/db/schema.sql) — *Schema PostgreSQL duy nhất và idempotent cho Supabase (đã gộp toàn bộ bảng/cột TMDB)*
- [`backend/tests/`](backend/tests/) — *Bộ kiểm thử API, demo seed và TMDB importer bằng Pytest*

</details>

<details>
<summary>📁 <code>docs/</code> — <em>Tài liệu thiết kế &amp; theo dõi tiến độ</em></summary>

- [`docs/API.md`](docs/API.md) — *Đặc tả chi tiết hợp đồng REST API, WebSocket và quy tắc phân quyền*
- [`docs/DATABASE.md`](docs/DATABASE.md) — *Sơ đồ thực thể liên kết (ERD) và mô tả bảng dữ liệu*
- [`docs/PROGRESS.md`](docs/PROGRESS.md) — *Nhật ký tiến độ triển khai tính năng (tiếng Việt)*

</details>

<details>
<summary>📁 <em>Cấu hình dự án (Root)</em></summary>

- [`render.yaml`](render.yaml) — *Blueprint triển khai dịch vụ Backend lên Render*
- [`pytest.ini`](pytest.ini) — *Cấu hình chạy kiểm thử Pytest từ thư mục gốc*
- [`package.json`](package.json) — *Scripts tiện ích gọi `build` và `test` cho workspace `frontend/`*

</details>

---

## Hướng dẫn cài đặt

> [!IMPORTANT]
> Đảm bảo máy đã cài đặt **Python 3.11+**, **Node.js 18+**, và có sẵn một cơ sở dữ liệu **PostgreSQL / Supabase** (dùng URL kết nối **direct** hoặc **session pooler**, mã hóa URL nếu mật khẩu có ký tự đặc biệt). Tuyệt đối không commit file `.env`, và đảm bảo `JWT_SECRET` cùng `QR_SIGNING_SECRET` là hai chuỗi ngẫu nhiên khác nhau tối thiểu 32 ký tự.

### Yêu cầu

<img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white" />
<img src="https://img.shields.io/badge/Node.js-18%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" />
<img src="https://img.shields.io/badge/PostgreSQL-Supabase-4169E1?style=flat-square&logo=postgresql&logoColor=white" />
<img src="https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=flat-square&logo=fastapi&logoColor=white" />
<img src="https://img.shields.io/badge/React-18.3-20232A?style=flat-square&logo=react&logoColor=61DAFB" />
<img src="https://img.shields.io/badge/Vite-6-B73BFE?style=flat-square&logo=vite&logoColor=FFD62E" />

### 1. Cài đặt & Khởi chạy Backend (FastAPI + Supabase)

```powershell
# 1. Clone repository và di chuyển vào thư mục backend
git clone https://github.com/KhoaTapCode2006/CineGo_Smart_Cinema.git
cd CineGo_Smart_Cinema\backend

# 2. Tạo và kích hoạt môi trường ảo Python
py -m venv .venv
.\.venv\Scripts\Activate.ps1        # Linux/macOS: source .venv/bin/activate

# 3. Cài đặt thư viện (bao gồm công cụ kiểm thử)
pip install -r requirements-dev.txt
```

Tiếp theo, **tạo thủ công file `backend/.env`** theo mẫu ở mục [Cấu hình `.env`](#cấu-hình-env) bên dưới và khởi tạo cơ sở dữ liệu:

1. Mở [`backend/db/schema.sql`](backend/db/schema.sql) và thực thi trong **Supabase SQL Editor** (hoặc `psql`). File duy nhất này đã gộp đầy đủ các bảng/cột TMDB và thiết kế theo dạng **idempotent** (`IF NOT EXISTS` + bổ sung cột cộng thêm), an toàn khi chạy cho cả database mới lẫn database tạo từ phiên bản cũ.
2. Tạo tài khoản Admin đầu tiên (script sẽ hỏi mật khẩu an toàn):

```powershell
python -m app.create_admin --email admin@example.com --name "CineGo Admin"
```

3. *(Tùy chọn)* Nhập dữ liệu phim từ TMDB và tạo dữ liệu demo (rạp, phòng chiếu, suất chiếu, bắp nước, voucher, tài khoản demo):

```powershell
python -m app.tmdb_import --pages 1           # Nhập phim từ TMDB (cần TMDB_API_READ_ACCESS_TOKEN)
python -m app.seed_demo                       # Thêm --reset để tạo lại, --until YYYY-MM-DD để kéo dài lịch chiếu
```

4. Khởi động máy chủ API:

```powershell
uvicorn app.main:app --reload
```

- Tài liệu tương tác OpenAPI (Swagger): **[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)**
- Endpoint kiểm tra trạng thái: **`/health/live`** và **`/health/ready`**

### 2. Cài đặt & Khởi chạy Frontend (React + Vite)

```powershell
# Mở terminal mới tại thư mục gốc repository
cd frontend
npm install
Copy-Item .env.example .env         # Linux/macOS: cp .env.example .env
npm run dev
```

Mở **[http://localhost:3000](http://localhost:3000)** trên trình duyệt.

- Lưu ý: `VITE_USE_MOCK=true` chỉ giả lập phần **danh mục phim**; các luồng đặt vé, giữ ghế, thanh toán, vé QR, soát vé và trang quản trị luôn yêu cầu backend hoạt động.
- Xem chi tiết các màn hình và danh sách tài khoản demo tại [`frontend/README.md`](frontend/README.md).

### Cấu hình `.env`

**`backend/.env`** (tạo mới tại thư mục `backend/`):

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

# Tùy chọn: Nhập dữ liệu phim từ TMDB
TMDB_API_READ_ACCESS_TOKEN=

# Tùy chọn: Gửi email đặt lại mật khẩu (nếu để trống, ngoài production API trả demo_token)
SMTP_HOST=
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM_EMAIL=
FRONTEND_RESET_URL=
```

**`frontend/.env`** (sao chép từ [`frontend/.env.example`](frontend/.env.example)):

```dotenv
VITE_API_URL=http://localhost:8000/api/v1
VITE_SOCKET_URL=http://localhost:8000
VITE_USE_MOCK=false
```

### Kiểm thử (Testing)

```powershell
# Backend (từ thư mục gốc repository)
python -m pytest

# Frontend (từ thư mục frontend/)
npm test
npm run build   # Kiểm tra TypeScript (tsc --noEmit) và build production
```

---

## Triển khai & Tài liệu hệ thống

### Triển khai Backend trên Render

Triển khai dưới dạng **Render Web Service** bằng Blueprint [`render.yaml`](render.yaml) hoặc cấu hình thủ công:

| Hạng mục | Cấu hình |
| :--- | :--- |
| **Root Directory** | `backend` |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **Health Check Path** | `/health/live` |
| **Environment Variables** | `ENVIRONMENT=production`, `DATABASE_URL`, `JWT_SECRET`, `QR_SIGNING_SECRET`, `CORS_ORIGINS` |

### Tài liệu tham khảo

| Tài liệu | Nội dung |
| :--- | :--- |
| [`docs/API.md`](docs/API.md) | Hợp đồng REST API, WebSocket và quy tắc phân quyền đầy đủ |
| [`docs/DATABASE.md`](docs/DATABASE.md) | Sơ đồ ERD và mô tả cấu trúc cơ sở dữ liệu PostgreSQL |
| [`docs/PROGRESS.md`](docs/PROGRESS.md) | Tiến độ phát triển dự án và các đầu việc tiếp theo |
| [`backend/README.md`](backend/README.md) | Hướng dẫn chuyên sâu cho Backend API, TMDB import và Demo Seeding |
| [`frontend/README.md`](frontend/README.md) | Hướng dẫn giao diện, luồng đặt vé và danh sách tài khoản demo |
| **`/docs` (Swagger UI)** | Tài liệu OpenAPI tự sinh khi chạy backend ở môi trường ngoài production |

---

## Bảo mật & Ghi chú vận hành

- **Xác thực & Phiên làm việc:** JWT thời hạn ngắn kèm cơ chế thu hồi phiên phía server khi đăng xuất, đổi hoặc đặt lại mật khẩu. Mật khẩu được băm bằng **Argon2id** kèm bảo vệ khóa tài khoản khi đăng nhập sai nhiều lần.
- **Đồng thời hóa giữ ghế:** Lệnh giữ ghế có hiệu lực 5 phút, được tuần tự hóa bằng khóa hàng PostgreSQL (`with_for_update`) và ràng buộc partial unique index nhằm ngăn đặt trùng ghế.
- **Thanh toán & Đơn hàng:** Hệ thống chỉ sử dụng thanh toán **giả lập** cho mục đích học thuật, tuyệt đối không lưu thông tin thẻ thật. Mọi phép tính giá vé, bắp nước và chiết khấu voucher đều thực hiện trên server.
- **Vé QR có chữ ký:** Mã QR sử dụng token ký độ entropy cao để xác thực tại cổng và chặn tái sử dụng một cách nguyên tử.
- **WebSocket:** Bộ phát sự kiện (broadcaster) hoạt động cục bộ trong bộ nhớ của một tiến trình (phù hợp cho 1 instance Render; cần pub/sub broker dùng chung nếu mở rộng nhiều instance).

---

## Thành viên dự án

<table width="100%" style="border-collapse: collapse;">
  <tr>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d;">
      <table style="border: none; margin: 0; padding: 0;">
        <tr>
          <td valign="middle" style="border: none; padding: 0 12px 0 0;">
            <img src="https://github.com/KhoaTapCode2006.png?size=140" width="70" height="70" />
          </td>
          <td valign="middle" style="border: none; padding: 0; line-height: 1.4;">
            <strong style="font-size: 16px; color: #58a6ff;">Trần Nguyễn Anh Khoa</strong><br/>
            <a href="https://github.com/KhoaTapCode2006" style="font-size: 13px; color: #8b949e; text-decoration: none;">@KhoaTapCode2006</a>
          </td>
        </tr>
      </table>
      <p style="font-size: 13.5px; color: #c9d1d9; margin-top: 12px; line-height: 1.5; text-align: justify;">
        Phát triển giao diện quản trị Admin (quản lý phim, rạp/phòng chiếu &amp; chỉnh sửa sơ đồ ghế, suất chiếu, dashboard), tích hợp luồng xác thực, khôi phục mật khẩu và khắc phục lỗi giao diện các trang chính.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d;">
      <table style="border: none; margin: 0; padding: 0;">
        <tr>
          <td valign="middle" style="border: none; padding: 0 12px 0 0;">
            <img src="https://github.com/AnhSangNguyen0102.png?size=140" width="70" height="70" />
          </td>
          <td valign="middle" style="border: none; padding: 0; line-height: 1.4;">
            <strong style="font-size: 16px; color: #58a6ff;">Anh Sang Nguyen</strong><br/>
            <a href="https://github.com/AnhSangNguyen0102" style="font-size: 13px; color: #8b949e; text-decoration: none;">@AnhSangNguyen0102</a>
          </td>
        </tr>
      </table>
      <p style="font-size: 13.5px; color: #c9d1d9; margin-top: 12px; line-height: 1.5; text-align: justify;">
        Xây dựng Backend API, script <code>seed_demo</code>, nâng cấp TMDB import và endpoint xem trước voucher. Thiết kế luồng chọn ghế, thanh toán, vé QR, màn hình soát vé nhân viên, xử lý hết hạn phiên và cập nhật tài liệu hệ thống.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d;">
      <table style="border: none; margin: 0; padding: 0;">
        <tr>
          <td valign="middle" style="border: none; padding: 0 12px 0 0;">
            <img src="https://github.com/HieuLe832.png?size=140" width="70" height="70" />
          </td>
          <td valign="middle" style="border: none; padding: 0; line-height: 1.4;">
            <strong style="font-size: 16px; color: #58a6ff;">HieuLe832</strong><br/>
            <a href="https://github.com/HieuLe832" style="font-size: 13px; color: #8b949e; text-decoration: none;">@HieuLe832</a>
          </td>
        </tr>
      </table>
      <p style="font-size: 13.5px; color: #c9d1d9; margin-top: 12px; line-height: 1.5; text-align: justify;">
        Phát triển trang lịch sử và chi tiết đơn hàng khách hàng (<code>/orders</code>, <code>/orders/:orderId</code>), đồng bộ phiên đa tab, cô lập cache theo tài khoản, bảo vệ luồng thanh toán và chuyển tiếp mở thẳng vé QR từ đơn đã thanh toán.
      </p>
    </td>
    <td width="50%" valign="top" style="padding: 15px; border: 1px solid #30363d;">
      <table style="border: none; margin: 0; padding: 0;">
        <tr>
          <td valign="middle" style="border: none; padding: 0 12px 0 0;">
            <img src="https://github.com/THBKhan.png?size=140" width="70" height="70" />
          </td>
          <td valign="middle" style="border: none; padding: 0; line-height: 1.4;">
            <strong style="font-size: 16px; color: #58a6ff;">THBKhan</strong><br/>
            <a href="https://github.com/THBKhan" style="font-size: 13px; color: #8b949e; text-decoration: none;">@THBKhan</a>
          </td>
        </tr>
      </table>
      <p style="font-size: 13.5px; color: #c9d1d9; margin-top: 12px; line-height: 1.5; text-align: justify;">
        Xử lý các tình huống biên trên Frontend (lỗi tải danh mục, ID phim không hợp lệ, trang 404, Việt hóa giao diện xác thực) và khắc phục các lỗi UI phát hiện trong kiểm thử PA5.
      </p>
    </td>
  </tr>
</table>

---

<div align="center">

<img src="https://img.shields.io/badge/Team%2006-NMCNPM-1a1a2e?style=for-the-badge" />
<img src="https://img.shields.io/badge/CineGo-Smart%20Cinema-003087?style=for-the-badge" />

</div>
