/**
 * ============================================================
 *  RBAC & BÁC SĨ LUỒNG — AUTOMATION TEST (Jest + Supertest)
 *  Kịch bản: Kiểm thử phân quyền API và luồng kê đơn thuốc
 * ============================================================
 *
 *  Chạy lệnh: npm test
 *  Server phải đang chạy HOẶC Supertest tự khởi động Express app
 *
 *  Cấu trúc test:
 *    Group 1: Bít lỗ hổng bảo mật Product & Prescription
 *    Group 2: Phân quyền lịch khám Bác sĩ
 *    Group 3: Luồng Bác sĩ kê đơn thuốc mới
 */

const request = require('supertest')
const mongoose = require('mongoose')
const app = require('../../app')    // ✅ Express app không có .listen() — dùng cho Supertest
const Cart  = require('../models/cart.model')
const Order = require('../models/order.model')


const {
  connectTestDb,
  seedTestData,
  cleanupTestData,
  disconnectTestDb,
  SEED,
  TOKENS,
} = require('./setup/testDb')

// ─── Header helper ────────────────────────────────────────────────────────────
const auth = (token) => ({ Authorization: `Bearer ${token}` })

// ─── Lifecycle ────────────────────────────────────────────────────────────────
beforeAll(async () => {
  await connectTestDb()
  await seedTestData()
}, 30000)

afterAll(async () => {
  await cleanupTestData()
  await disconnectTestDb()
}, 15000)


// ═══════════════════════════════════════════════════════════════════════════════
// 🚨 NHÓM 1: Bít lỗ hổng bảo mật (Product & Prescription)
// ═══════════════════════════════════════════════════════════════════════════════
describe('🚨 Nhóm 1: Bảo Mật — Product & Prescription', () => {

  // ─── 1.1 ─────────────────────────────────────────────────────────────────────
  test('[1.1] Khách hàng cố tình DELETE sản phẩm → 403 Forbidden', async () => {
    const res = await request(app)
      .delete(`/api/admin/products/${SEED.productId}`)
      .set(auth(TOKENS.customer))

    // Kết quả kỳ vọng: bị chặn bởi authorize(ADMIN_ONLY)
    expect(res.status).toBe(403)
    expect(res.body.success).toBe(false)
    expect(res.body.message).toBe('Forbidden')
    console.log('[1.1] ✅ PASS — Customer bị chặn, không thể xóa sản phẩm')
  })

  // ─── 1.2 ─────────────────────────────────────────────────────────────────────
  test('[1.2] Admin DELETE sản phẩm → 200 OK (xóa mềm)', async () => {
    const res = await request(app)
      .delete(`/api/admin/products/${SEED.productId}`)
      .set(auth(TOKENS.admin))

    // Kết quả kỳ vọng: Admin có quyền tuyệt đối
    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    console.log('[1.2] ✅ PASS — Admin xóa sản phẩm thành công (soft delete)')
  })

  // ─── 1.3 ─────────────────────────────────────────────────────────────────────
  test('[1.3] Khách hàng cố duyệt đơn thuốc → 403 Forbidden', async () => {
    const res = await request(app)
      .post(`/api/admin/prescriptions/${SEED.pendingRxId}/approve`)
      .set(auth(TOKENS.customer))
      .send({})

    // Kết quả kỳ vọng: authorize([Doctor, Pharmacist, Manager, Admin]) chặn Customer
    expect(res.status).toBe(403)
    expect(res.body.success).toBe(false)
    expect(res.body.message).toBe('Forbidden')
    console.log('[1.3] ✅ PASS — Customer bị chặn, không thể duyệt đơn thuốc')
  })

  // ─── 1.4 ─────────────────────────────────────────────────────────────────────
  test('[1.4] Bác sĩ duyệt toa thuốc → 200 OK', async () => {
    const res = await request(app)
      .post(`/api/admin/prescriptions/${SEED.pendingRxId}/approve`)
      .set(auth(TOKENS.doctorA))
      .send({})

    // Kết quả kỳ vọng: Doctor trong PRESCRIPTION_STAFF → được phép
    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.message).toMatch(/thành công/i)
    console.log('[1.4] ✅ PASS — Bác sĩ duyệt đơn thành công + thêm vào giỏ hàng')
  })

})


