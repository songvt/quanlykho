import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
    BarcodeDetector as BarcodeDetectorPonyfill,
    prepareZXingModule,
} from 'barcode-detector/ponyfill';
import {
    Box,
    IconButton,
    Select,
    MenuItem,
    Typography,
    Button,
    CircularProgress,
    Alert,
    Chip,
    Stack,
} from '@mui/material';
import FlashOnIcon from '@mui/icons-material/FlashOn';
import FlashOffIcon from '@mui/icons-material/FlashOff';
import RefreshIcon from '@mui/icons-material/Refresh';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CenterFocusStrongIcon from '@mui/icons-material/CenterFocusStrong';
import CameraswitchIcon from '@mui/icons-material/Cameraswitch';
import BoltIcon from '@mui/icons-material/Bolt';
import { playBeep } from '../utils/audio';

// Configure local bundled WASM once at module load (100% offline PWA compatible, zero CDN delay)
let zxingConfigured = false;
const ensureZXingPrepared = () => {
    if (zxingConfigured) return;
    zxingConfigured = true;
    try {
        prepareZXingModule({
            overrides: {
                locateFile: (path: string) => (path.endsWith('.wasm') ? '/wasm/zxing_reader.wasm' : path),
            },
        });
    } catch {
        // Fallback to default loader if override fails
    }
};

interface DetectedBarcodeLike {
    rawValue: string;
    format?: string;
    boundingBox?: { x: number; y: number; width: number; height: number };
    cornerPoints?: Array<{ x: number; y: number }>;
}

interface BarcodeDetectorLike {
    detect: (source: ImageBitmapSource) => Promise<DetectedBarcodeLike[]>;
}

const TARGET_FORMATS = [
    'qr_code',
    'code_128',
    'code_39',
    'data_matrix',
    'ean_13',
    'ean_8',
    'pdf417',
    'codabar',
    'itf',
] as const;

interface QRScannerProps {
    onScanSuccess: (decodedText: string) => void;
    onScanFailure?: (error: any) => void;
    height?: string | number;
    /** Continuous mode: keep scanning after each decode (don't close dialog) */
    continuous?: boolean;
    /** Total scanned count to display in continuous mode */
    scannedCount?: number;
}

const getCameraErrorMessage = (error: unknown) => {
    const name = error instanceof DOMException ? error.name : '';
    const msg = String(error instanceof Error ? error.message : error || '').toLowerCase();

    if (name === 'NotAllowedError' || name === 'SecurityError' || /notallowed|securityerror|permission.*denied/.test(msg)) {
        return 'Quyền camera bị từ chối. Vào Cài đặt trình duyệt → Quyền riêng tư → Camera → Cho phép trang này, rồi bấm Thử lại.';
    }
    if (name === 'NotFoundError' || /notfound|requested device not found/.test(msg)) {
        return 'Không tìm thấy camera nào trên thiết bị.';
    }
    if (name === 'OverconstrainedError' || /overconstrained|constraint/.test(msg)) {
        return 'Camera không hỗ trợ cấu hình yêu cầu. Vui lòng thử lại.';
    }
    if (name === 'NotReadableError' || /notreadable|could not start video source|device.*busy/.test(msg)) {
        return 'Camera đang được ứng dụng khác sử dụng. Hãy đóng ứng dụng đó rồi thử lại.';
    }
    if (name === 'AbortError' || /aborterror/.test(msg)) {
        return 'Kết nối camera bị gián đoạn. Hãy bấm Thử lại.';
    }
    if (msg.includes('permission') || msg.includes('denied') || msg.includes('quyền')) {
        return 'Quyền camera bị từ chối. Vào Cài đặt trình duyệt → Cho phép Camera, rồi bấm Thử lại.';
    }
    if (msg.includes('https') || msg.includes('secure')) {
        return 'Camera chỉ hoạt động trên HTTPS. Hãy mở ứng dụng qua https://';
    }

    return error instanceof Error && error.message
        ? `Lỗi camera: ${error.message}`
        : 'Không thể truy cập camera. Vui lòng thử lại.';
};

/**
 * Create the fastest available barcode detector:
 * 1. Native window.BarcodeDetector (Android Chrome MLKit / macOS Vision) — zero-copy GPU/hardware 60fps
 * 2. ZXing-C++ WebAssembly ponyfill (iOS Safari / Firefox / Windows) — ~25-40ms per frame
 */
