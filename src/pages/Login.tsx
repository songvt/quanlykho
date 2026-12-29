import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import {
    Box, Paper, Typography, TextField, Button, Alert, CircularProgress,
    InputAdornment, IconButton,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { loginUser, clearError } from '../store/slices/authSlice';
import type { RootState, AppDispatch } from '../store';

const Login = () => {
    const dispatch = useDispatch<AppDispatch>();
    const navigate = useNavigate();
    const { status, error, isAuthenticated } = useSelector((state: RootState) => state.auth);

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [validationError, setValidationError] = useState<string | null>(null);

    useEffect(() => {
        if (isAuthenticated) navigate('/');
        return () => { dispatch(clearError()); };
    }, [isAuthenticated, navigate, dispatch]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedEmail = email.trim();
        if (!trimmedEmail && !password) {
            setValidationError('Vui lòng nhập email và mật khẩu để đăng nhập.');
            return;
        }
        if (!trimmedEmail) {
            setValidationError('Vui lòng nhập địa chỉ email.');
            return;
        }
        if (!password) {
            setValidationError('Vui lòng nhập mật khẩu.');
            return;
        }
        setValidationError(null);
        await dispatch(loginUser({ email: trimmedEmail, password }));
    };

    const activeError = validationError || error;

    return (
        <Box
            className="login-shell"
            sx={{
                minHeight: '100svh',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center',
                px: { xs: 2, sm: 4 },
                py: 4,
                // Logistics background image
                backgroundImage: 'url(/login_bg_warehouse.png)',
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                position: 'relative',
                overflow: 'hidden',
                // Safe area padding
                paddingTop: 'max(32px, env(safe-area-inset-top))',
                paddingBottom: 'max(32px, env(safe-area-inset-bottom))',
                '&::before': {
                    content: '""',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.7) 0%, rgba(30, 41, 59, 0.85) 100%)',
                    backdropFilter: 'blur(8px)',
                    WebkitBackdropFilter: 'blur(8px)',
                    zIndex: 1,
                }
            }}
        >
            {/* Safe overlay boundary */}
            <Box component="main" sx={{ zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', maxWidth: 420 }}>
                {/* Brand Header */}
                <Box sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    mb: 4,
                    animation: 'fadeInUp 0.5s ease both',
                    '@keyframes fadeInUp': {
                        from: { opacity: 0, transform: 'translateY(20px)' },
                        to: { opacity: 1, transform: 'translateY(0)' }
                    }
                }}>
                    {/* Logo */}
                    <Box sx={{
                        width: 80,
                        height: 80,
                        mb: 2,
                        p: 0.75,
                        bgcolor: '#ffffff',
                        overflow: 'hidden',
                        borderRadius: '50%',
                        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
                        animation: 'bounceIn 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) both',
                        '@keyframes bounceIn': {
                            from: { transform: 'scale(0.7)', opacity: 0 },
                            to: { transform: 'scale(1)', opacity: 1 }
                        }
                    }}>
                        <Box
                            component="img"
                            src="/warehouse-logo.png"
                            alt="Logo Quản lý kho"
                            sx={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain' }}
                        />
                    </Box>
                    <Typography component="h1" sx={{
                        fontWeight: 900,
                        fontSize: { xs: '1.6rem', sm: '1.8rem' },
                        color: '#ffffff',
                        letterSpacing: '-0.03em',
                        textAlign: 'center',
                        lineHeight: 1.2,
                        textShadow: '0 4px 12px rgba(0,0,0,0.3)',
                    }}>
                        Hệ thống quản lý kho
                    </Typography>
                    <Typography sx={{
                        fontSize: '0.9rem',
                        color: '#94a3b8',
                        fontWeight: 600,
                        mt: 0.5,
                        textAlign: 'center',
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                    }}>
                        Tài sản & Hành chính
                    </Typography>
                </Box>

                {/* Login Card */}
                <Paper
                    className="login-card"
                    elevation={0}
                    sx={{
                        p: { xs: 3, sm: 4 },
                        width: '100%',
                        borderRadius: '28px',
                        border: '1px solid rgba(255,255,255,0.2)',
                        background: 'rgba(255,255,255,0.9)',
                        backdropFilter: 'blur(20px)',
                        WebkitBackdropFilter: 'blur(20px)',
                        boxShadow: '0 24px 60px -12px rgba(0, 0, 0, 0.3), 0 0 0 1px rgba(255,255,255,0.15)',
                        animation: 'fadeInUp 0.5s ease 0.1s both',
                    }}
                >
                    <Typography component="h2" className="login-card-title" sx={{
                        fontWeight: 800,
                        fontSize: '1.4rem',
                        color: '#0f172a',
                        mb: 0.5,
                        letterSpacing: '-0.02em',
                    }}>
                        Đăng nhập
                    </Typography>
                    <Typography className="login-card-subtitle" sx={{
                        fontSize: '0.875rem',
                        color: '#475569',
                        mb: 3,
                        fontWeight: 500,
                    }}>
                        Nhập thông tin tài khoản để tiếp tục
                    </Typography>

                {activeError && (
                    <Alert
                        severity="error"
                        sx={{
                            mb: 2.5,
                            borderRadius: '12px',
                            border: '1px solid #fecaca',
                            bgcolor: '#fef2f2',
                            color: '#991b1b',
                            animation: 'fadeInUp 0.3s ease both',
                        }}
                    >
                        {activeError}
                    </Alert>
                )}

                <form onSubmit={handleLogin} noValidate>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {/* Email Field */}
                        <Box>
                            <Box
                                component="label"
                                htmlFor="login-email"
                                className="login-field-label"
                                sx={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#1e293b', mb: 0.75, letterSpacing: '0.01em' }}
                            >
                                Email
                            </Box>
                            <TextField
                                id="login-email"
                                fullWidth
                                type="email"
                                placeholder="example@company.com"
                                variant="outlined"
                                value={email}
                                error={Boolean(validationError && !email.trim())}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    if (validationError) setValidationError(null);
                                }}
                                required
                                disabled={status === 'loading'}
                                autoComplete="email"
                                autoCapitalize="none"
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <EmailOutlinedIcon sx={{ color: '#64748b', fontSize: 20 }} />
                                        </InputAdornment>
                                    ),
                                }}
                                sx={{
                                    '& .MuiOutlinedInput-root': {
                                        bgcolor: '#f8fafc',
                                        '&:hover': { bgcolor: '#f1f5f9' },
                                        '&.Mui-focused': { bgcolor: 'white' },
                                    },
                                }}
                            />
                        </Box>

                        {/* Password Field */}
                        <Box>
                            <Box
                                component="label"
                                htmlFor="login-password"
                                className="login-field-label"
                                sx={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#1e293b', mb: 0.75, letterSpacing: '0.01em' }}
                            >
                                Mật khẩu
                            </Box>
                            <TextField
                                id="login-password"
                                fullWidth
                                type={showPassword ? 'text' : 'password'}
                                placeholder="••••••••"
                                variant="outlined"
                                value={password}
                                error={Boolean(validationError && !password)}
                                onChange={(e) => {
                                    setPassword(e.target.value);
                                    if (validationError) setValidationError(null);
                                }}
                                required
                                disabled={status === 'loading'}
                                autoComplete="current-password"
                                InputProps={{
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <LockOutlinedIcon sx={{ color: '#64748b', fontSize: 20 }} />
                                        </InputAdornment>
                                    ),
                                    endAdornment: (
                                        <InputAdornment position="end">
                                            <IconButton
                                                type="button"
                                                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                                onClick={() => setShowPassword(p => !p)}
                                                edge="end"
                                                sx={{
                                                    color: '#64748b',
                                                    minWidth: 36,
                                                    minHeight: 36,
                                                    '&:hover': {
                                                        bgcolor: 'rgba(15, 23, 42, 0.06)',
                                                        color: '#0f172a',
                                                    },
                                                }}
                                            >
                                                {showPassword ? <VisibilityOff sx={{ fontSize: 20 }} /> : <Visibility sx={{ fontSize: 20 }} />}
                                            </IconButton>
                                        </InputAdornment>
                                    ),
                                }}
                                sx={{
                                    '& .MuiOutlinedInput-root': {
                                        bgcolor: '#f8fafc',
                                        '&:hover': { bgcolor: '#f1f5f9' },
                                        '&.Mui-focused': { bgcolor: 'white' },
                                    },
                                }}
                            />
                        </Box>

                        {/* Login Button */}
                        <Button
                            className="login-submit-button"
                            type="submit"
                            fullWidth
                            variant="contained"
                            color="primary"
                            size="large"
                            disabled={status === 'loading'}
                            sx={{
                                mt: 1,
                                height: 52,
                                fontSize: '1rem',
                                fontWeight: 700,
                                borderRadius: '12px',
                                background: 'linear-gradient(135deg, #2563eb 0%, #3b82f6 100%)',
                                boxShadow: '0 8px 24px rgba(37, 99, 235, 0.35)',
                                transition: 'all 0.25s ease',
                                '&:hover': {
                                    background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%)',
                                    transform: 'translateY(-2px)',
                                    boxShadow: '0 12px 28px rgba(37, 99, 235, 0.4)',
                                },
                                '&:active': {
                                    transform: 'translateY(0)',
                                    boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)',
                                },
                                '&.Mui-disabled': {
                                    background: '#e2e8f0',
                                    color: '#94a3b8',
                                    boxShadow: 'none',
                                    cursor: 'not-allowed',
                                }
                            }}
                        >
                            {status === 'loading'
                                ? <CircularProgress size={22} sx={{ color: 'white' }} />
                                : 'Đăng nhập'
                            }
                        </Button>
                    </Box>
                </form>
            </Paper>

            {/* Support Info */}
            <Box component="footer" sx={{
                mt: 3,
                textAlign: 'center',
                animation: 'fadeInUp 0.5s ease 0.2s both',
                '@keyframes fadeInUp': {
                    from: { opacity: 0, transform: 'translateY(16px)' },
                    to: { opacity: 1, transform: 'translateY(0)' }
                }
            }}>
                <Typography sx={{ fontSize: '0.85rem', color: '#e2e8f0', fontWeight: 500 }}>
                    Cần hỗ trợ? Liên hệ:{' '}
                    <Box
                        component="a"
                        href="tel:0988229082"
                        sx={{
                            color: '#93c5fd',
                            fontWeight: 700,
                            textDecoration: 'none',
                            display: 'inline-block',
                            py: 0.75,
                            px: 0.75,
                            borderRadius: '8px',
                            '&:hover': {
                                color: '#bfdbfe',
                                textDecoration: 'underline',
                            },
                        }}
                    >
                        0988.229.082
                    </Box>
                </Typography>
                <Typography sx={{ fontSize: '0.75rem', color: '#cbd5e1', mt: 0.25 }}>
                    © {new Date().getFullYear()} GGS Warehouse Management System
                </Typography>
            </Box>
        </Box>
    </Box>
    );
};

export default Login;
