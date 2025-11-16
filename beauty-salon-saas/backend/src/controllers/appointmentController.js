const pool = require('../config/database');
const moment = require('moment');

// 创建预约
exports.createAppointment = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const {
      tenant_id,
      service_id,
      employee_id,
      appointment_date,
      start_time,
      customer_note
    } = req.body;

    const customer_id = req.user.id;

    // 验证服务
    const [services] = await connection.query(
      'SELECT * FROM services WHERE id = ? AND tenant_id = ? AND status = "active"',
      [service_id, tenant_id]
    );

    if (services.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: '服务不存在' });
    }

    const service = services[0];

    // 计算结束时间
    const endTime = moment(`${appointment_date} ${start_time}`)
      .add(service.duration, 'minutes')
      .format('HH:mm:ss');

    // 检查员工是否可用（如果指定了员工）
    if (employee_id) {
      const [conflicts] = await connection.query(`
        SELECT * FROM appointments
        WHERE tenant_id = ?
        AND employee_id = ?
        AND appointment_date = ?
        AND status NOT IN ('cancelled', 'completed')
        AND (
          (start_time <= ? AND end_time > ?)
          OR (start_time < ? AND end_time >= ?)
        )
      `, [tenant_id, employee_id, appointment_date, start_time, start_time, endTime, endTime]);

      if (conflicts.length > 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: '该时间段员工已有预约，请选择其他时间'
        });
      }
    }

    // 创建预约
    const [result] = await connection.query(`
      INSERT INTO appointments (
        tenant_id, customer_id, service_id, employee_id,
        appointment_date, start_time, end_time,
        total_price, actual_price, customer_note, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `, [
      tenant_id,
      customer_id,
      service_id,
      employee_id,
      appointment_date,
      start_time,
      endTime,
      service.price,
      service.price,
      customer_note
    ]);

    await connection.commit();

    res.json({
      success: true,
      message: '预约成功',
      data: {
        appointment_id: result.insertId
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('创建预约错误:', error);
    res.status(500).json({ success: false, message: '创建预约失败' });
  } finally {
    connection.release();
  }
};

// 获取预约列表
exports.getAppointments = async (req, res) => {
  try {
    const {
      tenant_id,
      customer_id,
      employee_id,
      status,
      start_date,
      end_date,
      page = 1,
      limit = 10
    } = req.query;

    let whereConditions = [];
    let params = [];

    if (tenant_id) {
      whereConditions.push('a.tenant_id = ?');
      params.push(tenant_id);
    }

    if (customer_id) {
      whereConditions.push('a.customer_id = ?');
      params.push(customer_id);
    }

    if (employee_id) {
      whereConditions.push('a.employee_id = ?');
      params.push(employee_id);
    }

    if (status) {
      whereConditions.push('a.status = ?');
      params.push(status);
    }

    if (start_date) {
      whereConditions.push('a.appointment_date >= ?');
      params.push(start_date);
    }

    if (end_date) {
      whereConditions.push('a.appointment_date <= ?');
      params.push(end_date);
    }

    const whereClause = whereConditions.length > 0
      ? 'WHERE ' + whereConditions.join(' AND ')
      : '';

    // 获取总数
    const [countResult] = await pool.query(`
      SELECT COUNT(*) as total
      FROM appointments a
      ${whereClause}
    `, params);

    const total = countResult[0].total;

    // 获取数据
    const offset = (page - 1) * limit;
    params.push(parseInt(limit), offset);

    const [appointments] = await pool.query(`
      SELECT
        a.*,
        s.name as service_name,
        s.price as service_price,
        s.duration as service_duration,
        e.name as employee_name,
        e.avatar_url as employee_avatar,
        u.nickname as customer_name,
        u.phone as customer_phone,
        u.avatar_url as customer_avatar
      FROM appointments a
      LEFT JOIN services s ON a.service_id = s.id
      LEFT JOIN employees e ON a.employee_id = e.id
      LEFT JOIN users u ON a.customer_id = u.id
      ${whereClause}
      ORDER BY a.appointment_date DESC, a.start_time DESC
      LIMIT ? OFFSET ?
    `, params);

    res.json({
      success: true,
      data: {
        appointments,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error('获取预约列表错误:', error);
    res.status(500).json({ success: false, message: '获取预约列表失败' });
  }
};

// 获取预约详情
exports.getAppointmentDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const [appointments] = await pool.query(`
      SELECT
        a.*,
        s.name as service_name,
        s.description as service_description,
        s.price as service_price,
        s.duration as service_duration,
        e.name as employee_name,
        e.phone as employee_phone,
        e.avatar_url as employee_avatar,
        e.specialty as employee_specialty,
        u.nickname as customer_name,
        u.phone as customer_phone,
        u.avatar_url as customer_avatar,
        r.name as room_name
      FROM appointments a
      LEFT JOIN services s ON a.service_id = s.id
      LEFT JOIN employees e ON a.employee_id = e.id
      LEFT JOIN users u ON a.customer_id = u.id
      LEFT JOIN rooms r ON a.room_id = r.id
      WHERE a.id = ?
    `, [id]);

    if (appointments.length === 0) {
      return res.status(404).json({ success: false, message: '预约不存在' });
    }

    res.json({
      success: true,
      data: appointments[0]
    });
  } catch (error) {
    console.error('获取预约详情错误:', error);
    res.status(500).json({ success: false, message: '获取预约详情失败' });
  }
};

// 确认预约
exports.confirmAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const { employee_id, room_id } = req.body;

    const [result] = await pool.query(`
      UPDATE appointments
      SET status = 'confirmed',
          employee_id = COALESCE(?, employee_id),
          room_id = COALESCE(?, room_id),
          confirmed_at = NOW()
      WHERE id = ? AND status = 'pending'
    `, [employee_id, room_id, id]);

    if (result.affectedRows === 0) {
      return res.status(400).json({ success: false, message: '无法确认该预约' });
    }

    // TODO: 发送确认通知给客户

    res.json({
      success: true,
      message: '预约已确认'
    });
  } catch (error) {
    console.error('确认预约错误:', error);
    res.status(500).json({ success: false, message: '确认预约失败' });
  }
};

