import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
    Box,
    Paper,
    Grid,
    Stack,
    TextField,
    MenuItem,
    Autocomplete,
    Button,
    Typography,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TablePagination,
    Checkbox,
    Chip,
    IconButton,
    Tooltip,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    CircularProgress,
    InputAdornment,
    Alert,
    Card,
    CardContent,
    Divider,
    useTheme,
    useMediaQuery,
} from '@mui/material';
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner';
import SaveIcon from '@mui/icons-material/Save';
import DeleteIcon from '@mui/icons-material/Delete';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import SyncIcon from '@mui/icons-material/Sync';
import SearchIcon from '@mui/icons-material/Search';
import PlaylistAddCheckIcon from '@mui/icons-material/PlaylistAddCheck';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

import type { RootState, AppDispatch } from '../store';
import { fetchProducts } from '../store/slices/productsSlice';
import { useNotification } from '../contexts/NotificationContext';
import PageHeader from '../components/Common/PageHeader';
import SerialChips from '../components/Common/SerialChips';
import QRScanner from '../components/QRScanner';
import VoiceSearchButton from '../components/VoiceSearchButton';
import { useScanDetection } from '../hooks/useScanDetection';
import { filterNewSerials } from '../utils/serialParser';
import { playBeep } from '../utils/audio';
import { exportStandardReport } from '../utils/excelUtils';
import {
    bulkSerialEntriesService,
    BULK_SERIAL_DISTRICTS,
    BULK_SERIAL_STATUSES,
    splitBulkSerials,
    formatEntryTime,
    type BulkSerialEntry,
} from '../services/bulkSerialEntries';

const formatCurrency = (val: number) =>
    new Intl.NumberFormat('vi-VN').format(Number(val) || 0);

