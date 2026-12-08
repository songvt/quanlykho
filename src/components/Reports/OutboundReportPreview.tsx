import React from 'react';
import { Box, Typography, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import { readMoney } from '../../utils/excelUtils';
import { createPortal } from 'react-dom';
import { formatPhone } from '../../utils/format';

interface OutboundReportPreviewProps {
    data: any[];
    delivererName: string;
    date: string;
    receiverName: string;
    senderPhone?: string;
    receiverPhone?: string;
    reportNumber?: number;
}

const formatVietnameseDate = (rawDate: string) => {
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) {
        return 'ngày ... tháng ... năm ...';
    }
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `ngày ${day} tháng ${month} năm ${d.getFullYear()}`;
};

const OutboundReportTemplate = ({ data, delivererName, date, receiverName, senderPhone, receiverPhone, reportNumber = 1 }: OutboundReportPreviewProps) => {
    const totalAmount = data.reduce((sum, item) => sum + ((Number(item.unit_price) || 0) * (Number(item.quantity) || 0)), 0);
    const totalQuantity = data.reduce((acc, i) => acc + (Number(i.quantity) || 0), 0);

    return (
        <Box className="printable-document" sx={{
            width: '100%',
            maxWidth: '210mm',
            mx: 'auto',
            p: { xs: 2.5, sm: 5 },
            bgcolor: '#ffffff',
            color: '#000000',
            fontFamily: "'Times New Roman', Times, serif",
            fontSize: '11.5pt',
            lineHeight: 1.4,
            boxSizing: 'border-box',
            '@media print': {
                p: 0,
                maxWidth: 'none',
                width: '100%',
            }
        }}>
            {/* Header chuẩn Nghị định 30/2020/NĐ-CP */}
            <Box sx={{ display: 'grid', gridTemplateColumns: '45% 55%', alignItems: 'flex-start', mb: 3, gap: 1 }}>
                <Box textAlign="center">
                    <Typography sx={{ fontWeight: 700, fontSize: '10.5pt', color: '#000000', textTransform: 'uppercase', lineHeight: 1.25 }}>
                        CÔNG TY CỔ PHẦN VIỄN THÔNG ACT
                    </Typography>
                    <Typography sx={{ fontSize: '10.5pt', fontWeight: 800, color: '#000000', textTransform: 'uppercase', lineHeight: 1.25, mt: 0.25 }}>
                        TRUNG TÂM ACT BẮC SÀI GÒN
                    </Typography>
                    <Box sx={{ mt: 0.75, mb: 0.75, height: '1.5px', width: '42%', bgcolor: '#000000', mx: 'auto' }} />
                    <Typography sx={{ fontSize: '10.5pt', fontWeight: 700, color: '#000000' }}>
                        Số: PX-{String(reportNumber).padStart(6, '0')}
                    </Typography>
                </Box>

                <Box textAlign="center">
                    <Typography sx={{ fontWeight: 800, fontSize: '10.5pt', color: '#000000', textTransform: 'uppercase', lineHeight: 1.25 }}>
                        CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                    </Typography>
                    <Box sx={{ display: 'inline-block', borderBottom: '1.5px solid #000000', pb: '2px', mt: 0.25 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: '11.5pt', color: '#000000', lineHeight: 1.2 }}>
                            Độc lập - Tự do - Hạnh phúc
                        </Typography>
                    </Box>
                    <Typography sx={{ fontSize: '10.5pt', color: '#000000', mt: 1, fontStyle: 'italic' }}>
                        TP. Hồ Chí Minh, {formatVietnameseDate(date)}
                    </Typography>
                </Box>
            </Box>

            {/* Tên loại phiếu */}
            <Box textAlign="center" mb={2.5}>
                <Typography sx={{ fontWeight: 800, fontSize: '16pt', color: '#000000', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    PHIẾU XUẤT KHO
                </Typography>
                <Typography sx={{ fontSize: '10.5pt', color: '#000000', mt: 0.25, fontStyle: 'italic' }}>
                    (Kiêm biên bản bàn giao vật tư, hàng hóa)
                </Typography>
            </Box>

            {/* Thông tin Bên giao / Bên nhận */}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2.5, mb: 2.5 }}>
                <Box sx={{ p: 1.5, border: '1px solid #000000', borderRadius: '2px' }}>
                    <Typography sx={{ fontWeight: 800, fontSize: '10.5pt', color: '#000000', mb: 0.75, textTransform: 'uppercase', borderBottom: '1px solid #000000', pb: 0.4 }}>
                        Bên giao (Kho)
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.4 }}>
                        <Typography sx={{ fontSize: '10.5pt' }}>Họ tên: <b>{delivererName || '................................'}</b></Typography>
                        <Typography sx={{ fontSize: '10.5pt' }}>Bộ phận: <b>Quản lý tài sản (Kho)</b></Typography>
                        <Typography sx={{ fontSize: '10.5pt' }}>Điện thoại: {formatPhone(senderPhone) || '-'}</Typography>
                    </Box>
                </Box>

                <Box sx={{ p: 1.5, border: '1px solid #000000', borderRadius: '2px' }}>
                    <Typography sx={{ fontWeight: 800, fontSize: '10.5pt', color: '#000000', mb: 0.75, textTransform: 'uppercase', borderBottom: '1px solid #000000', pb: 0.4 }}>
                        Bên nhận (Kỹ thuật)
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.4 }}>
                        <Typography sx={{ fontSize: '10.5pt' }}>Họ tên: <b>{receiverName || '................................'}</b></Typography>
                        <Typography sx={{ fontSize: '10.5pt' }}>Bộ phận: <b>Kỹ thuật CĐBR</b></Typography>
                        <Typography sx={{ fontSize: '10.5pt' }}>Điện thoại: {formatPhone(receiverPhone) || '-'}</Typography>
                    </Box>
                </Box>
            </Box>

            <Typography sx={{ fontSize: '10.5pt', color: '#000000', mb: 1.5 }}>
                <b>Lý do xuất kho:</b> Cấp phát vật tư, thiết bị phục vụ triển khai và xử lý sự cố.
            </Typography>

            {/* Bảng chi tiết hàng hóa */}
            <Table size="small" sx={{
                width: '100%',
                tableLayout: 'fixed',
                borderCollapse: 'collapse',
                border: '1.5px solid #000000',
                '& td, & th': {
                    border: '1px solid #000000 !important',
                    fontSize: '10pt',
                    padding: '5px 6px',
                    color: '#000000',
                    verticalAlign: 'middle',
                }
            }}>
                <TableHead>
                    <TableRow sx={{ bgcolor: '#f3f4f6' }}>
                        <TableCell align="center" sx={{ width: '5%', fontWeight: 800 }}>STT</TableCell>
                        <TableCell align="center" sx={{ width: '28%', fontWeight: 800 }}>TÊN HÀNG HÓA, VẬT TƯ</TableCell>
                        <TableCell align="center" sx={{ width: '7%', fontWeight: 800 }}>ĐVT</TableCell>
                        <TableCell align="center" sx={{ width: '6%', fontWeight: 800 }}>SL</TableCell>
                        <TableCell align="center" sx={{ width: '13%', fontWeight: 800 }}>ĐƠN GIÁ</TableCell>
                        <TableCell align="center" sx={{ width: '15%', fontWeight: 800 }}>THÀNH TIỀN</TableCell>
                        <TableCell align="center" sx={{ width: '26%', fontWeight: 800 }}>SERIAL / GHI CHÚ</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {data.map((item, index) => (
                        <TableRow key={index}>
                            <TableCell align="center">{index + 1}</TableCell>
                            <TableCell>{item.product_name}</TableCell>
                            <TableCell align="center">{item.unit || 'Cái'}</TableCell>
                            <TableCell align="center">{(Number(item.quantity) || 0).toLocaleString('vi-VN')}</TableCell>
                            <TableCell align="right">
                                {new Intl.NumberFormat('vi-VN').format(Number(item.unit_price) || 0)}
                            </TableCell>
                            <TableCell align="right">
                                {new Intl.NumberFormat('vi-VN').format((Number(item.unit_price) || 0) * (Number(item.quantity) || 0))}
                            </TableCell>
                            <TableCell sx={{ fontSize: '9pt', fontFamily: 'monospace', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                                {item.serial_code || '-'}
                            </TableCell>
                        </TableRow>
                    ))}
                    <TableRow>
                        <TableCell colSpan={3} align="right" sx={{ fontWeight: 800, textTransform: 'uppercase' }}>Tổng cộng</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 800 }}>{totalQuantity.toLocaleString('vi-VN')}</TableCell>
                        <TableCell></TableCell>
                        <TableCell align="right" sx={{ fontWeight: 800, fontSize: '10.5pt' }}>
                            {new Intl.NumberFormat('vi-VN').format(totalAmount)}
                        </TableCell>
                        <TableCell></TableCell>
                    </TableRow>
                </TableBody>
            </Table>

            <Box sx={{ mt: 2, p: 1.5, border: '1px dashed #000000', borderRadius: '2px' }}>
                <Typography sx={{ fontSize: '10.5pt' }}>
                    <b>Tổng số tiền (viết bằng chữ):</b> <i>{readMoney(totalAmount)}</i>
                </Typography>
            </Box>

            <Typography sx={{ fontSize: '9.5pt', color: '#000000', fontStyle: 'italic', mt: 1.5 }}>
                * Ghi chú: Phiếu được lập thành 02 bản, mỗi bên giữ 01 bản có giá trị như nhau. Người nhận kiểm tra đúng chủng loại, số lượng và serial trước khi ký nhận.
            </Typography>

            {/* Chữ ký */}
            <Box
                className="outbound-signatures"
                sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 2,
                    mt: 3,
                    mb: 1,
                    textAlign: 'center',
                    breakInside: 'avoid',
                    pageBreakInside: 'avoid',
                }}
            >
                <Box>
                    <Typography sx={{ fontWeight: 700, fontSize: '11pt' }}>Người nhận hàng</Typography>
                    <Typography className="signature-note" sx={{ fontSize: '9.5pt', fontStyle: 'italic', color: '#000000', mb: 6 }}>(Ký và ghi rõ họ tên)</Typography>
                    <Typography sx={{ fontWeight: 700, fontSize: '11pt', textTransform: 'uppercase' }}>{receiverName}</Typography>
                </Box>
                <Box>
                    <Typography sx={{ fontWeight: 700, fontSize: '11pt' }}>Thủ kho</Typography>
                    <Typography className="signature-note" sx={{ fontSize: '9.5pt', fontStyle: 'italic', color: '#000000', mb: 6 }}>(Ký và ghi rõ họ tên)</Typography>
                    <Typography sx={{ fontWeight: 700, fontSize: '11pt', textTransform: 'uppercase' }}>{delivererName}</Typography>
                </Box>
                <Box>
                    <Typography sx={{ fontWeight: 700, fontSize: '11pt' }}>Trưởng bộ phận</Typography>
                    <Typography className="signature-note" sx={{ fontSize: '9.5pt', fontStyle: 'italic', color: '#000000', mb: 6 }}>(Ký và ghi rõ họ tên)</Typography>
                    <Typography sx={{ fontWeight: 700, fontSize: '11pt', textTransform: 'uppercase' }}>TRẦN KIM HÙNG</Typography>
                </Box>
            </Box>
        </Box>
    );
};