// 取消预约
exports.cancelAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const { cancelled_reason } = req.body;

    const [result] = await pool.query(`
      UPDATE appointments
      SET status = 'cancelled',
          cancelled_reason = ?,
          cancelled_at = NOW()
      WHERE id = ? AND status IN ('pending', 'confirmed')
    `, [cancelled_reason, id]);

    if (result.affectedRows === 0) {
      return res.status(400).json({ success: false, message: '无法取消该预约' });
    }

    res.json({
      success: true,
      message: '预约已取消'
    });
  } catch (error) {
    console.error('取消预约错误:', error);
    res.status(500).json({ success: false, message: '取消预约失败' });
  }
};

// 开始服务
exports.startService = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await pool.query(`
      UPDATE appointments
      SET status = 'in_progress'
      WHERE id = ? AND status = 'confirmed'
    `, [id]);

    if (result.affectedRows === 0) {
      return res.status(400).json({ success: false, message: '无法开始服务' });
    }

    res.json({
      success: true,
      message: '服务已开始'
    });
  } catch (error) {
    console.error('开始服务错误:', error);
    res.status(500).json({ success: false, message: '开始服务失败' });
  }
};

// 完成服务
exports.completeAppointment = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await pool.query(`
      UPDATE appointments
      SET status = 'completed',
          completed_at = NOW()
      WHERE id = ? AND status = 'in_progress'
    `, [id]);

    if (result.affectedRows === 0) {
      return res.status(400).json({ success: false, message: '无法完成服务' });
    }

    // 更新员工服务次数
    await pool.query(`
      UPDATE employees e
      INNER JOIN appointments a ON e.id = a.employee_id
      SET e.service_count = e.service_count + 1
      WHERE a.id = ?
    `, [id]);

    res.json({
      success: true,
      message: '服务已完成'
    });
  } catch (error) {
    console.error('完成服务错误:', error);
    res.status(500).json({ success: false, message: '完成服务失败' });
  }
};

// 获取可用时间段
exports.getAvailableTimeSlots = async (req, res) => {
  try {
    const { tenant_id, employee_id, service_id, date } = req.query;

    // 获取服务时长
    const [services] = await pool.query(
      'SELECT duration FROM services WHERE id = ?',
      [service_id]
    );

    if (services.length === 0) {
      return res.status(404).json({ success: false, message: '服务不存在' });
    }

    const duration = services[0].duration;

    // 获取已预约时间段
    const [appointments] = await pool.query(`
      SELECT start_time, end_time
      FROM appointments
      WHERE tenant_id = ?
      AND employee_id = ?
      AND appointment_date = ?
      AND status NOT IN ('cancelled', 'completed')
      ORDER BY start_time
    `, [tenant_id, employee_id, date]);

    // 生成可用时间段（示例：9:00-21:00，每30分钟一个时段）
    const workStart = moment(`${date} 09:00:00`);
    const workEnd = moment(`${date} 21:00:00`);
    const slots = [];

    let current = workStart.clone();
    while (current.isBefore(workEnd)) {
      const slotStart = current.format('HH:mm:ss');
      const slotEnd = current.clone().add(duration, 'minutes');

      // 检查是否与已有预约冲突
      const hasConflict = appointments.some(apt => {
        const aptStart = moment(`${date} ${apt.start_time}`);
        const aptEnd = moment(`${date} ${apt.end_time}`);
        return (
          current.isBetween(aptStart, aptEnd, null, '[)') ||
          slotEnd.isBetween(aptStart, aptEnd, null, '(]') ||
          (current.isSameOrBefore(aptStart) && slotEnd.isSameOrAfter(aptEnd))
        );
      });

      if (!hasConflict && slotEnd.isSameOrBefore(workEnd)) {
        slots.push({
          start_time: slotStart,
          end_time: slotEnd.format('HH:mm:ss'),
          available: true
        });
      }

      current.add(30, 'minutes'); // 每30分钟一个时段
    }

    res.json({
      success: true,
      data: slots
    });
  } catch (error) {
    console.error('获取可用时间段错误:', error);
    res.status(500).json({ success: false, message: '获取可用时间段失败' });
  }
};
