import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
    Box,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Typography,
    Avatar,
    Collapse,
    IconButton,
} from '@mui/material';
import {
    LayoutDashboard,
    Users,
    QrCode,
    History,
    MessageSquare,
    Settings,
    Package,
    PackageSearch,
    ChevronDown,
    ChevronUp,
    ChevronRight,
    LogOut,
    X,
    ShoppingCart,
    ArrowDownToLine,
    Truck,
    CornerUpLeft,
    PieChart,
    CheckSquare,
    ArrowRightLeft,
    FileSearch,
    AlertTriangle,
    FileText,
    TrendingDown,
    Calculator,
    CalendarCheck,
    ClipboardList,
    FileSignature,
    Target,
    Mailbox,
    Bot,
    Send,
    Barcode,
    Scissors,
    ImagePlus,
    Images,
    Volume2,
    BarChart2,
    Boxes,
    BriefcaseBusiness,
    Building2,
    ScanLine,
    Sparkles,
    SlidersHorizontal,
    Clock3
    ,MapPinned
} from 'lucide-react';

import type { RootState, AppDispatch } from '../../store';
import { logoutUser } from '../../store/slices/authSlice';
import { usePermission } from '../../hooks/usePermission';

const UI = {
    primary: '#60A5FA', // Bright contrast blue for dark theme
    primaryHover: '#93C5FD',
    border: 'rgba(255, 255, 255, 0.1)', // Light border for dark background
    text: '#F8FAFC', // Light text
    muted: '#94A3B8', // Light muted text
    hover: 'rgba(255, 255, 255, 0.08)',
};

const menuItemSx = (isActive: boolean, activeColor: string = UI.primary) => ({
    borderRadius: '12px',
    minHeight: 44,
    px: 2,
    py: 1,
    mb: 0.5,
    color: isActive ? activeColor : UI.muted,
    bgcolor: isActive ? 'rgba(255, 255, 255, 0.06)' : 'transparent',
    border: isActive ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid transparent',
    transition: 'all 0.2s ease',
    '&:hover': {
        bgcolor: 'rgba(255, 255, 255, 0.08)',
        color: activeColor,
        transform: 'translateX(4px)',
    },
});

const menuIconSx = (isActive: boolean, activeColor: string = UI.primary) => ({
    minWidth: 36,
    color: isActive ? activeColor : UI.muted,
    transition: 'all 0.2s ease',
});

const subItemSx = (isActive: boolean, activeColor: string = UI.primary) => ({
    borderRadius: '10px',
    minHeight: 38,
    pl: 2,
    pr: 2,
    color: isActive ? activeColor : UI.muted,
    bgcolor: isActive ? 'rgba(255, 255, 255, 0.05)' : 'transparent',
    border: isActive ? '1px solid rgba(255, 255, 255, 0.05)' : '1px solid transparent',
    '&:hover': {
        bgcolor: 'rgba(255, 255, 255, 0.08)',
        color: activeColor,
    },
});

interface ModernSidebarProps {
    isMobile: boolean;
    handleDrawerToggle: () => void;
}

