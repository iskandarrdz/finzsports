import { apiFetch } from "./api";
import { t } from "./i18n";

/**
 * PDF receipts from /api/receipts. They need the login token, so we fetch them as a blob
 * instead of linking directly, then either save the file or print it from a hidden frame.
 *
 *   receipt("TXN-123", "download")   one transaction
 *   receipt(null, "print")           statement of every paid court booking
 *   receipt("TXN-123", "print", true)   staff: any member's or guest's receipt
 */
export async function receipt(txnID: string | null, mode: "download" | "print", staff = false): Promise<void> {
  const path = txnID ? `${staff ? "/admin" : ""}/receipts/${encodeURIComponent(txnID)}` : "/receipts";
  return pdfFile(`${path}?download=1`, txnID ? `FINZ-Receipt-${txnID}.pdf` : "FINZ-Booking-Statement.pdf", mode, t("Could not create the receipt. Please try again."));
}

/** Fetches any PDF from the API, then saves it or opens the print dialog. Throws with a message on failure. */
export async function pdfFile(path: string, fallbackName: string, mode: "download" | "print", failed: string): Promise<void> {
  const res = await apiFetch(path, { headers: { Accept: "application/pdf" } });

  if (!res.ok || !(res.headers.get("content-type") || "").includes("pdf")) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || failed);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const filename = /filename="?([^";]+)"?/.exec(res.headers.get("content-disposition") || "")?.[1]
    ?? fallbackName;

  if (mode === "download") {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }

  // Print: load the PDF into an invisible iframe and open the browser's print dialog
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  frame.src = url;
  frame.onload = () => {
    setTimeout(() => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch {
        window.open(url, "_blank"); // some browsers block printing PDFs in frames: open it instead
      }
    }, 300);
    setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000);
  };
  document.body.appendChild(frame);
}
