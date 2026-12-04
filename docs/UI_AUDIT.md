# UI Audit

> Sổ ghi của đợt OCD MAX toàn app kotsu. Trạng thái màn: Not inspected / Audited / Fixing / Verified / Blocked. Trạng thái kiểm thử: Verified / Not tested / Blocked / Failed.

- Run date: 2026-12-04
- Scope / depth chosen: whole-app, đủ 6 bước
- Branch / commit baseline: main @ 20f32cc (bản 227)
- Dev server: `python3 -m http.server 8766` trong thư mục repo, http://localhost:8766/
- Identity statement:
  1. App ôn thẻ thay Anki của Nhân, phụ là luyện đề JLPT và bể cá săn mồi.
  2. Màu hồng kẹo, nền chấm bi, chữ viết tay cho tiêu đề, sticker mèo/chó Na vẽ tay, linh vật mèo.
  3. Thoáng, mềm, bo tròn; không có áp lực thời gian.

## 1. Application inventory
- Framework / router / styling: không framework. `app.js` là một IIFE (~3.8k dòng) vẽ bằng template string theo biến trạng thái `TAB`, không có router URL. `style.css` (~2.4k dòng, 346 `!important`, nhiều lớp đè). `anki.js` đọc .apkg, `sw.js` cache offline.
- Build / lint / typecheck / test: không có. Kiểm tra cú pháp bằng `node -e "new Function(...)"`. Kiểm thử bằng script Playwright riêng (ngoài repo).
- Browser automation: Playwright + Chromium có sẵn. `scripts/capture.mjs` của skill dựa vào route URL nên không dùng được; thay bằng script chụp theo thao tác (bấm tab, mở hộp thoại).
- Baseline: 0 lỗi console ở 9 lần chụp (6 cỡ ngày, 3 cỡ đêm); 0 tràn ngang ở mọi màn.

## 2. Route inventory (màn theo trạng thái)
| Màn | Bố cục | Mục đích | Status | Evidence |
|---|---|---|---|---|
| Khóa (nhập mã) | intro | mở app bằng mã | Verified | 00-lock |
| Học thẻ › Tổng quan | sidebar / dock dưới | số thẻ hôm nay, bảng deck | Verified | 01-home |
| Hộp Thêm thẻ / Tạo deck / Tùy chọn deck | modal | | Verified | 01a, 01b, 01c |
| Duyệt thẻ + sửa thẻ | | | Verified | 02, 02a |
| Thống kê thẻ | | | Verified | 03-stats |
| Phiên học + mặt sau | toàn màn | | Verified | 13, 13a |
| Lật thẻ (tự lướt) | toàn màn | | Verified | 14-flip |
| Luyện đề › Bộ đề, chi tiết đề | | | Verified | 04, 06 |
| Phiên làm đề + đã chấm | toàn màn | | Verified | 07, 08 |
| Từ chờ soạn | | | Verified | 09-vq |
| Thống kê luyện đề | | | Verified | 05-examstats |
| Bể cá › File save | | | Verified | 10-saves |
| Bể cá › Cá / Cửa hàng / Chợ / Sổ tay / Cài đặt | | | Verified | 11-tank-* |
| Hệ thống (gồm key khách) | | | Verified | 12-sys |
| Chế độ khách | | | Verified (đợt trước, bản 221–227) | tgrender.js, tgkman.js |

Cỡ đã chụp: 1440, 1280, 1024, 768, 390, 360 (ngày); 1440, 768, 390 (đêm).

## 5. Design-system audit
- Token màu đã có (`--ink*`, `--bee`, `--card`, `--line`, `--ok`, `--ng`, `--shadow`), font `--ui` Nunito, `--jp` Zen Maru Gothic, chế độ đêm qua `:root[data-mode="night"]`.
- Bo góc dùng 10 giá trị (999px, 50%, 8–26px), cỡ chữ có nửa bậc (11.5, 12.5, 13.5). Chưa gom về thang chung.
- Để nguyên có chủ đích: gom token và gỡ `!important` hàng loạt. Nhiều lớp đè chồng nhau theo từng bản; đổi cả loạt dễ vỡ giao diện Nhân đã duyệt (Nhân từng rollback các đợt đổi giao diện lớn bản 130–134). Chỉ sửa có mục tiêu.
- Component chung đã sửa: thông báo (toast), hàng deck, nút sắp xếp, segment chọn khoảng thời gian, dock bể cá.

