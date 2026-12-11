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
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import { playBeep } from '../utils/audio';
import { parseSerialInput, filterNewSerials, isValidScannedSerialToken } from '../utils/serialParser';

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
] as const;

const LINEAR_1D_FORMATS = [
    'code_128',
    'code_39',
    'ean_13',
    'ean_8',
] as const;

const LINEAR_1D_SET = new Set<string>(LINEAR_1D_FORMATS);

/**
 * Filter out false-positive noise strings produced by 1D/PDF417/blurry decoders
 * (e.g. "6+@'", ">'", "WC", "~7", "/59", "E=GCFB2437", "6+J**0M4X2*D7632").
 */
function isLikelyValidBarcodeValue(rawValue: string, format?: string): boolean {
    const cleaned = Array.from(rawValue)
        .filter((ch) => {
            const code = ch.charCodeAt(0);
            return code >= 32 && code !== 127;
        })
        .join('')
        .trim();
    if (cleaned.length < 4) return false;
    if (!/[A-Za-z0-9]/.test(cleaned)) return false;

    const fmt = (format || '').toLowerCase();
    const is1D = LINEAR_1D_SET.has(fmt);
    if (is1D) {
        return cleaned.length >= 5 && isValidScannedSerialToken(cleaned);
    }

    // Allow URLs / JSON payloads in QR codes
    if (/^https?:\/\//i.test(cleaned) || cleaned.startsWith('{')) {
        return true;
    }

    // For 2D serial / multi-serial labels (QR / DataMatrix / PDF417), validate tokens
    const tokens = cleaned.split(/[\r\n\t\s,;|]+/).map((t) => t.trim()).filter(Boolean);
    if (tokens.length === 0) return false;
    if (tokens.length === 1) {
        return isValidScannedSerialToken(tokens[0]);
    }
    const validCount = tokens.filter((t) => isValidScannedSerialToken(t)).length;
    return validCount > 0 && validCount / tokens.length >= 0.7;
}

const TWO_D_FORMATS = [
    'data_matrix',
    'qr_code',
    'pdf417',
] as const;

// Reusable grayscale/prefix-sum buffers to avoid GC churn during per-frame image enhancement
let grayBufferCache = new Uint8Array(0);
let tempGrayCache = new Uint8Array(0);
let prefixSumCache = new Int32Array(0);
const histCache = new Uint32Array(256);
const lutCache = new Uint8Array(256);

type Code128EnhanceMode = 'native-unsharp' | 'local-adaptive' | 'upscale-1.5x' | 'vertical-90';

/**
 * Fast auto-contrast + unsharp mask for faded / blurry 1D barcodes (especially old Code 128).
 * Operates in-place on ImageData in ~3-6ms on mobile Chrome.
 */
function enhanceBarcodeImageData(imageData: ImageData, strong: boolean) {
    const { data, width, height } = imageData;
    const pixelCount = width * height;
    if (grayBufferCache.length < pixelCount) {
        grayBufferCache = new Uint8Array(pixelCount);
    }
    const gray = grayBufferCache;
    histCache.fill(0);

    // 1. Convert to luminance & build histogram
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
        const lum = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
        gray[i] = lum;
        histCache[lum]++;
    }

    // 2. Find percentile bounds (auto-levels contrast stretch)
    const clipRatio = strong ? 0.05 : 0.02;
    const lowTarget = Math.floor(pixelCount * clipRatio);
    const highTarget = Math.floor(pixelCount * (1 - clipRatio));

    let acc = 0;
    let low = 0;
    for (let i = 0; i < 256; i++) {
        acc += histCache[i];
        if (acc >= lowTarget) {
            low = i;
            break;
        }
    }

    acc = 0;
    let high = 255;
    for (let i = 0; i < 256; i++) {
        acc += histCache[i];
        if (acc >= highTarget) {
            high = i;
            break;
        }
    }

    const range = Math.max(16, high - low);
    const scale = 255 / range;
    for (let i = 0; i < 256; i++) {
        let v = (i - low) * scale;
        if (strong) {
            // Mild S-curve push toward black/white to separate faded gray bars from yellowed paper
            v = v < 128 ? v * 0.82 : 255 - (255 - v) * 0.82;
        }
        lutCache[i] = v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
    }

    // Apply contrast LUT into gray buffer first
    for (let i = 0; i < pixelCount; i++) {
        gray[i] = lutCache[gray[i]];
    }

    // 3. Fast 5-point unsharp mask (works for both horizontal & vertical barcodes)
    const sharpenStrength = strong ? 1.35 : 0.75;
    for (let y = 0; y < height; y++) {
        const rowOffset = y * width;
        const isBorderY = y === 0 || y === height - 1;
        for (let x = 0; x < width; x++) {
            const idx = rowOffset + x;
            let val = gray[idx];
            if (!isBorderY && x > 0 && x < width - 1) {
                const avg = (gray[idx - 1] + gray[idx + 1] + gray[idx - width] + gray[idx + width]) >> 2;
                val = Math.round(val + (val - avg) * sharpenStrength);
                if (val < 0) val = 0;
                else if (val > 255) val = 255;
            }
            const p = idx << 2;
            data[p] = val;
            data[p + 1] = val;
            data[p + 2] = val;
            data[p + 3] = 255;
        }
    }
}

