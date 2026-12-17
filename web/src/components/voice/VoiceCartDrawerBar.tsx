import React from 'react';
import { formatBaht } from '../../api/schemas';
import { IconChevronDown } from '../icons/ActionIcons';
import { IconBag } from '../icons/Icons';

interface Props {
  itemCount: number;
  totalSatang: number;
  hasCreatedOrder: boolean;
  expanded: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
}

export const VoiceCartDrawerBar: React.FC<Props> = ({
  itemCount,
  totalSatang,
  hasCreatedOrder,
  expanded,
  onToggle,
  children,
}) => {
  const summaryLabel = hasCreatedOrder
    ? 'เปิดออเดอร์เรียบร้อยแล้ว'
    : `ตะกร้าเสียง · ${itemCount} ชิ้น (${formatBaht(totalSatang)})`;

  return (
    <div
      style={{
        margin: '8px 10px 0',
        borderRadius: 11,
        background: hasCreatedOrder ? '#ECFDF5' : '#F0F9FF',
        border: `1px solid ${hasCreatedOrder ? '#6EE7B7' : '#BAE6FD'}`,
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 11px',
          border: 'none',
          background: 'transparent',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <span
          className="dg-num"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            minWidth: 0,
            fontSize: 12.5,
            fontWeight: 700,
            color: hasCreatedOrder ? '#065F46' : '#0F2942',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <IconBag size={14} style={{ color: hasCreatedOrder ? '#059669' : '#E11D8F' }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{summaryLabel}</span>
        </span>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            flexShrink: 0,
            fontSize: 11.5,
            fontWeight: 700,
            color: hasCreatedOrder ? '#059669' : '#0284C7',
          }}
        >
          <span>{expanded ? 'ซ่อนรายการ' : 'ดูรายการ'}</span>
          <IconChevronDown
            size={14}
            style={{
              transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.16s ease',
            }}
          />
        </span>
      </button>

      {expanded && children && (
        <div
          style={{
            borderTop: `1px solid ${hasCreatedOrder ? '#A7F3D0' : '#BAE6FD'}`,
            background: '#FFFFFF',
            maxHeight: 330,
            overflowY: 'auto',
            padding: 8,
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
};
