/**
 * Main JavaScript - WinK Shoe Store
 * Các hàm JS dùng chung cho toàn bộ website
 */

// Base URL (lấy từ meta tag hoặc hardcode)
const BASE_URL = document.querySelector('meta[name="base-url"]')?.content || '/DATN_Shoe_Store';

// =====================================================
// BACK TO TOP BUTTON
// =====================================================
window.addEventListener('scroll', function () {
    const backToTop = document.getElementById('backToTop');
    if (backToTop) {
        if (window.scrollY > 300) {
            backToTop.classList.add('show');
        } else {
            backToTop.classList.remove('show');
        }
    }
});

// =====================================================
// CART DRAWER
// =====================================================

/**
 * Mở Cart Drawer
 */
function openCartDrawer() {
    document.getElementById('cartDrawer')?.classList.add('active');
    document.getElementById('cartDrawerOverlay')?.classList.add('active');
    document.body.style.overflow = 'hidden';
    loadCartDrawer();
}

/**
 * Đóng Cart Drawer
 */
function closeCartDrawer() {
    document.getElementById('cartDrawer')?.classList.remove('active');
    document.getElementById('cartDrawerOverlay')?.classList.remove('active');
    document.body.style.overflow = '';
}

/**
 * Tải nội dung giỏ hàng vào Drawer
 */
function loadCartDrawer() {
    const body = document.getElementById('cartDrawerBody');
    const footer = document.getElementById('cartDrawerFooter');
    const countEl = document.getElementById('cartDrawerCount');

    if (!body) return;

    body.innerHTML = '<div class="wink-loading"><div class="wink-spinner"></div></div>';

    fetch(BASE_URL + '/ajax/cart_actions.php?action=get_cart')
        .then(response => response.json())
        .then(data => {
            if (data.success && data.items && data.items.length > 0) {
                let html = '';
                data.items.forEach(item => {
                    const isOut = item.stock_status === 'out_of_stock' || item.stock_status === 'unavailable';
                    const isShort = item.stock_status === 'insufficient';
                    const canIncrease = !isOut && item.quantity < item.max_qty;
                    let stockHtml = '';
                    if (isOut) {
                        stockHtml = `<div class="text-danger fw-semibold" style="font-size:12px;"><i class="fas fa-exclamation-circle"></i> ${item.stock_status === 'unavailable' ? 'Ngừng kinh doanh' : 'Đã hết hàng'}</div>`;
                    } else if (isShort) {
                        stockHtml = `<div class="text-warning fw-semibold" style="font-size:12px;"><i class="fas fa-exclamation-triangle"></i> Chỉ còn ${item.max_qty} sản phẩm</div>`;
                    }
                    html += `
                        <div class="cart-item" data-item-id="${item.id}" style="${isOut ? 'opacity:.7;' : ''}">
                            <div class="cart-item-img">
                                <img src="${item.image}" alt="${item.name}">
                            </div>
                            <div class="cart-item-info">
                                <div class="cart-item-name">${item.name}</div>
                                <div class="cart-item-variant">Size: ${item.size} | Màu: ${item.color}</div>
                                <div class="cart-item-price">${formatPrice(item.price)}</div>
                                ${stockHtml}
                                <div class="cart-item-qty">
                                    <button onclick="updateCartQuantity(${item.id}, ${item.quantity - 1})">−</button>
                                    <input type="number" value="${item.quantity}" min="1" max="${item.max_qty}" 
                                           onchange="updateCartQuantity(${item.id}, this.value)" readonly>
                                    <button onclick="updateCartQuantity(${item.id}, ${item.quantity + 1})" ${canIncrease ? '' : 'disabled style="opacity:.4;cursor:not-allowed;"'}>+</button>
                                </div>
                            </div>
                            <button class="cart-item-remove" onclick="removeCartItem(${item.id})" title="Xóa">
                                <i class="fas fa-trash-alt"></i>
                            </button>
                        </div>
                    `;
                });
                body.innerHTML = html;
                footer.style.display = 'block';
                countEl.textContent = data.total_items;
                document.getElementById('cartDrawerTotal').textContent = formatPrice(data.total_amount);

                // Cảnh báo tồn kho + khóa nút đặt hàng trong drawer
                const warnEl = document.getElementById('cartDrawerStockWarning');
                const checkoutBtn = document.getElementById('cartDrawerCheckoutBtn');
                if (warnEl) warnEl.style.display = data.has_stock_issue ? 'block' : 'none';
                if (checkoutBtn) {
                    checkoutBtn.classList.toggle('disabled', !!data.has_stock_issue);
                    checkoutBtn.style.pointerEvents = data.has_stock_issue ? 'none' : '';
                    checkoutBtn.style.opacity = data.has_stock_issue ? '.6' : '';
                }

                // Cập nhật badge trên navbar
                updateCartBadge(data.total_items);
            } else {
                body.innerHTML = `
                    <div class="cart-drawer-empty">
                        <i class="fas fa-shopping-bag"></i>
                        <p>Giỏ hàng trống</p>
                        <a href="${BASE_URL}/pages/products.php" class="btn-wink btn-wink-sm mt-2">
                            Mua sắm ngay
                        </a>
                    </div>
                `;
                footer.style.display = 'none';
                countEl.textContent = '0';
                updateCartBadge(0);
            }
        })
        .catch(error => {
            console.error('Lỗi tải giỏ hàng:', error);
            body.innerHTML = '<p class="text-center text-muted p-4">Không thể tải giỏ hàng</p>';
        });
}

