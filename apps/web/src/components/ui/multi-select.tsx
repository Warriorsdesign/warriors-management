import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { dataValidationAttr, fieldStateClass, type FieldValidationState } from '@/lib/validation/liveField';

interface MultiSelectProps {
  label: string;
  options: { label: string; value: string }[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  className?: string;
  icon?: React.ReactNode;
  buttonClassName?: string;
  validationState?: FieldValidationState;
  onBlur?: () => void;
}

export function MultiSelect({ label, options, selectedValues, onChange, className, icon, buttonClassName, validationState, onBlur }: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isOpenRef = useRef(false);
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;
  isOpenRef.current = isOpen;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        if (isOpenRef.current) {
          setIsOpen(false);
          onBlurRef.current?.();
        }
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpenRef.current) {
        setIsOpen(false);
        onBlurRef.current?.();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const toggleOption = (value: string) => {
    const newSelected = selectedValues.includes(value)
      ? selectedValues.filter(v => v !== value)
      : [...selectedValues, value];
    onChange(newSelected);
  };

  const displayText = selectedValues.length === 0 
    ? label
    : selectedValues.length === 1
      ? options.find(o => o.value === selectedValues[0])?.label
      : `${selectedValues.length} sélectionnés`;

  return (
    <div className={cn("relative", className)} ref={containerRef}>
      <button
        type="button"
        data-validation={dataValidationAttr(validationState)}
        aria-invalid={validationState === "invalid" ? true : undefined}
        onClick={() => setIsOpen(!isOpen)}
        onBlur={() => { if (!isOpen) onBlur?.(); }}
        className={cn(
          "flex items-center justify-between w-full px-3 h-9 text-sm bg-background border rounded-md focus:outline-none focus:ring-1 focus:ring-primary transition-colors",
          isOpen ? "border-primary ring-1 ring-primary" : "border-border",
          validationState && fieldStateClass(validationState),
          buttonClassName
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
          {icon}
          <span className="truncate text-foreground text-left flex-1">{displayText}</span>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {selectedValues.length > 0 && (
            <div 
              role="button"
              tabIndex={0}
              className="p-0.5 rounded-full hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
            >
              <X className="w-3.5 h-3.5" />
            </div>
          )}
          <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform duration-200", isOpen && "rotate-180")} />
        </div>
      </button>

      {isOpen && (
        <div className="absolute z-50 w-full p-1 mt-1 bg-card border border-border rounded-lg shadow-xl max-h-56 overflow-y-auto">
          {options.map(option => {
            const isSelected = selectedValues.includes(option.value);
            return (
              <div
                key={option.value}
                onClick={() => toggleOption(option.value)}
                className={cn(
                  "flex items-center px-3 py-2 rounded-md cursor-pointer text-sm transition-colors",
                  isSelected ? "bg-primary-soft text-primary font-medium" : "hover:bg-muted text-foreground"
                )}
              >
                <div className={cn(
                  "flex items-center justify-center w-4 h-4 flex-shrink-0 mr-3 border rounded-sm",
                  isSelected ? "bg-primary border-primary" : "border-input"
                )}>
                  {isSelected && <Check className="w-3 h-3 text-primary-foreground" />}
                </div>
                {option.label}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
