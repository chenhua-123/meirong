const pool = require('../config/database');

// 加入排队
exports.joinQueue = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { tenant_id, service_id } = req.body;
    const customer_id = req.user.id;
    const queue_date = new Date().toISOString().split('T')[0];

    // 检查今天是否已经在排队
    const [existing] = await connection.query(`
      SELECT * FROM queues
      WHERE tenant_id = ? AND customer_id = ? AND queue_date = ?
      AND status IN ('waiting', 'called')
    `, [tenant_id, customer_id, queue_date]);

    if (existing.length > 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: '您今天已在排队中',
        data: existing[0]
      });
    }

    // 获取今天最大排队号
    const [maxQueue] = await connection.query(`
      SELECT COALESCE(MAX(queue_number), 0) as max_number
      FROM queues
      WHERE tenant_id = ? AND queue_date = ?
    `, [tenant_id, queue_date]);

    const queue_number = maxQueue[0].max_number + 1;

    // 创建排队记录
    const [result] = await connection.query(`
      INSERT INTO queues (tenant_id, customer_id, service_id, queue_number, queue_date, status)
      VALUES (?, ?, ?, ?, ?, 'waiting')
    `, [tenant_id, customer_id, service_id, queue_number, queue_date]);

    // 获取前面等待人数
    const [waitingCount] = await connection.query(`
      SELECT COUNT(*) as count
      FROM queues
      WHERE tenant_id = ? AND queue_date = ? AND status = 'waiting'
      AND queue_number < ?
    `, [tenant_id, queue_date, queue_number]);

    await connection.commit();

    res.json({
      success: true,
      message: '排队成功',
      data: {
        queue_id: result.insertId,
        queue_number,
        waiting_count: waitingCount[0].count
      }
    });
  } catch (error) {
    await connection.rollback();
    console.error('加入排队错误:', error);
    res.status(500).json({ success: false, message: '排队失败' });
  } finally {
    connection.release();
  }
};

// 获取排队信息
exports.getQueueInfo = async (req, res) => {
  try {
    const { id } = req.params;

    const [queues] = await pool.query(`
      SELECT
        q.*,
        s.name as service_name,
        u.nickname as customer_name,
        u.phone as customer_phone,
        e.name as employee_name,
        r.name as room_name
      FROM queues q
      LEFT JOIN services s ON q.service_id = s.id
      LEFT JOIN users u ON q.customer_id = u.id
      LEFT JOIN employees e ON q.employee_id = e.id
      LEFT JOIN rooms r ON q.room_id = r.id
      WHERE q.id = ?
    `, [id]);

    if (queues.length === 0) {
      return res.status(404).json({ success: false, message: '排队记录不存在' });
    }

    const queue = queues[0];

    // 获取前面等待人数
    if (queue.status === 'waiting') {
      const [waitingCount] = await pool.query(`
        SELECT COUNT(*) as count
        FROM queues
        WHERE tenant_id = ? AND queue_date = ? AND status = 'waiting'
        AND queue_number < ?
      `, [queue.tenant_id, queue.queue_date, queue.queue_number]);

      queue.waiting_count = waitingCount[0].count;
    }

    res.json({
      success: true,
      data: queue
    });
  } catch (error) {
    console.error('获取排队信息错误:', error);
    res.status(500).json({ success: false, message: '获取排队信息失败' });
  }
};

