# Nova Chat . VN — Secure Login + Real Payment Edition

Project này đã thêm toàn bộ phần nền tảng để bán gói thật:

- Firebase Authentication: Email/Password + Google
- Cloud Firestore: tài khoản + lịch sử chat
- Free / Go / VIP / Pro do SERVER quyết định
- Không thể tự hack Pro bằng localStorage/DevTools
- Daily quota + rate limit theo phút trên server
- OpenAI Responses API qua Cloud Functions
- Firebase Hosting + robots/meta để đưa lên Google
- **payOS cho Việt Nam**: QR/chuyển khoản, webhook xác minh HMAC
- **Stripe**: subscription + Checkout + Billing Portal nếu merchant ở quốc gia Stripe hỗ trợ
- Webhook idempotency, không cộng gói 2 lần
- Firestore Rules cấm client sửa plan/usage/payment
- Secret Manager giữ OpenAI/payment keys


## 💰 Giá Nova mới

Giá cho người dùng thường:
- Go: **50.000đ / tháng**
- VIP: **100.000đ / tháng**
- Pro: **200.000đ / tháng**
- Free: **0đ**

Tài khoản **Owner** vẫn có thể dùng Free / Go / VIP / Pro với giá **0đ**.

Với payOS, backend thu đúng các mức 50.000 / 100.000 / 200.000 VND và cấp 30 ngày truy cập.
Với Stripe, bạn phải tạo/cập nhật các recurring Price tương ứng rồi điền các Price ID mới vào `BILLING_CONFIG`.

## Gói mặc định

| Gói | Giá payOS | Thời hạn | Tin/ngày | Tin/phút |
|---|---:|---:|---:|---:|
| Free | 0đ | — | 20 | 5 |
| Go | 50.000đ | 1 tháng (30 ngày với payOS) | 100 | 10 |
| VIP | 100.000đ | 1 tháng (30 ngày với payOS) | 300 | 20 |
| Pro | 200.000đ | 1 tháng (30 ngày với payOS) | 1.000 | 30 |

VIP/Pro được phép bật Web Search. Pro có hạn mức cao chứ không “vô hạn” để tránh người xấu đốt chi phí AI.

## 1. Firebase

1. Tạo Firebase project.
2. Authentication → bật:
   - Email/Password
   - Google
3. Firestore → tạo database.
4. Hosting → bật Hosting.
5. Nâng project lên Blaze để deploy Cloud Functions.

Cloud Functions cần Blaze để deploy. Blaze vẫn có hạn mức miễn phí, nhưng hãy đặt budget alert/spend cap.

## 2. Cài Firebase CLI

```bash
npm install -g firebase-tools
firebase login
firebase use --add
cd functions
npm install
cd ..
```

## 3. OpenAI secret

```bash
firebase functions:secrets:set OPENAI_API_KEY
```

Nhập key backend. Không bao giờ đặt key trong `public/app.js`.

---

# Cách A — payOS (phù hợp thanh toán VN)

payOS yêu cầu tài khoản đã xác thực và kênh thanh toán có:
- Client ID
- API Key
- Checksum Key

Project gọi API production:
`https://api-merchant.payos.vn/v2/payment-requests`

Webhook:
`https://YOUR_PROJECT.web.app/api/billing/payos-webhook`

Tạo secret:

```bash
firebase functions:secrets:set BILLING_CONFIG
```

Dán JSON một dòng:

```json
{"provider":"payos","appUrl":"https://YOUR_PROJECT.web.app","payos":{"clientId":"YOUR_CLIENT_ID","apiKey":"YOUR_API_KEY","checksumKey":"YOUR_CHECKSUM_KEY"}}
```

Sau khi deploy:
1. Vào kênh thanh toán payOS.
2. Đặt webhook URL:
   `https://YOUR_PROJECT.web.app/api/billing/payos-webhook`
