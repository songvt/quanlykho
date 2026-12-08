import React, { useState, useCallback } from 'react';
import {
    Box, Button, TextField, Autocomplete,
    Paper, Stack, Grid, MenuItem, CircularProgress, useTheme, useMediaQuery
} from '@mui/material';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import CloseIcon from '@mui/icons-material/Close';
import SaveIcon from '@mui/icons-material/Save';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '../../store';
import { addOutboundTransaction, fetchTransactionsForce, importOutboundTransactions } from '../../store/slices/transactionsSlice';
import { selectProductStock, selectDetailedStock, selectWarehouseDetailedStockMap } from '../../store/slices/inventorySlice';
import { WAREHOUSE_TYPES } from '../../utils/warehouse';
import { useNotification } from '../../contexts/NotificationContext';
import { AppButton } from '../Common/AppButton';
import { parseSerialInput, filterNewSerials } from '../../utils/serialParser';
import { playBeep } from '../../utils/audio';
import { useScanDetection } from '../../hooks/useScanDetection';
import SerialChips from '../Common/SerialChips';
import QRScanner from '../QRScanner';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import StockDisplay from '../../pages/Outbound/StockDisplay';
import { sendTelegramNotification } from '../../pages/Outbound/outboundTelegram';

interface OutboundFormProps {
    onSuccess?: (newTransactions: any[]) => void;
}

