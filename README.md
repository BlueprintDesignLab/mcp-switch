# MCP Switch (OAuth Supported!)

A lightweight MCP router that connects AI tools (Claude Desktop, Cursor, VS Code) to other MCP servers. It handles OAuth locally and forwards requests to downstream MCPs. It does NOT implement API-specific MCP tool wrappers itself.

> Scope clarification: This project’s responsibility is routing and auth. If you need API-specific tools (e.g., Gmail, Calendar, GitHub issues), run those as separate MCP servers and point mcp-switch at them. Avoid adding direct API wrappers here to prevent duplication and scope creep.

## 🚀 Quick Start

```bash
# 1. Clone and install
git clone https://github.com/BlueprintDesignLab/mcp-switch
cd mcp-switch
npm install

# 2. Authenticate with providers (opens browser)
npm run auth:google
npm run auth:github
npm run auth:slack

# 3. Start the gateway
npm start
# Server running on http://localhost:8042

# 4. Configure your AI client (see below)
```

**That's it!** No OAuth app creation, no credential downloads, no complex configuration.

## 📋 What This Does

- **Single Gateway**: Route requests from clients to one or more downstream MCP servers
- **OAuth Automation**: Handles token refresh, PKCE flows, provider quirks (for MCPs that require OAuth)
- **Local & Private**: All tokens stored encrypted on your machine
- **Multi-Client**: Multiple AI clients share the same server instance
- **Out of scope**: Implementing API-specific MCP tools; build or reuse dedicated MCP servers for that purpose

```
Claude Desktop ──┐
                 ├── HTTP ──▶ MCP Switch (this repo) ──▶ Downstream MCP servers
VS Code      ────┤                 (localhost:8042)       (e.g., Gmail MCP, GitHub MCP)
                 │
Cursor       ────┘
```

## 📦 Dependencies

### Core Dependencies
```json
{
  "@modelcontextprotocol/sdk": "^1.0.0",
  "express": "^4.18.0",
  "googleapis": "^131.0.0",
  "@octokit/rest": "^20.0.0",
  "@slack/web-api": "^7.0.0",
  "@notionhq/client": "^2.2.0",
  "open": "^10.0.0"
}
```

### Pre-registered OAuth Apps
- **Google**: Calendar, Gmail, Drive APIs (read-only by default)
- **GitHub**: Repositories, Issues, Profile (public data + authorized private)  
- **Slack**: Channels, Messages, Files (workspace you authorize)
- **Notion**: Databases, Pages (pages you share with the integration)

### System Requirements
- **Node.js 18+** (for ES modules and native fetch)
- **macOS/Linux/Windows** (cross-platform)
- **Port 8042** available (configurable)

## 🔧 Installation

### 1. **Provider Authentication** (if a downstream MCP needs OAuth)

Use the included auth scripts only to obtain local tokens required to reach downstream MCP servers that rely on OAuth. Do not add direct API functionality here.

#### Google
```bash
npm run auth:google
# Opens browser → Sign in → Allow permissions → Done!
```

#### GitHub  
```bash
npm run auth:github  
# Opens browser → Sign in → Allow permissions → Done!
```

> If a provider’s functionality is desired, run or install its dedicated MCP server and configure mcp-switch to route to it.

### 2. **Client Configuration**

#### Claude Desktop
```json
// ~/.config/claude-desktop/config.json
{
  "mcpServers": {
    "oauth-gateway": {
      "url": "http://localhost:8042"
    }
  }
}
```

#### VS Code / Cursor
```json
// settings.json
{
  "mcp.servers": {
    "oauth-gateway": {
      "url": "http://localhost:8042"
    }
  }
}
```

## 🔐 Security Architecture

### Threat Model
- **Asset**: OAuth access/refresh tokens for your connected services
- **Boundary**: Your local machine (trusted environment)
- **Risks**: Token theft via malware, accidental exposure, token replay

### Security Controls

