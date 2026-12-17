export type VoiceCallStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'submitting' | 'ordered' | 'error';
export type MicMode = 'PTT' | 'AUTO';

export interface VoiceLogEntry {
  id: string;
  sender: 'user' | 'bot' | 'system';
  text: string;
}

export type PhoneButtonVisual = 'disconnected' | 'connecting' | 'ready' | 'holding' | 'speaking' | 'muted';
export type PhoneButtonAction = 'CONNECT' | 'BUSY' | 'PTT_HOLD' | 'TOGGLE_MUTE';

export interface PhoneButtonView {
  visual: PhoneButtonVisual;
  action: PhoneButtonAction;
  disabled: boolean;
  caption: string;
  ariaLabel: string;
}

export interface VoiceStatusCopy {
  headline: string;
  subline: string;
}

export function isVoiceCallActive(status: VoiceCallStatus): boolean {
  return status === 'listening' || status === 'speaking';
}

export function appendVoiceLog(
  prev: VoiceLogEntry[],
  sender: VoiceLogEntry['sender'],
  text: string,
  startNewBubble: boolean,
): VoiceLogEntry[] {
  const clean = text.trim();
  if (!clean) return prev;
  const last = prev[prev.length - 1];
  if (!startNewBubble && sender !== 'system' && last && last.sender === sender) {
    const needsSpace = /[A-Za-z0-9]$/.test(last.text) && /^[A-Za-z0-9]/.test(clean);
    const merged = `${last.text}${needsSpace ? ' ' : ''}${clean}`;
    return [...prev.slice(0, -1), { ...last, text: merged }];
  }
  return [...prev.slice(-39), { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, sender, text: clean }];
}

export function resolvePhoneButtonState(params: {
  status: VoiceCallStatus;
  micMode: MicMode;
  pttActive: boolean;
  isMuted: boolean;
  botName: string;
}): PhoneButtonView {
  const { status, micMode, pttActive, isMuted, botName } = params;

  if (status === 'connecting') {
    return {
      visual: 'connecting',
      action: 'BUSY',
      disabled: true,
      caption: 'กำลังต่อสาย...',
      ariaLabel: `กำลังต่อสายหา${botName}`,
    };
  }

  if (!isVoiceCallActive(status)) {
    return {
      visual: 'disconnected',
      action: 'CONNECT',
      disabled: false,
      caption: status === 'error' ? 'แตะปุ่มแดงเพื่อต่อสายใหม่' : 'แตะปุ่มแดงเพื่อเริ่มต่อสาย',
      ariaLabel: `เริ่มต่อสายคุยเสียงกับ${botName}`,
    };
  }

  if (micMode === 'PTT') {
    if (pttActive) {
      return {
        visual: 'holding',
        action: 'PTT_HOLD',
        disabled: false,
        caption: 'กำลังพูด... ปล่อยมือเพื่อให้ตอบทันที',
        ariaLabel: `กำลังพูด ปล่อยมือเพื่อส่งเสียงให้${botName}`,
      };
    }
    return {
      visual: status === 'speaking' ? 'speaking' : 'ready',
      action: 'PTT_HOLD',
      disabled: false,
      caption: 'กดปุ่มเขียวค้างไว้เพื่อพูด',
      ariaLabel: `กดค้างที่ปุ่มโทรศัพท์สีเขียวเพื่อพูดกับ${botName}`,
    };
  }

  if (isMuted) {
    return {
      visual: 'muted',
      action: 'TOGGLE_MUTE',
      disabled: false,
      caption: 'ปิดไมค์อยู่ · แตะเพื่อเปิดไมค์',
      ariaLabel: 'เปิดไมโครโฟน',
    };
  }

  return {
    visual: status === 'speaking' ? 'speaking' : 'ready',
    action: 'TOGGLE_MUTE',
    disabled: false,
    caption: status === 'speaking' ? `${botName}กำลังพูด · พูดแทรกได้` : 'ต่อสายแล้ว · พูดได้เลย (แตะเพื่อปิดไมค์)',
    ariaLabel: 'ปิดไมโครโฟนชั่วคราว',
  };
}

export function resolveVoiceStatusCopy(params: {
  status: VoiceCallStatus;
  micMode: MicMode;
  pttActive: boolean;
  isMuted: boolean;
  botName: string;
}): VoiceStatusCopy {
  const { status, micMode, pttActive, isMuted, botName } = params;

  if (status === 'connecting') {
    return {
      headline: `กำลังต่อสายหา${botName}...`,
      subline: 'กรุณากดอนุญาตใช้ไมโครโฟนหากเบราว์เซอร์สอบถามครับ',
    };
  }
  if (status === 'error') {
    return {
      headline: 'ยังไม่ต่อสาย · การเชื่อมต่อไมค์ขัดข้อง',
      subline: 'ตรวจสอบข้อความด้านล่าง แล้วแตะปุ่มโทรศัพท์สีแดงเพื่อลองต่อสายใหม่ครับ',
    };
  }
  if (status === 'idle') {
    return {
      headline: `ยังไม่ต่อสาย · พร้อมคุยเสียงสดกับ${botName}`,
      subline: 'แตะปุ่มโทรศัพท์สีแดงเพื่อเริ่มต่อสาย หรือสลับไปแท็บแชทพิมพ์ได้เลยครับ',
    };
  }
  if (status === 'speaking') {
    return {
      headline: `${botName}กำลังพูด...`,
      subline: micMode === 'PTT'
        ? 'สามารถกดปุ่มโทรศัพท์สีเขียวค้างเพื่อพูดแทรกได้ทันทีครับ'
        : 'สามารถพูดแทรก หรือพิมพ์ข้อความเข้าสายได้ทันทีครับ',
    };
  }
  if (micMode === 'PTT') {
    return pttActive
      ? {
          headline: `กำลังส่งเสียงให้${botName}...`,
          subline: 'พูดสั่งน้ำดื่มหรือถามสถานะ แล้วปล่อยมือเมื่อพูดจบเพื่อให้ตอบทันทีครับ',
        }
      : {
          headline: `ต่อสายแล้ว · ${botName}กำลังรอฟังครับ`,
          subline: 'โหมดกดค้าง (PTT): กดปุ่มโทรศัพท์สีเขียวค้างไว้ตอนพูด แล้วปล่อยมือเพื่อให้ตอบทันที',
        };
  }
  if (isMuted) {
    return {
      headline: 'ต่อสายแล้ว · ปิดไมโครโฟนชั่วคราว',
      subline: 'แตะปุ่มโทรศัพท์ด้านบนเพื่อเปิดไมค์กลับมาพูด หรือกดปุ่ม "วางสาย" ด้านล่างครับ',
    };
  }
  return {
    headline: `ต่อสายแล้ว · ${botName}กำลังฟังอยู่ครับ...`,
    subline: 'พูดสั่งน้ำดื่มได้เลย พูดจบเงียบสักครู่จะตอบทันที หรือกด "พูดจบแล้ว (ให้ตอบเลย)" ได้ครับ',
  };
}
