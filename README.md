# VPN Manager Service

A centralized microservice for managing multiple VPN servers running the `vpn-service` application. This service provides load balancing, health monitoring, and unified API access to multiple VPN servers with comprehensive security features.

## Setup

### Prerequisites

- Node.js 16+
- PostgreSQL 12+
- Multiple VPN servers running `vpn-service`

### Installation

1. Clone the repository:

```bash
git clone <repository-url>
cd vpn-manager-service
```

2. Install dependencies:

```bash
npm install
```

3. Set up environment variables:

```bash
cp env.example .env
# Edit .env with your configuration
```

4. Set up the database:

```bash
# Create PostgreSQL database
createdb vpn_manager

# Run migrations
npm run migrate
```

5. Create admin API key:

```bash
npm run create-admin
```

6. Start the service:

```bash
# Development
npm run dev

# Production
npm start
```

The service will automatically start background stats updates every 5 minutes.

## Architecture

```
b4w-backend ──→ VPN Manager Service ──→ VPN Server 1 (vpn-service)
                    │                    VPN Server 2 (vpn-service)
                    │                    VPN Server 3 (vpn-service)
                    └─── Database (PostgreSQL)
```

## Features

- **Load Balancing**: Automatically distributes new VPN configurations across servers based on current load
- **Health Monitoring**: Monitors the health of all VPN servers
- **Centralized Management**: Single API endpoint for managing all VPN configurations
- **Server Management**: Add, update, and remove VPN servers
- **Statistics**: Track usage and performance across all servers
- **Configuration Sync**: Keep local database in sync with actual server configurations
- **Security**: API key authentication, rate limiting, and IP whitelisting
- **Permission System**: Granular permissions for different operations

## Security Features

### 🔐 Authentication

- **API Key Authentication**: All requests require a valid API key
- **Database Storage**: API keys are hashed and stored securely in the database
- **Environment Fallback**: Backward compatibility with environment-based API keys
- **Permission-Based Access**: Granular permissions for different operations

### 🛡️ Authorization

- **Role-Based Permissions**: Different permission levels for different operations
- **Resource-Level Access**: Control access to specific resources and operations
- **Admin Access**: Special admin permissions for managing API keys

### 📊 Rate Limiting

- **Per-API-Key Limits**: Rate limiting applied per API key
- **Configurable Limits**: Different limits for different endpoint groups
- **Request Tracking**: Monitor and log API usage

### 🌐 Network Security

- **IP Whitelisting**: Optional IP address restrictions
- **CORS Configuration**: Configurable cross-origin resource sharing
- **Helmet Security**: Security headers and protection

## Load Balancing Strategy

The service uses a **least-loaded** strategy:

1. Calculates load percentage for each server (active configs / max clients)
2. Considers available slots (max clients - active configs)
3. Selects the server with the lowest load percentage and most available slots
4. Excludes unhealthy servers from load balancing

## Database Schema

### VPN Servers Table

- Server information (name, IP, port, API key)
- Health status and last health check
- Maximum client capacity
- Configuration notes

### Server Stats Table

- Active configuration count
- Traffic usage statistics
- Load percentage calculations
- Available slots

### Config Assignments Table

- Maps VPN configurations to servers
- Tracks configuration status and metadata
- Maintains traffic usage information

### API Keys Table

- Hashed API keys for authentication
- Permission assignments
- Usage tracking and expiration
- Key management metadata

## API Endpoints

### Authentication Required

All endpoints require authentication via `x-api-key` header.

### Server Management

- `POST /api/v1/servers` - Add new VPN server (requires `servers:write`)
- `GET /api/v1/servers` - List all servers with stats (requires `servers:read`)
- `GET /api/v1/servers/:id` - Get server details (requires `servers:read`)
- `PUT /api/v1/servers/:id` - Update server (requires `servers:write`)
- `DELETE /api/v1/servers/:id` - Remove server (requires `servers:delete`)
- `GET /api/v1/servers/:id/health` - Health check (requires `servers:read`)
- `GET /api/v1/servers/:id/stats` - Get server stats (requires `servers:read`)
- `POST /api/v1/servers/stats/update` - Update all server stats (requires `servers:read`)
- `POST /api/v1/servers/sync` - Sync config assignments (requires `servers:read`)

