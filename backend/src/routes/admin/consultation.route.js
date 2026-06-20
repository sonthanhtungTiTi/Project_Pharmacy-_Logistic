const express = require('express')
const router = express.Router()

const consultationController = require('../../controllers/admin/consultation.controller')
const { authorize } = require('../../middleware/authorize.middleware')
const { ROLE_GROUPS, ROLES } = require('../../constants/roles')
const { validate } = require('../../middleware/validate')
const { updateConsultationStatusSchema } = require('../../validations/consultation.validation')

// Auth đã được apply ở admin/index.js (authenticateClientJwt)

// 👑 [Admin/Manager] GET: Danh sách TẤT CẢ consultations (toàn hệ thống)
router.get(
	'/',
	authorize(ROLE_GROUPS.MANAGEMENT),
	consultationController.getAllConsultations,
)

// 👑 [Admin/Manager] GET: Thống kê consultations cho dashboard
router.get(
	'/stats/dashboard',
	authorize(ROLE_GROUPS.MANAGEMENT),
	consultationController.getConsultationStats,
)

// 👑 [Admin/Manager] GET: Consultations sắp tới (24h)
router.get(
	'/upcoming/list',
	authorize(ROLE_GROUPS.MANAGEMENT),
	consultationController.getUpcomingConsultations,
)

// 🩺 [Doctor/Pharmacist] GET: Consultations được gán cho CHÍNH MÌNH
router.get(
	'/staff/my-consultations',
	authorize([ROLES.DOCTOR, ROLES.PHARMACIST, ROLES.MANAGER, ROLES.ADMIN]),
	consultationController.getStaffConsultations,
)

// 👑 [Admin/Manager] PATCH: Cập nhật trạng thái (confirmed/cancelled/completed)
router.patch(
	'/:consultationId/status',
	authorize(ROLE_GROUPS.MANAGEMENT),
	validate(updateConsultationStatusSchema),
	consultationController.updateConsultationStatus,
)

// 👑 [Admin/Manager] PATCH: Gán nhân viên tư vấn
router.patch(
	'/:consultationId/assign-staff',
	authorize(ROLE_GROUPS.MANAGEMENT),
	consultationController.assignStaffToConsultation,
)

// 🩺 [Doctor/Pharmacist + Manager] PATCH: Cập nhật ghi chú của staff
router.patch(
	'/:consultationId/staff-note',
	authorize([ROLES.DOCTOR, ROLES.PHARMACIST, ROLES.MANAGER, ROLES.ADMIN]),
	consultationController.updateStaffNote,
)

module.exports = router
