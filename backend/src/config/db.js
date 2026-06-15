const { Pool } = require('pg');
const config = require('./env');

const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.name,
});

pool.query('SELECT NOW()', (err, res) => {
  if (err) {
    console.error('PostgreSQL database connection failed:', err.message);
  } else {
    console.log('PostgreSQL connection verified successfully at:', res.rows[0].now);
  }
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};
