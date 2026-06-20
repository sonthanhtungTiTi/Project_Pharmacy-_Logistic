const express = require('express')

const productController = require('../../controllers/admin/product.controller')
const { validate } = require('../../middleware/validate')
const { authorize } = require('../../middleware/authorize.middleware')
const { ROLE_GROUPS, ROLES } = require('../../constants/roles')
const {
	createProductSchema,
	updateProductSchema,
	addInventoryBatchSchema,
	productQuerySchema,
} = require('../../validations/product.validation')

const router = express.Router()

// Nhóm role được phép CRUD sản phẩm (quản lý + admin)
const PRODUCT_MANAGERS = [ROLES.MANAGER, ROLES.ADMIN]

// ✅ GET — Xem sản phẩm: mọi staff đều được xem
router.get('/', validate(productQuerySchema, 'query'), productController.listProducts)
router.get('/:productId', productController.getProductDetail)

// 🔒 POST — Tạo sản phẩm: chỉ Manager + Admin
router.post(
	'/',
	authorize(PRODUCT_MANAGERS),
	validate(createProductSchema),
	productController.createProduct,
)

// 🔒 PATCH — Cập nhật sản phẩm: chỉ Manager + Admin
router.patch(
	'/:productId',
	authorize(PRODUCT_MANAGERS),
	validate(updateProductSchema),
	productController.updateProduct,
)

// 🔒 PUT — Cập nhật sản phẩm (compat): chỉ Manager + Admin
router.put(
	'/:id',
	authorize(PRODUCT_MANAGERS),
	validate(updateProductSchema),
	productController.updateProduct,
)

// 🔒 DELETE — Xóa sản phẩm (soft delete): chỉ Admin
router.delete(
	'/:productId',
	authorize(ROLE_GROUPS.ADMIN_ONLY),
	productController.deleteProduct,
)

// 🔒 POST — Thêm lô hàng: Manager + Admin + Warehouse
router.post(
	'/:productId/inventory',
	authorize([...PRODUCT_MANAGERS, ROLES.WAREHOUSE_STAFF]),
	validate(addInventoryBatchSchema),
	productController.addInventoryBatch,
)

module.exports = router
