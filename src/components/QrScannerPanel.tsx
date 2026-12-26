import { useEffect, useRef, useState } from 'react';
import { CameraOff, ScanLine, X } from 'lucide-react';

interface BarcodeResult {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<BarcodeResult[]>;
}

type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

function getBarcodeDetectorCtor(): BarcodeDetectorCtor | null {
  const win = window as unknown as { BarcodeDetector?: BarcodeDetectorCtor };
  return typeof win.BarcodeDetector === 'function' ? win.BarcodeDetector : null;
}

interface QrScannerPanelProps {
  onDetected: (rawValue: string) => void;
  onClose: () => void;
}

export function QrScannerPanel({ onDetected, onClose }: QrScannerPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onDetectedRef = useRef(onDetected);
  const [status, setStatus] = useState<'starting' | 'scanning' | 'unsupported' | 'error'>('starting');
  const [message, setMessage] = useState('กำลังเปิดกล้อง...');
  const [engineLabel, setEngineLabel] = useState<'native' | 'jsqr' | null>(null);

  onDetectedRef.current = onDetected;

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    function stopStream() {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        stream = null;
      }
    }

    async function start() {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        if (!active) return;
        setStatus('unsupported');
        setMessage('อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการเปิดกล้อง — กรุณากรอกโค้ดประจำวันด้านล่างแทนได้เลยครับ');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (!active) {
          stopStream();
          return;
        }

        const video = videoRef.current;
        if (!video) {
          stopStream();
          return;
        }

        video.srcObject = stream;
        await video.play();

        if (!active) {
          stopStream();
          return;
        }

        const Detector = getBarcodeDetectorCtor();
        let detector: BarcodeDetectorLike | null = null;
        if (Detector) {
          try {
            detector = new Detector({ formats: ['qr_code'] });
          } catch {
            detector = null;
          }
        }

        if (detector) {
          let scanningBusy = false;
          setEngineLabel('native');
          setStatus('scanning');
          setMessage('เล็งกล้องไปที่ QR Code ประจำจุดธรรมยาตรา');

          timerId = window.setInterval(async () => {
            if (!active || scanningBusy || !videoRef.current) return;
            if (videoRef.current.readyState < 2) return;
            scanningBusy = true;
            try {
              const codes = await detector!.detect(videoRef.current);
              const value = codes.find((c) => c.rawValue && c.rawValue.trim())?.rawValue?.trim();
              if (value && active) {
                active = false;
                stopStream();
                onDetectedRef.current(value);
              }
            } catch {
              // Keep scanning on transient frame decode errors
            } finally {
              scanningBusy = false;
            }
          }, 250);
          return;
        }

        // Fallback to jsQR for Safari / iOS / Firefox
        const jsqrModule = await import('jsqr');
        const jsQR = jsqrModule.default;
        if (!active) {
          stopStream();
          return;
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          stopStream();
          setStatus('unsupported');
          setMessage('ไม่สามารถประมวลผลภาพจากกล้องได้ — กรุณากรอกโค้ดประจำวันด้านล่างแทนได้เลยครับ');
          return;
        }

        setEngineLabel('jsqr');
        setStatus('scanning');
        setMessage('เล็งกล้องไปที่ QR Code ประจำจุดธรรมยาตรา');

        timerId = window.setInterval(() => {
          if (!active || !videoRef.current) return;
          const v = videoRef.current;
          if (v.readyState < 2 || v.videoWidth === 0 || v.videoHeight === 0) return;

          // Downscale large mobile camera frames for fast decoding
          const maxDim = 640;
          const scale = Math.min(1, maxDim / Math.max(v.videoWidth, v.videoHeight));
          const width = Math.max(1, Math.round(v.videoWidth * scale));
          const height = Math.max(1, Math.round(v.videoHeight * scale));

          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }

          ctx.drawImage(v, 0, 0, width, height);
          const imageData = ctx.getImageData(0, 0, width, height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert',
          });

          const value = decoded?.data?.trim();
          if (value && active) {
            active = false;
            stopStream();
            onDetectedRef.current(value);
          }
        }, 250);
      } catch (err) {
        if (!active) return;
        stopStream();
        const isDenied =
          err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
        setStatus('error');
        setMessage(
          isDenied
            ? 'ยังไม่ได้รับอนุญาตให้ใช้กล้อง — เปิดสิทธิ์กล้องแล้วลองใหม่ หรือกรอกโค้ดประจำวันด้านล่างได้เลยครับ'
            : 'ไม่สามารถเปิดกล้องได้ในขณะนี้ — กรุณากรอกโค้ดประจำวันด้านล่างแทนได้เลยครับ',
        );
      }
    }

    start();

    return () => {
      active = false;
      stopStream();
    };
  }, []);

  return (
    <div className="rounded-2xl bg-[#172033] border-2 border-[#172033] p-3 text-white space-y-2.5 overflow-hidden">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FDE047]">
          <ScanLine className="w-4 h-4" />
          <span>สแกน QR Code</span>
          {engineLabel === 'jsqr' && (
            <span className="rounded bg-white/15 px-1.5 py-0.5 text-[0.75rem] font-bold text-white/90">
              iOS/Safari
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
          <span>ปิดกล้อง</span>
        </button>
      </div>

      {status === 'starting' || status === 'scanning' ? (
        <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="w-full h-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-44 h-44 rounded-2xl border-2 border-[#FDE047]/90 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
          </div>
          {status === 'starting' && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-bold text-white">
              กำลังเปิดกล้อง...
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-white/10 p-4 flex flex-col items-center text-center gap-2">
          <CameraOff className="w-6 h-6 text-[#FDE047]" />
          <p className="text-xs text-white/90 leading-relaxed">{message}</p>
        </div>
      )}

      {(status === 'starting' || status === 'scanning') && (
        <p className="text-[0.75rem] text-center text-white/80">{message}</p>
      )}
    </div>
  );
}
