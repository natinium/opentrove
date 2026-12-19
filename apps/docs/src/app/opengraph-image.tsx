/**
 * Build-time OpenGraph card (1200x630) for the docs portal, Deep Nebula brand.
 */
import { ImageResponse } from "next/og";

export const alt = "opentrove docs — guides, API reference, MCP, and skills";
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
            opentrove docs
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
              fontSize: 72,
              fontWeight: 700,
              letterSpacing: -3,
              lineHeight: 1.15,
            }}
          >
            Every guide, endpoint, and tool — documented.
          </div>
          <div style={{ display: "flex", fontSize: 32, color: "#A5B4FC" }}>
            Quick-start · Architecture · Interactive OpenAPI reference · MCP · Agent skills ·
            llms.txt
          </div>
        </div>

        <div style={{ display: "flex", fontSize: 26, color: "#94A3B8" }}>
          opentrove-docs.vercel.app/docs
        </div>
      </div>
    ),
    { ...size },
  );
}
