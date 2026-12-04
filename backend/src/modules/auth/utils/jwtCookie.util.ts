import type { CookieOptions, Response } from "express";
import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";
import config from "../../../config/config.js";

export interface AuthTokenPayload extends JwtPayload {
      userId: string;
      email: string;
      role: "user" | "admin";
}

const JWT_SECRET = config.JWT_SECRET || "dev_fallback_secret_change_me";
const JWT_EXPIRES_IN = (config.JWT_EXPIRES_IN || "7d") as SignOptions["expiresIn"];
export const AUTH_COOKIE_NAME = config.COOKIE_NAME || "coding_arena_token";

export function signAuthToken(payload: {
      userId: string;
      email: string;
      role: "user" | "admin";
}): string {
      return jwt.sign(payload, JWT_SECRET, {
            expiresIn: JWT_EXPIRES_IN,
      });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (typeof decoded === "string" || !decoded.userId) {
            throw new Error("Invalid token payload");
      }
      return decoded as AuthTokenPayload;
}

function getCookieOptions(): CookieOptions {
      const isProd = process.env.NODE_ENV === "production";
      return {
            httpOnly: true,
            sameSite: isProd ? "none" : "lax",
            secure: isProd,
            path: "/",
            maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      };
}

export function setAuthCookie(res: Response, token: string): void {
      res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
}

export function clearAuthCookie(res: Response): void {
      const isProd = process.env.NODE_ENV === "production";
      res.clearCookie(AUTH_COOKIE_NAME, {
            httpOnly: true,
            sameSite: isProd ? "none" : "lax",
            secure: isProd,
            path: "/",
      });
}