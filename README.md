# Multi-Tenant API Key Gateway with Rate Limiting and Rotation

A production-ready Multi-Tenant API Key Gateway featuring high-performance sliding window rate limiting manually implemented using Redis Sorted Sets, secure key hashing, key rotation with a grace period, and a management console.

---

## Architecture Design

The system is designed with a modular, layered architecture to enforce SOLID principles and high maintainability.

```
┌──────────────────────────────────────────────────────────────────┐
│                      React Frontend Dashboard                    │
└────────────────────────────────┬─────────────────────────────────┘
                                 │ HTTP / API
                                 ▼
┌──────────────────────────────────────────────────────────────────┐
│                      Express.js API Gateway                      │
│                                                                  │
│  ┌──────────────────────┐  ┌──────────────────────────────────┐  │
│  │    Auth Middleware   │  │   Key Management Controllers     │  │
│  └──────────┬───────────┘  └───────────────┬──────────────────┘  │
│             │                              │                     │
│             ▼                              ▼                     │
│  ┌──────────────────────┐  ┌──────────────────────────────────┐  │
│  │  RateLimiter Service │  │          API Key Service         │  │
│  └──────────┬───────────┘  └───────────────┬──────────────────┘  │
└─────────────┼──────────────────────────────┼─────────────────────┘
              │ Redis MULTI                  │ SQL Queries
              ▼                              ▼
┌─────────────────────────┐    ┌───────────────────────────────────┐
│     Redis (Cache)       │    │      PostgreSQL (Database)        │
│                         │    │                                   │
│  Sliding Window Logs    │    │  Tenants, API Keys, Audit Logs   │
└─────────────────────────┘    └───────────────────────────────────┘
```

### 1. Layers
- **Routing Layer**: Receives incoming requests and directs them to the controllers.
- **Middleware Layer**: Enforces cross-cutting concerns.
  - `auth.middleware.js`: Extracts the Bearer token, validates it against PostgreSQL, checks the rate limit in Redis, and hooks into Express `res.on('finish')` to log an audit entry.
  - `error.middleware.js`: Catches exceptions globally, preventing server crashes and ensuring clients receive clean JSON error payloads.
- **Service Layer**: Handles core domain rules (e.g., generating cryptographically secure keys, computing grace periods, interacting with Redis transactions).
- **Repository Layer**: Encapsulates raw SQL query operations, ensuring that the database schema is abstracted away from business logic.

### 2. Manual Redis Sliding Window Log Rate Limiter
To prevent race conditions, the rate limiter uses a Redis `MULTI/EXEC` transaction block:
1. **Sorted Set Key**: `rate_limit:{apiKeyId}`
2. **Member**: A unique string composed of the timestamp and a random hash (`timestamp:random_suffix`), preventing overwrites if requests occur at the same millisecond.
3. **Score**: Current timestamp in milliseconds.
4. **Logic**:
   - `ZREMRANGEBYSCORE key -inf (now - 60000)`: Cleans up all requests older than 1 minute.
   - `ZADD key score member`: Inserts the current request timestamp.
   - `ZCARD key`: Counts total requests in the last 60 seconds.
   - `EXPIRE key 65`: Automatically garbage collects keys after inactivity.
5. **Retry-After Header**: If `ZCARD` returns a count exceeding the key's limit, the transaction returns blocked. The gateway queries `zRangeWithScores(key, 0, 0)` to find the oldest request in the window and calculates exactly how many seconds until a slot opens up, exposing this value in the `Retry-After` header.

### 3. Key Security
Plaintext keys are generated using `crypto.randomBytes(32)` encoded as Base64 URL-safe, prefixed with `sk_live_`. 
- **The gateway never stores plaintext keys in the database.**
- Keys are hashed using `SHA-256` instantly on creation.
- Database searches look up keys by querying the SHA-256 hash.
- Clients are shown the plaintext key **only once** at creation or rotation.

---

## Project Structure

```
Rotation using Redis/
├── docker-compose.yml
├── .env
├── .env.example
├── .gitignore
├── api_tests.http
├── README.md
│
├── db/
│   └── init.sql
│
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── index.js
│       ├── app.js
│       │
│       ├── config/
│       │   ├── env.js
│       │   ├── db.js
│       │   └── redis.js
│       │
│       ├── routes/
│       │   ├── apiKey.routes.js
│       │   └── protected.routes.js
│       │
│       ├── controllers/
│       │   ├── apiKey.controller.js
│       │   └── auditLog.controller.js
│       │
│       ├── services/
│       │   ├── apiKey.service.js
│       │   ├── rateLimiter.service.js
│       │   └── auditLog.service.js
│       │
│       ├── repositories/
│       │   ├── apiKey.repository.js
│       │   ├── auditLog.repository.js
│       │   └── tenant.repository.js
│       │
│       └── middleware/
│           ├── auth.middleware.js
│           └── error.middleware.js
│
└── frontend/
    ├── Dockerfile
    ├── package.json
    ├── vite.config.js
    ├── nginx.conf
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        └── index.css
```

