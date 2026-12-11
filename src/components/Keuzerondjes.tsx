// A radio group with its question as the legend and, after a refused submit, its error message,
// linked to the group (`aria-describedby`) with every option marked invalid (spec, "Shared
// patterns"). Nothing is chosen beforehand, unless the page passes the current answer
// (`gekozen`, screen 3b). The first option's id is `id`, the target of the group's link in the
// error summary.
//
// LUX's radio options in LUX's radio-group markup, not LuxFormFieldRadioGroup: that one does not
// link its error message to the group and gives its options ids of its own.
import { LuxFormFieldRadioOption } from '@lux-design-system/components-react';

import styles from './Keuzerondjes.module.scss';

export type Keuze = { waarde: string; label: string };

type Props = {
  id: string;
  naam: string;
  legenda: string;
  keuzes: Keuze[];
  /** The option chosen when the form opens, such as the API's current status. */
  gekozen?: string;
  foutmelding?: string;
};

export function Keuzerondjes({ id, naam, legenda, keuzes, gekozen, foutmelding }: Props) {
  const foutId = `${id}-fout`;
  const ongeldig = foutmelding !== undefined;
  return (
    <fieldset
      className={`lux-radio-group lux-radio-group__fieldset ${styles.groep}`}
      aria-describedby={ongeldig ? foutId : undefined}
    >
      <legend className="utrecht-form-label">{legenda}</legend>
      {ongeldig && (
        <p id={foutId} className="utrecht-form-field-error-message">
          {foutmelding}
        </p>
      )}
      <div className="lux-radio-group__options">
        {keuzes.map((keuze, index) => (
          <LuxFormFieldRadioOption
            key={keuze.waarde}
            id={index === 0 ? id : `${id}-${keuze.waarde}`}
            name={naam}
            value={keuze.waarde}
            label={keuze.label}
            defaultChecked={gekozen === undefined ? undefined : keuze.waarde === gekozen}
            invalid={ongeldig}
          />
        ))}
      </div>
    </fieldset>
  );
}