3. Thanh toán Go/VIP/Pro.
4. payOS gửi webhook.
5. Server xác minh HMAC SHA-256.
6. Nếu `orderCode`, amount và signature đúng, Firestore mới mở gói trong 30 ngày.

**Không dùng `returnUrl` để cấp Pro.** Return URL chỉ để giao diện quay về app; quyền gói chỉ được cấp sau webhook đã xác minh.

---

# Cách B — Stripe subscription

Stripe hiện không liệt kê Việt Nam trong danh sách quốc gia/vùng hỗ trợ mở merchant trực tiếp. Nếu bạn có merchant hợp lệ ở quốc gia Stripe hỗ trợ, dùng cấu hình này.

Tạo 3 recurring Prices trong Stripe cho Go/VIP/Pro và bật Billing Portal.

```bash
firebase functions:secrets:set BILLING_CONFIG
```

Ví dụ:

```json
{"provider":"stripe","appUrl":"https://YOUR_PROJECT.web.app","stripe":{"secretKey":"sk_test_...","webhookSecret":"whsec_...","priceGo":"price_...","priceVip":"price_...","pricePro":"price_..."}}
```

Webhook URL:
`https://YOUR_PROJECT.web.app/api/billing/stripe-webhook`

Events:
- checkout.session.completed
- customer.subscription.created
- customer.subscription.updated
- customer.subscription.deleted
- invoice.payment_failed

Stripe webhook được xác minh bằng `Stripe-Signature`.

---

# 4. Test

```bash
firebase emulators:start
```

Test ít nhất:

- đăng ký Email/Password
- Google login
- email verification
- User A không đọc chat User B
- sửa localStorage không đổi plan
- gửi `{"plan":"pro"}` giả không có tác dụng
- client không ghi được `users/{uid}.plan`
- Free chạm 20 tin/ngày thì server chặn
- rate limit hoạt động
- payOS: sai signature → 400
- payOS: sai amount → không cấp gói
- webhook lặp → không cộng gói lần 2
- Stripe test mode nếu dùng Stripe
- hủy/expire → plan trở về Free đúng lúc

# 5. Deploy

```bash
firebase deploy --only firestore:rules,functions,hosting
```

Website sẽ có:
- `https://PROJECT_ID.web.app`
- `https://PROJECT_ID.firebaseapp.com`

# 6. Đưa lên Google Search

1. Google Search Console
2. Add property / URL prefix
3. URL Inspection
4. Request indexing

`robots.txt` đã `Allow: /`.

# 7. Chống hack Pro

Luồng thật:

Browser
→ Firebase ID token
→ Cloud Function verify token
→ Server đọc plan trong Firestore
→ Server kiểm tra quota
→ Server mới gọi AI

Người dùng không thể mở Pro thật bằng:
- sửa HTML
- sửa JavaScript
- sửa localStorage
- tự gửi `plan=pro`

Vì server không tin các dữ liệu đó.

Paid plan chỉ thay đổi từ:
- payOS webhook có HMAC hợp lệ, hoặc
- Stripe webhook có chữ ký Stripe hợp lệ.

# 8. Trước khi bán thật

Bạn vẫn cần:
- tài khoản thanh toán đủ điều kiện của provider
- tài khoản ngân hàng/doanh nghiệp/cá nhân đã xác minh theo yêu cầu provider
- Privacy Policy
- Terms of Service
- chính sách hoàn tiền/hủy
- quy định thuế/pháp lý phù hợp
- budget alert / spend cap cho Firebase và AI
- kiểm thử test mode trước live

Project code không thể tự tạo tài khoản ngân hàng, merchant account hay nhận tiền thay bạn.


## 👤 15 nhân vật
Nova có thêm mục **Chọn nhân vật** với 15 avatar: Nova, Luna, Aria, Kai, Sol, Yuki, Ivy, Rex, Mira, Leo, Zoe, Axel, Sky, Nox và Lumi.
Nhân vật đã chọn được lưu trên thiết bị và xuất hiện ở tài khoản + tin nhắn của người dùng.


