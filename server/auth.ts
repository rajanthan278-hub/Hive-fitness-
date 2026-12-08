import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../src/types/gym.ts';
import { db } from './db.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : EPHEMERAL_FALLBACK_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

export interface SessionPayload {
  id: number;
  code: string;
  role: UserRole;
  exp: number;
}

export function signToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24, // 24 hours
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.id !== 'number' || !parsed.role || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedPrincipal {
  id: number;
  code: string;
  clientId?: string;
  name: string;
  email: string;
  role: UserRole;
  canTrainerDuties: boolean;
  roleTitle: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedPrincipal;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }

  if (payload.role === 'ADMIN') {
    const admin = db.prepare('SELECT id, admin_code, name, email, is_active FROM admin_accounts WHERE id = ?').get(payload.id) as
      | { id: number; admin_code: string; name: string; email: string; is_active: number }
      | undefined;
    if (!admin || !admin.is_active) {
      res.status(403).json({ error: 'Admin account unavailable' });
      return;
    }
    req.authUser = {
      id: admin.id,
      code: admin.admin_code,
      name: admin.name,
      email: admin.email,
      role: 'ADMIN',
      canTrainerDuties: true,
      roleTitle: 'Administrator',
    };
    next();
    return;
  }

  if (payload.role === 'STAFF') {
    const staff = db.prepare('SELECT id, staff_code, name, email, role_title, can_trainer_duties, is_active FROM staff_accounts WHERE id = ?').get(payload.id) as
      | { id: number; staff_code: string; name: string; email: string; role_title: string; can_trainer_duties: number; is_active: number }
      | undefined;
    if (!staff || !staff.is_active) {
      res.status(403).json({ error: 'Staff account is inactive or unavailable' });
      return;
    }
    req.authUser = {
      id: staff.id,
      code: staff.staff_code,
      name: staff.name,
      email: staff.email,
      role: 'STAFF',
      canTrainerDuties: Boolean(staff.can_trainer_duties),
      roleTitle: staff.role_title,
    };
    next();
    return;
  }

  if (payload.role === 'MEMBER') {
    const member = db
      .prepare('SELECT id, member_code, client_id, full_name, email, account_status FROM member_accounts WHERE id = ?')
      .get(payload.id) as
      | { id: number; member_code: string; client_id: string | null; full_name: string; email: string; account_status: string }
      | undefined;
    if (!member || member.account_status !== 'ACTIVE') {
      res.status(403).json({ error: 'Member account is suspended or unavailable' });
      return;
    }
    req.authUser = {
      id: member.id,
      code: member.member_code,
      clientId: member.client_id || undefined,
      name: member.full_name,
      email: member.email,
      role: 'MEMBER',
      canTrainerDuties: false,
      roleTitle: 'Member',
    };
    next();
    return;
  }

  res.status(403).json({ error: 'Invalid role' });
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Access denied for your role' });
      return;
    }
    next();
  };
}

export function requireTrainerAuthorizedStaff(req: Request, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'STAFF' || !req.authUser.canTrainerDuties) {
    res.status(403).json({ error: 'Trainer authorization required for this Staff action' });
    return;
  }
  next();
}
