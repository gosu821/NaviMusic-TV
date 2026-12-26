## Approach
- Read existing files before writing. Don't re-read unless changed.
- Thorough in reasoning, concise in output.
- Skip files over 100KB unless required.
- No sycophantic openers or closing fluff.
- No emojis or em-dashes.
- Do not guess APIs, versions, flags, commit SHAs, or package names. Verify by reading code or docs before asserting.

## README
- Khi thêm hoặc đổi tính năng: cập nhật mục "Tính năng" trong README.md cùng commit đó.
- Commit phát hành ghi dạng `vX.Y.Z: mô tả ngắn` để workflow `readme.yml` tự ghi vào mục "Bản mới nhất". Không sửa tay khối giữa `<!-- CHANGELOG:START -->` và `<!-- CHANGELOG:END -->`.
- App Samsung TV (Tizen 4.0+): HTML/CSS/JS, giao diện chép theo ytm-rs (`src/ui/` của NaviMusic-Desktop-). Trong CSS, 1rem = 10 px của ytm-rs.
- Phiên bản nằm ở `version.json`; CI tạo Release `v<version>` kèm `NaviMusicTV.wgt`. Đổi `index.html`, `config.xml`, `fonts/` hoặc `service/service.js` thì tăng cả `shell`.
- `service/*.js` là ES5 (Node.js 4.4.3), `js/app.js` cho Chromium 56.
