import React, { useState, useEffect, useMemo } from 'react';
import { 
    Box, Typography, Paper, Table, TableBody, TableCell, 
    TableContainer, TableHead, TableRow, Chip, CircularProgress,
    IconButton, Tooltip, Dialog, DialogTitle, DialogContent, DialogActions, Button,
    Divider, Grid, Avatar, Card, CardContent, useTheme, useMediaQuery, Stack,
    TextField, InputAdornment, FormControl, InputLabel, Select, MenuItem, TablePagination
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import InfoIcon from '@mui/icons-material/Info';
import HistoryIcon from '@mui/icons-material/History';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import EventNoteIcon from '@mui/icons-material/EventNote';
import PersonIcon from '@mui/icons-material/Person';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { ExcelBrandIcon } from '../../components/Common/BrandIcons';
import { GoogleSheetService } from '../../services/GoogleSheetService';
import PageHeader from '../../components/Common/PageHeader';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

interface ActionLog {
    id: string;
    created_at: string;
    action: string;
    doc_title: string;
    total_serials: number;
    total_qrs: number;
    created_by: string;
    details: any;
}

interface AssetLog {
    id: string;
    created_at: string;
    asset_code: string;
    asset_name: string;
    action: string;
    details: string;
    employee_name: string;
    department: string;
    performed_by: string;
}

const getActionColor = (action: string) => {
    switch (action) {
        case 'LOGIN':
            return { bg: 'rgba(16, 185, 129, 0.08)', color: '#059669', border: '#10b98130', label: 'Đăng nhập' };
        case 'PRINT':
        case 'PRINT_HCM':
            return { 
                bg: 'rgba(59, 130, 246, 0.08)', 
                color: '#2563eb', 
                border: '#3b82f630', 
                label: action === 'PRINT_HCM' ? 'In QR (HCM)' : 'In QR (Chuẩn)' 
            };
        case 'EXPORT_PDF':
        case 'EXPORT_PDF_HCM':
            return { 
                bg: 'rgba(139, 92, 246, 0.08)', 
                color: '#7c3aed', 
                border: '#8b5cf630', 
                label: action === 'EXPORT_PDF_HCM' ? 'Xuất PDF (HCM)' : 'Xuất PDF (Chuẩn)' 
            };
        case 'Cấp phát':
            return { bg: 'rgba(129, 140, 248, 0.16)', color: '#c7d2fe', border: 'rgba(129, 140, 248, 0.36)', label: 'Cấp phát' };
        case 'Thu hồi':
            return { bg: 'rgba(251, 191, 36, 0.15)', color: '#fde68a', border: 'rgba(251, 191, 36, 0.34)', label: 'Thu hồi' };
        case 'Điều chuyển':
            return { bg: 'rgba(45, 212, 191, 0.14)', color: '#99f6e4', border: 'rgba(45, 212, 191, 0.32)', label: 'Điều chuyển' };
        case 'In biên bản':
            return { bg: 'rgba(59, 130, 246, 0.14)', color: '#bfdbfe', border: 'rgba(59, 130, 246, 0.32)', label: 'In biên bản' };
        case 'Tăng':
            return { bg: 'rgba(52, 211, 153, 0.14)', color: '#a7f3d0', border: 'rgba(52, 211, 153, 0.32)', label: 'Tăng tài sản' };
        case 'Giảm':
            return { bg: 'rgba(248, 113, 113, 0.14)', color: '#fecaca', border: 'rgba(248, 113, 113, 0.32)', label: 'Giảm tài sản' };
        default:
            return { bg: 'rgba(148, 163, 184, 0.12)', color: '#cbd5e1', border: 'rgba(148, 163, 184, 0.28)', label: action };
    }
};

const ActionHistory: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    const [tabValue, setTabValue] = useState(0);
    const [qrLogs, setQrLogs] = useState<ActionLog[]>([]);
    const [assetLogs, setAssetLogs] = useState<AssetLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedDetails, setSelectedDetails] = useState<any>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [actionFilter, setActionFilter] = useState('');
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(25);

    const activeLogs = tabValue === 0 ? qrLogs : assetLogs;

    const actionOptions = useMemo(() => {
        return Array.from(new Set(activeLogs.map((l: any) => l.action).filter(Boolean))).sort();
    }, [activeLogs]);

    const filteredLogs = useMemo(() => {
        const s = searchTerm.trim().toLowerCase();
        return activeLogs.filter((log: any) => {
            if (actionFilter && log.action !== actionFilter) return false;
            if (!s) return true;
            const fields = tabValue === 0
                ? [log.created_by, log.doc_title, log.action, typeof log.details === 'string' ? log.details : '']
                : [log.asset_name, log.asset_code, log.performed_by, log.employee_name, log.department, log.details, log.action];
            return fields.some(f => String(f || '').toLowerCase().includes(s));
        });
    }, [activeLogs, actionFilter, searchTerm, tabValue]);

    const paginatedLogs = useMemo(() => {
        return filteredLogs.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);
    }, [filteredLogs, page, rowsPerPage]);

    useEffect(() => {
        setPage(0);
    }, [tabValue, searchTerm, actionFilter]);

    const fetchData = async () => {
        setLoading(true);
        try {
            if (tabValue === 0) {
                const data = await GoogleSheetService.getActionLogs();
                setQrLogs(data || []);
            } else {
                const data = await GoogleSheetService.getAssetLogs();
                setAssetLogs(data || []);
            }
        } catch (error) {
            console.error('Failed to fetch logs:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [tabValue]); // eslint-disable-line react-hooks/exhaustive-deps -- Refresh is intentionally driven by the selected tab.

    const exportAssetLogs = async () => {
        const workbook = new ExcelJS.Workbook();
        workbook.creator = 'QL Kho GGS';
        const sheet = workbook.addWorksheet('Nhat ky tai san');
        sheet.columns = [
            { header: 'STT', key: 'stt', width: 8 }, { header: 'Thời gian', key: 'time', width: 22 },
            { header: 'Hành động', key: 'action', width: 18 }, { header: 'Mã tài sản', key: 'code', width: 18 },
            { header: 'Tên tài sản', key: 'name', width: 42 }, { header: 'Người nhận', key: 'employee', width: 24 },
            { header: 'Phòng ban', key: 'department', width: 32 }, { header: 'Người thực hiện', key: 'performedBy', width: 24 },
            { header: 'Chi tiết', key: 'details', width: 60 },
        ];
        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
        assetLogs.forEach((log, index) => sheet.addRow({
            stt: index + 1, time: log.created_at ? new Date(log.created_at).toLocaleString('vi-VN') : '', action: log.action,
            code: log.asset_code, name: log.asset_name, employee: log.employee_name, department: log.department,
            performedBy: log.performed_by, details: log.details,
        }));
        sheet.eachRow(row => { row.alignment = { vertical: 'top', wrapText: true }; });
        const buffer = await workbook.xlsx.writeBuffer();
        const date = new Date().toISOString().slice(0, 10);
        saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `Nhat_ky_tai_san_${date}.xlsx`);
    };

    // Parse details block to display neatly
    const renderParsedDetails = (details: any) => {
        if (!details) return <Typography color="text.secondary">Không có dữ liệu chi tiết</Typography>;
        
        let parsed: any = null;
        try {
            parsed = typeof details === 'string' ? JSON.parse(details) : details;
        } catch (e) {
            parsed = details;
        }

        if (Array.isArray(parsed)) {
            return (
                <Box>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#1e293b', mb: 2 }}>
                        Danh sách các Thùng / Hộp thiết bị được xử lý:
                    </Typography>
                    <Grid container spacing={2}>
                        {parsed.map((item: any, idx: number) => (
                            <Grid size={{ xs: 12, sm: 6 }} key={idx}>
                                <Paper sx={{ 
                                    p: 2, 
                                    borderRadius: '12px', 
                                    bgcolor: '#f8fafc', 
                                    border: '1px solid #e2e8f0',
                                    position: 'relative',
                                    overflow: 'hidden',
                                    boxShadow: 'none'
                                }}>
                                    <Box sx={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', bgcolor: '#4f46e5' }} />
                                    <Box display="flex" justifyContent="space-between" alignItems="center">
                                        <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 700, letterSpacing: '0.05em' }}>
                                            THÙNG / HỘP SỐ {item.box || item.BoxNumber || (idx + 1)}
                                        </Typography>
                                        {item.district && (
                                            <Chip 
                                                label={item.district} 
                                                size="small" 
                                                sx={{ 
                                                    height: 18, 
                                                    fontSize: '0.65rem', 
                                                    fontWeight: 800, 
                                                    bgcolor: 'rgba(79, 70, 229, 0.08)', 
                                                    color: '#4f46e5',
                                                    border: '1px solid rgba(79, 70, 229, 0.15)'
                                                }} 
                                            />
                                        )}
                                    </Box>
                                    <Typography variant="h6" sx={{ fontWeight: 800, color: '#1e293b', mt: 1, display: 'flex', alignItems: 'baseline', gap: 0.5 }}>
                                        {item.count || item.totalQuantity || 0}
                                        <Typography component="span" variant="caption" sx={{ color: '#64748b', fontWeight: 500 }}>
                                            thiết bị
                                        </Typography>
                                    </Typography>
                                </Paper>
                            </Grid>
                        ))}
                    </Grid>
                </Box>
            );
        }

        if (typeof parsed === 'object') {
            return (
                <Box component="pre" sx={{ 
                    m: 0, 
                    p: 2, 
                    borderRadius: '8px', 
                    bgcolor: '#f8fafc', 
                    border: '1px solid #e2e8f0',
                    fontFamily: 'monospace',
                    fontSize: '0.85rem',
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-all'
                }}>
                    {JSON.stringify(parsed, null, 2)}
                </Box>
            );
        }

        return (
            <Typography variant="body1" sx={{ color: '#334155', lineHeight: 1.6 }}>
                {String(parsed)}
            </Typography>
        );
    };

    return (
        <Box sx={{ maxWidth: 1200, mx: 'auto', p: 3 }}>
            
            {/* Top Header Card */}
            <PageHeader 
                title="Nhật Ký Hoạt Động" 
                subtitle="Giám sát trực tiếp các thay đổi, biến động tài sản & hoạt động phát sinh mã QR" 
                icon={<HistoryIcon sx={{ fontSize: 32, color: 'white' }} />}
                gradientType="dark" 
                actions={<Stack direction="row" spacing={1}>
                    {tabValue === 1 && <Button onClick={exportAssetLogs} startIcon={<ExcelBrandIcon size={18} />} disabled={!assetLogs.length} variant="contained">Xuất Excel</Button>}
                    <IconButton 
                        aria-label="Làm mới lịch sử"
                        onClick={fetchData} 
                        disabled={loading} 
                        sx={{ 
                            bgcolor: 'rgba(255, 255, 255, 0.08)', 
                            color: '#ffffff',
                            backdropFilter: 'blur(12px)',
                            border: '1px solid rgba(255, 255, 255, 0.12)',
                            p: 1.5,
                            '&:hover': { 
                                bgcolor: 'rgba(255, 255, 255, 0.18)',
                                transform: 'rotate(45deg)'
                            },
                            '&:active': { transform: 'scale(0.95)' },
                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                        }}
                    >
                        <RefreshIcon sx={{ 
                            fontSize: 24,
                            animation: loading ? 'spin 1.5s linear infinite' : 'none',
                            '@keyframes spin': {
                                '0%': { transform: 'rotate(0deg)' },
                                '100%': { transform: 'rotate(360deg)' }
                            }
                        }} />
                    </IconButton>
                </Stack>}
            />

            {/* Custom Pill tab selector */}
            <Box sx={{ 
                display: 'inline-flex', 
                p: 0.6, 
                bgcolor: 'rgba(15, 23, 42, 0.72)',
                borderRadius: '16px', 
                mb: 4,
                border: '1px solid var(--border-glass)',
                gap: 0.5
            }}>
                <Button 
                    onClick={() => { setTabValue(0); setActionFilter(''); }}
                    startIcon={<QrCode2Icon />}
                    sx={{
                        px: 3,
                        py: 1.2,
                        borderRadius: '12px',
                        color: tabValue === 0 ? '#dbeafe' : 'var(--text-secondary)',
                        bgcolor: tabValue === 0 ? 'rgba(59, 130, 246, 0.17)' : 'transparent',
                        boxShadow: tabValue === 0 ? '0 10px 15px -3px rgba(79, 70, 229, 0.1), 0 4px 6px -4px rgba(79, 70, 229, 0.1)' : 'none',
                        textTransform: 'none',
                        fontWeight: 700,
                        fontSize: '0.875rem',
                        '&:hover': {
                            bgcolor: tabValue === 0 ? 'rgba(59, 130, 246, 0.22)' : 'rgba(255,255,255,0.05)'
                        },
                        transition: 'all 0.25s ease'
                    }}
                >
                    In QR & Xuất PDF
                </Button>
                <Button 
                    onClick={() => { setTabValue(1); setActionFilter(''); }}
                    startIcon={<SwapHorizIcon />}
                    sx={{
                        px: 3,
                        py: 1.2,
                        borderRadius: '12px',
                        color: tabValue === 1 ? '#dbeafe' : 'var(--text-secondary)',
                        bgcolor: tabValue === 1 ? 'rgba(59, 130, 246, 0.17)' : 'transparent',
                        boxShadow: tabValue === 1 ? '0 10px 15px -3px rgba(79, 70, 229, 0.1), 0 4px 6px -4px rgba(79, 70, 229, 0.1)' : 'none',
                        textTransform: 'none',
                        fontWeight: 700,
                        fontSize: '0.875rem',
                        '&:hover': {
                            bgcolor: tabValue === 1 ? 'rgba(59, 130, 246, 0.22)' : 'rgba(255,255,255,0.05)'
                        },
                        transition: 'all 0.25s ease'
                    }}
                >
                    Biến động tài sản
                </Button>
            </Box>

            {/* Search & Action Filter Bar */}
            <Paper sx={{ p: 2, mb: 3, borderRadius: '16px', border: '1px solid var(--border-glass)' }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
                    <TextField
                        size="small"
                        fullWidth
                        placeholder={tabValue === 0 ? 'Tìm theo người dùng, tiêu đề, hành động...' : 'Tìm theo mã/tên tài sản, người nhận, tác nhân...'}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon sx={{ color: 'text.secondary' }} />
                                </InputAdornment>
                            ),
                        }}
                    />
                    <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 200 } }}>
                        <InputLabel>Loại hành động</InputLabel>
                        <Select
                            value={actionFilter}
                            label="Loại hành động"
                            onChange={(e) => setActionFilter(e.target.value)}
                        >
                            <MenuItem value="">Tất cả ({activeLogs.length})</MenuItem>
                            {actionOptions.map((act) => (
                                <MenuItem key={act} value={act}>{getActionColor(act).label}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </Stack>
            </Paper>

            {/* Main Log Table or Card View */}
            {loading ? (
                <Box display="flex" flexDirection="column" alignItems="center" justifyContent="center" sx={{ py: 8 }}>
                    <CircularProgress size={36} thickness={4} sx={{ color: '#4f46e5' }} />
                    <Typography variant="body2" sx={{ mt: 2, color: 'var(--text-secondary)', fontWeight: 500 }}>
                        Đang tải dữ liệu lịch sử...
                    </Typography>
                </Box>
            ) : filteredLogs.length === 0 ? (
                <Paper sx={{ p: 6, textAlign: 'center', borderRadius: '20px', border: '1px solid var(--border-glass)' }}>
                    <Typography variant="h6" sx={{ color: 'var(--text-primary)', fontWeight: 700 }}>
                        {activeLogs.length === 0 ? 'Chưa có dữ liệu lịch sử' : 'Không tìm thấy bản ghi phù hợp'}
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'var(--text-secondary)', mt: 0.5 }}>
                        {activeLogs.length === 0 ? 'Các hoạt động hệ thống phát sinh sẽ hiển thị tại đây' : 'Hãy thử thay đổi từ khóa hoặc bộ lọc hành động'}
                    </Typography>
                </Paper>
            ) : isMobile ? (
                <Stack spacing={2}>
                    {paginatedLogs.map((log: any) => {
                        const cfg = getActionColor(log.action);
                        return (
                            <Card key={log.id} variant="outlined" sx={{ borderRadius: '16px', borderColor: '#e2e8f0', p: 2 }}>
                                <Stack spacing={1.5}>
                                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                                        <Typography variant="caption" sx={{ fontWeight: 500, color: '#334155' }}>
                                            {log.created_at ? new Date(log.created_at).toLocaleString('vi-VN') : 'N/A'}
                                        </Typography>
                                        <Box sx={{ 
                                            display: 'inline-flex', 
                                            alignItems: 'center', 
                                            px: 1.5, 
                                            py: 0.4, 
                                            borderRadius: '20px', 
                                            bgcolor: cfg.bg, 
                                            color: cfg.color, 
                                            fontSize: '0.7rem', 
                                            fontWeight: 800,
                                            border: `1px solid ${cfg.border}`
                                        }}>
                                            {cfg.label}
                                        </Box>
                                    </Stack>
                                    <Divider />
                                    {tabValue === 0 ? (
                                        <Box>
                                            <Box display="flex" alignItems="center" gap={1} mb={1}>
                                                <AccountCircleIcon sx={{ color: '#93c5fd', fontSize: 20 }} />
                                                <Typography variant="body2" sx={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                                                    {log.created_by}
                                                </Typography>
                                            </Box>
                                            {log.action === 'LOGIN' ? (
                                                <Typography variant="body2" sx={{ color: '#64748b' }}>Đăng nhập vào hệ thống</Typography>
                                            ) : (
                                                <Box display="flex" alignItems="flex-start" justifyContent="space-between" gap={1}>
                                                    <Box sx={{ flex: 1 }}>
                                                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#334155' }}>
                                                            {log.doc_title}
                                                        </Typography>
                                                        <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 500, display: 'block', mt: 0.5 }}>
                                                            Tổng số: <b>{log.total_qrs} mã QR</b> ({log.total_serials} dòng)
                                                        </Typography>
                                                    </Box>
                                                    {log.details && (
                                                        <IconButton 
                                                            size="small" 
                                                            onClick={() => setSelectedDetails(log.details)}
                                                            sx={{ 
                                                                bgcolor: 'rgba(79, 70, 229, 0.05)', 
                                                                color: '#4f46e5',
                                                                p: 1.2,
                                                                '&:hover': { bgcolor: 'rgba(79, 70, 229, 0.15)' }
                                                            }}
                                                        >
                                                            <InfoIcon fontSize="small" />
                                                        </IconButton>
                                                    )}
                                                </Box>
                                            )}
                                        </Box>
                                    ) : (
                                        <Box>
                                            <Box mb={1}>
                                                <Typography variant="body2" sx={{ fontWeight: 700, color: '#1e293b' }}>
                                                    {log.asset_name}
                                                </Typography>
                                                <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, bgcolor: '#f1f5f9', px: 1, py: 0.2, borderRadius: '4px', display: 'inline-block', mt: 0.5 }}>
                                                    Mã: {log.asset_code}
                                                </Typography>
                                            </Box>
                                            <Stack spacing={0.5}>
                                                <Typography variant="body2" sx={{ color: '#475569' }}>
                                                    Tác nhân: <b>{log.performed_by || 'Hệ thống'}</b>
                                                </Typography>
                                                {log.details ? (
                                                    <Paper variant="outlined" sx={{ p: 1, bgcolor: '#f8fafc', borderColor: '#e2e8f0', borderRadius: '8px', mt: 0.5 }}>
                                                        <Typography variant="body2" sx={{ color: '#1e293b', fontWeight: 500 }}>
                                                            {log.details}
                                                        </Typography>
                                                    </Paper>
                                                ) : (
                                                    log.employee_name && (
                                                        <Paper variant="outlined" sx={{ p: 1, bgcolor: '#f8fafc', borderColor: '#e2e8f0', borderRadius: '8px', mt: 0.5, display: 'flex', alignItems: 'center', gap: 1 }}>
                                                            <ArrowForwardIcon sx={{ fontSize: 14, color: '#4f46e5' }} />
                                                            <Box>
                                                                <Typography variant="body2" sx={{ color: '#1e293b', fontWeight: 600 }}>
                                                                    Người nhận: {log.employee_name}
                                                                </Typography>
                                                                {log.department && (
                                                                    <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>
                                                                        Bộ phận: {log.department}
                                                                    </Typography>
                                                                )}
                                                            </Box>
                                                        </Paper>
                                                    )
                                                )}
                                            </Stack>
                                        </Box>
                                    )}
                                </Stack>
                            </Card>
                        );
                    })}
                </Stack>
            ) : (
                <TableContainer component={Paper} sx={{ 
                    borderRadius: '20px', 
                    overflow: 'hidden',
                    border: '1px solid var(--border-glass)',
                    bgcolor: 'rgba(10, 15, 25, 0.45)',
                    boxShadow: 'var(--shadow-glass)'
                }}>
                    <Table size="medium">
                        <TableHead sx={{ bgcolor: 'rgba(15, 23, 42, 0.72)' }}>
                            <TableRow>
                                <TableCell sx={{ fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.75rem', letterSpacing: '0.05em', textTransform: 'uppercase', py: 2 }}>
                                    <Box display="flex" alignItems="center" gap={0.5}><EventNoteIcon sx={{ fontSize: 16 }} /> Thời gian</Box>
                                </TableCell>
                                <TableCell sx={{ fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.75rem', letterSpacing: '0.05em', textTransform: 'uppercase', py: 2 }}>
                                    Hành động
                                </TableCell>
                                <TableCell sx={{ fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.75rem', letterSpacing: '0.05em', textTransform: 'uppercase', py: 2 }}>
                                    <Box display="flex" alignItems="center" gap={0.5}><PersonIcon sx={{ fontSize: 16 }} /> {tabValue === 0 ? 'Người dùng' : 'Tài sản'}</Box>
                                </TableCell>
                                <TableCell sx={{ fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.75rem', letterSpacing: '0.05em', textTransform: 'uppercase', py: 2 }}>
                                    Chi tiết tác động
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {paginatedLogs.map((log: any) => {
                                const cfg = getActionColor(log.action);
                                return (
                                    <TableRow key={log.id} hover sx={{ '&:hover': { bgcolor: 'rgba(59, 130, 246, 0.10) !important' } }}>
                                        {/* Date column */}
                                        <TableCell sx={{ whiteSpace: 'nowrap', py: 2, fontWeight: 600, color: 'var(--text-primary)' }}>
                                            {log.created_at ? new Date(log.created_at).toLocaleString('vi-VN') : 'N/A'}
                                        </TableCell>
                                        
                                        {/* Action Badge */}
                                        <TableCell sx={{ py: 2 }}>
                                            <Box sx={{ 
                                                display: 'inline-flex', 
                                                alignItems: 'center', 
                                                px: 1.8, 
                                                py: 0.6, 
                                                borderRadius: '20px', 
                                                bgcolor: cfg.bg, 
                                                color: cfg.color, 
                                                fontSize: '0.75rem', 
                                                fontWeight: 800,
                                                border: `1px solid ${cfg.border}`
                                            }}>
                                                {cfg.label}
                                            </Box>
                                        </TableCell>

                                        {/* Subject / Owner column */}
                                        <TableCell sx={{ py: 2 }}>
                                            {tabValue === 0 ? (
                                                <Box display="flex" alignItems="center" gap={1}>
                                                    <AccountCircleIcon sx={{ color: '#93c5fd', fontSize: 20 }} />
                                                    <Typography variant="body2" sx={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                                                        {log.created_by}
                                                    </Typography>
                                                </Box>
                                            ) : (
                                                <Box>
                                                    <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                                                        {log.asset_name}
                                                    </Typography>
                                                    <Typography variant="caption" sx={{ color: '#bfdbfe', fontWeight: 700, bgcolor: 'rgba(59, 130, 246, 0.13)', border: '1px solid rgba(96, 165, 250, 0.22)', px: 1, py: 0.2, borderRadius: '4px', display: 'inline-block', mt: 0.5 }}>
                                                        Mã: {log.asset_code}
                                                    </Typography>
                                                </Box>
                                            )}
                                        </TableCell>

                                        {/* Details description */}
                                        <TableCell sx={{ py: 2 }}>
                                            {tabValue === 0 ? (
                                                log.action === 'LOGIN' ? (
                                                    <Typography variant="body2" sx={{ color: '#64748b' }}>Đăng nhập vào hệ thống</Typography>
                                                ) : (
                                                    <Box display="flex" alignItems="center" gap={1}>
                                                        <Box sx={{ flex: 1 }}>
                                                            <Typography variant="body2" sx={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                                                                {log.doc_title}
                                                            </Typography>
                                                            <Typography variant="caption" sx={{ color: 'var(--text-secondary)', fontWeight: 500, display: 'block', mt: 0.5 }}>
                                                                Tổng số: <b>{log.total_qrs} mã QR</b> ({log.total_serials} dòng dữ liệu)
                                                            </Typography>
                                                        </Box>
                                                        {log.details && (
                                                            <Tooltip title="Xem chi tiết thiết bị">
                                                                <IconButton 
                                                                    size="small" 
                                                                    onClick={() => setSelectedDetails(log.details)}
                                                                    sx={{ 
                                                                        bgcolor: 'rgba(79, 70, 229, 0.05)', 
                                                                        color: '#4f46e5',
                                                                        '&:hover': { bgcolor: 'rgba(79, 70, 229, 0.15)' }
                                                                    }}
                                                                >
                                                                    <InfoIcon fontSize="small" />
                                                                </IconButton>
                                                            </Tooltip>
                                                        )}
                                                    </Box>
                                                )
                                            ) : (
                                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                                    <Box display="flex" alignItems="center" gap={0.5}>
                                                        <Typography variant="body2" sx={{ color: 'var(--text-secondary)' }}>
                                                            Tác nhân: <b>{log.performed_by || 'Hệ thống'}</b>
                                                        </Typography>
                                                    </Box>
                                                    {log.details ? (
                                                        <Paper variant="outlined" sx={{ p: 1, bgcolor: 'rgba(15, 23, 42, 0.6)', borderColor: 'var(--border-glass)', borderRadius: '8px', mt: 0.5 }}>
                                                            <Typography variant="body2" sx={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                                                                {log.details}
                                                            </Typography>
                                                        </Paper>
                                                    ) : (
                                                        log.employee_name && (
                                                            <Paper variant="outlined" sx={{ p: 1, bgcolor: 'rgba(15, 23, 42, 0.6)', borderColor: 'var(--border-glass)', borderRadius: '8px', mt: 0.5, display: 'flex', alignItems: 'center', gap: 1 }}>
                                                                <ArrowForwardIcon sx={{ fontSize: 14, color: '#4f46e5' }} />
                                                                <Box>
                                                                    <Typography variant="body2" sx={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                                                                        Người nhận: {log.employee_name}
                                                                    </Typography>
                                                                    {log.department && (
                                                                        <Typography variant="caption" sx={{ color: 'var(--text-secondary)', display: 'block' }}>
                                                                            Bộ phận: {log.department}
                                                                        </Typography>
                                                                    )}
                                                                </Box>
                                                            </Paper>
                                                        )
                                                    )}
                                                </Box>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            {!loading && filteredLogs.length > 0 && (
                <TablePagination
                    component="div"
                    count={filteredLogs.length}
                    page={page}
                    onPageChange={(_, newPage) => setPage(newPage)}
                    rowsPerPage={rowsPerPage}
                    onRowsPerPageChange={(e) => {
                        setRowsPerPage(parseInt(e.target.value, 10));
                        setPage(0);
                    }}
                    rowsPerPageOptions={[25, 50, 100]}
                    labelRowsPerPage="Số dòng mỗi trang:"
                    labelDisplayedRows={({ from, to, count }) => `Hiển thị ${from}–${to} / ${count}`}
                />
            )}

            {/* Luxury Interactive Details Dialog */}
            <Dialog 
                open={Boolean(selectedDetails)} 
                onClose={() => setSelectedDetails(null)} 
                maxWidth="sm" 
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: '20px',
                        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                        border: '1px solid #e2e8f0'
                    }
                }}
            >
                <DialogTitle sx={{ px: 3, pt: 3, pb: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <Avatar sx={{ bgcolor: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
                        <QrCode2Icon />
                    </Avatar>
                    <Box>
                        <Typography variant="h6" sx={{ fontWeight: 800, color: '#1e293b', lineHeight: 1.2 }}>
                            Chi tiết Thiết bị In Ấn
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 500 }}>
                            Thông tin phân rã mã vạch theo thùng hộp hàng
                        </Typography>
                    </Box>
                </DialogTitle>
                <Divider sx={{ mx: 3 }} />
                <DialogContent sx={{ p: 3 }}>
                    {renderParsedDetails(selectedDetails)}
                </DialogContent>
                <Divider sx={{ mx: 3 }} />
                <DialogActions sx={{ p: 3, gap: 1 }}>
                    <Button 
                        onClick={() => setSelectedDetails(null)}
                        variant="contained"
                        sx={{
                            borderRadius: '12px',
                            bgcolor: '#1e293b',
                            px: 3,
                            py: 1,
                            textTransform: 'none',
                            fontWeight: 700,
                            boxShadow: 'none',
                            '&:hover': { bgcolor: '#0f172a', boxShadow: 'none' }
                        }}
                    >
                        Đóng
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default ActionHistory;
