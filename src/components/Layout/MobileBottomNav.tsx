import React from 'react';
import { Box, BottomNavigation, BottomNavigationAction, Paper, IconButton } from '@mui/material';
import { Home, Package, QrCode, CheckSquare, Users } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { usePermission } from '../../hooks/usePermission';
import type { RootState } from '../../store';

const MobileBottomNav: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { profile } = useSelector((state: RootState) => state.auth);
    const { hasPermission } = usePermission();

    const bottomNavItems = React.useMemo(() => {
        const items = [];
        if (profile?.role === 'admin' || profile?.role === 'manager' || profile?.role === 'staff') {
            items.push({ label: 'Dashboard', icon: <Home size={24} strokeWidth={1.5} />, path: '/' });
        }
        if (hasPermission('inventory.view')) items.push({ label: 'Kho', icon: <Package size={24} strokeWidth={1.5} />, path: '/products' });
        
        // The center action is mirrored by the floating scanner button when centered,
        // so users can discover it from both the bar label and the primary touch target.
        items.push({ label: 'Quét QR', icon: <QrCode size={24} strokeWidth={1.8} />, path: '__qr_scan__' });
        
        if (hasPermission('orders.create') || hasPermission('orders.view_own')) items.push({ label: 'Phiếu', icon: <CheckSquare size={24} strokeWidth={1.5} />, path: '/orders' });
        items.push({ label: 'Tài khoản', icon: <Users size={24} strokeWidth={1.5} />, path: '/profile' });
        return items.slice(0, 5);
    }, [profile, hasPermission]);

    const qrIndex = bottomNavItems.findIndex(i => i.path === '__qr_scan__');
    const isQrCentered = bottomNavItems.length % 2 === 1 && qrIndex === Math.floor(bottomNavItems.length / 2);

    const handleNavChange = (_: any, newValue: number) => {
        const path = bottomNavItems[newValue].path;
        if (path === '__qr_scan__') {
            // Open full screen scanner
            navigate('/scanner');
        } else {
            navigate(path);
        }
    };

    // Calculate active value safely
    const value = bottomNavItems.findIndex(i => i.path === location.pathname);

    return (
        <>
            {/* Floating QR Scanner Button (only when aligned with center tab slot) */}
            {isQrCentered && (
                <IconButton
                    aria-label="Quét mã QR"
                    onClick={() => navigate('/scanner')}
                    sx={{
                        position: 'fixed',
                        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 30px)',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 1400,
                        width: 64,
                        height: 64,
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, var(--brand-primary) 0%, var(--brand-secondary) 100%)',
                        display: { xs: 'flex', sm: 'none' },
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 8px 30px rgba(37, 99, 235, 0.4)',
                        transition: 'transform 0.2s ease',
                        border: '4px solid var(--bg-nav-ring)',
                        '&:active': {
                            transform: 'translateX(-50%) scale(0.95)',
                        }
                    }}
                >
                    <QrCode color="white" size={28} strokeWidth={2} />
                </IconButton>
            )}

            {/* Bottom Navigation Bar */}
            <Paper
                className="premium-glass"
                sx={{
                    position: 'fixed',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    width: '100%',
                    display: { sm: 'none' },
                    zIndex: 1300,
                    pb: 'max(env(safe-area-inset-bottom, 0px), 6px)',
                    borderTop: '1px solid var(--border-color)',
                    boxShadow: '0 -8px 30px rgba(0, 0, 0, 0.15)',
                    transform: 'translate3d(0, 0, 0)', // Khóa chặt tọa độ viewport trên iOS Safari
                    WebkitTransform: 'translate3d(0, 0, 0)',
                }}
                elevation={0}
            >
                <BottomNavigation
                    showLabels
                    value={value >= 0 ? value : false}
                    onChange={handleNavChange}
                    sx={{
                        height: 68,
                        bgcolor: 'transparent',
                        '& .MuiBottomNavigationAction-root': {
                            color: 'var(--text-secondary)',
                            minWidth: 'auto',
                            minHeight: 60,
                            padding: '7px 0 5px',
                            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                            '&.Mui-selected': {
                                color: 'var(--brand-primary)',
                                transform: 'scale(1.08)',
                            },
                        },
                        '& .MuiBottomNavigationAction-label': {
                            fontSize: '0.62rem',
                            fontWeight: 600,
                            mt: 0.5,
                            transition: 'all 0.2s ease',
                            '&.Mui-selected': {
                                fontSize: '0.62rem',
                                fontWeight: 700,
                            }
                        }
                    }}
                >
                    {bottomNavItems.map((item) => {
                        const isFloatingCenterSlot = isQrCentered && item.path === '__qr_scan__';
                        return (
                            <BottomNavigationAction
                                key={item.path}
                                label={item.label}
                                icon={isFloatingCenterSlot ? <Box sx={{ width: 24, height: 24 }} aria-hidden="true" /> : item.icon}
                                tabIndex={isFloatingCenterSlot ? -1 : undefined}
                                aria-hidden={isFloatingCenterSlot ? true : undefined}
                                sx={isFloatingCenterSlot ? {
                                    pointerEvents: 'none',
                                    '& .MuiBottomNavigationAction-label': {
                                        mt: 1.5,
                                    }
                                } : undefined}
                            />
                        );
                    })}
                </BottomNavigation>
            </Paper>
        </>
    );
};

export default MobileBottomNav;