/**
 * Specialized Code 128 enhancement for faded, scratched, yellowed, or unevenly lit old labels.
 * All Code 128 bars in the processed strip are oriented vertically, so we:
 * 1. Lightly smooth along the vertical bar axis (heals horizontal scratches/ink gaps without blurring bar edges).
 * 2. Apply either global stretch + horizontal unsharp mask OR 1D horizontal sliding-window local contrast
 *    (separates faded bars from shadows/glare across the label).
 */
function enhanceCode128ImageData(imageData: ImageData, mode: Code128EnhanceMode) {
    const { data, width, height } = imageData;
    const pixelCount = width * height;
    if (pixelCount === 0) return;

    if (grayBufferCache.length < pixelCount) grayBufferCache = new Uint8Array(pixelCount);
    if (tempGrayCache.length < pixelCount) tempGrayCache = new Uint8Array(pixelCount);
    if (prefixSumCache.length < width + 1) prefixSumCache = new Int32Array(width + 1);

    const gray = grayBufferCache;
    const smoothY = tempGrayCache;

    // 1. Luminance conversion
    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
        gray[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
    }

    // 2. Vertical 3-tap smoothing along bars (1-2-1 kernel) — repairs ink breaks on old serial stickers
    for (let y = 0; y < height; y++) {
        const rowOffset = y * width;
        const prevOffset = y > 0 ? (y - 1) * width : rowOffset;
        const nextOffset = y < height - 1 ? (y + 1) * width : rowOffset;
        for (let x = 0; x < width; x++) {
            smoothY[rowOffset + x] =
                (gray[prevOffset + x] + (gray[rowOffset + x] << 1) + gray[nextOffset + x]) >> 2;
        }
    }

    if (mode === 'local-adaptive' || mode === 'vertical-90') {
        // 3a. Horizontal sliding-window local contrast (O(1) per pixel via row prefix sum)
        const radius = Math.max(14, Math.min(36, Math.round(width * 0.03)));
        for (let y = 0; y < height; y++) {
            const rowOffset = y * width;
            prefixSumCache[0] = 0;
            for (let x = 0; x < width; x++) {
                prefixSumCache[x + 1] = prefixSumCache[x] + smoothY[rowOffset + x];
            }
            for (let x = 0; x < width; x++) {
                const left = x - radius > 0 ? x - radius : 0;
                const right = x + radius < width - 1 ? x + radius : width - 1;
                const localMean = (prefixSumCache[right + 1] - prefixSumCache[left]) / (right - left + 1);
                const diff = smoothY[rowOffset + x] - localMean;
                // High-gain local stretch around local mean; keeps subtle bar edges while wiping shadows/glare
                let val = 128 + diff * 3.1;
                if (val < 0) val = 0;
                else if (val > 255) val = 255;
                const p = (rowOffset + x) << 2;
                const iv = val | 0;
                data[p] = iv;
                data[p + 1] = iv;
                data[p + 2] = iv;
                data[p + 3] = 255;
            }
        }
        return;
    }

    // 3b. Global percentile contrast stretch + 1D horizontal unsharp mask (preserves crisp bar transitions)
    histCache.fill(0);
    for (let i = 0; i < pixelCount; i++) {
        histCache[smoothY[i]]++;
    }
    const lowTarget = Math.floor(pixelCount * 0.03);
    const highTarget = Math.floor(pixelCount * 0.97);
    let acc = 0;
    let low = 0;
    for (let i = 0; i < 256; i++) {
        acc += histCache[i];
        if (acc >= lowTarget) {
            low = i;
            break;
        }
    }
    acc = 0;
    let high = 255;
    for (let i = 0; i < 256; i++) {
        acc += histCache[i];
        if (acc >= highTarget) {
            high = i;
            break;
        }
    }
    const scale = 255 / Math.max(16, high - low);
    for (let i = 0; i < 256; i++) {
        let v = (i - low) * scale;
        v = v < 128 ? v * 0.86 : 255 - (255 - v) * 0.86;
        lutCache[i] = v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
    }
    for (let i = 0; i < pixelCount; i++) {
        gray[i] = lutCache[smoothY[i]];
    }

    const sharpen = mode === 'upscale-1.5x' ? 1.2 : 1.45;
    for (let y = 0; y < height; y++) {
        const rowOffset = y * width;
        for (let x = 0; x < width; x++) {
            const idx = rowOffset + x;
            let val = gray[idx];
            if (x > 0 && x < width - 1) {
                const avgH = (gray[idx - 1] + gray[idx + 1]) >> 1;
                val = Math.round(val + (val - avgH) * sharpen);
                if (val < 0) val = 0;
                else if (val > 255) val = 255;
            }
            const p = idx << 2;
            data[p] = val;
            data[p + 1] = val;
            data[p + 2] = val;
            data[p + 3] = 255;
        }
    }
}

