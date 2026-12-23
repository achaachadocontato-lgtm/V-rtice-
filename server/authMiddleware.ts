import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  rawClaims: Record<string, unknown>;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: VerifiedFirebaseToken;
    }
  }
}

let certCache: CertCache | null = null;
let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    cachedProjectId = process.env.FIREBASE_PROJECT_ID.trim();
    return cachedProjectId;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) {
        cachedProjectId = parsed.projectId;
        return cachedProjectId;
      }
    }
  } catch {
    // ignore
  }
  return '';
}

function getAdminEmails(): string[] {
  const configured = process.env.STORE_ADMIN_EMAIL?.trim() || 'achaachadocontato@gmail.com';
  return configured
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

async function fetchGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error('Falha ao obter certificados públicos do Firebase Auth.');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSec = maxAgeMatch ? Math.max(300, Number(maxAgeMatch[1])) : 3600;
  certCache = {
    certs,
    expiresAt: now + ttlSec * 1000,
  };
  return certs;
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseToken> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('FIREBASE_PROJECT_ID não configurado no servidor.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Formato de token inválido.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Record<string, unknown>;

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Algoritmo ou kid de assinatura inválido.');
  }

  const certs = await fetchGoogleCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Chave pública correspondente ao token não encontrada.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!signatureValid) {
    throw new Error('Assinatura criptográfica do token inválida.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp ?? 0);
  const iat = Number(payload.iat ?? 0);
  const aud = String(payload.aud ?? '');
  const iss = String(payload.iss ?? '');
  const sub = String(payload.sub ?? '');

  if (exp <= nowSec) throw new Error('Token expirado.');
  if (iat > nowSec + 300) throw new Error('Token emitido no futuro.');
  if (aud !== projectId) throw new Error('Audience do token inválida.');
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Emissor do token inválido.');
  }
  if (!sub || sub.length > 128) throw new Error('Identificador de usuário inválido.');

  const email = String(payload.email ?? '').trim().toLowerCase();
  const emailVerified = payload.email_verified === true;
  const adminEmails = getAdminEmails();
  const isAdmin = emailVerified && adminEmails.includes(email);

  return {
    uid: sub,
    email,
    emailVerified,
    isAdmin,
    rawClaims: payload,
  };
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.header('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'authentication_required', message: 'Autenticação necessária.' });
    return;
  }
  try {
    req.authUser = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    res.status(401).json({
      error: 'invalid_token',
      message: err instanceof Error ? err.message : 'Sessão inválida.',
    });
  }
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'authentication_required',
      message: 'Autenticação administrativa obrigatória.',
    });
    return;
  }
  try {
    const verified = await verifyFirebaseIdToken(token);
    if (!verified.isAdmin) {
      res.status(403).json({
        error: 'admin_forbidden',
        message: 'Acesso negado: esta rota é exclusiva do administrador autorizado.',
      });
      return;
    }
    req.authUser = verified;
    next();
  } catch (err) {
    res.status(401).json({
      error: 'invalid_token',
      message: err instanceof Error ? err.message : 'Token administrativo inválido.',
    });
  }
}
