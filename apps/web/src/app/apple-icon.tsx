/** Apple touch icon (180x180), same OpenTrove mark as the app icon. */
import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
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
        }}
      >
        <div
          style={{
            width: 92,
            height: 92,
            borderRadius: 9999,
            border: "15px solid #FFFFFF",
          }}
        />
      </div>
    ),
    { ...size },
  );
}
