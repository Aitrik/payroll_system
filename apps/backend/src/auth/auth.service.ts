import { authenticator } from "otplib";
import QRCode from "qrcode";
import type { RegisterRequest, LoginRequest, AuthSuccessResponse, MfaEnrollResponse } from "@payroll/shared";
import type { Env } from "../config/env.js";
import type { DbClient } from "../common/database/prisma.js";
import { hashPassword, verifyPassword } from "../common/crypto/password.js";
import { encryptField, decryptField, hashToken } from "../common/crypto/field-crypto.js";
import { getFieldEncryptionKeyBuffer } from "../config/env.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  parseDurationToMs,
} from "../common/auth/jwt.js";
import { forgetSession } from "../common/auth/session-check.js";
import { AuthRepository } from "./auth.repository.js";
import { writeAuditLog } from "../common/audit/audit.service.js";
import {
  ConflictError,
  UnauthorizedError,
  ValidationError,
} from "../common/errors/app-error.js";

export class AuthService {
  private readonly repo: AuthRepository;
  private readonly fieldKey: Buffer;

  constructor(
    private readonly db: DbClient,
    private readonly env: Env,
  ) {
    this.repo = new AuthRepository(db);
    this.fieldKey = getFieldEncryptionKeyBuffer(env);
  }

  async register(input: RegisterRequest & { companyLogo?: string | null }, ipAddress?: string): Promise<AuthSuccessResponse> {
    const existing = await this.repo.findUserByEmailGlobal(input.adminEmail);
    if (existing) {
      throw new ConflictError("An account with this email already exists");
    }

    const passwordHash = await hashPassword(input.adminPassword);
    const { company, user } = await this.repo.createCompanyWithAdmin({
      companyName: input.companyName,
      companyLogo: input.companyLogo ?? null,
      timezone: input.timezone,
      adminEmail: input.adminEmail,
      passwordHash,
      firstName: input.adminFirstName,
      lastName: input.adminLastName,
    });

    await writeAuditLog(this.db, {
      companyId: company.id,
      actorId: user.id,
      action: "company.registered",
      entityType: "company",
      entityId: company.id.toString(),
      after: { name: company.name, adminEmail: user.email },
      ipAddress,
    });

    return { user: this.toUserResponse({ ...user, company }) };
  }

  async login(
    input: LoginRequest,
    ipAddress?: string,
  ): Promise<{ response: AuthSuccessResponse; accessToken: string; refreshToken: string }> {
    const user = await this.repo.findUserByEmailGlobal(input.email);
    if (!user) {
      throw new UnauthorizedError("Invalid email or password");
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedError("Account is temporarily locked. Try again later.");
    }

    const validPassword = await verifyPassword(user.passwordHash, input.password);
    if (!validPassword) {
      await this.handleFailedLogin(user);
      throw new UnauthorizedError("Invalid email or password");
    }

    // Checked after the password, so strangers cannot learn an account's status.
    if (user.status === "inactive") {
      throw new UnauthorizedError("Your account is inactive. Contact your administrator.");
    }

    if (user.mfaEnabled) {
      if (!input.totpCode) {
        throw new ValidationError("TOTP code required", { mfaRequired: true });
      }
      const secret = user.mfaSecretEnc ? decryptField(user.mfaSecretEnc, this.fieldKey) : null;
      if (!secret || !authenticator.check(input.totpCode, secret)) {
        throw new UnauthorizedError("Invalid MFA code");
      }
    }

    await this.repo.updateUser(user.companyId, user.id, {
      failedLoginCount: 0,
      lockedUntil: null,
      status: "active",
    });

    const tokens = await this.issueTokens(user.companyId, user.id, user.role);

    await writeAuditLog(this.db, {
      companyId: user.companyId,
      actorId: user.id,
      action: "auth.login",
      entityType: "user",
      entityId: user.id.toString(),
      ipAddress,
    });

    return {
      response: { user: this.toUserResponse(user) },
      ...tokens,
    };
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const payload = verifyRefreshToken(this.env, refreshToken);
    const tokenHash = hashToken(refreshToken);
    const stored = await this.repo.findRefreshTokenByHash(tokenHash);

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedError("Invalid refresh token");
    }

    if (stored.user.status === "inactive") {
      throw new UnauthorizedError("Your account is inactive. Contact your administrator.");
    }

    if (stored.userId.toString() !== payload.sub) {
      throw new UnauthorizedError("Invalid refresh token");
    }

