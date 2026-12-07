import React, { useEffect, lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Box, CircularProgress } from '@mui/material';

import MainLayout from './components/Layout/MainLayout';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';
import { checkAuthSession, logoutUser } from './store/slices/authSlice';
import type { AppDispatch } from './store';
import { NotificationProvider } from './contexts/NotificationContext';

// ── Lazy load tất cả pages để giảm initial bundle size ────────────────────
const Login           = lazy(() => import('./pages/Login'));
const Dashboard       = lazy(() => import('./pages/Dashboard'));
const ProductList     = lazy(() => import('./pages/Products/ProductList'));
const Inbound         = lazy(() => import('./pages/Inbound').then(m => ({ default: m.Inbound })));
const BulkSerialEntry = lazy(() => import('./pages/BulkSerialEntry'));
const InboundLookup   = lazy(() => import('./pages/InboundLookup'));
const Outbound        = lazy(() => import('./pages/Outbound').then(m => ({ default: m.Outbound })));
const OrderList       = lazy(() => import('./pages/Orders/OrderList'));
const Reports         = lazy(() => import('./pages/Reports/Reports'));
const EmployeeList    = lazy(() => import('./pages/Employees/EmployeeList'));
const KpiGrades       = lazy(() => import('./pages/Employees/KpiGrades'));
const AdminRequests   = lazy(() => import('./pages/Employees/AdminRequests'));
const ChangePassword  = lazy(() => import('./pages/ChangePassword'));
const UserProfile     = lazy(() => import('./pages/UserProfile'));
const EmployeeReturns = lazy(() => import('./pages/EmployeeReturns/EmployeeReturns'));
const Settings        = lazy(() => import('./pages/Settings'));
const QRGenerator     = lazy(() => import('./pages/QRGenerator'));
const QRGeneratorHCM  = lazy(() => import('./pages/QRGeneratorHCM'));
const BarcodeGenerator = lazy(() => import('./pages/BarcodeGenerator'));
const PrintBillNotification = lazy(() => import('./pages/PrintBillNotification'));
const ActionHistory   = lazy(() => import('./pages/Reports/ActionHistory'));
const Audit           = lazy(() => import('./pages/Inventory/Audit'));
const InventoryReport = lazy(() => import('./pages/Inventory/InventoryReport'));
const DetailedOutboundReport = lazy(() => import('./pages/Inventory/DetailedOutboundReport'));
const MonthlySettlementReport = lazy(() => import('./pages/Inventory/MonthlySettlementReport'));
const GoodsSettlementReport = lazy(() => import('./pages/Inventory/GoodsSettlementReport'));
const StockSummaryReport    = lazy(() => import('./pages/Inventory/StockSummaryReport'));
const UploadInventoryNV     = lazy(() => import('./pages/Inventory/UploadInventoryNV'));
const UploadInventoryDonVi  = lazy(() => import('./pages/Inventory/UploadInventoryDonVi'));
const WarehouseLayout       = lazy(() => import('./pages/Inventory/WarehouseLayout'));
const StockMap              = lazy(() => import('./pages/Inventory/StockMap'));
const ExamCampaignsPage     = lazy(() => import('./pages/ExamCampaigns/ExamCampaignsPage'));

const AssetList          = lazy(() => import('./pages/Assets/AssetList'));
const AssetMonthlyReport = lazy(() => import('./pages/Assets/AssetMonthlyReport'));
const AssetDetailReport  = lazy(() => import('./pages/Assets/AssetDetailReport'));
const AssetQuarterlyReport = lazy(() => import('./pages/Assets/AssetQuarterlyReport'));
const AssetBrokenReport  = lazy(() => import('./pages/Assets/AssetBrokenReport'));
const AssetHandoverBhl   = lazy(() => import('./pages/Assets/AssetHandoverBhl'));
const AssetQrPrint       = lazy(() => import('./pages/Assets/AssetQrPrint'));
const PeriodicAssetAudit = lazy(() => import('./pages/Assets/PeriodicAssetAudit'));
const PeriodicAssetAuditDetails = lazy(() => import('./pages/Assets/PeriodicAssetAuditDetails'));
const AssetInspectionMinutes = lazy(() => import('./pages/Assets/AssetInspectionMinutes'));
const KCSWarrantyList    = lazy(() => import('./pages/Assets/KCSWarranty/KCSWarrantyList'));
const KCSWarrantyForm    = lazy(() => import('./pages/Assets/KCSWarranty/KCSWarrantyForm'));

