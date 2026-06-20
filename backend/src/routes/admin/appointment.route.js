const express = require('express')
const router = express.Router()
const appointmentController = require('../../controllers/admin/appointment.controller')
const { authorizeStaff } = require('../../middleware/auth.middleware')
const { authorize } = require('../../middleware/authorize.middleware')
const { ROLE_GROUPS, ROLES } = require('../../constants/roles')
const { validate } = require('../../middleware/validate')
const { updateAppointmentStatusSchema } = require('../../validations/extra.validation')

// Auth đã được apply ở admin/index.js (authenticateClientJwt)

// ✅ GET — Xem tất cả lịch hẹn: Admin + Manager xem toàn bộ
router.get(
	'/',
	authorize(ROLE_GROUPS.MANAGEMENT),
	appointmentController.getAppointments,
)

// ✅ GET — Bác sĩ/Dược sĩ chỉ xem lịch hẹn CỦA MÌNH
router.get(
	'/my-appointments',
	authorize([ROLES.DOCTOR, ROLES.PHARMACIST]),
	appointmentController.getMyAppointments,
)

// ✅ PATCH — Bác sĩ/Dược sĩ + Manager + Admin cập nhật trạng thái lịch hẹn
router.patch(
	'/:id/status',
	authorize([ROLES.DOCTOR, ROLES.PHARMACIST, ROLES.MANAGER, ROLES.ADMIN]),
	validate(updateAppointmentStatusSchema),
	appointmentController.updateAppointmentStatus,
)

module.exports = router
