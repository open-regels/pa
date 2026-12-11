// A text field with its label and, after a refused submit, its error message (spec, "Shared
// patterns": LUX form fields, errors from the API). The message is linked to the field
// (`aria-describedby`) and the field is marked invalid (`aria-invalid`), so a screen reader reads
// it with the field (WCAG 3.3.1). `decimaal` asks for the decimal keyboard on a phone
// (`inputmode="decimal"`) for an amount; the field stays a text field and the value goes to the
// API as typed.
//
// LUX's form field, label and error message wrap a native <input> with LUX's textbox classes:
// LuxTextbox (and so LuxFormFieldTextbox) always overrides `inputMode`, and LuxFormFieldTextbox
// passes no `name`, which a form needs.
import {
  LuxFormField,
  LuxFormFieldErrorMessage,
  LuxFormFieldLabel,
} from '@lux-design-system/components-react';

type Props = {
  /** The field's id, also the target of its link in the error summary. */
  id: string;
  /** The form field's name. */
  naam: string;
  label: string;
  decimaal?: boolean;
  /** The API's message for this field, after a refused submit. */
  foutmelding?: string;
};

export function Tekstveld({ id, naam, label, decimaal = false, foutmelding }: Props) {
  const foutId = `${id}-fout`;
  const ongeldig = foutmelding !== undefined;
  return (
    <LuxFormField
      type="text"
      invalid={ongeldig}
      label={<LuxFormFieldLabel htmlFor={id}>{label}</LuxFormFieldLabel>}
      input={
        <input
          id={id}
          name={naam}
          type="text"
          inputMode={decimaal ? 'decimal' : undefined}
          spellCheck={false}
          className={`utrecht-textbox utrecht-textbox--html-input${ongeldig ? ' utrecht-textbox--invalid' : ''}`}
          aria-invalid={ongeldig || undefined}
          aria-describedby={ongeldig ? foutId : undefined}
        />
      }
      errorMessage={
        ongeldig ? (
          <LuxFormFieldErrorMessage id={foutId}>{foutmelding}</LuxFormFieldErrorMessage>
        ) : undefined
      }
    />
  );
}
