// The step indicator above the H1 of the step pages 1b to 8 (spec, "Information architecture"):
// `Stap [n] van [totaal]: [naam]` and, when there is one, a `Vorige stap` link. The wording is
// the spec's own for this component; the number, total, name and previous route are props.
// Pages do not render it themselves: PageTitle does, with `stap`, and points the H1's
// `aria-describedby` at the step text through `tekstId` (owner's decision of 11 December 2026).
import { ChevronLinks } from './icons';
import { LinkNaar } from './LinkNaar';
import styles from './StapIndicator.module.scss';

export type Stap = { nummer: number; totaal: number; naam: string; vorige?: string };

type Props = Stap & {
  /** The id of the step text, for the H1's accessible description. */
  tekstId?: string;
};

export function StapIndicator({ nummer, totaal, naam, vorige, tekstId }: Props) {
  return (
    <div className={styles.stap}>
      <p id={tekstId} className={styles.tekst}>
        Stap {nummer} van {totaal}: {naam}
      </p>
      {vorige !== undefined && (
        <LinkNaar naar={vorige} icon={<ChevronLinks />} iconPosition="start">
          Vorige stap
        </LinkNaar>
      )}
    </div>
  );
}
