import React, { createContext, useContext } from 'react';
import { useVoiceLiveEngine, VoiceLiveEngine } from '../hooks/useVoiceLiveEngine';

const VoiceRoomContext = createContext<VoiceLiveEngine | null>(null);

interface Props {
  customerUser: string;
  onOpenTrack: (orderId?: string) => void;
  onNotify: (msg: string) => void;
  children: React.ReactNode;
}

export const VoiceRoomProvider: React.FC<Props> = ({ customerUser, onOpenTrack, onNotify, children }) => {
  const engine = useVoiceLiveEngine({ customerUser, onOpenTrack, onNotify });
  return <VoiceRoomContext.Provider value={engine}>{children}</VoiceRoomContext.Provider>;
};

export function useVoiceRoom(): VoiceLiveEngine {
  const ctx = useContext(VoiceRoomContext);
  if (!ctx) throw new Error('useVoiceRoom must be used inside VoiceRoomProvider');
  return ctx;
}