### Configuration Management

- `POST /api/v1/configs` - Create new config (requires `configs:write`)
- `GET /api/v1/configs` - List all configurations (requires `configs:read`)
- `GET /api/v1/users/:user_id/configs` - Get user configurations (requires `configs:read`)
- `GET /api/v1/configs/:config_id` - Get config details (requires `configs:read`)
- `PATCH /api/v1/configs/:config_id/traffic-limit` - Update traffic limit (requires `configs:write`)
- `DELETE /api/v1/configs/:config_id` - Revoke configuration (requires `configs:delete`)
- `GET /api/v1/configs/:config_id/download` - Download config file (requires `configs:read`)
- `GET /api/v1/stats` - Get system overview stats (requires `stats:read`)

### API Key Management (Admin Only)

- `POST /api/v1/api-keys` - Create new API key (requires `admin:keys`)
- `GET /api/v1/api-keys` - List all API keys (requires `admin:keys`)
- `GET /api/v1/api-keys/:key_id` - Get API key details (requires `admin:keys`)
- `PATCH /api/v1/api-keys/:key_id/deactivate` - Deactivate API key (requires `admin:keys`)
- `PATCH /api/v1/api-keys/:key_id/activate` - Activate API key (requires `admin:keys`)
- `PATCH /api/v1/api-keys/:key_id/permissions` - Update permissions (requires `admin:keys`)
- `DELETE /api/v1/api-keys/:key_id` - Delete API key (requires `admin:keys`)
- `GET /api/v1/permissions` - Get available permissions (requires `admin:keys`)

### Environment Variables

| Variable              | Description               | Default           |
| --------------------- | ------------------------- | ----------------- |
| `HOST`                | Server host               | `0.0.0.0`         |
| `PORT`                | Server port               | `3001`            |
| `NODE_ENV`            | Environment               | `development`     |
| `DB_HOST`             | Database host             | `localhost`       |
| `DB_PORT`             | Database port             | `5432`            |
| `DB_NAME`             | Database name             | `vpn_manager_dev` |
| `DB_USER`             | Database user             | `postgres`        |
| `DB_PASSWORD`         | Database password         | `password`        |
| `API_PREFIX`          | API prefix                | `/api/v1`         |
| `RATE_LIMIT_MAX`      | Rate limit max requests   | `100`             |
| `RATE_LIMIT_WINDOW`   | Rate limit window (ms)    | `900000`          |
| `B4W_BACKEND_API_KEY` | Legacy API key (optional) | -                 |

## Security Setup

### 1. Create Admin API Key

```bash
npm run create-admin
```

This creates an admin API key with full permissions. Store this key securely!

### 2. Create Application API Key

Use the admin key to create a dedicated API key for your `b4w-backend`:

```bash
curl -X POST http://localhost:3001/api/v1/api-keys \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_ADMIN_API_KEY" \
  -d '{
    "name": "b4w-backend",
    "permissions": ["configs:read", "configs:write", "configs:delete", "servers:read", "stats:read"],
    "description": "API key for b4w-backend application"
  }'
```

### 3. Configure IP Whitelist (Optional)

Add your `b4w-backend` server IP to the whitelist in `.env`:

```env
ALLOWED_IPS=127.0.0.1,192.168.1.100
```

## Usage Examples

### Adding a VPN Server

```bash
curl -X POST http://localhost:3001/api/v1/servers \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{
    "name": "VPN Server 1",
    "ip_address": "192.168.1.100",
    "port": 3000,
    "api_key": "your-vpn-server-api-key",
    "max_clients": 250
  }'
```

### Creating a VPN Configuration

```bash
curl -X POST http://localhost:3001/api/v1/configs \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{
    "user_id": "user123",
    "traffic_limit_gb": 10,
    "config_name": "User VPN Config"
  }'
```

### Getting System Stats

```bash
curl -H "x-api-key: YOUR_API_KEY" http://localhost:3001/api/v1/stats
```

## Integration with b4w-backend

To integrate with your existing `b4w-backend`, replace direct VPN server calls with calls to this VPN Manager Service:

