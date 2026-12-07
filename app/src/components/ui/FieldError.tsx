import React from 'react';
import { AlertCircle } from 'lucide-react';

interface FieldErrorProps {
  message?: string;
  className?: string;
}

export const FieldError: React.FC<FieldErrorProps> = ({
  message,
  className = '',
}) => {
  if (!message) return null;
  return (
    <p
      role="alert"
      className={`mt-1 flex items-start gap-1.5 text-[11px] font-medium leading-snug text-status-danger ${className}`}
    >
      <AlertCircle size={13} strokeWidth={2.1} className="mt-[1px] shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </p>
  );
};
