"use client";

export interface ClientPdfAnalysis {
  pageCount: number;
  coverBlob: Blob | null;
  coverDataUrl: string | null;
}

export async function analyzePdfInBrowser(
  file: File
): Promise<ClientPdfAnalysis> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  let coverBlob: Blob | null = null;
  let coverDataUrl: string | null = null;

  try {
    const page = await pdf.getPage(1);
    const unscaledViewport = page.getViewport({ scale: 1 });
    const targetWidth = 560;
    const scale = Math.min(2, Math.max(0.5, targetWidth / unscaledViewport.width));
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d");

    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      coverDataUrl = canvas.toDataURL("image/png", 0.9);
      coverBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((blob) => resolve(blob), "image/png", 0.9)
      );
    }
  } catch (err) {
    console.warn("Could not render PDF page 1 preview in browser:", err);
  } finally {
    await pdf.destroy();
  }

  return { pageCount, coverBlob, coverDataUrl };
}
