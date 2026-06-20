const express = require('express')
const router = express.Router()
const prescriptionController = require('../../controllers/admin/prescription.controller')
const { authorize } = require('../../middleware/authorize.middleware')
const { ROLE_GROUPS, ROLES } = require('../../constants/roles')

// Auth đã được apply ở admin/index.js (authenticateClientJwt)

// 🔒 Tất cả routes prescription đều phải là Staff (không cho customer truy cập)
const PRESCRIPTION_STAFF = [ROLES.DOCTOR, ROLES.PHARMACIST, ROLES.MANAGER, ROLES.ADMIN]

// 👑 [Manager/Admin] GET: Lấy danh sách yêu cầu đơn thuốc chờ duyệt
router.get(
	'/',
	authorize(ROLE_GROUPS.MANAGEMENT),
	prescriptionController.getRequests,
)

// 🩺 [Doctor/Pharmacist] POST: Bác sĩ chủ động kê đơn thuốc cho khách
router.post(
	'/create-for-user',
	authorize([ROLES.DOCTOR, ROLES.PHARMACIST]),
	prescriptionController.createPrescriptionForUser,
)

// 🔒 [Doctor/Pharmacist/Manager] POST: Duyệt đơn thuốc
router.post(
	'/:id/approve',
	authorize(PRESCRIPTION_STAFF),
	prescriptionController.approveRequest,
)

// 🔒 [Doctor/Pharmacist/Manager] POST: Từ chối đơn thuốc
router.post(
	'/:id/reject',
	authorize(PRESCRIPTION_STAFF),
	prescriptionController.rejectRequest,
)

module.exports = router