/**
 * Thêm sản phẩm vào giỏ hàng
 */
function addToCart(productId, variantId, quantity = 1, openDrawer = true) {
    const formData = new FormData();
    formData.append('action', 'add');
    formData.append('product_id', productId);
    formData.append('variant_id', variantId);
    formData.append('quantity', quantity);

    // Trả về Promise<boolean> để nơi gọi (VD: Mua ngay) biết thêm thành công hay không
    return fetch(BASE_URL + '/ajax/cart_actions.php', {
        method: 'POST',
        body: formData
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showToast('success', data.message || 'Đã thêm vào giỏ hàng!');
                if (openDrawer) openCartDrawer();
                return true;
            } else {
                showToast('error', data.message || 'Không thể thêm vào giỏ hàng.');
                return false;
            }
        })
        .catch(error => {
            console.error('Lỗi:', error);
            showToast('error', 'Có lỗi xảy ra. Vui lòng thử lại.');
            return false;
        });
}

/**
 * Cập nhật số lượng sản phẩm trong giỏ
 */
function updateCartQuantity(cartItemId, quantity) {
    if (quantity < 1) {
        removeCartItem(cartItemId);
        return;
    }

    const formData = new FormData();
    formData.append('action', 'update');
    formData.append('cart_item_id', cartItemId);
    formData.append('quantity', quantity);

    fetch(BASE_URL + '/ajax/cart_actions.php', {
        method: 'POST',
        body: formData
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                if (data.message && data.message.indexOf('Lưu ý') !== -1) showToast('warning', data.message);
                loadCartDrawer();
            } else {
                showToast('error', data.message || 'Không thể cập nhật số lượng.');
            }
        })
        .catch(error => {
            console.error('Lỗi:', error);
        });
}

/**
 * Xóa sản phẩm khỏi giỏ hàng
 */
function removeCartItem(cartItemId) {
    const formData = new FormData();
    formData.append('action', 'remove');
    formData.append('cart_item_id', cartItemId);

    fetch(BASE_URL + '/ajax/cart_actions.php', {
        method: 'POST',
        body: formData
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showToast('success', 'Đã xóa sản phẩm khỏi giỏ hàng.');
                loadCartDrawer();
            }
        })
        .catch(error => {
            console.error('Lỗi:', error);
        });
}

/**
 * Cập nhật badge số lượng giỏ hàng trên navbar
 */
function updateCartBadge(count) {
    const badges = document.querySelectorAll('.cart-count-badge');
    badges.forEach(badge => {
        badge.textContent = count;
        badge.style.display = count > 0 ? 'flex' : 'none';
    });
}

// =====================================================
// WISHLIST
// =====================================================

/**
 * Toggle Wishlist
 */
function toggleWishlist(productId, btn) {
    const formData = new FormData();
    formData.append('action', 'toggle');
    formData.append('product_id', productId);

    fetch(BASE_URL + '/ajax/wishlist_actions.php', {
        method: 'POST',
        body: formData
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                if (data.action === 'added') {
                    btn.classList.add('wishlist-active');
                    showToast('success', 'Đã thêm vào danh sách yêu thích!');
                } else {
                    btn.classList.remove('wishlist-active');
                    showToast('info', 'Đã xóa khỏi danh sách yêu thích.');
                }
                // Cập nhật badge wishlist
                const wishlistBadge = document.querySelector('#navWishlist .badge');
                if (wishlistBadge) {
                    wishlistBadge.textContent = data.count;
                    wishlistBadge.style.display = data.count > 0 ? 'flex' : 'none';
                }
            } else {
                if (data.login_required) {
                    showToast('warning', 'Vui lòng đăng nhập để sử dụng tính năng này.');
                    setTimeout(() => {
                        window.location.href = BASE_URL + '/auth/login.php';
                    }, 1500);
                } else {
                    showToast('error', data.message || 'Có lỗi xảy ra.');
                }
            }
        })
        .catch(error => {
            console.error('Lỗi:', error);
        });
}