const ModernSidebar: React.FC<ModernSidebarProps> = ({ isMobile, handleDrawerToggle }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const dispatch = useDispatch<AppDispatch>();
    const { profile } = useSelector((state: RootState) => state.auth);
    const { hasPermission, hasAnyPermission } = usePermission();

    const [expandAssets, setExpandAssets] = useState(false);
    const [expandPeriodicAudit, setExpandPeriodicAudit] = useState(false);
    const [expandXnk, setExpandXnk] = useState(false);
    const [expandSettlement, setExpandSettlement] = useState(false);
    const [expandAdminHr, setExpandAdminHr] = useState(false);
    const [expandZalo, setExpandZalo] = useState(false);
    const [expandUtilities, setExpandUtilities] = useState(false);
    const [expandQr, setExpandQr] = useState(false);

    useEffect(() => {
        if (location.pathname.startsWith('/assets')) setExpandAssets(true);
        if (location.pathname.startsWith('/assets/periodic-audit')) setExpandPeriodicAudit(true);
        if (['/inbound', '/bulk-serial-entry', '/outbound', '/employee-returns', '/orders', '/products', '/inbound-lookup', '/inventory-report', '/detailed-outbound-report', '/monthly-settlement', '/goods-settlement', '/stock-summary-report', '/warehouse-layout', '/stock-map'].includes(location.pathname)) setExpandXnk(true);

        if (['/employees', '/attendance', '/attendance-summary', '/admin-requests', '/kpi-grades', '/payroll', '/bonus-penalty', '/payroll-settings', '/feedback-box'].includes(location.pathname)) setExpandAdminHr(true);
        if (location.pathname.startsWith('/zalo')) setExpandZalo(true);
        if (location.pathname.startsWith('/zalo') || ['/announcements', '/ai-assistant', '/document-summary', '/image-merge', '/pdf-tools', '/print-bill'].includes(location.pathname)) setExpandUtilities(true);
        if (['/qr-generator', '/barcode-generator'].includes(location.pathname)) setExpandQr(true);
    }, [location.pathname]);

    const handleLogout = () => {
        dispatch(logoutUser());
        navigate('/login');
    };

    const menuItems = useMemo(() => [
        ...(profile?.role === 'admin' || (profile?.role === 'staff' && (!profile.permissions || profile.permissions.length === 0)) ? [
            { text: 'Trang chủ', icon: <LayoutDashboard size={20} color="#38bdf8" />, path: '/' }
        ] : []),
        { text: 'Kiểm kê định kỳ', icon: <ClipboardList size={20} color="#a78bfa" />, path: '/assets/periodic-audit' },
        { text: 'Xuất nhập kho', icon: <Boxes size={20} color="#f59e0b" />, path: '/xnk-cdbr' },
        ...(hasAnyPermission(['assets.view', 'assets.manage', 'assets.list_only', '*']) ? [
            { text: 'Tài sản', icon: <BriefcaseBusiness size={20} color="#a78bfa" />, path: '/assets' }
        ] : []),
        ...(profile?.role === 'admin' || profile?.role === 'manager' || hasPermission('employees.view') ? [
            { text: 'Hành chính', icon: <Building2 size={20} color="#34d399" />, path: '/admin-hr' }
        ] : []),
        ...(hasPermission('qr.view') ? [
            { text: 'Tạo QR Code', icon: <ScanLine size={20} color="#22d3ee" />, path: '/qr-code-tools' }
        ] : []),
        ...(hasPermission('qr_hcm.view') ? [
            { text: 'Mã QR Code HCM', icon: <QrCode size={20} color="#1e4b9b" />, path: '/qr-generator-hcm' }
        ] : []),
        { text: 'Kiểm soát hình ảnh', icon: <Images size={20} color="#22c55e" />, path: '/image-control' },
        ...(profile?.role !== 'staff' ? [
            { text: 'Tiện ích', icon: <Sparkles size={20} color="#f472b6" />, path: '/utilities' }
        ] : []),
        ...(hasPermission('*') ? [
            { text: 'Thiết lập', icon: <SlidersHorizontal size={20} color="#94a3b8" />, path: '/settings' }
        ] : []),
        ...(profile?.role !== 'staff' && hasAnyPermission(['reports.view_all', 'reports.handover']) ? [
            { text: 'Lịch sử', icon: <Clock3 size={20} color="#fb923c" />, path: '/action-history' }
        ] : []),
    ], [profile, hasPermission, hasAnyPermission]);

    return (
        <Box sx={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            bgcolor: 'transparent',
            borderRight: `1px solid ${UI.border}`,
        }}>
            {/* Logo Area */}
            <Box sx={{
                p: 2.5,
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                borderBottom: `1px solid ${UI.border}`,
            }}>
                <Box sx={{
                    width: 40,
                    height: 40,
                    flexShrink: 0,
                    overflow: 'hidden',
                    borderRadius: '50%',
                }}>
                    <Box
                        component="img"
                        src="/warehouse-logo.png"
                        alt="Logo Quản lý kho"
                        sx={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover' }}
                    />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{
                        fontWeight: 800,
                        color: UI.text,
                        fontSize: '0.95rem',
                        lineHeight: 1.2,
                        letterSpacing: '-0.01em',
                    }}>
                        Hệ thống quản lý kho
                    </Typography>
                    <Typography sx={{
                        color: UI.muted,
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                    }}>
                        Bắc Sài Gòn
                    </Typography>
                </Box>
                {isMobile && (
                    <IconButton onClick={handleDrawerToggle} size="small" sx={{ color: UI.muted }}>
                        <X size={20} />
                    </IconButton>
                )}
            </Box>

            {/* Menu Items */}
            <Box sx={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', py: 2, px: 2 }}>
                <List disablePadding>
                    {menuItems.map((item) => {
                        const isActive = location.pathname === item.path;

                        // ── Expandable Assets group
                        if (item.path === '/assets') {
                            const canViewReports = hasAnyPermission(['assets.view', 'assets.manage', '*']);
                            const assetSubItems = [
                                { text: 'Danh sách tài sản', path: '/assets', icon: <PackageSearch size={18} /> },
                                { text: 'In mã QR tài sản', path: '/assets/print-qr', icon: <QrCode size={18} /> },
                                { text: 'Kiểm kê định kỳ', path: '', icon: <ClipboardList size={18} />, children: [
                                    { text: 'Kiểm kê', path: '/assets/periodic-audit', icon: <ClipboardList size={16} /> },
                                    { text: 'Chi tiết kiểm kê', path: '/assets/periodic-audit-details', icon: <FileSearch size={16} /> },
                                    { text: 'Lịch sử kiểm kê', path: '/assets/periodic-audit-history', icon: <History size={16} /> },
                                    { text: 'Biên bản kiểm tra', path: '/assets/inspection-minutes', icon: <FileSignature size={16} /> },
                                ] },
                                { text: 'Bàn giao CCDC-BHLĐ', path: '/assets/handover-bhl', icon: <ArrowRightLeft size={18} /> },
                                { text: 'KCS thiết bị bảo hành', path: '/assets/kcs-warranty', icon: <FileSignature size={18} /> },
                                ...(canViewReports ? [
                                    { text: 'Chi tiết CCDC-TSNT', path: '/assets/detail-ccdc', icon: <FileSearch size={18} /> },
                                    { text: 'BC tổng hợp CCDC-TSNT', path: '/assets/report-ccdc', icon: <PieChart size={18} /> },
                                    { text: 'BC Quý chi tiết CCDC-TSNT', path: '/assets/quarterly-ccdc', icon: <CalendarCheck size={18} /> },
                                    { text: 'Chi tiết TBVP', path: '/assets/detail-tbvp', icon: <FileSearch size={18} /> },
                                    { text: 'BC tổng hợp TBVP', path: '/assets/report-tbvp', icon: <FileText size={18} /> },
                                    { text: 'BC Quý chi tiết TBVP', path: '/assets/quarterly-tbvp', icon: <CalendarCheck size={18} /> },
                                    { text: 'Chi tiết TBVP + CCDC', path: '/assets/detail-tbvp-ccdc', icon: <FileSearch size={18} /> },
                                    { text: 'BC tổng hợp TBVP + CCDC', path: '/assets/report-tbvp-ccdc', icon: <FileText size={18} /> },
                                    { text: 'BC CCDC-TBVP hỏng', path: '/assets/broken-report', icon: <AlertTriangle size={18} /> },
                                ] : []),
                            ];
                            const isGroupActive = location.pathname.startsWith('/assets');
                            return (
                                <React.Fragment key="assets-group">
                                    <ListItem disablePadding>
                                        <ListItemButton
                                            onClick={() => setExpandAssets(p => !p)}
                                            sx={menuItemSx(isGroupActive)}
                                        >
                                            <ListItemIcon sx={menuIconSx(isGroupActive)}>
                                                {item.icon}
                                            </ListItemIcon>
                                            <ListItemText
                                                primary={item.text}
                                                primaryTypographyProps={{ fontWeight: isGroupActive ? 700 : 500, fontSize: '0.875rem' }}
                                            />
                                            {expandAssets ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                        </ListItemButton>
                                    </ListItem>
                                    <Collapse in={expandAssets} timeout="auto" unmountOnExit>
                                        <List disablePadding sx={{ pl: 1.5, mb: 0.5, mt: 0.5 }}>
                                            {assetSubItems.map(sub => {
                                                if ('children' in sub) {
                                                    const auditActive = location.pathname.startsWith('/assets/periodic-audit') || location.pathname === '/assets/inspection-minutes';
                                                    return <React.Fragment key={sub.text}>
                                                        <ListItem disablePadding sx={{ mb: 0.5 }}>
                                                            <ListItemButton onClick={() => setExpandPeriodicAudit(value => !value)} sx={subItemSx(auditActive)}>
                                                                <ListItemIcon sx={{ minWidth: 32, color: auditActive ? '#a78bfa' : '#c4b5fd' }}>{sub.icon}</ListItemIcon>
                                                                <ListItemText primary={sub.text} primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: auditActive ? 600 : 400 }} />
                                                                {expandPeriodicAudit ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                                            </ListItemButton>
                                                        </ListItem>
                                                        <Collapse in={expandPeriodicAudit} timeout="auto" unmountOnExit>
                                                            <List disablePadding sx={{ pl: 2 }}>
                                                                {(sub.children || []).map(child => {
                                                                    const childActive = location.pathname === child.path;
                                                                    return <ListItem key={child.path} disablePadding sx={{ mb: 0.5 }}><ListItemButton onClick={() => { navigate(child.path); if (isMobile) handleDrawerToggle(); }} sx={subItemSx(childActive)}><ListItemIcon sx={{ minWidth: 30, color: childActive ? '#a78bfa' : '#c4b5fd' }}>{child.icon}</ListItemIcon><ListItemText primary={child.text} primaryTypographyProps={{ fontSize: '0.76rem', fontWeight: childActive ? 600 : 400 }} /></ListItemButton></ListItem>;
                                                                })}
                                                            </List>
                                                        </Collapse>
                                                    </React.Fragment>;
                                                }
                                                const subActive = location.pathname === sub.path;
                                                return (
                                                    <ListItem key={sub.path} disablePadding sx={{ mb: 0.5 }}>
                                                        <ListItemButton
                                                            onClick={() => { navigate(sub.path); if(isMobile) handleDrawerToggle(); }}
                                                            sx={subItemSx(subActive)}
                                                        >
                                                            <ListItemIcon sx={{ minWidth: 32, color: subActive ? '#a78bfa' : '#c4b5fd' }}>
                                                                {sub.icon}
                                                            </ListItemIcon>
                                                            <ListItemText
                                                                primary={sub.text}
                                                                primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: subActive ? 600 : 400 }}
                                                            />
                                                        </ListItemButton>
                                                    </ListItem>
                                                );
                                            })}
                                        </List>
                                    </Collapse>
                                </React.Fragment>
                            );
                        }

                        // ── Expandable Xuất nhập kho group
                        if (item.path === '/xnk-cdbr') {
                            const xnkSubItems = [
                                ...(hasPermission('inbound.view') ? [{ text: 'Nhập kho', path: '/inbound', icon: <ArrowDownToLine size={18} /> }] : []),
                                ...(hasAnyPermission(['inbound.view', 'inbound.create']) ? [{ text: 'Nhập serial hàng loạt', path: '/bulk-serial-entry', icon: <Barcode size={18} /> }] : []),
                                ...(hasPermission('outbound.view') ? [{ text: 'Xuất kho', path: '/outbound', icon: <Truck size={18} /> }] : []),
                                ...(hasAnyPermission(['returns.view', 'returns.create']) ? [{ text: 'Trả hàng', path: '/employee-returns', icon: <CornerUpLeft size={18} /> }] : []),
                                ...(hasPermission('orders.create') || hasPermission('orders.view_own') ? [{ text: 'Đặt hàng', path: '/orders', icon: <ShoppingCart size={18} /> }] : []),
                                ...(hasPermission('inventory.view') ? [{ text: 'Hàng hóa', path: '/products', icon: <Package size={18} /> }] : []),
                                { text: 'Tra cứu hàng hóa', path: '/inbound-lookup', icon: <FileSearch size={18} /> },
                                ...(profile?.role !== 'staff' ? [{ text: 'Tồn kho chi tiết (in_stock)', path: '/stock-summary-report', icon: <BarChart2 size={18} /> }] : []),
                                ...(hasAnyPermission(['audit.view', 'audit.create', 'inventory.view', 'inventory.manage']) ? [{ text: 'Sơ đồ tồn kho', path: '/stock-map', icon: <BarChart2 size={18} /> }] : []),
                                ...(hasPermission('inventory.view') ? [{ text: 'Sơ đồ kho thông minh', path: '/warehouse-layout', icon: <MapPinned size={18} /> }] : []),
                                ...(hasAnyPermission(['inventory.view', 'inventory.manage']) ? [{ text: 'Kỳ thi - vật tư', path: '/exam-campaigns', icon: <ClipboardList size={18} /> }] : []),
                                ...(hasAnyPermission(['audit.view', 'audit.create']) ? [{ text: 'Kiểm kê kho', path: '/audit', icon: <CheckSquare size={18} /> }] : []),
                                ...(profile?.role !== 'staff' ? [
                                    { text: 'Upload tồn kho Đơn Vị', path: '/upload-inventory-donvi', icon: <FileText size={18} /> },
                                    { text: 'Upload tồn kho NV', path: '/upload-inventory-nv', icon: <FileText size={18} /> },
                                ] : []),
                                ...(hasAnyPermission(['reports.view_all', 'reports.handover']) ? [{ text: 'Báo cáo - In biên bản', path: '/reports', icon: <PieChart size={18} /> }] : []),
                                ...(hasAnyPermission(['audit.view', 'audit.create']) ? [{ text: 'Quyết toán', path: '/settlement', icon: <PieChart size={18} /> }] : []),
                            ];

                            const settlementSubItems = [
                                { text: 'Báo cáo 17 - XNT', path: '/inventory-report', icon: <FileText size={18} /> },
                                { text: 'Báo cáo Xuất trong kỳ', path: '/detailed-outbound-report', icon: <TrendingDown size={18} /> },
                                { text: 'Quyết toán vật tư', path: '/monthly-settlement', icon: <Calculator size={18} /> },
                                { text: 'Quyết toán hàng hóa', path: '/goods-settlement', icon: <Calculator size={18} /> },
                            ];
                            const isSettlementGroupActive = ['/inventory-report', '/detailed-outbound-report', '/monthly-settlement', '/goods-settlement'].includes(location.pathname);

                            const isGroupActive = xnkSubItems.some(sub => location.pathname === sub.path) || isSettlementGroupActive;
                            
                            return (
                                <React.Fragment key="xnk-group">
                                    <ListItem disablePadding>
                                        <ListItemButton
                                            onClick={() => setExpandXnk(p => !p)}
                                            sx={menuItemSx(isGroupActive)}
                                        >
                                            <ListItemIcon sx={menuIconSx(isGroupActive)}>
                                                {item.icon}
                                            </ListItemIcon>
                                            <ListItemText
                                                primary={item.text}
                                                primaryTypographyProps={{ fontWeight: isGroupActive ? 700 : 500, fontSize: '0.875rem' }}
                                            />
                                            {expandXnk ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                        </ListItemButton>
                                    </ListItem>
                                    <Collapse in={expandXnk} timeout="auto" unmountOnExit>
                                        <List disablePadding sx={{ pl: 1.5, mb: 0.5, mt: 0.5 }}>
                                            {xnkSubItems.map(sub => {
                                                if (sub.path === '/settlement') {
                                                    return (
                                                        <React.Fragment key="settlement-sub-group">
                                                            <ListItem disablePadding sx={{ mb: 0.5 }}>
                                                                <ListItemButton
                                                                    onClick={() => setExpandSettlement(p => !p)}
                                                                    sx={subItemSx(isSettlementGroupActive)}
                                                                >
                                                                    <ListItemIcon sx={{ minWidth: 32, color: isSettlementGroupActive ? '#f59e0b' : '#fcd34d' }}>
                                                                        {sub.icon}
                                                                    </ListItemIcon>
                                                                    <ListItemText
                                                                        primary={sub.text}
                                                                        primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: isSettlementGroupActive ? 600 : 400 }}
                                                                    />
                                                                    {expandSettlement ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                                                </ListItemButton>
                                                            </ListItem>
                                                            <Collapse in={expandSettlement} timeout="auto" unmountOnExit>
                                                                <List disablePadding sx={{ pl: 1.5 }}>
                                                                    {settlementSubItems.map(sSub => {
                                                                        const sSubActive = location.pathname === sSub.path;
                                                                        return (
                                                                            <ListItem key={sSub.path} disablePadding sx={{ mb: 0.5 }}>
                                                                                <ListItemButton
                                                                                    onClick={() => { navigate(sSub.path); if(isMobile) handleDrawerToggle(); }}
                                                                                    sx={subItemSx(sSubActive)}
                                                                                >
                                                                                    <ListItemIcon sx={{ minWidth: 32, color: sSubActive ? '#f59e0b' : '#fcd34d' }}>
                                                                                        {sSub.icon}
                                                                                    </ListItemIcon>
                                                                                    <ListItemText
                                                                                        primary={sSub.text}
                                                                                        primaryTypographyProps={{ fontSize: '0.75rem', fontWeight: sSubActive ? 600 : 400 }}
                                                                                    />
                                                                                </ListItemButton>
                                                                            </ListItem>
                                                                        );
                                                                    })}
                                                                </List>
                                                            </Collapse>
                                                        </React.Fragment>
                                                    );
                                                }
                                                const subActive = location.pathname === sub.path;
                                                return (
                                                    <ListItem key={sub.path} disablePadding sx={{ mb: 0.5 }}>
                                                        <ListItemButton
                                                            onClick={() => { navigate(sub.path); if(isMobile) handleDrawerToggle(); }}
                                                            sx={subItemSx(subActive)}
                                                        >
                                                            <ListItemIcon sx={{ minWidth: 32, color: subActive ? '#f59e0b' : '#fcd34d' }}>
                                                                {sub.icon}
                                                            </ListItemIcon>
                                                            <ListItemText
                                                                primary={sub.text}
                                                                primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: subActive ? 600 : 400 }}
                                                            />
                                                        </ListItemButton>
                                                    </ListItem>
                                                );
                                            })}
                                        </List>
                                    </Collapse>
                                </React.Fragment>
                            );
                        }

                        // ── Expandable QR and barcode tools group
                        if (item.path === '/qr-code-tools') {
                            const qrSubItems = [
                                { text: 'Mã QR Code', path: '/qr-generator', icon: <QrCode size={18} /> },
                                { text: 'MÃ VẠCH VHKT', path: '/barcode-generator', icon: <Barcode size={18} /> },
                            ];
                            const isGroupActive = qrSubItems.some(sub => location.pathname === sub.path);
                            return (
                                <React.Fragment key="qr-code-tools-group">
                                    <ListItem disablePadding>
                                        <ListItemButton onClick={() => setExpandQr(p => !p)} sx={menuItemSx(isGroupActive)}>
                                            <ListItemIcon sx={menuIconSx(isGroupActive)}>{item.icon}</ListItemIcon>
                                            <ListItemText primary={item.text} primaryTypographyProps={{ fontWeight: isGroupActive ? 700 : 500, fontSize: '0.875rem' }} />
                                            {expandQr ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                        </ListItemButton>
                                    </ListItem>
                                    <Collapse in={expandQr} timeout="auto" unmountOnExit>
                                        <List disablePadding sx={{ pl: 1.5, mb: 0.5, mt: 0.5 }}>
                                            {qrSubItems.map(sub => {
                                                const subActive = location.pathname === sub.path;
                                                return (
                                                    <ListItem key={sub.path} disablePadding sx={{ mb: 0.5 }}>
                                                        <ListItemButton onClick={() => { navigate(sub.path); if (isMobile) handleDrawerToggle(); }} sx={subItemSx(subActive)}>
                                                            <ListItemIcon sx={{ minWidth: 32, color: subActive ? '#06b6d4' : '#67e8f9' }}>{sub.icon}</ListItemIcon>
                                                            <ListItemText primary={sub.text} primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: subActive ? 600 : 400 }} />
                                                        </ListItemButton>
                                                    </ListItem>
                                                );
                                            })}
                                        </List>
                                    </Collapse>
                                </React.Fragment>
                            );
                        }

                        // ── Expandable Admin/HR group
                        if (item.path === '/admin-hr') {
                            const adminHrSubItems = [
                                ...(hasPermission('employees.view') ? [{ text: 'Nhân viên', path: '/employees', icon: <Users size={18} /> }] : []),
                                ...(profile?.role === 'admin' || profile?.role === 'manager' ? [
                                    { text: 'Phiếu hành chính', path: '/admin-requests', icon: <FileSignature size={18} /> },
                                    { text: 'Chấm điểm KPI', path: '/kpi-grades', icon: <Target size={18} /> },
                                ] : [])
                            ];
                            const isGroupActive = ['/employees', '/admin-requests', '/kpi-grades'].includes(location.pathname);
                            return (
                                <React.Fragment key="admin-hr-group">
                                    <ListItem disablePadding>
                                        <ListItemButton
                                            onClick={() => setExpandAdminHr(p => !p)}
                                            sx={menuItemSx(isGroupActive, '#10B981')}
                                        >
                                            <ListItemIcon sx={menuIconSx(isGroupActive, '#10B981')}>
                                                {item.icon}
                                            </ListItemIcon>
                                            <ListItemText
                                                primary={item.text}
                                                primaryTypographyProps={{ fontWeight: isGroupActive ? 700 : 500, fontSize: '0.875rem' }}
                                            />
                                            {expandAdminHr ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                        </ListItemButton>
                                    </ListItem>
                                    <Collapse in={expandAdminHr} timeout="auto" unmountOnExit>
                                        <List disablePadding sx={{ pl: 1.5, mb: 0.5, mt: 0.5 }}>
                                            {adminHrSubItems.map(sub => {
                                                const subActive = location.pathname === sub.path;
                                                return (
                                                    <ListItem key={sub.path} disablePadding sx={{ mb: 0.5 }}>
                                                        <ListItemButton
                                                            onClick={() => { navigate(sub.path); if(isMobile) handleDrawerToggle(); }}
                                                            sx={subItemSx(subActive, '#10B981')}
                                                        >
                                                            <ListItemIcon sx={{ minWidth: 32, color: subActive ? '#10B981' : '#6ee7b7' }}>
                                                                {sub.icon}
                                                            </ListItemIcon>
                                                            <ListItemText
                                                                primary={sub.text}
                                                                primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: subActive ? 600 : 400 }}
                                                            />
                                                        </ListItemButton>
                                                    </ListItem>
                                                );
                                            })}
                                        </List>
                                    </Collapse>
                                </React.Fragment>
                            );
                        }

                        // ── Expandable Utilities group
                        if (item.path === '/utilities') {
                            const zaloSubItems = [
                                { text: 'Quản lý Bot', path: '/zalo/contacts', icon: <Bot size={18} /> },
                                { text: 'Chiến dịch gửi', path: '/zalo/campaigns', icon: <Send size={18} /> },
                                { text: 'Lịch sử gửi', path: '/zalo/logs', icon: <History size={18} /> },
                            ];
                            const utilitySubItems = [
                                ...(profile?.role === 'admin' ? [{ text: 'Thông báo hệ thống', path: '/announcements', icon: <Mailbox size={18} /> }] : []),
                                { text: 'Trợ lý AI', path: '/ai-assistant', icon: <Bot size={18} /> },
                                { text: 'Tóm tắt tài liệu', path: '/document-summary', icon: <FileText size={18} /> },
                                { text: 'Gộp hình ảnh', path: '/image-merge', icon: <ImagePlus size={18} /> },
                                ...(hasPermission('pdf.view') ? [{ text: 'Tách/Gộp PDF', path: '/pdf-tools', icon: <Scissors size={18} /> }] : []),
                                { text: 'In thông báo cước', path: '/print-bill', icon: <FileText size={18} /> },
                            ];
                            const isGroupActive = location.pathname.startsWith('/zalo') || utilitySubItems.some(sub => location.pathname === sub.path);
                            return (
                                <React.Fragment key="utilities-group">
                                    <ListItem disablePadding>
                                        <ListItemButton onClick={() => setExpandUtilities(p => !p)} sx={menuItemSx(isGroupActive, '#a78bfa')}>
                                            <ListItemIcon sx={menuIconSx(isGroupActive, '#a78bfa')}>{item.icon}</ListItemIcon>
                                            <ListItemText primary={item.text} primaryTypographyProps={{ fontWeight: isGroupActive ? 700 : 500, fontSize: '0.875rem' }} />
                                            {expandUtilities ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                        </ListItemButton>
                                    </ListItem>
                                    <Collapse in={expandUtilities} timeout="auto" unmountOnExit>
                                        <List disablePadding sx={{ pl: 1.5, mb: 0.5, mt: 0.5 }}>
                                            {profile?.role === 'admin' && <>
                                                <ListItem disablePadding sx={{ mb: 0.5 }}>
                                                    <ListItemButton onClick={() => setExpandZalo(p => !p)} sx={subItemSx(location.pathname.startsWith('/zalo'), '#0ea5e9')}>
                                                        <ListItemIcon sx={{ minWidth: 32, color: location.pathname.startsWith('/zalo') ? '#0ea5e9' : '#7dd3fc' }}><MessageSquare size={18} /></ListItemIcon>
                                                        <ListItemText primary="Thông báo Zalo" primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: location.pathname.startsWith('/zalo') ? 600 : 400 }} />
                                                        {expandZalo ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                                    </ListItemButton>
                                                </ListItem>
                                                <Collapse in={expandZalo} timeout="auto" unmountOnExit>
                                                    <List disablePadding sx={{ pl: 1.5 }}>
                                                        {zaloSubItems.map(sub => {
                                                            const subActive = location.pathname === sub.path;
                                                            return <ListItem key={sub.path} disablePadding sx={{ mb: 0.5 }}><ListItemButton onClick={() => { navigate(sub.path); if (isMobile) handleDrawerToggle(); }} sx={subItemSx(subActive, '#0ea5e9')}><ListItemIcon sx={{ minWidth: 32, color: subActive ? '#0ea5e9' : '#7dd3fc' }}>{sub.icon}</ListItemIcon><ListItemText primary={sub.text} primaryTypographyProps={{ fontSize: '0.75rem', fontWeight: subActive ? 600 : 400 }} /></ListItemButton></ListItem>;
                                                        })}
                                                    </List>
                                                </Collapse>
                                            </>}
                                            {utilitySubItems.map(sub => {
                                                const subActive = location.pathname === sub.path;
                                                return <ListItem key={sub.path} disablePadding sx={{ mb: 0.5 }}><ListItemButton onClick={() => { navigate(sub.path); if (isMobile) handleDrawerToggle(); }} sx={subItemSx(subActive, '#a78bfa')}><ListItemIcon sx={{ minWidth: 32, color: subActive ? '#f472b6' : '#f9a8d4' }}>{sub.icon}</ListItemIcon><ListItemText primary={sub.text} primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: subActive ? 600 : 400 }} /></ListItemButton></ListItem>;
                                            })}
                                        </List>
                                    </Collapse>
                                </React.Fragment>
                            );
                        }

                        // ── Expandable Zalo Notification group
                        if (item.path === '/zalo') {
                            const zaloSubItems = [
                                { text: 'Quản lý Bot', path: '/zalo/contacts', icon: <Bot size={18} /> },
                                { text: 'Chiến dịch gửi', path: '/zalo/campaigns', icon: <Send size={18} /> },
                                { text: 'Lịch sử gửi', path: '/zalo/logs', icon: <History size={18} /> }
                            ];
                            const isGroupActive = location.pathname.startsWith('/zalo');
                            return (
                                <React.Fragment key="zalo-group">
                                    <ListItem disablePadding>
                                        <ListItemButton
                                            onClick={() => setExpandZalo(p => !p)}
                                            sx={menuItemSx(isGroupActive, '#0ea5e9')}
                                        >
                                            <ListItemIcon sx={menuIconSx(isGroupActive, '#0ea5e9')}>
                                                {item.icon}
                                            </ListItemIcon>
                                            <ListItemText
                                                primary={item.text}
                                                primaryTypographyProps={{ fontWeight: isGroupActive ? 700 : 500, fontSize: '0.875rem' }}
                                            />
                                            {expandZalo ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                        </ListItemButton>
                                    </ListItem>
                                    <Collapse in={expandZalo} timeout="auto" unmountOnExit>
                                        <List disablePadding sx={{ pl: 1.5, mb: 0.5, mt: 0.5 }}>
                                            {zaloSubItems.map(sub => {
                                                const subActive = location.pathname === sub.path;
                                                return (
                                                    <ListItem key={sub.path} disablePadding sx={{ mb: 0.5 }}>
                                                        <ListItemButton
                                                            onClick={() => { navigate(sub.path); if(isMobile) handleDrawerToggle(); }}
                                                            sx={subItemSx(subActive, '#0ea5e9')}
                                                        >
                                                            <ListItemIcon sx={{ minWidth: 32, color: subActive ? '#0ea5e9' : UI.muted }}>
                                                                {sub.icon}
                                                            </ListItemIcon>
                                                            <ListItemText
                                                                primary={sub.text}
                                                                primaryTypographyProps={{ fontSize: '0.8rem', fontWeight: subActive ? 600 : 400 }}
                                                            />
                                                        </ListItemButton>
                                                    </ListItem>
                                                );
                                            })}
                                        </List>
                                    </Collapse>
                                </React.Fragment>
                            );
                        }



                        // ── Default menu item
                        return (
                            <ListItem key={item.text} disablePadding>
                                <ListItemButton
                                    onClick={() => { navigate(item.path); if(isMobile) handleDrawerToggle(); }}
                                    sx={menuItemSx(isActive)}
                                >
                                    <ListItemIcon sx={menuIconSx(isActive)}>
                                        {item.icon}
                                    </ListItemIcon>
                                    <ListItemText
                                        primary={item.text}
                                        primaryTypographyProps={{ fontWeight: isActive ? 700 : 500, fontSize: '0.875rem' }}
                                    />
                                    {isActive && (
                                        <Box sx={{ width: 4, height: 24, borderRadius: 2, bgcolor: UI.primary, ml: 'auto' }} />
                                    )}
                                </ListItemButton>
                            </ListItem>
                        );
                    })}
                </List>
            </Box>

            {/* User Profile compact card */}
            <Box sx={{ px: 2, pt: 2, borderTop: `1px solid ${UI.border}` }}>
                <Box
                    sx={{
                        display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5,
                        borderRadius: '12px', cursor: 'pointer', bgcolor: 'rgba(255, 255, 255, 0.05)',
                        border: `1px solid ${UI.border}`, transition: 'all 0.2s ease',
                        '&:hover': { borderColor: UI.primary, boxShadow: '0 4px 12px rgba(0,0,0,0.15)', bgcolor: 'rgba(255, 255, 255, 0.1)' },
                    }}
                >
                    <Avatar sx={{ width: 36, height: 36, background: UI.primary, color: 'white', fontSize: '0.9rem', fontWeight: 700 }}>
                        {profile?.full_name?.charAt(0)?.toUpperCase() || 'A'}
                    </Avatar>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700, color: UI.text, fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {profile?.full_name || 'Administrator'}
                        </Typography>
                        <Typography sx={{ fontSize: '0.7rem', color: UI.muted, fontWeight: 500 }}>
                            {profile?.role === 'admin' ? 'Quản trị viên' : profile?.role === 'manager' ? 'Quản lý' : 'Nhân viên'}
                        </Typography>
                    </Box>
                </Box>
            </Box>

            {/* Bottom logout */}
            <Box sx={{ p: 2, borderTop: `1px solid ${UI.border}` }}>
                <ListItemButton
                    onClick={handleLogout}
                    sx={{
                        borderRadius: '12px',
                        py: 1.5,
                        color: 'var(--brand-danger)',
                        '&:hover': { bgcolor: 'rgba(239, 68, 68, 0.1)' },
                    }}
                >
                    <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
                        <LogOut size={20} />
                    </ListItemIcon>
                    <ListItemText
                        primary="Đăng xuất"
                        primaryTypographyProps={{ fontWeight: 600, fontSize: '0.875rem', color: 'inherit' }}
                    />
                </ListItemButton>
            </Box>
        </Box>
    );
};

export default ModernSidebar;
