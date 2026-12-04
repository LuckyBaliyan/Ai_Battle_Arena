import type { NextFunction, Request, Response } from "express";
import { User } from "../../models/db/user.mdel.js";
import { AUTH_COOKIE_NAME, verifyAuthToken } from "../../modules/auth/utils/jwtCookie.util.js";

export interface AuthenticatedUser {
      id: string;
      name: string;
      email: string;
      role: "user" | "admin";
}

declare global {
      namespace Express {
            interface Request {
                  user?: AuthenticatedUser;
            }
      }
}

function extractToken(req: Request): string | null {
      const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
      if (typeof cookieToken === "string" && cookieToken.trim()) {
            return cookieToken.trim();
      }

      const authHeader = req.headers.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
            return authHeader.slice(7).trim();
      }

      return null;
}

export async function requireAuth(
      req: Request,
      res: Response,
      next: NextFunction
): Promise<void> {
      try {
            const token = extractToken(req);
            if (!token) {
                  res.status(401).json({
                        success: false,
                        message: "Authentication required",
                  });
                  return;
            }

            const decoded = verifyAuthToken(token);
            const userDoc = await User.findById(decoded.userId)
                  .select("_id name email role")
                  .lean();

            if (!userDoc) {
                  res.status(401).json({
                        success: false,
                        message: "User no longer exists",
                  });
                  return;
            }

            req.user = {
                  id: String(userDoc._id),
                  name: userDoc.name,
                  email: userDoc.email,
                  role: userDoc.role,
            };

            next();
      } catch {
            res.status(401).json({
                  success: false,
                  message: "Invalid or expired token",
            });
      }
}