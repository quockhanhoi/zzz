'use strict';
const express = require('express');
const cors    = require('cors');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/note',       require('./routes/note'));
app.use('/api/cap',        require('./routes/cap'));
app.use('/api/voice',      require('./routes/voice'));
app.use('/api/quests',     require('./routes/quests'));
app.use('/api/bh',         require('./routes/bothosting'));
app.use('/api/key',        require('./routes/key'));
app.use('/api/auth',       require('./routes/auth'));

app.get('*', (_req, res) =>
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
);

app.listen(PORT, () => console.log(`✅ NX Platform :${PORT}`));
