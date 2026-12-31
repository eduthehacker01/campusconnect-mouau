import { ImageResponse } from "next/og";
import { getSiteHost } from "@/lib/constants/site";

export const runtime = "edge";
export const alt =
  "MOUAU Connect — Connecting People. Creating Opportunities. Building Communities.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          background:
            "radial-gradient(circle at 80% 10%, rgba(29,157,33,0.28), transparent 55%), #060c07",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top Brand Row */}
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "16px",
              background: "#1D9D21",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "28px",
              fontWeight: 800,
              color: "#ffffff",
            }}
          >
            MC
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: "28px", fontWeight: 700, color: "#ffffff" }}>
              MOUAU Connect
            </span>
            <span
              style={{
                fontSize: "15px",
                fontWeight: 600,
                letterSpacing: "0.14em",
                color: "#47bd4e",
                textTransform: "uppercase",
              }}
            >
              MOUAU · UMUDIKE · UMUAHIA
            </span>
          </div>
        </div>

        {/* Center Headline */}
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "56px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              maxWidth: "980px",
            }}
          >
            Connecting People.{" "}
            <span style={{ color: "#47bd4e" }}>Creating Opportunities.</span>{" "}
            Building Communities.
          </div>
          <div
            style={{
              fontSize: "24px",
              color: "#cbd5e1",
              maxWidth: "900px",
              lineHeight: 1.4,
            }}
          >
            Marketplace · Jobs & Internships · Events · Lodges · Services · Communities
          </div>
        </div>

        {/* Footer Pill */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "1px solid rgba(255,255,255,0.12)",
            paddingTop: "24px",
            fontSize: "18px",
            color: "#94a3b8",
          }}
        >
          <span>Explore freely — Register to participate</span>
          <span style={{ color: "#47bd4e", fontWeight: 600 }}>
            {getSiteHost()}
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
