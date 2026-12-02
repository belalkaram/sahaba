'use client';

import React, { useId, useMemo } from 'react';
import ReactSelect, { type GroupBase, type SingleValue, type StylesConfig } from 'react-select';
import { Check, ChevronDown, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { FieldLabel, FieldMessage } from './field';

/**
 * The app's one dropdown (UI-SELECT-1), built on react-select: keyboard and screen-reader support,
 * RTL, search for long lists, and a menu that renders in a portal so modals and tables never clip it.
 *
 * The API stays close to a native <select> so screens migrate without rewiring:
 *   - pass `options`, or <option>/<optgroup> children;
 *   - `onChange` receives `{ target: { value, name } }` (same shape screens already read);
 *   - `onValueChange` receives the value directly;
 *   - `name` + `required` take part in native form submission and validation.
 */

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface OptionGroup {
  label: string;
  options: SelectOption[];
}

export interface SelectChangeEvent {
  target: { value: string; name?: string };
  currentTarget: { value: string; name?: string };
}

export interface SelectProps {
  label?: string;
  options?: SelectOption[];
  children?: React.ReactNode;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  error?: string;
  helperText?: string;
  value?: string | number | null;
  defaultValue?: string | number;
  onChange?: (event: SelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  name?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  /** Applied to the outer wrapper (width, margins). */
  className?: string;
  /** `sm` for dense filter bars and table cells. */
  controlSize?: 'sm' | 'md';
  /** Search box in the control. Defaults to on when there are more than 7 options. */
  searchable?: boolean;
  /** Adds a clear (×) button; clearing sends ''. */
  clearable?: boolean;
  title?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'data-testid'?: string;
}

type Grouped = SelectOption | OptionGroup;

/** Reads <option>/<optgroup> children (also inside arrays and fragments) into options. */
function readChildren(children: React.ReactNode): Grouped[] {
  const out: Grouped[] = [];
  React.Children.toArray(children).forEach((child) => {
    if (!React.isValidElement(child)) return;
    const el = child as React.ReactElement<Record<string, unknown>>;
    if (el.type === React.Fragment) {
      out.push(...readChildren(el.props.children as React.ReactNode));
    } else if (el.type === 'option') {
      out.push({
        value: String(el.props.value ?? textOf(el.props.children as React.ReactNode)),
        label: textOf(el.props.children as React.ReactNode),
        disabled: Boolean(el.props.disabled),
      });
    } else if (el.type === 'optgroup') {
      out.push({
        label: String(el.props.label ?? ''),
        options: readChildren(el.props.children as React.ReactNode).filter((o): o is SelectOption => 'value' in o),
      });
    }
  });
  return out;
}

function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement(node)) return textOf((node.props as { children?: React.ReactNode }).children);
  return '';
}

function flatten(items: Grouped[]): SelectOption[] {
  return items.flatMap((i) => ('options' in i ? i.options : [i]));
}

/** Menu sits above modals (z-70) and drawers. */
const portalStyles: StylesConfig<SelectOption, false, GroupBase<SelectOption>> = {
  menuPortal: (base) => ({ ...base, zIndex: 90 }),
};

