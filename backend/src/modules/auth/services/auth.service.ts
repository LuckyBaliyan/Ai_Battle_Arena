import bcrypt from "bcryptjs";
import { User } from "../../../models/db/user.mdel.js";
import { signAuthToken } from "../utils/jwtCookie.util.js";

const SALT_ROUNDS = 10;

export async function registerUser(input: {
      name: string;
      email: string;
      password: string;
}) {
      const normalizedEmail = input.email.trim().toLowerCase();

      const existing = await User.findOne({ email: normalizedEmail }).select("_id").lean();
      if (existing) {
            throw new Error("Email already registered");
      }

      const hashedPassword = await bcrypt.hash(input.password, SALT_ROUNDS);

      const created = await User.create({
            name: input.name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            role: "user",
      });

      const token = signAuthToken({
            userId: String(created._id),
            email: created.email,
            role: created.role,
      });

      return {
            token,
            user: {
                  id: String(created._id),
                  name: created.name,
                  email: created.email,
                  role: created.role,
            },
      };
}

export async function loginUser(input: { email: string; password: string }) {
      const normalizedEmail = input.email.trim().toLowerCase();

      const user = await User.findOne({ email: normalizedEmail })
            .select("_id name email password role")
            .exec();

      if (!user) {
            throw new Error("Invalid email or password");
      }

      const isMatch = await bcrypt.compare(input.password, user.password);
      if (!isMatch) {
            throw new Error("Invalid email or password");
      }

      const token = signAuthToken({
            userId: String(user._id),
            email: user.email,
            role: user.role,
      });

      return {
            token,
            user: {
                  id: String(user._id),
                  name: user.name,
                  email: user.email,
                  role: user.role,
            },
      };
}

export async function getCurrentUserById(userId: string) {
      const user = await User.findById(userId)
            .select("_id name email role createdAt")
            .lean();

      if (!user) {
            throw new Error("User not found");
      }

      return {
            id: String(user._id),
            name: user.name,
            email: user.email,
            role: user.role,
            createdAt: user.createdAt,
      };
}