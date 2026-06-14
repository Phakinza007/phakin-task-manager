require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/auth',     require('./routes/auth'));
app.use('/api/projects', require('./routes/projects'));
app.use('/api/tasks',    require('./routes/tasks'));

app.get('/api/health', (_, res) => res.json({ status: 'ok', project: 'Task Manager' }));
app.use((err, req, res, next) => res.status(500).json({ error: 'Internal server error' }));

const PORT = process.env.PORT || 3002;
app.listen(PORT, () => console.log(`Task Manager API running on http://localhost:${PORT}`));
