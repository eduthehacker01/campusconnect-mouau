"use client";

export default function RootGlobalError({ error, reset }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f4f8f5",
          color: "#0f172a",
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: "1.5rem",
        }}
      >
        <div
          style={{
            maxWidth: "28rem",
            width: "100%",
            background: "#ffffff",
            border: "1px solid #d1e4d6",
            borderRadius: "1rem",
            padding: "2rem",
            textAlign: "center",
            boxShadow: "0 10px 30px rgba(11, 93, 42, 0.08)",
          }}
        >
          <p
            style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#0B5D2A",
              margin: 0,
            }}
          >
            MOUAU Connect
          </p>
          <h1
            style={{
              marginTop: "0.75rem",
              marginBottom: "0.5rem",
              fontSize: "1.25rem",
              fontWeight: 700,
            }}
          >
            Something went wrong
          </h1>
          <p
            style={{
              fontSize: "0.875rem",
              lineHeight: 1.6,
              color: "#475569",
              marginBottom: "1.25rem",
            }}
          >
            An unexpected error interrupted this page. Tap below to reload safely.
          </p>
          {error?.digest && (
            <p
              style={{
                fontSize: "0.75rem",
                fontFamily: "monospace",
                color: "#b91c1c",
                background: "#fef2f2",
                borderRadius: "0.5rem",
                padding: "0.5rem 0.75rem",
                marginBottom: "1.25rem",
              }}
            >
              Ref: {error.digest}
            </p>
          )}
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center" }}>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.location.reload();
                } else {
                  reset?.();
                }
              }}
              style={{
                background: "#0B5D2A",
                color: "#ffffff",
                border: "none",
                borderRadius: "0.625rem",
                padding: "0.625rem 1.25rem",
                fontSize: "0.875rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Reload Page
            </button>
            <a
              href="/"
              style={{
                background: "#f1f5f9",
                color: "#0f172a",
                borderRadius: "0.625rem",
                padding: "0.625rem 1.25rem",
                fontSize: "0.875rem",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