// Zalo Module
const ZaloConfig     = lazy(() => import('./pages/Zalo/ZaloConfig'));
const ZaloBotManager = lazy(() => import('./pages/Zalo/ZaloBotManager'));
const ZaloTemplates  = lazy(() => import('./pages/Zalo/ZaloTemplates'));
const ZaloCampaigns  = lazy(() => import('./pages/Zalo/ZaloCampaigns'));
const ZaloLogs       = lazy(() => import('./pages/Zalo/ZaloLogs'));

const AIAssistant    = lazy(() => import('./pages/AIAssistant'));
const PDFTools       = lazy(() => import('./pages/PDFTools'));

const FullScreenScanner = lazy(() => import('./pages/FullScreenScanner'));
const Announcements     = lazy(() => import('./pages/Announcements'));
const DocumentSummary   = lazy(() => import('./pages/DocumentSummary'));
const ImageMerge        = lazy(() => import('./pages/ImageMerge'));
const ImageControl      = lazy(() => import('./pages/ImageControl'));

const NotFound = lazy(() => import('./pages/NotFound').catch(() => ({
    default: () => <Box p={6} textAlign="center" sx={{ color: 'text.secondary', fontSize: 24 }}>404 — Không tìm thấy trang</Box>
})));

// ── Fallback loading khi lazy chunk đang tải ───────────────────────────────
const PageLoader = () => (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress size={40} />
    </Box>
);