// =====================================================
// ĐẶT LẠI ĐƠN HÀNG (RE-ORDER)
// =====================================================
function reorder(orderId, btn) {
    if (!orderId) return;

    const executeAction = () => {
        let originalHtml = '';
        if (btn) {
            originalHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Đang xử lý...';
        }

        const formData = new FormData();
        formData.append('action', 'reorder');
        formData.append('order_id', orderId);

        fetch(BASE_URL + '/ajax/order_actions.php', {
            method: 'POST',
            body: formData
        })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                if (typeof updateCartBadge === 'function' && data.cart_count !== undefined) {
                    updateCartBadge(data.cart_count);
                }

                if (typeof Swal !== 'undefined') {
                    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                    Swal.fire({
                        icon: 'success',
                        title: 'Đặt lại thành công!',
                        text: data.message || 'Sản phẩm đã được thêm vào giỏ hàng.',
                        timer: 1500,
                        showConfirmButton: false,
                        background: isDark ? '#1e1e2d' : '#fff',
                        color: isDark ? '#fff' : '#1a1a2e'
                    }).then(() => {
                        window.location.href = data.redirect_url || (BASE_URL + '/pages/cart.php');
                    });
                } else {
                    if (typeof showToast === 'function') {
                        showToast('success', data.message || 'Đã thêm sản phẩm vào giỏ hàng!');
                    }
                    setTimeout(() => {
                        window.location.href = data.redirect_url || (BASE_URL + '/pages/cart.php');
                    }, 800);
                }
            } else {
                if (typeof Swal !== 'undefined') {
                    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                    Swal.fire({
                        icon: 'warning',
                        title: 'Thông báo',
                        text: data.message || 'Không thể đặt lại đơn hàng này.',
                        confirmButtonText: 'Đã hiểu',
                        confirmButtonColor: '#f36811',
                        background: isDark ? '#1e1e2d' : '#fff',
                        color: isDark ? '#fff' : '#1a1a2e'
                    });
                } else {
                    if (typeof showToast === 'function') {
                        showToast('error', data.message || 'Không thể đặt lại đơn hàng.');
                    } else {
                        alert(data.message || 'Không thể đặt lại đơn hàng.');
                    }
                }
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = originalHtml;
                }
            }
        })
        .catch(error => {
            console.error('Lỗi đặt lại đơn hàng:', error);
            if (typeof Swal !== 'undefined') {
                const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
                Swal.fire({
                    icon: 'error',
                    title: 'Lỗi kết nối',
                    text: 'Không thể kết nối đến máy chủ. Vui lòng thử lại sau.',
                    confirmButtonText: 'Đóng',
                    confirmButtonColor: '#f36811',
                    background: isDark ? '#1e1e2d' : '#fff',
                    color: isDark ? '#fff' : '#1a1a2e'
                });
            } else {
                if (typeof showToast === 'function') {
                    showToast('error', 'Có lỗi kết nối. Vui lòng thử lại.');
                } else {
                    alert('Có lỗi kết nối. Vui lòng thử lại.');
                }
            }
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = originalHtml;
            }
        });
    };

    if (typeof Swal !== 'undefined') {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        Swal.fire({
            title: 'Mua lại đơn hàng này?',
            html: 'Hệ thống sẽ thêm các sản phẩm còn hàng vào giỏ hàng của bạn để tiến hành thanh toán.<br><small class="' + (isDark ? 'text-secondary' : 'text-muted') + '">Bạn có thể chỉnh sửa số lượng hoặc áp dụng mã giảm giá mới trong giỏ hàng.</small>',
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#28a745',
            cancelButtonColor: '#6c757d',
            confirmButtonText: '<i class="fas fa-redo me-1"></i> Đồng ý, đặt lại',
            cancelButtonText: 'Để sau',
            reverseButtons: true,
            background: isDark ? '#1e1e2d' : '#fff',
            color: isDark ? '#fff' : '#1a1a2e'
        }).then((result) => {
            if (result.isConfirmed) {
                executeAction();
            }
        });
    } else {
        if (confirm('Bạn có muốn đặt lại đơn hàng này không? Các sản phẩm sẽ được thêm vào giỏ hàng của bạn.')) {
            executeAction();
        }
    }
}


// =====================================================
// TOAST NOTIFICATION
// =====================================================

/**
 * Hiển thị toast notification
 * @param {string} type - success, error, warning, info
 * @param {string} message - Nội dung thông báo
 */
