import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
    AppBar,
    Toolbar,
    Box,
    IconButton,
    Typography,
    Avatar,
    Menu,
    MenuItem,
    Divider,
    Badge,
    CircularProgress,
    Dialog,
    List,
    ListItemButton,
    ListItemText,
    InputBase,
} from '@mui/material';
import { Menu as MenuIcon, Bell, Search, Sun, Moon, Settings, LogOut, User, Clock3, CornerDownLeft } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import type { RootState, AppDispatch } from '../../store';
import { logoutUser } from '../../store/slices/authSlice';
import { GoogleSheetService } from '../../services/GoogleSheetService';
import { useThemeMode } from '../../contexts/ThemeModeContext';
import { usePermission } from '../../hooks/usePermission';
import type { PermissionCode } from '../../types';

interface ModernHeaderProps {
    DRAWER_WIDTH: number;
    handleDrawerToggle: () => void;
    currentMenuText: string;
}

type RecentActivity = {
    id: string;
    createdAt: string;
    action: string;
    subject: string;
    performedBy: string;
};

type QuickRouteItem = {
    title: string;
    group: string;
    path: string;
    keywords: string;
    permissions?: PermissionCode[];
    roles?: string[];
};

const QUICK_ROUTES: QuickRouteItem[] = [
    { title: 'Tổng quan (Dashboard)', group: 'Chính', path: '/', keywords: 'dashboard tong quan trang chu' },
    { title: 'Danh mục hàng hóa', group: 'Kho hàng', path: '/products', keywords: 'hang hoa san pham vat tu sku ton kho', permissions: ['inventory.view', 'inventory.manage'] },
    { title: 'Nhập kho', group: 'Kho hàng', path: '/inbound', keywords: 'nhap kho phieu nhap', permissions: ['inbound.view', 'inbound.create'] },
    { title: 'Tra cứu nhập kho', group: 'Kho hàng', path: '/inbound-lookup', keywords: 'tra cuu nhap kho serial' },
    { title: 'Xuất kho', group: 'Kho hàng', path: '/outbound', keywords: 'xuat kho phieu xuat ky thuat', permissions: ['outbound.view', 'outbound.create'] },
    { title: 'Đặt hàng / Duyệt đơn', group: 'Kho hàng', path: '/orders', keywords: 'dat hang don hang duyet don', permissions: ['orders.create', 'orders.view_own', 'orders.view_all'] },
    { title: 'Kiểm kê kho', group: 'Kiểm kê', path: '/audit', keywords: 'kiem ke kho doi soat', permissions: ['audit.view', 'audit.create'] },
    { title: 'Sơ đồ kho / Vị trí kệ', group: 'Kiểm kê', path: '/warehouse-layout', keywords: 'so do kho ke hang vi tri', permissions: ['audit.view', 'audit.create'] },
    { title: 'Quyết toán tháng', group: 'Báo cáo kho', path: '/monthly-settlement', keywords: 'quyet toan thang bao cao', permissions: ['audit.view', 'audit.create'] },
    { title: 'Danh sách tài sản (TBVP / CCDC)', group: 'Tài sản', path: '/assets', keywords: 'tai san tbvp ccdc thiet bi', permissions: ['assets.view', 'assets.manage', 'assets.list_only', '*'] },
    { title: 'Cấp phát & Bàn giao BHL', group: 'Tài sản', path: '/assets/handover-bhl', keywords: 'ban giao bao ho lao dong bhl cap phat', permissions: ['assets.view', 'assets.manage', 'assets.list_only', '*'] },
    { title: 'Kiểm kê tài sản định kỳ', group: 'Tài sản', path: '/assets/periodic-audit', keywords: 'kiem ke tai san dinh ky' },
    { title: 'Biên bản kiểm tra tài sản', group: 'Tài sản', path: '/assets/inspection-minutes', keywords: 'bien ban kiem tra tai san' },
    { title: 'In tem QR tài sản', group: 'Tài sản', path: '/assets/print-qr', keywords: 'in qr tem tai san', permissions: ['assets.view', 'assets.manage', 'assets.list_only', '*'] },
    { title: 'Tạo mã QR', group: 'Công cụ', path: '/qr-generator', keywords: 'tao ma qr code', permissions: ['qr.view'] },
    { title: 'Tạo mã vạch (Barcode)', group: 'Công cụ', path: '/barcode-generator', keywords: 'ma vach barcode', permissions: ['qr.view'] },
    { title: 'Quét mã QR toàn màn hình', group: 'Công cụ', path: '/scanner', keywords: 'quet qr camera scanner' },
    { title: 'Báo cáo tổng hợp', group: 'Báo cáo', path: '/reports', keywords: 'bao cao xuat nhap ton ban giao', permissions: ['reports.view_all', 'reports.handover'] },
    { title: 'Lịch sử thao tác', group: 'Hệ thống', path: '/action-history', keywords: 'lich su nhat ky log', roles: ['admin', 'manager'] },
    { title: 'Danh sách nhân viên', group: 'Nhân sự', path: '/employees', keywords: 'nhan vien nhan su tai khoan', permissions: ['employees.view', 'employees.manage'] },
    { title: 'Biên bản vi phạm', group: 'Nhân sự', path: '/kpi-grades', keywords: 'kpi cham diem bien ban vi pham', roles: ['admin', 'manager'] },
    { title: 'Hoàn trả hàng hóa', group: 'Kho hàng', path: '/employee-returns', keywords: 'hoan tra thu hoi', permissions: ['returns.view', 'returns.create'] },
    { title: 'Công cụ PDF', group: 'Công cụ', path: '/pdf-tools', keywords: 'pdf gop tach nen', permissions: ['pdf.view'] },
    { title: 'Trợ lý AI', group: 'Công cụ', path: '/ai-assistant', keywords: 'ai tro ly chatbot' },
    { title: 'Thông tin cá nhân', group: 'Tài khoản', path: '/profile', keywords: 'ho so tai khoan ca nhan' },
    { title: 'Cài đặt hệ thống', group: 'Hệ thống', path: '/settings', keywords: 'cai dat cau hinh', permissions: ['*'] },
];

