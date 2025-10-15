import React from 'react';
import { ReceptionistManager } from './ReceptionistManager';

interface AIReceptionistsProps {
  openCreateModal?: boolean;
}

export function AIReceptionists({ openCreateModal }: AIReceptionistsProps = {}) {
  return <ReceptionistManager openCreateModal={openCreateModal} />;
}