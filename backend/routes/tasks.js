const router = require('express').Router();
const auth = require('../middleware/auth');
const db = require('../database');

// GET /tasks?project_id=&status=&priority=
router.get('/', auth, (req, res) => {
  const { project_id, status, priority } = req.query;
  let where = 'WHERE p.owner_id = ?';
  const params = [req.user.id];
  if (project_id) { where += ' AND t.project_id = ?'; params.push(project_id); }
  if (status)     { where += ' AND t.status = ?';     params.push(status); }
  if (priority)   { where += ' AND t.priority = ?';   params.push(priority); }

  const tasks = db.prepare(`
    SELECT t.*, p.name as project_name, p.color as project_color,
      GROUP_CONCAT(tg.name) as tags
    FROM tasks t
    JOIN projects p ON p.id = t.project_id
    LEFT JOIN task_tags tt ON tt.task_id = t.id
    LEFT JOIN tags tg ON tg.id = tt.tag_id
    ${where} GROUP BY t.id ORDER BY t.position, t.due_date
  `).all(...params);
  res.json(tasks);
});

// POST /tasks
router.post('/', auth, (req, res) => {
  const { project_id, title, description, status, priority, due_date } = req.body;
  if (!project_id || !title) return res.status(400).json({ error: 'project_id and title are required' });

  const project = db.prepare('SELECT id FROM projects WHERE id = ? AND owner_id = ?').get(project_id, req.user.id);
  if (!project) return res.status(403).json({ error: 'Project not found or access denied' });

  const maxPos = db.prepare('SELECT MAX(position) as m FROM tasks WHERE project_id = ?').get(project_id);
  const position = (maxPos.m ?? -1) + 1;

  const r = db.prepare(`
    INSERT INTO tasks (project_id, title, description, status, priority, due_date, position)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(project_id, title, description || null, status || 'todo', priority || 'medium', due_date || null, position);
  res.status(201).json({ id: r.lastInsertRowid, message: 'Task created' });
});

// PATCH /tasks/:id
router.patch('/:id', auth, (req, res) => {
  const { title, description, status, priority, due_date, position } = req.body;
  const task = db.prepare(`
    SELECT t.id FROM tasks t JOIN projects p ON p.id = t.project_id
    WHERE t.id = ? AND p.owner_id = ?
  `).get(req.params.id, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const fields = { title, description, status, priority, due_date, position };
  const updates = Object.entries(fields).filter(([, v]) => v !== undefined);
  if (!updates.length) return res.status(400).json({ error: 'No fields to update' });

  const sql = `UPDATE tasks SET ${updates.map(([k]) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`;
  db.prepare(sql).run(...updates.map(([, v]) => v), req.params.id);
  res.json({ message: 'Task updated' });
});

// PATCH /tasks/:id/status — quick status change
router.patch('/:id/status', auth, (req, res) => {
  const { status } = req.body;
  const valid = ['todo', 'in_progress', 'review', 'done'];
  if (!valid.includes(status)) return res.status(400).json({ error: `status must be one of: ${valid.join(', ')}` });

  const task = db.prepare(`
    SELECT t.id FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = ? AND p.owner_id = ?
  `).get(req.params.id, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  db.prepare("UPDATE tasks SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, req.params.id);
  res.json({ message: 'Status updated', status });
});

// DELETE /tasks/:id
router.delete('/:id', auth, (req, res) => {
  const task = db.prepare(`
    SELECT t.id FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = ? AND p.owner_id = ?
  `).get(req.params.id, req.user.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  res.json({ message: 'Task deleted' });
});

// POST /tasks/:id/tags — add tag
router.post('/:id/tags', auth, (req, res) => {
  const { tag_name } = req.body;
  if (!tag_name) return res.status(400).json({ error: 'tag_name is required' });
  let tag = db.prepare('SELECT id FROM tags WHERE name = ?').get(tag_name);
  if (!tag) {
    const r = db.prepare('INSERT INTO tags (name) VALUES (?)').run(tag_name);
    tag = { id: r.lastInsertRowid };
  }
  db.prepare('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)').run(req.params.id, tag.id);
  res.json({ message: 'Tag added' });
});

module.exports = router;
