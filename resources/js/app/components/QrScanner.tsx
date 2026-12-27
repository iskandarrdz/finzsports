import { useEffect, useRef, useState } from "react";
import { SwitchCamera } from "lucide-react";
import { Modal } from "./admin";
import { Notice, Spinner, btn } from "./brand";
import { t } from "../i18n";

const SCAN_EVERY = 100; // ms between reads
const MAX_SIDE = 800;   // pictures are shrunk to this before reading, so phones stay fast

const cameraError = (e: unknown) => {
  const name = (e as DOMException)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return t("Camera access is blocked. Allow the camera for this site in your browser settings, then try again.");
  if (name === "NotFoundError" || name === "OverconstrainedError") return t("No camera found on this device.");
  if (name === "NotReadableError") return t("The camera is being used by another app. Close it and try again.");
  return t("Could not start the camera.");
};

/**
 * Reads a QR code with this device's camera (needs HTTPS or localhost). Nothing is recorded or
 * uploaded: frames are read in the browser. `onScan` returns an error message to keep scanning,
 * or null when the code is accepted. The camera is switched off when this closes.
 */
export function QrScanner({ title, hint, onScan, onClose }: {
  title: string; hint: string; onScan: (text: string) => string | null; onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const [cameras, setCameras] = useState<string[]>([]);
  const [cameraId, setCameraId] = useState<string | null>(null); // null = back camera if there is one
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [error, setError] = useState("");     // the camera can't be used
  const [warning, setWarning] = useState(""); // the camera works, but that was the wrong QR code
  const activeId = useRef<string | undefined>(undefined);

  useEffect(() => {
    let closed = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout>;
    setReady(false);
    setError("");

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        const video = { width: { ideal: 1280 }, height: { ideal: 720 } };
        const [{ default: jsQR }, opened] = await Promise.all([
          import("jsqr"), // only downloaded when staff open the scanner
          navigator.mediaDevices.getUserMedia({
            audio: false,
            video: cameraId ? { ...video, deviceId: { exact: cameraId } } : { ...video, facingMode: { ideal: "environment" } },
          }).then((s) => {
            stream = s;
            if (closed) s.getTracks().forEach((track) => track.stop()); // closed while asking for permission
            return s;
          }),
        ]);
        const el = videoRef.current;
        if (closed || !el) return;

        const track = opened.getVideoTracks()[0];
        track.onended = () => !closed && setError(t("The camera stopped. Try again."));
        const settings = track.getSettings();
        activeId.current = settings.deviceId;
        setMirrored(settings.facingMode !== "environment"); // laptop / selfie cameras feel natural as a mirror
        el.srcObject = opened;
        await el.play();
        if (closed) return;
        setReady(true);

        // Camera names are only listed after permission is given
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (closed) return;
        setCameras(devices.filter((d) => d.kind === "videoinput").map((d) => d.deviceId));

        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        let closeUp = false; // take turns: the whole picture, then its middle in full detail (small or far codes)
        const read = () => {
          if (closed) return;
          if (el.videoWidth) {
            const side = Math.min(el.videoWidth, el.videoHeight);
            const [w, h] = closeUp ? [side, side] : [el.videoWidth, el.videoHeight];
            closeUp = !closeUp;
            const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
            canvas.width = Math.round(w * scale);
            canvas.height = Math.round(h * scale);
            ctx.drawImage(el, (el.videoWidth - w) / 2, (el.videoHeight - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
            const text = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data.trim();
            if (text) {
              const problem = onScanRef.current(text);
              if (problem === null) { closed = true; navigator.vibrate?.(80); return; }
              setWarning(problem);
            }
          }
          timer = setTimeout(read, SCAN_EVERY);
        };
        read();
      } catch (e) {
        stream?.getTracks().forEach((track) => track.stop());
        if (!closed) setError(cameraError(e));
      }
    })();

    return () => {
      closed = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [cameraId, attempt]);

  const switchCamera = () => {
    const now = cameras.indexOf(activeId.current ?? "");
    setCameraId(cameras[(now + 1) % cameras.length]);
  };

  return (
    <Modal title={title} subtitle={hint} onClose={onClose} footer={<>
      {error && <button type="button" onClick={() => setAttempt((n) => n + 1)} className={`${btn.primary} px-5 py-2.5 font-bold`}>{t("Try Again")}</button>}
      {!error && cameras.length > 1 && (
        <button type="button" onClick={switchCamera} className={`${btn.ghost} py-2.5 font-semibold`}><SwitchCamera size={18} /> {t("Switch camera")}</button>
      )}
      <button type="button" onClick={onClose} className={`${btn.ghost} py-2.5 font-semibold`}>{t("Cancel")}</button>
    </>}>
      {error ? <Notice tone="error">{error}</Notice> : (
        <div className="relative aspect-square max-h-[55dvh] mx-auto rounded-2xl overflow-hidden bg-black">
          <video ref={videoRef} muted playsInline className={`w-full h-full object-cover ${mirrored ? "-scale-x-100" : ""}`} />
          {ready
            ? <div className="absolute inset-[15%] rounded-2xl border-4 border-brand-primary pointer-events-none" />
            : <div className="absolute inset-0 flex items-center justify-center text-white"><Spinner label={t("Starting camera...")} /></div>}
        </div>
      )}
      {warning && !error && <Notice tone="error">{warning}</Notice>}
    </Modal>
  );
}
