import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useLenis } from "@/hooks/useLenis";
import { AnalyticsDashboardPage } from "@/pages/AnalyticsDashboardPage";
import { ArenaModeSelectPage } from "@/pages/ArenaModeSelectPage";
import { ArenaPage } from "@/pages/ArenaPage";
import { AuthPage } from "@/pages/AuthPage";
import { BattleVaultPage } from "@/pages/BattleVaultPage";
import { HomePage } from "@/pages/HomePage";
import { LeaderboardPage } from "@/pages/LeaderboardPage";
import { ButtonStatesPage } from "@/pages/states/button/ButtonStatesPage";
import { useGetMeQuery } from "@/store/apiSlice";
import { clearUser, setUser } from "@/store/authSlice";
import { useAppDispatch, useAppSelector } from "@/store/store";

// Root application shell handling session bootstrap, theme synchronization, and route configuration.
export function App() {
  const dispatch = useAppDispatch();
  const { pathname } = useLocation();
  const theme = useAppSelector((state) => state.theme.mode);
  const user = useAppSelector((state) => state.auth.user);
  const authChecked = useAppSelector((state) => state.auth.authChecked);
  const { data, isSuccess, isError, isFetching } = useGetMeQuery();

  useLenis(pathname !== "/auth");

  // Syncs the /api/auth/me session verification into Redux auth state on load and refresh.
  useEffect(() => {
    if (isFetching) return;
    if (isSuccess && data?.user) {
      dispatch(setUser(data.user));
    } else if (isError) {
      dispatch(clearUser());
    }
  }, [isFetching, isSuccess, isError, data, dispatch]);

  // Applies the active Light/Dark theme class to the root HTML element.
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [theme]);

  return (
    <TooltipProvider delayDuration={150}>
      <Routes>
        <Route path="/states/button" element={<ButtonStatesPage />} />
        <Route path="/home" element={<HomePage />} />
        <Route
          path="/auth"
          element={
            authChecked && user ? (
              <Navigate to="/analytics" replace />
            ) : (
              <AuthPage />
            )
          }
        />
        <Route
          path="/analytics"
          element={
            !authChecked ? (
              <div className="flex min-h-screen items-center justify-center bg-background text-xs text-muted-foreground">
                Loading session...
              </div>
            ) : user ? (
              <AnalyticsDashboardPage />
            ) : (
              <Navigate to="/auth" replace />
            )
          }
        />
        <Route
          path="/leaderboard"
          element={
            !authChecked ? (
              <div className="flex min-h-screen items-center justify-center bg-background text-xs text-muted-foreground">
                Loading session...
              </div>
            ) : user ? (
              <LeaderboardPage />
            ) : (
              <Navigate to="/auth" replace />
            )
          }
        />
        <Route
          path="/arena"
          element={
            !authChecked ? (
              <div className="flex min-h-screen items-center justify-center bg-background text-xs text-muted-foreground">
                Loading session...
              </div>
            ) : user ? (
              <ArenaModeSelectPage />
            ) : (
              <Navigate to="/auth" replace />
            )
          }
        />
        <Route
          path="/arena/vault"
          element={
            !authChecked ? (
              <div className="flex min-h-screen items-center justify-center bg-background text-xs text-muted-foreground">
                Loading session...
              </div>
            ) : user ? (
              <BattleVaultPage />
            ) : (
              <Navigate to="/auth" replace />
            )
          }
        />
        <Route
          path="/arena/:mode"
          element={
            !authChecked ? (
              <div className="flex min-h-screen items-center justify-center bg-background text-xs text-muted-foreground">
                Loading session...
              </div>
            ) : user ? (
              <ArenaPage />
            ) : (
              <Navigate to="/auth" replace />
            )
          }
        />
        <Route
          path="/"
          element={
            !authChecked ? (
              <div className="flex min-h-screen items-center justify-center bg-background text-xs text-muted-foreground">
                Loading session...
              </div>
            ) : (
              <Navigate to={user ? "/analytics" : "/home"} replace />
            )
          }
        />
        <Route
          path="*"
          element={<Navigate to={user ? "/analytics" : "/home"} replace />}
        />
      </Routes>
    </TooltipProvider>
  );
}

export default App;
