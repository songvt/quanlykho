import React, { useEffect, useState, useCallback } from 'react';
import { Box, Typography, IconButton, Paper, Button, Chip } from '@mui/material';
import { X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import QRScanner from '../components/QRScanner';
import { parseSerialInput } from '../utils/serialParser';

const FullScreenScanner: React.FC = () => {
    const navigate = useNavigate();
    const [scanResult, setScanResult] = useState<string | null>(null);
    const [parsedSerials, setParsedSerials] = useState<string[]>([]);

    useEffect(() => {
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = 'auto';
        };
    }, []);

    const handleScanSuccess = useCallback((decodedText: string) => {
        const serials = parseSerialInput(decodedText);
        setScanResult(decodedText);
        setParsedSerials(serials.length > 0 ? serials : [decodedText]);
    }, []);

    const handleClose = () => {
        navigate(-1);
    };

    const handleScanAgain = () => {
        setScanResult(null);
        setParsedSerials([]);
    };

    const handleProcess = (selectedCode?: string) => {
        const target = selectedCode || parsedSerials[0] || scanResult;
        if (!target) return;
        navigate(`/assets?search=${encodeURIComponent(target)}`);
    };

    return (
        <Box
            sx={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                bgcolor: '#000',
                zIndex: 9999,
                display: 'flex',
                flexDirection: 'column',
                color: 'white',
            }}
        >
            {/* Header */}
            <Box
                sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    px: 2,
                    py: 1.5,
                    bgcolor: '#000',
                    borderBottom: '1px solid rgba(255,255,255,0.08)',
                    flexShrink: 0,
                    zIndex: 20,
                }}
            >
                <IconButton onClick={handleClose} sx={{ color: 'white', bgcolor: 'rgba(255,255,255,0.16)' }}>
                    <X size={22} />
                </IconButton>
                <Typography sx={{ fontWeight: 700, fontSize: '1.05rem' }}>
                    Quét mã QR & Barcode
                </Typography>
                <Box sx={{ width: 40 }} />
            </Box>

            {/* Unified Hybrid Scanner Viewport (MLKit + ZXing-C++ WASM + Blurry 1D Boost) */}
            <Box sx={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
                {!scanResult ? (
                    <QRScanner onScanSuccess={handleScanSuccess} height="100%" />
                ) : (
                    <Box
                        sx={{
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            p: 2.5,
                            bgcolor: '#0f172a',
                        }}
                    >
                        <Paper
                            sx={{
                                p: 2.5,
                                borderRadius: '24px',
                                bgcolor: 'white',
                                color: 'black',
                                textAlign: 'center',
                                width: '100%',
                                maxWidth: 420,
                            }}
                        >
                            {parsedSerials.length > 1 ? (
                                <Box mb={2}>
                                    <Typography sx={{ fontWeight: 800, color: 'var(--brand-primary)', fontSize: '1rem', mb: 1 }}>
                                        Tự động tách được {parsedSerials.length} serial:
                                    </Typography>
                                    <Box
                                        sx={{
                                            display: 'flex',
                                            flexWrap: 'wrap',
                                            gap: 1,
                                            maxHeight: 160,
                                            overflowY: 'auto',
                                            p: 1,
                                            bgcolor: '#F8FAFC',
                                            borderRadius: 2,
                                        }}
                                    >
                                        {parsedSerials.map((sn, idx) => (
                                            <Chip
                                                key={idx}
                                                label={sn}
                                                onClick={() => handleProcess(sn)}
                                                clickable
                                                color="primary"
                                                variant="outlined"
                                                size="small"
                                                sx={{ fontWeight: 700 }}
                                            />
                                        ))}
                                    </Box>
                                </Box>
                            ) : (
                                <>
                                    <Typography sx={{ fontWeight: 700, mb: 0.5, color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                                        Kết quả quét:
                                    </Typography>
                                    <Typography sx={{ fontWeight: 800, fontSize: '1.2rem', mb: 2.5, wordBreak: 'break-all' }}>
                                        {parsedSerials[0] || scanResult}
                                    </Typography>
                                </>
                            )}
                            <Box sx={{ display: 'flex', gap: 2 }}>
                                <Button
                                    fullWidth
                                    variant="outlined"
                                    onClick={handleScanAgain}
                                    sx={{
                                        borderRadius: '12px',
                                        py: 1.2,
                                        fontWeight: 700,
                                        color: 'var(--text-secondary)',
                                        borderColor: 'var(--border-color)',
                                    }}
                                >
                                    Quét lại
                                </Button>
                                <Button
                                    fullWidth
                                    variant="contained"
                                    onClick={() => handleProcess()}
                                    sx={{ borderRadius: '12px', py: 1.2, fontWeight: 700, bgcolor: 'var(--brand-primary)' }}
                                >
                                    {parsedSerials.length > 1 ? `Tra cứu (${parsedSerials[0]})` : 'Tra cứu tài sản'}
                                </Button>
                            </Box>
                        </Paper>
                    </Box>
                )}
            </Box>
        </Box>
    );
};

export default FullScreenScanner;
