import { Check, Copy, Download, X } from 'lucide-react';
import { useState } from 'react';
import type { BomRow } from '../engine/clearance';

interface Props {
  unitName: string;
  rows: BomRow[];
  totalCabinetTaiChi: number;
  onClose: () => void;
}

export function BomModal({
  unitName,
  rows,
  totalCabinetTaiChi,
  onClose,
}: Props) {
  const [copied, setCopied] = useState(false);

  const buildPlainText = () => {
    const lines = [
      `【築室繪境 AtelierPlan — 家具尺寸與系統櫃清單】`,
      `戶型：${unitName}`,
      `系統櫃／木作櫃合計：約 ${totalCabinetTaiChi} 台尺`,
      `----------------------------------------`,
      ...rows.map(
        (r, i) =>
          `${i + 1}. ${r.name}｜${r.spec}｜數量 ${r.qty}${r.taiChi ? `（約 ${r.taiChi}）` : ''}`
      ),
    ];
    return lines.join('\n');
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(buildPlainText());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadCsv = () => {
    const header = '項次,品項名稱,尺寸規格(cm),數量,預估台尺\n';
    const body = rows
      .map(
        (r, i) =>
          `${i + 1},"${r.name}","${r.spec}",${r.qty},"${r.taiChi || '-'}"`
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + body], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${unitName}-家具尺寸清單.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#FAF8F4] border border-[#DDD5C7] rounded-2xl shadow-xl max-w-2xl w-full max-h-[82vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4DBCC] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#2A241F]">
              家具採購尺寸與系統櫃台尺清單
            </h2>
            <p className="text-xs text-[#7D7165] mt-0.5">
              {unitName}・系統／木作櫃合計約{' '}
              <span className="font-bold text-[#8A5A2B]">
                {totalCabinetTaiChi} 台尺
              </span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-[#EFEAE0] flex items-center justify-center text-[#5B5045] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 studio-scroll">
          {rows.length === 0 ? (
            <div className="text-center py-10 text-sm text-[#8C7E70]">
              目前畫布尚無任何家具或系統櫃，請先從右側圖塊庫點選放置。
            </div>
          ) : (
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2DACB] text-[#7A6D5F]">
                  <th className="py-2 pr-2 font-semibold">#</th>
                  <th className="py-2 pr-3 font-semibold">家具 / 櫃體名稱</th>
                  <th className="py-2 pr-3 font-semibold">真實尺寸 (cm)</th>
                  <th className="py-2 pr-3 font-semibold text-center">數量</th>
                  <th className="py-2 font-semibold text-right">估算台尺</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE5D9]">
                {rows.map((r, i) => (
                  <tr key={`${r.name}-${r.spec}-${i}`} className="hover:bg-[#F3EDE3]/60">
                    <td className="py-2.5 pr-2 font-mono text-[#8C7E70]">
                      {i + 1}
                    </td>
                    <td className="py-2.5 pr-3 font-bold text-[#2A241F]">
                      {r.name}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[#4A4036]">
                      {r.spec}
                    </td>
                    <td className="py-2.5 pr-3 text-center font-semibold">
                      {r.qty}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-[#8A5A2B]">
                      {r.taiChi || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[#E4DBCC] bg-[#F5F1E9] flex items-center justify-end gap-2">
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8CEBE] text-xs font-bold text-[#3F362E] hover:bg-[#EFEAE0] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已複製清單' : '複製文字清冊'}
          </button>
          <button
            onClick={handleDownloadCsv}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2A241F] text-[#FAF7F2] text-xs font-bold hover:opacity-90 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            匯出 Excel (CSV)
          </button>
        </div>
      </div>
    </div>
  );
}
