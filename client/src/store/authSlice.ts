import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AuthUser } from "@/types/analytics.types";

const TOKEN_STORAGE_KEY = "codearena-token";
const USER_STORAGE_KEY = "codearena-user";

// Reads a previously saved JWT token from localStorage if available.
function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

// Reads a previously saved user profile from localStorage for instant refresh hydration.
function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  authChecked: boolean;
}

const initialState: AuthState = {
  user: getStoredUser(),
  token: getStoredToken(),
  authChecked: false,
};

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    // Stores the authenticated user profile, persists user/token to localStorage, and marks auth check complete.
    setUser(
      state,
      action: PayloadAction<
        AuthUser | { user: AuthUser; token?: string | null } | null
      >
    ) {
      const payload = action.payload;
      if (!payload) {
        state.user = null;
        state.authChecked = true;
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(USER_STORAGE_KEY);
        }
        return;
      }

      const nextUser = "user" in payload ? payload.user : payload;
      state.user = nextUser;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
      }

      if ("user" in payload && payload.token) {
        state.token = payload.token;
        if (typeof window !== "undefined") {
          window.localStorage.setItem(TOKEN_STORAGE_KEY, payload.token);
        }
      }
      state.authChecked = true;
    },
    // Clears the authenticated user profile and removes stored session data from localStorage.
    clearUser(state) {
      state.user = null;
      state.token = null;
      state.authChecked = true;
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
        window.localStorage.removeItem(USER_STORAGE_KEY);
      }
    },
  },
});

export const { setUser, clearUser } = authSlice.actions;
export default authSlice.reducer;
