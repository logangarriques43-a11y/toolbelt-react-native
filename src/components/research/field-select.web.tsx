/**
 * "Import as" dropdown for one CSV column in the browser: a native <select>,
 * keyboard-friendly for coordinators mapping many columns on a PC.
 */

import { createElement } from 'react';

import { CANONICAL_FIELDS, DONT_IMPORT_LABEL, isCanonicalField, type CanonicalField } from '@/lib/research-import';
import { useAppTheme } from '@/theme/theme-context';

export function FieldSelect({
  value,
  onChange,
  label,
}: {
  value: CanonicalField | null;
  onChange: (value: CanonicalField | null) => void;
  label: string;
}) {
  const theme = useAppTheme();
  return createElement(
    'select',
    {
      'aria-label': label,
      value: value ?? '',
      onChange: (e: { target: HTMLSelectElement }) => {
        const v = e.target.value;
        onChange(isCanonicalField(v) ? v : null);
      },
      style: {
        width: '100%',
        fontSize: 14,
        padding: '8px 10px',
        borderRadius: theme.isEditorial ? 2 : 8,
        border: `1px solid ${theme.divider}`,
        backgroundColor: theme.inputBackground,
        color: value ? theme.primaryText : theme.secondaryText,
        fontFamily: 'inherit',
      },
    },
    createElement('option', { key: '', value: '' }, DONT_IMPORT_LABEL),
    ...CANONICAL_FIELDS.map((f) => createElement('option', { key: f.value, value: f.value }, f.label)),
  );
}
