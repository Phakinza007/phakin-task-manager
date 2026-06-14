const router = require('express').Router();
const auth = require('../middleware/auth');
const db = require('../database');

router.get('/', auth, (req, res) => {
  const rows = db.prepare(`
    SELECT p.*, COUNT(t.id) as task_count,
      SUM(CASE WHEN t.status='done' THEN 1 ELSE 0 END) as done_count
    FROM projects p LEFT JOIN tasks t ON t.project_id = p.id
    WHERE p.owner_id = ? GROUP BY p.id ORDER BY p.created_at DESC
  `).all(req.user.id);
  res.json(rows);
});

router.get('/:id', auth, (req, res) => {
  const project = db.prepare('SELECT * FROM projects WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });

  const tasks = db.prepare(`
    SELECT t.*, GROUP_CONCAT(tg.name) as tags
    FROM tasks t LEFT JOIN task_tags tt ON tt.task_id = t.id
    LEFT JOIN tags tg ON tg.id = tt.tag_id
    WHERE t.project_id = ? GROUP BY t.id ORDER BY t.position, t.created_at
  `).all(req.params.id);

  res.json({ ...project, tasks });
});

router.post('/', auth, (req, res) => {
  const { name, description, color } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });
  const r = db.prepare('INSERT INTO projects (owner_id, name, description, color) VALUES (?, ?, ?, ?)').run(req.user.id, name, description || null, color || '#38bdf8');
  res.status(201).json({ id: r.lastInsertRowid, message: 'Project created' });
});

router.patch('/:id', auth, (req, res) => {
  const { name, description, color } = req.body;
  const project = db.prepare('SELECT id FROM projects WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  if (name) db.prepare('UPDATE projects SET name = ? WHERE id = ?').run(name, req.params.id);
  if (description !== undefined) db.prepare('UPDATE projects SET description = ? WHERE id = ?').run(description, req.params.id);
  if (color) db.prepare('UPDATE projects SET color = ? WHERE id = ?').run(color, req.params.id);
  res.json({ message: 'Project updated' });
});

router.delete('/:id', auth, (req, res) => {
  const r = db.prepare('DELETE FROM projects WHERE id = ? AND owner_id = ?').run(req.params.id, req.user.id);
  if (!r.changes) return res.status(404).json({ error: 'Project not found' });
  res.json({ message: 'Project deleted' });
});

module.exports = router;
