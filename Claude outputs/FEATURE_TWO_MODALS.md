# ✨ Trung Thu 3D - Tính Năng 2 Modal (Ý Kiến + Điều Ước)

## 📋 Tổng Quan

Sau khi người dùng **mở hết 6 lồng đèn**, sẽ hiển thị **2 Modal liên tiếp**:

1. **Modal 1: Ý Kiến** - "Tuyền nghĩ sao về món quà này?"
2. **Modal 2: Điều Ước** - "Tuyền muốn ước gì?" (sau khi submit Modal 1)

Cả hai data đều **lưu vào localStorage** mà **không gửi đi đâu**.

---

## 🎯 Flow Thực Thi

```
Mở 6 lồng đèn
    ↓
[openedWishes.size === 6] → Trigger showCompletionModal()
    ↓
┌─────────────────────────────────┐
│  Modal 1: Ý KIẾN               │
│  "Tuyền nghĩ sao về..."         │
│  [Input 0-500 ký tự]            │
│  [Gửi ý kiến]                   │
└─────────────────────────────────┘
    ↓
localStorage.setItem("midAutumnOpinion", opinion)
    ↓
Modal 1 Close (setTimeout 600ms)
    ↓
┌─────────────────────────────────┐
│  Modal 2: ĐIỀU ƯỚC              │
│  "Tuyền muốn ước gì?"           │
│  [Input 0-500 ký tự]            │
│  [Gửi điều ước]                 │
└─────────────────────────────────┘
    ↓
localStorage.setItem("midAutumnWish", wish)
    ↓
Modal 2 Close
    ↓
✨ "Cảm ơn! Ước nguyện của bạn đã được ghi nhận"
```

---

## 🔧 Code Implementation

### 1. **HTML (index.html)**

#### Modal 1 (Giữ nguyên):
```html
<div class="completion-modal" id="completionModal">
    <div class="completion-card">
        <h2 class="completion-title">✨ Trung Thu Yêu Thương ✨</h2>
        <p class="completion-question"><strong>Tuyền nghĩ sao về món quà này?</strong></p>
        <textarea id="opinionInput" placeholder="Nhập ý kiến của bạn..." maxlength="500"></textarea>
        <button id="opinionSubmitBtn" class="submit-btn">Gửi ý kiến</button>
    </div>
</div>
```

#### Modal 2 (MỚI):
```html
<div class="wish-modal" id="wishModalFinal">
    <div class="wish-card wish-card-final">
        <button class="close-btn" id="closeWishFinalBtn" aria-label="Đóng">
            <i class="fas fa-times"></i>
        </button>
        <h2 class="wish-title-final">✨ Điều Ước Của Tuyền ✨</h2>
        <p class="wish-message-final">Bạn muốn ước gì đó không? Hãy chia sẻ điều ước của bạn nhé!</p>
        <p class="wish-question-final"><strong>Tuyền muốn ước gì?</strong></p>
        <textarea id="wishInput" placeholder="Nhập điều ước của bạn..." maxlength="500"></textarea>
        <button id="wishSubmitBtn" class="submit-btn">Gửi điều ước</button>
    </div>
</div>
```

---

### 2. **CSS (css.css)**

#### Styling Modal 2 (Gradient tím-tím đậm):
```css
.wish-card-final {
  background: linear-gradient(
    135deg,
    rgba(50, 20, 60, 0.97),
    rgba(25, 10, 40, 0.98)
  ) !important;
  border: 2px solid rgba(200, 100, 220, 0.6) !important;
  box-shadow:
    0 0 50px rgba(200, 100, 220, 0.35),
    0 25px 70px rgba(0, 0, 0, 0.65),
    inset 0 0 20px rgba(220, 150, 240, 0.1) !important;
}

.wish-title-final {
  font-family: "Dancing Script", cursive;
  font-size: 32px;
  color: #e8b4ff;
  margin-bottom: 16px;
  text-shadow: 0 0 12px rgba(200, 100, 220, 0.7);
}

#wishInput {
  border: 1px solid rgba(200, 100, 220, 0.4);
}

#wishInput:focus {
  border-color: rgba(200, 100, 220, 0.8);
  box-shadow: 0 0 15px rgba(200, 100, 220, 0.3);
}
```

**Color Scheme:**
- Background: Tím đậm `rgba(50, 20, 60, 0.97)`
- Border: Tím nhạt `rgba(200, 100, 220, 0.6)`
- Title: `#e8b4ff` (tím sáng)
- Question: `#d9a8ff` (tím nhạt hơn)

---

### 3. **JavaScript (script.js)**

#### Variables:
```javascript
let wishModalShown = false;  // Flag để track Modal 2
```

#### Functions:

**showCompletionModal()** - Hiển thị Modal 1
```javascript
function showCompletionModal() {
  completionModalShown = true;
  const completionEl = document.getElementById("completionModal");
  if (!completionEl) return;
  setTimeout(() => {
    completionEl.classList.add("active");
  }, 600);
}
```

**submitOpinion()** - Submit Modal 1 → Trigger Modal 2
```javascript
function submitOpinion() {
  const inputEl = document.getElementById("opinionInput");
  const opinion = inputEl?.value?.trim();

  if (!opinion) {
    alert("Vui lòng nhập ý kiến của bạn");
    return;
  }

  // Lưu localStorage
  localStorage.setItem("midAutumnOpinion", opinion);

  // Đóng Modal 1
  const completionEl = document.getElementById("completionModal");
  if (completionEl) {
    completionEl.classList.remove("active");
  }

  if (inputEl) inputEl.value = "";

  // Trigger Modal 2 sau 600ms
  setTimeout(() => {
    showWishModal();
  }, 600);

  console.log("Ý kiến đã lưu:", opinion);
}
```