/** Map a barcode detected inside a 90deg-clockwise rotated vertical strip back to video coordinates */
function remapBarcodeFromRotatedCrop(
    barcode: DetectedBarcodeLike,
    cropX: number,
    cropY: number,
    cropW: number,
    cropH: number,
    rotW: number,
    rotH: number
): DetectedBarcodeLike {
    const mapPoint = (rx: number, ry: number) => ({
        x: cropX + (ry / rotH) * cropW,
        y: cropY + (1 - rx / rotW) * cropH,
    });
    const mapped: DetectedBarcodeLike = {
        rawValue: barcode.rawValue,
        format: barcode.format,
    };
    if (barcode.cornerPoints && barcode.cornerPoints.length > 0) {
        mapped.cornerPoints = barcode.cornerPoints.map((pt) => mapPoint(pt.x, pt.y));
    }
    if (barcode.boundingBox) {
        const p1 = mapPoint(barcode.boundingBox.x, barcode.boundingBox.y);
        const p2 = mapPoint(
            barcode.boundingBox.x + barcode.boundingBox.width,
            barcode.boundingBox.y + barcode.boundingBox.height
        );
        mapped.boundingBox = {
            x: Math.min(p1.x, p2.x),
            y: Math.min(p1.y, p2.y),
            width: Math.abs(p2.x - p1.x),
            height: Math.abs(p2.y - p1.y),
        };
    }
    return mapped;
}

/** Map a barcode detected inside a cropped strip back to full video coordinates */
function remapBarcodeFromCrop(
    barcode: DetectedBarcodeLike,
    cropX: number,
    cropY: number,
    scaleToVideoX: number,
    scaleToVideoY: number
): DetectedBarcodeLike {
    const mapped: DetectedBarcodeLike = {
        rawValue: barcode.rawValue,
        format: barcode.format,
    };
    if (barcode.boundingBox) {
        mapped.boundingBox = {
            x: cropX + barcode.boundingBox.x * scaleToVideoX,
            y: cropY + barcode.boundingBox.y * scaleToVideoY,
            width: barcode.boundingBox.width * scaleToVideoX,
            height: barcode.boundingBox.height * scaleToVideoY,
        };
    }
    if (barcode.cornerPoints && barcode.cornerPoints.length > 0) {
        mapped.cornerPoints = barcode.cornerPoints.map((pt) => ({
            x: cropX + pt.x * scaleToVideoX,
            y: cropY + pt.y * scaleToVideoY,
        }));
    }
    return mapped;
}

interface QRScannerProps {
    onScanSuccess: (decodedText: string) => void;
    onScanFailure?: (error: any) => void;
    height?: string | number;
    /** Continuous mode: keep scanning after each decode (don't close dialog) */
    continuous?: boolean;
    /** Total scanned count to display in continuous mode */
    scannedCount?: number;
    /** Existing serials list to ignore duplicates during continuous scanning */
    existingSerials?: string[];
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

function createWasmDetector(formats: readonly string[]): BarcodeDetectorLike {
    ensureZXingPrepared();
    const detector = new BarcodeDetectorPonyfill({
        formats: [...formats] as any,
    });
    return detector as unknown as BarcodeDetectorLike;
}

/**
 * Create the fastest available barcode detector:
 * 1. Native window.BarcodeDetector (Android Chrome MLKit / macOS Vision) — zero-copy GPU/hardware 60fps
 *    + paired with ZXing-C++ WASM fallback (1D + full) so blurry/faded Code 128 scans as reliably as iPhone!
 * 2. ZXing-C++ WebAssembly ponyfill (iOS Safari / Firefox / Windows) — ~25-40ms per frame
 */
async function createFastDetector(): Promise<{
    detector: BarcodeDetectorLike;
    wasm1DDetector: BarcodeDetectorLike;
    wasmCode128Detector: BarcodeDetectorLike;
    wasm2DDetector: BarcodeDetectorLike;
    wasmFullDetector: BarcodeDetectorLike | null;
    engine: 'native' | 'wasm';
}> {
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
                    wasm1DDetector: createWasmDetector(LINEAR_1D_FORMATS),
                    wasmCode128Detector: createWasmDetector(['code_128']),
                    wasm2DDetector: createWasmDetector(TWO_D_FORMATS),
                    wasmFullDetector: createWasmDetector(TARGET_FORMATS),
                    engine: 'native',
                };
            }
        } catch {
            // Fall through to WASM engine
        }
    }

    const wasmFull = createWasmDetector(TARGET_FORMATS);
    const wasm1D = createWasmDetector(LINEAR_1D_FORMATS);
    const wasmCode128 = createWasmDetector(['code_128']);
    const wasm2D = createWasmDetector(TWO_D_FORMATS);
    return {
        detector: wasmFull,
        wasm1DDetector: wasm1D,
        wasmCode128Detector: wasmCode128,
        wasm2DDetector: wasm2D,
        wasmFullDetector: null,
        engine: 'wasm',
    };
}

