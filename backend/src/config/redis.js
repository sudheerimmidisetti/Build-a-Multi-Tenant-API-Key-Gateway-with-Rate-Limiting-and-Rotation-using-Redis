const { createClient } = require('redis');
const config = require('./env');

const client = createClient({
  url: config.redis.url,
});

client.on('error', (err) => console.error('Redis Client Error:', err));
client.on('ready', () => console.log('Redis Client connected and ready'));

client.connect().catch((err) => {
  console.error('Failed to establish Redis connection:', err.message);
});

module.exports = client;
