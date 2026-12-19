/** Docs favicon derived from the OpenTrove mark (`next/og`, build time). */
import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #010094 0%, #261598 45%, #4F46E5 100%)",
          borderRadius: 14,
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
    ),
    { ...size },
  );
}