function showToast(type, message) {
    // Xóa toast cũ
    const existingToasts = document.querySelectorAll('.wink-toast');
    existingToasts.forEach(t => t.remove());

    const icons = {
        success: '<i class="fas fa-check-circle"></i>',
        error: '<i class="fas fa-exclamation-circle"></i>',
        warning: '<i class="fas fa-exclamation-triangle"></i>',
        info: '<i class="fas fa-info-circle"></i>'
    };

    const toastType = type || 'info';

    const toastHtml = `
        <div class="wink-toast">
            <div class="wink-toast-card wink-toast-${toastType}">
                <div class="wink-toast-body">
                    ${icons[toastType] || icons.info}
                    <span>${message}</span>
                    <button type="button" class="wink-toast-close" onclick="this.closest('.wink-toast').remove()">&times;</button>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', toastHtml);

    // Tự động ẩn sau 3.5 giây
    setTimeout(() => {
        const toast = document.querySelector('.wink-toast');
        if (toast) {
            toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(-10px)';
            setTimeout(() => toast.remove(), 300);
        }
    }, 3500);
}

// =====================================================
// FORMAT HELPERS
// =====================================================

/**
 * Format số tiền VNĐ
 */
function formatPrice(amount) {
    return new Intl.NumberFormat('vi-VN').format(amount) + 'đ';
}

// =====================================================
// CONFIRM DELETE
// =====================================================

/**
 * Xác nhận trước khi xóa
 */
function confirmDelete(message = 'Bạn có chắc chắn muốn xóa?') {
    return confirm(message);
}

// =====================================================
// STAR RATING DISPLAY
// =====================================================

/**
 * Tạo HTML hiển thị sao đánh giá
 */
function renderStars(rating, size = '14px') {
    let html = '';
    for (let i = 1; i <= 5; i++) {
        if (i <= Math.floor(rating)) {
            html += `<i class="fas fa-star" style="color:#ffc107;font-size:${size}"></i>`;
        } else if (i - 0.5 <= rating) {
            html += `<i class="fas fa-star-half-alt" style="color:#ffc107;font-size:${size}"></i>`;
        } else {
            html += `<i class="far fa-star" style="color:#ddd;font-size:${size}"></i>`;
        }
    }
    return html;
}

// =====================================================
// DARK MODE - Apply immediately to prevent flash
// =====================================================
(function () {
    const savedTheme = localStorage.getItem('wink-theme');
    if (savedTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        document.documentElement.setAttribute('data-bs-theme', 'dark');
    } else if (!savedTheme) {
        // Optionally detect system preference
        if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            document.documentElement.setAttribute('data-theme', 'dark');
            document.documentElement.setAttribute('data-bs-theme', 'dark');
            localStorage.setItem('wink-theme', 'dark');
        }
    }
})();

// =====================================================
// INIT
// =====================================================
document.addEventListener('DOMContentLoaded', function () {
    // Đóng cart drawer khi nhấn Escape
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            closeCartDrawer();
        }
    });

    // =====================================================
    // AUTO-DISMISS BOOTSTRAP ALERT (Flash Message)
    // =====================================================
    const alerts = document.querySelectorAll('.alert.alert-dismissible');
    alerts.forEach(function(alert) {
        setTimeout(function() {
            alert.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
            alert.style.opacity = '0';
            alert.style.transform = 'translateY(-8px)';
            setTimeout(function() { alert.remove(); }, 500);
        }, 5000);
    });

    // =====================================================
    // DARK MODE TOGGLE
    // =====================================================
    const darkModeToggle = document.getElementById('darkModeToggle');

    if (darkModeToggle) {
        darkModeToggle.addEventListener('click', function () {
            const html = document.documentElement;
            const currentTheme = html.getAttribute('data-theme');

            if (currentTheme === 'dark') {
                html.removeAttribute('data-theme');
                html.removeAttribute('data-bs-theme');
                localStorage.setItem('wink-theme', 'light');
            } else {
                html.setAttribute('data-theme', 'dark');
                html.setAttribute('data-bs-theme', 'dark');
                localStorage.setItem('wink-theme', 'dark');
            }
        });
    }

    // Listen for system theme changes
    if (window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
            // Only auto-switch if user hasn't manually set a preference
            const manualPref = localStorage.getItem('wink-theme');
            if (!manualPref) {
                if (e.matches) {
                    document.documentElement.setAttribute('data-theme', 'dark');
                    document.documentElement.setAttribute('data-bs-theme', 'dark');
                } else {
                    document.documentElement.removeAttribute('data-theme');
                    document.documentElement.removeAttribute('data-bs-theme');
                }
            }
        });
    }
});
