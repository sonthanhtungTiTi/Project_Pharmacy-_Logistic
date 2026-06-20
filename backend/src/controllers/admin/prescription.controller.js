const Order = require('../../models/order.model')
const Cart = require('../../models/cart.model')
const Product = require('../../models/product.model')
const User = require('../../models/user.model')


/**
 * Lấy danh sách đơn hàng kê đơn chờ duyệt (và đã xử lý)
 */
const getRequests = async (req, res) => {
    try {
        const { status = 'pending_prescription', page = 1, limit = 20 } = req.query
        const skip = (Number(page) - 1) * Number(limit)

        const filter = status === 'all'
            ? { status: { $in: ['pending_prescription', 'approved', 'rejected'] } }
            : { status }

        const [orders, total] = await Promise.all([
            Order.find(filter)
                .populate('userId', 'fullName email phone')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(Number(limit))
                .lean(),
            Order.countDocuments(filter)
        ])

        return res.status(200).json({
            success: true,
            data: orders,
            pagination: {
                page: Number(page),
                limit: Number(limit),
                total,
                totalPages: Math.ceil(total / Number(limit))
            }
        })
    } catch (error) {
        console.error('Error in getRequests:', error)
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ', error: error.message })
    }
}

/**
 * Duyệt đơn kê đơn:
 * 1. Đổi status -> approved, prescriptionStatus -> validated
 * 2. Tự động thêm sản phẩm vào giỏ hàng của User
 * 3. Emit socket prescription_approved tới client
 */
const approveRequest = async (req, res) => {
    try {
        const { id } = req.params
        const adminId = req.user.userId || req.user.id

        const order = await Order.findById(id)
        if (!order) {
            return res.status(404).json({ success: false, message: 'Đơn hàng không tồn tại' })
        }

        if (order.status !== 'pending_prescription') {
            return res.status(400).json({
                success: false,
                message: 'Chỉ có thể duyệt đơn đang ở trạng thái Chờ duyệt đơn thuốc'
            })
        }

        // Cập nhật trạng thái
        order.status = 'approved'
        order.prescriptionStatus = 'validated'
        order.pharmacistId = adminId
        await order.save()

        // Tự động thêm vào giỏ hàng
        const firstItem = order.items[0]
        if (firstItem) {
            // Lấy thông tin sản phẩm đầy đủ
            const product = await Product.findById(firstItem.productId).lean()
            const productImage = product
                ? (Array.isArray(product.images)
                    ? (product.images[0] || '')
                    : String(product.images || '').split(';')[0]?.trim() || '')
                : firstItem.productImage

            let cart = await Cart.findOne({ userId: order.userId })
            if (!cart) {
                cart = new Cart({ userId: order.userId, items: [] })
            }

            // Kiểm tra xem sản phẩm đã có trong giỏ hàng chưa
            const existingIdx = cart.items.findIndex(
                (i) => i.productId.toString() === firstItem.productId.toString()
            )

            if (existingIdx >= 0) {
                cart.items[existingIdx].quantity += 1
            } else {
                cart.items.push({
                    productId: firstItem.productId,
                    medicineCode: firstItem.medicineCode || product?.medicineCode || '',
                    productName: firstItem.productName,
                    productImage,
                    requiresPrescription: true,
                    unitPrice: firstItem.unitPrice,
                    quantity: 1,
                })
            }

            await cart.save()
        }

        // Emit socket tới client
        const io = req.app.get('io')
        if (io) {
            io.to(String(order.userId)).emit('prescription_approved', {
                orderId: order._id,
                orderCode: order.orderCode,
                message: 'Đơn thuốc của bạn đã được duyệt! Sản phẩm đã tự động thêm vào giỏ hàng của bạn.'
            })
        }

        return res.status(200).json({
            success: true,
            message: 'Duyệt đơn thành công',
            data: order
        })
    } catch (error) {
        console.error('Error in approveRequest:', error)
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ', error: error.message })
    }
}

/**
 * Từ chối đơn kê đơn:
 * 1. Đổi status -> rejected, prescriptionStatus -> rejected
 * 2. Emit socket prescription_rejected tới client
 */
const rejectRequest = async (req, res) => {
    try {
        const { id } = req.params
        const { adminMessage } = req.body
        const adminId = req.user.userId || req.user.id

        const order = await Order.findById(id)
        if (!order) {
            return res.status(404).json({ success: false, message: 'Đơn hàng không tồn tại' })
        }

        if (order.status !== 'pending_prescription') {
            return res.status(400).json({
                success: false,
                message: 'Chỉ có thể từ chối đơn đang ở trạng thái Chờ duyệt đơn thuốc'
            })
        }

        order.status = 'rejected'
        order.prescriptionStatus = 'rejected'
        order.pharmacistId = adminId
        order.adminNote = adminMessage || 'Đơn thuốc không hợp lệ'
        order.cancelReason = adminMessage || 'Đơn thuốc không hợp lệ'
        await order.save()

        // Emit socket tới client
        const io = req.app.get('io')
        if (io) {
            io.to(String(order.userId)).emit('prescription_rejected', {
                orderId: order._id,
                orderCode: order.orderCode,
                message: 'Đơn thuốc của bạn không được duyệt. Vui lòng liên hệ dược sĩ để biết thêm chi tiết.'
            })
        }

        return res.status(200).json({
            success: true,
            message: 'Đã từ chối đơn',
            data: order
        })
    } catch (error) {
        console.error('Error in rejectRequest:', error)
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ', error: error.message })
    }
}

