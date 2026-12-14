# MotoFlow – Frontend

**MotoFlow** là hệ thống quản lý bán hàng và kho cho chuỗi cửa hàng phụ tùng xe máy **Nga Minh** (3 cửa hàng và 1 kho tổng).
Đây là đồ án tốt nghiệp (capstone) SEP490 nhóm G64, Đại học FPT.

Repo này là **giao diện web** của hệ thống. REST API nằm ở repo [MotoFlow_BE](https://github.com/CapstoneProject-MotoFlow/MotoFlow_BE).

---

## Bài toán

Trước MotoFlow, cửa hàng quản lý bán hàng, nhập hàng và chuyển hàng giữa các chi nhánh bằng sổ sách và Excel, nên:

- không biết chính xác tồn kho từng cửa hàng tại một thời điểm;
- khó theo dõi hàng sai, thiếu, hỏng khi nhận từ nhà cung cấp hoặc khi điều chuyển nội bộ;
- công nợ khách hàng và giá bán theo từng cửa hàng không thống nhất.

MotoFlow gom các nghiệp vụ đó vào một hệ thống chung, mỗi vai trò có màn hình và menu riêng.

## Vai trò người dùng

| Vai trò | Công việc chính trên giao diện |
|---|---|
| **Admin** | Quản lý tài khoản, cấp lại mật khẩu, xem lịch sử phân quyền |
| **Owner** (chủ cửa hàng) | Cấu hình cửa hàng, giá bán, phân quyền cho quản lý, duyệt điều chỉnh và sai lệch, xem báo cáo |
| **Branch Manager** (quản lý chi nhánh) | Điều hành một cửa hàng: nhập hàng, điều chuyển, kiểm kê, giao việc kho, xử lý sai lệch |
| **Staff** (nhân viên) | Bán hàng, soạn hàng, kiểm nhận hàng, đếm kiểm kê theo việc được giao |

## Chức năng chính

- **Bán hàng** nhiều tab cùng lúc: bán lẻ, bán buôn, đơn nháp, đặt cọc, tách đơn, thu tiền mặt và chuyển khoản, ghi nợ, in phiếu bán lẻ và phiếu bán buôn.
- **Danh mục:** phụ tùng (tìm theo tên, mã, mã OEM, dòng xe), khách hàng, nhà cung cấp, bảng giá.
- **Nhập hàng:** đơn nhập hàng (DNH), nhận hàng và kiểm nhận kèm ảnh chứng từ, xử lý hàng thừa, thiếu, sai, hỏng với nhà cung cấp.
- **Điều chuyển nội bộ:** yêu cầu bổ sung hàng, lệnh điều chuyển, soạn hàng, nhận hàng, xử lý sai lệch.
- **Kho:** tồn kho theo lô (NSX, HSD), biến động kho, kiểm kê (nhập Excel), tồn đầu kỳ, phiếu điều chỉnh.
- **Công nợ:** danh sách công nợ, thu nợ, quyền mua nợ.
- **Vận hành:** trang chủ theo vai trò với việc đang chờ, giao việc kho, thông báo.
- **Báo cáo:** doanh thu, lợi nhuận, xuất nhập tồn, thuế hộ kinh doanh, hóa đơn điện tử, xuất Excel.

## Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Giao diện | React 19, TypeScript, React Router 7 |
| Build | Vite |
| Gọi API | Axios, JWT access token + refresh token (cookie) |
| Khác | read-excel-file (nhập Excel kiểm kê) |
| Kiểm tra | ESLint, Prettier, `node --test` cho logic thuần |
| Triển khai | Cloudflare Pages (site), GitHub Actions (lint, test, build) |

## Kiến trúc

```
Trình duyệt ──► MotoFlow_FE (React, Cloudflare Pages)
                     │  HTTPS /api/v1/*  (JWT)
                     ▼
              MotoFlow_BE (Spring Boot) ──► PostgreSQL
```

Code trong `src/` chia ba vùng: `app/` (route, phân quyền theo vai trò, layout), `modules/<nghiệp-vụ>/` (trang và component của từng nghiệp vụ), `shared/` (API client, component và tiện ích dùng chung).
Chi tiết cấu trúc và quy ước: [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

---

## Chạy project

Cần Node.js 22 trở lên (CI dùng Node 24). Tại thư mục repo:

```bash
npm ci
npm run dev
```

Mở `http://localhost:5173`. Vite chuyển các request `/api/*` tới backend ở `http://127.0.0.1:8080`, nên cần chạy backend trước theo README của [MotoFlow_BE](https://github.com/CapstoneProject-MotoFlow/MotoFlow_BE) (có sẵn dữ liệu và tài khoản demo).

### Lệnh thường dùng

```bash
npm run dev       # chạy môi trường phát triển
npm run lint      # kiểm tra quy tắc code
npm test          # chạy test trong tests/
npm run build     # kiểm tra TypeScript và tạo dist/
npm run preview   # xem thử bản build
```

Chạy lại `npm ci` khi `package.json` hoặc `package-lock.json` thay đổi.

---

## Triển khai

- PR hoặc push vào `main`: GitHub Actions chạy `npm ci → lint → test → build`.
- Push vào `main`: Cloudflare Pages build lại và xuất bản production. Biến `VITE_API_BASE_URL` trên Pages là gốc API, gồm `/api/v1`.

Chi tiết: [docs/CICD.md](docs/CICD.md).

---

## Nhóm phát triển (SEP490-G64)

| Thành viên | Vai trò |
|---|---|
| Vũ Xuân Trường | Project Manager |
| Nguyễn Minh Anh | Business Analyst |
| Nguyễn Quang Vinh | Backend, kiến trúc |
| Dương Văn Hoàng Mạnh | Backend, môi trường test, triển khai |
| Hoàng Bảo Linh | Frontend |

Tài liệu dự án (SRS, SDS, kế hoạch, test) do nhóm quản lý riêng, không nằm trong repo này.