const BulkSerialEntryPage: React.FC = () => {
    const dispatch = useDispatch<AppDispatch>();
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    const { items: products, status: productStatus } = useSelector((state: RootState) => state.products);
    const { profile } = useSelector((state: RootState) => state.auth);
    const { success, error: notifyError, warning: notifyWarning } = useNotification();

    // Data state
    const [entries, setEntries] = useState<BulkSerialEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);

    // Form state
    const [selectedProductId, setSelectedProductId] = useState('');
    const [district, setDistrict] = useState('');
    const [itemStatus, setItemStatus] = useState<string>('Hàng mới');
    const [serialInput, setSerialInput] = useState('');
    const [pendingSerials, setPendingSerials] = useState<string[]>([]);
    const [showScanner, setShowScanner] = useState(false);
    const [formTriedSubmit, setFormTriedSubmit] = useState(false);

    // Filter & Pagination state
    const [searchText, setSearchText] = useState('');
    const [filterDistrict, setFilterDistrict] = useState('');
    const [filterStatus, setFilterStatus] = useState('');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(25);

    // Selection & Delete dialog state
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [deleteTargetIds, setDeleteTargetIds] = useState<string[] | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const pendingSerialsRef = useRef<string[]>([]);
    useEffect(() => {
        pendingSerialsRef.current = pendingSerials;
    }, [pendingSerials]);

    const selectedProduct = useMemo(
        () => products.find((p) => p.id === selectedProductId) || null,
        [products, selectedProductId]
    );

    const loadEntries = useCallback(async () => {
        setLoading(true);
        try {
            const data = await bulkSerialEntriesService.fetchAll();
            setEntries(data);
        } catch (err: any) {
            notifyError(err?.message || 'Không thể tải danh sách nhập serial hàng loạt');
        } finally {
            setLoading(false);
        }
    }, [notifyError]);

    useEffect(() => {
        if (productStatus === 'idle') {
            dispatch(fetchProducts());
        }
    }, [productStatus, dispatch]);

    useEffect(() => {
        loadEntries();
    }, [loadEntries]);

    // Tự động tách serial chùm ngay từ ô nhập (preview số lượng serial)
    const previewInputSerials = useMemo(() => splitBulkSerials(serialInput), [serialInput]);

    // Danh sách serial cuối cùng sẽ lưu = pendingSerials + serials đang nằm trong ô input (unique)
    const effectiveSerials = useMemo(() => {
        if (previewInputSerials.length === 0) return pendingSerials;
        const extra = filterNewSerials(previewInputSerials, pendingSerials);
        return [...pendingSerials, ...extra];
    }, [pendingSerials, previewInputSerials]);

    const appendSerialsFromRaw = useCallback(
        (rawText: string, showToast = true) => {
            const parsed = splitBulkSerials(rawText);
            if (parsed.length === 0) return;

            const current = pendingSerialsRef.current;
            const uniqueNew = filterNewSerials(parsed, current);

            if (uniqueNew.length === 0) {
                if (showToast) {
                    notifyWarning(
                        parsed.length === 1
                            ? `Serial "${parsed[0]}" đã có trong danh sách chờ lưu`
                            : `Tất cả ${parsed.length} serial đã có trong danh sách chờ lưu`
                    );
                }
                return;
            }

            const next = [...current, ...uniqueNew];
            pendingSerialsRef.current = next;
            setPendingSerials(next);
            if (showToast) {
                success(`Đã tách & thêm ${uniqueNew.length} serial (tổng chờ lưu: ${next.length} dòng)`);
            }
        },
        [success, notifyWarning]
    );

    const handleScanSuccess = useCallback(
        (decodedText: string) => {
            appendSerialsFromRaw(decodedText, true);
        },
        [appendSerialsFromRaw]
    );

    const handlePhysicalScan = useCallback(
        (code: string) => {
            playBeep();
            appendSerialsFromRaw(code, true);
            setSerialInput('');
        },
        [appendSerialsFromRaw]
    );

    useScanDetection(handlePhysicalScan, { preventDefault: true });

    const handleAddInputToList = () => {
        if (!serialInput.trim()) return;
        appendSerialsFromRaw(serialInput, true);
        setSerialInput('');
    };

    const handleSerialPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
        const pasted = e.clipboardData?.getData('text') || '';
        if (!pasted) return;
        // Nếu chuỗi dán có chứa phân tách chùm (khoảng trắng, dấu phẩy, chấm phẩy, xuống dòng char(10)/char(13), tab, |)
        if (/[\r\n\t\s,;|]/.test(pasted)) {
            e.preventDefault();
            const combined = serialInput.trim() ? `${serialInput}\n${pasted}` : pasted;
            appendSerialsFromRaw(combined, true);
            setSerialInput('');
        }
    };

    const handleSerialKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            if (serialInput.trim()) {
                playBeep();
                appendSerialsFromRaw(serialInput, true);
                setSerialInput('');
            }
        }
    };

    const handleRemovePendingSerial = (code: string) => {
        setPendingSerials((prev) => prev.filter((s) => s !== code));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormTriedSubmit(true);
        if (!selectedProductId) {
            notifyError('Vui lòng chọn Tên vật tư trước khi lưu');
            return;
        }
        if (!district) {
            notifyError('Vui lòng chọn Quận/Huyện trước khi lưu');
            return;
        }
        if (!itemStatus) {
            notifyError('Vui lòng chọn Trạng thái trước khi lưu');
            return;
        }
        if (effectiveSerials.length === 0) {
            notifyError('Vui lòng nhập hoặc quét ít nhất 1 mã serial');
            return;
        }

        setIsSaving(true);
        try {
            const result = await bulkSerialEntriesService.createBatch({
                product_id: selectedProductId,
                serials: effectiveSerials,
                district,
                item_status: itemStatus,
                created_by: profile?.full_name || profile?.email || 'system',
            });

            setEntries((prev) => [...result.data, ...prev]);
            setSerialInput('');
            setPendingSerials([]);
            setFormTriedSubmit(false);
            setPage(0);
            success(
                `Đã lưu ${result.data.length} dòng serial (SL = 1/dòng) vào Supabase${
                    result.syncQueued ? ' và xếp hàng đồng bộ Google Sheets' : ''
                }`
            );
        } catch (err: any) {
            notifyError(err?.message || 'Lỗi khi lưu danh sách serial');
        } finally {
            setIsSaving(false);
        }
    };

    // Filtering
    const filteredEntries = useMemo(() => {
        const kw = searchText.trim().toLowerCase();
        return entries.filter((row) => {
            if (filterDistrict && row.district !== filterDistrict) return false;
            if (filterStatus && row.item_status !== filterStatus) return false;
            if (kw) {
                const matchName = row.product_name?.toLowerCase().includes(kw);
                const matchCode = row.item_code?.toLowerCase().includes(kw);
                const matchSerial = row.serial_code?.toLowerCase().includes(kw);
                const matchDistrict = row.district?.toLowerCase().includes(kw);
                if (!matchName && !matchCode && !matchSerial && !matchDistrict) return false;
            }
            return true;
        });
    }, [entries, searchText, filterDistrict, filterStatus]);

    const pagedEntries = useMemo(
        () => filteredEntries.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
        [filteredEntries, page, rowsPerPage]
    );

    const totalQuantity = useMemo(
        () => filteredEntries.reduce((sum, r) => sum + (Number(r.quantity) || 1), 0),
        [filteredEntries]
    );
    const totalValue = useMemo(
        () => filteredEntries.reduce((sum, r) => sum + (Number(r.unit_price) || 0) * (Number(r.quantity) || 1), 0),
        [filteredEntries]
    );

    const allFilteredSelected =
        filteredEntries.length > 0 &&
        filteredEntries.every((r) => selectedIds.includes(r.id));

    const handleToggleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedIds(filteredEntries.map((r) => r.id));
        } else {
            setSelectedIds([]);
        }
    };

    const handleToggleRow = (id: string) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    const handleConfirmDelete = async () => {
        if (!deleteTargetIds || deleteTargetIds.length === 0) return;
        setIsDeleting(true);
        try {
            await bulkSerialEntriesService.deleteByIds(deleteTargetIds);
            const idSet = new Set(deleteTargetIds);
            setEntries((prev) => prev.filter((r) => !idSet.has(r.id)));
            setSelectedIds((prev) => prev.filter((id) => !idSet.has(id)));
            success(`Đã xóa ${deleteTargetIds.length} dòng và đồng bộ Google Sheets`);
            setDeleteTargetIds(null);
        } catch (err: any) {
            notifyError(err?.message || 'Lỗi khi xóa dòng serial');
        } finally {
            setIsDeleting(false);
        }
    };

    const handleManualSyncSheet = async () => {
        setIsSyncing(true);
        try {
            const res = await bulkSerialEntriesService.syncToGoogleSheet();
            success(`Đã đồng bộ ${res.count} dòng sang Google Sheet (tab bulk_serial_entries)`);
        } catch (err: any) {
            notifyError(err?.message || 'Lỗi khi đồng bộ Google Sheets');
        } finally {
            setIsSyncing(false);
        }
    };

    const handleExportExcel = async () => {
        if (filteredEntries.length === 0) {
            notifyWarning('Không có dữ liệu để xuất báo cáo Excel');
            return;
        }
        try {
            const exportRows = filteredEntries.map((row, idx) => ({
                stt: idx + 1,
                entry_time: formatEntryTime(row.entry_time),
                product_name: row.product_name,
                serial_code: String(row.serial_code || ''),
                quantity: Number(row.quantity) || 1,
                unit_price: Number(row.unit_price) || 0,
                district: row.district,
                item_status: row.item_status,
            }));

            const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
            await exportStandardReport(
                exportRows,
                `Bao_Cao_Nhap_Serial_Hang_Loat_${today}.xlsx`,
                'BÁO CÁO NHẬP SERIAL HÀNG LOẠT',
                [
                    { header: 'STT', key: 'stt', width: 7, align: 'center' },
                    { header: 'Thời gian', key: 'entry_time', width: 20, align: 'center' },
                    { header: 'Tên vật tư', key: 'product_name', width: 34, align: 'left' },
                    { header: 'Serial', key: 'serial_code', width: 24, align: 'left' },
                    { header: 'SL', key: 'quantity', width: 8, align: 'center' },
                    { header: 'Đơn giá', key: 'unit_price', width: 16, align: 'right' },
                    { header: 'Quận/Huyện', key: 'district', width: 14, align: 'center' },
                    { header: 'Trạng thái', key: 'item_status', width: 22, align: 'center' },
                ],
                profile?.full_name || 'Admin'
            );
            success(`Đã xuất báo cáo Excel (${exportRows.length} dòng)`);
        } catch (err: any) {
            notifyError(err?.message || 'Lỗi khi xuất file Excel');
        }
    };

    const getStatusChipStyle = (status: string) => {
        if (status === 'Hàng mới') {
            return { bgcolor: '#ecfdf5', color: '#059669', borderColor: '#a7f3d0' };
        }
        if (status === 'Hàng thu hồi bảo hành') {
            return { bgcolor: '#fffbeb', color: '#d97706', borderColor: '#fde68a' };
        }
        return { bgcolor: '#fef2f2', color: '#dc2626', borderColor: '#fecaca' };
    };

    return (
        <Box
            p={{ xs: 1.5, sm: 3 }}
            pb={{ xs: 10, sm: 3 }}
            sx={{ maxWidth: '100%', mx: 'auto', width: '100%', overflowX: 'hidden' }}
        >
            <PageHeader
                title="NHẬP SERIAL HÀNG LOẠT"
                icon={<PlaylistAddCheckIcon sx={{ fontSize: 26 }} />}
                gradientType="blue"
                actions={
                    <Stack
                        direction="row"
                        spacing={1}
                        flexWrap="wrap"
                        useFlexGap
                        sx={{ width: { xs: '100%', sm: 'auto' } }}
                    >
                        {selectedIds.length > 0 && (
                            <Button
                                variant="contained"
                                color="error"
                                size="small"
                                startIcon={<DeleteIcon />}
                                onClick={() => setDeleteTargetIds(selectedIds)}
                                sx={{ borderRadius: 2, fontWeight: 700, textTransform: 'none', flex: { xs: '1 1 auto', sm: '0 0 auto' } }}
                            >
                                Xóa ({selectedIds.length})
                            </Button>
                        )}
                        <Button
                            variant="contained"
                            color="info"
                            size="small"
                            startIcon={isSyncing ? <CircularProgress size={16} color="inherit" /> : <SyncIcon />}
                            onClick={handleManualSyncSheet}
                            disabled={isSyncing}
                            sx={{
                                borderRadius: 2,
                                fontWeight: 700,
                                textTransform: 'none',
                                color: '#ffffff',
                                flex: { xs: '1 1 auto', sm: '0 0 auto' },
                            }}
                        >
                            {isSyncing ? 'Đang đồng bộ...' : 'Đồng bộ Sheet'}
                        </Button>
                        <Button
                            variant="contained"
                            color="success"
                            size="small"
                            startIcon={<FileDownloadIcon />}
                            onClick={handleExportExcel}
                            disabled={filteredEntries.length === 0}
                            sx={{
                                borderRadius: 2,
                                fontWeight: 700,
                                textTransform: 'none',
                                color: '#ffffff',
                                flex: { xs: '1 1 auto', sm: '0 0 auto' },
                            }}
                        >
                            Xuất Excel
                        </Button>
                    </Stack>
                }
            />

            {/* Form Nhập Serial Hàng Loạt */}
            <Paper
                component="form"
                noValidate
                onSubmit={handleSubmit}
                elevation={0}
                sx={{
                    p: { xs: 2, sm: 3 },
                    mb: 3,
                    borderRadius: 3,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                }}
            >
                <Typography variant="subtitle1" fontWeight={700} mb={2} color="text.primary">
                    Thêm mới serial hàng loạt
                </Typography>

                <Grid container spacing={2}>
                    <Grid size={{ xs: 12, md: 5 }}>
                        <Autocomplete
                            options={products}
                            value={selectedProduct}
                            onChange={(_, newValue) => setSelectedProductId(newValue?.id || '')}
                            getOptionLabel={(option) =>
                                `${option.name}${option.item_code ? ` (${option.item_code})` : ''}`
                            }
                            isOptionEqualToValue={(option, value) => option.id === value.id}
                            renderOption={(props, option) => {
                                const { key, ...rest } = props;
                                return (
                                    <li key={key} {...rest}>
                                        <Box>
                                            <Typography variant="body2" fontWeight={600}>
                                                {option.name}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                Mã: {option.item_code || '-'} • Đơn giá: {formatCurrency(option.unit_price)} đ
                                            </Typography>
                                        </Box>
                                    </li>
                                );
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    label="Tên vật tư *"
                                    size="small"
                                    error={formTriedSubmit && !selectedProductId}
                                    helperText={formTriedSubmit && !selectedProductId ? 'Vui lòng chọn vật tư' : undefined}
                                    placeholder="Chọn vật tư từ danh mục sản phẩm..."
                                />
                            )}
                        />
                    </Grid>

                    <Grid size={{ xs: 6, md: 1.5 }}>
                        <TextField
                            fullWidth
                            label="SL / dòng"
                            value={1}
                            size="small"
                            InputProps={{ readOnly: true }}
                            helperText="Mặc định 1"
                        />
                    </Grid>

                    <Grid size={{ xs: 6, md: 2 }}>
                        <TextField
                            fullWidth
                            label="Đơn giá (VNĐ)"
                            value={selectedProduct ? formatCurrency(selectedProduct.unit_price) : '0'}
                            size="small"
                            InputProps={{ readOnly: true }}
                            helperText="Lấy từ bảng SP"
                        />
                    </Grid>

                    <Grid size={{ xs: 12, sm: 6, md: 1.5 }}>
                        <TextField
                            fullWidth
                            select
                            label="Quận/Huyện *"
                            value={district}
                            onChange={(e) => setDistrict(e.target.value)}
                            error={formTriedSubmit && !district}
                            helperText={formTriedSubmit && !district ? 'Chọn Quận/Huyện' : undefined}
                            size="small"
                        >
                            <MenuItem value="">
                                <em>-- Chọn --</em>
                            </MenuItem>
                            {BULK_SERIAL_DISTRICTS.map((d) => (
                                <MenuItem key={d} value={d}>
                                    {d}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 6, md: 2 }}>
                        <TextField
                            fullWidth
                            select
                            label="Trạng thái *"
                            value={itemStatus}
                            onChange={(e) => setItemStatus(e.target.value)}
                            error={formTriedSubmit && !itemStatus}
                            helperText={formTriedSubmit && !itemStatus ? 'Chọn Trạng thái' : undefined}
                            size="small"
                        >
                            <MenuItem value="">
                                <em>-- Chọn trạng thái --</em>
                            </MenuItem>
                            {BULK_SERIAL_STATUSES.map((st) => (
                                <MenuItem key={st} value={st}>
                                    {st}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Grid>

                    {/* Ô nhập Serial / Serial chùm */}
                    <Grid size={{ xs: 12 }}>
                        <Paper
                            variant="outlined"
                            sx={{
                                p: 2,
                                bgcolor: 'action.hover',
                                borderColor: 'divider',
                                borderRadius: 2,
                            }}
                        >
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems="flex-start">
                                <TextField
                                    fullWidth
                                    multiline
                                    minRows={2}
                                    maxRows={5}
                                    label="Serial / Serial chùm (Quét liên tiếp hoặc dán chuỗi)"
                                    value={serialInput}
                                    onChange={(e) => setSerialInput(e.target.value)}
                                    onPaste={handleSerialPaste}
                                    onKeyDown={handleSerialKeyDown}
                                    placeholder="Quét liên tiếp bằng máy quét/camera hoặc dán chuỗi chùm (ngăn cách bởi khoảng trắng, dấu phẩy ',', chấm phẩy ';', xuống dòng char(10)...) — hệ thống tự tách thành từng dòng..."
                                    size="small"
                                    sx={{ bgcolor: 'background.paper', borderRadius: 1 }}
                                />
                                <Stack
                                    direction={{ xs: 'row', sm: 'column' }}
                                    spacing={1}
                                    sx={{ flexShrink: 0, width: { xs: '100%', sm: 'auto' } }}
                                >
                                    <Button
                                        variant="contained"
                                        color="primary"
                                        size={isMobile ? 'medium' : 'small'}
                                        startIcon={<QrCodeScannerIcon />}
                                        onClick={() => setShowScanner(true)}
                                        sx={{
                                            whiteSpace: 'nowrap',
                                            borderRadius: 2,
                                            fontWeight: 700,
                                            textTransform: 'none',
                                            color: '#ffffff',
                                            flex: { xs: 1, sm: 'none' },
                                            py: isMobile ? 1.1 : 0.9,
                                        }}
                                    >
                                        Quét QR
                                    </Button>
                                    <Button
                                        variant="outlined"
                                        color="info"
                                        size={isMobile ? 'medium' : 'small'}
                                        startIcon={<AddIcon />}
                                        onClick={handleAddInputToList}
                                        disabled={previewInputSerials.length === 0}
                                        sx={{
                                            whiteSpace: 'nowrap',
                                            borderRadius: 2,
                                            fontWeight: 600,
                                            textTransform: 'none',
                                            flex: { xs: 1, sm: 'none' },
                                            py: isMobile ? 1.1 : 0.9,
                                        }}
                                    >
                                        Tách & Thêm ({previewInputSerials.length})
                                    </Button>
                                </Stack>
                            </Stack>

                            {pendingSerials.length > 0 && (
                                <Box mt={2}>
                                    <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
                                        <Typography variant="caption" fontWeight={700} color="primary.main">
                                            Danh sách serial đã tách ({pendingSerials.length} dòng):
                                        </Typography>
                                        <Button
                                            size="small"
                                            color="error"
                                            onClick={() => setPendingSerials([])}
                                        >
                                            Xóa tất cả
                                        </Button>
                                    </Stack>
                                    <SerialChips
                                        serials={pendingSerials}
                                        onRemove={handleRemovePendingSerial}
                                        maxVisible={20}
                                    />
                                </Box>
                            )}

                            {effectiveSerials.length > 0 && (
                                <Alert
                                    severity={!selectedProductId || !district || !itemStatus ? 'warning' : 'info'}
                                    sx={{ mt: 2, py: 0.5, borderRadius: 2 }}
                                >
                                    {!selectedProductId || !district || !itemStatus ? (
                                        <>
                                            Đã tách <strong>{effectiveSerials.length}</strong> serial. Hãy chọn đủ{' '}
                                            <strong>
                                                {[
                                                    !selectedProductId ? 'Tên vật tư' : '',
                                                    !district ? 'Quận/Huyện' : '',
                                                    !itemStatus ? 'Trạng thái' : '',
                                                ].filter(Boolean).join(', ')}
                                            </strong>{' '}
                                            rồi bấm Lưu.
                                        </>
                                    ) : (
                                        <>
                                            Sẵn sàng lưu <strong>{effectiveSerials.length}</strong> dòng serial riêng biệt (mỗi dòng SL = 1, Thời gian hệ thống tự sinh).
                                        </>
                                    )}
                                </Alert>
                            )}
                        </Paper>
                    </Grid>

                    <Grid size={{ xs: 12 }}>
                        <Stack direction="row" justifyContent="flex-end" spacing={1.5}>
                            <Button
                                type="submit"
                                variant="contained"
                                fullWidth={isMobile}
                                size={isMobile ? 'large' : 'medium'}
                                disabled={isSaving || effectiveSerials.length === 0}
                                startIcon={isSaving ? <CircularProgress size={18} color="inherit" /> : <SaveIcon />}
                                sx={{ borderRadius: 2, px: 3, py: isMobile ? 1.25 : 0.9, fontWeight: 700 }}
                            >
                                {isSaving
                                    ? 'Đang lưu...'
                                    : `Lưu ${effectiveSerials.length > 0 ? `${effectiveSerials.length} ` : ''}dòng serial`}
                            </Button>
                        </Stack>
                    </Grid>
                </Grid>
            </Paper>

            {/* Thanh lọc & Thống kê */}
            <Paper
                elevation={0}
                sx={{
                    p: 2,
                    mb: 2,
                    borderRadius: 3,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                }}
            >
                <Grid container spacing={2} alignItems="center">
                    <Grid size={{ xs: 12, md: 4 }}>
                        <TextField
                            fullWidth
                            size="small"
                            placeholder="Tìm kiếm tên vật tư, mã vật tư, serial..."
                            value={searchText}
                            onChange={(e) => {
                                setSearchText(e.target.value);
                                setPage(0);
                            }}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon fontSize="small" color="action" />
                                    </InputAdornment>
                                ),
                                endAdornment: (
                                    <VoiceSearchButton
                                        onResult={(val) => {
                                            setSearchText(val);
                                            setPage(0);
                                        }}
                                    />
                                ),
                            }}
                        />
                    </Grid>
                    <Grid size={{ xs: 6, md: 2.5 }}>
                        <TextField
                            fullWidth
                            select
                            size="small"
                            label="Lọc Quận/Huyện"
                            value={filterDistrict}
                            onChange={(e) => {
                                setFilterDistrict(e.target.value);
                                setPage(0);
                            }}
                        >
                            <MenuItem value="">Tất cả Quận/Huyện</MenuItem>
                            {BULK_SERIAL_DISTRICTS.map((d) => (
                                <MenuItem key={d} value={d}>
                                    {d}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Grid>
                    <Grid size={{ xs: 6, md: 2.5 }}>
                        <TextField
                            fullWidth
                            select
                            size="small"
                            label="Lọc Trạng thái"
                            value={filterStatus}
                            onChange={(e) => {
                                setFilterStatus(e.target.value);
                                setPage(0);
                            }}
                        >
                            <MenuItem value="">Tất cả Trạng thái</MenuItem>
                            {BULK_SERIAL_STATUSES.map((st) => (
                                <MenuItem key={st} value={st}>
                                    {st}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Grid>
                    <Grid size={{ xs: 12, md: 3 }}>
                        <Stack direction="row" spacing={1} justifyContent={{ xs: 'flex-start', md: 'flex-end' }} flexWrap="wrap">
                            <Chip
                                label={`Tổng SL: ${formatCurrency(totalQuantity)}`}
                                color="primary"
                                variant="outlined"
                                size="small"
                                sx={{ fontWeight: 700 }}
                            />
                            <Chip
                                label={`Tổng tiền: ${formatCurrency(totalValue)} đ`}
                                color="success"
                                variant="outlined"
                                size="small"
                                sx={{ fontWeight: 700 }}
                            />
                        </Stack>
                    </Grid>
                </Grid>
            </Paper>

            {/* Danh sách dữ liệu: Card trên Mobile, Table trên Desktop */}
            <Paper
                elevation={0}
                sx={{
                    borderRadius: 3,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                    overflow: 'hidden',
                }}
            >
                {isMobile ? (
                    <Box p={1.5}>
                        {filteredEntries.length > 0 && (
                            <Stack
                                direction="row"
                                alignItems="center"
                                justifyContent="space-between"
                                sx={{ mb: 1.5, px: 0.5 }}
                            >
                                <Stack direction="row" alignItems="center" spacing={0.5}>
                                    <Checkbox
                                        size="small"
                                        checked={allFilteredSelected}
                                        indeterminate={selectedIds.length > 0 && !allFilteredSelected}
                                        onChange={(e) => handleToggleSelectAll(e.target.checked)}
                                    />
                                    <Typography variant="body2" fontWeight={600} color="text.secondary">
                                        Chọn tất cả ({filteredEntries.length})
                                    </Typography>
                                </Stack>
                                {selectedIds.length > 0 && (
                                    <Button
                                        size="small"
                                        color="error"
                                        variant="outlined"
                                        startIcon={<DeleteIcon fontSize="small" />}
                                        onClick={() => setDeleteTargetIds(selectedIds)}
                                        sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 700 }}
                                    >
                                        Xóa ({selectedIds.length})
                                    </Button>
                                )}
                            </Stack>
                        )}

                        {loading ? (
                            <Box py={6} textAlign="center">
                                <CircularProgress size={32} />
                            </Box>
                        ) : pagedEntries.length === 0 ? (
                            <Box py={6} textAlign="center" color="text.secondary">
                                Chưa có dữ liệu nhập serial hàng loạt
                            </Box>
                        ) : (
                            <Stack spacing={1.5}>
                                {pagedEntries.map((row) => {
                                    const checked = selectedIds.includes(row.id);
                                    const chipStyle = getStatusChipStyle(row.item_status);
                                    return (
                                        <Card
                                            key={row.id}
                                            elevation={0}
                                            sx={{
                                                borderRadius: 2.5,
                                                border: '1px solid',
                                                borderColor: checked ? 'primary.main' : 'divider',
                                                bgcolor: checked ? 'action.selected' : 'background.paper',
                                            }}
                                        >
                                            <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
                                                <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}>
                                                    <Stack direction="row" alignItems="flex-start" spacing={1} sx={{ minWidth: 0, flex: 1 }}>
                                                        <Checkbox
                                                            size="small"
                                                            checked={checked}
                                                            onChange={() => handleToggleRow(row.id)}
                                                            sx={{ p: 0.25, mt: 0.2 }}
                                                        />
                                                        <Box sx={{ minWidth: 0, flex: 1 }}>
                                                            <Typography variant="body2" fontWeight={700} sx={{ lineHeight: 1.3 }}>
                                                                {row.product_name}
                                                            </Typography>
                                                            <Typography variant="caption" color="text.secondary" display="block">
                                                                {formatEntryTime(row.entry_time)}
                                                            </Typography>
                                                        </Box>
                                                    </Stack>
                                                    <IconButton
                                                        size="small"
                                                        color="error"
                                                        onClick={() => setDeleteTargetIds([row.id])}
                                                        sx={{ p: 0.5 }}
                                                    >
                                                        <DeleteIcon fontSize="small" />
                                                    </IconButton>
                                                </Stack>

                                                <Box
                                                    sx={{
                                                        mt: 1,
                                                        px: 1.25,
                                                        py: 0.75,
                                                        borderRadius: 1.5,
                                                        bgcolor: 'action.hover',
                                                        border: '1px solid',
                                                        borderColor: 'divider',
                                                        fontFamily: 'monospace',
                                                        fontWeight: 700,
                                                        fontSize: '0.85rem',
                                                        color: 'text.primary',
                                                        wordBreak: 'break-all',
                                                    }}
                                                >
                                                    {row.serial_code}
                                                </Box>

                                                <Divider sx={{ my: 1 }} />

                                                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={0.75}>
                                                    <Stack direction="row" spacing={1.5} alignItems="center">
                                                        <Typography variant="caption" color="text.secondary">
                                                            SL: <Box component="strong" sx={{ color: 'text.primary' }}>{row.quantity}</Box>
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            Đơn giá: <Box component="strong" sx={{ color: 'text.primary' }}>{formatCurrency(row.unit_price)} đ</Box>
                                                        </Typography>
                                                    </Stack>
                                                    <Stack direction="row" spacing={0.75}>
                                                        <Chip
                                                            label={row.district}
                                                            size="small"
                                                            variant="outlined"
                                                            sx={{ fontWeight: 700, height: 22, fontSize: '0.72rem' }}
                                                        />
                                                        <Chip
                                                            label={row.item_status}
                                                            size="small"
                                                            variant="outlined"
                                                            sx={{ fontWeight: 600, height: 22, fontSize: '0.72rem', ...chipStyle }}
                                                        />
                                                    </Stack>
                                                </Stack>
                                            </CardContent>
                                        </Card>
                                    );
                                })}
                            </Stack>
                        )}
                    </Box>
                ) : (
                    <TableContainer sx={{ maxHeight: 620 }}>
                        <Table stickyHeader size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell padding="checkbox" sx={{ bgcolor: 'background.paper' }}>
                                        <Checkbox
                                            size="small"
                                            checked={allFilteredSelected}
                                            indeterminate={
                                                selectedIds.length > 0 && !allFilteredSelected
                                            }
                                            onChange={(e) => handleToggleSelectAll(e.target.checked)}
                                        />
                                    </TableCell>
                                    <TableCell sx={{ fontWeight: 700, bgcolor: 'background.paper', whiteSpace: 'nowrap' }}>
                                        Thời gian
                                    </TableCell>
                                    <TableCell sx={{ fontWeight: 700, bgcolor: 'background.paper' }}>
                                        Tên vật tư
                                    </TableCell>
                                    <TableCell sx={{ fontWeight: 700, bgcolor: 'background.paper' }}>
                                        Serial
                                    </TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 700, bgcolor: 'background.paper' }}>
                                        SL
                                    </TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 700, bgcolor: 'background.paper', whiteSpace: 'nowrap' }}>
                                        Đơn giá
                                    </TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 700, bgcolor: 'background.paper', whiteSpace: 'nowrap' }}>
                                        Quận/Huyện
                                    </TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 700, bgcolor: 'background.paper', whiteSpace: 'nowrap' }}>
                                        Trạng thái
                                    </TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 700, bgcolor: 'background.paper' }}>
                                        Xóa
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {loading ? (
                                    <TableRow>
                                        <TableCell colSpan={9} align="center" sx={{ py: 6 }}>
                                            <CircularProgress size={32} />
                                        </TableCell>
                                    </TableRow>
                                ) : pagedEntries.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={9} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                                            Chưa có dữ liệu nhập serial hàng loạt
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    pagedEntries.map((row) => {
                                        const checked = selectedIds.includes(row.id);
                                        const chipStyle = getStatusChipStyle(row.item_status);
                                        return (
                                            <TableRow key={row.id} hover selected={checked}>
                                                <TableCell padding="checkbox">
                                                    <Checkbox
                                                        size="small"
                                                        checked={checked}
                                                        onChange={() => handleToggleRow(row.id)}
                                                    />
                                                </TableCell>
                                                <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.82rem', color: 'text.secondary' }}>
                                                    {formatEntryTime(row.entry_time)}
                                                </TableCell>
                                                <TableCell>
                                                    <Typography variant="body2" fontWeight={600}>
                                                        {row.product_name}
                                                    </Typography>
                                                    {row.item_code && (
                                                        <Typography variant="caption" color="text.secondary">
                                                            {row.item_code}
                                                        </Typography>
                                                    )}
                                                </TableCell>
                                                <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600, color: 'text.primary' }}>
                                                    {row.serial_code}
                                                </TableCell>
                                                <TableCell align="center" sx={{ fontWeight: 700 }}>
                                                    {row.quantity}
                                                </TableCell>
                                                <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
                                                    {formatCurrency(row.unit_price)}
                                                </TableCell>
                                                <TableCell align="center">
                                                    <Chip
                                                        label={row.district}
                                                        size="small"
                                                        variant="outlined"
                                                        sx={{ fontWeight: 700 }}
                                                    />
                                                </TableCell>
                                                <TableCell align="center">
                                                    <Chip
                                                        label={row.item_status}
                                                        size="small"
                                                        variant="outlined"
                                                        sx={{
                                                            fontWeight: 600,
                                                            ...chipStyle,
                                                        }}
                                                    />
                                                </TableCell>
                                                <TableCell align="center">
                                                    <Tooltip title="Xóa dòng này">
                                                        <IconButton
                                                            size="small"
                                                            color="error"
                                                            onClick={() => setDeleteTargetIds([row.id])}
                                                        >
                                                            <DeleteIcon fontSize="small" />
                                                        </IconButton>
                                                    </Tooltip>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}

                <TablePagination
                    component="div"
                    count={filteredEntries.length}
                    page={page}
                    onPageChange={(_, newPage) => setPage(newPage)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                    }}
                    rowsPerPageOptions={[25, 50, 100, 200]}
                    labelRowsPerPage={isMobile ? 'Dòng:' : 'Số dòng/trang:'}
                />
            </Paper>

            {/* Scanner Dialog — AppSheet-style full-screen on mobile, continuous ultra-fast scan (giống Xuất kho & Trả hàng) */}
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
                <DialogTitle sx={{ fontWeight: 900, textAlign: 'center', color: '#38bdf8', py: 1.25, px: 2, bgcolor: '#0b0f19', position: 'relative' }}>
                    QUÉT SERIAL HÀNG LOẠT
                    {pendingSerials.length > 0 && (
                        <Box component="span" sx={{ display: 'block', fontSize: '0.85rem', color: '#4ade80', fontWeight: 700 }}>
                            <CheckCircleIcon sx={{ fontSize: 16, verticalAlign: 'middle', mr: 0.5 }} />
                            Đã quét: {pendingSerials.length} serial
                        </Box>
                    )}
                    <IconButton
                        size="small"
                        onClick={() => setShowScanner(false)}
                        sx={{ position: 'absolute', right: 8, top: 8, color: '#94a3b8' }}
                    >
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>
                <DialogContent sx={{ p: 0, flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    <Box sx={{ flex: 1, minHeight: isMobile ? 0 : 440, display: 'flex' }}>
                        <QRScanner
                            onScanSuccess={handleScanSuccess}
                            onScanFailure={() => {}}
                            height={isMobile ? '100%' : 440}
                            continuous
                            scannedCount={pendingSerials.length}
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
                            {pendingSerials.length > 0
                                ? `Xong (${pendingSerials.length} serial)`
                                : 'Đóng Camera'}
                        </Button>
                    </Box>
                </DialogContent>
            </Dialog>

            {/* Dialog Xác nhận Xóa */}
            <Dialog
                open={Boolean(deleteTargetIds && deleteTargetIds.length > 0)}
                onClose={() => !isDeleting && setDeleteTargetIds(null)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle fontWeight={700}>Xác nhận xóa</DialogTitle>
                <DialogContent>
                    <Typography variant="body2">
                        Bạn có chắc chắn muốn xóa{' '}
                        <strong>{deleteTargetIds?.length || 0}</strong> dòng serial đã chọn?
                        Dữ liệu sẽ bị xóa khỏi Supabase và đồng bộ xóa trên Google Sheets.
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setDeleteTargetIds(null)} disabled={isDeleting}>
                        Hủy
                    </Button>
                    <Button
                        variant="contained"
                        color="error"
                        onClick={handleConfirmDelete}
                        disabled={isDeleting}
                        startIcon={isDeleting ? <CircularProgress size={16} color="inherit" /> : <DeleteIcon />}
                    >
                        {isDeleting ? 'Đang xóa...' : 'Xóa'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default BulkSerialEntryPage;
