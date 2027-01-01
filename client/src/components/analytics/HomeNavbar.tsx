import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, LogOut } from "lucide-react";
import { CodeArenaLogo } from "@/components/shared/CodeArenaLogo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { MenuIcon, ThemeIcon } from "@/components/ui/morphing-icons";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { useLogoutMutation } from "@/store/apiSlice";
import { clearUser } from "@/store/authSlice";
import { useAppDispatch, useAppSelector } from "@/store/store";
import { toggleTheme } from "@/store/themeSlice";

const HOME_NAV_ITEMS = [
  { label: "Home", href: "/home" },
  { label: "Dashboard", href: "/analytics" },
  { label: "Arena", href: "/arena" },
  { label: "Labs", href: "/analytics" },
  { label: "Leaderboard", href: "/leaderboard" },
  { label: "LLMs", href: "/analytics" },
];

const CAPSULE_GLASS_STYLE = {
  background:
    "linear-gradient(180deg, rgba(10, 18, 44, 0.34) 0%, rgba(10, 18, 44, 0.52) 100%)",
};

const CAPSULE_GLOW_STYLE = {
  background:
    "linear-gradient(90deg, rgba(45, 212, 191, 0) 0%, rgba(45, 212, 191, 0.55) 25%, rgba(139, 92, 246, 0.65) 55%, rgba(244, 114, 182, 0.5) 80%, rgba(244, 114, 182, 0) 100%)",
};

// Derives up to two uppercase initials from a user's display name.
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

// Renders a frosted light-glass theme switcher distinct from the center nav capsule.
function HomeThemeButton({
  theme,
  onToggle,
}: {
  theme: "light" | "dark";
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/30 bg-white/18 text-white backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_10px_rgba(6,12,34,0.18)] transition-[background-color,border-color,transform] duration-150 ease-out hover:border-white/45 hover:bg-white/28 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85"
    >
      <ThemeIcon
        dark={theme === "dark"}
        size={16}
        strokeWidth={1.75}
        className="drop-shadow-[0_1px_1px_rgba(5,9,28,0.35)]"
      />
    </button>
  );
}