    await this.repo.revokeRefreshToken(stored.id, stored.companyId);
    return this.issueTokens(stored.companyId, stored.userId, stored.user.role);
  }

  async logout(refreshToken: string | undefined, companyId?: bigint, userId?: bigint): Promise<void> {
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      const stored = await this.repo.findRefreshTokenByHash(tokenHash);
      if (stored) {
        await this.repo.revokeRefreshToken(stored.id, stored.companyId);
      }
    }

    if (companyId && userId) {
      await this.repo.revokeAllUserRefreshTokens(companyId, userId);
      await writeAuditLog(this.db, {
        companyId,
        actorId: userId,
        action: "auth.logout",
        entityType: "user",
        entityId: userId.toString(),
      });
    }
  }

  /** Ends every other session. The caller gets fresh cookies for this one. */
  async changePassword(companyId: bigint, userId: bigint, currentPassword: string, newPassword: string) {
    const user = await this.repo.findUserById(companyId, userId);
    if (!user) throw new UnauthorizedError("User not found");
    if (!(await verifyPassword(user.passwordHash, currentPassword))) throw new ValidationError("Your current password isn't right");
    if (currentPassword === newPassword) throw new ValidationError("Choose a password you aren't using now");

    const passwordHash = await hashPassword(newPassword);
    await this.repo.revokeAllUserRefreshTokens(companyId, userId);
    const changed = { passwordHash, mustChangePassword: false, sessionsFrom: new Date() };
    await this.repo.updateUser(companyId, userId, changed);
    forgetSession(userId);
    const tokens = await this.issueTokens(companyId, userId, user.role);
    await writeAuditLog(this.db, { companyId, actorId: userId, action: "auth.password_changed", entityType: "user", entityId: userId.toString() });
    return { response: { user: this.toUserResponse({ ...user, ...changed }) }, ...tokens };
  }

  async enrollMfa(companyId: bigint, userId: bigint): Promise<MfaEnrollResponse> {
    const user = await this.repo.findUserById(companyId, userId);
    if (!user) {
      throw new UnauthorizedError("User not found");
    }

    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(user.email, "Payroll Portal", secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

    const encrypted = encryptField(secret, this.fieldKey);
    await this.repo.updateUser(companyId, userId, { mfaSecretEnc: encrypted });

    return { secret, otpauthUrl, qrCodeDataUrl };
  }

  async verifyMfaEnrollment(companyId: bigint, userId: bigint, totpCode: string): Promise<void> {
    const user = await this.repo.findUserById(companyId, userId);
    if (!user?.mfaSecretEnc) {
      throw new ValidationError("MFA enrollment not started");
    }

    const secret = decryptField(user.mfaSecretEnc, this.fieldKey);
    if (!authenticator.check(totpCode, secret)) {
      throw new ValidationError("That code is not right. Check your authenticator app and try again.");
    }

    await this.repo.updateUser(companyId, userId, { mfaEnabled: true });
  }

  async me(companyId: bigint, userId: bigint): Promise<AuthSuccessResponse> {
    const user = await this.repo.findUserById(companyId, userId);
    if (!user || user.status === "inactive") {
      throw new UnauthorizedError("User not found");
    }
    return { user: this.toUserResponse(user) };
  }

  async issueTokens(companyId: bigint, userId: bigint, role: string) {
    const jti = AuthRepository.newRefreshJti();
    const accessToken = signAccessToken(this.env, {
      sub: userId.toString(),
      companyId: companyId.toString(),
      roles: [role],
    });

    const refreshToken = signRefreshToken(this.env, {
      sub: userId.toString(),
      companyId: companyId.toString(),
      jti,
    });

    const expiresAt = new Date(Date.now() + parseDurationToMs(this.env.JWT_REFRESH_TTL));
    await this.repo.createRefreshToken({
      companyId,
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt,
    });

    return { accessToken, refreshToken };
  }

  private async handleFailedLogin(user: { companyId: bigint; id: bigint; failedLoginCount: number; status: string }) {
    const nextCount = user.failedLoginCount + 1;
    const updates: { failedLoginCount: number; lockedUntil?: Date; status?: "locked" } = {
      failedLoginCount: nextCount,
    };

    if (nextCount >= this.env.AUTH_LOCKOUT_THRESHOLD) {
      updates.lockedUntil = new Date(Date.now() + this.env.AUTH_LOCKOUT_DURATION_MS);
      // Keep "inactive": a lock expires, a deactivation must not.
      if (user.status !== "inactive") updates.status = "locked";
    }

    await this.repo.updateUser(user.companyId, user.id, updates);
  }

  private toUserResponse(user: {
    id: bigint;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    companyId: bigint;
    company: { name: string; logo: string | null; address: string | null };
    mfaEnabled: boolean;
    mustChangePassword: boolean;
  }) {
    return {
      id: user.id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      companyId: user.companyId.toString(),
      companyName: user.company.name,
      companyLogo: user.company.logo,
      companyAddress: user.company.address,
      mfaEnabled: user.mfaEnabled,
      mustChangePassword: user.mustChangePassword,
    };
  }
}
