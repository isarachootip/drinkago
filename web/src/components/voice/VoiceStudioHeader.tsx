import React from 'react';
import { IconArrowLeft, IconX } from '../icons/ActionIcons';
import { IconLineChat, IconMic, IconMinimize } from '../icons/Icons';

export type VoiceInputMode = 'VOICE' | 'TEXT';

interface Props {
  botName: string;
  inputMode: VoiceInputMode;
  isConnected: boolean;
  onChangeInputMode: (mode: VoiceInputMode) => void;
  onBack?: () => void;
  onMinimize?: () => void;
  onExpandFull?: () => void;
  onClose?: () => void;
}

export const VoiceStudioHeader: React.FC<Props> = ({
  botName,
  inputMode,
  isConnected,
  onChangeInputMode,
  onBack,
  onMinimize,
  onExpandFull,
  onClose,
}) => {
  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '9px 10px',
        background: '#F8FCFF',
        borderBottom: '1px solid #E0F2FE',
      }}
    >
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 3,
          padding: 3,
          borderRadius: 999,
          background: '#E0F2FE',
          border: '1px solid #BAE6FD',
        }}
      >
        <button
          type="button"
          onClick={() => onChangeInputMode('VOICE')}
          className="dg-btn-icon"
          style={{
            minHeight: 32,
            padding: '0 10px',
            borderRadius: 999,
            border: 'none',
            fontSize: 12.5,
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            background:
              inputMode === 'VOICE'
                ? 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 50%, #E11D8F 100%)'
                : 'transparent',
            color: inputMode === 'VOICE' ? '#FFFFFF' : '#0369A1',
            boxShadow: inputMode === 'VOICE' ? '0 3px 10px rgba(2, 132, 199, 0.22)' : 'none',
          }}
        >
          <IconMic size={13} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{botName}</span>
          {isConnected && <span className="ilife-live-dot" />}
        </button>

        <button
          type="button"
          onClick={() => onChangeInputMode('TEXT')}
          className="dg-btn-icon"
          style={{
            minHeight: 32,
            padding: '0 10px',
            borderRadius: 999,
            border: 'none',
            fontSize: 12.5,
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            background:
              inputMode === 'TEXT'
                ? 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 50%, #E11D8F 100%)'
                : 'transparent',
            color: inputMode === 'TEXT' ? '#FFFFFF' : '#0369A1',
            boxShadow: inputMode === 'TEXT' ? '0 3px 10px rgba(2, 132, 199, 0.22)' : 'none',
          }}
        >
          <IconLineChat size={13} />
          <span>แชทพิมพ์</span>
        </button>
      </div>

      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
        {onExpandFull && (
          <button
            type="button"
            onClick={onExpandFull}
            style={{
              height: 30,
              padding: '0 9px',
              borderRadius: 999,
              border: '1px solid #BAE6FD',
              background: '#FFFFFF',
              color: '#0369A1',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            เต็มจอ
          </button>
        )}
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            title="กลับหน้าร้าน"
            aria-label="กลับหน้าร้าน"
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              border: '1px solid #BAE6FD',
              background: '#FFFFFF',
              color: '#0369A1',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <IconArrowLeft size={14} />
          </button>
        )}
        {onMinimize && (
          <button
            type="button"
            onClick={onMinimize}
            title="ย่อหน้าต่าง"
            aria-label="ย่อหน้าต่าง"
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              border: '1px solid #BAE6FD',
              background: '#FFFFFF',
              color: '#0369A1',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <IconMinimize size={14} />
          </button>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="ปิด"
            aria-label="ปิด"
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              border: '1px solid #FECDD3',
              background: '#FFF1F2',
              color: '#E11D48',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <IconX size={14} />
          </button>
        )}
      </div>
    </header>
  );
};
