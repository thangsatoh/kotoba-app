# Thư mục dữ liệu (`data/`)

> **Quan trọng: chạy thử trên máy phải qua web server.** Nếu bạn nhấp đúp mở `index.html` (đường dẫn bắt đầu bằng `file://`), trình duyệt **chặn** việc đọc thư mục `data/`, nên mọi tab sẽ trống và chỉ hiện "Local".
> Cách nhanh nhất: bấm đúp `Chay-thu-Windows.bat` (Windows) hoặc chạy `./chay-thu-Mac-Linux.sh` (Mac/Linux, cần có Python 3), rồi mở **http://localhost:8000**.
> Khi đã upload lên GitHub Pages / Cloudflare Pages thì không cần làm gì thêm.
> Nếu vẫn muốn mở trực tiếp từ máy, dùng các nút **"Nhập file"** (trong tab Bunpo, Bất quy tắc, Lộ trình và ở tab Cài đặt). App tự nhận ra file nào là từ vựng, động từ bất quy tắc hay lộ trình.

Mọi dữ liệu học nằm ở đây. App tự đọc, bạn **không cần sửa code** khi thêm hay đổi dữ liệu.

```
data/
├── README.md                 ← file này (form JSON + quy tắc)
├── vocab/                    ← TỪ VỰNG (Nhật + Anh) và dữ liệu CẶP TỪ
│   ├── index.json            ← danh sách các file, THEO THỨ TỰ (xem lưu ý ở mục 1)
│   ├── ja/                   ← tiếng Nhật, mỗi chủ đề một file (G1-1.json, G1-Td-thD.json, G1-doiNghia.json, G2-..., G3-..., G-na.json, G-i.json)
│   └── en/                   ← tiếng Anh (en_oxford3000.json, en-grammar.json)
├── bunpo/                    ← NGỮ PHÁP JA: index.json + mỗi nhóm một file (01_I.json ... 39_XXXIX.json)
└── english/                  ← TIẾNG ANH: động từ bất quy tắc + lộ trình 30 ngày
    ├── index.json
    ├── irregular-verbs.json
    └── roadmap-30days.json
```

**Dữ liệu thật nằm ở đây, không nằm trong nút "Nhập file".** Mỗi lần mở hoặc tải lại trang, app nạp lại từ thư mục `data/` và **thay** mọi thứ bạn nhập tay trước đó (nút "Nhập file" chỉ để thử nhanh khi không có web server). Muốn thêm hay sửa dữ liệu lâu dài: sửa file trong `data/`, rồi upload lại. Tiến độ học thì không mất vì lưu riêng.

**Thêm một file mới**: (1) tạo file `.json` trong đúng thư mục, (2) thêm một dòng vào `index.json` của thư mục đó,
(3) chạy kiểm tra: `python3 tools/check_data.py`, (4) upload lên GitHub/Cloudflare.
Muốn tạm ẩn một file từ vựng mà không xóa: thêm `"enabled": false` vào dòng của nó trong `index.json`.

> **Lưu ý về thứ tự trong `data/vocab/index.json`:** với các từ xuất hiện ở nhiều chủ đề (hiện có khoảng 1.100 từ), từ đứng trước giữ khóa tiến độ gốc, từ đứng sau có khóa riêng. Vì vậy **không đổi chỗ các file đã có**; file mới thêm vào **cuối** danh sách. Tên file có thể nằm trong thư mục con (ví dụ `ja/G1-1.json`).

---

## 1. Từ vựng: `data/vocab/index.json`

```json
{
  "files": [
    {"file": "ja/G1-1.json", "title": "G1-1 (144)"},
    {"file": "ja/G1-Td-thD.json", "title": "G1 Tự/Tha động"},
    {"file": "ja/G1-doiNghia.json", "enabled": false}
  ]
}
```

## 2. Từ vựng: một dòng trong file `.json` (mảng các dòng)

