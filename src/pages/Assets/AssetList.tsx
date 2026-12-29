import React, { useEffect, useState, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
    Box, Paper, Typography, Button, Table, TableBody, TableCell,
    TableContainer, TableHead, TableRow, IconButton, Dialog,
    DialogTitle, DialogContent, DialogActions, TextField, Stack,
    Checkbox, TablePagination, useMediaQuery, useTheme, Chip, Divider, Autocomplete, Tooltip, MenuItem
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import UndoIcon from '@mui/icons-material/Undo';
import TransferWithinAStationIcon from '@mui/icons-material/TransferWithinAStation';
import EditIcon from '@mui/icons-material/Edit';
import PrintIcon from '@mui/icons-material/Print';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import CloseIcon from '@mui/icons-material/Close';
import SaveIcon from '@mui/icons-material/Save';
import CheckIcon from '@mui/icons-material/Check';
import TableChartIcon from '@mui/icons-material/TableChart';

import { AppButton } from '../../components/Common/AppButton';
import {
    ExcelBrandIcon,
    TemplateExcelIcon,
    CloudUploadCustomIcon,
    PrinterModernIcon,
    EditCustomIcon,
    TrashCustomIcon
} from '../../components/Common/BrandIcons';
import { fetchAssets, deleteAsset, importAssets, updateAsset } from '../../store/slices/assetsSlice';
import { fetchHRProfiles } from '../../store/slices/hrProfilesSlice';
import { useNotification } from '../../contexts/NotificationContext';
import { readAssetExcelFile, generateAssetTemplate, exportAssetReport } from '../../utils/excelUtils';
import type { RootState, AppDispatch } from '../../store';
import type { Asset } from '../../types';
import TableSkeleton from '../../components/Common/TableSkeleton';
import AssetHandoverPrint from './AssetHandoverPrint';
import { GoogleSheetService } from '../../services/GoogleSheetService';
import { sortAssetsByNameAndUser } from '../../utils/assetSorting';

const AssetList = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    const dispatch = useDispatch<AppDispatch>();
    const { items: assets, status } = useSelector((state: RootState) => state.assets);
    const { items: hrProfiles, status: hrProfilesStatus } = useSelector((state: RootState) => state.hrProfiles);
    const { profile } = useSelector((state: RootState) => state.auth);
    const { success, error: notifyError } = useNotification();
    const isAdmin = profile?.role === 'admin';

    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(25);
    
    const [actionModal, setActionModal] = useState<{
        open: boolean;
        type: 'allocate' | 'revoke' | 'transfer' | null;
        assetIds: string[];
    }>({ open: false, type: null, assetIds: [] });
    
    const [employeeName, setEmployeeName] = useState('');
    const [employeeCode, setEmployeeCode] = useState('');
    const [department, setDepartment] = useState('');
    const [confirmStep, setConfirmStep] = useState<0 | 1>(0); // 0 = form nhập, 1 = xác nhận

    const [handoverPrint, setHandoverPrint] = useState<{
        open: boolean;
        type: 'allocate' | 'revoke' | 'transfer' | null;
        assets: Asset[];
        receiverName: string;
        receiverCode: string;
        receiverDept: string;
        receiverTitle: string;
    }>({ open: false, type: null, assets: [], receiverName: '', receiverCode: '', receiverDept: '', receiverTitle: '' });

    const [editStatusModal, setEditStatusModal] = useState<{
        open: boolean;
        assetId: string;
        status: string;
        description: string;
        managerCode: string;
        managerName: string;
        serialNumber: string;
    }>({ open: false, assetId: '', status: '', description: '', managerCode: '', managerName: '', serialNumber: '' });

    const [deleteConfirm, setDeleteConfirm] = useState<{ open: boolean; id: string; reason: string }>({ open: false, id: '', reason: '' });
    const [pendingImport, setPendingImport] = useState<{ assets: Omit<Asset, 'id'>[]; duplicateCount: number; reason: string } | null>(null);
    const [searchEmployee, setSearchEmployee] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [managerFilter, setManagerFilter] = useState('');


    useEffect(() => {
        if (status === 'idle') {
            dispatch(fetchAssets());
        }
        if (hrProfilesStatus === 'idle') {
            dispatch(fetchHRProfiles());
        }
    }, [status, hrProfilesStatus, dispatch]);

    const handleSelectAll = (checked: boolean) => {
        if (checked) setSelectedIds(filteredAssets.map(a => a.id));
        else setSelectedIds([]);
    };

    const handleSelectOne = (id: string, checked: boolean) => {
        if (checked) setSelectedIds(prev => [...prev, id]);
        else setSelectedIds(prev => prev.filter(item => item !== id));
    };

    const filteredAssets = useMemo(() => {
        let list = assets;
        
        if (categoryFilter === 'ccdc') {
            list = list.filter(a => {
                const group = (a.asset_group || '').toLowerCase();
                const type = (a.asset_type || '').toLowerCase();
                return group.includes('ccdc') || type.includes('ccdc');
            });
        } else if (categoryFilter === 'tbvp') {
            list = list.filter(a => {
                const group = (a.asset_group || '').toLowerCase();
                const type = (a.asset_type || '').toLowerCase();
                return group.includes('tbvp') || type.includes('tbvp');
            });
        }

        if (managerFilter) {
            list = list.filter(asset => asset.manager_name === managerFilter);
        }

        if (searchEmployee.trim()) {
            const s = searchEmployee.toLowerCase();
            list = list.filter(a =>
                (a.user_employee_name || '').toLowerCase().includes(s) ||
                (a.manager_name || '').toLowerCase().includes(s) ||
                (a.asset_name || '').toLowerCase().includes(s) ||
                (a.status || '').toLowerCase().includes(s) ||
                (a.asset_code || '').toLowerCase().includes(s) ||
                (a.serial_number || '').toLowerCase().includes(s)
            );
        }

        return sortAssetsByNameAndUser(list);
    }, [assets, searchEmployee, categoryFilter, managerFilter]);

    const managerOptions = useMemo(() => Array.from(new Set(
        assets
            .map(asset => asset.manager_name?.trim())
            .filter((name): name is string => Boolean(name))
    )).sort((a, b) => a.localeCompare(b, 'vi')), [assets]);

    const handlePrintByEmployee = () => {
        const employeeSearch = searchEmployee.trim();
        if (!employeeSearch) {
            notifyError('Vui lòng nhập tên nhân viên.');
            return;
        }

        // The list search is intentionally broad (it also includes manager name),
        // but a handover record must contain only assets assigned to its receiver.
        const normalizedEmployeeSearch = employeeSearch.toLocaleLowerCase('vi-VN');
        const employeeAssets = filteredAssets.filter(asset =>
            (asset.user_employee_name || '').toLocaleLowerCase('vi-VN').includes(normalizedEmployeeSearch)
        );

        if (employeeAssets.length === 0) {
            notifyError(`Không tìm thấy tài sản đang được sử dụng bởi "${employeeSearch}".`);
            return;
        }

        const receiver = employeeAssets[0];
        setHandoverPrint({
            open: true,
            type: 'allocate', // Default to handover style
            assets: employeeAssets,
            receiverName: receiver.user_employee_name || employeeSearch,
            receiverCode: receiver.user_employee_code || '',
            receiverDept: receiver.location_name || '',
            receiverTitle: receiver.user_type || '',
        });
    };

    const logHandoverPrint = async ({ templateType, totalQuantity }: { templateType: 'default' | 'bhl'; totalQuantity: number }) => {
        const actionLabel = handoverPrint.type === 'revoke' ? 'thu hồi' : handoverPrint.type === 'transfer' ? 'điều chuyển' : 'bàn giao';
        const assetCodes = handoverPrint.assets.map(asset => asset.asset_code).filter(Boolean);
        const details = `In biên bản ${actionLabel}${templateType === 'bhl' ? ' BHLĐ' : ''}; người nhận: ${handoverPrint.receiverName || '—'}; số tài sản: ${handoverPrint.assets.length}; tổng số lượng: ${totalQuantity}; mã tài sản: ${assetCodes.join(', ') || '—'}.`;
        const performedBy = profile?.full_name || profile?.username || profile?.email || 'Hệ thống';
        try {
            await GoogleSheetService.saveAssetLog({
                asset_code: 'BIEN_BAN',
                asset_name: `Biên bản ${actionLabel} (${handoverPrint.assets.length} tài sản)`,
                action: 'In biên bản',
                details,
                employee_name: handoverPrint.receiverName || '',
                employee_code: handoverPrint.receiverCode || '',
                department: handoverPrint.receiverDept || '',
                performed_by: performedBy,
            });
        } catch (error) {
            console.error('Không thể lưu nhật ký in biên bản:', error);
        }
    };

    const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            try {
                // readAssetExcelFile auto-detects header row (works with both template and custom files)
                const data = await readAssetExcelFile(e.target.files[0]);

                const parseBool = (v: any) => {
                    if (v === true || String(v).toUpperCase() === 'TRUE' || v === 1) return true;
                    return false;
                };
                const parseNum = (v: any) => v !== undefined && v !== null && v !== '' ? Number(v) : undefined;
                const parseStr = (v: any) => v !== undefined && v !== null && String(v).trim() !== '' ? String(v).trim() : undefined;

                // Convert any date format to ISO yyyy-mm-dd for Supabase
                const parseExcelDate = (v: any): string | undefined => {
                    if (!v && v !== 0) return undefined;
                    // Already a JS Date object (ExcelJS parsed it correctly)
                    if (v instanceof Date) {
                        if (isNaN(v.getTime())) return undefined;
                        return v.toISOString().split('T')[0];
                    }
                    // Excel serial number (e.g. 46141)
                    if (typeof v === 'number') {
                        // Excel epoch: Jan 1, 1900 = 1, with leap year bug (day 60 = Feb 29, 1900 never existed)
                        const d = new Date(Math.round((v - 25569) * 86400 * 1000));
                        if (isNaN(d.getTime())) return undefined;
                        return d.toISOString().split('T')[0];
                    }
                    // String format dd/mm/yyyy or yyyy-mm-dd
                    const s = String(v).trim();
                    if (!s) return undefined;
                    // dd/mm/yyyy
                    const dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
                    if (dmyMatch) {
                        return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
                    }
                    // yyyy-mm-dd already
                    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
                    // Try generic parse
                    const parsed = new Date(s);
                    if (!isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
                    return undefined;
                };


                const mappedData = data.map((row: any) => ({
                    asset_code:               parseStr(row['Mã tài sản']),
                    asset_name:               parseStr(row['Tên tài sản']),
                    asset_type_code:          parseStr(row['Mã loại tài sản']),
                    asset_type:               parseStr(row['Loại tài sản']),
                    asset_group:              parseStr(row['Nhóm tài sản']),
                    asset_set:                parseStr(row['Bộ tài sản']),
                    quantity:                 parseNum(row['Số lượng']) ?? 1,
                    unit:                     parseStr(row['Đơn vị tính']),
                    unit_price:               parseNum(row['Đơn giá']),
                    total_value:              parseNum(row['Giá trị']),
                    status:                   parseStr(row['Tình trạng']) || 'Mới',
                    manager_code:             parseStr(row['Mã NQL']),
                    manager_name:             parseStr(row['Người quản lý']),
                    management_unit_code:     parseStr(row['Mã ĐVQL']),
                    management_unit_name:     parseStr(row['Đơn vị quản lý']),
                    location_code:            parseStr(row['Mã vị trí TS']),
                    location_name:            parseStr(row['Vị trí tài sản']),
                    receipt_date:             parseExcelDate(row['Ngày nhận']),
                    user_type:                parseStr(row['Đối tượng sử dụng']),
                    user_employee_code:       parseStr(row['Mã nhân viên SD']),
                    user_employee_name:       parseStr(row['Nhân viên sử dụng']),
                    user_department_code:     parseStr(row['Mã phòng ban SD']),
                    user_department_name:     parseStr(row['Phòng ban sử dụng']),
                    representative_code:      parseStr(row['Mã người ĐD']),
                    representative_name:      parseStr(row['Người đại diện']),
                    first_use_date:           parseExcelDate(row['Lần đầu sử dụng']),
                    serial_number:            parseStr(row['Số serial']),
                    specifications:           parseStr(row['Quy cách tài sản']),
                    attached_components:      parseStr(row['Linh kiện đính kèm']),
                    maintenance_content:      parseStr(row['Nội dung bảo dưỡng']),
                    maintenance_basis:        parseStr(row['Xác định BD theo']),
                    maintenance_start_time:   parseExcelDate(row['Thời điểm bắt đầu BD']),
                    maintenance_cycle:        parseStr(row['Bảo dưỡng lặp lại theo']),
                    maintenance_start_capacity: parseNum(row['Công suất bắt đầu BD']),
                    next_maintenance_after:   parseStr(row['BD lại sau']),
                    origin:                   parseStr(row['Nguồn gốc']),
                    supplier_code:            parseStr(row['Mã NCC']),
                    supplier_name:            parseStr(row['Nhà cung cấp']),
                    purchase_date:            parseExcelDate(row['Ngày mua']),
                    contract_number:          parseStr(row['Số hợp đồng']),
                    notes:                    parseStr(row['Ghi chú']),
                    depreciation_value:       parseNum(row['Giá trị tính KH/PB']),
                    depreciation_period:      parseStr(row['Kỳ KH/PB']),
                    depreciation_start_date:  parseExcelDate(row['Ngày bắt đầu tính KH/PB']),
                    accumulated_depreciation: parseNum(row['KH/PB lũy kế']),
                    remaining_time:           parseStr(row['Thời gian còn lại']),
                    remaining_value:          parseNum(row['Giá trị còn lại']),
                    is_fixed_asset:           parseBool(row['Là tài sản cố định']),
                    brought_outside:          parseBool(row['Mang ra ngoài']),
                    is_shared_asset:          parseBool(row['Là tài sản dùng chung']),
                    asset_management_type:    parseStr(row['Loại hình quản lý TS']),
                    is_rented_asset:          parseBool(row['Là TS thuê ngoài']),
                    rented_type:              parseStr(row['Loại thuê']),
                })).filter((a: any) => a.asset_code && a.asset_name);

                // Check for duplicates in the uploaded excel file itself
                const codeCounts = new Map<string, number>();
                const duplicatesInFile: string[] = [];
                for (const item of mappedData) {
                    if (item.asset_code) {
                        const count = codeCounts.get(item.asset_code) || 0;
                        if (count === 1) {
                            duplicatesInFile.push(item.asset_code);
                        }
                        codeCounts.set(item.asset_code, count + 1);
                    }
                }

                if (duplicatesInFile.length > 0) {
                    notifyError(`File import chứa các mã tài sản bị trùng lặp: ${duplicatesInFile.slice(0, 10).join(', ')}${duplicatesInFile.length > 10 ? '...' : ''}. Vui lòng sửa lại trước khi nhập.`);
                    e.target.value = '';
                    return;
                }

                // 1. Filter out duplicates (check if asset_code already exists in current state)
                const existingCodes = new Set(assets.map(a => a.asset_code));
                const newAssets = mappedData.filter(a => !existingCodes.has(a.asset_code as string));
                const duplicateCount = mappedData.length - newAssets.length;

                if (newAssets.length > 0) {
                    setPendingImport({ assets: newAssets as Omit<Asset, 'id'>[], duplicateCount, reason: '' });
                } else {
                    notifyError(duplicateCount > 0 
                        ? `Tất cả ${duplicateCount} tài sản trong file đều đã tồn tại trong hệ thống.` 
                        : `Không tìm thấy dữ liệu hợp lệ. Đảm bảo file có cột "Mã tài sản" và "Tên tài sản".`
                    );
                }
            } catch (err: any) {
                notifyError(`Lỗi khi nhập: ${err.message}`);
            }
            e.target.value = '';
        }
    };

    const handleConfirmImport = async () => {
        if (!pendingImport?.reason.trim()) return;
        try {
            await dispatch(importAssets({ assets: pendingImport.assets, performedBy: profile?.full_name, reason: pendingImport.reason.trim() })).unwrap();
            let message = `Đã nhập thành công ${pendingImport.assets.length} tài sản mới!`;
            if (pendingImport.duplicateCount > 0) message += ` (Đã bỏ qua ${pendingImport.duplicateCount} mã đã tồn tại)`;
            success(message);
            setPendingImport(null);
        } catch (err: any) {
            notifyError(`Lỗi khi nhập: ${err.message}`);
        }
    };


    const handleActionNext = () => {
        if (actionModal.type !== 'revoke' && !employeeName.trim()) {
            notifyError('Vui lòng chọn hoặc nhập tên nhân viên nhận!');
            return;
        }
        setConfirmStep(1);
    };

    const handleActionSubmit = async () => {
        try {
            const updates = selectedIds.map(id => {
                return dispatch(updateAsset({
                    updatedAsset: {
                        id,
                        user_employee_name: actionModal.type === 'revoke' ? '' : employeeName,
                        user_employee_code: actionModal.type === 'revoke' ? '' : employeeCode,
                        user_department_name: actionModal.type === 'revoke' ? '' : department,
                    },
                    performedBy: profile?.full_name
                })).unwrap();
            });

            await Promise.all(updates);
            success(`Đã xử lý thành công ${selectedIds.length} tài sản!`);

            // Open handover print dialog
            const selectedAssets = sortAssetsByNameAndUser(assets.filter(a => selectedIds.includes(a.id)));
            setHandoverPrint({
                open: true,
                type: actionModal.type,
                assets: selectedAssets,
                receiverName: actionModal.type === 'revoke' ? 'Kho ACT' : employeeName,
                receiverCode: actionModal.type === 'revoke' ? '' : employeeCode,
                receiverDept: actionModal.type === 'revoke' ? '' : department,
                receiverTitle: '', // Placeholder or we can add a state for this if needed
            });

            setActionModal({ open: false, type: null, assetIds: [] });
            setConfirmStep(0);
            setSelectedIds([]);
            setEmployeeName(''); setEmployeeCode(''); setDepartment('');
        } catch (err: any) {
            notifyError('Có lỗi xảy ra: ' + err.message);
        }
    };

    const openAssetEditor = (asset: Asset) => {
        setEditStatusModal({
            open: true,
            assetId: asset.id,
            status: asset.status || '',
            description: asset.status_description || '',
            managerCode: asset.manager_code || '',
            managerName: asset.manager_name || '',
            serialNumber: asset.serial_number || '',
        });
    };

    const handleEditStatusSubmit = async () => {
        if (editStatusModal.status === 'Hỏng' && !editStatusModal.description.trim()) {
            notifyError('Vui lòng nhập mô tả chi tiết tình trạng khi báo hỏng!');
            return;
        }

        try {
            const updatedAsset: Partial<Asset> & { id: string } = {
                id: editStatusModal.assetId,
                status_description: editStatusModal.description,
                manager_code: editStatusModal.managerCode.trim(),
                manager_name: editStatusModal.managerName.trim(),
                serial_number: editStatusModal.serialNumber.trim(),
            };
            // Chỉ quản trị viên mới được chủ động thay đổi tình trạng tài sản.
            if (isAdmin) updatedAsset.status = editStatusModal.status;

            await dispatch(updateAsset({
                updatedAsset,
                performedBy: profile?.full_name
            })).unwrap();
            success('Đã cập nhật thông tin tài sản!');
            setEditStatusModal({ open: false, assetId: '', status: '', description: '', managerCode: '', managerName: '', serialNumber: '' });
        } catch (err: any) {
            notifyError('Lỗi cập nhật: ' + err.message);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deleteConfirm.id || !deleteConfirm.reason.trim()) return;
        try {
            await dispatch(deleteAsset({ id: deleteConfirm.id, performedBy: profile?.full_name, reason: deleteConfirm.reason.trim() })).unwrap();
            success('Đã xóa tài sản thành công!');
            setDeleteConfirm({ open: false, id: '', reason: '' });
        } catch (err: any) {
            notifyError('Lỗi khi xóa: ' + err.message);
        }
    };

    // Mobile status chip color helper
    const getStatusColor = (status: string) => {
        if (!status) return 'default';
        if (status.includes('Hỏng') || status.includes('Mất')) return 'error';
        if (status.includes('Đã cấp phát') || status.includes('Đang sử dụng')) return 'success';
        if (status.includes('Điều chuyển')) return 'warning';
        return 'info';
    };

    const matchedProfile = hrProfiles.find(
        p => p.id === handoverPrint.receiverCode || 
        (p.full_name || '').toLowerCase() === (handoverPrint.receiverName || '').toLowerCase()
    );

    return (

        <Box p={{ xs: 1, sm: 3 }}>
            {/* Header */}
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" mb={2} spacing={1.5}>
                <Typography 
                    variant={isMobile ? 'h5' : 'h4'}
                    fontWeight={900} 
                    color="primary"
                    sx={{ 
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        background: 'linear-gradient(45deg, #1e3a8a 30%, #3b82f6 90%)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                    }}
                >
                    QUẢN LÝ TÀI SẢN
                </Typography>
                
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap alignItems="center">
                    <AppButton
                        variant="outlined"
                        color="primary"
                        component="label"
                        icon={<CloudUploadCustomIcon size={20} />}
                        title="Nhập Excel"
                    >
                        <input type="file" hidden accept=".xlsx, .xls" onChange={handleImportExcel} />
                    </AppButton>
                    <AppButton
                        variant="outlined"
                        color="success"
                        icon={<TemplateExcelIcon size={20} />}
                        onClick={() => generateAssetTemplate()}
                        title="Tải mẫu Excel"
                    />
                    <AppButton
                        variant="outlined"
                        color="info"
                        icon={<ExcelBrandIcon size={20} />}
                        onClick={() => exportAssetReport(filteredAssets, profile?.full_name || 'Admin')}
                        title="Xuất Excel"
                    />
                    {selectedIds.length > 0 && (
                        <>
                            <AppButton 
                                variant="contained" 
                                color="info" 
                                icon={<AssignmentIndIcon />}
                                onClick={() => setActionModal({ open: true, type: 'allocate', assetIds: selectedIds })}
                                title="Cấp phát"
                            />
                            <AppButton 
                                variant="contained" 
                                color="warning" 
                                icon={<UndoIcon />}
                                onClick={() => setActionModal({ open: true, type: 'revoke', assetIds: selectedIds })}
                                title="Thu hồi"
                            />
                            <AppButton 
                                variant="contained" 
                                color="secondary" 
                                icon={<TransferWithinAStationIcon />}
                                onClick={() => setActionModal({ open: true, type: 'transfer', assetIds: selectedIds })}
                                title="Điều chuyển"
                            />
                        </>
                    )}
                    <AppButton
                        variant="contained"
                        color="primary"
                        icon={<PrinterModernIcon size={20} />}
                        onClick={handlePrintByEmployee}
                        disabled={!searchEmployee.trim()}
                        title="In biên bản (Nhân viên)"
                    />
                </Stack>
            </Stack>

            {/* Search + selection info */}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} mb={2} alignItems={{ sm: 'center' }}>
                <TextField
                    placeholder="Tìm người dùng/quản lý, tên/mã TS, serial, tình trạng..."
                    size="small"
                    fullWidth={isMobile}
                    sx={{ width: isMobile ? '100%' : 350 }}
                    value={searchEmployee}
                    onChange={(e) => setSearchEmployee(e.target.value)}
                />
                <TextField
                    select
                    size="small"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    SelectProps={{ native: false }}
                    sx={{ width: isMobile ? '100%' : 220 }}
                >
                    <MenuItem value="all">Tất cả danh mục (CCDC & TBVP)</MenuItem>
                    <MenuItem value="ccdc">Công cụ dụng cụ (CCDC)</MenuItem>
                    <MenuItem value="tbvp">Thiết bị văn phòng (TBVP)</MenuItem>
                </TextField>
                <TextField
                    select
                    size="small"
                    label="Người quản lý"
                    value={managerFilter}
                    onChange={(e) => {
                        setManagerFilter(e.target.value);
                        setPage(0);
                    }}
                    SelectProps={{ native: false }}
                    sx={{ width: isMobile ? '100%' : 220 }}
                >
                    <MenuItem value="">Tất cả người quản lý</MenuItem>
                    {managerOptions.map(manager => (
                        <MenuItem key={manager} value={manager}>{manager}</MenuItem>
                    ))}
                </TextField>
                {selectedIds.length > 0 && (
                    <Chip 
                        label={`Đã chọn: ${selectedIds.length}`} 
                        color="primary" 
                        size="small" 
                        onDelete={() => setSelectedIds([])}
                    />
                )}
            </Stack>

            {status === 'loading' ? (
                <TableSkeleton columns={8} rows={10} />
            ) : isMobile ? (
                /* ── MOBILE: Card list ── */
                <Box>
                    {/* Select all bar */}
                    <Paper sx={{ px: 2, py: 1, mb: 1, borderRadius: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Checkbox
                            checked={filteredAssets.length > 0 && selectedIds.length === filteredAssets.length}
                            indeterminate={selectedIds.length > 0 && selectedIds.length < filteredAssets.length}
                            onChange={(e) => handleSelectAll(e.target.checked)}
                            size="small"
                        />
                        <Typography variant="body2" color="text.secondary">
                            Chọn tất cả ({filteredAssets.length} tài sản)
                        </Typography>
                    </Paper>

                    <Stack spacing={1.5}>
                        {filteredAssets.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map((asset) => (
                            <Paper
                                key={asset.id}
                                elevation={selectedIds.includes(asset.id) ? 3 : 1}
                                sx={{
                                    borderRadius: 3,
                                    border: selectedIds.includes(asset.id) ? '2px solid #3b82f6' : '1px solid #e2e8f0',
                                    overflow: 'hidden',
                                    transition: 'all 0.2s',
                                }}
                            >
                                {/* Card header */}
                                <Box
                                    sx={{
                                        px: 2, py: 1,
                                        bgcolor: selectedIds.includes(asset.id) ? 'action.selected' : 'rgba(255, 255, 255, 0.02)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                    }}
                                >
                                    <Stack direction="row" alignItems="center" spacing={1}>
                                        <Checkbox
                                            checked={selectedIds.includes(asset.id)}
                                            onChange={(e) => handleSelectOne(asset.id, e.target.checked)}
                                            size="small"
                                        />
                                        <Typography variant="body2" fontWeight={700} color="primary.main">
                                            {asset.asset_code}
                                        </Typography>
                                    </Stack>
                                    <Stack direction="row" spacing={0.5}>
                                        <IconButton
                                            size="small"
                                            color="primary"
                                            onClick={() => openAssetEditor(asset)}
                                            sx={{ p: 0.6, transition: 'all 0.15s ease', '&:hover': { bgcolor: 'rgba(37, 99, 235, 0.1)', transform: 'scale(1.1)' } }}
                                        >
                                            <EditCustomIcon size={17} />
                                        </IconButton>
                                        <IconButton
                                            size="small"
                                            color="error"
                                            onClick={() => setDeleteConfirm({ open: true, id: asset.id, reason: '' })}
                                            sx={{ p: 0.6, transition: 'all 0.15s ease', '&:hover': { bgcolor: 'rgba(239, 68, 68, 0.1)', transform: 'scale(1.1)' } }}
                                        >
                                            <TrashCustomIcon size={17} />
                                        </IconButton>
                                    </Stack>
                                </Box>
                                <Divider />
                                {/* Card body */}
                                <Box sx={{ px: 2, py: 1.5 }}>
                                    <Typography variant="body1" fontWeight={600} sx={{ mb: 1, lineHeight: 1.3 }}>
                                        {asset.asset_name}
                                    </Typography>
                                    <Stack direction="row" flexWrap="wrap" gap={1} alignItems="center">
                                        {asset.serial_number && (
                                            <Typography variant="caption" sx={{ fontFamily: 'monospace', bgcolor: 'rgba(255, 255, 255, 0.08)', px: 0.8, py: 0.2, borderRadius: 1, border: '1px solid rgba(255, 255, 255, 0.12)' }}>
                                                SN: {asset.serial_number}
                                            </Typography>
                                        )}
                                        <Chip
                                            label={asset.status || 'Không rõ'}
                                            size="small"
                                            color={getStatusColor(asset.status || '') as any}
                                            sx={{ fontWeight: 600, fontSize: '0.7rem' }}
                                        />
                                        {asset.user_employee_name && (
                                            <Typography variant="caption" color="text.secondary">
                                                👤 {asset.user_employee_name}
                                            </Typography>
                                        )}
                                        {asset.user_department_name && (
                                            <Typography variant="caption" color="text.secondary">
                                                🏢 {asset.user_department_name}
                                            </Typography>
                                        )}
                                    </Stack>
                                </Box>
                            </Paper>
                        ))}
                        {filteredAssets.length === 0 && (
                            <Paper sx={{ p: 4, textAlign: 'center', borderRadius: 3 }}>
                                <Typography color="text.secondary">Chưa có tài sản nào.</Typography>
                            </Paper>
                        )}
                    </Stack>

                    <TablePagination
                        component="div"
                        count={filteredAssets.length}
                        rowsPerPage={rowsPerPage}
                        page={page}
                        onPageChange={(_, p) => setPage(p)}
                        onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
                        rowsPerPageOptions={[10, 25, 50]}
                        labelRowsPerPage=""
                        sx={{ '.MuiTablePagination-selectLabel': { display: 'none' } }}
                    />
                </Box>
            ) : (
                /* ── DESKTOP: Table ── */
                <Paper sx={{ borderRadius: 3, boxShadow: 'var(--shadow-glass)', border: '1px solid var(--border-glass)', overflow: 'hidden' }}>
                <TableContainer sx={{ width: '100%', overflowX: 'auto' }}>
                    <Table size="small" sx={{ minWidth: 960 }}>
                        <TableHead sx={{ bgcolor: 'rgba(255, 255, 255, 0.02)' }}>
                            <TableRow>
                                <TableCell padding="checkbox">
                                    <Checkbox
                                        checked={filteredAssets.length > 0 && selectedIds.length === filteredAssets.length}
                                        onChange={(e) => handleSelectAll(e.target.checked)}
                                    />
                                </TableCell>
                                <TableCell sx={{ whiteSpace: 'nowrap' }}><b>MÃ TÀI SẢN</b></TableCell>
                                <TableCell sx={{ minWidth: 180 }}><b>TÊN TÀI SẢN</b></TableCell>
                                <TableCell sx={{ minWidth: 140, whiteSpace: 'nowrap' }}><b>SỐ SERIAL</b></TableCell>
                                <TableCell sx={{ whiteSpace: 'nowrap' }}><b>TÌNH TRẠNG</b></TableCell>
                                <TableCell sx={{ whiteSpace: 'nowrap' }}><b>NGƯỜI SỬ DỤNG</b></TableCell>
                                <TableCell sx={{ whiteSpace: 'nowrap' }}><b>NGƯỜI QUẢN LÝ</b></TableCell>
                                <TableCell sx={{ whiteSpace: 'nowrap' }}><b>PHÒNG BAN</b></TableCell>
                                <TableCell
                                    align="center"
                                    sx={{
                                        whiteSpace: 'nowrap',
                                        minWidth: 104,
                                        position: 'sticky',
                                        right: 0,
                                        zIndex: 2,
                                        bgcolor: 'var(--bg-table-head)',
                                        borderLeft: '1px solid var(--border-glass)',
                                    }}
                                >
                                    <b>THAO TÁC</b>
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filteredAssets.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map((asset) => (
                                <TableRow key={asset.id} hover selected={selectedIds.includes(asset.id)}>
                                    <TableCell padding="checkbox">
                                        <Checkbox
                                            checked={selectedIds.includes(asset.id)}
                                            onChange={(e) => handleSelectOne(asset.id, e.target.checked)}
                                        />
                                    </TableCell>
                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{asset.asset_code}</TableCell>
                                    <TableCell sx={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={asset.asset_name}>{asset.asset_name}</TableCell>
                                    <TableCell sx={{ minWidth: 140, whiteSpace: 'nowrap' }}>{asset.serial_number || '-'}</TableCell>
                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{asset.status}</TableCell>
                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{asset.user_employee_name || '-'}</TableCell>
                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{asset.manager_name || '-'}</TableCell>
                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{asset.user_department_name || '-'}</TableCell>
                                    <TableCell
                                        align="center"
                                        sx={{
                                            position: 'sticky',
                                            right: 0,
                                            zIndex: 1,
                                            bgcolor: 'var(--bg-header-solid)',
                                            borderLeft: '1px solid var(--border-glass)',
                                        }}
                                    >
                                        <Stack direction="row" spacing={0.5} justifyContent="center">
                                            <IconButton 
                                                size="small" 
                                                color="primary" 
                                                aria-label="Sửa tài sản"
                                                onClick={() => openAssetEditor(asset)}
                                                sx={{ p: 0.6, transition: 'all 0.15s ease', '&:hover': { bgcolor: 'rgba(37, 99, 235, 0.1)', transform: 'scale(1.1)' } }}
                                            >
                                                <EditCustomIcon size={17} />
                                            </IconButton>
                                            <IconButton 
                                                size="small" 
                                                color="error" 
                                                aria-label="Xóa tài sản"
                                                onClick={() => setDeleteConfirm({ open: true, id: asset.id, reason: '' })}
                                                sx={{ p: 0.6, transition: 'all 0.15s ease', '&:hover': { bgcolor: 'rgba(239, 68, 68, 0.1)', transform: 'scale(1.1)' } }}
                                            >
                                                <TrashCustomIcon size={17} />
                                            </IconButton>
                                        </Stack>
                                    </TableCell>
                                </TableRow>
                            ))}
                            {assets.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={9} align="center" sx={{ py: 3 }}>Chưa có tài sản nào.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
                    <TablePagination
                        component="div"
                        count={filteredAssets.length}
                        rowsPerPage={rowsPerPage}
                        page={page}
                        onPageChange={(_, p) => setPage(p)}
                        onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
                        labelRowsPerPage="Số dòng:"
                    />
                </Paper>
            )}

            {/* Action Modal */}
            <Dialog
                open={actionModal.open}
                onClose={() => { setActionModal({ ...actionModal, open: false }); setConfirmStep(0); }}
                maxWidth="sm"
                fullWidth
            >
                <DialogTitle>
                    {actionModal.type === 'allocate' && 'Cấp phát tài sản'}
                    {actionModal.type === 'revoke' && 'Thu hồi tài sản'}
                    {actionModal.type === 'transfer' && 'Điều chuyển tài sản'}
                    {confirmStep === 1 && ' – Xác nhận'}
                </DialogTitle>
                <DialogContent>
                    {confirmStep === 0 ? (
                        /* ── Bước 0: Form nhập thông tin ── */
                        <>
                            <Typography mb={2}>Đang thao tác trên {actionModal.assetIds.length} tài sản.</Typography>
                            {actionModal.type !== 'revoke' && (
                                <Stack spacing={2} mt={1}>
                                    <Autocomplete
                                        options={hrProfiles}
                                        getOptionLabel={(option) => `${option.full_name} (${option.id})`}
                                        value={hrProfiles.find(p => p.id === employeeCode) || null}
                                        onChange={(_, newVal) => {
                                            if (newVal) {
                                                setEmployeeCode(newVal.id);
                                                setEmployeeName(newVal.full_name);
                                                setDepartment(newVal.department || '');
                                            } else {
                                                setEmployeeCode('');
                                                setEmployeeName('');
                                                setDepartment('');
                                            }
                                        }}
                                        loading={hrProfilesStatus === 'loading'}
                                        renderInput={(params) => (
                                            <TextField
                                                {...params}
                                                label="Chọn nhân viên nhận"
                                                size="small"
                                                placeholder="Gõ tên hoặc mã nhân viên..."
                                            />
                                        )}
                                    />
                                    <TextField
                                        label="Mã nhân viên nhận"
                                        fullWidth
                                        size="small"
                                        value={employeeCode}
                                        onChange={(e) => setEmployeeCode(e.target.value)}
                                    />
                                    <TextField
                                        label="Tên nhân viên nhận"
                                        fullWidth
                                        size="small"
                                        value={employeeName}
                                        onChange={(e) => setEmployeeName(e.target.value)}
                                    />
                                    <TextField
                                        label="Phòng ban"
                                        fullWidth
                                        size="small"
                                        value={department}
                                        onChange={(e) => setDepartment(e.target.value)}
                                    />
                                </Stack>
                            )}
                            {actionModal.type === 'revoke' && (
                                <Typography color="error">Bạn có chắc chắn muốn thu hồi tài sản về kho?</Typography>
                            )}
                        </>
                    ) : (
                        /* ── Bước 1: Preview xác nhận ── */
                        <Stack spacing={2} mt={1}>
                            <Typography variant="subtitle1" fontWeight={700}>
                                Vui lòng kiểm tra lại trước khi thực hiện:
                            </Typography>
                            <Box sx={{ bgcolor: 'action.hover', borderRadius: 2, p: 2 }}>
                                <Typography><b>Loại thao tác:</b>{' '}
                                    {actionModal.type === 'allocate' && 'Cấp phát tài sản'}
                                    {actionModal.type === 'revoke' && 'Thu hồi tài sản'}
                                    {actionModal.type === 'transfer' && 'Điều chuyển tài sản'}
                                </Typography>
                                {actionModal.type !== 'revoke' ? (
                                    <Typography mt={0.5}>
                                        <b>Người nhận:</b> {employeeName}{employeeCode ? ` (${employeeCode})` : ''}{department ? ` – ${department}` : ''}
                                    </Typography>
                                ) : (
                                    <Typography mt={0.5}><b>Người nhận:</b> Thu hồi về kho</Typography>
                                )}
                            </Box>
                            <Typography variant="subtitle2" fontWeight={700}>
                                Danh sách tài sản sẽ bị thay đổi ({actionModal.assetIds.length} tài sản):
                            </Typography>
                            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                                {(() => {
                                    const previewAssets = assets.filter(a => actionModal.assetIds.includes(a.id));
                                    const shown = previewAssets.slice(0, 10);
                                    const remaining = previewAssets.length - shown.length;
                                    return (
                                        <>
                                            {shown.map(a => (
                                                <li key={a.id}>
                                                    <Typography variant="body2">
                                                        {a.asset_code} – {a.asset_name}
                                                    </Typography>
                                                </li>
                                            ))}
                                            {remaining > 0 && (
                                                <li>
                                                    <Typography variant="body2" color="text.secondary">
                                                        ...và {remaining} tài sản khác
                                                    </Typography>
                                                </li>
                                            )}
                                        </>
                                    );
                                })()}
                            </Box>
                        </Stack>
                    )}
                </DialogContent>
                <DialogActions sx={{ gap: 1 }}>
                    {confirmStep === 0 ? (
                        <>
                            <AppButton
                                onClick={() => { setActionModal({ ...actionModal, open: false }); setConfirmStep(0); }}
                                icon={<CloseIcon />}
                                title="Hủy"
                            />
                            <AppButton
                                variant="contained"
                                onClick={handleActionNext}
                                icon={<CheckIcon />}
                                title="Tiếp theo"
                            />
                        </>
                    ) : (
                        <>
                            <AppButton
                                onClick={() => setConfirmStep(0)}
                                icon={<CloseIcon />}
                                title="Quay lại"
                            />
                            <AppButton
                                variant="contained"
                                color="error"
                                onClick={handleActionSubmit}
                                icon={<CheckIcon />}
                                title="Xác nhận thực hiện"
                            />
                        </>
                    )}
                </DialogActions>
            </Dialog>

            {/* Asset Editor Modal */}
            <Dialog open={editStatusModal.open} onClose={() => setEditStatusModal({ ...editStatusModal, open: false })} maxWidth="xs" fullWidth>
                <DialogTitle>Cập nhật thông tin tài sản</DialogTitle>
                <DialogContent>
                        <Autocomplete
                            options={hrProfiles}
                            getOptionLabel={(option) => `${option.full_name} (${option.id})`}
                            value={hrProfiles.find(profileOption => profileOption.id === editStatusModal.managerCode) || null}
                            onChange={(_, manager) => setEditStatusModal(previous => ({
                                ...previous,
                                managerCode: manager?.id || '',
                                managerName: manager?.full_name || '',
                            }))}
                            loading={hrProfilesStatus === 'loading'}
                            renderInput={(params) => (
                                <TextField {...params} margin="dense" label="Chọn người quản lý" size="small" placeholder="Gõ tên hoặc mã nhân viên..." />
                            )}
                            sx={{ mt: 1 }}
                        />
                        <TextField
                            margin="dense"
                            label="Mã người quản lý"
                            fullWidth
                            size="small"
                            value={editStatusModal.managerCode}
                            onChange={(e) => setEditStatusModal({ ...editStatusModal, managerCode: e.target.value })}
                        />
                        <TextField
                            margin="dense"
                            label="Tên người quản lý"
                            fullWidth
                            size="small"
                            value={editStatusModal.managerName}
                            onChange={(e) => setEditStatusModal({ ...editStatusModal, managerName: e.target.value })}
                        />
                        <TextField
                            margin="dense"
                            label="Số serial"
                            fullWidth
                            size="small"
                            value={editStatusModal.serialNumber}
                            onChange={(e) => setEditStatusModal({ ...editStatusModal, serialNumber: e.target.value })}
                        />
                        <TextField
                            select
                            margin="dense"
                            label="Tình trạng"
                            fullWidth
                            size="small"
                            value={editStatusModal.status}
                            onChange={(e) => setEditStatusModal({ ...editStatusModal, status: e.target.value })}
                            disabled={!isAdmin}
                            SelectProps={{ native: true }}
                            sx={{ mt: 1 }}
                        >
                            <option value="Mới">Mới</option>
                            <option value="Đang sử dụng">Đang sử dụng</option>
                            <option value="Hỏng">Hỏng</option>
                            <option value="Mất">Mất</option>
                            <option value="Thanh lý">Thanh lý</option>
                        </TextField>
                        {!isAdmin && (
                            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                                Tình trạng chỉ được cập nhật bởi quản trị viên.
                            </Typography>
                        )}

                        <TextField
                            margin="dense"
                            label="Mô tả chi tiết tình trạng"
                            fullWidth
                            multiline
                            rows={3}
                            size="small"
                            value={editStatusModal.description}
                            onChange={(e) => setEditStatusModal({ ...editStatusModal, description: e.target.value })}
                            required={editStatusModal.status === 'Hỏng'}
                            error={editStatusModal.status === 'Hỏng' && !editStatusModal.description.trim()}
                            helperText={editStatusModal.status === 'Hỏng' && !editStatusModal.description.trim() ? 'Bắt buộc nhập lý do/mô tả khi hỏng' : ''}
                            sx={{ mt: 2 }}
                        />
                </DialogContent>
                <DialogActions sx={{ gap: 1 }}>
                    <AppButton onClick={() => setEditStatusModal({ ...editStatusModal, open: false })} icon={<CloseIcon />} title="Hủy" />
                    <AppButton variant="contained" onClick={handleEditStatusSubmit} icon={<SaveIcon />} title="Lưu" />
                </DialogActions>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <Dialog open={deleteConfirm.open} onClose={() => setDeleteConfirm({ open: false, id: '', reason: '' })} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ color: 'error.main', fontWeight: 700 }}>Xác nhận xóa</DialogTitle>
                <DialogContent>
                    <Typography>Bạn có chắc chắn muốn xóa tài sản này khỏi hệ thống? Thao tác này không thể hoàn tác.</Typography>
                    <TextField label="Lý do xóa" value={deleteConfirm.reason} onChange={event => setDeleteConfirm({ ...deleteConfirm, reason: event.target.value })} required fullWidth multiline minRows={2} margin="dense" error={!deleteConfirm.reason.trim()} helperText={!deleteConfirm.reason.trim() ? 'Bắt buộc nhập lý do để hiển thị trên báo cáo biến động.' : ''} />
                </DialogContent>
                <DialogActions sx={{ gap: 1 }}>
                    <AppButton onClick={() => setDeleteConfirm({ open: false, id: '', reason: '' })} icon={<CloseIcon />} title="Hủy" />
                    <AppButton variant="contained" color="error" onClick={handleDeleteConfirm} disabled={!deleteConfirm.reason.trim()} icon={<DeleteIcon />} title="Xác nhận xóa" />
                </DialogActions>
            </Dialog>

            <Dialog open={Boolean(pendingImport)} onClose={() => setPendingImport(null)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 700 }}>Xác nhận nhập tài sản</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" sx={{ mb: 2 }}>Nhập {pendingImport?.assets.length || 0} tài sản mới. Vui lòng ghi lý do để diễn giải trong cột “Lý do: TT, QĐ, KH, PXK, BBBG”.</Typography>
                    <TextField label="Lý do nhập / tăng tài sản" value={pendingImport?.reason || ''} onChange={event => setPendingImport(current => current ? { ...current, reason: event.target.value } : current)} required fullWidth multiline minRows={3} autoFocus error={Boolean(pendingImport && !pendingImport.reason.trim())} helperText="Ví dụ: Nhập theo PXK số…, QĐ số…, mua mới theo HĐ…" />
                </DialogContent>
                <DialogActions sx={{ gap: 1 }}>
                    <AppButton onClick={() => setPendingImport(null)} icon={<CloseIcon />} title="Hủy" />
                    <AppButton variant="contained" onClick={handleConfirmImport} disabled={!pendingImport?.reason.trim()} icon={<CheckIcon />} title="Xác nhận nhập" />
                </DialogActions>
            </Dialog>

            {/* Handover Minutes Print Dialog */}

            <AssetHandoverPrint
                open={handoverPrint.open}
                onClose={() => setHandoverPrint(prev => ({ ...prev, open: false }))}
                actionType={handoverPrint.type}
                assets={handoverPrint.assets}
                handoverInfo={{
                    giverName: 'NGUYỄN HẢI SƠN',
                    giverTitle: 'GĐ TTKV BSG',
                    giverPhone: '0988855186',
                    giverName2: 'VÕ THANH SONG',
                    giverTitle2: 'NV QLTS-KHO',
                    giverPhone2: '0988229082',
                    receiverName: handoverPrint.receiverName,
                    receiverDept: handoverPrint.receiverDept,
                    receiverTitle: handoverPrint.receiverTitle,
                    uniformSize: matchedProfile?.uniform_size,
                    shoeSize: matchedProfile?.shoe_size,
                }}
                onPrint={logHandoverPrint}
            />
        </Box>
    );
};

export default AssetList;