---

## Database Schema

```sql
-- Tenants: Owns API Keys
CREATE TABLE tenants (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- API Keys: Validates incoming Bearer tokens
CREATE TABLE api_keys (
  id SERIAL PRIMARY KEY,
  tenant_id INTEGER REFERENCES tenants(id) ON DELETE CASCADE,
  key_hash VARCHAR(255) UNIQUE NOT NULL,
  key_prefix VARCHAR(10) NOT NULL,
  last_four VARCHAR(4) NOT NULL,
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 100,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Audit Logs: Record of API traffic
CREATE TABLE audit_logs (
  id SERIAL PRIMARY KEY,
  api_key_id INTEGER REFERENCES api_keys(id) ON DELETE CASCADE,
  endpoint VARCHAR(255) NOT NULL,
  status_code INTEGER NOT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## Setup & Deployment

### Quick Start (One Command)
Run the entire stack (PostgreSQL, Redis, Backend, Frontend) with hot-reload and automatic initialization:

```bash
docker compose up --build
```

- **Frontend Console**: [http://localhost](http://localhost)
- **API Server Gateway**: [http://localhost:5000](http://localhost:5000)

---

## API Documentation

### 1. Create API Key
Creates a new cryptographic key for a specific tenant.
- **Route**: `POST /api/tenants/:tenantId/keys`
- **Request Body**:
  ```json
  {
    "rateLimitPerMinute": 100
  }
  ```
- **Response Shape (201 Created)**:
  ```json
  {
    "apiKey": "sk_live_vP3D7L2j_8l_...",
    "keyRecord": {
      "id": 1,
      "lastFour": "abcd",
      "rateLimitPerMinute": 100
    }
  }
  ```

### 2. List Keys
Lists masked keys for a specific tenant.
- **Route**: `GET /api/tenants/:tenantId/keys`
- **Response Shape (200 OK)**:
  ```json
  [
    {
      "id": 1,
      "maskedKey": "sk_live_...abcd",
      "createdAt": "2026-06-14T17:10:00.000Z",
      "isActive": true,
      "expiresAt": null,
      "rateLimitPerMinute": 100
    }
  ]
  ```

### 3. Protected Route
Secured gateway endpoint requiring Bearer Token authentication.
- **Route**: `GET /api/protected`
- **Headers**:
  ```http
  Authorization: Bearer sk_live_...
  ```
- **Response Shape (200 OK)**:
  ```json
  {
    "status": "success",
    "message": "Access granted to protected resources",
    "data": {
      "tenantId": 1,
      "keyPrefix": "sk_live_",
      "lastFour": "abcd",
      "rateLimitPerMinute": 100
    }
  }
  ```

### 4. Revoke Key
Immediately deactivates an API key.
- **Route**: `DELETE /api/keys/:keyId`
- **Response Shape**: `204 No Content`

### 5. Rotate Key
Generates a new active key and flags the old key to expire in exactly 1 minute.
- **Route**: `POST /api/keys/:keyId/rotate`
- **Response Shape (200 OK)**:
  ```json
  {
    "newApiKey": "sk_live_NEW_KEY_VALUE..."
  }
  ```

---

## Manual Verification & Testing

### 1. Using REST Client (`api_tests.http`)
An [api_tests.http](file:///d:/GPP/Rotation%20using%20Redis/api_tests.http) test suite is provided at the workspace root directory. 
If you use the VS Code REST Client extension, you can execute individual requests sequentially to test creation, list, rate limiting, and grace periods.

### 2. Live Testing Console
The React app includes an integrated, interactive **Live Request Testing Console**:
1. Click **Create Key** to generate a new key.
2. Copy the plaintext key displayed in the modal.
3. Navigate to the **Gateway Live Test Console** tab.
4. Select "Input Custom Key", paste your plaintext key, and click **Send Gateway Request**.
5. You can trigger **Rate Limiter (429)** by clicking the button rapidly. The console will display the raw HTTP response, containing the status code, latency, and `Retry-After` header.
6. The request logs and graphs update dynamically in real-time.