| Trường | Bắt buộc | Ghi chú |
|---|---|---|
| `id` | nên có | số, tăng dần trong **từng file** (bắt đầu từ 1) |
| `lang` | có | `"ja"` hoặc `"en"` |
| `topic` | có | tên chủ đề, hiện ở ô chọn Topic. Ví dụ `"G1-1"` |
| `term` | **có** | từ vựng (kanji/chữ) |
| `reading` | có với `ja` | cách đọc bằng kana. Với `en` có thể để `""` |
| `meaning` | **có** | nghĩa tiếng Việt |
| `level` | không | `0`, `"N2"`... (hiện chưa dùng để lọc ở từ vựng) |
| `example` / `example_meaning` | nên có | câu ví dụ và nghĩa |
| `note` | không | ghi chú ngắn |

Dòng thiếu `term` hoặc `meaning` sẽ bị **bỏ qua**. Hai dòng giống nhau hoàn toàn về `lang + topic + term + reading` thì app **chỉ giữ dòng đầu**.

```json
{"id":1,"lang":"ja","topic":"G1-1","term":"居る","reading":"いる","meaning":"có mặt, ở","level":0,
 "example":"部屋に居る。","example_meaning":"Ở trong phòng."}
```

## 3. Cặp tự động ↔ tha động (tab "Cặp từ")

**Quy ước:** `term` luôn là **tự động từ (自動詞)**; các trường `transitive*` là **tha động từ (他動詞)** đối ứng.
Chỉ ghi cặp **tự nhiên** (開く↔開ける). **Không** ghi dạng sai khiến (〜させる/〜せる), bị động, hay từ chưa chắc chắn.

| Trường | Bắt buộc khi có cặp | Ghi chú |
|---|---|---|
| `transitive` | có | tha động từ |
| `transitive_reading` | có | cách đọc |
| `transitive_meaning` | có | nghĩa |
| `transitive_example` | không | câu ví dụ cho tha động (nên có để cột tha động không trống) |
| `transitive_example_meaning` | không | nghĩa câu ví dụ |

**Không có cặp → bỏ hẳn các trường `transitive*` (đừng ghi `null` hay `""`).** Ba trường đầu phải đi cùng nhau.

Có cặp:
```json
{"id":1,"lang":"ja","topic":"G1-Td-thD","term":"開く","reading":"あく","meaning":"mở ra","level":0,
 "example":"ドアが開く。","example_meaning":"Cửa mở ra.",
 "transitive":"開ける","transitive_reading":"あける","transitive_meaning":"mở (cái gì)",
 "transitive_example":"ドアを開ける。","transitive_example_meaning":"Mở cửa."}
```
Không có cặp:
```json
{"id":2,"lang":"ja","topic":"G1-Td-thD","term":"踊る","reading":"おどる","meaning":"nhảy múa","level":0,
 "example":"音楽に合わせて踊る。","example_meaning":"Nhảy theo nhạc."}
```

## 4. Từ trái nghĩa (tab "Cặp từ")

| Trường | Ghi chú |
|---|---|
| `antonym` | từ trái nghĩa |
| `antonym_reading` | cách đọc |
| `antonym_meaning` | nghĩa |
| `antonym_example` / `antonym_example_meaning` | không bắt buộc, có thể `null` |

**Không có từ trái nghĩa → `antonym` = `null` và mọi trường `antonym_*` = `null`** (như bạn đang làm).
Chỉ ghi **từ trái nghĩa thật**. Dạng phủ định (出来上がる → 出来上がらない) không phải trái nghĩa; nếu không có từ trái nghĩa thì để `null`.

```json
{"id":3,"lang":"ja","topic":"G1 - doiNghia","term":"拾う","reading":"ひろう","meaning":"nhặt, lượm","level":0,
 "example":"道でお金を拾う。","example_meaning":"Nhặt tiền trên đường.",
 "antonym":"捨てる","antonym_reading":"すてる","antonym_meaning":"vứt, bỏ",
 "antonym_example":null,"antonym_example_meaning":null}
```

Một dòng có thể có **cả** `transitive*` và `antonym*`; nó sẽ hiện ở cả hai mục của tab "Cặp từ".

**Lưu ý:** cùng một từ nằm ở hai file (ví dụ 開く ở `G1-Td-thD` và `G1-doiNghia`) sẽ hiện **hai lần** trong tab Thẻ Học vì khác `topic`. Nếu không muốn, gộp `antonym*` vào cùng dòng với `transitive*` trong một file.