// 获取排队列表
exports.getQueues = async (req, res) => {
  try {
    const { tenant_id, status, date, page = 1, limit = 10 } = req.query;

    let whereConditions = ['q.tenant_id = ?'];
    let params = [tenant_id];

    if (status) {
      whereConditions.push('q.status = ?');
      params.push(status);
    }

    if (date) {
      whereConditions.push('q.queue_date = ?');
      params.push(date);
    } else {
      whereConditions.push('q.queue_date = CURDATE()');
    }

    const whereClause = 'WHERE ' + whereConditions.join(' AND ');

    const [countResult] = await pool.query(`
      SELECT COUNT(*) as total FROM queues q ${whereClause}
    `, params);

    const total = countResult[0].total;
    const offset = (page - 1) * limit;

    params.push(parseInt(limit), offset);

    const [queues] = await pool.query(`
      SELECT
        q.*,
        s.name as service_name,
        u.nickname as customer_name,
        u.phone as customer_phone,
        u.avatar_url as customer_avatar,
        e.name as employee_name,
        r.name as room_name
      FROM queues q
      LEFT JOIN services s ON q.service_id = s.id
      LEFT JOIN users u ON q.customer_id = u.id
      LEFT JOIN employees e ON q.employee_id = e.id
      LEFT JOIN rooms r ON q.room_id = r.id
      ${whereClause}
      ORDER BY q.queue_number ASC
      LIMIT ? OFFSET ?
    `, params);

    res.json({
      success: true,
      data: {
        queues,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error('获取排队列表错误:', error);
    res.status(500).json({ success: false, message: '获取排队列表失败' });
  }
};

// 叫号
exports.callQueue = async (req, res) => {
  try {
    const { id } = req.params;
    const { employee_id, room_id } = req.body;

    const [result] = await pool.query(`
      UPDATE queues
      SET status = 'called',
          employee_id = ?,
          room_id = ?,
          called_at = NOW()
      WHERE id = ? AND status = 'waiting'
    `, [employee_id, room_id, id]);

    if (result.affectedRows === 0) {
      return res.status(400).json({ success: false, message: '无法叫号' });
    }

    // TODO: 发送通知给客户

    res.json({
      success: true,
      message: '叫号成功'
    });
  } catch (error) {
    console.error('叫号错误:', error);
    res.status(500).json({ success: false, message: '叫号失败' });
  }
};

// 开始服务
exports.startQueueService = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await pool.query(`
      UPDATE queues
      SET status = 'serving',
          serving_at = NOW()
      WHERE id = ? AND status = 'called'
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
exports.completeQueue = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { id } = req.params;

    // 获取排队信息
    const [queues] = await connection.query(
      'SELECT * FROM queues WHERE id = ?',
      [id]
    );

    if (queues.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: '排队记录不存在' });
    }

    const queue = queues[0];

    // 计算等待时间
    const servingAt = new Date(queue.serving_at || queue.called_at || queue.created_at);
    const waitTime = Math.floor((servingAt - new Date(queue.created_at)) / 60000);

    // 更新排队状态
    await connection.query(`
      UPDATE queues
      SET status = 'completed',
          completed_at = NOW(),
          wait_time = ?
      WHERE id = ? AND status = 'serving'
    `, [waitTime, id]);

    // 更新员工服务次数
    if (queue.employee_id) {
      await connection.query(
        'UPDATE employees SET service_count = service_count + 1 WHERE id = ?',
        [queue.employee_id]
      );
    }

    await connection.commit();

    res.json({
      success: true,
      message: '服务已完成'
    });
  } catch (error) {
    await connection.rollback();
    console.error('完成服务错误:', error);
    res.status(500).json({ success: false, message: '完成服务失败' });
  } finally {
    connection.release();
  }
};

// 取消排队
exports.cancelQueue = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await pool.query(`
      UPDATE queues
      SET status = 'cancelled'
      WHERE id = ? AND status IN ('waiting', 'called')
    `, [id]);

    if (result.affectedRows === 0) {
      return res.status(400).json({ success: false, message: '无法取消排队' });
    }

    res.json({
      success: true,
      message: '已取消排队'
    });
  } catch (error) {
    console.error('取消排队错误:', error);
    res.status(500).json({ success: false, message: '取消排队失败' });
  }
};

// 获取当前排队统计
exports.getQueueStats = async (req, res) => {
  try {
    const { tenant_id } = req.query;
    const today = new Date().toISOString().split('T')[0];

    const [stats] = await pool.query(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'waiting' THEN 1 ELSE 0 END) as waiting,
        SUM(CASE WHEN status = 'called' THEN 1 ELSE 0 END) as called,
        SUM(CASE WHEN status = 'serving' THEN 1 ELSE 0 END) as serving,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
        AVG(CASE WHEN wait_time > 0 THEN wait_time ELSE NULL END) as avg_wait_time
      FROM queues
      WHERE tenant_id = ? AND queue_date = ?
    `, [tenant_id, today]);

    res.json({
      success: true,
      data: stats[0]
    });
  } catch (error) {
    console.error('获取排队统计错误:', error);
    res.status(500).json({ success: false, message: '获取排队统计失败' });
  }
};
