import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const BRAND_LOGO = path.resolve(process.cwd(), "public", "brand", "logo.jpg");
const OUT_DIR = path.resolve(process.cwd(), "public", "icons");
fs.mkdirSync(OUT_DIR, { recursive: true });

if (process.platform === "win32") {
  const psScript = [
    "Add-Type -AssemblyName System.Drawing;",
    `$src = [System.Drawing.Bitmap]::FromFile('${BRAND_LOGO.replace(/\\/g, "\\\\")}');`,
    "function Resize-Bmp($bmp, $w, $h, $bg) {",
    "  $d = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb);",
    "  $g = [System.Drawing.Graphics]::FromImage($d);",
    "  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic;",
    "  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality;",
    "  if ($bg) { $g.Clear($bg); }",
    "  $g.DrawImage($bmp, 0, 0, $w, $h);",
    "  $g.Dispose();",
    "  return $d;",
    "}",
    "$i512 = Resize-Bmp $src 512 512 ([System.Drawing.Color]::White);",
    `$i512.Save('${path.join(OUT_DIR, "icon-512.png").replace(/\\/g, "\\\\")}', [System.Drawing.Imaging.ImageFormat]::Png);`,
    "$i512.Dispose();",
    "$i192 = Resize-Bmp $src 192 192 ([System.Drawing.Color]::White);",
    `$i192.Save('${path.join(OUT_DIR, "icon-192.png").replace(/\\/g, "\\\\")}', [System.Drawing.Imaging.ImageFormat]::Png);`,
    "$i192.Dispose();",
    "$i180 = Resize-Bmp $src 180 180 ([System.Drawing.Color]::White);",
    `$i180.Save('${path.join(OUT_DIR, "apple-touch-icon.png").replace(/\\/g, "\\\\")}', [System.Drawing.Imaging.ImageFormat]::Png);`,
    "$i180.Dispose();",
    "$m512 = New-Object System.Drawing.Bitmap(512, 512);",
    "$gm = [System.Drawing.Graphics]::FromImage($m512);",
    "$gm.Clear([System.Drawing.Color]::White);",
    "$gm.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic;",
    "$inner = 410;",
    "$pad = [int]((512 - $inner) / 2);",
    "$gm.DrawImage($src, $pad, $pad, $inner, $inner);",
    "$gm.Dispose();",
    `$m512.Save('${path.join(OUT_DIR, "icon-maskable-512.png").replace(/\\/g, "\\\\")}', [System.Drawing.Imaging.ImageFormat]::Png);`,
    "$m512.Dispose();",
    "$src.Dispose();",
  ].join(" ");

  execSync(`powershell -NoProfile -Command "${psScript}"`, { stdio: "inherit" });
  console.log("PWA brand icons successfully generated from brand master logo.");
} else {
  console.log("Pre-generated brand icons available in public/icons/");
}