## 5. Ngữ pháp (Bunpo): `data/bunpo/index.json`

```json
{
  "categories": [
    {"category_id": 1, "category": "I. 動作の対象", "category_vi": "Đối tượng hành động",
     "file": "I_doutai_taishou.json", "count": 7}
  ]
}
```
`count` không bắt buộc (chỉ để bạn đối chiếu).

## 6. Ngữ pháp: file một nhóm (một object, không bọc trong mảng)

```json
{
  "category_id": 1,
  "category": "I. 動作の対象",
  "category_vi": "Đối tượng hành động",
  "items": [
    {
      "id": 1,
      "pattern": "～について",
      "reading": "について",
      "level": "N2",
      "meaning": "về…",
      "note": null,
      "examples": [
        {"jp": "日本の歴史について研究しています。", "vi": "Tôi đang nghiên cứu về lịch sử Nhật Bản."}
      ]
    }
  ]
}
```
- `level`: `"N1"`…`"N5"`.
- `pattern` có nhiều biến thể thì ngăn bằng `・` (ví dụ `～に関して・～に関する`).
- `id` là số, **không trùng trong cùng nhóm**. Tiến độ học lưu theo chữ `pattern`, nên đổi chữ `pattern` sẽ làm mất tiến độ của mẫu đó.
- **Trường tùy chọn `blank` trong từng câu ví dụ** (cho bài điền chỗ trống): đoạn chữ cần che.
  Dùng khi mẫu quá ngắn (như `～に`) hoặc app không tự che đúng được. Mẫu có nhiều phần dùng mảng.
  ```json
  {"jp": "駅に着いた。", "vi": "Đã đến ga.", "blank": "に"}
  {"jp": "勉強すればするほど上手になる。", "vi": "Càng học càng giỏi.", "blank": ["ば", "ほど"]}
  ```

## 7. Lỗi hay gặp (chạy `python3 tools/check_data.py` sẽ báo hết)

- Dấu phẩy thừa ở dòng cuối: `{...},` rồi mới tới `]`.
- Dùng ngoặc full-width `［` `］` thay cho `[` `]`, hoặc dấu nháy cong `“ ”` thay cho `" "`.
- Lưu file với đuôi `.txt` (từ vựng chỉ nhận `.json`).
- Ghi `null` hoặc `""` vào `transitive*` thay vì bỏ hẳn trường.
- Dòng trùng cùng `topic + term + reading` (app chỉ giữ dòng đầu).
- Tha động là dạng sai khiến (〜らす, 〜らせる, 〜させる) hoặc từ trái nghĩa là dạng phủ định (〜ない).

## 8. Tiếng Anh: từ vựng

Từ vựng tiếng Anh dùng đúng form ở mục 2: đặt file vào `data/vocab/` (nhớ khai báo trong `index.json`), mỗi dòng có `"lang": "en"`; `reading` có thể để `""`.

## 9. Tiếng Anh: `data/english/index.json`

```json
{
  "irregular_verbs": {"file": "irregular-verbs.json", "title": "Động từ bất quy tắc"},
  "roadmap": {"file": "roadmap-30days.json", "title": "Lộ trình 30 ngày"}
}
```

## 10. Động từ bất quy tắc: `irregular-verbs.json` (một mảng, mỗi động từ một dòng)

| Trường | Bắt buộc | Ghi chú |
|---|---|---|
| `id` | nên có | số tăng dần |
| `base` | **có** | V1. Tiến độ học lưu theo chữ này, đổi chữ sẽ mất tiến độ của động từ đó |
| `past` | **có** | V2. Dạng kép ngăn bằng `/`, dạng phổ biến hơn viết trước: `"dreamed/dreamt"` |
| `pp` | **có** | V3, quy tắc như `past` |
| `meaning` | nên có | nghĩa tiếng Việt |
| `pattern` | không | `AAA`, `AAB`, `ABB`, `ABA`, `ABC`. Bỏ trống thì app tự tính từ dạng đầu tiên của V1/V2/V3 |
| `example`, `example_meaning` | không | câu ví dụ (nên thêm dần) |
| `note` | không | ghi chú, ví dụ "Anh-Mỹ dùng gotten" |

