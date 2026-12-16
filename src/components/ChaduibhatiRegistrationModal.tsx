import React from 'react';
import { Chaduibhati } from './Chaduibhati';

interface ChaduibhatiRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLoggedIn: boolean;
  isMember?: boolean;
  onOpenMembership?: () => void;
  onOpenLogin?: () => void;
}

export const ChaduibhatiRegistrationModal: React.FC<ChaduibhatiRegistrationModalProps> = ({
  isOpen,
  onClose,
  isLoggedIn,
  isMember = false,
  onOpenMembership,
  onOpenLogin,
}) => {
  return (
    <Chaduibhati
      isModal={true}
      isOpen={isOpen}
      onClose={onClose}
      isLoggedIn={isLoggedIn}
      isMember={isMember}
      onOpenMembership={onOpenMembership}
      onOpenLogin={onOpenLogin}
    />
  );
};