/**
 * [Doctor/Pharmacist] POST: Bác sĩ chủ động kê đơn thuốc cho khách
 * Body: { userId, diagnosis, medicines: [{ productId, quantity, dosage? }] }
 * Hệ thống sẽ:
 *   1. Tự động thêm TẤT CẢ thuốc trong đơn vào giỏ hàng của khách
 *   2. Tạo bản ghi đơn thuốc trạng thái 'approved'
 *   3. Emit socket 'prescription_issued' để khách biết ngay lập tức
 */
const createPrescriptionForUser = async (req, res) => {
    try {
        const doctorId = req.auth?.userId || req.user?.userId || req.user?.id
        const { userId, diagnosis, medicines } = req.body

        // Validate input
        if (!userId || !medicines || !Array.isArray(medicines) || medicines.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Thiếu thông tin: cần có userId và danh sách thuốc'
            })
        }

        // Kiểm tra khách hàng tồn tại
        const patient = await User.findById(userId).select('fullName email').lean()
        if (!patient) {
            return res.status(404).json({ success: false, message: 'Không tìm thấy khách hàng' })
        }

        // Lấy thông tin tất cả sản phẩm được kê
        const productIds = medicines.map(m => m.productId)
        const products = await Product.find({ _id: { $in: productIds } }).lean()
        const productMap = Object.fromEntries(products.map(p => [p._id.toString(), p]))

        // Kiểm tra tất cả sản phẩm đều tồn tại
        const missingProducts = medicines.filter(m => !productMap[m.productId])
        if (missingProducts.length > 0) {
            return res.status(404).json({
                success: false,
                message: `Không tìm thấy sản phẩm với ID: ${missingProducts.map(m => m.productId).join(', ')}`
            })
        }

        // Thêm vào giỏ hàng của khách
        let cart = await Cart.findOne({ userId })
        if (!cart) {
            cart = new Cart({ userId, items: [] })
        }

        const prescribedItems = []
        for (const med of medicines) {
            const product = productMap[med.productId]
            const productImage = Array.isArray(product.images)
                ? (product.images[0] || '')
                : String(product.images || '').split(';')[0]?.trim() || ''

            const existingIdx = cart.items.findIndex(
                i => i.productId.toString() === med.productId.toString()
            )

            if (existingIdx >= 0) {
                cart.items[existingIdx].quantity += med.quantity || 1
            } else {
                cart.items.push({
                    productId: med.productId,
                    medicineCode: product.medicineCode || '',
                    productName: product.productName,
                    productImage,
                    requiresPrescription: true,
                    unitPrice: product.price,
                    quantity: med.quantity || 1,
                })
            }

            prescribedItems.push({
                productId: med.productId,
                productName: product.productName,
                quantity: med.quantity || 1,
                dosage: med.dosage || '',
                unitPrice: product.price,
            })
        }

        await cart.save()

        // Tạo bản ghi đơn thuốc đã duyệt
        const orderCode = `RX-${Date.now()}-${String(doctorId).slice(-4).toUpperCase()}`
        const totalAmount = prescribedItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
        const prescription = await Order.create({
            orderCode,
            userId,
            pharmacistId: doctorId,
            items: prescribedItems.map(item => ({
                productId:   item.productId,
                productName: item.productName,
                quantity:    item.quantity,
                unitPrice:   item.unitPrice,
                lineTotal:   item.unitPrice * item.quantity,
            })),
            totalQuantity:     prescribedItems.reduce((sum, i) => sum + i.quantity, 0),
            totalAmount,
            status:            'approved',
            prescriptionStatus:'validated',
            adminNote:         diagnosis || 'Đơn thuốc do bác sĩ kê',
        })


        // Emit socket thông báo cho khách hàng
        const io = req.app.get('io')
        if (io) {
            io.to(String(userId)).emit('prescription_issued', {
                prescriptionId: prescription._id,
                message: `Bác sĩ đã kê đơn ${prescribedItems.length} loại thuốc cho bạn. Vui lòng kiểm tra giỏ hàng!`,
                medicines: prescribedItems,
                diagnosis,
            })
        }

        return res.status(201).json({
            success: true,
            message: `Kê đơn thành công cho ${patient.fullName}. Thuốc đã được thêm vào giỏ hàng.`,
            data: {
                prescriptionId: prescription._id,
                patient: { userId, fullName: patient.fullName },
                diagnosis,
                medicines: prescribedItems,
            }
        })
    } catch (error) {
        console.error('Error in createPrescriptionForUser:', error)
        return res.status(500).json({ success: false, message: 'Lỗi máy chủ', error: error.message })
    }
}

module.exports = { getRequests, approveRequest, rejectRequest, createPrescriptionForUser }