const OutboundReportPreview = (props: OutboundReportPreviewProps) => {
    return (
        <Box>
            <style>
                {`
                    @media print {
                        body > * {
                            display: none !important;
                        }
                        body > #print-portal-root {
                            display: block !important;
                            position: absolute;
                            top: 0;
                            left: 0;
                            width: 100%;
                            height: 100%;
                            z-index: 99999;
                            background: white;
                        }
                        @page {
                            size: A4 portrait;
                            margin: 20mm 15mm 20mm 30mm;
                        }
                        /* Keep the print portal opaque; otherwise the app's animated
                           backdrop can appear as grey shadows in the print preview. */
                        #print-portal-root,
                        #print-portal-root .printable-document {
                            background: #ffffff !important;
                            background-image: none !important;
                        }
                        #print-portal-root .printable-document * {
                            color: #000000 !important;
                            box-shadow: none !important;
                            text-shadow: none !important;
                            -webkit-print-color-adjust: exact !important;
                            print-color-adjust: exact !important;
                        }
                        tr, td, th {
                            page-break-inside: avoid;
                            border: 1px solid #000000 !important;
                        }
                        table {
                            border-collapse: collapse !important;
                            border: 1.5px solid #000000 !important;
                        }
                        .outbound-signatures {
                            break-inside: avoid !important;
                            page-break-inside: avoid !important;
                        }
                        .outbound-signatures .signature-note {
                            margin-bottom: 18mm !important;
                        }
                    }
                    /* Hide print portal normally */
                    #print-portal-root {
                        display: none;
                    }
                `}
            </style>

            {/* Display Preview in Dialog */}
            <OutboundReportTemplate {...props} />

            {/* Print Version via Portal */}
            {createPortal(
                <div id="print-portal-root">
                    <OutboundReportTemplate {...props} />
                </div>,
                document.body
            )}
        </Box>
    );
};

export default OutboundReportPreview;
