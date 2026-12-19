/**
 * Build-time OpenGraph card (1200x630) for social previews of the storefront.
 * Rendered by `next/og` with the Deep Nebula brand palette; no runtime cost.
 */
import { ImageResponse } from "next/og";

export const alt = "opentrove — open-source peer-to-peer classifieds";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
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
              width: 64,
              height: 64,
              borderRadius: 18,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "linear-gradient(135deg, #010094 0%, #261598 45%, #4F46E5 100%)",
            }}
          >
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: 9999,
                border: "5px solid #FFFFFF",
              }}
            />
          </div>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>
            opentrove
          </div>
          <div
            style={{
              display: "flex",
              marginLeft: 16,
              padding: "8px 18px",
              borderRadius: 9999,
              border: "1px solid rgba(0,231,255,0.45)",
              color: "#00E7FF",
              fontSize: 22,
            }}
          >
            open source · MIT
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ display: "flex", width: 220, height: 10, borderRadius: 9999 }}>
            <div
              style={{
                width: "100%",
                height: "100%",
                borderRadius: 9999,
                background: "linear-gradient(90deg, #00E7FF 0%, #7548D2 100%)",
              }}
            />
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 78,
              fontWeight: 700,
              letterSpacing: -3,
              lineHeight: 1.1,
            }}
          >
            Open-source local commerce, refined.
          </div>
          <div style={{ display: "flex", fontSize: 32, color: "#A5B4FC" }}>
            P2P classifieds with hybrid Postgres search, a trust engine, and a dual-role MCP server.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ display: "flex", fontSize: 26, color: "#94A3B8" }}>
            opentrove-web.vercel.app
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#475569" }}>·</div>
          <div style={{ display: "flex", fontSize: 26, color: "#94A3B8" }}>
            docs: opentrove-docs.vercel.app/docs
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
