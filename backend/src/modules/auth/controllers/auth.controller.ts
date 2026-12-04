import type { Request, Response } from "express";
import {
      getCurrentUserById,
      loginUser,
      registerUser,
} from "../services/auth.service.js";
import { clearAuthCookie, setAuthCookie } from "../utils/jwtCookie.util.js";

export async function register(req: Request, res: Response): Promise<void> {
      try {
            const { name, email, password } = req.body ?? {};

            if (!name || typeof name !== "string" || name.trim().length < 2) {
                  res.status(400).json({ success: false, message: "Valid name is required" });
                  return;
            }
            if (!email || typeof email !== "string" || !email.includes("@")) {
                  res.status(400).json({ success: false, message: "Valid email is required" });
                  return;
            }
            if (!password || typeof password !== "string" || password.length < 6) {
                  res.status(400).json({
                        success: false,
                        message: "Password must be at least 6 characters",
                  });
                  return;
            }

            const { token, user } = await registerUser({ name, email, password });
            setAuthCookie(res, token);

            res.status(201).json({
                  success: true,
                  message: "Registered successfully",
                  user,
                  token
            });
      } catch (error) {
            const message =
                  error instanceof Error ? error.message : "Registration failed";
            const status = message === "Email already registered" ? 409 : 400;
            res.status(status).json({ success: false, message });
      }
}

export async function login(req: Request, res: Response): Promise<void> {
      try {
            const { email, password } = req.body ?? {};

            if (!email || typeof email !== "string" || !password || typeof password !== "string") {
                  res.status(400).json({
                        success: false,
                        message: "Email and password are required",
                  });
                  return;
            }

            const { token, user } = await loginUser({ email, password });
            setAuthCookie(res, token);

            res.status(200).json({
                  success: true,
                  message: "Logged in successfully",
                  user,
                  token
            });
      } catch (error) {
            const message = error instanceof Error ? error.message : "Login failed";
            res.status(401).json({ success: false, message });
      }
}

export async function logout(_req: Request, res: Response): Promise<void> {
      clearAuthCookie(res);
      res.status(200).json({
            success: true,
            message: "Logged out successfully",
      });
}

export async function me(req: Request, res: Response): Promise<void> {
      try {
            if (!req.user?.id) {
                  res.status(401).json({ success: false, message: "Unauthorized" });
                  return;
            }

            const user = await getCurrentUserById(req.user.id);
            res.status(200).json({
                  success: true,
                  user,
            });
      } catch (error) {
            const message =
                  error instanceof Error ? error.message : "Failed to load user profile";
            res.status(404).json({ success: false, message });
      }
}