```json
{"id":1,"base":"go","past":"went","pp":"gone","meaning":"đi","pattern":"ABC",
 "example":"She has gone home.","example_meaning":"Cô ấy đã về nhà."}
```
Khi gõ đáp án trong bài trắc nghiệm, với dạng kép chỉ cần gõ một trong hai dạng.

App cũng đọc được **form từ vựng** (như file `en_irregular_verbs.json` của bạn): `term` là V1, `reading` có dạng `"V2 – V3"` (dạng kép ngăn bằng ` / `, ví dụ `"burnt / burned – burnt / burned"`), cùng `meaning`, `example`, `example_meaning`. Cũng nhận tên trường `v1`, `v2`, `v3`.

**Hiện file có 312 động từ** (gộp danh sách soạn đầu với file của bạn, 241 động từ có câu ví dụ; chưa đủ 360). Bạn bổ sung bằng cách thêm các dòng vào cuối mảng; app tự sắp xếp và tự tính `pattern`.

## 11. Lộ trình 30 ngày: `roadmap-30days.json` (một object)

```json
{
  "title": "...", "subtitle": "...",
  "daily_rhythm": [{"key":"theory","minutes":15,"title":"Lý thuyết","text":"..."}],
  "topics": [{"id": 1, "title": "12 thì"}],
  "days": [ ...30 ngày... ]
}
```
**Một ngày bài học** (`type: "lesson"`, `day` 1-11 trong bản hiện tại; `topic` = số ngày):
```json
{"day": 3, "type": "lesson", "topic": 3, "title": "Câu điều kiện",
 "blocks": [
   {"type": "table", "headers": ["Loại", "Dùng khi"], "rows": [["0", "Sự thật"], ["1", "Có thể xảy ra"]]},
   {"type": "tip", "text": "..."}
 ],
 "exercises": [
   {"type": "fill", "q": "If it ___ (rain) tomorrow, we ___ (stay) home.",
    "answers": [["rains"], ["will stay", "'ll stay"]]},
   {"type": "transform", "instruction": "Chuyển sang bị động", "q": "They built this house.",
    "answers": ["This house was built."]}
 ]}
```
- Loại khối (`blocks[].type`): `heading`, `text`, `tip`, `list` (`items`), `table` (`headers`, `rows`), `caution` (khung cảnh báo vàng).
- **Bài điền chỗ trống (`fill`)**: số `___` phải bằng số nhóm trong `answers`. Mỗi nhóm là danh sách **mọi đáp án đúng** của chỗ trống đó. Cho phép bỏ trống: thêm `""` vào nhóm.
- **Bài viết lại câu (`transform`)**: `answers` là danh sách câu đúng. Trong câu đáp án, `(that)` nghĩa là có hay không đều đúng, `if/whether` nghĩa là một trong hai từ. Khi chấm, app bỏ qua hoa thường, dấu câu cuối câu và khoảng trắng thừa.
- Câu làm sai tự vào **Sổ lỗi sai**. Mỗi ngày bài học nên có bài tập để các ngày ôn/đề tổng hợp có câu hỏi để trộn.

**Các ngày không phải bài học mới** (ví dụ ngày 12-30): `type` là `review`, `practice`, `mixed`, `weak`, `exam` hoặc `reflect`.
```json
{"day": 29, "type": "exam", "title": "Đề kiểm tra tổng", "summary": "...",
 "topics": [1,2,3,4,5,6,7,8,9,10,11], "quiz_size": 40, "timed_minutes": 40}
```
- `topics`: danh sách số ngày bài học mà đề được trộn câu hỏi từ đó. `quiz_size`: số câu của đề.
- `weak`: app tự chọn tối đa 3 chủ đề bạn sai nhiều nhất (dựa vào kết quả bài tập và sổ lỗi sai).
- `exam` có đếm giờ ngược theo `timed_minutes` (**hiện đặt 40 phút, bạn có thể đổi**), hết giờ bài tự nộp.
- `mixed_all: true` thêm nút "Bài tổng hợp cả 11 chủ đề" vào ngày đó.
- `reflect` (ngày 30) hiện thống kê từng chủ đề và nút tự đánh giá.