// Renders the transparent Home-only navbar with a centered deep-navy glass capsule when logged in.
export function HomeNavbar() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const authChecked = useAppSelector((state) => state.auth.authChecked);
  const theme = useAppSelector((state) => state.theme.mode);
  const [logout, { isLoading: isLoggingOut }] = useLogoutMutation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  // Closes open popovers on outside click or Escape key press.
  useEffect(() => {
    if (!menuOpen && !mobileNavOpen) return;

    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (menuContainerRef.current && !menuContainerRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (mobilePanelRef.current && !mobilePanelRef.current.contains(target)) {
        setMobileNavOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setMobileNavOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, mobileNavOpen]);

  // Signs out the active user, closes menus, and keeps the user on the Home route.
  async function handleLogout() {
    setMenuOpen(false);
    setMobileNavOpen(false);
    try {
      await logout().unwrap();
    } catch {
      // Clear local session state even if network logout fails.
    } finally {
      dispatch(clearUser());
      navigate("/home");
    }
  }

  const panelTransition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.18, ease: [0.23, 1, 0.32, 1] as const };

  return (
    <header ref={mobilePanelRef} className="sticky top-0 z-30 w-full bg-transparent">
      <div className="mx-auto grid h-16 w-full max-w-[1480px] grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 sm:px-6 lg:px-8">
        <Link
          to="/home"
          aria-label="REBUTTAL Home"
          className="justify-self-start rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
        >
          <CodeArenaLogo inverted />
        </Link>

        {/* Centered floating glass capsule for authenticated users on desktop */}
        <div className="justify-self-center">
          {authChecked && user && (
            <nav
              aria-label="Primary navigation"
              style={CAPSULE_GLASS_STYLE}
              className="home-nav-capsule relative hidden h-9 items-center gap-0.5 overflow-hidden rounded-full border border-white/20 p-[3px] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_24px_rgba(4,9,24,0.22)] lg:flex"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 -bottom-2.5 h-4 rounded-full opacity-75 blur-[10px]"
                style={CAPSULE_GLOW_STYLE}
              />
              <span aria-hidden="true" className="home-nav-pill" />
              {HOME_NAV_ITEMS.map((item) => {
                const isActive = item.label === "Home";
                return (
                  <Link
                    key={item.label}
                    to={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "home-nav-link relative z-10 inline-flex h-[28px] items-center whitespace-nowrap rounded-full px-2.5 text-xs transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85",
                      isActive
                        ? "bg-white/15 font-medium text-white"
                        : "text-white/90 drop-shadow-[0_1px_1px_rgba(5,9,28,0.35)] hover:bg-white/15 hover:text-white",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        {/* Right-side controls; auth-dependent actions wait for authChecked to prevent flicker */}
        <div className="flex items-center gap-2 justify-self-end sm:gap-3">
          {authChecked && user && (
            <>
              <button
                type="button"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                aria-expanded={mobileNavOpen}
                aria-label={
                  mobileNavOpen ? "Close navigation menu" : "Open navigation menu"
                }
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-[#0B1228]/74 text-white backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-[background-color,transform] duration-150 ease-out hover:bg-[#0B1228]/88 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 lg:hidden"
              >
                <MenuIcon open={mobileNavOpen} size={18} />
              </button>

              <HomeThemeButton
                theme={theme}
                onToggle={() => dispatch(toggleTheme())}
              />

              <div ref={menuContainerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label="Open account menu"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
                >
                  <Avatar className="h-8 w-8 shadow-none">
                    <AvatarFallback className="text-xs">
                      {getInitials(user.name)}
                    </AvatarFallback>
                  </Avatar>
                </button>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      role="menu"
                      aria-label="Account details"
                      initial={{ opacity: 0, y: -8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={panelTransition}
                      className="absolute right-0 top-full z-50 mt-2 w-60 origin-top-right rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-lg"
                    >
                      <div className="px-1 py-1">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {user.name}
                        </p>
                        <p className="font-mono-nums mt-0.5 truncate text-[11px] text-muted-foreground">
                          {user.email}
                        </p>
                      </div>

                      <Separator className="my-2.5" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        disabled={isLoggingOut}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>{isLoggingOut ? "Signing out..." : "Logout"}</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          )}

          {authChecked && !user && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => navigate("/auth")}
                className="h-8 rounded-full px-3.5 text-xs"
              >
                <span>Sign In</span>
              </Button>
              <Button
                type="button"
                variant="normal"
                size="sm"
                onClick={() => navigate("/auth?mode=register")}
                className="h-8 gap-1.5 rounded-full px-3.5 text-xs"
              >
                <span>Get Started</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
              <HomeThemeButton
                theme={theme}
                onToggle={() => dispatch(toggleTheme())}
              />
            </div>
          )}
        </div>
      </div>

      {/* Matching glass navigation panel when the centered capsule would collide on smaller viewports */}
      <AnimatePresence>
        {authChecked && user && mobileNavOpen && (
          <motion.nav
            aria-label="Mobile navigation"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={panelTransition}
            className="absolute inset-x-4 top-full z-40 mt-1 overflow-hidden rounded-2xl border border-white/20 bg-[#0B1228]/60 p-2 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_14px_32px_rgba(4,9,24,0.35)] sm:inset-x-6 lg:hidden"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-8 -bottom-2.5 h-4 rounded-full opacity-75 blur-[10px]"
              style={CAPSULE_GLOW_STYLE}
            />
            <div className="relative z-10 flex flex-wrap gap-1">
              {HOME_NAV_ITEMS.map((item) => {
                const isActive = item.label === "Home";
                return (
                  <Link
                    key={item.label}
                    to={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "inline-flex h-7.5 items-center rounded-full px-3 text-xs transition-[color,background-color,transform] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85",
                      isActive
                        ? "bg-white/15 font-medium text-white"
                        : "text-white/90 hover:bg-white/15 hover:text-white",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