#### 1. **Token Encryption** (AES-256-GCM)
```javascript
// tokens.json is encrypted at rest
{
  "google": {
    "encrypted": "a1b2c3d4...",
    "iv": "random_iv",
    "authTag": "auth_tag"
  }
}
```

#### 2. **PKCE for All OAuth Flows**
```javascript
// RFC 7636 - prevents authorization code interception
const codeChallenge = crypto
  .createHash('sha256')
  .update(randomCodeVerifier)
  .digest('base64url');
```

#### 3. **Minimal Scopes**
```javascript
// Request only necessary permissions
const googleScopes = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/drive.readonly'
  // NO write permissions by default
];
```

#### 4. **Token Auto-Refresh**
```javascript
// Refresh tokens before expiry
if (token.expires_at - Date.now() < 5 * 60 * 1000) {
  await refreshToken();
}
```

### Security Best Practices

#### File Permissions
```bash
chmod 600 tokens.json        # Owner read/write only
chmod 700 config/            # Owner access only
```

#### Environment Variables
```bash
# Never commit secrets to git
echo "tokens.json" >> .gitignore
echo ".env" >> .gitignore
```

## 🚨 Common Issues

### Server Issues
```bash
# Port 8042 already in use
# Fix: Use different port
PORT=8043 npm start

# Server won't start
# Check: Node.js version
node --version  # Should be 18+
```

### OAuth Errors
```bash
# "Browser didn't open"
# Fix: Manual browser navigation
npm run auth:google --manual

# "Token expired"  
# Fix: Re-authenticate with provider
npm run auth:google
```

### MCP Connection Issues
```bash
# Claude can't connect
# Check: Server is running
curl http://localhost:8042/health

# Should return: {"status": "ok"}
```

## 🔍 How It Works

### Architecture
```
MCP Client ──HTTP/SSE──▶ MCP Switch (router) ──HTTP/SSE──▶ Downstream MCP servers
(Claude/Cursor/VS Code)      (Express)                 (e.g., Gmail MCP, GitHub MCP)
```

### Request Flow
1. **MCP Client** calls tool via HTTP POST to `/message`
2. **Gateway** validates request and checks tokens  
3. **OAuth Logic** refreshes expired tokens automatically
4. **Provider API** called with valid Bearer token
5. **Response** streamed back via Server-Sent Events

### Token Flow
1. **Initial Auth**: User runs `npm run auth:google` → browser OAuth flow
2. **Token Storage**: Access/refresh tokens encrypted locally
3. **Auto-Refresh**: Tokens refreshed automatically before expiry
4. **Shared Instance**: All MCP clients use same server and tokens

## 📚 Development

### Project Structure
```
src/
├── server.js           # Express server + MCP SSE transport
├── providers/
│   ├── google.js       # Google OAuth + API integration
│   ├── github.js       # GitHub OAuth + API integration  
│   └── base.js         # Shared provider interface
├── oauth/
│   ├── manager.js      # OAuth flow orchestration
│   ├── storage.js      # Encrypted token storage
│   └── pkce.js         # PKCE implementation
└── tools/
    └── registry.js     # MCP tool registration
```

### Development Commands
```bash
npm start               # Start server (production)
npm run dev             # Start with hot reload
npm run test            # Run test suite
```

### Adding New Destinations
- Add routing targets for downstream MCP servers; do not add direct API wrappers.
- Expose configuration to map tool namespaces to external MCP endpoints.
- Keep OAuth handling limited to what’s required to reach those MCPs.

## 📜 License

MIT License - see [LICENSE](LICENSE) for details.

## 🤝 Contributing

1. Fork the repository
2. Create feature branch: `git checkout -b feature/new-provider`
3. Add tests: `npm run test`
4. Submit pull request

## ⚠️ Disclaimer

This is a development tool for personal use. Review the code before using with sensitive data. Each OAuth provider has its own terms of service that you must follow.