export function Select({
  label,
  options,
  children,
  placeholder,
  error,
  helperText,
  value,
  defaultValue,
  onChange,
  onValueChange,
  name,
  id,
  required,
  disabled,
  className,
  controlSize = 'md',
  searchable,
  clearable,
  title,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'data-testid': testId,
}: SelectProps) {
  const autoId = useId();
  const selectId = id || autoId;
  const msgId = `${selectId}-msg`;

  // A disabled empty option (`<option value="" disabled>اختار</option>`) is the placeholder, not a choice.
  const all = useMemo<Grouped[]>(() => [...(options ?? []), ...readChildren(children)], [options, children]);
  const hint = flatten(all).find((o) => o.value === '' && o.disabled);
  const items = useMemo(() => all.filter((o) => !('value' in o && o.value === '' && o.disabled)), [all]);
  const flat = useMemo(() => flatten(items), [items]);
  const groups = items as unknown as (SelectOption | GroupBase<SelectOption>)[];

  const find = (v: string | number | null | undefined) => (v === undefined ? undefined : (flat.find((o) => o.value === String(v ?? '')) ?? null));
  const selected = find(value);
  const initial = find(defaultValue);

  const emit = (option: SingleValue<SelectOption>) => {
    const next = option?.value ?? '';
    const target = { value: next, name };
    onChange?.({ target, currentTarget: target });
    onValueChange?.(next);
  };

  const sm = controlSize === 'sm';

  return (
    <div className={cn('w-full space-y-1.5 text-start', className)} title={title} data-testid={testId}>
      {label && (
        <FieldLabel htmlFor={selectId} required={required}>
          {label}
        </FieldLabel>
      )}
      <ReactSelect<SelectOption, false, GroupBase<SelectOption>>
        instanceId={selectId}
        inputId={selectId}
        name={name}
        required={required}
        isDisabled={disabled}
        isRtl
        unstyled
        options={groups}
        value={selected}
        defaultValue={initial ?? undefined}
        onChange={emit}
        isOptionDisabled={(o) => Boolean(o.disabled)}
        isSearchable={searchable ?? flat.length > 7}
        isClearable={clearable}
        placeholder={placeholder ?? hint?.label ?? 'اختار...'}
        noOptionsMessage={() => 'ما فيه نتائج'}
        // Every combobox needs a name (axe `label`); fall back to the placeholder text when a screen passes none.
        aria-label={ariaLabel ?? label ?? placeholder ?? hint?.label ?? 'قائمة اختيار'}
        aria-invalid={error ? true : undefined}
        aria-errormessage={error ? msgId : undefined}
        aria-describedby={ariaDescribedBy ?? (error || helperText ? msgId : undefined)}
        menuPortalTarget={typeof document === 'undefined' ? undefined : document.body}
        menuPosition="fixed"
        menuPlacement="auto"
        styles={portalStyles}
        components={{
          DropdownIndicator: ({ selectProps }) => (
            <ChevronDown
              size={sm ? 14 : 16}
              aria-hidden
              className={cn('text-fg-subtle transition-transform duration-200', selectProps.menuIsOpen && 'rotate-180 text-primary')}
            />
          ),
          ClearIndicator: ({ innerProps }) => (
            <span {...innerProps} className="grid h-6 w-6 cursor-pointer place-items-center rounded-full text-fg-subtle hover:bg-surface-muted hover:text-fg">
              <X size={13} aria-hidden />
            </span>
          ),
          Option: (props) => {
            const { innerProps, innerRef, isSelected, isFocused, isDisabled, label: text } = props;
            return (
              <div
                ref={innerRef}
                {...innerProps}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-sm px-3 py-2 text-start transition-colors',
                  sm ? 'text-xs' : 'text-sm',
                  isFocused && !isSelected && 'bg-surface-muted',
                  isSelected && 'bg-primary-subtle font-semibold text-primary-subtle-fg',
                  isDisabled && 'cursor-not-allowed opacity-50',
                )}
              >
                <span className="min-w-0 truncate">{text}</span>
                {isSelected && <Check size={14} className="shrink-0" aria-hidden />}
              </div>
            );
          },
        }}
        classNames={{
          control: ({ isFocused, isDisabled }) =>
            cn(
              'w-full rounded-sm border bg-[var(--glass-bg-flat)] text-fg shadow-[inset_0_1px_2px_var(--border-subtle)] transition-[border-color,box-shadow,background-color] duration-150',
              sm ? 'min-h-9 ps-3 pe-2 text-xs' : 'min-h-[var(--input-h)] ps-4 pe-3 text-sm',
              error ? 'border-danger bg-danger-subtle' : 'border-[var(--glass-border)] hover:border-border-strong',
              isFocused && !error && 'border-primary bg-surface-raised shadow-[var(--focus-ring)]',
              isDisabled ? 'cursor-not-allowed bg-surface-muted opacity-60' : 'cursor-pointer',
            ),
          valueContainer: () => 'gap-1 py-1',
          singleValue: () => 'font-medium text-fg',
          placeholder: () => 'text-fg-subtle',
          input: () => 'text-fg',
          indicatorsContainer: () => 'gap-1',
          menu: () => cn('mt-1.5 overflow-hidden rounded-md border border-border bg-surface-raised p-1 shadow-lg', sm ? 'text-xs' : 'text-sm'),
          menuList: () => 'max-h-72 space-y-0.5',
          groupHeading: () => 'px-3 pb-1 pt-2 text-xs font-bold text-fg-muted',
          noOptionsMessage: () => 'px-3 py-3 text-center text-sm text-fg-muted',
        }}
      />
      <FieldMessage id={msgId} error={error} helperText={helperText} />
    </div>
  );
}
