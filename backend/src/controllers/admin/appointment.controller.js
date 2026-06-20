const DoctorAppointment = require('../../models/doctorAppointment.model')

/**
 * [Admin/Manager] GET tất cả lịch hẹn trong hệ thống
 */
const getAppointments = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query
    const filter = status ? { status } : {}
    const skip = (Number(page) - 1) * Number(limit)

    const [appointments, total] = await Promise.all([
      DoctorAppointment.find(filter)
        .populate('doctorId userId', 'fullName email phone avatar')
        .sort({ appointmentTime: 1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      DoctorAppointment.countDocuments(filter),
    ])

    res.json({
      success: true,
      data: appointments,
      pagination: { page: Number(page), limit: Number(limit), total, totalPages: Math.ceil(total / Number(limit)) },
    })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
}

/**
 * [Doctor/Pharmacist] GET chỉ lịch hẹn CỦA CHÍNH MÌNH
 * Bác sĩ A không thể xem lịch hẹn của Bác sĩ B
 */
const getMyAppointments = async (req, res) => {
  try {
    const doctorId = req.auth?.userId || req.user?.userId
    const { status, page = 1, limit = 20 } = req.query
    const filter = { doctorId, ...(status && { status }) }
    const skip = (Number(page) - 1) * Number(limit)

    const [appointments, total] = await Promise.all([
      DoctorAppointment.find(filter)
        .populate('userId', 'fullName email phone avatar')
        .sort({ appointmentTime: 1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      DoctorAppointment.countDocuments(filter),
    ])

    res.json({
      success: true,
      data: appointments,
      pagination: { page: Number(page), limit: Number(limit), total, totalPages: Math.ceil(total / Number(limit)) },
    })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
}

/**
 * [Doctor/Pharmacist/Manager/Admin] PATCH cập nhật trạng thái lịch hẹn
 * Doctor chỉ được cập nhật lịch hẹn được gán cho mình
 */
const updateAppointmentStatus = async (req, res) => {
  try {
    const { status } = req.body // pending | confirmed | completed | cancelled
    const actorId = req.auth?.userId || req.user?.userId
    const actorRole = req.auth?.role || req.user?.role

    // Tìm lịch hẹn
    const appointment = await DoctorAppointment.findById(req.params.id)
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy lịch hẹn' })
    }

    // Nếu là Doctor/Pharmacist: chỉ được sửa lịch của CHÍNH MÌNH
    if (['doctor', 'pharmacist'].includes(actorRole)) {
      if (appointment.doctorId.toString() !== actorId.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Bạn chỉ được cập nhật lịch hẹn được gán cho mình',
        })
      }
    }

    appointment.status = status
    await appointment.save()

    // Emit socket notify cho khách hàng
    const io = req.app.get('io')
    if (io) {
      io.to(String(appointment.userId)).emit('appointment_status_updated', {
        appointmentId: appointment._id,
        status,
        message: `Lịch hẹn của bạn đã được cập nhật thành: ${status}`,
      })
    }

    res.json({ success: true, data: appointment })
  } catch (error) {
    res.status(500).json({ success: false, message: error.message })
  }
}

module.exports = { getAppointments, getMyAppointments, updateAppointmentStatus }
