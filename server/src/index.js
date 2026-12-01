require('dotenv').config();
const { createApp } = require('./app');
const { pool } = require('./db');

const PORT = process.env.PORT || 4000;

const app = createApp(pool);
app.listen(PORT, () => {
  console.log(`Sweety API listening on http://localhost:${PORT}`);
});
