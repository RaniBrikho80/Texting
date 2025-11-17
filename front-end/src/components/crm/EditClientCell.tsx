import React, { useState, useEffect, useRef } from 'react';
import { Check, X } from 'lucide-react';

interface EditClientCellProps {
  value: string | number;
  onSave: (value: string) => void;
  onEdit: () => void;
  onCancel: () => void;
  isEditing: boolean;
  type?: 'text' | 'email' | 'tel' | 'number' | 'textarea' | 'date';
  className?: string;
}

export function EditClientCell({
  value,
  onSave,
  onEdit,
  onCancel,
  isEditing,
  type = 'text',
  className = ''
}: EditClientCellProps) {
  const [editValue, setEditValue] = useState(String(value));
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  useEffect(() => {
    if (isEditing) {
      setEditValue(String(value));
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [isEditing, value]);

  const handleSave = () => {
    onSave(editValue);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && type !== 'textarea') {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      onCancel();
    }
  };

  if (isEditing) {
    const InputComponent = type === 'textarea' ? 'textarea' : 'input';
    
    return (
      <div className="flex items-center gap-2">
        <InputComponent
          ref={inputRef as any}
          type={type === 'textarea' ? undefined : type}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onKeyDown={handleKeyDown}
          className="bg-slate-700 text-white px-2 py-1 rounded border border-blue-500 
                   focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-sm min-w-[150px]"
        />
        <button
          onClick={handleSave}
          className="p-1 text-green-400 hover:text-green-300 hover:bg-slate-700/50 rounded"
        >
          <Check className="w-4 h-4" />
        </button>
        <button
          onClick={onCancel}
          className="p-1 text-red-400 hover:text-red-300 hover:bg-slate-700/50 rounded"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={onEdit}
      className={`cursor-pointer hover:bg-slate-700/30 px-2 py-1 rounded transition-colors text-slate-300 ${className}`}
    >
      {value || '-'}
    </div>
  );
}