/** Prefer the primary autofocus rear camera on multi-lens Android phones (avoid ultra-wide/macro) */
function pickPreferredRearCamera(
    videoInputs: Array<{ id: string; label: string }>,
    currentDeviceId?: string
): { id: string; label: string } | undefined {
    const isRear = (label: string) => /back|sau|environment|rear/i.test(label);
    const isSecondaryLens = (label: string) =>
        /ultra|wide|macro|tele|depth|tof|0\.5|0\.6|camera2\s*[2-9]/i.test(label);

    const primaryRear = videoInputs.find((d) => isRear(d.label) && !isSecondaryLens(d.label));
    const current = videoInputs.find((d) => d.id === currentDeviceId);
    if (current && isRear(current.label) && !isSecondaryLens(current.label)) {
        return current;
    }
    return (
        primaryRear ||
        current ||
        videoInputs.find((d) => isRear(d.label)) ||
        videoInputs[0]
    );
}

/** Pick the barcode closest to the center of the camera frame (AppSheet-style reticle targeting) */
function pickCenterBarcode(
    barcodes: DetectedBarcodeLike[],
    frameWidth: number,
    frameHeight: number
): DetectedBarcodeLike | null {
    const valid = barcodes.filter(
        (b) => b.rawValue && b.rawValue.trim().length > 0 && isLikelyValidBarcodeValue(b.rawValue, b.format)
    );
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
    existingSerials,
}: QRScannerProps) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const stripCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const crop2DCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const trackRef = useRef<MediaStreamTrack | null>(null);
    const rafRef = useRef<number | null>(null);
    const isDetectingRef = useRef(false);
    const boxTimeoutRef = useRef<number | null>(null);
    const focusResetTimeoutRef = useRef<number | null>(null);

    const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
    const [selectedCameraId, setSelectedCameraId] = useState<string>('');
    const [userSelectedCamera, setUserSelectedCamera] = useState(false);
    const [isScanning, setIsScanning] = useState(false);
    const [engineName, setEngineName] = useState<'native' | 'wasm' | null>(null);
    const [blurBoostMode, setBlurBoostMode] = useState(true);
    const [isTorchOn, setIsTorchOn] = useState(false);
    const [hasTorch, setHasTorch] = useState(false);
    const [zoom, setZoom] = useState(1);
    const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [retryKey, setRetryKey] = useState(0);

    const blurBoostRef = useRef(blurBoostMode);
    useEffect(() => {
        blurBoostRef.current = blurBoostMode;
    }, [blurBoostMode]);

    // Instant visual feedback
    const [flashSuccess, setFlashSuccess] = useState(false);
    const [lastScannedCode, setLastScannedCode] = useState<string>('');
    const [duplicateNotice, setDuplicateNotice] = useState<string>('');
    const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);

    // Debounce refs — ultra-responsive AppSheet-like cooldowns
    const lastScanRef = useRef<string>('');
    const lastScanTimeRef = useRef<number>(0);
    const scanLockedRef = useRef(false);
    const lastDuplicateNoticeRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
    const sessionScannedRef = useRef<Set<string>>(new Set());
    const pending1DConfirmRef = useRef<{ value: string; time: number }>({ value: '', time: 0 });

    const existingSerialsRef = useRef<string[] | undefined>(existingSerials);
    useEffect(() => {
        existingSerialsRef.current = existingSerials;
    }, [existingSerials]);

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
            if (!isLikelyValidBarcodeValue(decodedText, barcode.format)) return;

            const now = Date.now();
            const fmt = (barcode.format || '').toLowerCase();
            // Require 2-frame consensus to eliminate single-frame false positives.
            // Code 128 gets a wider 1400ms window because old/faded labels may only decode intermittently across frames.
            if (LINEAR_1D_SET.has(fmt) || fmt === 'pdf417' || !fmt) {
                const confirmWindowMs = fmt === 'code_128' ? 1400 : 700;
                const prev = pending1DConfirmRef.current;
                if (prev.value !== decodedText || now - prev.time > confirmWindowMs) {
                    pending1DConfirmRef.current = { value: decodedText, time: now };
                    return;
                }
                pending1DConfirmRef.current = { value: '', time: 0 };
            }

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

            // Deduplicate in continuous mode: if every serial in decodedText is already scanned,
            // ignore silently (no beep, no vibrate, no duplicate callback).
            if (isContinuous) {
                const parsed = parseSerialInput(decodedText);
                if (parsed.length > 0) {
                    const existingList = existingSerialsRef.current !== undefined
                        ? existingSerialsRef.current
                        : Array.from(sessionScannedRef.current);
                    const uniqueNew = filterNewSerials(parsed, existingList);
                    if (uniqueNew.length === 0) {
                        const prevDup = lastDuplicateNoticeRef.current;
                        if (prevDup.code !== decodedText || now - prevDup.time > 1200) {
                            lastDuplicateNoticeRef.current = { code: decodedText, time: now };
                            const shortLabel = decodedText.length > 26 ? decodedText.slice(0, 24) + '…' : decodedText;
                            setDuplicateNotice(`Đã có: ${shortLabel}`);
                            window.setTimeout(() => setDuplicateNotice(''), 900);
                        }
                        return;
                    }
                    if (existingSerialsRef.current === undefined) {
                        uniqueNew.forEach(s => sessionScannedRef.current.add(s));
                    }
                }
            }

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
        let wasm1DDetector: BarcodeDetectorLike | null = null;
        let wasmCode128Detector: BarcodeDetectorLike | null = null;
        let wasm2DDetector: BarcodeDetectorLike | null = null;
        let wasmFullDetector: BarcodeDetectorLike | null = null;
        let engine: 'native' | 'wasm' = 'wasm';
        let lastFallbackTime = 0;
        let fallbackTick = 0;
        let wasmMissCount = 0;
        let code128Cycle = 0;
        let stickyCode128Mode: Code128EnhanceMode | null = null;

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
                wasm1DDetector = created.wasm1DDetector;
                wasmCode128Detector = created.wasmCode128Detector;
                wasm2DDetector = created.wasm2DDetector;
                wasmFullDetector = created.wasmFullDetector;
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
                                const matched = pickPreferredRearCamera(videoInputs, currentDeviceId);
                                if (matched) setSelectedCameraId(matched.id);
                            }
                        }
                    })
                    .catch(() => {});

                setLoading(false);
                setIsScanning(true);

                // Prepare reusable offscreen canvases for WASM & enhanced 1D strip decoding
                if (!offscreenCanvasRef.current) {
                    offscreenCanvasRef.current = document.createElement('canvas');
                }
                if (!stripCanvasRef.current) {
                    stripCanvasRef.current = document.createElement('canvas');
                }
                if (!crop2DCanvasRef.current) {
                    crop2DCanvasRef.current = document.createElement('canvas');
                }

                /**
                 * Crop center square at FULL native 1:1 camera resolution (up to 1080x1080)
                 * and decode dense 2D codes (DataMatrix 32-serial box labels, high-density QR, PDF417).
                 * Avoids downscaling tiny modules into blur.
                 */
                const detectHighRes2DCrop = async (
                    vid: HTMLVideoElement,
                    enhance: boolean
                ): Promise<boolean> => {
                    if (!wasm2DDetector || !crop2DCanvasRef.current) return false;
                    const vw = vid.videoWidth;
                    const vh = vid.videoHeight;
                    const side = Math.min(1080, Math.round(Math.min(vw, vh) * 0.72));
                    const cropX = Math.max(0, Math.round((vw - side) / 2));
                    const cropY = Math.max(0, Math.round((vh - side) / 2));
                    const cropW = Math.min(side, vw - cropX);
                    const cropH = Math.min(side, vh - cropY);
                    if (cropW < 64 || cropH < 64) return false;

                    const canvas = crop2DCanvasRef.current;
                    if (canvas.width !== cropW || canvas.height !== cropH) {
                        canvas.width = cropW;
                        canvas.height = cropH;
                    }
                    const ctx = canvas.getContext('2d', { willReadFrequently: true });
                    if (!ctx) return false;

                    ctx.drawImage(vid, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
                    if (enhance) {
                        const imgData = ctx.getImageData(0, 0, cropW, cropH);
                        enhanceBarcodeImageData(imgData, false);
                        ctx.putImageData(imgData, 0, 0);
                    }

                    const results = await wasm2DDetector.detect(canvas);
                    if (results && results.length > 0) {
                        const chosen = pickCenterBarcode(results, cropW, cropH);
                        if (chosen) {
                            const mapped = remapBarcodeFromCrop(chosen, cropX, cropY, 1, 1);
                            handleDecoded(mapped, vw, vh);
                            return true;
                        }
                    }
                    return false;
                };

                /**
                 * Crop center horizontal band at near-native resolution, apply auto-contrast + unsharp mask,
                 * and decode with ZXing-C++ WASM 1D detector (handles faded/blurry Code 128 that MLKit misses).
                 */
                const detectEnhanced1DStrip = async (
                    vid: HTMLVideoElement,
                    strongEnhance: boolean
                ): Promise<boolean> => {
                    if (!wasm1DDetector || !stripCanvasRef.current) return false;
                    const vw = vid.videoWidth;
                    const vh = vid.videoHeight;
                    const cropW = Math.round(vw * 0.86);
                    const cropH = Math.round(vh * 0.42);
                    const cropX = Math.round((vw - cropW) / 2);
                    const cropY = Math.round((vh - cropH) / 2);

                    // Keep native pixel density up to 1080px wide so thin Code 128 bars stay crisp
                    const stripScale = Math.min(1, 1080 / Math.max(cropW, cropH));
                    const targetW = Math.max(64, Math.round(cropW * stripScale));
                    const targetH = Math.max(48, Math.round(cropH * stripScale));

                    const canvas = stripCanvasRef.current;
                    if (canvas.width !== targetW || canvas.height !== targetH) {
                        canvas.width = targetW;
                        canvas.height = targetH;
                    }
                    const ctx = canvas.getContext('2d', { willReadFrequently: true });
                    if (!ctx) return false;

                    ctx.drawImage(vid, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH);
                    const imgData = ctx.getImageData(0, 0, targetW, targetH);
                    enhanceBarcodeImageData(imgData, strongEnhance);
                    ctx.putImageData(imgData, 0, 0);

                    const results = await wasm1DDetector.detect(canvas);
                    if (results && results.length > 0) {
                        const chosen = pickCenterBarcode(results, targetW, targetH);
                        if (chosen) {
                            const mapped = remapBarcodeFromCrop(
                                chosen,
                                cropX,
                                cropY,
                                cropW / targetW,
                                cropH / targetH
                            );
                            handleDecoded(mapped, vw, vh);
                            return true;
                        }
                    }
                    return false;
                };

                /**
                 * Specialized multi-strategy Code 128 detector for old, faded, scratched, unevenly lit,
                 * or small/distant labels (keeps 1:1 native bar density + local adaptive contrast + 1.5x zoom + 90deg fallback).
                 * Leaves QR / 2D detection completely untouched.
                 */
                const CODE128_MODES: Code128EnhanceMode[] = [
                    'local-adaptive',
                    'native-unsharp',
                    'upscale-1.5x',
                    'vertical-90',
                ];

                const detectEnhancedCode128 = async (vid: HTMLVideoElement): Promise<boolean> => {
                    if (!wasmCode128Detector || !stripCanvasRef.current) return false;
                    const vw = vid.videoWidth;
                    const vh = vid.videoHeight;

                    const mode: Code128EnhanceMode =
                        stickyCode128Mode ?? CODE128_MODES[code128Cycle++ % CODE128_MODES.length];

                    const canvas = stripCanvasRef.current;
                    const ctx = canvas.getContext('2d', { willReadFrequently: true });
                    if (!ctx) return false;

                    let cropX = 0;
                    let cropY = 0;
                    let cropW = vw;
                    let cropH = vh;
                    let targetW = vw;
                    let targetH = vh;

                    if (mode === 'vertical-90') {
                        cropW = Math.round(vw * 0.34);
                        cropH = Math.round(vh * 0.88);
                        cropX = Math.round((vw - cropW) / 2);
                        cropY = Math.round((vh - cropH) / 2);
                        const rotScale = Math.min(1, 1440 / Math.max(cropW, cropH));
                        // After 90deg CW rotation, width = scaled cropH, height = scaled cropW
                        targetW = Math.max(64, Math.round(cropH * rotScale));
                        targetH = Math.max(48, Math.round(cropW * rotScale));
                        if (canvas.width !== targetW || canvas.height !== targetH) {
                            canvas.width = targetW;
                            canvas.height = targetH;
                        }
                        ctx.save();
                        ctx.translate(targetW / 2, targetH / 2);
                        ctx.rotate(Math.PI / 2);
                        ctx.drawImage(
                            vid,
                            cropX,
                            cropY,
                            cropW,
                            cropH,
                            -targetH / 2,
                            -targetW / 2,
                            targetH,
                            targetW
                        );
                        ctx.restore();
                    } else {
                        const isUpscale = mode === 'upscale-1.5x';
                        cropW = Math.round(vw * (isUpscale ? 0.68 : 0.92));
                        cropH = Math.round(vh * (isUpscale ? 0.24 : 0.32));
                        cropX = Math.round((vw - cropW) / 2);
                        cropY = Math.round((vh - cropH) / 2);

                        const scale = isUpscale
                            ? Math.min(1.5, 1600 / Math.max(1, cropW))
                            : Math.min(1, 1600 / Math.max(1, cropW));
                        targetW = Math.max(64, Math.round(cropW * scale));
                        targetH = Math.max(48, Math.round(cropH * scale));
                        if (canvas.width !== targetW || canvas.height !== targetH) {
                            canvas.width = targetW;
                            canvas.height = targetH;
                        }
                        ctx.imageSmoothingEnabled = isUpscale;
                        if (isUpscale && 'imageSmoothingQuality' in ctx) {
                            ctx.imageSmoothingQuality = 'high';
                        }
                        ctx.drawImage(vid, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH);
                    }

                    const imgData = ctx.getImageData(0, 0, targetW, targetH);
                    enhanceCode128ImageData(imgData, mode);
                    ctx.putImageData(imgData, 0, 0);

                    const results = await wasmCode128Detector.detect(canvas);
                    if (results && results.length > 0) {
                        const chosen = pickCenterBarcode(results, targetW, targetH);
                        if (chosen) {
                            const mapped =
                                mode === 'vertical-90'
                                    ? remapBarcodeFromRotatedCrop(chosen, cropX, cropY, cropW, cropH, targetW, targetH)
                                    : remapBarcodeFromCrop(chosen, cropX, cropY, cropW / targetW, cropH / targetH);
                            handleDecoded(mapped, vw, vh);
                            // Keep sticky mode only while waiting for 2-frame confirmation of this Code 128 value
                            stickyCode128Mode = pending1DConfirmRef.current.value ? mode : null;
                            return true;
                        }
                    }

                    if (stickyCode128Mode === mode) {
                        stickyCode128Mode = null;
                    }
                    return false;
                };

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
                            const boostOn = blurBoostRef.current;
                            if (engine === 'native') {
                                // 1. Native MLKit / Vision: zero-copy direct video detection (instant QR & sharp 1D)
                                const results = await detector!.detect(vid);
                                if (results && results.length > 0) {
                                    const chosen = pickCenterBarcode(results, vid.videoWidth, vid.videoHeight);
                                    if (chosen) {
                                        handleDecoded(chosen, vid.videoWidth, vid.videoHeight);
                                        return;
                                    }
                                }

                                // 2. Hybrid ZXing-C++ WASM fallback on Android for faded/blurry Code 128
                                const now = performance.now();
                                const fallbackInterval = boostOn ? 95 : 200;
                                if (now - lastFallbackTime >= fallbackInterval) {
                                    lastFallbackTime = now;
                                    fallbackTick++;

                                    // If Code 128 just decoded 1 frame, immediately confirm on the winning pass
                                    if (stickyCode128Mode !== null) {
                                        const confirmed = await detectEnhancedCode128(vid);
                                        if (confirmed) return;
                                    }

                                    // Run high-res 1:1 center 2D crop for dense DataMatrix / QR box labels (e.g. 32-serial carton codes)
                                    if (fallbackTick % 2 === 1) {
                                        const found2D = await detectHighRes2DCrop(vid, fallbackTick % 4 === 3);
                                        if (found2D) return;
                                    }

                                    // Run specialized Code 128 enhancement for old/faded labels
                                    const foundCode128 = await detectEnhancedCode128(vid);
                                    if (foundCode128) return;

                                    // Run generic 1D strip for other 1D formats (Code 39, EAN-13, EAN-8) every 2nd tick
                                    if (fallbackTick % 2 === 0) {
                                        const strongPass = boostOn ? fallbackTick % 4 === 0 : false;
                                        const found1D = await detectEnhanced1DStrip(vid, strongPass);
                                        if (found1D) return;
                                    }

                                    // Every 3rd fallback cycle, also run full-frame WASM (catches off-center/rotated codes)
                                    if (wasmFullDetector && fallbackTick % 3 === 0) {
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
                                            const fullResults = await wasmFullDetector.detect(canvas);
                                            if (fullResults && fullResults.length > 0) {
                                                const chosen = pickCenterBarcode(fullResults, targetW, targetH);
                                                if (chosen) handleDecoded(chosen, targetW, targetH);
                                            }
                                        }
                                    }
                                }
                            } else {
                                // ZXing-C++ WASM primary (iOS Safari / Firefox / Desktop)
                                // If Code 128 just decoded 1 frame, immediately confirm on the winning pass
                                if (stickyCode128Mode !== null) {
                                    const confirmed = await detectEnhancedCode128(vid);
                                    if (confirmed) {
                                        wasmMissCount = 0;
                                        return;
                                    }
                                }

                                // Alternate high-res 1:1 center 2D crop (dense DataMatrix/QR) & specialized Code 128 / 1D strip
                                if (wasmMissCount % 3 === 1) {
                                    const found2D = await detectHighRes2DCrop(vid, wasmMissCount % 6 === 4);
                                    if (found2D) {
                                        wasmMissCount = 0;
                                        return;
                                    }
                                } else if (boostOn && wasmMissCount % 3 === 2) {
                                    const foundCode128 = await detectEnhancedCode128(vid);
                                    if (foundCode128) {
                                        wasmMissCount = 0;
                                        return;
                                    }
                                    if (wasmMissCount % 6 === 5) {
                                        const found1D = await detectEnhanced1DStrip(vid, true);
                                        if (found1D) {
                                            wasmMissCount = 0;
                                            return;
                                        }
                                    }
                                }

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
                                        if (chosen) {
                                            wasmMissCount = 0;
                                            handleDecoded(chosen, targetW, targetH);
                                            return;
                                        }
                                    }
                                }

                                wasmMissCount++;
                                if (!boostOn && wasmMissCount % 3 === 0) {
                                    const foundCode128 = await detectEnhancedCode128(vid);
                                    if (foundCode128) {
                                        wasmMissCount = 0;
                                    } else {
                                        const found1D = await detectEnhanced1DStrip(vid, wasmMissCount % 6 === 0);
                                        if (found1D) wasmMissCount = 0;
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
            if (focusResetTimeoutRef.current) window.clearTimeout(focusResetTimeoutRef.current);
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

    const toggleBlurBoostMode = (e: React.MouseEvent) => {
        e.stopPropagation();
        const next = !blurBoostMode;
        setBlurBoostMode(next);
        // When turning on blurry-1D boost, gently bump zoom to 1.5x if currently at 1x
        // so the user can hold the phone slightly farther away for sharper Android autofocus
        if (next && zoomRange && zoom < 1.3 && zoomRange.max >= 1.5) {
            void applyZoomValue(1.5);
        }
    };

    // Tap-to-focus with visual focus ring + auto-restore continuous autofocus for Android
    const handleTapFocus = useCallback(
        async (e: React.MouseEvent) => {
            if (!isScanning || !videoRef.current || !trackRef.current) return;
            const rect = videoRef.current.getBoundingClientRect();
            const relX = e.clientX - rect.left;
            const relY = e.clientY - rect.top;
            setFocusPoint({ x: relX, y: relY });
            window.setTimeout(() => setFocusPoint(null), 900);

            try {
                const track = trackRef.current;
                const x = Math.max(0, Math.min(1, relX / rect.width));
                const y = Math.max(0, Math.min(1, relY / rect.height));
                await track
                    .applyConstraints({
                        advanced: [{ focusMode: 'single-shot', pointsOfInterest: [{ x, y }] } as any],
                    })
                    .catch(async () => {
                        await track.applyConstraints({
                            advanced: [{ focusMode: 'continuous' } as any],
                        });
                    });

                // Prevent Android camera from staying locked at an old focus distance after moving hand
                if (focusResetTimeoutRef.current) {
                    window.clearTimeout(focusResetTimeoutRef.current);
                }
                focusResetTimeoutRef.current = window.setTimeout(() => {
                    const activeTrack = trackRef.current;
                    if (!activeTrack) return;
                    const caps = (activeTrack.getCapabilities?.() ?? {}) as any;
                    if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous')) {
                        void activeTrack
                            .applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] })
                            .catch(() => {});
                    }
                }, 2200);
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

    // Quick zoom presets (1x, 1.5x, 2x, 3x) filtered by hardware range
    const zoomPresets = zoomRange
        ? [1, 1.5, 2, 3].filter((z) => z >= zoomRange.min && z <= zoomRange.max)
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

            {/* Duplicate serial ignored notice */}
            {!flashSuccess && duplicateNotice && (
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
                        gap: 0.75,
                        bgcolor: 'rgba(217, 119, 6, 0.92)',
                        color: '#fff',
                        px: 2,
                        py: 0.75,
                        borderRadius: 99,
                        boxShadow: '0 6px 20px rgba(217, 119, 6, 0.4)',
                        maxWidth: '90%',
                    }}
                >
                    <Typography sx={{ fontWeight: 700, fontSize: '0.82rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {duplicateNotice}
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
                                    label={engineName === 'native' ? 'Hybrid (MLKit+WASM)' : 'Siêu nhạy (WASM)'}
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

                        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ pointerEvents: 'auto' }}>
                            <Chip
                                icon={
                                    <AutoFixHighIcon
                                        sx={{
                                            color: `${blurBoostMode ? '#0f172a' : '#facc15'} !important`,
                                            fontSize: 15,
                                        }}
                                    />
                                }
                                label="Mã mờ"
                                size="small"
                                clickable
                                onClick={toggleBlurBoostMode}
                                sx={{
                                    bgcolor: blurBoostMode ? '#f59e0b' : 'rgba(0,0,0,0.58)',
                                    color: blurBoostMode ? '#0f172a' : '#fff',
                                    fontWeight: 800,
                                    fontSize: '0.72rem',
                                    backdropFilter: 'blur(6px)',
                                    border: blurBoostMode
                                        ? '1px solid #fde68a'
                                        : '1px solid rgba(255,255,255,0.22)',
                                    '&:hover': {
                                        bgcolor: blurBoostMode ? '#fbbf24' : 'rgba(0,0,0,0.78)',
                                    },
                                }}
                            />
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
