import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Classy Mart";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Brand-name-only default share image (no fonts or images fetched, no dependency).
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#111111",
          color: "#f5f1e8",
        }}
      >
        <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: 4 }}>Classy Mart</div>
        <div style={{ fontSize: 36, marginTop: 24, color: "#b9b2a3" }}>Clothing in Bangladesh</div>
      </div>
    ),
    size
  );
}