function App() {
    const dispatch = useDispatch<AppDispatch>();

    useEffect(() => {
        dispatch(checkAuthSession());
        const handleAuthExpired = () => {
            dispatch(logoutUser());
        };
        window.addEventListener('auth:expired', handleAuthExpired);
        return () => window.removeEventListener('auth:expired', handleAuthExpired);
    }, [dispatch]);

    return (
        <ErrorBoundary>
            <NotificationProvider>
                <Suspense fallback={<PageLoader />}>
                    <Routes>
                        <Route path="/login" element={<Login />} />

                        <Route element={<ProtectedRoute />}>
                            <Route path="/change-password" element={<ChangePassword />} />
                            
                            <Route path="/scanner" element={<FullScreenScanner />} />

                            <Route path="/" element={<MainLayout />}>
                                <Route index element={<Dashboard />} />
                                
                                <Route element={<ProtectedRoute allowedPermissions={['orders.create', 'orders.view_own', 'orders.view_all']} />}>
                                    <Route path="orders" element={<OrderList />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['reports.view_all', 'reports.handover']} />}>
                                    <Route path="reports" element={<Reports />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedRoles={['admin', 'manager']} />}>
                                    <Route path="action-history" element={<ActionHistory />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['outbound.view', 'outbound.create']} />}>
                                    <Route path="outbound" element={<Outbound />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['inventory.view', 'inventory.manage']} />}>
                                    <Route path="products" element={<ProductList />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['audit.view', 'audit.create']} />}>
                                    <Route path="audit" element={<Audit />} />
                                    <Route path="inventory-report" element={<InventoryReport />} />
                                    <Route path="detailed-outbound-report" element={<DetailedOutboundReport />} />
                                    <Route path="monthly-settlement" element={<MonthlySettlementReport />} />
                                    <Route path="goods-settlement" element={<GoodsSettlementReport />} />
                                    <Route path="warehouse-layout" element={<WarehouseLayout />} />
                                    <Route path="stock-map" element={<StockMap />} />
                                    <Route path="exam-campaigns" element={<ExamCampaignsPage />} />

                                </Route>

                                <Route element={<ProtectedRoute allowedRoles={['admin', 'manager']} />}>
                                    <Route path="stock-summary-report" element={<StockSummaryReport />} />
                                    <Route path="upload-inventory-nv" element={<UploadInventoryNV />} />
                                    <Route path="upload-inventory-donvi" element={<UploadInventoryDonVi />} />
                                </Route>

                                <Route element={<ProtectedRoute />}>
                                    <Route path="assets/periodic-audit" element={<PeriodicAssetAudit />} />
                                    <Route path="assets/periodic-audit-details" element={<PeriodicAssetAuditDetails />} />
                                    <Route path="assets/periodic-audit-history" element={<PeriodicAssetAuditDetails />} />
                                    <Route path="assets/inspection-minutes" element={<AssetInspectionMinutes />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['assets.view', 'assets.manage', 'assets.list_only', '*']} />}>
                                    <Route path="assets" element={<AssetList />} />
                                    <Route path="assets/handover-bhl" element={<AssetHandoverBhl />} />
                                    <Route path="assets/print-qr" element={<AssetQrPrint />} />
                                    <Route path="assets/kcs-warranty" element={<KCSWarrantyList />} />
                                    <Route path="assets/kcs-warranty/new" element={<KCSWarrantyForm />} />
                                    <Route path="assets/kcs-warranty/edit/:id" element={<KCSWarrantyForm />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['assets.view', 'assets.manage', '*']} />}>
                                    <Route path="assets/report-ccdc" element={<AssetMonthlyReport reportType="CCDC" />} />
                                    <Route path="assets/report-tbvp" element={<AssetMonthlyReport reportType="TBVP" />} />
                                    <Route path="assets/report-tbvp-ccdc" element={<AssetMonthlyReport reportType="ALL" />} />
                                    <Route path="assets/report-all" element={<AssetMonthlyReport reportType="ALL" />} />
                                    <Route path="assets/detail-ccdc" element={<AssetDetailReport reportType="CCDC" />} />
                                    <Route path="assets/detail-tbvp" element={<AssetDetailReport reportType="TBVP" />} />
                                    <Route path="assets/detail-tbvp-ccdc" element={<AssetDetailReport reportType="ALL" />} />
                                    <Route path="assets/detail-all" element={<AssetDetailReport reportType="ALL" />} />
                                    <Route path="assets/quarterly-ccdc" element={<AssetQuarterlyReport reportType="CCDC" />} />
                                    <Route path="assets/quarterly-tbvp" element={<AssetQuarterlyReport reportType="TBVP" />} />
                                    <Route path="assets/broken-report" element={<AssetBrokenReport />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['inbound.view', 'inbound.create']} />}>
                                    <Route path="inbound" element={<Inbound />} />
                                    <Route path="bulk-serial-entry" element={<BulkSerialEntry />} />
                                </Route>
                                
                                <Route element={<ProtectedRoute allowedPermissions={['qr.view']} />}>
                                    <Route path="qr-generator" element={<QRGenerator />} />
                                    <Route path="barcode-generator" element={<BarcodeGenerator />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['qr_hcm.view']} />}>
                                    <Route path="qr-generator-hcm" element={<QRGeneratorHCM />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['employees.view', 'employees.manage']} />}>
                                    <Route path="employees" element={<EmployeeList />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedRoles={['admin', 'manager']} />}>
                                    <Route path="kpi-grades" element={<KpiGrades />} />
                                    <Route path="admin-requests" element={<AdminRequests />} />
                                </Route>

                                <Route path="profile" element={<UserProfile />} />
                                <Route path="ai-assistant" element={<AIAssistant />} />
                                <Route path="document-summary" element={<DocumentSummary />} />
                                <Route path="image-merge" element={<ImageMerge />} />
                                <Route path="image-control" element={<ImageControl />} />
                                <Route path="inbound-lookup" element={<InboundLookup />} />
                                
                                <Route element={<ProtectedRoute allowedPermissions={['pdf.view']} />}>
                                    <Route path="pdf-tools" element={<PDFTools />} />
                                </Route>
                                
                                <Route path="print-bill" element={<PrintBillNotification />} />

                                <Route element={<ProtectedRoute allowedPermissions={['returns.view', 'returns.create']} />}>
                                    <Route path="employee-returns" element={<EmployeeReturns />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedPermissions={['*']} />}>
                                    <Route path="settings" element={<Settings />} />
                                </Route>

                                <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
                                    <Route path="zalo/contacts" element={<ZaloBotManager />} />
                                    <Route path="zalo/config" element={<ZaloConfig />} />
                                    <Route path="zalo/templates" element={<ZaloTemplates />} />
                                    <Route path="zalo/campaigns" element={<ZaloCampaigns />} />
                                    <Route path="zalo/logs" element={<ZaloLogs />} />
                                    <Route path="announcements" element={<Announcements />} />
                                </Route>

                                <Route path="*" element={<NotFound />} />
                            </Route>
                        </Route>
                    </Routes>
                </Suspense>
            </NotificationProvider>
        </ErrorBoundary>
    );
}

export default App;