async function createFastDetector(): Promise<{ detector: BarcodeDetectorLike; engine: 'native' | 'wasm' }> {
    const NativeBD = (window as any).BarcodeDetector;
    if (typeof NativeBD === 'function') {
        try {
            const supported: string[] = typeof NativeBD.getSupportedFormats === 'function'
                ? await NativeBD.getSupportedFormats()
                : [];
            const usable = TARGET_FORMATS.filter((f) => supported.includes(f));
            if (usable.includes('qr_code')) {
                return {
                    detector: new NativeBD({ formats: usable }),
                    engine: 'native',
                };
            }
        } catch {
            // Fall through to WASM engine
        }
    }

    ensureZXingPrepared();
    const detector = new BarcodeDetectorPonyfill({
        formats: [...TARGET_FORMATS] as any,
    });
    return { detector: detector as unknown as BarcodeDetectorLike, engine: 'wasm' };
}

/** Pick the barcode closest to the center of the camera frame (AppSheet-style reticle targeting) */
function pickCenterBarcode(
    barcodes: DetectedBarcodeLike[],
    frameWidth: number,
    frameHeight: number
): DetectedBarcodeLike | null {
    const valid = barcodes.filter((b) => b.rawValue && b.rawValue.trim().length > 0);
    if (valid.length === 0) return null;
    if (valid.length === 1) return valid[0];

    const cx = frameWidth / 2;
    const cy = frameHeight / 2;
    let best = valid[0];
    let bestDist = Number.POSITIVE_INFINITY;

    for (const item of valid) {
        let bx = cx;
        let by = cy;
        if (item.boundingBox) {
            bx = item.boundingBox.x + item.boundingBox.width / 2;
            by = item.boundingBox.y + item.boundingBox.height / 2;
        } else if (item.cornerPoints && item.cornerPoints.length > 0) {
            bx = item.cornerPoints.reduce((s, p) => s + p.x, 0) / item.cornerPoints.length;
            by = item.cornerPoints.reduce((s, p) => s + p.y, 0) / item.cornerPoints.length;
        }
        const dist = Math.hypot(bx - cx, by - cy);
        if (dist < bestDist) {
            bestDist = dist;
            best = item;
        }
    }
    return best;
}

