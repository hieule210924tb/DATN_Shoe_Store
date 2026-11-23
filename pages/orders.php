<?php
/** Trang lịch sử đơn hàng - WinK Shoe Store */
require_once dirname(__DIR__) . '/config/config.php';
require_once dirname(__DIR__) . '/includes/auth_check.php';

$pdo = getDBConnection();
$userId = getCurrentUserId();

// Lấy danh sách đơn hàng
$stmt = $pdo->prepare('
    SELECT o.*, 
           (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) as item_count
    FROM orders o
    WHERE o.user_id = ?
    ORDER BY o.created_at DESC
');
$stmt->execute([$userId]);
$orders = $stmt->fetchAll();

$pageTitle = 'Đơn hàng của tôi - WinK Shoe Store';
$extraCSS = ['product.css'];

include dirname(__DIR__) . '/includes/header.php';
?> 

<section class="section-padding" style="padding-top: 30px; padding-bottom: 50px;">
    <div class="container">
        <div class="d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2">
            <div>
                <h4 class="fw-bold mb-1 order-page-title">
                    <i class="fas fa-box me-2" style="color:var(--primary);"></i>Đơn hàng của tôi
                </h4>
                <p class="text-muted small mb-0">Quản lý và theo dõi trạng thái các đơn hàng bạn đã đặt</p>
            </div>
            <?php if (!empty($orders)): ?>
            <span class="order-total-badge px-3 py-2">
                <i class="fas fa-receipt me-1"></i>Tổng: <?php echo count($orders); ?> đơn hàng
            </span>
            <?php endif; ?>
        </div>
        
        <?php if (!empty($orders)): ?>
        <div class="row">
            <div class="col-12">
                <div class="orders-card overflow-hidden">
                    <div class="table-responsive">
                        <table class="table table-hover align-middle mb-0 orders-table">
                            <thead>
                                <tr>
                                    <th>Mã đơn hàng</th>
                                    <th>Ngày đặt</th>
                                    <th>Người nhận</th>
                                    <th>Tổng tiền</th>
                                    <th>Trạng thái</th>
                                    <th>Thanh toán</th>
                                    <th class="text-end">Thao tác</th>
                                </tr>
                            </thead>
                            <tbody>
                                <?php foreach ($orders as $order): ?>
                                <tr>
                                    <td>
                                        <a href="<?php echo url('pages/order_detail.php?id=' . $order['id']); ?>" 
                                           class="order-code-link" title="Xem chi tiết đơn hàng">
                                            <i class="fas fa-hashtag me-1 opacity-50"></i><?php echo e($order['order_code']); ?>
                                        </a>
                                        <?php if (!empty($order['item_count'])): ?>
                                            <div class="small text-muted mt-1" style="font-size:12px;">
                                                <i class="fas fa-shopping-bag me-1 opacity-50"></i><?php echo (int)$order['item_count']; ?> sản phẩm
                                            </div>
                                        <?php endif; ?>
                                    </td>
                                    <td>
                                        <div class="fw-medium text-nowrap"><?php echo formatDate($order['created_at'], 'd/m/Y'); ?></div>
                                        <small class="text-muted text-nowrap"><i class="far fa-clock me-1 opacity-50"></i><?php echo formatDate($order['created_at'], 'H:i'); ?></small>
                                    </td>
                                    <td>
                                        <div class="order-receiver-name fw-medium"><?php echo e($order['receiver_name']); ?></div>
                                        <small class="text-muted text-nowrap"><i class="fas fa-phone-alt me-1 opacity-50" style="font-size:10px;"></i><?php echo e($order['receiver_phone']); ?></small>
                                    </td>
                                    <td>
                                        <span class="order-price"><?php echo formatPrice($order['total_amount']); ?></span>
                                    </td>
                                    <td>
                                        <span class="status-badge status-<?php echo e($order['status']); ?>">
                                            <span class="status-dot"></span>
                                            <?php echo getOrderStatusText($order['status']); ?>
                                        </span>
                                    </td>
                                    <td>
                                        <span class="payment-badge payment-<?php echo e($order['payment_status']); ?>">
                                            <span class="status-dot"></span>
                                            <?php echo getPaymentStatusText($order['payment_status']); ?>
                                        </span>
                                    </td>
                                    <td class="text-end text-nowrap">
                                        <div class="d-inline-flex align-items-center gap-1">
                                            <a href="<?php echo url('pages/order_detail.php?id=' . $order['id']); ?>" 
                                               class="btn-order-action btn-order-view" title="Xem chi tiết đơn hàng">
                                                <i class="fas fa-eye me-1"></i>Chi tiết
                                            </a>
                                            <?php if (in_array($order['status'], ['cancelled', 'delivered'])): ?>
                                            <button type="button" 
                                                    class="btn-order-action btn-order-reorder btn-reorder" 
                                                    onclick="reorder(<?php echo $order['id']; ?>, this)"
                                                    title="Đặt lại các sản phẩm trong đơn hàng này">
                                                <i class="fas fa-redo me-1"></i>Đặt lại
                                            </button>
                                            <?php endif; ?>
                                        </div>
                                    </td>
                                </tr>
                                <?php endforeach; ?>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
        <?php else: ?>
            <div class="orders-card text-center py-5 px-3">
                <i class="fas fa-box-open fa-4x text-muted mb-3 opacity-50"></i>
                <h5 class="fw-bold">Chưa có đơn hàng nào</h5>
                <p class="text-muted">Bạn chưa đặt đơn hàng nào. Hãy khám phá và mua sắm ngay hôm nay!</p>
                <a href="<?php echo url('pages/products.php'); ?>" class="btn-wink mt-2">
                    <i class="fas fa-shopping-bag me-1"></i>Mua sắm ngay
                </a>
            </div>
        <?php endif; ?>
    </div>
</section>

<?php include dirname(__DIR__) . '/includes/footer.php'; ?>
