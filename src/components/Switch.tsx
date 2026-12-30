import React from 'react';

interface SwitchProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  checked,
  disabled = false,
  onChange,
  ariaLabel,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 cursor-pointer disabled:opacity-40"
      style={{
        background: checked ? 'var(--green)' : 'rgba(255,255,255,0.14)',
      }}
    >
      <span
        className="inline-block size-5 rounded-full bg-white shadow-sm transition-transform duration-150"
        style={{
          transform: checked ? 'translateX(20px)' : 'translateX(0px)',
        }}
      />
    </button>
  );
};
