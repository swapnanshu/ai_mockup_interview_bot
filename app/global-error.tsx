"use client";

import { useEffect } from "react";
import { BRAND } from "@/constants/brand";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error("Global application error:", error);
  }, [error]);

  return (
    <html lang="en" className="dark">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#08090D",
          color: "#e2e8ff",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: "24px",
        }}
      >
        <main
          id="main-content"
          style={{
            width: "100%",
            maxWidth: "520px",
            borderRadius: "20px",
            border: "1px solid rgba(202, 197, 254, 0.2)",
            background: "linear-gradient(180deg, #1A1C20 0%, #08090D 100%)",
            padding: "40px 28px",
            textAlign: "center",
          }}
        >
          <p
            style={{
              margin: "0 0 12px",
              fontSize: "14px",
              fontWeight: 600,
              color: "#cac5fe",
              letterSpacing: "0.02em",
            }}
          >
            {BRAND.name}
          </p>
          <h1
            style={{
              margin: "0 0 12px",
              fontSize: "26px",
              fontWeight: 600,
              color: "#ffffff",
            }}
          >
            Something went wrong
          </h1>
          <p
            style={{
              margin: "0 0 28px",
              fontSize: "15px",
              lineHeight: 1.6,
              color: "#9da6d8",
            }}
          >
            The application ran into an unexpected error. Please try again or
            return to your dashboard.
          </p>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              justifyContent: "center",
            }}
          >
            <button
              type="button"
              onClick={reset}
              style={{
                backgroundColor: "#cac5fe",
                color: "#020408",
                border: "none",
                borderRadius: "9999px",
                padding: "10px 22px",
                fontSize: "14px",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Try Again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{
                backgroundColor: "#27282f",
                color: "#cac5fe",
                border: "1px solid #24273a",
                borderRadius: "9999px",
                padding: "10px 22px",
                fontSize: "14px",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Go to Dashboard
            </a>
          </div>
          {error.digest && (
            <p
              style={{
                margin: "24px 0 0",
                fontSize: "12px",
                color: "#7c86b8",
                fontFamily: "monospace",
              }}
            >
              Reference: REF_{error.digest}
            </p>
          )}
        </main>
      </body>
    </html>
  );
}