## ✨ 5 nhân vật Premium mới — phân chia đúng gói
- **GO (1): Aurora** — Celestial Queen
- **VIP (2): Seraphina, Orion**
- **PRO (2): Elysium, Celestia** — hai nhân vật Legendary đẹp nhất
- **Owner:** mở khóa toàn bộ 20 nhân vật miễn phí

Khóa Premium được kiểm tra theo gói server-verified khi dùng tài khoản online.
Endpoint `/api/character/set` từ chối nhân vật Premium nếu gói thật không đủ.


## 👦👧 Cân bằng nhân vật
Đã sửa thành **10 nhân vật nam + 10 nhân vật nữ**.
Nhân vật nam có kiểu tóc ngắn, mặt và outfit riêng để nhìn nam rõ hơn.

Premium:
- GO: Aurora (nữ)
- VIP: Seraphina (nữ), Orion (nam)
- PRO: Elysium (nam), Celestia (nữ)


## ✨ Nova Media Studio
- Tạo ảnh: GPT-Image-2
- Tạo video: Sora 2 / Sora 2 Pro
- Ảnh có 3 kích thước + 3 mức chất lượng
- Video 4/8/12 giây, ngang hoặc dọc
- Poll tiến trình + xem/tải video
- Local Owner: chạy `START_NOVA_MEDIA_MAC.command`
- Firebase: dùng `/api/media/*`

**Cảnh báo:** OpenAI Sora API đang deprecated và dự kiến ngừng ngày 24/09/2026. Sau ngày này cần thay backend video.


## 📷 Ảnh & ảnh màn hình trong câu hỏi
Nova giờ hỗ trợ:
- 🖼️ chọn ảnh từ máy
- 🖥️ chụp màn hình/cửa sổ/tab
- dán ảnh clipboard
- kéo-thả ảnh
- tự nén ảnh
- AI vision nhận ảnh qua `input_image`
- Owner local server có `/api/chat` để AI xem ảnh khi chạy `START_NOVA_MEDIA_MAC.command`


## 💜 VIP Trial miễn phí 7 ngày
Nova có thêm nút **Dùng thử VIP miễn phí**.

Quy tắc:
- **7 ngày**
- **1 lần / tài khoản**
- **không cần nhập thẻ**
- Free hoặc Go có thể thử VIP
- VIP/Pro không cần trial
- trial nằm ở Firestore/server, không ở localStorage
- khi trial hết hạn, người dùng tự quay về gói thật trước đó (Free hoặc Go)
- Owner không cần trial vì đã mở khóa toàn bộ


## 🎧 Trò chuyện bằng giọng nói
Nova có thêm một chế độ Voice Chat riêng:
- bấm **🎧 Trò chuyện bằng giọng nói**
- Nova nghe người dùng nói
- chuyển giọng nói thành chữ
- gửi câu hỏi cho AI
- Nova đọc câu trả lời thành tiếng
- tự bật mic lại sau khi trả lời
- có Bắt đầu / Tạm dừng / Kết thúc
- Owner dùng tốc độ/giọng đã chọn trong cài đặt giọng nói

Microphone cần quyền trình duyệt. Voice Chat hoạt động tốt nhất trên Chrome/Edge và localhost/HTTPS.


## 🗑️ Xóa cuộc trò chuyện kiểu ChatGPT
- mỗi cuộc trò chuyện có nút `⋯`
- chọn **Xóa cuộc trò chuyện**
- Nova hỏi xác nhận trước khi xóa
- nếu xóa cuộc chat đang mở, Nova chuyển sang chat khác
- nếu không còn chat nào, Nova tự tạo một `New chat`
- bản đăng nhập thật xóa chat khỏi `users/{uid}/chats/{chatId}`
- Owner Demo xóa khỏi dữ liệu local trên máy


