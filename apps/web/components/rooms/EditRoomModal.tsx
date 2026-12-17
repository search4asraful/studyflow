'use client';

import React from 'react';
import { CreateRoomModal } from './CreateRoomModal';
import { StudyRoom } from '@studyflow/shared';

interface EditRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  room: StudyRoom | null;
  onSuccess?: (room: StudyRoom) => void;
}

export const EditRoomModal: React.FC<EditRoomModalProps> = ({
  isOpen,
  onClose,
  room,
  onSuccess,
}) => {
  return (
    <CreateRoomModal
      isOpen={isOpen}
      onClose={onClose}
      room={room}
      onSuccess={onSuccess}
    />
  );
};
