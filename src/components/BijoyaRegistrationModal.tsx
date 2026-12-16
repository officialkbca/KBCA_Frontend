import React from 'react';
import { BijoyaSammilani } from './BijoyaSammilani';

interface BijoyaRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLoggedIn: boolean;
  isMember?: boolean;
  onOpenMembership?: () => void;
  onOpenLogin?: () => void;
}

export const BijoyaRegistrationModal: React.FC<BijoyaRegistrationModalProps> = ({
  isOpen,
  onClose,
  isLoggedIn,
  isMember = false,
  onOpenMembership,
  onOpenLogin,
}) => {
  return (
    <BijoyaSammilani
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