// ═══════════════════════════════════════════════════════════════════════════════
// 🩺 NHÓM 2: Phân quyền lịch khám Bác sĩ (Appointment)
// ═══════════════════════════════════════════════════════════════════════════════
describe('🩺 Nhóm 2: Phân Quyền Lịch Khám Bác Sĩ', () => {

  // ─── 2.1 ─────────────────────────────────────────────────────────────────────
  test('[2.1] Admin GET toàn bộ lịch khám → 200 OK + đủ 3 lịch', async () => {
    const res = await request(app)
      .get('/api/admin/appointments')
      .set(auth(TOKENS.admin))

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    // Admin thấy cả 3 lịch (ít nhất 3)
    expect(res.body.data.length).toBeGreaterThanOrEqual(3)
    console.log(`[2.1] ✅ PASS — Admin thấy ${res.body.data.length} lịch hẹn`)
  })

  // ─── 2.2 ─────────────────────────────────────────────────────────────────────
  test('[2.2] Bác sĩ cố GET /appointments (all) → 403 Forbidden', async () => {
    const res = await request(app)
      .get('/api/admin/appointments')
      .set(auth(TOKENS.doctorA))

    // Kết quả kỳ vọng: GET / chỉ cho Management, Doctor bị chặn
    expect(res.status).toBe(403)
    expect(res.body.success).toBe(false)
    console.log('[2.2] ✅ PASS — Doctor bị chặn khi cố xem toàn bộ lịch hệ thống')
  })

  // ─── 2.3 ─────────────────────────────────────────────────────────────────────
  test('[2.3] Bác sĩ A GET /my-appointments → chỉ thấy lịch của mình', async () => {
    const res = await request(app)
      .get('/api/admin/appointments/my-appointments')
      .set(auth(TOKENS.doctorA))

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)

    // Tất cả lịch trả về phải thuộc về Doctor A
    const allBelongToA = res.body.data.every(
      apt => String(apt.doctorId) === String(SEED.doctorAId) ||
             (apt.doctorId?._id && String(apt.doctorId._id) === String(SEED.doctorAId))
    )
    expect(allBelongToA).toBe(true)

    // Không có lịch của Doctor B
    const hasDoctorBAppt = res.body.data.some(
      apt => String(apt._id) === String(SEED.apptB3Id)
    )
    expect(hasDoctorBAppt).toBe(false)

    console.log(`[2.3] ✅ PASS — Doctor A chỉ thấy ${res.body.data.length} lịch (của mình)`)
  })

  // ─── 2.4 ─────────────────────────────────────────────────────────────────────
  test('[2.4] Bác sĩ A sửa lịch của Bác sĩ B → 403 Forbidden', async () => {
    const res = await request(app)
      .patch(`/api/admin/appointments/${SEED.apptB3Id}/status`)
      .set(auth(TOKENS.doctorA))
      .send({ status: 'completed' })

    // Kết quả kỳ vọng: Guard trong controller chặn lại
    expect(res.status).toBe(403)
    expect(res.body.success).toBe(false)
    expect(res.body.message).toMatch(/chỉ được cập nhật lịch hẹn được gán cho mình/i)
    console.log('[2.4] ✅ PASS — Doctor A bị chặn khi sửa lịch của Doctor B')
  })

  // ─── 2.5 ─────────────────────────────────────────────────────────────────────
  test('[2.5] Bác sĩ A sửa lịch của chính mình → 200 OK', async () => {
    const res = await request(app)
      .patch(`/api/admin/appointments/${SEED.apptA1Id}/status`)
      .set(auth(TOKENS.doctorA))
      .send({ status: 'completed' })

    expect(res.status).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.status).toBe('completed')
    console.log('[2.5] ✅ PASS — Doctor A cập nhật lịch của mình thành completed')
  })

})


