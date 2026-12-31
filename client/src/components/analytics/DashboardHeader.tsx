import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, LogOut, Menu, X } from "lucide-react";
import { ThemeIcon } from "@/components/ui/morphing-icons";
import { CodeArenaLogo } from "@/components/shared/CodeArenaLogo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import { useLogoutMutation } from "@/store/apiSlice";
import { clearUser } from "@/store/authSlice";
import { useAppDispatch, useAppSelector } from "@/store/store";
import { toggleTheme } from "@/store/themeSlice";

const NAV_ITEMS = [
  { label: "Home", href: "/home" },
  { label: "Dashboard", href: "/analytics" },
  { label: "Arena", href: "/arena" },
  { label: "Labs", href: "/analytics" },
  { label: "Leaderboard", href: "/leaderboard" },
  { label: "LLMs", href: "/analytics" },
];

// Derives up to two uppercase initials from a user's display name for the avatar badge.
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

// Renders the sticky top header with left logo, right-aligned nav links, theme toggle, and avatar popover.
export function DashboardHeader({ overlay = false }: { overlay?: boolean }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const theme = useAppSelector((state) => state.theme.mode);
  const [logout, { isLoading: isLoggingOut }] = useLogoutMutation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  // Closes the profile popover or mobile nav when clicking outside or pressing Escape.
  useEffect(() => {
    if (!menuOpen && !mobileNavOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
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

  // Logs out the current user session, closes open menus, and navigates to the Home Page.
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

  return (
    <header
      className={cn(
        "z-30 border-b",
        overlay
          ? "border-transparent bg-transparent"
          : "sticky top-0 border-border bg-background/90 backdrop-blur-md"
      )}
    >
      <div className="mx-auto flex h-14 w-full max-w-[1480px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/home" aria-label="REBUTTAL Home">
          <CodeArenaLogo inverted={overlay} />
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          {user && (
            <>
              <nav
                aria-label="Primary navigation"
                className="hidden items-center gap-1 md:flex"
              >
                {NAV_ITEMS.map((item) => {
                  const isActive =
                    (item.label === "Home" && pathname === "/home") ||
                    (item.label === "Leaderboard" && pathname === "/leaderboard") ||
                    (item.label === "Arena" && pathname.startsWith("/arena")) ||
                    (item.label === "Dashboard" && pathname === "/analytics");
                  return (
                    <Link
                      key={item.label}
                      to={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "nav-link-item focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        overlay &&
                        !isActive &&
                        "!text-white/85 hover:!bg-white/15 hover:!text-white"
                      )}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="nav-active-pill"
                          aria-hidden="true"
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : { duration: 0.22, ease: [0.23, 1, 0.32, 1] }
                          }
                          className="nav-active-pill pointer-events-none absolute inset-0 rounded-full"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                aria-expanded={mobileNavOpen}
                aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"}
                className="rounded-full md:hidden"
              >
                {mobileNavOpen ? (
                  <X className="h-4 w-4" />
                ) : (
                  <Menu className="h-4 w-4" />
                )}
              </Button>
            </>
          )}

          <button
            type="button"
            onClick={() => dispatch(toggleTheme())}
            aria-label={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            title={
              theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
            }
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-md transition-[opacity,transform,color] duration-150 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 cursor-pointer",
              overlay
                ? "text-white/90 hover:text-white"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ThemeIcon dark={theme === "dark"} size={18} />
          </button>

          {user ? (
            <div ref={menuContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Open account menu"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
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
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="absolute right-0 top-full z-50 mt-2 translate-x-6 w-60 origin-top-right rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-lg"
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
          ) : (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => navigate("/auth")}
                className={cn(
                  "h-8 rounded-full px-3 text-xs",
                  overlay && "!text-white/90 hover:!bg-white/15 hover:!text-white"
                )}
              >
                <span>Sign in</span>
              </Button>
              <Button
                type="button"
                variant="normal"
                size="sm"
                onClick={() => navigate("/auth?mode=register")}
                className="h-8 gap-1.5 rounded-full px-3.5 text-xs"
              >
                <span>Get started</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {user && mobileNavOpen && (
          <motion.nav
            aria-label="Mobile navigation"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden border-t border-border bg-background md:hidden"
          >
            <div className="flex flex-wrap gap-1.5 px-4 py-3">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  (item.label === "Home" && pathname === "/home") ||
                  (item.label === "Leaderboard" && pathname === "/leaderboard") ||
                  (item.label === "Arena" && pathname.startsWith("/arena")) ||
                  (item.label === "Dashboard" && pathname === "/analytics");
                return (
                  <Link
                    key={item.label}
                    to={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "nav-link-item focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      isActive && "nav-active-pill"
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
