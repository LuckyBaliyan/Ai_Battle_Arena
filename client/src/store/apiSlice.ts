import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type {
  AnalyticsApiResponse,
  AuthResponse,
  LlmCatalogApiResponse,
  RunsListApiResponse,
} from "@/types/analytics.types";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface AnalyticsQueryArgs {
  scope: "user" | "global";
  includeNonBenchmark: boolean;
}

export interface RecentRunsQueryArgs {
  scope: "user" | "global";
  limit?: number;
  benchmarkOnly?: boolean;
}

// Configures the central RTK Query API slice with cookie credentials and Bearer token headers.
export const apiSlice = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({
    baseUrl: "/api",
    credentials: "include",
    prepareHeaders: (headers, { getState }) => {
      const state = getState() as { auth?: { token?: string | null } };
      const token =
        state.auth?.token ??
        (typeof window !== "undefined"
          ? window.localStorage.getItem("codearena-token")
          : null);
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      return headers;
    },
  }),
  tagTypes: ["Auth", "Analytics", "Runs"],
  endpoints: (builder) => ({
    // Fetches the currently authenticated user session from the backend.
    getMe: builder.query<AuthResponse, void>({
      query: () => "/auth/me",
      providesTags: ["Auth"],
    }),
    // Submits email and password to authenticate and set the session cookie.
    login: builder.mutation<AuthResponse, LoginPayload>({
      query: (body) => ({
        url: "/auth/login",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Auth", "Analytics", "Runs"],
    }),
    // Creates a new user account and initializes the authenticated session.
    register: builder.mutation<AuthResponse, RegisterPayload>({
      query: (body) => ({
        url: "/auth/register",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Auth", "Analytics", "Runs"],
    }),
    // Clears the current authentication cookie on the server.
    logout: builder.mutation<{ success: boolean; message?: string }, void>({
      query: () => ({
        url: "/auth/logout",
        method: "POST",
      }),
      invalidatesTags: ["Auth", "Analytics", "Runs"],
    }),
    // Fetches the registered LLM catalog with canonical display names and IDs.
    getLlms: builder.query<LlmCatalogApiResponse, void>({
      query: () => "/llms",
    }),
    // Fetches aggregated analytics metrics for either user or global scope.
    getRunsAnalytics: builder.query<AnalyticsApiResponse, AnalyticsQueryArgs>({
      query: ({ scope, includeNonBenchmark }) =>
        `/runs/analytics?scope=${scope}&includeNonBenchmark=${includeNonBenchmark}`,
      providesTags: ["Analytics"],
    }),
    // Fetches the latest battle runs for the Recent Battles table.
    getRecentRuns: builder.query<RunsListApiResponse, RecentRunsQueryArgs>({
      query: ({ scope, limit = 5, benchmarkOnly }) => {
        const params = new URLSearchParams({
          scope,
          limit: String(limit),
        });
        if (benchmarkOnly) {
          params.set("isBenchmark", "true");
        }
        return `/runs?${params.toString()}`;
      },
      providesTags: ["Runs"],
    }),
    // Fetches a single full BattleRun document by ID (plus paired swapRuns if part of a Position-Swap group).
    getBattleRunById: builder.query<
      {
        success: boolean;
        data: Record<string, any>;
        swapRuns?: Array<Record<string, any>>;
      },
      string
    >({
      query: (id) => `/runs/${id}`,
    }),
    // Deletes a single BattleRun document by ID and invalidates cached runs and analytics.
    deleteBattleRun: builder.mutation<{ success: boolean; message?: string; id: string }, string>({
      query: (id) => ({
        url: `/runs/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Runs", "Analytics"],
    }),
  }),
});

export const {
  useGetMeQuery,
  useLoginMutation,
  useRegisterMutation,
  useLogoutMutation,
  useGetLlmsQuery,
  useGetRunsAnalyticsQuery,
  useGetRecentRunsQuery,
  useLazyGetBattleRunByIdQuery,
  useDeleteBattleRunMutation,
} = apiSlice;