const OutboundForm: React.FC<OutboundFormProps> = ({ onSuccess }) => {
    const dispatch = useDispatch<AppDispatch>();
    const { items: products } = useSelector((state: RootState) => state.products);
    const { items: employees } = useSelector((state: RootState) => state.employees);
    const { profile } = useSelector((state: RootState) => state.auth);
    const isAdmin = profile?.role === 'admin' || profile?.role === 'manager';
    const { success, error: notifyError, warning: notifyWarning } = useNotification();
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

    // Form state
    const [selectedProduct, setSelectedProduct] = useState('');
    const [quantity, setQuantity] = useState(1);
    const [serial, setSerial] = useState('');
    const [receiver, setReceiver] = useState(isAdmin ? '' : (profile?.full_name || ''));
    const [district, setDistrict] = useState('');
    const [warehouseType, setWarehouseType] = useState('');
    const [itemStatus, setItemStatus] = useState('Hàng mới');
    const [scannedSerials, setScannedSerials] = useState<string[]>([]);
    const [isSaving, setIsSaving] = useState(false);
    const [showScanner, setShowScanner] = useState(false);

    const currentTotalStock = useSelector((state: RootState) => selectProductStock(state, selectedProduct));
    const currentDetailedStock = useSelector((state: RootState) => 
        selectDetailedStock(state, selectedProduct, district, itemStatus)
    );
    const warehouseDetailedStock = useSelector(selectWarehouseDetailedStockMap);
    const resolvedDistrict = district || (
        warehouseType.endsWith('Q12') ? 'Q12' :
        warehouseType.endsWith('HMN') ? 'HMN' :
        warehouseType.endsWith('CCI') ? 'CCI' : ''
    );
    const currentWarehouseStock = warehouseType
        ? (warehouseDetailedStock[`${selectedProduct}|${resolvedDistrict}|${itemStatus}|${warehouseType}`] ?? 
           (warehouseDetailedStock[`${selectedProduct}|${district}|${itemStatus}|${warehouseType}`] ?? 0))
        : 0;

    const handleScanSuccess = useCallback((decodedText: string) => {
        const product = products.find(p => p.id === selectedProduct);
        const isSerialized = product?.category?.toLowerCase() === 'hàng hóa';

        if (isSerialized) {
            const newCodes = parseSerialInput(decodedText);
            setScannedSerials(prev => {
                const uniqueNewCodes = filterNewSerials(newCodes, prev);
                if (uniqueNewCodes.length === 0) {
                    notifyError('Các serial này đã được thêm.');
                    return prev;
                }
                const newer = [...prev, ...uniqueNewCodes];
                setQuantity(newer.length);
                success(`✅ +${uniqueNewCodes.length} serial (tổng: ${newer.length})`);
                return newer;
            });
            // DON'T close scanner — keep scanning in continuous mode
        } else {
            setSerial(decodedText);
            setShowScanner(false);
            success('Đã quét mã thành công!');
        }
    }, [selectedProduct, products, success, notifyError]);

    useScanDetection((code) => {
        playBeep();
        handleScanSuccess(code);
    });

    const handleManualAddSerial = () => {
        if (!serial.trim()) return;
        const newCodes = parseSerialInput(serial);
        if (newCodes.length === 0) return;
        setScannedSerials(prev => {
            const uniqueNewCodes = filterNewSerials(newCodes, prev);
            if (uniqueNewCodes.length === 0) {
                notifyError('Serial đã tồn tại.');
                return prev;
            }
            const newer = [...prev, ...uniqueNewCodes];
            setQuantity(newer.length);
            return newer;
        });
        setSerial('');
    };

    const handleRemoveSerial = (code: string) => {
        setScannedSerials(prev => {
            const newer = prev.filter(s => s !== code);
            setQuantity(newer.length > 0 ? newer.length : 1);
            return newer;
        });
    };

    const handleSave = async () => {
        if (!selectedProduct) return notifyError('Vui lòng chọn vật tư hàng hóa');
        if (!receiver) return notifyError('Vui lòng nhập người nhận');
        if (!warehouseType) return notifyError('Vui lòng chọn kho xuất');
        
        const product = products.find(p => p.id === selectedProduct);
        const isSerialized = product?.category?.toLowerCase() === 'hàng hóa';
        const serialList = isSerialized ? (scannedSerials.length > 0 ? scannedSerials : parseSerialInput(serial)) : [];
        const totalQuantity = isSerialized ? serialList.length : Number(quantity);

        if (isSerialized && serialList.length === 0) return notifyError('Vui lòng quét serial');
        
        // Kiểm tra tồn kho
        if (totalQuantity > currentTotalStock) {
            if (!isAdmin) {
                return notifyError(`Vượt quá tổng tồn kho (Hiện có: ${currentTotalStock})`);
            } else {
                notifyWarning(`⚠️ Cảnh báo: Vượt quá tổng tồn kho (Hiện có: ${currentTotalStock}) — Đang xuất âm theo quyền Admin!`);
            }
        }
        
        if (district && totalQuantity > currentDetailedStock) {
            if (!isAdmin) {
                return notifyError(`Kho "${district}" không đủ tồn (Hiện có: ${currentDetailedStock})`);
            } else {
                notifyWarning(`⚠️ Cảnh báo: Kho "${district}" không đủ tồn (Hiện có: ${currentDetailedStock}) — Đang xuất âm theo quyền Admin!`);
            }
        }

        if (totalQuantity > currentWarehouseStock) {
            if (!isAdmin) {
                return notifyError(`Kho ${warehouseType} không đủ tồn (Hiện có: ${currentWarehouseStock})`);
            } else {
                notifyWarning(`⚠️ Cảnh báo: Kho ${warehouseType} không đủ tồn (Hiện có: ${currentWarehouseStock}) — Đang xuất âm theo quyền Admin!`);
            }
        }

        setIsSaving(true);
        try {
            const newTransactions: any[] = [];
            const price = product?.unit_price || 0;
            const productName = product?.name || selectedProduct;
            const saveDistrict = district || resolvedDistrict;

            if (isSerialized) {
                const txPayloads = serialList.map(code => ({
                    product_id: selectedProduct, 
                    quantity: 1, 
                    serial_code: code,
                    group_name: receiver,
                    receiver_name: receiver,
                    receiver_group: receiver,
                    unit_price: price, 
                    district: saveDistrict, 
                    item_status: itemStatus,
                    warehouse_type: warehouseType,
                    user_id: profile?.id,
                    created_by: profile?.full_name || profile?.username || profile?.email || 'system'
                }));
                
                // Sử dụng bulk thunk để tối ưu hiệu suất
                const res = await dispatch(importOutboundTransactions(txPayloads)).unwrap();
                const items = Array.isArray(res) ? res : [res];
                items.forEach(item => newTransactions.push({ ...item, product_name: productName }));
            } else {
                const res = await dispatch(addOutboundTransaction({
                    product_id: selectedProduct, quantity: totalQuantity,
                    group_name: receiver, 
                    receiver_name: receiver,
                    receiver_group: receiver,
                    unit_price: price, district: saveDistrict, item_status: itemStatus,
                    warehouse_type: warehouseType,
                    user_id: profile?.id,
                    created_by: profile?.full_name || profile?.username || profile?.email || 'system'
                })).unwrap();
                newTransactions.push({ ...res, product_name: productName });
            }

            if (newTransactions.length > 0) {
                const productsMap: Record<string, string> = {};
                products.forEach(p => productsMap[p.id] = p.name);
                sendTelegramNotification('XUẤT KHO THÀNH CÔNG', newTransactions, productsMap, receiver);
                onSuccess?.(newTransactions);
                dispatch(fetchTransactionsForce()); // Refresh list
            }

            success('Xuất kho thành công!');
            setScannedSerials([]);
            setSerial('');
            setQuantity(1);
        } catch (err: any) {
            notifyError(err.message || 'Lỗi khi xuất kho');
        } finally {
            setIsSaving(false);
        }
    };

    const isSerialized = products.find(p => p.id === selectedProduct)?.category?.toLowerCase() === 'hàng hóa';

    return (
        <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid', borderColor: 'divider' }}>
            <Grid container spacing={2}>
                <Grid size={{ xs: 12 }}>
                    <Box display="flex" gap={1}>
                        <Autocomplete
                            fullWidth options={products}
                            getOptionLabel={(option) => option.name}
                            filterOptions={(options, state) => {
                                const q = state.inputValue.trim().toLowerCase();
                                if (!q) return options;
                                return options.filter(o => o.name.toLowerCase().includes(q) || (o.item_code || '').toLowerCase().includes(q));
                            }}
                            value={products.find(p => p.id === selectedProduct) || null}
                            onChange={(_, nv) => { setSelectedProduct(nv?.id || ''); setScannedSerials([]); setQuantity(1); }}
                            renderInput={(params) => <TextField {...params} label="Chọn vật tư hàng hóa" size="small" />}
                        />
                    </Box>
                    {selectedProduct && <Box mt={1}><StockDisplay productId={selectedProduct} /></Box>}
                </Grid>

                <Grid size={{ xs: 12, md: 2 }}>
                    <TextField
                        fullWidth label="Số lượng" type="number" value={quantity}
                        onChange={e => setQuantity(Number(e.target.value))} size="small"
                        disabled={isSerialized}
                    />
                </Grid>

                <Grid size={{ xs: 12, md: 4 }}>
                    <Autocomplete
                        fullWidth options={employees} freeSolo
                        getOptionLabel={(option: any) => typeof option === 'string' ? option : `${option.full_name} (${option.username || ''})`}
                        value={receiver}
                        onInputChange={(_, nv) => setReceiver(nv)}
                        onChange={(_, nv: any) => {
                            if (typeof nv === 'object' && nv) {
                                setReceiver(nv.full_name || '');
                                // Không tự động nhảy kho xuất theo quận/huyện của nhân viên nhận
                            }
                        }}
                        renderInput={(params) => <TextField {...params} label="Người nhận" size="small" />}
                    />
                </Grid>

                <Grid size={{ xs: 12, md: 3 }}>
                    <TextField
                        fullWidth select label="Kho xuất (Quận/Huyện)" value={district}
                        onChange={e => setDistrict(e.target.value)} size="small"
                    >
                        <MenuItem value=""><em>-- Toàn hệ thống --</em></MenuItem>
                        <MenuItem value="Q12">Q12</MenuItem>
                        <MenuItem value="HMN">HMN</MenuItem>
                        <MenuItem value="CCI">CCI</MenuItem>
                    </TextField>
                </Grid>

                <Grid size={{ xs: 12, md: 3 }}>
                    <TextField fullWidth select required label="Kho xuất" value={warehouseType}
                        onChange={e => {
                            const val = e.target.value;
                            setWarehouseType(val);
                            if (!district && val) {
                                if (val.endsWith('Q12')) setDistrict('Q12');
                                else if (val.endsWith('HMN')) setDistrict('HMN');
                                else if (val.endsWith('CCI')) setDistrict('CCI');
                            }
                        }} size="small">
                        <MenuItem value=""><em>-- Chọn kho --</em></MenuItem>
                        {WAREHOUSE_TYPES.map(warehouse => <MenuItem key={warehouse} value={warehouse}>{warehouse}</MenuItem>)}
                    </TextField>
                </Grid>

                <Grid size={{ xs: 12, md: 3 }}>
                    <TextField
                        fullWidth select label="Trạng thái hàng" value={itemStatus}
                        onChange={e => setItemStatus(e.target.value)} size="small"
                    >
                        <MenuItem value="Hàng mới">Hàng mới</MenuItem>
                        <MenuItem value="Hàng thu hồi">Hàng thu hồi</MenuItem>
                    </TextField>
                </Grid>

                {isSerialized && (
                    <Grid size={{ xs: 12 }}>
                        <Paper variant="outlined" sx={{ p: 2, bgcolor: 'grey.50' }}>
                            <Stack direction="row" spacing={1} mb={1}>
                                <TextField
                                    fullWidth label="Serial Code" value={serial} onChange={e => setSerial(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && handleManualAddSerial()} size="small"
                                    placeholder="Nhập serial rồi Enter, hoặc bấm quét camera →"
                                />
                                <Button variant="outlined" onClick={() => setShowScanner(true)}><QrCodeScannerIcon /></Button>
                            </Stack>
                            <SerialChips serials={scannedSerials} onRemove={handleRemoveSerial} />
                        </Paper>
                    </Grid>
                )}

                <Grid size={{ xs: 12 }}>
                    <Box display="flex" justifyContent="flex-end">
                        <AppButton
                            variant="contained"
                            color="primary"
                            onClick={handleSave}
                            disabled={isSaving}
                            icon={isSaving ? <CircularProgress size={20} color="inherit" /> : <SaveIcon />}
                            title="Xác Nhận Xuất Kho"
                        />
                    </Box>
                </Grid>
            </Grid>

            {/* Scanner Dialog — AppSheet-style full-screen on mobile, continuous ultra-fast scan */}
            <Dialog
                open={showScanner}
                onClose={() => setShowScanner(false)}
                fullScreen={isMobile}
                maxWidth="sm"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: isMobile ? 0 : 3,
                        bgcolor: '#0b0f19',
                        display: 'flex',
                        flexDirection: 'column',
                        overflow: 'hidden',
                    },
                }}
            >
                <DialogTitle sx={{ fontWeight: 900, textAlign: 'center', color: '#38bdf8', py: 1.25, px: 2, bgcolor: '#0b0f19' }}>
                    QUÉT SERIAL XUẤT KHO
                    {scannedSerials.length > 0 && (
                        <Box component="span" sx={{ display: 'block', fontSize: '0.85rem', color: '#4ade80', fontWeight: 700 }}>
                            <CheckCircleIcon sx={{ fontSize: 16, verticalAlign: 'middle', mr: 0.5 }} />
                            Đã quét: {scannedSerials.length} serial
                        </Box>
                    )}
                </DialogTitle>
                <DialogContent sx={{ p: 0, flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    <Box sx={{ flex: 1, minHeight: isMobile ? 0 : 440, display: 'flex' }}>
                        <QRScanner
                            onScanSuccess={handleScanSuccess}
                            onScanFailure={() => {}}
                            height={isMobile ? '100%' : 440}
                            continuous={isSerialized}
                            scannedCount={scannedSerials.length}
                            existingSerials={isSerialized ? scannedSerials : undefined}
                        />
                    </Box>
                    <Box p={1.5} textAlign="center" sx={{ bgcolor: '#0b0f19', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                        <Button
                            variant="contained"
                            color="primary"
                            fullWidth={isMobile}
                            size="large"
                            onClick={() => setShowScanner(false)}
                            startIcon={<CheckCircleIcon />}
                            sx={{ fontWeight: 800, borderRadius: 2.5, py: 1.25 }}
                        >
                            {scannedSerials.length > 0
                                ? `Xong (${scannedSerials.length} serial)`
                                : 'Đóng Camera'}
                        </Button>
                    </Box>
                </DialogContent>
            </Dialog>
        </Paper>
    );
};

export default OutboundForm;
