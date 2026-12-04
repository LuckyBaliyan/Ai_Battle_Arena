import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Mail,
  User,
} from "lucide-react";
import { BorderBeam } from "@/components/shared/BorderBeam";
import { CodeArenaLogo } from "@/components/shared/CodeArenaLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useLoginMutation, useRegisterMutation } from "@/store/apiSlice";
import { setUser } from "@/store/authSlice";
import { useAppDispatch } from "@/store/store";

type AuthMode = "signin" | "register";

// Extracts a readable error message from an RTK Query error payload.
function extractApiError(err: unknown, fallback: string): string {
  if (
    typeof err === "object" &&
    err !== null &&
    "data" in err &&
    typeof (err as { data?: unknown }).data === "object" &&
    (err as { data?: { message?: unknown } }).data?.message
  ) {
    return String((err as { data: { message: unknown } }).data.message);
  }
  return fallback;
}

// Renders the 100vh split-screen Auth Page locked to Light Mode with Sign In and Register swap.
export function AuthPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const containerRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<AuthMode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberSession, setRememberSession] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [login, { isLoading: isLoggingIn }] = useLoginMutation();
  const [register, { isLoading: isRegistering }] = useRegisterMutation();
  const isSubmitting = isLoggingIn || isRegistering;

  // Locks the document root to Light Mode while the Auth Page is active.
  useEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains("dark");
    root.classList.remove("dark");
    return () => {
      if (hadDark) {
        root.classList.add("dark");
      }
    };
  }, []);

  // Runs a subtle GSAP entrance reveal for the hero text and auth card.
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from(".auth-reveal", {
        y: 16,
        opacity: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: "power2.out",
        clearProps: "transform",
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  // Switches between Sign In and Register forms while resetting transient messages.
  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setErrorMsg(null);
    setInfoMsg(null);
  }

  // Validates and submits Sign In or Register credentials to the backend API.
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setErrorMsg("Enter a valid email address.");
      return;
    }

    if (mode === "register") {
      const trimmedName = name.trim();
      if (trimmedName.length < 2) {
        setErrorMsg("Name must be at least 2 characters.");
        return;
      }
      if (password.length < 6) {
        setErrorMsg("Password must be at least 6 characters.");
        return;
      }
      try {
        const res = await register({
          name: trimmedName,
          email: trimmedEmail,
          password,
        }).unwrap();
        dispatch(setUser({ user: res.user, token: res.token ?? null }));
        navigate("/analytics");
      } catch (err) {
        setErrorMsg(extractApiError(err, "Registration failed. Please try again."));
      }
      return;
    }

    if (!password) {
      setErrorMsg("Enter your password.");
      return;
    }

    try {
      const res = await login({
        email: trimmedEmail,
        password,
      }).unwrap();
      dispatch(setUser(res.user));
      navigate("/analytics");
    } catch (err) {
      setErrorMsg(extractApiError(err, "Invalid email or password."));
    }
  }

  return (
    <div
      ref={containerRef}
      className="grid min-h-screen w-full grid-cols-1 bg-[#fcfcfc] text-[#0e142b] lg:h-screen lg:grid-cols-2 lg:overflow-hidden"
    >
      {/* Left Column: Horizon gradient with top-left logo and centered arena statement */}
      <section className="auth-horizon-bg relative flex min-h-[320px] flex-col justify-between p-6 sm:p-10 lg:h-full">
        <div className="auth-reveal">
          <CodeArenaLogo inverted />
        </div>

        <div className="auth-reveal flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
          <h1 className="font-heading text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[42px]">
            AI BATTLE ARENA
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/90 sm:text-[15px]">
            Run head-to-head coding battles across models, verify sandbox pass
            rates, and track Elo ratings.
          </p>
        </div>

        <div className="h-6" aria-hidden="true" />
      </section>

      {/* Right Column: Light-mode surface with BorderBeam auth card & guest analytics link */}
      <section className="flex flex-col items-center justify-center bg-[#fcfcfc] px-4 py-8 sm:px-8 lg:h-full lg:overflow-y-auto">
        <div className="auth-reveal w-full max-w-[420px]">
          <div className="relative overflow-hidden rounded-2xl border border-[#e7e4e4] bg-[#fafafa] p-6 sm:p-7">
            <BorderBeam
              size={96}
              duration={7}
              borderWidth={1.5}
              colorFrom="#2e67ff"
              colorTo="#00cdcc"
            />

            <div className="relative z-10">
              <div className="mb-5">
                <h2 className="font-heading text-xl font-bold tracking-tight text-[#0e142b]">
                  Access Coding Arena
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5a6075]">
                  Sign in to track your coding battles, streaks, and model
                  performance.
                </p>
              </div>

              {/* Segmented Sign In / Register Switcher */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="mb-5 grid grid-cols-2 rounded-full border border-[#e7e4e4] bg-[#ffffff] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signin"}
                  onClick={() => switchMode("signin")}
                  className={`cursor-pointer rounded-full py-1.5 text-xs font-semibold transition-colors ${
                    mode === "signin"
                      ? "bg-[#2e67ff] text-white"
                      : "text-[#5a6075] hover:text-[#0e142b]"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "register"}
                  onClick={() => switchMode("register")}
                  className={`cursor-pointer rounded-full py-1.5 text-xs font-semibold transition-colors ${
                    mode === "register"
                      ? "bg-[#2e67ff] text-white"
                      : "text-[#5a6075] hover:text-[#0e142b]"
                  }`}
                >
                  Register
                </button>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2 rounded-xl border border-[#ff6c35]/40 bg-[#ff6c35]/10 px-3 py-2.5 text-xs text-[#0e142b]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff6c35]" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div
                  role="status"
                  className="mb-4 rounded-xl border border-[#2e67ff]/30 bg-[#2e67ff]/8 px-3 py-2.5 text-xs text-[#0e142b]"
                >
                  {infoMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-name" className="text-[#0e142b]">
                      Full Name
                    </Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5a6075]" />
                      <Input
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        placeholder="Ada Lovelace"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="border-[#cccccc] bg-white pl-9 text-[#0e142b]"
                        required
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="auth-email" className="text-[#0e142b]">
                    Email
                  </Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5a6075]" />
                    <Input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      placeholder="ada@codearena.dev"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="border-[#cccccc] bg-white pl-9 text-[#0e142b]"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="auth-password" className="text-[#0e142b]">
                      Password
                    </Label>
                    {mode === "signin" && (
                      <button
                        type="button"
                        onClick={() =>
                          setInfoMsg(
                            "Password reset is managed by your workspace administrator."
                          )
                        }
                        className="cursor-pointer text-[11px] font-medium text-[#5a6075] underline-offset-2 hover:text-[#2e67ff] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5a6075]" />
                    <Input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={
                        mode === "signin" ? "current-password" : "new-password"
                      }
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="border-[#cccccc] bg-white pr-9 pl-9 text-[#0e142b]"
                      required
                    />
                    <button
                      type="button"
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-[#5a6075] hover:text-[#0e142b]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {mode === "register" && (
                    <p className="text-[11px] text-[#5a6075]">
                      Minimum 12 characters with at least 1 number or symbol.
                    </p>
                  )}
                </div>

                {mode === "signin" && (
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-[#5a6075]">
                    <input
                      type="checkbox"
                      checked={rememberSession}
                      onChange={(e) => setRememberSession(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-[#cccccc] accent-[#2e67ff]"
                    />
                    <span>Remember this session for 30 days</span>
                  </label>
                )}

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-full bg-[#2e67ff] text-white hover:bg-[#2456db]"
                >
                  {isSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  <span>
                    {mode === "signin"
                      ? "Sign in to arena"
                      : "Create arena account"}
                  </span>
                </Button>
              </form>

              <div className="my-4 flex items-center gap-3">
                <Separator className="flex-1 bg-[#e7e4e4]" />
                <span className="text-[11px] text-[#5a6075]">or</span>
                <Separator className="flex-1 bg-[#e7e4e4]" />
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setInfoMsg(
                    "Google OAuth is not configured on this backend; use email and password above."
                  )
                }
                className="w-full rounded-full border-[#e7e4e4] bg-white text-xs font-medium text-[#0e142b] hover:bg-[#f4f5f7]"
              >
                <Globe className="h-4 w-4 text-[#2e67ff]" />
                <span>
                  {mode === "signin"
                    ? "Continue with Google"
                    : "Sign up with Google"}
                </span>
              </Button>

              <p className="mt-4 text-center text-xs text-[#5a6075]">
                {mode === "signin" ? (
                  <>
                    No account yet?{" "}
                    <button
                      type="button"
                      onClick={() => switchMode("register")}
                      className="cursor-pointer font-semibold text-[#0e142b] underline-offset-2 hover:text-[#2e67ff] hover:underline"
                    >
                      Register
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => switchMode("signin")}
                      className="cursor-pointer font-semibold text-[#0e142b] underline-offset-2 hover:text-[#2e67ff] hover:underline"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Compact Guest Analytics Notice */}
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#e7e4e4] bg-[#fafafa] px-4 py-3 text-xs text-[#5a6075]">
            <Globe className="mt-0.5 h-4 w-4 shrink-0 text-[#0e142b]" />
            <p className="leading-relaxed">
              <Link
                to="/analytics?scope=global"
                className="font-semibold text-[#0e142b] underline decoration-[#cccccc] underline-offset-2 hover:text-[#2e67ff]"
              >
                Browse Global Analytics
              </Link>{" "}
              without an account. Global scope is public. User scope (personal
              battles and daily activity heatmap) requires signing in.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