### Before (Direct to VPN Server)

```javascript
// Direct call to VPN server
const response = await axios.post(
  "http://vpn-server:3000/api/v1/configs",
  configData
);
```

### After (Through VPN Manager)

```javascript
// Call through VPN Manager Service
const response = await axios.post(
  "http://vpn-manager:3001/api/v1/configs",
  configData,
  {
    headers: {
      "x-api-key": "YOUR_VPN_MANAGER_API_KEY",
      "Content-Type": "application/json",
    },
  }
);
```

## Permission System

### Available Permissions

- `configs:read` - Read VPN configurations
- `configs:write` - Create and update VPN configurations
- `configs:delete` - Revoke VPN configurations
- `servers:read` - Read server information and stats
- `servers:write` - Create and update servers
- `servers:delete` - Delete servers
- `stats:read` - Read system statistics
- `admin:keys` - Manage API keys (admin only)
- `*` - All permissions (wildcard)

### Permission Examples

**Read-only access:**

```json
["configs:read", "servers:read", "stats:read"]
```

**Configuration management:**

```json
[
  "configs:read",
  "configs:write",
  "configs:delete",
  "servers:read",
  "stats:read"
]
```

**Full access (admin):**

```json
["*"]
```

## Health Monitoring

The service automatically:

- Performs health checks on all servers
- Updates server health status
- Excludes unhealthy servers from load balancing
- Logs health check results

## Load Balancing Logic

1. **Server Selection**: Finds servers with `is_active = true` and `health_status = 'healthy'`
2. **Load Calculation**: `load_percentage = (active_configs / max_clients) * 100`
3. **Slot Availability**: `available_slots = max_clients - active_configs`
4. **Selection**: Orders by lowest load percentage, then highest available slots
5. **Fallback**: Returns error if no suitable servers found

## Rate Limiting

The service implements multiple levels of rate limiting:

- **Global Rate Limiting**: Applied to all requests
- **Per-API-Key Rate Limiting**: Different limits per API key
- **Endpoint-Specific Limits**: Different limits for different endpoint groups

### Default Limits

- **API Key Management**: 50 requests per 15 minutes
- **Server Management**: 100 requests per 15 minutes
- **Configuration Management**: 200 requests per 15 minutes

## Limitations

- Maximum ~253 clients per server (based on IP range 10.8.1.2-254)
- Requires all VPN servers to run compatible `vpn-service` versions
- Health checks may temporarily exclude servers during network issues

## Development

### Running Tests

```bash
npm test
```

### Database Migrations

```bash
# Create new migration
npx knex migrate:make migration_name

# Run migrations
npm run migrate

# Rollback migrations
npm run migrate:rollback
```

### Logging

The service uses Pino for logging with different levels:

- `error`: Errors and exceptions
- `warn`: Warning messages
- `info`: General information
- `debug`: Debug information (development only)

## Production Deployment

1. Set `NODE_ENV=production`
2. Configure proper database credentials
3. Set up reverse proxy (nginx) if needed
4. Configure SSL/TLS certificates
5. Set up monitoring and alerting
6. Configure backup strategy for database
7. Set up proper API key management
8. Configure IP whitelisting if needed

## Security Best Practices

1. **Use HTTPS**: Always use HTTPS in production
2. **Rotate API Keys**: Regularly rotate API keys
3. **Monitor Usage**: Monitor API usage for suspicious activity
4. **IP Whitelisting**: Use IP whitelisting in production
5. **Database Security**: Secure your PostgreSQL database
6. **Environment Variables**: Never commit API keys to version control
7. **Regular Updates**: Keep dependencies updated
8. **Log Monitoring**: Monitor logs for security events

## Troubleshooting

### Common Issues

1. **Database Connection**: Check database credentials and network connectivity
2. **VPN Server Unreachable**: Verify server IP, port, and API key
3. **Load Balancing Fails**: Check server health status and available slots
4. **Configuration Sync Issues**: Run manual sync via API endpoint
5. **Authentication Errors**: Verify API key and permissions
6. **Rate Limit Exceeded**: Check rate limiting configuration

### Logs

Check application logs for detailed error information:

```bash
tail -f logs/app.log
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## License

MIT License
