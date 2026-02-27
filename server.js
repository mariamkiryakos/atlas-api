import express from 'express';

const ISSUER_URL = process.env.ISSUER_URL; // AIC iss
const AUDIENCE = process.env.AUDIENCE;     // AtlasAPI
const PORT = process.env.PORT || 3000;
const APP_NAME = process.env.APP_NAME || 'Atlas API';

// --- Minimal JWT parsing (no crypto verification) ---

function parseJwt(token) {
  const parts = token.split('.');
  if (parts.length < 2) {
    throw new Error('Invalid JWT');
  }
  const payloadB64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const padded = payloadB64 + '==='.slice((payloadB64.length + 3) % 4);
  const json = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(json);
}

function extractScopes(payload) {
  const raw = payload.scope || payload.scp || '';
  if (Array.isArray(raw)) return raw;
  return String(raw)
    .split(' ')
    .map((s) => s.trim())
    .filter(Boolean);
}

// --- Auth middleware: decode JWT, check iss/aud, attach scopes ---

async function authMiddleware(req, res, next) {
  try {
    const auth = req.headers.authorization || '';
    const [, token] = auth.split(' ');

    if (!token) {
      return res.status(401).json({
        error: 'invalid_request',
        error_description: 'Missing Authorization: Bearer <token> header'
      });
    }

    const payload = parseJwt(token);

    if (ISSUER_URL && payload.iss !== ISSUER_URL) {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Issuer mismatch'
      });
    }

    if (AUDIENCE && payload.aud && payload.aud !== AUDIENCE) {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Audience mismatch'
      });
    }

    const scopes = extractScopes(payload);

    req.token = payload;
    req.scopes = scopes;

    return next();
  } catch (err) {
    console.error(`[${APP_NAME}] Token processing failed:`, err.message);
    return res.status(401).json({
      error: 'invalid_token',
      error_description: 'Token verification failed'
    });
  }
}

function requireAnyScope(requiredScopes) {
  return (req, res, next) => {
    const tokenScopes = req.scopes || [];
    const hasScope = requiredScopes.some((s) => tokenScopes.includes(s));

    if (!hasScope) {
      return res.status(403).json({
        error: 'insufficient_scope',
        error_description: `Requires one of: ${requiredScopes.join(', ')}`,
        required_scopes: requiredScopes,
        granted_scopes: tokenScopes
      });
    }

    return next();
  };
}

const app = express();

// Health/info
app.get('/', (req, res) => {
  res.json({
    app: APP_NAME,
    status: 'ok',
    issuer: ISSUER_URL || null,
    audience: AUDIENCE || null
  });
});

// GET /atlas/me – shows client + scopes from token
app.get('/atlas/me', authMiddleware, (req, res) => {
  const token = req.token || {};
  const scopes = req.scopes || [];

  const clientId =
    token.client_id ||
    token.clientId ||
    token.azp ||
    'unknown-client';

  const subjectType = token.sub_type || 'agent';

  res.json({
    client_id: clientId,
    scopes,
    subject_type: subjectType
  });
});

// GET /timesheets – requires timesheet.read or timesheet.write
app.get(
  '/timesheets',
  authMiddleware,
  requireAnyScope(['timesheet.read', 'timesheet.write']),
  (req, res) => {
    res.json({
      app: APP_NAME,
      owner_client_id: req.token.client_id || req.token.azp || 'unknown-client',
      timesheets: [
        {
          id: 'ts-001',
          period: '2026-02-16 to 2026-02-22',
          total_hours: 40,
          entries: [
            { date: '2026-02-16', project: 'Atlas', hours: 8 },
            { date: '2026-02-17', project: 'Atlas', hours: 8 },
            { date: '2026-02-18', project: 'Atlas', hours: 8 },
            { date: '2026-02-19', project: 'Atlas', hours: 8 },
            { date: '2026-02-20', project: 'Atlas', hours: 8 }
          ]
        }
      ]
    });
  }
);

app.listen(PORT, () => {
  console.log(`[${APP_NAME}] listening on port ${PORT}`);
});