const QRScanner = ({
    onScanSuccess,
    onScanFailure,
    height = 400,
    continuous = false,
    scannedCount = 0,
}: QRScannerProps) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const trackRef = useRef<MediaStreamTrack | null>(null);
    const rafRef = useRef<number | null>(null);
    const isDetectingRef = useRef(false);
    const boxTimeoutRef = useRef<number | null>(null);

    const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
    const [selectedCameraId, setSelectedCameraId] = useState<string>('');
    const [userSelectedCamera, setUserSelectedCamera] = useState(false);
    const [isScanning, setIsScanning] = useState(false);
    const [engineName, setEngineName] = useState<'native' | 'wasm' | null>(null);
    const [isTorchOn, setIsTorchOn] = useState(false);
    const [hasTorch, setHasTorch] = useState(false);
    const [zoom, setZoom] = useState(1);
    const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [retryKey, setRetryKey] = useState(0);

    // Instant visual feedback
    const [flashSuccess, setFlashSuccess] = useState(false);
    const [lastScannedCode, setLastScannedCode] = useState<string>('');
    const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);

    // Debounce refs — ultra-responsive AppSheet-like cooldowns
    const lastScanRef = useRef<string>('');
    const lastScanTimeRef = useRef<number>(0);
    const scanLockedRef = useRef(false);

    const onScanSuccessRef = useRef(onScanSuccess);
    useEffect(() => {
        onScanSuccessRef.current = onScanSuccess;
    }, [onScanSuccess]);

    const onScanFailureRef = useRef(onScanFailure);
    useEffect(() => {
        onScanFailureRef.current = onScanFailure;
    }, [onScanFailure]);

    const continuousRef = useRef(continuous);
    useEffect(() => {
        continuousRef.current = continuous;
    }, [continuous]);

    // Pinch-to-zoom refs
    const pinchStartDistRef = useRef<number | null>(null);
    const pinchStartZoomRef = useRef<number>(1);
    const lastPinchApplyRef = useRef<number>(0);

    const clearOverlayBox = useCallback(() => {
        const canvas = overlayCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }, []);

    const drawDetectedBox = useCallback(
        (barcode: DetectedBarcodeLike, sourceW: number, sourceH: number) => {
            const canvas = overlayCanvasRef.current;
            const video = videoRef.current;
            if (!canvas || !video || !sourceW || !sourceH) return;

            const displayW = video.clientWidth;
            const displayH = video.clientHeight;
            if (!displayW || !displayH) return;

            if (canvas.width !== displayW || canvas.height !== displayH) {
                canvas.width = displayW;
                canvas.height = displayH;
            }
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.clearRect(0, 0, displayW, displayH);

            // Map source coordinates to object-fit: cover display coordinates
            const scale = Math.max(displayW / sourceW, displayH / sourceH);
            const offsetX = (displayW - sourceW * scale) / 2;
            const offsetY = (displayH - sourceH * scale) / 2;

            ctx.strokeStyle = '#22c55e';
            ctx.fillStyle = 'rgba(34, 197, 94, 0.22)';
            ctx.lineWidth = 3.5;
            ctx.lineJoin = 'round';

            if (barcode.cornerPoints && barcode.cornerPoints.length >= 4) {
                ctx.beginPath();
                barcode.cornerPoints.forEach((pt, idx) => {
                    const x = pt.x * scale + offsetX;
                    const y = pt.y * scale + offsetY;
                    if (idx === 0) ctx.moveTo(x, y);
                    else ctx.lineTo(x, y);
                });
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            } else if (barcode.boundingBox) {
                const { x, y, width, height: h } = barcode.boundingBox;
                const dx = x * scale + offsetX;
                const dy = y * scale + offsetY;
                const dw = width * scale;
                const dh = h * scale;
                ctx.fillRect(dx, dy, dw, dh);
                ctx.strokeRect(dx, dy, dw, dh);
            }

            if (boxTimeoutRef.current) window.clearTimeout(boxTimeoutRef.current);
            boxTimeoutRef.current = window.setTimeout(clearOverlayBox, 380);
        },
        [clearOverlayBox]
    );

    const handleDecoded = useCallback(
        (barcode: DetectedBarcodeLike, sourceW: number, sourceH: number) => {
            const decodedText = barcode.rawValue.trim();
            if (!decodedText) return;

            const now = Date.now();
            const isContinuous = continuousRef.current;
            // AppSheet-grade responsiveness:
            // - Different code in continuous mode: 180ms (up to 5+ scans/sec!)
            // - Same code in continuous mode: 1200ms (prevents accidental double-scan)
            const sameCodeCooldown = isContinuous ? 1200 : 1800;
            const diffCodeCooldown = isContinuous ? 180 : 450;

            if (scanLockedRef.current) return;
            const isSameCode = decodedText === lastScanRef.current;
            const elapsed = now - lastScanTimeRef.current;
            if (isSameCode && elapsed < sameCodeCooldown) return;
            if (!isSameCode && elapsed < diffCodeCooldown) return;

            scanLockedRef.current = true;
            lastScanRef.current = decodedText;
            lastScanTimeRef.current = now;

            // Highlight exact barcode polygon on screen
            drawDetectedBox(barcode, sourceW, sourceH);

            // Crisp audio + short snappy haptic feedback (like native scanner)
            playBeep(1600, 85);
            if (window.navigator?.vibrate) window.navigator.vibrate(45);

            // Brief unobtrusive toast badge
            setFlashSuccess(true);
            setLastScannedCode(decodedText.length > 32 ? decodedText.slice(0, 30) + '…' : decodedText);
            window.setTimeout(() => setFlashSuccess(false), 480);

            onScanSuccessRef.current(decodedText);

            window.setTimeout(
                () => {
                    scanLockedRef.current = false;
                },
                isContinuous ? 160 : 450
            );
        },
        [drawDetectedBox]
    );

    const applyZoomValue = useCallback(async (z: number) => {
        const clamped = zoomRange
            ? Math.min(zoomRange.max, Math.max(zoomRange.min, Number(z.toFixed(2))))
            : z;
        setZoom(clamped);
        const track = trackRef.current;
        if (!track) return;
        try {
            await track.applyConstraints({
                advanced: [{ zoom: clamped } as any],
            });
        } catch {
            // Ignore unsupported zoom constraint errors
        }
    }, [zoomRange]);

    const stopCurrentStream = useCallback(() => {
        if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        isDetectingRef.current = false;
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => {
                try {
                    t.stop();
                } catch {
                    // ignore
                }
            });
            streamRef.current = null;
        }
        trackRef.current = null;
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    }, []);

    // Main camera + detection loop lifecycle
    const activeCameraId = userSelectedCamera ? selectedCameraId : '';
    useEffect(() => {
        let isMounted = true;
        let detector: BarcodeDetectorLike | null = null;
        let engine: 'native' | 'wasm' = 'wasm';

        const startScanner = async () => {
            stopCurrentStream();
            setLoading(true);
            setError(null);
            setIsScanning(false);
            setIsTorchOn(false);
            setHasTorch(false);
            setZoomRange(null);

            try {
                if (!window.isSecureContext) {
                    throw new Error('Camera chỉ hoạt động trên HTTPS. Hãy mở ứng dụng qua https://');
                }
                if (!navigator.mediaDevices?.getUserMedia) {
                    throw new Error('Trình duyệt không hỗ trợ camera. Hãy dùng Chrome/Safari qua HTTPS.');
                }

                // Start detector initialization IN PARALLEL with camera stream opening!
                const detectorPromise = createFastDetector();

                // Fast camera acquisition: request rear camera at optimal HD resolution
                const constraintsList: MediaStreamConstraints[] = activeCameraId
                    ? [
                          {
                              audio: false,
                              video: {
                                  deviceId: { exact: activeCameraId },
                                  width: { ideal: 1920 },
                                  height: { ideal: 1080 },
                                  frameRate: { ideal: 30 },
                              },
                          },
                          { audio: false, video: { deviceId: { exact: activeCameraId } } },
                      ]
                    : [
                          {
                              audio: false,
                              video: {
                                  facingMode: { ideal: 'environment' },
                                  width: { ideal: 1920 },
                                  height: { ideal: 1080 },
                                  frameRate: { ideal: 30 },
                              },
                          },
                          {
                              audio: false,
                              video: { facingMode: 'environment' },
                          },
                          { audio: false, video: true },
                      ];

                let stream: MediaStream | null = null;
                let lastErr: unknown = null;
                for (const c of constraintsList) {
                    try {
                        stream = await navigator.mediaDevices.getUserMedia(c);
                        break;
                    } catch (e) {
                        lastErr = e;
                    }
                }

                if (!stream) {
                    throw lastErr || new Error('Không thể khởi động camera.');
                }

                if (!isMounted) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }

                streamRef.current = stream;
                const videoTrack = stream.getVideoTracks()[0] || null;
                trackRef.current = videoTrack;

                const video = videoRef.current;
                if (!video) return;
                video.srcObject = stream;
                video.setAttribute('playsinline', 'true');
                video.setAttribute('webkit-playsinline', 'true');
                video.muted = true;
                video.autoplay = true;
                await video.play().catch(() => {});

                // Wait for detector to be ready
                const created = await detectorPromise;
                if (!isMounted) return;
                detector = created.detector;
                engine = created.engine;
                setEngineName(engine);

                // Configure continuous autofocus / exposure / capabilities
                if (videoTrack) {
                    try {
                        const caps = (videoTrack.getCapabilities?.() ?? {}) as any;
                        setHasTorch(Boolean(caps?.torch));
                        if (caps?.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number') {
                            setZoomRange({
                                min: caps.zoom.min,
                                max: Math.min(caps.zoom.max, 6),
                                step: caps.zoom.step || 0.1,
                            });
                            setZoom(caps.zoom.min);
                        }
                        const adv: Record<string, any> = {};
                        if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous')) {
                            adv.focusMode = 'continuous';
                        }
                        if (Array.isArray(caps?.exposureMode) && caps.exposureMode.includes('continuous')) {
                            adv.exposureMode = 'continuous';
                        }
                        if (Array.isArray(caps?.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) {
                            adv.whiteBalanceMode = 'continuous';
                        }
                        if (Object.keys(adv).length > 0) {
                            await videoTrack.applyConstraints({ advanced: [adv as any] }).catch(() => {});
                        }
                    } catch {
                        // Safe no-op on browsers that don't expose getCapabilities (e.g. older iOS)
                    }
                }

                // Populate camera list in background (permission is now granted so labels are visible)
                navigator.mediaDevices
                    .enumerateDevices()
                    .then((devices) => {
                        if (!isMounted) return;
                        const videoInputs = devices
                            .filter((d) => d.kind === 'videoinput' && Boolean(d.deviceId))
                            .map((d, idx) => ({ id: d.deviceId, label: d.label || `Camera ${idx + 1}` }));
                        if (videoInputs.length > 0) {
                            setCameras(videoInputs);
                            if (!userSelectedCamera) {
                                const currentDeviceId = videoTrack?.getSettings?.().deviceId;
                                const matched =
                                    videoInputs.find((d) => d.id === currentDeviceId) ||
                                    videoInputs.find((d) => /back|sau|environment|rear/i.test(d.label)) ||
                                    videoInputs[0];
                                if (matched) setSelectedCameraId(matched.id);
                            }
                        }
                    })
                    .catch(() => {});

                setLoading(false);
                setIsScanning(true);

                // Prepare reusable offscreen canvas for WASM fallback
                if (!offscreenCanvasRef.current) {
                    offscreenCanvasRef.current = document.createElement('canvas');
                }

                // High-frequency requestAnimationFrame detection loop
                const scanFrame = () => {
                    if (!isMounted) return;
                    rafRef.current = requestAnimationFrame(scanFrame);

                    if (isDetectingRef.current || !detector || !videoRef.current) return;
                    const vid = videoRef.current;
                    if (vid.readyState < 2 || vid.videoWidth === 0 || vid.videoHeight === 0) return;

                    isDetectingRef.current = true;

                    const runDetect = async () => {
                        try {
                            if (engine === 'native') {
                                // Native MLKit / Vision: zero-copy direct video detection!
                                const results = await detector!.detect(vid);
                                if (results && results.length > 0) {
                                    const chosen = pickCenterBarcode(results, vid.videoWidth, vid.videoHeight);
                                    if (chosen) handleDecoded(chosen, vid.videoWidth, vid.videoHeight);
                                }
                            } else {
                                // ZXing-C++ WASM: downscale huge 4K/1080p frames to max 960px longest edge
                                // for blazing ~25-40ms decode while keeping 27-serial dense QRs razor sharp
                                const canvas = offscreenCanvasRef.current!;
                                const maxDim = 960;
                                const scale = Math.min(1, maxDim / Math.max(vid.videoWidth, vid.videoHeight));
                                const targetW = Math.round(vid.videoWidth * scale);
                                const targetH = Math.round(vid.videoHeight * scale);
                                if (canvas.width !== targetW || canvas.height !== targetH) {
                                    canvas.width = targetW;
                                    canvas.height = targetH;
                                }
                                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                                if (ctx) {
                                    ctx.drawImage(vid, 0, 0, targetW, targetH);
                                    const results = await detector!.detect(canvas);
                                    if (results && results.length > 0) {
                                        const chosen = pickCenterBarcode(results, targetW, targetH);
                                        if (chosen) handleDecoded(chosen, targetW, targetH);
                                    }
                                }
                            }
                        } catch {
                            // Ignore transient frame decode errors
                        } finally {
                            isDetectingRef.current = false;
                        }
                    };

                    void runDetect();
                };

                rafRef.current = requestAnimationFrame(scanFrame);
            } catch (err: any) {
                console.error('Failed to start fast scanner', err);
                if (isMounted) {
                    setError(getCameraErrorMessage(err));
                    setLoading(false);
                    setIsScanning(false);
                    onScanFailureRef.current?.(err);
                }
            }
        };

        void startScanner();

        return () => {
            isMounted = false;
            if (boxTimeoutRef.current) window.clearTimeout(boxTimeoutRef.current);
            stopCurrentStream();
        };
    }, [activeCameraId, retryKey, stopCurrentStream, handleDecoded, userSelectedCamera]);

    const toggleTorch = async (e: React.MouseEvent) => {
        e.stopPropagation();
        const track = trackRef.current;
        if (!track || !hasTorch) return;
        try {
            const next = !isTorchOn;
            await track.applyConstraints({ advanced: [{ torch: next } as any] });
            setIsTorchOn(next);
        } catch (err) {
            console.error('Toggle torch failed', err);
        }
    };

    const handleCycleCamera = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (cameras.length < 2) return;
        const idx = cameras.findIndex((c) => c.id === selectedCameraId);
        const nextCam = cameras[(idx + 1) % cameras.length];
        if (nextCam) {
            setSelectedCameraId(nextCam.id);
            setUserSelectedCamera(true);
        }
    };

    // Tap-to-focus with visual focus ring
    const handleTapFocus = useCallback(
        async (e: React.MouseEvent) => {
            if (!isScanning || !videoRef.current || !trackRef.current) return;
            const rect = videoRef.current.getBoundingClientRect();
            const relX = e.clientX - rect.left;
            const relY = e.clientY - rect.top;
            setFocusPoint({ x: relX, y: relY });
            window.setTimeout(() => setFocusPoint(null), 900);

            try {
                const x = Math.max(0, Math.min(1, relX / rect.width));
                const y = Math.max(0, Math.min(1, relY / rect.height));
                await trackRef.current
                    .applyConstraints({
                        advanced: [{ focusMode: 'single-shot', pointsOfInterest: [{ x, y }] } as any],
                    })
                    .catch(async () => {
                        await trackRef.current?.applyConstraints({
                            advanced: [{ focusMode: 'continuous' } as any],
                        });
                    });
            } catch {
                // ignore
            }
        },
        [isScanning]
    );

    // Pinch-to-zoom gestures
    const getTouchDistance = (touches: React.TouchList) =>
        Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

    const handleTouchStart = (e: React.TouchEvent) => {
        if (e.touches.length === 2 && zoomRange) {
            pinchStartDistRef.current = getTouchDistance(e.touches);
            pinchStartZoomRef.current = zoom;
        }
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (e.touches.length === 2 && pinchStartDistRef.current !== null && zoomRange) {
            const dist = getTouchDistance(e.touches);
            const scale = dist / pinchStartDistRef.current;
            const nextZoom = Math.min(
                zoomRange.max,
                Math.max(zoomRange.min, Number((pinchStartZoomRef.current * scale).toFixed(2)))
            );
            setZoom(nextZoom);
            const now = Date.now();
            if (now - lastPinchApplyRef.current > 60) {
                lastPinchApplyRef.current = now;
                void applyZoomValue(nextZoom);
            }
        }
    };

    const handleTouchEnd = () => {
        if (pinchStartDistRef.current !== null) {
            pinchStartDistRef.current = null;
            void applyZoomValue(zoom);
        }
    };

    // Quick zoom presets (1x, 1.5x, 2x) filtered by hardware range
    const zoomPresets = zoomRange
        ? [1, 1.5, 2].filter((z) => z >= zoomRange.min && z <= zoomRange.max)
        : [];

    return (
        <Box
            onClick={handleTapFocus}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            sx={{
                width: '100%',
                position: 'relative',
                bgcolor: '#000',
                borderRadius: height === '100%' ? 0 : 2,
                overflow: 'hidden',
                minHeight: 320,
                height,
                touchAction: zoomRange ? 'none' : 'manipulation',
                cursor: isScanning ? 'crosshair' : 'default',
                userSelect: 'none',
            }}
        >
            {/* Live Camera Video */}
            <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                }}
            />

            {/* Real-time green bounding polygon overlay (AppSheet / Google Lens style) */}
            <canvas
                ref={overlayCanvasRef}
                style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    pointerEvents: 'none',
                    zIndex: 6,
                }}
            />

            {/* Tap-to-focus ring */}
            {focusPoint && (
                <Box
                    sx={{
                        position: 'absolute',
                        left: focusPoint.x - 28,
                        top: focusPoint.y - 28,
                        width: 56,
                        height: 56,
                        borderRadius: '50%',
                        border: '2px solid #38bdf8',
                        boxShadow: '0 0 12px rgba(56, 189, 248, 0.7)',
                        pointerEvents: 'none',
                        zIndex: 14,
                        animation: 'focusPulse 0.85s ease-out forwards',
                        '@keyframes focusPulse': {
                            '0%': { transform: 'scale(1.35)', opacity: 1 },
                            '50%': { transform: 'scale(1)', opacity: 1 },
                            '100%': { transform: 'scale(0.9)', opacity: 0 },
                        },
                    }}
                />
            )}

            {/* Loading state */}
            {loading && (
                <Box
                    sx={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        bgcolor: '#000',
                        color: 'white',
                        zIndex: 20,
                    }}
                >
                    <CircularProgress color="inherit" size={28} />
                    <Typography ml={2} fontWeight={600}>
                        Đang bật camera siêu tốc...
                    </Typography>
                </Box>
            )}

            {/* Error state */}
            {error && (
                <Box
                    onClick={(e) => e.stopPropagation()}
                    sx={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        bgcolor: '#111827',
                        color: 'white',
                        p: 3,
                        zIndex: 21,
                        textAlign: 'center',
                    }}
                >
                    <Alert severity="error" sx={{ mb: 2, width: '100%' }}>
                        {error}
                    </Alert>
                    <Button
                        variant="contained"
                        color="primary"
                        startIcon={<RefreshIcon />}
                        onClick={() => setRetryKey((k) => k + 1)}
                    >
                        Thử lại
                    </Button>
                </Box>
            )}

            {/* Unobtrusive instant scan badge (does not block camera view!) */}
            {flashSuccess && (
                <Box
                    sx={{
                        position: 'absolute',
                        top: 56,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 16,
                        pointerEvents: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        bgcolor: 'rgba(22, 163, 74, 0.92)',
                        color: '#fff',
                        px: 2,
                        py: 0.85,
                        borderRadius: 99,
                        boxShadow: '0 6px 20px rgba(22, 163, 74, 0.45)',
                        maxWidth: '90%',
                    }}
                >
                    <CheckCircleIcon sx={{ fontSize: 20, flexShrink: 0 }} />
                    <Typography sx={{ fontWeight: 800, fontSize: '0.85rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {lastScannedCode}
                    </Typography>
                </Box>
            )}

            {!loading && !error && (
                <>
                    {/* Top floating bar: Engine badge + Flash + Camera switch */}
                    <Box
                        onClick={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        sx={{
                            position: 'absolute',
                            top: 10,
                            left: 12,
                            right: 12,
                            zIndex: 12,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            pointerEvents: 'none',
                        }}
                    >
                        <Box sx={{ pointerEvents: 'auto', display: 'flex', alignItems: 'center', gap: 1 }}>
                            {engineName && (
                                <Chip
                                    icon={<BoltIcon sx={{ color: '#facc15 !important', fontSize: 16 }} />}
                                    label={engineName === 'native' ? 'Siêu nhạy (MLKit)' : 'Siêu nhạy (WASM)'}
                                    size="small"
                                    sx={{
                                        bgcolor: 'rgba(0,0,0,0.62)',
                                        color: '#f8fafc',
                                        fontWeight: 700,
                                        fontSize: '0.72rem',
                                        backdropFilter: 'blur(6px)',
                                        border: '1px solid rgba(255,255,255,0.16)',
                                    }}
                                />
                            )}
                            {continuous && scannedCount > 0 && (
                                <Chip
                                    icon={<CheckCircleIcon sx={{ color: '#4ade80 !important', fontSize: 16 }} />}
                                    label={`${scannedCount} mã`}
                                    size="small"
                                    sx={{
                                        bgcolor: 'rgba(22, 163, 74, 0.85)',
                                        color: '#fff',
                                        fontWeight: 800,
                                        fontSize: '0.78rem',
                                    }}
                                />
                            )}
                        </Box>

                        <Stack direction="row" spacing={1} sx={{ pointerEvents: 'auto' }}>
                            {cameras.length > 1 && (
                                <IconButton
                                    onClick={handleCycleCamera}
                                    size="small"
                                    title="Đổi camera"
                                    sx={{
                                        color: 'white',
                                        bgcolor: 'rgba(0,0,0,0.58)',
                                        backdropFilter: 'blur(6px)',
                                        border: '1px solid rgba(255,255,255,0.18)',
                                        '&:hover': { bgcolor: 'rgba(0,0,0,0.78)' },
                                    }}
                                >
                                    <CameraswitchIcon fontSize="small" />
                                </IconButton>
                            )}
                            {hasTorch && (
                                <IconButton
                                    onClick={toggleTorch}
                                    size="small"
                                    title={isTorchOn ? 'Tắt đèn flash' : 'Bật đèn flash'}
                                    sx={{
                                        color: isTorchOn ? '#facc15' : 'white',
                                        bgcolor: isTorchOn ? 'rgba(250, 204, 21, 0.28)' : 'rgba(0,0,0,0.58)',
                                        backdropFilter: 'blur(6px)',
                                        border: isTorchOn
                                            ? '1px solid rgba(250, 204, 21, 0.65)'
                                            : '1px solid rgba(255,255,255,0.18)',
                                        '&:hover': { bgcolor: isTorchOn ? 'rgba(250, 204, 21, 0.4)' : 'rgba(0,0,0,0.78)' },
                                    }}
                                >
                                    {isTorchOn ? <FlashOnIcon fontSize="small" /> : <FlashOffIcon fontSize="small" />}
                                </IconButton>
                            )}
                        </Stack>
                    </Box>

                    {/* AppSheet-style crisp viewfinder reticle */}
                    {isScanning && (
                        <Box
                            sx={{
                                position: 'absolute',
                                inset: 0,
                                pointerEvents: 'none',
                                zIndex: 5,
                            }}
                        >
                            <Box
                                sx={{
                                    position: 'absolute',
                                    top: '48%',
                                    left: '50%',
                                    transform: 'translate(-50%, -50%)',
                                    width: '82%',
                                    height: '58%',
                                    maxWidth: 440,
                                    maxHeight: 320,
                                    borderRadius: 3,
                                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.34)',
                                    transition: 'border-color 0.15s ease',
                                    border: flashSuccess
                                        ? '2px solid #22c55e'
                                        : '1.5px solid rgba(255, 255, 255, 0.25)',
                                }}
                            >
                                {/* 4 glowing corners */}
                                <Box sx={{ position: 'absolute', top: -2, left: -2, width: 24, height: 24, borderColor: flashSuccess ? '#22c55e' : '#38bdf8', borderStyle: 'solid', borderWidth: '4px 0 0 4px', borderRadius: '6px 0 0 0' }} />
                                <Box sx={{ position: 'absolute', top: -2, right: -2, width: 24, height: 24, borderColor: flashSuccess ? '#22c55e' : '#38bdf8', borderStyle: 'solid', borderWidth: '4px 4px 0 0', borderRadius: '0 6px 0 0' }} />
                                <Box sx={{ position: 'absolute', bottom: -2, left: -2, width: 24, height: 24, borderColor: flashSuccess ? '#22c55e' : '#38bdf8', borderStyle: 'solid', borderWidth: '0 0 4px 4px', borderRadius: '0 0 0 6px' }} />
                                <Box sx={{ position: 'absolute', bottom: -2, right: -2, width: 24, height: 24, borderColor: flashSuccess ? '#22c55e' : '#38bdf8', borderStyle: 'solid', borderWidth: '0 4px 4px 0', borderRadius: '0 0 6px 0' }} />

                                {/* Laser scan line */}
                                <Box
                                    sx={{
                                        width: '94%',
                                        left: '3%',
                                        height: '2px',
                                        bgcolor: flashSuccess ? '#22c55e' : '#38bdf8',
                                        position: 'absolute',
                                        boxShadow: flashSuccess ? '0 0 12px #22c55e' : '0 0 10px #38bdf8',
                                        animation: 'fastScanLine 1.6s infinite ease-in-out',
                                        '@keyframes fastScanLine': {
                                            '0%': { top: '8%', opacity: 0.4 },
                                            '50%': { top: '90%', opacity: 1 },
                                            '100%': { top: '8%', opacity: 0.4 },
                                        },
                                    }}
                                />
                            </Box>
                        </Box>
                    )}

                    {/* Bottom compact controls: Quick Zoom Pills (1x / 1.5x / 2x) + Camera Dropdown */}
                    <Box
                        onClick={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        sx={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            px: 1.5,
                            py: 1.25,
                            background: 'linear-gradient(to top, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0) 100%)',
                            zIndex: 10,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 1,
                        }}
                    >
                        {/* Quick zoom pills for tiny barcodes */}
                        {zoomPresets.length > 1 && (
                            <Stack direction="row" spacing={1}>
                                {zoomPresets.map((preset) => {
                                    const active = Math.abs(zoom - preset) < 0.2;
                                    return (
                                        <Button
                                            key={preset}
                                            size="small"
                                            onClick={() => void applyZoomValue(preset)}
                                            sx={{
                                                minWidth: 46,
                                                minHeight: 30,
                                                px: 1.25,
                                                py: 0.25,
                                                borderRadius: 99,
                                                fontSize: '0.78rem',
                                                fontWeight: 800,
                                                color: active ? '#0f172a' : '#fff',
                                                bgcolor: active ? '#38bdf8' : 'rgba(0,0,0,0.58)',
                                                border: '1px solid rgba(255,255,255,0.22)',
                                                '&:hover': {
                                                    bgcolor: active ? '#7dd3fc' : 'rgba(255,255,255,0.2)',
                                                },
                                            }}
                                        >
                                            {preset}x
                                        </Button>
                                    );
                                })}
                            </Stack>
                        )}

                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 1 }}>
                            {cameras.length > 1 ? (
                                <Select
                                    value={selectedCameraId}
                                    onChange={(e) => {
                                        setSelectedCameraId(e.target.value);
                                        setUserSelectedCamera(true);
                                    }}
                                    size="small"
                                    sx={{
                                        color: 'white',
                                        '.MuiSvgIcon-root': { color: 'white' },
                                        '& .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.28)' },
                                        '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'white' },
                                        bgcolor: 'rgba(0,0,0,0.45)',
                                        height: 34,
                                        borderRadius: 2,
                                        fontSize: '0.78rem',
                                        maxWidth: 210,
                                    }}
                                    variant="outlined"
                                >
                                    {cameras.map((cam) => (
                                        <MenuItem key={cam.id} value={cam.id}>
                                            {cam.label}
                                        </MenuItem>
                                    ))}
                                </Select>
                            ) : (
                                <Box />
                            )}

                            <Typography
                                variant="caption"
                                sx={{
                                    color: 'rgba(255,255,255,0.82)',
                                    fontWeight: 600,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 0.5,
                                    fontSize: '0.72rem',
                                }}
                            >
                                <CenterFocusStrongIcon sx={{ fontSize: 14, color: '#38bdf8' }} />
                                Chạm để lấy nét
                            </Typography>
                        </Box>
                    </Box>
                </>
            )}
        </Box>
    );
};

export default QRScanner;
