import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import jsQR from "jsqr";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  SwitchCamera,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BANKS } from "@/data/banks";
import { parseVietQrPayload, type ParsedVietQrPayee } from "@/lib/vietqr-parser";

interface QrScannerDialogProps {
  open: boolean;
  onClose: () => void;
  onImportPayee: (payee: ParsedVietQrPayee) => void;
}

type CameraStatus = "initializing" | "scanning" | "error" | "paused";

const MAX_QR_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_RASTER_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "image/bmp",
]);

export function QrScannerDialog({ open, onClose, onImportPayee }: QrScannerDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanTimeRef = useRef<number>(0);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("initializing");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [decodedPayee, setDecodedPayee] = useState<ParsedVietQrPayee | null>(null);
  const [unrecognizedText, setUnrecognizedText] = useState<string>("");
  const [manualPayload, setManualPayload] = useState<string>("");
  const [showManualInput, setShowManualInput] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    stopCamera();
    setDecodedPayee(null);
    setUnrecognizedText("");
    setManualPayload("");
    setShowManualInput(false);
    onCloseRef.current();
  }, [stopCamera]);

  const handleDecodedRawText = useCallback(
    (rawText: string) => {
      const parsed = parseVietQrPayload(rawText);
      stopCamera();
      setCameraStatus("paused");
      if (parsed) {
        setUnrecognizedText("");
        setDecodedPayee(parsed);
      } else {
        setDecodedPayee(null);
        setUnrecognizedText(rawText);
      }
    },
    [stopCamera]
  );

  const startScanningLoop = useCallback(() => {
    const scanFrame = (timestamp: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !streamRef.current) return;

      if (
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        timestamp - lastScanTimeRef.current >= 120
      ) {
        lastScanTimeRef.current = timestamp;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "attemptBoth",
          });
          if (qrResult?.data) {
            handleDecodedRawText(qrResult.data);
            return;
          }
        }
      }

      rafRef.current = requestAnimationFrame(scanFrame);
    };

    rafRef.current = requestAnimationFrame(scanFrame);
  }, [handleDecodedRawText]);

  const startCamera = useCallback(
    async (deviceId?: string) => {
      stopCamera();
      setDecodedPayee(null);
      setUnrecognizedText("");
      setErrorMessage("");
      setCameraStatus("initializing");

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraStatus("error");
        setErrorMessage(
          "Trình duyệt không hỗ trợ truy cập camera trực tiếp. Bạn có thể tải ảnh mã QR từ máy."
        );
        return;
      }

      try {
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = allDevices.filter((d) => d.kind === "videoinput");
          setDevices(videoInputs);
          const activeTrack = stream.getVideoTracks()[0];
          const activeDeviceId = activeTrack?.getSettings()?.deviceId;
          if (activeDeviceId) {
            setSelectedDeviceId(activeDeviceId);
          }
        } catch {
          // Ignore device enumeration errors
        }

        setCameraStatus("scanning");
        startScanningLoop();
      } catch (err) {
        stopCamera();
        setCameraStatus("error");
        const errorName = err instanceof DOMException ? err.name : "";
        if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") {
          setErrorMessage(
            "Quyền truy cập camera bị từ chối. Vui lòng cấp quyền camera cho trình duyệt hoặc tải ảnh QR từ máy."
          );
        } else if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
          setErrorMessage(
            "Không tìm thấy thiết bị camera. Bạn vẫn có thể tải ảnh mã QR hoặc dán chuỗi VietQR."
          );
        } else if (errorName === "NotReadableError" || errorName === "TrackStartError") {
          setErrorMessage(
            "Camera đang được ứng dụng khác sử dụng. Vui lòng đóng ứng dụng đó rồi thử lại."
          );
        } else {
          setErrorMessage(
            "Không thể khởi động camera. Vui lòng thử lại hoặc tải ảnh mã QR từ thiết bị."
          );
        }
      }
    },
    [startScanningLoop, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const initTimer = window.setTimeout(() => {
      setManualPayload("");
      setShowManualInput(false);
      void startCamera();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(initTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      stopCamera();
    };
  }, [open, startCamera, stopCamera, handleClose]);

  const handleSwitchCamera = () => {
    if (devices.length < 2) return;
    const currentIdx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
    const nextIdx = (currentIdx + 1) % devices.length;
    const nextDevice = devices[nextIdx];
    if (nextDevice) {
      setSelectedDeviceId(nextDevice.deviceId);
      void startCamera(nextDevice.deviceId);
    }
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_QR_IMAGE_BYTES) {
      setCameraStatus("error");
      setErrorMessage("Tệp ảnh vượt quá 10 MB. Vui lòng chọn ảnh có dung lượng nhỏ hơn.");
      return;
    }

    if (file.type && !ALLOWED_RASTER_IMAGE_TYPES.has(file.type.toLowerCase())) {
      setCameraStatus("error");
      setErrorMessage("Chỉ hỗ trợ ảnh PNG, JPG, WEBP, GIF hoặc BMP.");
      return;
    }

    const imgUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = canvasRef.current || document.createElement("canvas");
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: "attemptBoth",
        });

        if (qrResult?.data) {
          handleDecodedRawText(qrResult.data);
        } else {
          stopCamera();
          setDecodedPayee(null);
          setUnrecognizedText("");
          setErrorMessage("Không tìm thấy mã QR hợp lệ trong ảnh đã chọn.");
          setCameraStatus("error");
        }
      } finally {
        URL.revokeObjectURL(imgUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(imgUrl);
      setCameraStatus("error");
      setErrorMessage("Không thể đọc tệp ảnh đã chọn.");
    };
    img.src = imgUrl;
  };

  const matchedBank = useMemo(
    () => (decodedPayee ? BANKS.find((b) => b.code === decodedPayee.bankCode) : undefined),
    [decodedPayee]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-[2px] sm:p-5"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-title"
    >
      <div
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#CBD7E4] bg-white shadow-2xl dark:border-gray-700 dark:bg-gray-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#E3EAF2] px-5 py-3.5 dark:border-gray-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF5FC] text-[#005BAC] dark:bg-blue-950/60 dark:text-blue-400">
              <ScanLine className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="qr-scanner-title"
                className="truncate text-sm font-bold text-[#0F172A] dark:text-gray-100"
              >
                Quét mã VietQR bằng camera
              </h2>
              <p className="truncate text-xs text-[#64748B] dark:text-gray-400">
                Kiểm tra CRC-16 và nhập nhanh ngân hàng, số tài khoản thụ hưởng
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng máy quét QR"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F7F9FC] hover:text-[#0F172A] dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <canvas ref={canvasRef} className="hidden" />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
            onChange={handleImageUpload}
            className="hidden"
          />

          {decodedPayee ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 dark:border-green-900/50 dark:bg-green-950/30">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#15803D] dark:text-green-400">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Đã nhận diện thông tin VietQR
                  </span>
                  {decodedPayee.crcValid && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      CRC-16 hợp lệ
                    </span>
                  )}
                </div>

                <dl className="mt-3 divide-y divide-[#DCFCE7] text-xs dark:divide-green-900/40">
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[#475569] dark:text-gray-400">Ngân hàng</dt>
                    <dd className="flex items-center gap-2 font-semibold text-[#0F172A] dark:text-gray-100">
                      {matchedBank?.logo && (
                        <img src={matchedBank.logo} alt="" className="h-5 w-5 object-contain" />
                      )}
                      <span>{matchedBank?.name || decodedPayee.bankCode}</span>
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-[#475569] dark:text-gray-400">Số tài khoản</dt>
                    <dd className="font-mono font-bold text-[#002855] dark:text-blue-300 tabular-nums">
                      {decodedPayee.accountNumber}
                    </dd>
                  </div>
                  {decodedPayee.accountName && (
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[#475569] dark:text-gray-400">Chủ tài khoản</dt>
                      <dd className="font-semibold text-[#0F172A] dark:text-gray-100">
                        {decodedPayee.accountName}
                      </dd>
                    </div>
                  )}
                  {decodedPayee.amount && (
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[#475569] dark:text-gray-400">Số tiền</dt>
                      <dd className="font-mono font-semibold text-[#005BAC] dark:text-blue-400 tabular-nums">
                        {decodedPayee.amount} VNĐ
                      </dd>
                    </div>
                  )}
                  {decodedPayee.message && (
                    <div className="flex items-center justify-between gap-3 py-2">
                      <dt className="text-[#475569] dark:text-gray-400">Nội dung CK</dt>
                      <dd className="truncate max-w-[260px] font-medium text-[#0F172A] dark:text-gray-100">
                        {decodedPayee.message}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="flex items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void startCamera(selectedDeviceId || undefined)}
                  className="h-10 flex-1 rounded-lg border-[#CBD7E4] text-xs font-medium dark:border-gray-700 whitespace-nowrap"
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Quét lại
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    onImportPayee(decodedPayee);
                    handleClose();
                  }}
                  className="h-10 flex-1 rounded-lg bg-[#002855] text-xs font-semibold text-white hover:bg-[#004B87] dark:bg-blue-700 dark:hover:bg-blue-600 whitespace-nowrap"
                >
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                  Áp dụng thông tin
                </Button>
              </div>
            </div>
          ) : unrecognizedText ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800/50 dark:bg-amber-950/30">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Mã QR không đúng chuẩn VietQR EMVCo hoặc sai mã kiểm tra CRC-16</span>
                </div>
                <p className="mt-2 break-all rounded-md bg-white/80 p-2.5 font-mono text-[11px] text-[#334155] dark:bg-gray-900/60 dark:text-gray-300">
                  {unrecognizedText}
                </p>
              </div>

              <Button
                type="button"
                onClick={() => void startCamera(selectedDeviceId || undefined)}
                className="h-10 w-full rounded-lg bg-[#002855] text-xs font-semibold text-white hover:bg-[#004B87] dark:bg-blue-700 dark:hover:bg-blue-600 whitespace-nowrap"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Quét mã QR khác
              </Button>
            </div>
          ) : (
            <>
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#CBD7E4] bg-slate-950 dark:border-gray-700">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={`h-full w-full object-cover ${
                    cameraStatus === "scanning" ? "opacity-100" : "opacity-0"
                  }`}
                />

                {cameraStatus === "scanning" && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="relative h-48 w-48 rounded-lg border border-white/40 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]">
                      <span className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-md border-l-2 border-t-2 border-[#FFD700]" />
                      <span className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-md border-r-2 border-t-2 border-[#FFD700]" />
                      <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-[#FFD700]" />
                      <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-[#FFD700]" />
                    </div>
                  </div>
                )}

                {cameraStatus === "initializing" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
                    <Loader2 className="h-7 w-7 animate-spin text-[#FFD700]" />
                    <p className="text-xs font-medium text-white/90">
                      Đang khởi động camera...
                    </p>
                  </div>
                )}

                {cameraStatus === "error" && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
                    <Camera className="h-9 w-9 text-slate-400" />
                    <p className="max-w-xs text-xs leading-relaxed text-slate-200">
                      {errorMessage}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void startCamera(selectedDeviceId || undefined)}
                      className="h-8 rounded-lg bg-white/15 px-3 text-xs font-medium text-white hover:bg-white/25 whitespace-nowrap"
                    >
                      <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                      Thử lại camera
                    </Button>
                  </div>
                )}

                {devices.length > 1 && cameraStatus === "scanning" && (
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    aria-label="Đổi camera"
                    className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/75 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-900 whitespace-nowrap"
                  >
                    <SwitchCamera className="h-3.5 w-3.5" />
                    Đổi camera
                  </button>
                )}
              </div>

              <p className="text-center text-xs text-[#64748B] dark:text-gray-400">
                Đưa mã VietQR vào giữa khung hình để tự động đọc và xác thực CRC-16.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 flex-1 rounded-lg border-[#CBD7E4] text-xs font-medium text-[#002855] hover:bg-[#F2F7FC] dark:border-gray-700 dark:text-blue-300 dark:hover:bg-gray-800 whitespace-nowrap"
                >
                  <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
                  Tải ảnh QR từ máy
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowManualInput((prev) => !prev)}
                  className="h-9 rounded-lg border-[#CBD7E4] px-3 text-xs font-medium text-[#475569] hover:bg-[#F7F9FC] dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800 whitespace-nowrap"
                >
                  Dán chuỗi VietQR
                </Button>
              </div>

              {showManualInput && (
                <div className="flex items-center gap-2 rounded-lg border border-[#E3EAF2] bg-[#F7F9FC] p-2.5 dark:border-gray-800 dark:bg-gray-800/50">
                  <Input
                    value={manualPayload}
                    onChange={(e) => setManualPayload(e.target.value)}
                    placeholder="Dán chuỗi EMV VietQR hoặc URL img.vietqr.io..."
                    className="h-8 rounded-md border-[#CBD7E4] bg-white font-mono text-xs dark:border-gray-700 dark:bg-gray-900"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={!manualPayload.trim()}
                    onClick={() => handleDecodedRawText(manualPayload)}
                    className="h-8 rounded-md bg-[#002855] px-3 text-xs font-medium text-white hover:bg-[#004B87] dark:bg-blue-700 whitespace-nowrap shrink-0"
                  >
                    Giải mã
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
