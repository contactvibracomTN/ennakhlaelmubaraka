import { ImageResponse } from "next/og";
import { siteConfig } from "@/lib/config/site.config";

/**
 * OpenGraph/Twitter share image (1200×630), Latin-only on purpose: the
 * bundled default font cannot shape Arabic. Only the four colours of the
 * official palette are used — no gradient, no derived tint, no invented
 * tagline and no generated logo. The official logo is never redrawn.
 *
 * Placed under `[locale]` so it inherits that layout's `metadataBase`:
 * social crawlers then receive the production domain instead of localhost.
 */
export const alt = "Al Nakhlah Al Mubarakah — Premium Dates";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const palette = {
  cream: "#F7F4EB",
  emerald: "#163E2B",
  gold: "#D4B376",
  charcoal: "#1A1A1A",
} as const;

export default async function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: palette.cream,
        color: palette.emerald,
      }}
    >
      <div style={{ fontSize: 68, letterSpacing: 1, textAlign: "center" }}>
        {siteConfig.brand.nameEn}
      </div>
      <div
        style={{
          marginTop: 32,
          width: 72,
          height: 4,
          background: palette.gold,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: 56,
          fontSize: 26,
          color: palette.charcoal,
        }}
      >
        {`${siteConfig.address.mapLabelEn} — Madinah, Saudi Arabia`}
      </div>
    </div>,
    size,
  );
}
