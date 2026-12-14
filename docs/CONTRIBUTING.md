# Hướng dẫn phát triển MotoFlow Frontend

Tài liệu cho người viết code frontend: cấu trúc thư mục, nơi bắt đầu khi sửa và quy ước.
Cách chạy project xem [README](../README.md); CI và Cloudflare Pages xem [CICD.md](CICD.md).

---

## 1. Cấu trúc thư mục

Code nằm trong `src/`, chia ba vùng: `app/` ghép ứng dụng, `modules/` chứa nghiệp vụ, `shared/` chứa phần dùng chung.

```text
src/
├── app/                 Ghép ứng dụng: router, AuthProvider
│   ├── routes/          Khai báo URL và nối URL với trang
│   ├── guards/          Chặn người chưa đăng nhập hoặc sai vai trò
│   └── layouts/         Khung đăng nhập và khung dashboard (menu, header)
├── modules/             Mỗi nghiệp vụ giữ trang, component, service và CSS của nó
│   ├── auth/            Đăng nhập, quên mật khẩu, đổi mật khẩu tạm
│   ├── dashboard/       Trang chủ theo vai trò
│   ├── admin/           Tài khoản, lịch sử phân quyền
│   ├── owner/           Màn hình riêng của Owner (phân quyền quản lý, …)
│   ├── branch-manager/  Màn hình riêng của quản lý chi nhánh
│   ├── staff/           Màn hình riêng của nhân viên
│   ├── stores/          Cửa hàng
│   ├── catalog/         Phụ tùng, nhóm phụ tùng, dòng xe
│   ├── pricing/         Bảng giá, quy tắc giá
│   ├── customers/       Khách hàng
│   ├── suppliers/       Nhà cung cấp
│   ├── sales/           Bán hàng nhiều tab, đơn nháp, cọc, thu tiền, in phiếu
│   ├── receivables/     Công nợ, thu nợ
│   ├── receiving/       Đơn nhập hàng, nhận hàng, kiểm nhận, sai lệch nhà cung cấp
│   ├── transfers/       Bổ sung hàng, điều chuyển, nhận hàng, sai lệch điều chuyển
│   ├── inventory/       Tồn kho, lô, biến động, kiểm kê, điều chỉnh
│   ├── operations/      Giao việc kho
│   ├── documents/       Chứng từ kho
│   ├── notifications/   Thông báo
│   ├── reports/         Báo cáo bán hàng, thuế, hóa đơn điện tử
│   └── profile/         Hồ sơ, đổi mật khẩu
└── shared/              Dùng ở nhiều module
    ├── api/             Axios client, access token
    ├── hooks/           Hook dùng chung (useAuth, …)
    ├── labels/          Nhãn tiếng Việt cho trạng thái, loại phiếu
    ├── live/            Làm mới dữ liệu định kỳ
    ├── ui/              Component giao diện dùng chung
    ├── types/           Kiểu dữ liệu dùng chung
    ├── utils/           Tiện ích thuần
    └── assets/styles/   CSS toàn cục
```

### Tìm file theo việc cần làm

| Việc cần sửa | Bắt đầu từ |
|---|---|
| Thêm URL hoặc đổi trang mặc định | `src/app/routes/` |
| Đổi quyền truy cập theo role | `src/app/guards/` |
| Sửa menu theo vai trò, header, bố cục chung | `src/app/layouts/` (`*SidebarNav.tsx`, `DashboardLayout.tsx`) |
| Sửa một màn hình nghiệp vụ | `src/modules/<module>/` |
| Sửa API client, kiểu dùng chung, component chung | `src/shared/` |

## 2. Quy ước

- `app` ghép route, layout và các module; không chứa nghiệp vụ của riêng một màn hình.
- Mỗi `modules/<module>` chứa trang và thành phần thuộc nghiệp vụ đó. Module không nhập trực tiếp trang hoặc component nội bộ của module khác.
- Chỉ đưa vào `shared` thứ thật sự dùng ở nhiều nơi.
- Gọi API qua `shared/api/axiosClient.ts`; proxy local cấu hình trong `vite.config.ts`. API mà FE gọi phải khớp với backend hiện có; cần API mới thì đề nghị nhóm backend.
- Không đặt secret trong biến `VITE_*`: giá trị này đọc được trong trình duyệt.
- Đổi dependency thì commit cả `package-lock.json` vì cài đặt dùng `npm ci`.
- Logic thuần (tính tiền, quy tắc, định dạng) tách ra file `.ts` để test được trong `tests/*.test.mjs`.
- Trước khi mở PR vào `main` (cần 1 approval): `npm run lint && npm test && npm run build`.

## 3. Biến môi trường

| Biến | Ý nghĩa |
|---|---|
| `VITE_API_BASE_URL` | Gốc API, gồm `/api/v1`. Chỉ đặt trên Cloudflare Pages; local để trống thì Vite chuyển `/api` tới `http://127.0.0.1:8080` |
| `VITE_RECEIPT_UPLOAD_ENABLED` | Mặc định bật tải ảnh chứng từ khi nhận hàng; đặt `false` để tắt |