const normalizeSearch = (value: string) =>
    value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();

const ModernHeader: React.FC<ModernHeaderProps> = ({ DRAWER_WIDTH, handleDrawerToggle, currentMenuText }) => {
    const dispatch = useDispatch<AppDispatch>();
    const navigate = useNavigate();
    const { profile } = useSelector((state: RootState) => state.auth);
    const { mode: themeMode, toggleTheme } = useThemeMode();
    const { hasAnyPermission } = usePermission();

    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const [notificationAnchorEl, setNotificationAnchorEl] = useState<null | HTMLElement>(null);
    const [recentActivities, setRecentActivities] = useState<RecentActivity[]>([]);
    const [loadingActivities, setLoadingActivities] = useState(false);

    // Quick Search / Command Palette state
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeResultIdx, setActiveResultIdx] = useState(0);
    const searchInputRef = useRef<HTMLInputElement | null>(null);

    const formattedDate = useMemo(() => {
        return new Date().toLocaleDateString('vi-VN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    }, []);

    const permittedRoutes = useMemo(() => {
        return QUICK_ROUTES.filter((item) => {
            if (item.roles && item.roles.length > 0) {
                return Boolean(profile?.role && item.roles.includes(profile.role));
            }
            if (item.permissions && item.permissions.length > 0) {
                return hasAnyPermission(item.permissions);
            }
            return true;
        });
    }, [profile?.role, hasAnyPermission]);

    const filteredRoutes = useMemo(() => {
        const needle = normalizeSearch(searchQuery);
        if (!needle) return permittedRoutes.slice(0, 10);
        return permittedRoutes.filter((item) => {
            const haystack = normalizeSearch(`${item.title} ${item.group} ${item.keywords}`);
            return haystack.includes(needle);
        });
    }, [permittedRoutes, searchQuery]);

    // Global Ctrl+K / Cmd+K shortcut
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                setSearchOpen((prev) => !prev);
                setActiveResultIdx(0);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    useEffect(() => {
        if (searchOpen) {
            const timer = setTimeout(() => searchInputRef.current?.focus(), 40);
            return () => clearTimeout(timer);
        }
        setSearchQuery('');
        setActiveResultIdx(0);
    }, [searchOpen]);

    const handleSelectRoute = (path: string) => {
        setSearchOpen(false);
        navigate(path);
    };

    const handleSearchKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActiveResultIdx((prev) => (filteredRoutes.length ? (prev + 1) % filteredRoutes.length : 0));
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveResultIdx((prev) => (filteredRoutes.length ? (prev - 1 + filteredRoutes.length) % filteredRoutes.length : 0));
        } else if (event.key === 'Enter' && filteredRoutes[activeResultIdx]) {
            event.preventDefault();
            handleSelectRoute(filteredRoutes[activeResultIdx].path);
        }
    };

    const handleMenuOpen = (event: React.MouseEvent<HTMLElement>) => setAnchorEl(event.currentTarget);
    const handleMenuClose = () => setAnchorEl(null);

    const loadRecentActivities = async () => {
        setLoadingActivities(true);
        try {
            const [qrLogs, assetLogs] = await Promise.all([
                GoogleSheetService.getActionLogs(),
                GoogleSheetService.getAssetLogs(),
            ]);
            const activities: RecentActivity[] = [
                ...(Array.isArray(qrLogs) ? qrLogs : []).map((log: any) => ({
                    id: `qr-${log.id}`, createdAt: log.created_at, action: log.action || 'Thao tác QR',
                    subject: log.doc_title || 'Thao tác mã QR', performedBy: log.created_by || 'Hệ thống',
                })),
                ...(Array.isArray(assetLogs) ? assetLogs : []).map((log: any) => ({
                    id: `asset-${log.id}`, createdAt: log.created_at, action: log.action || 'Thao tác tài sản',
                    subject: log.asset_name ? `${log.asset_name}${log.asset_code ? ` (${log.asset_code})` : ''}` : 'Thao tác tài sản',
                    performedBy: log.performed_by || 'Hệ thống',
                })),
            ].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()).slice(0, 8);
            setRecentActivities(activities);
        } catch (error) {
            console.error('Không thể tải lịch sử thao tác gần nhất:', error);
            setRecentActivities([]);
        } finally {
            setLoadingActivities(false);
        }
    };

    // Lazy-load activities only when the notification menu is opened
    const handleNotificationsOpen = (event: React.MouseEvent<HTMLElement>) => {
        setNotificationAnchorEl(event.currentTarget);
        void loadRecentActivities();
    };

    const formatActivityTime = (value: string) => value
        ? new Date(value).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })
        : 'Không rõ thời gian';

    const handleLogout = () => {
        handleMenuClose();
        dispatch(logoutUser());
        navigate('/login');
    };

    return (
        <AppBar
            position="fixed"
            className="premium-glass"
            sx={{
                width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` },
                ml: { sm: `${DRAWER_WIDTH}px` },
                color: 'var(--text-primary)',
                borderBottom: '1px solid var(--border-color)',
                boxShadow: 'none',
                zIndex: (theme) => theme.zIndex.drawer + 1,
                '@media print': { display: 'none' },
            }}
            elevation={0}
        >
            <Toolbar sx={{
                justifyContent: 'space-between',
                minHeight: { xs: '64px !important', sm: '72px !important' },
                px: { xs: 2, sm: 3 },
                gap: 2,
            }}>
                {/* Left Side: Mobile Hamburger & Page Title / Desktop Quick Search */}
                <Box display="flex" alignItems="center" gap={2} sx={{ flex: 1, minWidth: 0 }}>
                    <IconButton
                        color="inherit"
                        aria-label="Mở menu điều hướng"
                        onClick={handleDrawerToggle}
                        sx={{
                            display: { sm: 'none' },
                            color: 'var(--text-secondary)',
                            p: 1,
                        }}
                    >
                        <MenuIcon size={24} />
                    </IconButton>

                    {/* Mobile Title */}
                    <Typography sx={{
                        display: { xs: 'block', sm: 'none' },
                        fontWeight: 700,
                        fontSize: '1.1rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}>
                        {currentMenuText}
                    </Typography>

                    {/* Desktop Quick Search Trigger (Ctrl+K) */}
                    <Box
                        component="button"
                        type="button"
                        onClick={() => setSearchOpen(true)}
                        aria-label="Mở tìm kiếm nhanh (Ctrl+K)"
                        sx={{
                            display: { xs: 'none', sm: 'flex' },
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            bgcolor: 'var(--bg-input)',
                            borderRadius: '12px',
                            px: 2,
                            py: 1,
                            width: '100%',
                            maxWidth: 400,
                            border: '1px solid var(--border-color)',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer',
                            textAlign: 'left',
                            fontFamily: 'inherit',
                            transition: 'all 0.2s',
                            '&:hover': {
                                borderColor: 'var(--brand-primary)',
                                boxShadow: '0 0 0 2px rgba(59,130,246,0.12)',
                            },
                        }}
                    >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                            <Search size={18} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
                            <Typography sx={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }} noWrap>
                                Tìm nhanh chức năng, kho, tài sản...
                            </Typography>
                        </Box>
                        <Box
                            component="kbd"
                            sx={{
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                px: 0.75,
                                py: 0.25,
                                borderRadius: '6px',
                                border: '1px solid var(--border-color)',
                                color: 'var(--text-secondary)',
                                fontFamily: 'inherit',
                                flexShrink: 0,
                            }}
                        >
                            Ctrl K
                        </Box>
                    </Box>
                </Box>

                {/* Right Side: Actions */}
                <Box display="flex" alignItems="center" gap={{ xs: 1, sm: 2 }}>
                    <Typography sx={{ display: { xs: 'none', md: 'block' }, color: 'var(--text-secondary)', fontSize: '0.85rem', fontWeight: 500 }}>
                        {formattedDate}
                    </Typography>

                    <IconButton
                        aria-label="Tìm kiếm nhanh"
                        onClick={() => setSearchOpen(true)}
                        sx={{ display: { xs: 'inline-flex', sm: 'none' }, color: 'var(--text-secondary)' }}
                    >
                        <Search size={20} />
                    </IconButton>

                    <IconButton
                        aria-label={themeMode === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
                        onClick={toggleTheme}
                        sx={{ color: 'var(--text-secondary)' }}
                    >
                        {themeMode === 'light' ? <Moon size={20} /> : <Sun size={20} />}
                    </IconButton>

                    <IconButton aria-label="Lịch sử thao tác gần nhất" onClick={handleNotificationsOpen} sx={{ color: 'var(--text-secondary)' }}>
                        <Badge badgeContent={Math.min(recentActivities.length, 9)} color="error" invisible={!recentActivities.length} sx={{ '& .MuiBadge-badge': { right: 2, top: 2 } }}>
                            <Bell size={20} />
                        </Badge>
                    </IconButton>

                    <Menu
                        anchorEl={notificationAnchorEl}
                        open={Boolean(notificationAnchorEl)}
                        onClose={() => setNotificationAnchorEl(null)}
                        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                        PaperProps={{ sx: { mt: 1.5, width: { xs: 330, sm: 390 }, maxHeight: 510, borderRadius: 3, bgcolor: 'var(--bg-dialog)', border: '1px solid var(--border-color)' } }}
                    >
                        <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Clock3 size={18} color="var(--brand-primary)" />
                            <Box>
                                <Typography fontWeight={800}>Lịch sử thao tác gần nhất</Typography>
                                <Typography variant="caption" color="text.secondary">Các tác động mới phát sinh trong hệ thống</Typography>
                            </Box>
                        </Box>
                        <Divider sx={{ borderColor: 'var(--border-color)' }} />
                        {loadingActivities ? <Box sx={{ p: 3, textAlign: 'center' }}><CircularProgress size={24} /></Box> : recentActivities.length ? recentActivities.map((activity) => (
                            <MenuItem key={activity.id} disableRipple sx={{ alignItems: 'flex-start', whiteSpace: 'normal', py: 1.25, cursor: 'default' }}>
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography variant="body2" fontWeight={700} noWrap>{activity.action}</Typography>
                                    <Typography variant="caption" display="block" noWrap color="text.secondary">{activity.subject}</Typography>
                                    <Typography variant="caption" display="block" sx={{ mt: .35, color: 'var(--text-secondary)' }}>{activity.performedBy} · {formatActivityTime(activity.createdAt)}</Typography>
                                </Box>
                            </MenuItem>
                        )) : <Box sx={{ px: 2, py: 3, textAlign: 'center' }}><Typography variant="body2" color="text.secondary">Chưa có lịch sử thao tác.</Typography></Box>}
                        <Divider sx={{ borderColor: 'var(--border-color)' }} />
                        <MenuItem onClick={() => { setNotificationAnchorEl(null); navigate('/action-history'); }} sx={{ justifyContent: 'center', fontWeight: 700, color: 'var(--brand-primary)' }}>
                            Xem toàn bộ lịch sử
                        </MenuItem>
                    </Menu>

                    <Box
                        onClick={handleMenuOpen}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            cursor: 'pointer',
                            pl: { sm: 1 },
                            borderLeft: { sm: '1px solid var(--border-color)' },
                        }}
                    >
                        <Avatar sx={{ width: 36, height: 36, bgcolor: 'var(--brand-primary)', fontWeight: 700 }}>
                            {profile?.full_name?.charAt(0)?.toUpperCase() || 'A'}
                        </Avatar>
                    </Box>

                    {/* Profile Dropdown */}
                    <Menu
                        anchorEl={anchorEl}
                        open={Boolean(anchorEl)}
                        onClose={handleMenuClose}
                        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                        PaperProps={{
                            sx: {
                                mt: 1.5,
                                width: 220,
                                borderRadius: '16px',
                                boxShadow: 'var(--shadow-glass-hover)',
                                border: '1px solid var(--border-color)',
                                bgcolor: 'var(--bg-dialog)',
                            }
                        }}
                    >
                        <Box sx={{ px: 2, py: 1.5 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                                {profile?.full_name}
                            </Typography>
                            <Typography sx={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                {profile?.email || 'admin@ggs.vn'}
                            </Typography>
                        </Box>
                        <Divider sx={{ borderColor: 'var(--border-color)' }} />
                        <MenuItem onClick={() => { handleMenuClose(); navigate('/profile'); }} sx={{ gap: 1.5, py: 1.2 }}>
                            <User size={18} color="var(--text-secondary)" /> Thông tin cá nhân
                        </MenuItem>
                        <MenuItem onClick={() => { handleMenuClose(); navigate('/change-password'); }} sx={{ gap: 1.5, py: 1.2 }}>
                            <Settings size={18} color="var(--text-secondary)" /> Cài đặt & Mật khẩu
                        </MenuItem>
                        <Divider sx={{ borderColor: 'var(--border-color)' }} />
                        <MenuItem onClick={handleLogout} sx={{ gap: 1.5, py: 1.2, color: 'var(--brand-danger)' }}>
                            <LogOut size={18} /> Đăng xuất
                        </MenuItem>
                    </Menu>
                </Box>
            </Toolbar>

            {/* Quick Search / Command Palette Dialog */}
            <Dialog
                open={searchOpen}
                onClose={() => setSearchOpen(false)}
                maxWidth="sm"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: '18px',
                        overflow: 'hidden',
                        mt: { xs: 2, sm: 8 },
                        alignSelf: 'flex-start',
                    },
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', px: 2.5, py: 1.75, gap: 1.5, borderBottom: '1px solid var(--border-color)' }}>
                    <Search size={20} color="var(--brand-primary)" />
                    <InputBase
                        inputRef={searchInputRef}
                        fullWidth
                        value={searchQuery}
                        onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setActiveResultIdx(0);
                        }}
                        onKeyDown={handleSearchKeyDown}
                        placeholder="Gõ tên màn hình, kho hàng, tài sản, báo cáo..."
                        inputProps={{ 'aria-label': 'Tìm kiếm nhanh chức năng' }}
                        sx={{
                            fontSize: '0.95rem',
                            color: 'var(--text-primary)',
                            bgcolor: 'transparent !important',
                        }}
                    />
                    <Typography variant="caption" sx={{ color: 'var(--text-secondary)', fontWeight: 600, flexShrink: 0 }}>
                        ESC
                    </Typography>
                </Box>
                <List sx={{ maxHeight: 380, overflowY: 'auto', py: 1, px: 1 }}>
                    {filteredRoutes.length > 0 ? (
                        filteredRoutes.map((item, idx) => (
                            <ListItemButton
                                key={item.path}
                                selected={idx === activeResultIdx}
                                onMouseEnter={() => setActiveResultIdx(idx)}
                                onClick={() => handleSelectRoute(item.path)}
                                sx={{
                                    borderRadius: '10px',
                                    mb: 0.5,
                                    py: 1,
                                    px: 1.5,
                                }}
                            >
                                <ListItemText
                                    primary={item.title}
                                    secondary={item.group}
                                    primaryTypographyProps={{ fontWeight: 600, fontSize: '0.9rem' }}
                                    secondaryTypographyProps={{ fontSize: '0.75rem' }}
                                />
                                {idx === activeResultIdx && <CornerDownLeft size={15} color="var(--brand-primary)" />}
                            </ListItemButton>
                        ))
                    ) : (
                        <Box sx={{ py: 4, textAlign: 'center' }}>
                            <Typography variant="body2" color="text.secondary">
                                Không tìm thấy chức năng phù hợp với "{searchQuery}".
                            </Typography>
                        </Box>
                    )}
                </List>
            </Dialog>
        </AppBar>
    );
};

export default ModernHeader;
