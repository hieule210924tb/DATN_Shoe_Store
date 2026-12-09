<?php

//  Kiểm tra tồn kho THỰC TẾ trong DB cho từng sản phẩm trong giỏ hàng,

const CART_STOCK_OK = 'ok';
const CART_STOCK_OUT = 'out_of_stock';
const CART_STOCK_INSUFFICIENT = 'insufficient';
const CART_STOCK_UNAVAILABLE = 'unavailable';

/**
 * báo lỗi tồn kho khi đặt hàng (chứa danh sách thông báo cho người dùng).
 */
class CartStockException extends RuntimeException
{
    private array $issues;

    public function __construct(array $issues)
    {
        $this->issues = array_values($issues);
        parent::__construct(implode(' ', $this->issues));
    }

    public function getIssues(): array
    {
        return $this->issues;
    }
}

function evaluateCartItemStock(array $item): array
{
    $qty = (int) ($item['quantity'] ?? 0);
    $stock = max(0, (int) ($item['stock_quantity'] ?? 0));
    $label = '"' . ($item['name'] ?? 'Sản phẩm') . '" (Size ' . ($item['size'] ?? '?') . ', Màu ' . ($item['color'] ?? '?') . ')';

    $status = CART_STOCK_OK;
    $message = '';

    if (($item['product_status'] ?? 'active') !== 'active') {
        $status = CART_STOCK_UNAVAILABLE;
        $message = "Sản phẩm $label hiện đã ngừng kinh doanh. Vui lòng xóa khỏi giỏ hàng.";
    } elseif ($qty <= 0) {
        $status = CART_STOCK_UNAVAILABLE;
        $message = "Số lượng của sản phẩm $label không hợp lệ.";
    } elseif ($stock <= 0) {
        $status = CART_STOCK_OUT;
        $message = "Sản phẩm $label đã hết hàng. Vui lòng xóa khỏi giỏ hàng.";
    } elseif ($qty > $stock) {
        $status = CART_STOCK_INSUFFICIENT;
        $message = "Sản phẩm $label chỉ còn $stock sản phẩm (bạn đang chọn $qty). Vui lòng điều chỉnh số lượng.";
    }

    $item['stock_quantity'] = $stock;
    $item['available_qty'] = $stock;
    $item['stock_status'] = $status;
    $item['stock_message'] = $message;
    return $item;
}

// gom toàn bộ thông báo lỗi tồn kho của sp có vấn để trong giỏ hàng
function collectCartStockIssues(array $items): array
{
    $issues = [];
    foreach ($items as $item) {
        if (($item['stock_status'] ?? CART_STOCK_OK) !== CART_STOCK_OK) {
            $issues[] = $item['stock_message'];
        }
    }
    return $issues;
}

