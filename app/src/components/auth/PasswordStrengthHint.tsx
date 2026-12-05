import React from 'react';
import { Check } from 'lucide-react';
import { validatePasswordStrength } from '@/services/authStore';

interface PasswordStrengthHintProps {
  password: string;
}

export const PasswordStrengthHint: React.FC<PasswordStrengthHintProps> = ({
  password,
}) => {
  const { hasMinLength, hasLetter, hasDigit } = validatePasswordStrength(password);

  const items = [
    { ok: hasMinLength, label: 'Не менее 8 символов' },
    { ok: hasLetter, label: 'Хотя бы одна буква' },
    { ok: hasDigit, label: 'Хотя бы одна цифра' },
  ];

  return (
    <ul
      aria-label="Требования к паролю"
      className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px]"
    >
      {items.map((item) => (
        <li
          key={item.label}
          className={`inline-flex items-center gap-1 ${
            item.ok ? 'text-pine' : 'text-ink-muted'
          }`}
        >
          <span
            className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
              item.ok
                ? 'border-pine bg-pine text-ink-onPine'
                : 'border-hairline bg-card text-transparent'
            }`}
          >
            <Check size={9} strokeWidth={3} />
          </span>
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
};
