param(
  [Parameter(Mandatory = $true)]
  [string]$JobsJsonPath
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$csharp = @"
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public class CellResult {
    public int Col;
    public int Row;
    public int DrawX;
    public int DrawY;
    public int DrawW;
    public int DrawH;
}

public static class V4SheetPacker {
    private static bool IsMagentaBg(byte r, byte g, byte b) {
        int minRB = Math.Min(r, b);
        int rbDiff = Math.Abs(r - b);
        int dr = 255 - r;
        int db = 255 - b;
        int distSq = dr * dr + g * g + db * db;
        if (distSq < 105 * 105) return true;
        if (r > 135 && b > 135 && (minRB - g) >= 44 && rbDiff <= 72) return true;
        return false;
    }

    private static bool IsPureMagenta(byte r, byte g, byte b) {
        return r >= 188 && b >= 188 && g <= 88 && Math.Abs(r - b) <= 50;
    }

    public static List<CellResult> ProcessSheet(
        string inputPath, string outputPath, string qaCompositePath,
        int cols, int rows, int cellSize, int margin, bool punchHoles, int minSpeckle)
    {
        var results = new List<CellResult>();
        using (var srcBmp = new Bitmap(inputPath))
        using (var outSheet = new Bitmap(cols * cellSize, rows * cellSize, PixelFormat.Format32bppArgb))
        using (var outG = Graphics.FromImage(outSheet)) {
            outG.Clear(Color.Transparent);
            int srcCellW = srcBmp.Width / cols;
            int srcCellH = srcBmp.Height / rows;

            for (int r = 0; r < rows; r++) {
                for (int c = 0; c < cols; c++) {
                    int sx = c * srcCellW;
                    int sy = r * srcCellH;
                    int w = srcCellW;
                    int h = srcCellH;

                    using (var cell = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
                        using (var cg = Graphics.FromImage(cell)) {
                            cg.DrawImage(srcBmp, new Rectangle(0, 0, w, h), new Rectangle(sx, sy, w, h), GraphicsUnit.Pixel);
                        }

                        var rect = new Rectangle(0, 0, w, h);
                        var data = cell.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
                        int stride = data.Stride;
                        byte[] buf = new byte[stride * h];
                        Marshal.Copy(data.Scan0, buf, 0, buf.Length);

                        bool[] visited = new bool[w * h];
                        bool[] isBg = new bool[w * h];
                        var q = new Queue<int>();

                        Action<int, int> trySeed = (int x, int y) => {
                            int idx = y * w + x;
                            if (visited[idx]) return;
                            int off = y * stride + x * 4;
                            if (IsMagentaBg(buf[off + 2], buf[off + 1], buf[off])) {
                                visited[idx] = true;
                                isBg[idx] = true;
                                q.Enqueue(idx);
                            }
                        };

                        // Seed from all 4 cell border edges (3px thick)
                        for (int x = 0; x < w; x++) {
                            for (int t = 0; t < 3 && t < h; t++) {
                                trySeed(x, t);
                                trySeed(x, h - 1 - t);
                            }
                        }
                        for (int y = 0; y < h; y++) {
                            for (int t = 0; t < 3 && t < w; t++) {
                                trySeed(t, y);
                                trySeed(w - 1 - t, y);
                            }
                        }

                        // Seed pure-magenta enclosed pockets (windmill sails, blacksmith pavilion, bridge arch, grape trellis)
                        if (punchHoles) {
                            for (int y = 3; y < h - 3; y++) {
                                int rowOff = y * stride;
                                for (int x = 3; x < w - 3; x++) {
                                    int idx = y * w + x;
                                    if (visited[idx]) continue;
                                    int off = rowOff + x * 4;
                                    if (IsPureMagenta(buf[off + 2], buf[off + 1], buf[off])) {
                                        visited[idx] = true;
                                        isBg[idx] = true;
                                        q.Enqueue(idx);
                                    }
                                }
                            }
                        }

                        // 4-connected BFS flood fill
                        while (q.Count > 0) {
                            int cur = q.Dequeue();
                            int cx = cur % w;
                            int cy = cur / w;
                            for (int d = 0; d < 4; d++) {
                                int nx = cx + (d == 0 ? 1 : d == 1 ? -1 : 0);
                                int ny = cy + (d == 2 ? 1 : d == 3 ? -1 : 0);
                                if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                                int nidx = ny * w + nx;
                                if (visited[nidx]) continue;
                                int off = ny * stride + nx * 4;
                                if (IsMagentaBg(buf[off + 2], buf[off + 1], buf[off])) {
                                    visited[nidx] = true;
                                    isBg[nidx] = true;
                                    q.Enqueue(nidx);
                                }
                            }
                        }

                        // Clear background pixels
                        for (int y = 0; y < h; y++) {
                            int rowOff = y * stride;
                            for (int x = 0; x < w; x++) {
                                if (isBg[y * w + x]) {
                                    int off = rowOff + x * 4;
                                    buf[off] = 0; buf[off + 1] = 0; buf[off + 2] = 0; buf[off + 3] = 0;
                                }
                            }
                        }

                        // Aggressive 2-pass magenta edge defringe & warm sepia (#3B2116) despill
                        for (int pass = 0; pass < 2; pass++) {
                            var clearList = new List<int>();
                            for (int y = 0; y < h; y++) {
                                int rowOff = y * stride;
                                for (int x = 0; x < w; x++) {
                                    int off = rowOff + x * 4;
                                    if (buf[off + 3] == 0) continue;
                                    bool adjBg = false;
                                    for (int d = 0; d < 4; d++) {
                                        int nx = x + (d == 0 ? 1 : d == 1 ? -1 : 0);
                                        int ny = y + (d == 2 ? 1 : d == 3 ? -1 : 0);
                                        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                                            if (buf[ny * stride + nx * 4 + 3] == 0) { adjBg = true; break; }
                                        }
                                    }
                                    if (!adjBg) continue;
                                    byte bb = buf[off], gg = buf[off + 1], rr = buf[off + 2];
                                    int minRB = Math.Min(rr, bb);
                                    int rbDiff = Math.Abs(rr - bb);
                                    if ((rr - gg) > 20 && (bb - gg) > 20) {
                                        if ((minRB - gg) >= 34 && rbDiff <= 85) {
                                            clearList.Add(off);
                                        } else {
                                            // Clamp magenta bleed to warm dark sepia outline (#3B2116)
                                            buf[off + 2] = (byte)Math.Min((int)rr, Math.Max(59, gg + 20));
                                            buf[off + 1] = (byte)Math.Max((int)gg, 33);
                                            buf[off]     = (byte)Math.Min((int)bb, Math.Max(22, gg + 8));
                                        }
                                    }
                                }
                            }
                            foreach (int off in clearList) {
                                buf[off] = 0; buf[off + 1] = 0; buf[off + 2] = 0; buf[off + 3] = 0;
                            }
                        }

                        // Remove tiny isolated JPEG dust speckles (< minSpeckle px)
                        if (minSpeckle > 0) {
                            bool[] compVis = new bool[w * h];
                            var compPixels = new List<int>();
                            var cq = new Queue<int>();
                            for (int y = 0; y < h; y++) {
                                for (int x = 0; x < w; x++) {
                                    int idx = y * w + x;
                                    if (compVis[idx] || buf[y * stride + x * 4 + 3] == 0) continue;
                                    compPixels.Clear();
                                    cq.Clear();
                                    compVis[idx] = true;
                                    cq.Enqueue(idx);
                                    while (cq.Count > 0) {
                                        int cur = cq.Dequeue();
                                        compPixels.Add(cur);
                                        int cx = cur % w, cy = cur / w;
                                        for (int d = 0; d < 4; d++) {
                                            int nx = cx + (d == 0 ? 1 : d == 1 ? -1 : 0);
                                            int ny = cy + (d == 2 ? 1 : d == 3 ? -1 : 0);
                                            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
                                            int nidx = ny * w + nx;
                                            if (!compVis[nidx] && buf[ny * stride + nx * 4 + 3] > 0) {
                                                compVis[nidx] = true;
                                                cq.Enqueue(nidx);
                                            }
                                        }
                                    }
                                    if (compPixels.Count < minSpeckle) {
                                        foreach (int p in compPixels) {
                                            int px = p % w, py = p / w;
                                            int off = py * stride + px * 4;
                                            buf[off] = 0; buf[off + 1] = 0; buf[off + 2] = 0; buf[off + 3] = 0;
                                        }
                                    }
                                }
                            }
                        }

                        // Tight bbox
                        int minX = w, minY = h, maxX = -1, maxY = -1;
                        for (int y = 0; y < h; y++) {
                            int rowOff = y * stride;
                            for (int x = 0; x < w; x++) {
                                if (buf[rowOff + x * 4 + 3] > 0) {
                                    if (x < minX) minX = x;
                                    if (y < minY) minY = y;
                                    if (x > maxX) maxX = x;
                                    if (y > maxY) maxY = y;
                                }
                            }
                        }

                        Marshal.Copy(buf, 0, data.Scan0, buf.Length);
                        cell.UnlockBits(data);

                        if (maxX < minX || maxY < minY) {
                            results.Add(new CellResult { Col = c, Row = r, DrawX = 0, DrawY = 0, DrawW = 0, DrawH = 0 });
                            continue;
                        }

                        int cw = maxX - minX + 1;
                        int ch = maxY - minY + 1;
                        int inner = Math.Max(4, cellSize - margin * 2);
                        double scale = Math.Min((double)inner / cw, (double)inner / ch);
                        int tw = Math.Max(1, (int)Math.Round(cw * scale));
                        int th = Math.Max(1, (int)Math.Round(ch * scale));

                        using (var down = new Bitmap(tw, th, PixelFormat.Format32bppArgb)) {
                            using (var dg = Graphics.FromImage(down)) {
                                dg.CompositingMode = CompositingMode.SourceCopy;
                                dg.CompositingQuality = CompositingQuality.HighQuality;
                                dg.InterpolationMode = InterpolationMode.HighQualityBicubic;
                                dg.PixelOffsetMode = PixelOffsetMode.HighQuality;
                                using (var ia = new ImageAttributes()) {
                                    ia.SetWrapMode(WrapMode.TileFlipXY);
                                    dg.DrawImage(cell, new Rectangle(0, 0, tw, th), minX, minY, cw, ch, GraphicsUnit.Pixel, ia);
                                }
                            }

                            // Crisp pixel-art alpha threshold + final edge magenta despill
                            var drect = new Rectangle(0, 0, tw, th);
                            var ddata = down.LockBits(drect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
                            int dstride = ddata.Stride;
                            byte[] dbuf = new byte[dstride * th];
                            Marshal.Copy(ddata.Scan0, dbuf, 0, dbuf.Length);
                            // Crisp pixel-art alpha threshold
                            for (int y = 0; y < th; y++) {
                                int rowOff = y * dstride;
                                for (int x = 0; x < tw; x++) {
                                    int off = rowOff + x * 4;
                                    if (dbuf[off + 3] < 118) {
                                        dbuf[off] = 0; dbuf[off + 1] = 0; dbuf[off + 2] = 0; dbuf[off + 3] = 0;
                                    } else {
                                        dbuf[off + 3] = 255;
                                    }
                                }
                            }
                            // Final edge-only magenta despill (preserves vibrant interior purples like grapes!)
                            for (int y = 0; y < th; y++) {
                                int rowOff = y * dstride;
                                for (int x = 0; x < tw; x++) {
                                    int off = rowOff + x * 4;
                                    if (dbuf[off + 3] == 0) continue;
                                    bool adjZero = (x == 0 || x == tw - 1 || y == 0 || y == th - 1);
                                    if (!adjZero) {
                                        adjZero = (dbuf[off - 4 + 3] == 0 || dbuf[off + 4 + 3] == 0 ||
                                                   dbuf[(y - 1) * dstride + x * 4 + 3] == 0 ||
                                                   dbuf[(y + 1) * dstride + x * 4 + 3] == 0);
                                    }
                                    if (!adjZero) continue;
                                    byte bb = dbuf[off], gg = dbuf[off + 1], rr = dbuf[off + 2];
                                    if ((rr - gg) > 22 && (bb - gg) > 22 && Math.Abs(rr - bb) <= 75) {
                                        dbuf[off + 2] = (byte)Math.Min((int)rr, Math.Max(59, gg + 18));
                                        dbuf[off + 1] = (byte)Math.Max((int)gg, 33);
                                        dbuf[off]     = (byte)Math.Min((int)bb, Math.Max(22, gg + 8));
                                    }
                                }
                            }
                            Marshal.Copy(dbuf, 0, ddata.Scan0, dbuf.Length);
                            down.UnlockBits(ddata);

                            // Anchor bottom-center inside uniform cell with margin!
                            int dx = c * cellSize + (cellSize - tw) / 2;
                            int dy = r * cellSize + (cellSize - margin - th);
                            outG.DrawImageUnscaled(down, dx, dy);
                            results.Add(new CellResult {
                                Col = c, Row = r,
                                DrawX = dx - c * cellSize,
                                DrawY = dy - r * cellSize,
                                DrawW = tw, DrawH = th
                            });
                        }
                    }
                }
            }

            outSheet.Save(outputPath, ImageFormat.Png);

            // Optional QA composite on dark meadow green + twilight split background to verify zero pink halo!
            if (!string.IsNullOrEmpty(qaCompositePath)) {
                using (var qa = new Bitmap(outSheet.Width, outSheet.Height, PixelFormat.Format32bppArgb))
                using (var qg = Graphics.FromImage(qa)) {
                    qg.Clear(Color.FromArgb(255, 72, 114, 52)); // meadow green
                    using (var nightBrush = new SolidBrush(Color.FromArgb(255, 28, 36, 62))) {
                        qg.FillRectangle(nightBrush, outSheet.Width / 2, 0, outSheet.Width / 2, outSheet.Height);
                    }
                    qg.DrawImageUnscaled(outSheet, 0, 0);
                    qa.Save(qaCompositePath, ImageFormat.Png);
                }
            }
        }
        return results;
    }
}
"@

Add-Type -TypeDefinition $csharp -ReferencedAssemblies System.Drawing

$jobs = Get-Content -LiteralPath $JobsJsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($job in $jobs) {
  $outDir = Split-Path -Parent $job.output
  New-Item -ItemType Directory -Force -Path $outDir | Out-Null
  if ($job.qaOutput) {
    $qaDir = Split-Path -Parent $job.qaOutput
    New-Item -ItemType Directory -Force -Path $qaDir | Out-Null
  }
  $res = [V4SheetPacker]::ProcessSheet(
    $job.input, $job.output, [string]$job.qaOutput,
    [int]$job.cols, [int]$job.rows, [int]$job.cellSize,
    [int]$job.margin, [bool]$job.punchHoles, [int]$job.minSpeckle
  )
  Write-Output "=== $($job.name) -> $($job.output) ($($job.cols * $job.cellSize)x$($job.rows * $job.cellSize)) ==="
  foreach ($cr in $res) {
    Write-Output "  [$($cr.Col),$($cr.Row)] content=(x:$($cr.DrawX), y:$($cr.DrawY), w:$($cr.DrawW), h:$($cr.DrawH))"
  }
}