## 7. Findings
| ID | Sev | Màn/Component | Defect | Evidence | Status | Fix ref |
|---|---|---|---|---|---|---|
| F1 | P1 | toast (mọi màn) | Nhiều thông báo cùng lúc đè lên nhau thành chữ chồng chữ, không đọc được; che subnav | w1440-day-01-home, w360-day-01-home | Fixed | 228 |
| F2 | P1 | Bảng deck ≤420px | Tên deck bị cắt còn 4–5 chữ (HCM2…, PRM3…, Gramma…); deck cấp 3 lệch cột số 8px sang phải | w360-day-01-home | Fixed | 228 |
| F3 | P1 | Thống kê thẻ 360px | Segment 1 tháng/3 tháng/1 năm/Tất cả tràn, "Tất cả" bị cắt | w360-day-03-stats | Fixed | 228 |
| F4 | P1 | Dock bể cá 360px | Nút "Thay nước" lòi ra ngoài khung | w360-day-11-tank-fish | Fixed | 228 |
| F5 | P2 | Thống kê luyện đề ≤600px | Tên dạng câu bị bóp thành 3 dòng cạnh thanh | w360-day-05-examstats | Fixed | 228 |
| F6 | P2 | Nút Sắp xếp, nút ▾ gập deck | Vùng bấm 64×21 và 24×22, dưới 24px | report-day.json | Fixed | 228 |
| F7 | P2 | Ô công cụ "Nhập .apkg" 360px | Chữ bẻ thành 2 dòng, lệch với 3 ô bên cạnh | w360-day-01-home | Fixed | 228 |
| F8 | P2 | toast | Không có `role=status`, trình đọc màn hình không đọc | mã `toast()` | Fixed | 228 |
| F9 | P3 | Nhãn "Tốc độ game…" | Máy dò báo chữ tràn, nhưng nằm trong mục "Luật chơi" đang gập | 11-tank-earn | Deferred (dương tính giả) | |
| F10 | P3 | Thanh tiến độ, chip lọc | Cao 29–30px, đạt mức 24px nhưng dưới 32px | report-day.json | Deferred | |
| F11 | P3 | Thang bo góc, cỡ chữ | Nhiều giá trị lẻ | style.css | Deferred | |

## 12. Blocked items
| Item | Reason | Needed to unblock |
|---|---|---|
| Đồng bộ Firebase thật | Kiểm thử không được đụng dữ liệu thật của Nhân và Na | Chỉ kiểm bằng Firestore giả (đã làm cho key khách) |
| Thông báo đẩy, âm thanh, tay cầm | Chromium headless không phát/không có thiết bị | Thử tay trên máy thật |
| Bộ .apkg thật ngoài gói thử | Không có file thật trong môi trường thử | |

## 6. Page-by-page (tóm tắt)
- Đã xem ảnh từng màn ở 360 và 1440 (ngày), đối chiếu 768/390 đêm qua báo cáo máy dò. Màn không ghi lỗi trong bảng 7 là đạt sau khi xem ảnh.
- Before: `shots/ocdA/base/`, After: `shots/ocdA/after/` (ảnh để ngoài repo, trong máy thử).

## 8. Fixes implemented
| ID | Change | Files | Verified by |
|---|---|---|---|
| F1, F8 | `toast()` đặt thông báo vào cột `#toasts` (role=status, aria-live), tối đa 3 cái, câu dài hiện 3,2 s | app.js, style.css | ảnh after w360/w1440-01-home; tadv.js: bấm 6 lần còn 3 thông báo |
| F2 | ≤420px: tên deck xuống tối đa 2 dòng, cột số 38px, thụt lề 12px/cấp, `min-width:0` để cột số các cấp thẳng hàng | style.css | tdeck.js: mọi cấp cột số 168–290, nút ⋯ 294–328; tên 70 ký tự liền vẫn thẳng cột |
| F3 | ≤420px: segment khoảng thời gian chiếm cả hàng, chữ 12.5px | style.css | ảnh after w360-03-stats |
| F4 | ≤420px: dock bể cá thu padding, icon 30px, chữ 13px | style.css | ảnh after w360-11-tank-fish |
| F5 | ≤600px: hàng tỉ lệ đúng (`.accrow`) xếp tên trên, thanh + số dưới | app.js, style.css | ảnh after w360-05-examstats |
| F6 | `.sortbtn` cao 26px, `.deckrow .tw` cao 32px | style.css | report after: 64×26, 24×32 |
| F7 | `.tool span` không bẻ dòng | style.css | ảnh after w360-01-home |

## 9. Adversarial scenarios
| Scenario | Route | Status | Evidence |
|---|---|---|---|
| Tên deck 70 ký tự không dấu cách | bảng deck 360px | Verified | tadv.js: hàng cao 67px, không tràn |
| Nhiều thông báo liên tiếp | mọi màn | Verified | tadv.js: còn 3 |
| Mất mạng (Firebase bị chặn) | mọi màn | Verified | chip "Mất mạng", 0 lỗi console |
| Tên cá rất dài | bể cá | Verified | ảnh 11-tank-fish, thông báo 2 dòng |
| Đi bằng phím Tab | Học thẻ | Verified | thứ tự: chip đồng bộ, subnav, nút công cụ, bể nhỏ, Sắp xếp, ▾, tên deck |
| Chế độ đêm | 1440/768/390 | Verified | report-night.json: 0 tràn, 0 lỗi |

## 10. Tests executed
| Command / tool | Scope | Result | Notes |
|---|---|---|---|
| ocd.js (Playwright) | 23 màn × 6 cỡ ngày + 3 cỡ đêm | Verified | 0 lỗi console, 0 tràn ngang |
| ocdex.js | chi tiết đề, phiên làm đề, sau khi chấm (360, 390, 1440) | Verified | 0 tràn |
| tdeck.js, tadv.js | bảng deck, thử phá | Verified | |
| node new Function(app.js) | cú pháp | Verified | |

## 13. Deferred improvements
- Gom thang bo góc và cỡ chữ, gỡ bớt `!important`: để riêng, cần Nhân duyệt vì đổi nhìn toàn app.
- Chip lọc, nút Bật/Tắt cao 29–38px: đạt 24px, chưa tới 44px khuyên dùng cho cảm ứng.
