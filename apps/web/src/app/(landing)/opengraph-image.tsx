/**
 * Landing-specific OpenGraph card (1200x630): Deep Nebula styling with the
 * trust-as-infrastructure hero copy and the measured proof chips. Rendered
 * by `next/og` at build time; no runtime cost.
 */
import { ImageResponse } from "next/og";

export const alt =
  "opentrove — the open-source classifieds platform that treats trust as infrastructure";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function LandingOpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        background: "linear-gradient(135deg, #000008 0%, #080523 55%, #1A1652 100%)",
        color: "#F8FAFC",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <div
          style={{
            width: 60,
            height: 60,
            borderRadius: 18,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "linear-gradient(135deg, #010094 0%, #261598 45%, #4F46E5 100%)",
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 9999,
              border: "5px solid #FFFFFF",
            }}
          />
        </div>
        <div style={{ display: "flex", fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>
          opentrove
        </div>
        <div
          style={{
            display: "flex",
            marginLeft: 12,
            padding: "7px 16px",
            borderRadius: 9999,
            border: "1px solid rgba(255,255,255,0.25)",
            color: "#C7D2FE",
            fontSize: 20,
          }}
        >
          MIT · self-hosted · $0
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div
          style={{
            display: "flex",
            fontSize: 72,
            fontWeight: 700,
            letterSpacing: -3,
            lineHeight: 1.08,
            maxWidth: 980,
          }}
        >
          Trust as infrastructure for open marketplaces.
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          {["0.30 ms FTS P50", "94% trust accuracy", "25 MCP tools", "224 tests"].map((chip) => (
            <div
              key={chip}
              style={{
                display: "flex",
                padding: "10px 20px",
                borderRadius: 12,
                border: "1px solid rgba(0,231,255,0.4)",
                color: "#00E7FF",
                fontSize: 24,
              }}
            >
              {chip}
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ display: "flex", fontSize: 24, color: "#94A3B8" }}>
          opentrove-web.vercel.app/explore
        </div>
        <div style={{ display: "flex", fontSize: 24, color: "#475569" }}>/</div>
        <div style={{ display: "flex", fontSize: 24, color: "#94A3B8" }}>
          docs: opentrove-docs.vercel.app
        </div>
      </div>
    </div>,
    { ...size },
  );
}