// ═══════════════════════════════════════════════════════════════════════════════
// 💊 NHÓM 3: Luồng Bác sĩ kê đơn thuốc mới
// ═══════════════════════════════════════════════════════════════════════════════
describe('💊 Nhóm 3: Bác Sĩ Kê Đơn Thuốc', () => {

  const API = '/api/admin/prescriptions/create-for-user'

  // ─── 3.1 ─────────────────────────────────────────────────────────────────────
  test('[3.1] Thiếu medicines → 400 Bad Request', async () => {
    const res = await request(app)
      .post(API)
      .set(auth(TOKENS.doctorA))
      .send({ userId: String(SEED.customerId) }) // Không có medicines

    expect(res.status).toBe(400)
    expect(res.body.success).toBe(false)
    expect(res.body.message).toMatch(/thiếu thông tin/i)
    console.log('[3.1] ✅ PASS — Thiếu medicines → 400 với message rõ ràng')
  })

  // ─── 3.2 ─────────────────────────────────────────────────────────────────────
  test('[3.2] ProductId không tồn tại → 404 Not Found', async () => {
    const fakeProductId = new mongoose.Types.ObjectId()
    const res = await request(app)
      .post(API)
      .set(auth(TOKENS.doctorA))
      .send({
        userId: String(SEED.customerId),
        diagnosis: 'Test diagnosis',
        medicines: [{ productId: String(fakeProductId), quantity: 1 }],
      })

    expect(res.status).toBe(404)
    expect(res.body.success).toBe(false)
    expect(res.body.message).toMatch(/không tìm thấy sản phẩm/i)
    console.log('[3.2] ✅ PASS — ProductId sai → 404 với thông tin ID không hợp lệ')
  })

  // ─── 3.3 ─────────────────────────────────────────────────────────────────────
  test('[3.3] Kê đơn hợp lệ → 201 Created + thuốc vào giỏ + lưu DB', async () => {
    const res = await request(app)

      .post(API)
      .set(auth(TOKENS.doctorA))
      .send({
        userId: String(SEED.customerId),
        diagnosis: 'Viêm họng cấp tính — test case 3.3',
        medicines: [
          { productId: String(SEED.productId), quantity: 2, dosage: '1 viên/ngày x 3 ngày' },
        ],
      })

    // ── Assert Response ──────────────────────────────────────────────────────
    expect(res.status).toBe(201)
    expect(res.body.success).toBe(true)
    expect(res.body.message).toMatch(/kê đơn thành công/i)
    expect(res.body.data).toHaveProperty('prescriptionId')
    expect(res.body.data.medicines).toHaveLength(1)
    expect(res.body.data.medicines[0].quantity).toBe(2)

    console.log('[3.3a] ✅ PASS — Response 201 + data đúng cấu trúc')

    // ── Assert DB: Cart phải có sản phẩm ─────────────────────────────────────
    const cart = await Cart.findOne({ userId: SEED.customerId }).lean()
    expect(cart).not.toBeNull()
    const cartItem = cart.items.find(
      i => String(i.productId) === String(SEED.productId)
    )
    expect(cartItem).toBeDefined()
    expect(cartItem.quantity).toBeGreaterThanOrEqual(2)
    expect(cartItem.requiresPrescription).toBe(true)

    console.log('[3.3b] ✅ PASS — Thuốc đã được thêm vào giỏ hàng của khách trong DB')

    // ── Assert DB: Order (Toa thuốc) đã tạo ──────────────────────────────────
    const prescription = await Order.findById(res.body.data.prescriptionId).lean()
    expect(prescription).not.toBeNull()
    expect(prescription.status).toBe('approved')
    expect(prescription.prescriptionStatus).toBe('validated')
    expect(String(prescription.userId)).toBe(String(SEED.customerId))
    expect(String(prescription.pharmacistId)).toBe(String(SEED.doctorAId))

    console.log('[3.3c] ✅ PASS — Đơn thuốc (Order) đã được lưu vào DB với status=approved')
  }, 15000)

  // ─── 3.4 — Bonus: Customer không thể gọi API kê đơn ─────────────────────────
  test('[3.4] Customer cố kê đơn thuốc → 403 Forbidden', async () => {
    const res = await request(app)
      .post(API)
      .set(auth(TOKENS.customer))
      .send({
        userId: String(SEED.customerId),
        medicines: [{ productId: String(SEED.productId), quantity: 1 }],
      })

    expect(res.status).toBe(403)
    expect(res.body.success).toBe(false)
    console.log('[3.4] ✅ PASS — Customer không thể kê đơn thuốc (403)')
  })

})
