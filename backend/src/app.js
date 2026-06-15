const express = require('express');
const cors = require('cors');
const apiKeyRouter = require('./routes/apiKey.routes');
const protectedRouter = require('./routes/protected.routes');
const tenantRepository = require('./repositories/tenant.repository');
const errorHandler = require('./middleware/error.middleware');

const app = express();

// Standard middlewares
app.use(cors());
app.use(express.json());

// Health Check
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Helper route to let frontend load tenants
app.get('/api/tenants', async (req, res, next) => {
  try {
    const tenants = await tenantRepository.findAll();
    res.json(tenants);
  } catch (err) {
    next(err);
  }
});

// Gateway & Management Routers
app.use('/api', apiKeyRouter);
app.use('/api', protectedRouter);

// Global Exception Interceptor
app.use(errorHandler);

module.exports = app;
