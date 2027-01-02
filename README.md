<img src="icon.png" width="96" alt="icon">

# NaviMusic TV (Samsung TV)

[ytm-rs](https://github.com/grapedjuice/ytm-rs) trên Samsung TV: giao diện chép theo ytm-rs, điều khiển bằng remote. Cho TV chạy Tizen 4.0 trở lên (đời 2018 trở lên). Chạy riêng trên TV, không cần bật máy tính. Không đăng nhập vẫn nghe được.

![Trang chủ](docs/home.jpg)
![Đang phát](docs/now-playing.jpg)

(Ảnh chụp với dữ liệu thử.)

## Tính năng
- **Giao diện ytm-rs** (chủ đề Aeri): thanh bên, thanh tìm kiếm, kệ bìa và lưới bài hát, trang album, danh sách phát, nghệ sĩ, thanh phát, ngăn hàng đợi, bảng Cài đặt, cùng kích thước, phông chữ và biểu tượng.
- **Nền hoạt hình Kawarp** lấy từ bìa bài đang phát, màu nhấn theo bìa.
- **Đang phát** với lời chữ lớn chạy từng chữ như ytm-rs: quét sáng, phát sáng, chữ ngân dài nổi từng ký tự, giọng bè nhỏ bên dưới, hát đôi chia hai bên, chấm chờ đoạn nhạc dạo; chọn một dòng để phát từ đó; chỉnh lệch lời.
- **Nguồn lời**: Unison, LRCLIB (cả lời tính giờ từng chữ), lời của YouTube Music. Bài không có lời từng chữ thì chạy theo dòng. Chưa dùng được Better Lyrics vì cần khóa riêng của tác giả ytm-rs.
- **Thao tác mượt**: cuộn trang do chip đồ họa của TV kéo, nền và hiệu ứng nhẹ hơn.
- Trang chủ (lọc theo tâm trạng), khám phá, tìm kiếm có gợi ý, dán link YouTube, đài phát, tự phát bài tương tự.
- Thư viện trên TV: bài đã thích, album, danh sách, nghệ sĩ đã lưu, nhật ký nghe.
- **Đăng nhập Google** bằng điện thoại: trang chủ, thư viện, bài đã thích của bạn; thích và lưu trên TV được ghi vào tài khoản.
- Tự cập nhật khi mở app.

Khác ytm-rs: chưa có Cùng nghe, Recap, các chủ đề khác, bộ chỉnh âm. Chỉ nghe trực tuyến.

## Cài lần đầu (khoảng 10 phút, làm một lần)

Samsung chỉ cho cài app ngoài kho khi app được ký riêng cho TV của bạn. Công cụ miễn phí [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung/releases) (của bên thứ ba, có tiếng Việt) làm việc đó. TV và điện thoại/máy tính phải chung Wi-Fi.

1. Tải [NaviMusicTV.wgt](https://github.com/gosu821/NaviMusic-TV/releases/latest/download/NaviMusicTV.wgt).
2. Cài Apps2Samsung: Android tải file `-android.apk`, Windows tải file `-win-x64.zip`.
3. Trên TV: mở **Ứng dụng (Apps)**, bấm `1 2 3 4 5` (remote không có phím số thì dùng bàn phím số trên màn hình). Bật **Developer Mode**, nhập **Host PC IP** là IP của điện thoại/máy tính đang chạy Apps2Samsung (app có hiện IP này), bấm OK.
4. Giữ nút nguồn trên remote tới khi TV khởi động lại.
5. Mở Apps2Samsung, chọn TV, chọn **Cài tệp .wgt hoặc .tpk**, chọn `NaviMusicTV.wgt`. Lần đầu công cụ mở trang đăng nhập Samsung để tạo chứng chỉ.
6. Mở **NaviMusic** trong danh sách ứng dụng của TV.

Sau đó app tự cập nhật. Chỉ phải cài lại khi Cài đặt > Giới thiệu báo "cần cài lại app" hoặc khi chứng chỉ Samsung hết hạn.

## Đăng nhập Google

1. Trên TV bấm **Đăng nhập** ở góc trên bên phải: hiện mã 8 ký tự.
2. Trên điện thoại (cùng Wi-Fi) mở app [NaviMusic YTM](https://github.com/gosu821/NaviMusic-Android/releases/latest) 0.3.2 trở lên, vào Cài đặt > NaviMusic TV, nhập mã, bấm **Đăng nhập cho TV**.
3. Đăng nhập trên trang của Google. TV tự vào tài khoản.

Mật khẩu không qua TV. Phiên đăng nhập được mã hóa bằng mã trên TV (AES-256-GCM), chỉ lưu trong app trên TV và chỉ gửi tới YouTube. Đăng xuất: bấm tên tài khoản trên TV.

## Remote

| Phím | Việc |
|---|---|
| Mũi tên, OK, Quay lại | Di chuyển, chọn, lùi |
| Giữ OK | Menu ⋮ của bài, album, danh sách |
| Xuống dưới cùng | Vào thanh phát; lên thêm một nấc là thanh thời gian, trái/phải tua 10 giây |
| Phát/Dừng, Tới, Lùi | Điều khiển nhạc |
| Đỏ / Xanh lá / Vàng / Xanh dương (nếu remote có) | Thích / Phát tiếp / Hàng đợi / Đang phát |

## Khi có lỗi

Vào Cài đặt > Giới thiệu, chụp phần **Chẩn đoán**. TV chạy chậm thì tắt Cài đặt > Giao diện > Nền hoạt hình.

## Bản mới nhất
<!-- CHANGELOG:START -->
- **v1.1.2** (2027-01-02): đăng nhập Google được cả khi TV không đọc nổi trang YouTube (Parse Error)
<!-- CHANGELOG:END -->

## Cho người sửa code

- `index.html`: vỏ, bật dịch vụ nền rồi tải `app.js`, `app.css` từ nó.
- `service/service.js`: máy chủ nhỏ trên TV (127.0.0.1:8931), tự cập nhật từ Release mới nhất. `service/core.js`: lấy dữ liệu và luồng nhạc, theo `src/ytmapi.rs`, `src/ytm.rs`, `src/innertube.rs`, `src/lyrics.rs` của ytm-rs.
- `js/app.js`, `css/app.css`: giao diện, theo `src/ui/`, `src/art.rs`, `src/shader.rs`.
- Phát hành: tăng `version` trong `version.json` rồi đẩy lên `main`. Đổi phần vỏ thì tăng cả `shell`: bản đã cài sẽ báo cần cài lại.
- Thử: `python3 test/ui.py` (YouTube giả, bấm như remote), `node test/live.js` (YouTube thật).

## Giấy phép

GPL-3.0 (`LICENSE`), như ytm-rs của grapedjuice. Nền Kawarp: MIT © Better Lyrics. Phông Inter: SIL OFL 1.1. Biểu tượng Lucide: ISC.
