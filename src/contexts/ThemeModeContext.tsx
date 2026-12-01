import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme, type ThemeMode } from '../theme';

interface ThemeModeContextValue {
    mode: ThemeMode;
    setMode: (mode: ThemeMode) => void;
    toggleTheme: () => void;
}

const STORAGE_KEY = 'qlkho_theme';

const ThemeModeContext = createContext<ThemeModeContextValue | undefined>(undefined);

const readInitialTheme = (): ThemeMode => {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'light' || saved === 'dark') return saved;
    } catch {
        // Ignore storage errors in restricted contexts
    }
    return 'dark';
};

export const ThemeModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [mode, setMode] = useState<ThemeMode>(readInitialTheme);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', mode);
        try {
            localStorage.setItem(STORAGE_KEY, mode);
        } catch {
            // Ignore storage errors
        }
    }, [mode]);

    const value = useMemo<ThemeModeContextValue>(
        () => ({
            mode,
            setMode,
            toggleTheme: () => setMode((prev) => (prev === 'light' ? 'dark' : 'light')),
        }),
        [mode],
    );

    const muiTheme = useMemo(() => createAppTheme(mode), [mode]);

    return (
        <ThemeModeContext.Provider value={value}>
            <ThemeProvider theme={muiTheme}>{children}</ThemeProvider>
        </ThemeModeContext.Provider>
    );
};

export const useThemeMode = (): ThemeModeContextValue => {
    const ctx = useContext(ThemeModeContext);
    if (!ctx) {
        throw new Error('useThemeMode must be used within a ThemeModeProvider');
    }
    return ctx;
};