## 🔐 Màn hình Đăng nhập / Đăng ký mới
Đã thiết kế lại màn hình auth theo phong cách tối giản giống các ứng dụng AI hiện đại:
- logo Nova ở giữa
- `Tiếp tục với Google`
- tab `Đăng nhập` / `Đăng ký`
- email + mật khẩu
- đăng ký có `Nhập lại mật khẩu`
- nút hiện / ẩn mật khẩu
- thông báo lỗi dễ hiểu
- màn hình toàn trang trên desktop và mobile

**Bản Firebase thật:** hoạt động khi Nova chạy trên Firebase Hosting/Emulator đã cấu hình.

**OWNER_DEMO_GIA_MOI.html:** có cùng giao diện, nhưng Firebase không được giả lập. Có nút `👑 Vào Owner Demo` để vào thử ngay.


## 🔥 Firebase Hosting + Emulator ready

Nova đã được cấu hình cho Firebase Emulator Suite:

- Hosting: `127.0.0.1:5000`
- Emulator UI: `127.0.0.1:4000`
- Auth: `127.0.0.1:9099`
- Firestore: `127.0.0.1:8080`
- Functions: `127.0.0.1:5001`

### Mac
Chạy `SETUP_AND_RUN_FIREBASE_MAC.command` lần đầu.

Sau khi đã cài Firebase CLI, có thể dùng `RUN_FIREBASE_EMULATOR_MAC.command`.

### Firebase cloud
Đăng nhập bằng `firebase login`, chọn project bằng `firebase use --add`, sau đó chạy `DEPLOY_FIREBASE_MAC.command`.

`.firebaserc` mặc định dùng project demo `nova-chat-vn-demo` để Emulator có project ID ổn định. Khi kết nối project thật, `firebase use --add` sẽ cập nhật project được chọn.


# 💙 Nova Offline — 0đ API

Bản này **không gọi OpenAI API** và không cần Firebase để sử dụng phần Offline.

Có:
- đăng ký / đăng nhập local trên máy
- tài khoản Khách
- Owner Offline
- lịch sử chat local
- xóa cuộc trò chuyện
- 20 nhân vật
- gửi ảnh / screenshot / kéo thả / dán ảnh
- giọng đọc
- Voice Chat bằng Web Speech API + bộ trả lời offline
- phép tính đơn giản, ngày giờ, một số câu chào và từ vựng

Đã tắt để tránh phí:
- AI online
- AI Vision thật
- tạo ảnh AI
- tạo video AI
- web search AI

Mac: chạy `START_NOVA_OFFLINE_MAC.command`.
Windows: chạy `START_NOVA_OFFLINE_WINDOWS.bat`.

Lưu ý: vì không có backend, tài khoản và gói trong bản Offline chỉ là dữ liệu local trên máy, không có bảo mật thanh toán như server thật.


# 🤖 Nova Local AI 0đ API

- Ollama: hỏi đáp + vision nếu model hỗ trợ
- ComfyUI: tạo ảnh AI local
- FFmpeg: Video Local Basic
- ComfyUI API workflow: video local nâng cao
- Không cần OpenAI API key

Mac: `SETUP_NOVA_LOCAL_AI_MAC.command` lần đầu, sau đó `START_NOVA_LOCAL_AI_MAC.command`.

Không thể đảm bảo trả lời tất cả câu hỏi; khả năng phụ thuộc model local và phần cứng.


## 💳 Tính năng hiển thị dưới Free / Go / VIP / Pro
Trang chọn gói đã được thiết kế lại theo kiểu thẻ so sánh:

- **Free — 0đ/tháng:** các tính năng cơ bản.
- **Go — 50.000đ/tháng:** tất cả Free + hạn mức cao hơn + Aurora + VIP Trial.
- **VIP — 100.000đ/tháng:** tất cả Go + ảnh/video + Seraphina & Orion; có nhãn **PHỔ BIẾN**.
- **Pro — 200.000đ/tháng:** tất cả VIP + hạn mức cao nhất + ComfyUI Video Workflow + Elysium & Celestia + toàn bộ Premium.

