/**
 * Test Database Setup
 * Kết nối và khởi tạo dữ liệu seed cho môi trường test
 */
const mongoose = require('mongoose')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')

const User = require('../../models/user.model')
const DoctorAppointment = require('../../models/doctorAppointment.model')
const Product = require('../../models/product.model')
const Order = require('../../models/order.model')
const Cart = require('../../models/cart.model')

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me'
const TEST_DB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/pharmacy_test'

// ─── Seed IDs cố định để dễ reference trong test ─────────────────────────────
const SEED = {
  customerId:   new mongoose.Types.ObjectId('aaaaaaaaaaaaaaaaaaaaaaaa'),
  adminId:      new mongoose.Types.ObjectId('bbbbbbbbbbbbbbbbbbbbbbbb'),
  doctorAId:    new mongoose.Types.ObjectId('cccccccccccccccccccccccc'),
  doctorBId:    new mongoose.Types.ObjectId('dddddddddddddddddddddddd'),
  productId:    new mongoose.Types.ObjectId('eeeeeeeeeeeeeeeeeeeeeeee'),
  apptA1Id:     new mongoose.Types.ObjectId('ffffffffffffffffffffffff'),
  apptA2Id:     new mongoose.Types.ObjectId('111111111111111111111111'),
  apptB3Id:     new mongoose.Types.ObjectId('222222222222222222222222'),
  pendingRxId:  new mongoose.Types.ObjectId('333333333333333333333333'),
}

// ─── Tạo JWT Token cho từng role ─────────────────────────────────────────────
const makeToken = (userId, role) =>
  jwt.sign({ userId: String(userId), role }, JWT_SECRET, { expiresIn: '1h' })

const TOKENS = {
  customer: makeToken(SEED.customerId, 'customer'),
  admin:    makeToken(SEED.adminId,    'admin'),
  doctorA:  makeToken(SEED.doctorAId,  'doctor'),
  doctorB:  makeToken(SEED.doctorBId,  'doctor'),
}

// ─── Kết nối DB ──────────────────────────────────────────────────────────────
const connectTestDb = async () => {
  if (mongoose.connection.readyState !== 0) return
  await mongoose.connect(TEST_DB_URI)
}

// ─── Seed dữ liệu cần thiết ──────────────────────────────────────────────────
const seedTestData = async () => {
  const hashedPw = await bcrypt.hash('Test@123', 10)

  // Xóa sạch collection trước khi seed
  await Promise.all([
    User.deleteMany({ _id: { $in: Object.values(SEED).filter(v => v instanceof mongoose.Types.ObjectId) } }),
    DoctorAppointment.deleteMany({ _id: { $in: [SEED.apptA1Id, SEED.apptA2Id, SEED.apptB3Id] } }),
    Product.deleteMany({ _id: SEED.productId }),
    Order.deleteMany({ _id: SEED.pendingRxId }),
    Cart.deleteMany({ userId: SEED.customerId }),
  ])

  // Tạo Users
  await User.insertMany([
    { _id: SEED.customerId, fullName: 'Khách Hàng Test', email: 'customer@test.com', phone: '0900000001', password: hashedPw, role: 'customer', isActive: true },
    { _id: SEED.adminId,   fullName: 'Admin Test',       email: 'admin@test.com',    phone: '0900000002', password: hashedPw, role: 'admin',    isActive: true },
    { _id: SEED.doctorAId, fullName: 'Bác Sĩ A Test',    email: 'doctorA@test.com',  phone: '0900000003', password: hashedPw, role: 'doctor',   isActive: true },
    { _id: SEED.doctorBId, fullName: 'Bác Sĩ B Test',    email: 'doctorB@test.com',  phone: '0900000004', password: hashedPw, role: 'doctor',   isActive: true },
  ])

  // Tạo sản phẩm test (dùng insertMany với validate:false để bypass pre-save hook)
  const fakeCategoryId = new mongoose.Types.ObjectId('999999999999999999999999')
  await Product.collection.insertOne({
    _id:             SEED.productId,
    medicineCode:    'TEST-PARA-500',
    categoryId:      fakeCategoryId,
    categoryName:    'Thuốc giảm đau test',
    productName:     'Paracetamol 500mg Test',
    price:           15000,
    baseUnit:        'pill',
    defaultSellUnit: 'box',
    units:           { box: 10 },
    sellUnits:       { box: { price: 15000 } },
    totalBaseQuantity: 100,
    requiresPrescription: false,
    isActive:        true,
    images:          ['https://placehold.co/100x100'],
    createdAt:       new Date(),
    updatedAt:       new Date(),
  })

  // Tạo 3 lịch hẹn: 2 của Doctor A, 1 của Doctor B
  const futureTime = new Date(Date.now() + 24 * 60 * 60 * 1000) // ngày mai
  await DoctorAppointment.insertMany([
    { _id: SEED.apptA1Id, doctorId: SEED.doctorAId, userId: SEED.customerId, appointmentTime: futureTime,                                     status: 'pending' },
    { _id: SEED.apptA2Id, doctorId: SEED.doctorAId, userId: SEED.customerId, appointmentTime: new Date(futureTime.getTime() + 30*60*1000),   status: 'confirmed' },
    { _id: SEED.apptB3Id, doctorId: SEED.doctorBId, userId: SEED.customerId, appointmentTime: new Date(futureTime.getTime() + 60*60*1000),   status: 'pending' },
  ])

  // Tạo đơn thuốc chờ duyệt (bypass validation để tránh bị chặn bởi orderCode unique)
  await Order.collection.insertOne({
    _id:          SEED.pendingRxId,
    orderCode:    'TEST-RX-PENDING-001',
    userId:       SEED.customerId,
    items: [{
      productId:   SEED.productId,
      productName: 'Paracetamol 500mg Test',
      quantity:    1,
      unitPrice:   15000,
      lineTotal:   15000,
    }],
    totalQuantity:     1,
    totalAmount:       15000,
    status:            'pending_prescription',
    prescriptionStatus:'pending',
    createdAt:         new Date(),
    updatedAt:         new Date(),
  })

}

// ─── Cleanup sau khi test xong ────────────────────────────────────────────────
const cleanupTestData = async () => {
  await Promise.all([
    User.deleteMany({ email: { $regex: '@test.com$' } }),
    DoctorAppointment.deleteMany({ _id: { $in: [SEED.apptA1Id, SEED.apptA2Id, SEED.apptB3Id] } }),
    Product.deleteMany({ _id: SEED.productId }),
    Order.deleteMany({ userId: SEED.customerId }),
    Cart.deleteMany({ userId: SEED.customerId }),
  ])
}

const disconnectTestDb = async () => {
  await mongoose.connection.close()
}

module.exports = { connectTestDb, seedTestData, cleanupTestData, disconnectTestDb, SEED, TOKENS }
