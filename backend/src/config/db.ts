import mongoose from "mongoose";
import config from "../config/config.js";

let isConnected = false;

export async function connectDB(): Promise<void> {
      if (isConnected || mongoose.connection.readyState === 1) {
            return;
      }

      const uri = config.DATABASE_URL;

      if (!uri) {
            throw new Error("MONGODB_URI is not configured in environment or config.");
      }

      mongoose.set("strictQuery", true);

      await mongoose.connect(uri);
      isConnected = true;

      console.log("✅ Connected to MongoDB");
}