Cả `OWNER_DEMO_GIA_MOI.html` và `public/index.html` đều có danh sách tính năng dưới từng gói.


## 🔊 Giọng nói Local tốt hơn trên Mac
Nova giờ ưu tiên **giọng hệ thống macOS** qua lệnh `say` thay vì `speechSynthesis` của trình duyệt.

Có:
- danh sách giọng đang cài trên Mac
- tự ưu tiên giọng tiếng Việt nếu có
- chỉnh tốc độ 100–220 từ/phút
- nghe thử
- dừng phát
- Voice Chat dùng cùng giọng Mac local
- fallback sang giọng trình duyệt nếu máy không hỗ trợ

Không cần API key và không phát sinh tiền API.

Để có giọng đẹp hơn nữa, có thể tải thêm giọng chất lượng cao trong cài đặt giọng nói của macOS; Nova sẽ tự thấy giọng mới khi bấm kiểm tra lại/mở lại app.


## 🇻🇳 Vietnamese Neural HQ
Nova hỗ trợ Piper local với voice `vi_VN-vais1000-medium`.

Khi chọn `Tự động`, Nova ưu tiên:
1. Piper tiếng Việt
2. macOS `say`
3. Browser SpeechSynthesis

Cài bằng `CAI_GIONG_TIENG_VIET_HQ_MAC.command`.


## 🧠 Trạng thái “Đang suy nghĩ…”
Nova giờ hiển thị trạng thái suy nghĩ ngay trong khung chat:

- biểu tượng 🧠
- chữ `Đang suy nghĩ`
- ba chấm chuyển động
- bộ đếm thời gian theo giây
- tự biến mất khi câu trả lời xuất hiện
- Voice Chat cũng dùng trạng thái suy nghĩ

Đã áp dụng cho cả Owner Local AI và giao diện public.


## 🎛️ Cá nhân hoá Nova
Đã thêm trang cá nhân hoá tương tự các trợ lý AI hiện đại:

- tên Nova nên gọi người dùng
- thông tin người dùng muốn Nova biết
- hướng dẫn cách Nova nên trả lời
- 6 tính cách: Thân thiện, Ngắn gọn, Chuyên nghiệp, Gia sư, Sáng tạo, Nhiệt tình
- độ dài trả lời: Ngắn / Vừa / Chi tiết
- ngôn ngữ ưu tiên: Tự động / Tiếng Việt / English
- bật/tắt ghi nhớ trên thiết bị
- đặt lại toàn bộ
- Owner và Public đều có giao diện Cá nhân hoá

Ở Nova Local AI, các lựa chọn này được gửi vào system prompt của Ollama để ảnh hưởng trực tiếp tới cách trả lời.


## ✍️ Nét chữ & màu chữ
Phần Cá nhân hoá giờ có thêm:

- 5 kiểu chữ: Nova mặc định, Tròn mềm, Hiện đại, Cổ điển, Mono
- 3 mức độ đậm: Thường, Vừa, Đậm
- bảng chọn màu chữ
- nhập màu HEX
- 6 màu nhanh
- nút trở về màu mặc định
- khung xem trước trực tiếp
- cài đặt được lưu cùng Cá nhân hoá trên thiết bị

Đã áp dụng cho cả Owner Demo và Public.


## 🎙️ 10 giọng nói
Nova có 10 lựa chọn giọng:

- Nova — cân bằng, rõ ràng
- Luna — mềm mại, nhẹ nhàng
- Aria — sáng, thân thiện
- Kai — nhanh, năng động
- Sol — ấm áp, tự tin
- Yuki — nhẹ, trẻ trung
- Ivy — êm, chậm, dễ nghe
- Rex — trầm, mạnh mẽ
- Mira — trong trẻo, vui vẻ
- Leo — bình tĩnh, chắc chắn

