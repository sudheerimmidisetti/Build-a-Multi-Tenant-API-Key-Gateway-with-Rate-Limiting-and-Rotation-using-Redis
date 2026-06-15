const app = require('./app');
const config = require('./config/env');

app.listen(config.port, () => {
  console.log(`Multi-Tenant API Gateway starting on port ${config.port} in [${config.nodeEnv}] mode`);
});
