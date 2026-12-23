# API `/api/products`: tên hàng thật của mã "Loại khác"

Trả tên hàng đã khai trên tờ khai cho mã HS 8 số "Loại khác". Kho có 968 tên cho 458 mã; mã chưa có thì mảng rỗng.
Trước 23/12/2026 kho còn 10.354 tên do máy sinh từ khuôn, sai cả loại hàng, đã xoá. Không sinh lại.

Tra cứu không cần token.

## Tra một mã

```
GET /api/products?hs=39269099&limit=5
```

```json
{
  "found": true,
  "hsCode": "39269099",
  "isLoaiKhac": true,
  "total": 3,
  "products": ["Vỏ ốp lưng điện thoại", "Vỏ ốp điện thoại", "Ốp lưng điện thoại di động"]
}
```

| Trường | Kiểu | Nghĩa |
|---|---|---|
| `found` | bool | Đã có tên hàng thật cho mã này chưa |
| `hsCode` | string | Mã HS 8 số |
| `isLoaiKhac` | bool | Tên dòng trong biểu thuế có chữ "Loại khác" |
| `total` | number | Số tên trong lần trả này |
| `products` | string[] | Tên hàng thật (`limit` mặc định 8, tối đa 20) |

## Tra nhiều mã

```
GET /api/products?hs=39269099,84833090,85044090
```

Trả `{ "total": 3, "results": [ … ] }`, mỗi phần tử như trên.

## Quy mô kho

```
GET /api/products?stats=1
```

```json
{ "totals": { "codes": 3383, "codesWithProducts": 458, "products": 968 } }
```