Trên Mac, Nova ưu tiên ghép các preset với những giọng hệ thống khác nhau đang có trên máy.
Nếu máy không có đủ 10 giọng hệ thống, Nova vẫn tạo khác biệt bằng tốc độ và cao độ ở browser fallback.

Giọng Vietnamese Neural HQ vẫn được giữ; preset Nova ưu tiên HQ khi Piper đã cài.


## 💾 Lưu & 🔗 Chia sẻ cuộc trò chuyện

Nova đã thêm hai chức năng mới cho cả Owner và Public:

### Lưu
- TXT
- Markdown (.md)
- JSON
- HTML đẹp để mở trong trình duyệt

### Chia sẻ
- bảng Share của thiết bị nếu trình duyệt hỗ trợ `navigator.share`
- sao chép toàn bộ nội dung
- tải bản HTML chia sẻ
- tải Markdown

Bản Local AI không tự tạo link công khai trên server và không tự upload chat. Người dùng chủ động chia sẻ file hoặc văn bản của mình.


## 🔄👍👎📋 Công cụ dưới mỗi câu trả lời
Mỗi câu trả lời của Nova giờ có các nút:

- **📋 Sao chép** — sao chép riêng câu trả lời đó.
- **🔊 Nghe** — đọc câu trả lời bằng hệ thống giọng nói hiện tại.
- **👍 / 👎 Đánh giá** — lưu phản hồi vào cuộc trò chuyện.
- **🔄 Suy nghĩ lại** — gửi lại ngữ cảnh trước câu trả lời đó và tạo một câu trả lời mới.

Khi Suy nghĩ lại, Nova hiển thị `🧠 Đang suy nghĩ lại...` rồi thay câu trả lời cũ bằng câu trả lời mới.

Đã áp dụng cho Owner và Public.

Ngoài ra đã sửa lỗi cũ ở Public khiến `removeTyping()` tự gọi lại chính nó.


# 📁🗂️ Dự án, Thư viện, Media Storage & Lịch sử

## Dự án
Nova có khu vực **Dự án**:
- tạo nhiều dự án
- đặt tên dự án
- thêm hướng dẫn riêng cho dự án
- thêm/bỏ cuộc trò chuyện hiện tại khỏi dự án
- lọc lịch sử theo dự án
- số lượng chat trong từng dự án
- xóa dự án mà không xóa các cuộc trò chuyện
- khi dùng Nova Local AI, hướng dẫn của dự án được đưa vào system prompt của Ollama

## Chia sẻ từng câu trả lời
Dưới mỗi câu trả lời của Nova có:
- Sao chép
- Chia sẻ
- Nghe
- 👍 / 👎
- Suy nghĩ lại

`Chia sẻ` dùng bảng Share của thiết bị nếu trình duyệt hỗ trợ.
Nếu không hỗ trợ, Nova sao chép câu trả lời.

## Thư viện
Thư viện có 4 tab:
- Tất cả
- Ảnh
- Video
- Lịch sử

Có tìm kiếm, bộ đếm số ảnh/video/chat, mở lại chat, tải media,
chia sẻ media và xóa media.

## Lưu trữ ảnh/video Local AI
Từ bản này trở đi, ảnh/video tạo bằng Local AI được lưu thật tại:

`local-output/library/images`
`local-output/library/videos`

Metadata được lưu tại:

`local-output/library/index.json`

Local server có các endpoint:
- `/api/library/list`
- `/api/library/file?id=...`
- `/api/library/delete`

Điều này giúp file media không chỉ tồn tại tạm trong cửa sổ Media Studio.

## Lịch sử trò chuyện
- Owner Local: lịch sử chat lưu trong localStorage.
- Public/Firebase: lịch sử chat tiếp tục dùng cơ chế lưu chat hiện có.
- Có nút **Lịch sử trò chuyện** riêng và tab **Lịch sử** trong Thư viện.
