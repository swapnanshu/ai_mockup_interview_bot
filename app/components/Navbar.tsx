"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut as firebaseSignOut } from "firebase/auth";
import {
  CheckCircle2,
  Download,
  FileText,
  LogOut,
  Menu,
  PlusCircle,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { BRAND } from "@/constants/brand";
import { usePwa } from "@/app/components/PwaProvider";
import { auth } from "@/firebase/client";
import { signOut as serverSignOut } from "@/lib/actions/auth.actions";
import { cn } from "@/lib/utils";

interface NavbarProps {
  user: {
    id: string;
    name: string;
    email: string;
    candidateProfile?: {
      headline?: string;
    } | null;
  };
}

function getInitials(name: string, email: string): string {
  const source = (name || email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { isInstallable, isIosGuideAvailable, isInstalled, promptInstall } =
    usePwa();

  const showInstallButton =
    (isInstallable || isIosGuideAvailable) && !isInstalled;

  const hasProfile = Boolean(user.candidateProfile?.headline);
  const initials = getInitials(user.name, user.email);

  const navLinks = [
    { href: "/", label: "Dashboard", active: pathname === "/" },
    {
      href: "/interview",
      label: "New Interview",
      active: pathname === "/interview",
    },
  ];

  // Close mobile overlay drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Close mobile overlay drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);

    try {
      await Promise.allSettled([serverSignOut(), firebaseSignOut(auth)]);
      toast.success("Signed out successfully.");
      router.replace("/sign-in");
      router.refresh();
    } catch {
      toast.error("Sign Out Failed", {
        description: "Please try signing out again.",
      });
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 relative -mx-4 sm:-mx-6 md:-mx-10 lg:-mx-12 px-4 sm:px-6 md:px-10 lg:px-12 py-3 bg-[#08090D]/90 backdrop-blur-md border-b border-light-800/80 no-print">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-50 focus:rounded-full focus:bg-primary-200 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-dark-100"
      >
        Skip to main content
      </a>

      <div className="flex items-center justify-between gap-4">
        {/* Brand + Desktop Nav */}
        <div className="flex items-center gap-6 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2.5 shrink-0 rounded-lg"
          >
            <Image
              src="/logo.svg"
              alt=""
              width={32}
              height={32}
              aria-hidden="true"
            />
            <span className="text-lg sm:text-xl font-semibold text-primary-100 truncate">
              {BRAND.name}
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-1"
          >
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={cn(
                  "px-3.5 py-2 rounded-full text-sm font-medium transition-colors",
                  item.active
                    ? "bg-primary-200/15 text-primary-100 border border-primary-200/30"
                    : "text-light-400 hover:text-light-100 hover:bg-dark-200/70"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Right Utility Controls (Desktop/Tablet) */}
        <div className="hidden md:flex items-center gap-3">
          {showInstallButton && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              data-testid="navbar-install-btn"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary-200/30 bg-primary-200/10 px-3 py-1.5 text-xs font-medium text-primary-100 hover:bg-primary-200/20 hover:text-white transition-colors cursor-pointer"
            >
              <Download className="size-3.5" aria-hidden="true" />
              <span>Install App</span>
            </button>
          )}

          <Link
            href="/interview"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              hasProfile
                ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                : "border-light-800 bg-dark-200/80 text-light-400 hover:text-light-100"
            )}
            title={
              hasProfile
                ? `Saved profile: ${user.candidateProfile?.headline}`
                : "Upload your resume for tailored interviews"
            }
          >
            {hasProfile ? (
              <CheckCircle2 className="size-3.5" aria-hidden="true" />
            ) : (
              <FileText className="size-3.5" aria-hidden="true" />
            )}
            <span>{hasProfile ? "Profile Ready" : "Add Resume"}</span>
          </Link>

          <div className="flex items-center gap-2.5 pl-2 border-l border-light-800">
            <div
              className="flex size-8 items-center justify-center rounded-full bg-primary-200/15 border border-primary-200/30 text-xs font-bold text-primary-100"
              aria-hidden="true"
              title={user.name || user.email}
            >
              {initials}
            </div>
            <span className="hidden lg:inline text-sm text-light-100 max-w-[140px] truncate">
              {user.name || user.email}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 rounded-full border border-light-800 bg-dark-200/80 px-3 py-1.5 text-xs font-semibold text-light-100 hover:bg-dark-200 hover:text-white disabled:opacity-50 cursor-pointer transition-colors"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
            </button>
          </div>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-menu"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="md:hidden inline-flex items-center justify-center size-10 rounded-xl border border-light-800 bg-dark-200/80 text-light-100 hover:bg-dark-200 cursor-pointer"
        >
          {mobileOpen ? (
            <X className="size-5" aria-hidden="true" />
          ) : (
            <Menu className="size-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile Floating Overlay Drawer (zero layout shift on underlying page) */}
      {mobileOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
            className="md:hidden fixed inset-x-0 bottom-0 top-[65px] z-40 bg-black/55 backdrop-blur-[2px]"
          />

          <div
            id="mobile-nav-menu"
            className="md:hidden absolute inset-x-0 top-full z-50 border-b border-white/10 bg-[#0D0F18]/98 backdrop-blur-xl px-4 sm:px-6 py-4 shadow-2xl flex flex-col gap-2.5 animate-fadeIn"
          >
            <nav aria-label="Mobile" className="flex flex-col gap-1.5">
              {navLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={item.active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors",
                    item.active
                      ? "bg-primary-200/15 text-primary-100 border border-primary-200/30"
                      : "text-light-400 hover:text-light-100 hover:bg-dark-200/70"
                  )}
                >
                  {item.href === "/interview" && (
                    <PlusCircle className="size-4" aria-hidden="true" />
                  )}
                  {item.label}
                </Link>
              ))}
            </nav>

            <Link
              href="/interview"
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium",
                hasProfile
                  ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                  : "border-light-800 bg-dark-200/80 text-light-400"
              )}
            >
              {hasProfile ? (
                <CheckCircle2 className="size-4" aria-hidden="true" />
              ) : (
                <FileText className="size-4" aria-hidden="true" />
              )}
              <span>
                {hasProfile
                  ? "Candidate Profile Ready"
                  : "Add Resume for Tailored Prep"}
              </span>
            </Link>

            {showInstallButton && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  void promptInstall();
                }}
                data-testid="mobile-navbar-install-btn"
                className="flex items-center gap-2 rounded-xl border border-primary-200/30 bg-primary-200/10 px-3.5 py-2.5 text-sm font-medium text-primary-100 hover:bg-primary-200/20 transition-colors cursor-pointer"
              >
                <Download className="size-4" aria-hidden="true" />
                <span>Install App</span>
              </button>
            )}

            <div className="flex items-center justify-between gap-3 pt-2.5 mt-1 border-t border-light-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-200/15 border border-primary-200/30 text-xs font-bold text-primary-100"
                  aria-hidden="true"
                >
                  {initials}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {user.name || "Candidate"}
                  </p>
                  <p className="text-xs text-light-400 truncate">
                    {user.email}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-light-800 bg-dark-200 px-3.5 py-2 text-xs font-semibold text-light-100 hover:text-white disabled:opacity-50 cursor-pointer"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
              </button>
            </div>
          </div>
        </>
      )}
    </header>
  );
}

export default Navbar;
