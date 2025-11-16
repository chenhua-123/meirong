const pool = require('../config/database');

// 创建服务
exports.createService = async (req, res) => {
  try {
    const {
      tenant_id,
      name,
      category,
      description,
      price,
      duration,
      image_urls
    } = req.body;

    const [result] = await pool.query(`
      INSERT INTO services (tenant_id, name, category, description, price, duration, image_urls, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
    `, [
      tenant_id,
      name,
      category,
      description,
      price,
      duration,
      image_urls ? JSON.stringify(image_urls) : null
    ]);

    res.json({
      success: true,
      message: '服务创建成功',
      data: {
        service_id: result.insertId
      }
    });
  } catch (error) {
    console.error('创建服务错误:', error);
    res.status(500).json({ success: false, message: '创建服务失败' });
  }
};

// 获取服务列表
exports.getServices = async (req, res) => {
  try {
    const { tenant_id, category, status = 'active', page = 1, limit = 20 } = req.query;

    let whereConditions = ['tenant_id = ?'];
    let params = [tenant_id];

    if (category) {
      whereConditions.push('category = ?');
      params.push(category);
    }

    if (status) {
      whereConditions.push('status = ?');
      params.push(status);
    }

    const whereClause = 'WHERE ' + whereConditions.join(' AND ');

    const [countResult] = await pool.query(`
      SELECT COUNT(*) as total FROM services ${whereClause}
    `, params);

    const total = countResult[0].total;
    const offset = (page - 1) * limit;

    params.push(parseInt(limit), offset);

    const [services] = await pool.query(`
      SELECT * FROM services
      ${whereClause}
      ORDER BY sort_order ASC, created_at DESC
      LIMIT ? OFFSET ?
    `, params);

    res.json({
      success: true,
      data: {
        services,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    console.error('获取服务列表错误:', error);
    res.status(500).json({ success: false, message: '获取服务列表失败' });
  }
};

// 获取服务详情
exports.getServiceDetail = async (req, res) => {
  try {
    const { id } = req.params;

    const [services] = await pool.query(
      'SELECT * FROM services WHERE id = ?',
      [id]
    );

    if (services.length === 0) {
      return res.status(404).json({ success: false, message: '服务不存在' });
    }

    res.json({
      success: true,
      data: services[0]
    });
  } catch (error) {
    console.error('获取服务详情错误:', error);
    res.status(500).json({ success: false, message: '获取服务详情失败' });
  }
};

// 更新服务
exports.updateService = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      category,
      description,
      price,
      duration,
      image_urls,
      status,
      sort_order
    } = req.body;

    const [result] = await pool.query(`
      UPDATE services
      SET name = COALESCE(?, name),
          category = COALESCE(?, category),
          description = COALESCE(?, description),
          price = COALESCE(?, price),
          duration = COALESCE(?, duration),
          image_urls = COALESCE(?, image_urls),
          status = COALESCE(?, status),
          sort_order = COALESCE(?, sort_order)
      WHERE id = ?
    `, [
      name,
      category,
      description,
      price,
      duration,
      image_urls ? JSON.stringify(image_urls) : null,
      status,
      sort_order,
      id
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: '服务不存在' });
    }

    res.json({
      success: true,
      message: '更新成功'
    });
  } catch (error) {
    console.error('更新服务错误:', error);
    res.status(500).json({ success: false, message: '更新服务失败' });
  }
};

// 删除服务
exports.deleteService = async (req, res) => {
  try {
    const { id } = req.params;

    // 检查是否有关联的预约
    const [appointments] = await pool.query(`
      SELECT COUNT(*) as count
      FROM appointments
      WHERE service_id = ? AND status NOT IN ('cancelled', 'completed')
    `, [id]);

    if (appointments[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: '该服务有未完成的预约，无法删除'
      });
    }

    // 软删除
    await pool.query(
      'UPDATE services SET status = "inactive" WHERE id = ?',
      [id]
    );

    res.json({
      success: true,
      message: '删除成功'
    });
  } catch (error) {
    console.error('删除服务错误:', error);
    res.status(500).json({ success: false, message: '删除服务失败' });
  }
};

// 获取服务分类
exports.getCategories = async (req, res) => {
  try {
    const { tenant_id } = req.query;

    const [categories] = await pool.query(`
      SELECT DISTINCT category
      FROM services
      WHERE tenant_id = ? AND status = 'active'
      ORDER BY category
    `, [tenant_id]);

    res.json({
      success: true,
      data: categories.map(c => c.category).filter(Boolean)
    });
  } catch (error) {
    console.error('获取服务分类错误:', error);
    res.status(500).json({ success: false, message: '获取服务分类失败' });
  }
};