**showWishModal()** - Hiển thị Modal 2
```javascript
function showWishModal() {
  if (wishModalShown) return;
  wishModalShown = true;
  const wishFinalEl = document.getElementById("wishModalFinal");
  if (!wishFinalEl) return;

  setTimeout(() => {
    wishFinalEl.classList.add("active");
  }, 300);
}
```

**submitWish()** - Submit Modal 2 → Lưu & Close
```javascript
function submitWish() {
  const inputEl = document.getElementById("wishInput");
  const wish = inputEl?.value?.trim();

  if (!wish) {
    alert("Vui lòng nhập điều ước của bạn");
    return;
  }

  // Lưu localStorage
  localStorage.setItem("midAutumnWish", wish);

  // Đóng Modal 2
  const wishFinalEl = document.getElementById("wishModalFinal");
  if (wishFinalEl) {
    wishFinalEl.classList.remove("active");
  }

  if (inputEl) inputEl.value = "";
  wishModalShown = false;

  // Thông báo
  alert("Cảm ơn! Ước nguyện của bạn đã được ghi nhận ✨");

  console.log("Điều ước đã lưu:", wish);
}
```

#### Event Listeners (DOMContentLoaded):
```javascript
document.addEventListener("DOMContentLoaded", () => {
  // Modal 1: Nút submit ý kiến
  const submitBtn = document.getElementById("opinionSubmitBtn");
  if (submitBtn) {
    submitBtn.addEventListener("click", submitOpinion);
    submitBtn.addEventListener("touchend", (e) => {
      e.preventDefault();
      submitOpinion();
    });
  }

  // Modal 2: Nút submit điều ước
  const wishSubmitBtn = document.getElementById("wishSubmitBtn");
  if (wishSubmitBtn) {
    wishSubmitBtn.addEventListener("click", submitWish);
    wishSubmitBtn.addEventListener("touchend", (e) => {
      e.preventDefault();
      submitWish();
    });
  }

  // Close buttons
  const closeCompletionBtn = document.getElementById("closeCompletionBtn");
  if (closeCompletionBtn) {
    closeCompletionBtn.addEventListener("click", () => {
      const completionEl = document.getElementById("completionModal");
      if (completionEl) completionEl.classList.remove("active");
    });
  }

  const closeWishFinalBtn = document.getElementById("closeWishFinalBtn");
  if (closeWishFinalBtn) {
    closeWishFinalBtn.addEventListener("click", () => {
      const wishFinalEl = document.getElementById("wishModalFinal");
      if (wishFinalEl) wishFinalEl.classList.remove("active");
      wishModalShown = false;
    });
  }

  // Escape key support
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const completionEl = document.getElementById("completionModal");
      const wishFinalEl = document.getElementById("wishModalFinal");
      if (completionEl?.classList.contains("active")) {
        completionEl.classList.remove("active");
      }
      if (wishFinalEl?.classList.contains("active")) {
        wishFinalEl.classList.remove("active");
        wishModalShown = false;
      }
    }
  });
});
```

---

## 💾 LocalStorage Data

### Modal 1 - Ý Kiến:
```javascript
localStorage.getItem("midAutumnOpinion")
// Output: "Tôi thích lắm! Cây anh đào đẹp quá. Cảm ơn tất cả!"
```

### Modal 2 - Điều Ước (MỚI):
```javascript
localStorage.getItem("midAutumnWish")
// Output: "Mong tất cả mọi người luôn vui vẻ và hạnh phúc!"
```

---

## 🎨 Visual Design Comparison

| Phần | Modal 1 (Ý Kiến) | Modal 2 (Điều Ước) |
|------|-----------------|-------------------|
| **Color** | Hồng-Tím | Tím-Tím Đậm |
| **Border** | `rgba(255, 150, 200, 0.5)` | `rgba(200, 100, 220, 0.6)` |
| **Title Color** | `#ffc7e8` | `#e8b4ff` |
| **Title Shadow** | Hồng | Tím |
| **Textarea Border** | Hồng | Tím |
| **Textarea Focus** | Hồng | Tím |

---

## ✅ Testing Checklist

- ✅ Mở 6 lồng đèn → Modal 1 hiển thị
- ✅ Input ý kiến → Click "Gửi ý kiến"
- ✅ Data lưu vào `localStorage.midAutumnOpinion`
- ✅ Modal 1 close → Modal 2 tự động hiển thị
- ✅ Input điều ước → Click "Gửi điều ước"
- ✅ Data lưu vào `localStorage.midAutumnWish`
- ✅ Modal 2 close → Alert thông báo ✨
- ✅ Escape key đóng cả 2 modal
- ✅ Close button (X) hoạt động chính xác
- ✅ Mobile responsive (textarea lớn đủ)

---

## 🚀 Implementation Status

| Feature | Status |
|---------|--------|
| HTML Modal 2 | ✅ Added |
| CSS Styling | ✅ Added |
| Flag `wishModalShown` | ✅ Added |
| Function `showWishModal()` | ✅ Added |
| Function `submitWish()` | ✅ Added |
| Event Listeners | ✅ Added |
| Escape Key Support | ✅ Added |
| LocalStorage: `midAutumnWish` | ✅ Implemented |
| Syntax Check | ✅ Passed |

---

## 📝 Notes

- **Không gửi data:** Tất cả data chỉ lưu locally, không POST hoặc gửi đi đâu
- **Data persistence:** Người dùng có thể lấy ý kiến & điều ước bằng DevTools Console
- **Seamless flow:** Modal 1 → Modal 2 tự động (600ms delay)
- **Mobile-friendly:** Touch events + Escape key support
- **Customizable colors:** Dễ dàng thay đổi màu sắc trong CSS

---

**Status:** ✅ PRODUCTION READY

Last Updated: 2026-09-27
