import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

export interface ExportPdfOptions {
  element: HTMLElement;
  filename: string;
}

export interface ExportMultiPdfOptions {
  elements: HTMLElement[];
  filename: string;
}

export function sanitizePdfFilename(rawName: string, fallback = "hoa-don-ve-may-bay.pdf"): string {
  const cleaned = rawName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!cleaned) return fallback;
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

async function captureElementCanvas(element: HTMLElement): Promise<HTMLCanvasElement> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const cloneId = "pdf-export-target";
  const previousId = element.getAttribute("data-pdf-target");
  element.setAttribute("data-pdf-target", cloneId);

  try {
    return await html2canvas(element, {
      scale: 2.25,
      useCORS: true,
      allowTaint: false,
      backgroundColor: "#ffffff",
      windowWidth: 1024,
      logging: false,
      onclone: (clonedDoc) => {
        clonedDoc.documentElement.classList.remove("dark");

        const clonedTarget = clonedDoc.querySelector<HTMLElement>(
          `[data-pdf-target="${cloneId}"]`
        );
        if (!clonedTarget) return;

        // Enforce deterministic A4 desktop layout width regardless of current device viewport
        clonedTarget.style.width = "820px";
        clonedTarget.style.maxWidth = "820px";
        clonedTarget.style.boxShadow = "none";
        clonedTarget.style.backgroundColor = "#ffffff";

        clonedTarget.querySelectorAll<HTMLElement>(".no-print").forEach((el) => {
          el.style.display = "none";
        });
      },
    });
  } finally {
    if (previousId !== null) {
      element.setAttribute("data-pdf-target", previousId);
    } else {
      element.removeAttribute("data-pdf-target");
    }
  }
}

function addCanvasToPdfPage(pdf: jsPDF, canvas: HTMLCanvasElement): void {
  const imgData = canvas.toDataURL("image/png");
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const maxWidth = pageWidth - margin * 2;
  const maxHeight = pageHeight - margin * 2;

  const widthScale = maxWidth / canvas.width;
  const heightScale = maxHeight / canvas.height;
  const scale = Math.min(widthScale, heightScale);

  const renderWidth = canvas.width * scale;
  const renderHeight = canvas.height * scale;
  const offsetX = (pageWidth - renderWidth) / 2;
  const offsetY = margin;

  pdf.addImage(imgData, "PNG", offsetX, offsetY, renderWidth, renderHeight, undefined, "FAST");
}

export async function exportElementToPdf({ element, filename }: ExportPdfOptions): Promise<void> {
  const canvas = await captureElementCanvas(element);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  addCanvasToPdfPage(pdf, canvas);
  pdf.save(sanitizePdfFilename(filename));
}

export async function exportElementsToMultiPagePdf({
  elements,
  filename,
}: ExportMultiPdfOptions): Promise<void> {
  if (elements.length === 0) return;
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  for (let i = 0; i < elements.length; i++) {
    if (i > 0) {
      pdf.addPage("a4", "portrait");
    }
    const canvas = await captureElementCanvas(elements[i]);
    addCanvasToPdfPage(pdf, canvas);
  }

  pdf.save(sanitizePdfFilename(filename));
}

/**
 * Exports a rendered QRCodeSVG element to a crisp high-resolution PNG file.
 */
export async function downloadQrSvgAsPng(
  svgElement: SVGSVGElement,
  filename: string,
  size = 640
): Promise<void> {
  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(svgElement);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Không thể kết xuất ảnh mã QR."));
      image.src = url;
    });

    const padding = 48;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas không khả dụng.");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, padding, padding, size - padding * 2, size - padding * 2);

    const pngUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = pngUrl;
    const safeName = filename
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-|-$/g, "");
    link.download = safeName.toLowerCase().endsWith(".png") ? safeName : `${safeName || "vietqr"}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }
}