function fetchCartItemsWithStock(PDO $pdo, int $cartId): array
{
    $stmt = $pdo->prepare('
        SELECT ci.id, ci.cart_id, ci.product_id, ci.variant_id, ci.quantity, ci.price,
               p.name, p.slug, p.status AS product_status, p.thumbnail AS image_path,
               pv.size, pv.color, pv.stock_quantity
        FROM cart_items ci
        INNER JOIN products p ON ci.product_id = p.id
        INNER JOIN product_variants pv ON ci.variant_id = pv.id
        WHERE ci.cart_id = ?
        ORDER BY ci.created_at DESC, ci.id DESC
    ');
    $stmt->execute([$cartId]);

    return array_map('evaluateCartItemStock', $stmt->fetchAll());
}

// khóa giỏ hàng và check lại tình trạng sp trước khi đặt hàng
function lockCartForOrder(PDO $pdo, int $cartId): array
{
    if (!$pdo->inTransaction()) {
        throw new LogicException('lockCartForOrder() phải được gọi bên trong transaction.');
    }

    $pdo->prepare('SELECT id FROM carts WHERE id = ? FOR UPDATE')->execute([$cartId]);

    $stmt = $pdo->prepare('
        SELECT id, cart_id, product_id, variant_id, quantity, price
        FROM cart_items
        WHERE cart_id = ?
        ORDER BY id
        FOR UPDATE
    ');
    $stmt->execute([$cartId]);
    $cartRows = $stmt->fetchAll();

    if (empty($cartRows)) {
        return ['items' => [], 'issues' => []];
    }

    // Khóa các biến thể theo id tăng dần
    $variantIds = array_values(array_unique(array_map(fn($r) => (int) $r['variant_id'], $cartRows)));
    sort($variantIds);
    $ph = implode(',', array_fill(0, count($variantIds), '?'));
    $stmt = $pdo->prepare("
        SELECT id, product_id, size, color, stock_quantity
        FROM product_variants
        WHERE id IN ($ph)
        ORDER BY id
        FOR UPDATE
    ");
    $stmt->execute($variantIds);
    $variants = [];
    foreach ($stmt->fetchAll() as $v) {
        $variants[(int) $v['id']] = $v;
    }

    // Thông tin sản phẩm (tên, trạng thái kinh doanh)
    $productIds = array_values(array_unique(array_map(fn($r) => (int) $r['product_id'], $cartRows)));
    $ph = implode(',', array_fill(0, count($productIds), '?'));
    $stmt = $pdo->prepare("SELECT id, name, slug, status, thumbnail FROM products WHERE id IN ($ph)");
    $stmt->execute($productIds);
    $products = [];
    foreach ($stmt->fetchAll() as $p) {
        $products[(int) $p['id']] = $p;
    }

    $items = [];
    $issues = [];
    foreach ($cartRows as $row) {
        $variant = $variants[(int) $row['variant_id']] ?? null;
        $product = $products[(int) $row['product_id']] ?? null;

        if (!$variant || !$product || (int) $variant['product_id'] !== (int) $row['product_id']) {
            $issues[] = 'Một sản phẩm trong giỏ hàng không còn tồn tại. Vui lòng xóa khỏi giỏ hàng.';
            continue;
        }

        $item = evaluateCartItemStock([
            'id' => $row['id'],
            'cart_id' => $row['cart_id'],
            'product_id' => $row['product_id'],
            'variant_id' => $row['variant_id'],
            'quantity' => (int) $row['quantity'],
            'price' => $row['price'],
            'name' => $product['name'],
            'slug' => $product['slug'],
            'image_path' => $product['thumbnail'],
            'product_status' => $product['status'],
            'size' => $variant['size'],
            'color' => $variant['color'],
            'stock_quantity' => (int) $variant['stock_quantity'],
        ]);

        if ($item['stock_status'] !== CART_STOCK_OK) {
            $issues[] = $item['stock_message'];
        }
        $items[] = $item;
    }

    return ['items' => $items, 'issues' => $issues];
}

// Hàm trừ tồn kho
// stock_quantity = stock_quantity - ? bảo vệ không cho phép giảm vượt quá tồn kho hiện có
function decreaseVariantStock(PDO $pdo, int $variantId, int $qty): bool
{
    if ($qty <= 0) {
        return false;
    }
    $stmt = $pdo->prepare('
        UPDATE product_variants
        SET status = CASE
                WHEN stock_quantity - ? <= 0 THEN "out_of_stock"
                WHEN stock_quantity - ? <= 5 THEN "low_stock"
                ELSE "in_stock"
            END,
            stock_quantity = stock_quantity - ? 
        WHERE id = ? AND stock_quantity >= ?
    ');
    $stmt->execute([$qty, $qty, $qty, $variantId, $qty]);
    return $stmt->rowCount() === 1;
}

//  Hoàn lại tồn kho  (khi hủy đơn / thanh toán thất bại).

function increaseVariantStock(PDO $pdo, int $variantId, int $qty): void
{
    if ($qty <= 0) {
        return;
    }
    $pdo->prepare('
        UPDATE product_variants
        SET status = CASE
                WHEN stock_quantity + ? <= 0 THEN "out_of_stock"
                WHEN stock_quantity + ? <= 5 THEN "low_stock"
                ELSE "in_stock"
            END,
            stock_quantity = stock_quantity + ?
        WHERE id = ?
    ')->execute([$qty, $qty, $qty, $variantId]);
}

/**
 * Lỗi PDO do tranh chấp khóa (deadlock / lock wait timeout)?
 */
function isLockContentionError(Throwable $e): bool
{
    if (!$e instanceof PDOException) {
        return false;
    }
    $code = (int) ($e->errorInfo[1] ?? 0);
    return in_array($code, [1205, 1213], true);
}
